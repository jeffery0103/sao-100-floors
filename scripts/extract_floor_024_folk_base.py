"""Reduces a VRoid base model (VRoid Project, CC0) to the bare body that build_floor_024_folk.py dresses.

python -I scripts/extract_floor_024_folk_base.py Base_Male.vrm scripts/data/floor_024_folk_male.npz
Kept: skin of head, ears, body and hands, the inset eye sheets, joints, weights, closed eyes and smile.
Left out: every texture, hair, clothes, shoes, feet and the inside of the mouth. Models are only read, never run.
"""
import json
from pathlib import Path
import struct
import sys

import numpy as np

KINDS = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
SIZES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
LABELS = ["body", "hand", "face", "ear", "scalp"]
SHAPES = {"Blink": "EYE_Close", "Smile": "MTH_Fun", "Glad": "EYE_Joy"}


def read(path):
    data = Path(path).read_bytes()
    size = struct.unpack("<I", data[12:16])[0]
    info, body = json.loads(data[20:20 + size]), data[28 + size:]

    def chunk(view, kind, count, offset=0):
        return np.frombuffer(body, KINDS[kind], count, info["bufferViews"][view].get("byteOffset", 0) + offset)

    def values(index):
        a = info["accessors"][index]
        wide = SIZES[a["type"]]
        out = np.zeros((a["count"], wide), KINDS[a["componentType"]])
        if "bufferView" in a:
            out[:] = chunk(a["bufferView"], a["componentType"], a["count"] * wide, a.get("byteOffset", 0)).reshape(-1, wide)
        if "sparse" in a:
            s = a["sparse"]
            at = chunk(s["indices"]["bufferView"], s["indices"]["componentType"], s["count"], s["indices"].get("byteOffset", 0))
            out[at] = chunk(s["values"]["bufferView"], a["componentType"], s["count"] * wide,
                            s["values"].get("byteOffset", 0)).reshape(-1, wide)
        return out
    return info, values


def turned(v):
    """From the file's axes to Blender's, with the face towards -Y and the left hand at +X."""
    return np.c_[-v[:, 0], v[:, 2], v[:, 1]].astype(float)


def main(source, target):
    info, values = read(source)
    nodes = info["nodes"]
    parent = {c: i for i, n in enumerate(nodes) for c in n.get("children", [])}

    def place(i):
        p = np.zeros(3)
        while i is not None:
            p += nodes[i].get("translation", (0, 0, 0))
            i = parent.get(i)
        return p
    bones = {b["node"]: b["bone"] for b in info["extensions"]["VRM"]["humanoid"]["humanBones"] if "Eye" not in b["bone"]}
    order = [n for n in range(len(nodes)) if n in bones]

    def owner(n):
        while n not in bones:
            n = parent.get(n)
            if n is None:
                return order[0]
        return n
    ups = [order.index(owner(parent[n])) if n != order[0] and parent.get(n) is not None and bones[n] != "hips" else -1 for n in order]

    groups = {"skin": ([], [], []), "eye": ([], [], [])}
    for node in nodes:
        if "mesh" not in node or "skin" not in node:
            continue
        mesh, joints = info["meshes"][node["mesh"]], info["skins"][node["skin"]]["joints"]
        remap = np.array([order.index(owner(j)) for j in joints])
        names = (mesh.get("extras") or mesh["primitives"][0].get("extras") or {}).get("targetNames", [])
        for part in mesh["primitives"]:
            kind = info["materials"][part["material"]]["name"]
            if not (kind.endswith("SKIN") or "EyeWhite" in kind):
                continue
            at = part["attributes"]
            used, faces = np.unique(values(part["indices"]), return_inverse=True)
            points = turned(values(at["POSITION"])[used])
            if points[:, 2].max() < .2:
                continue  # The feet always stand in boots.
            moves = [turned(values(part["targets"][next(i for i, n in enumerate(names) if n.lower().endswith(end.lower()))]["POSITION"])[used])
                     if names else np.zeros_like(points) for end in SHAPES.values()]
            w = np.zeros((len(used), len(order)))
            for j, k in zip(values(at["JOINTS_0"])[used].T, values(at["WEIGHTS_0"])[used].T):
                np.add.at(w, (np.arange(len(used)), remap[j]), k)
            lists = groups["eye" if "EyeWhite" in kind else "skin"]
            lists[0].append(np.c_[points, w, np.concatenate(moves, 1)])
            lists[1].append(faces.reshape(-1, 3) + sum(len(p) for p in lists[0][:-1]))
            high = points[:, 2].min() / points[:, 2].max()
            label = ("ear" if len(points) < 300 else "face") if "Face" in kind else "scalp" if high > .85 and len(points) < 300 else \
                "hand" if high > .85 else "body"
            lists[2].append(np.full(len(faces.ravel()) // 3, LABELS.index(label), np.uint8))
    out = dict(joints=np.array([bones[n] for n in order]), parents=np.array(ups, np.int8),
               places=turned(np.array([place(n) for n in order])).astype(np.float32), shapes=np.array(list(SHAPES)), labels=np.array(LABELS),
               note=np.array("VRoid Project, CC0, opengameart.org/content/vroid-studio-cc0-models, reduced from " + Path(source).name))
    for name, (rows, faces, labels) in groups.items():
        rows, faces, labels = np.concatenate(rows), np.concatenate(faces), np.concatenate(labels)
        # Seams of the old textures are sewn up.
        near = rows[:, :3].round(4)
        loose = np.abs(near[:, 0]) > .5
        near[loose] = (near[loose] / .002).round() * .002 if name == "skin" else near[loose]
        _, first, same = np.unique(near, axis=0, return_index=True, return_inverse=True)
        faces = same.ravel()[faces]
        keep = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 2] != faces[:, 0])
        # Sewing can fold two faces onto each other.
        _, single, times = np.unique(np.sort(faces, 1), axis=0, return_index=True, return_counts=True)
        keep &= np.isin(np.arange(len(faces)), single[times == 1])
        rows, n = rows[first], len(order)
        out[name + "_points"] = rows[:, :3].astype(np.float32)
        out[name + "_weights"] = np.round(rows[:, 3:3 + n] * 255).astype(np.uint8)
        out[name + "_moves"] = rows[:, 3 + n:].reshape(len(rows), -1, 3).transpose(1, 0, 2).astype(np.float32).round(5)
        out[name + "_faces"], out[name + "_labels"] = faces[keep].astype(np.uint16), labels[keep]
        print(name, len(rows), "points", int(keep.sum()), "faces", [round(float(np.abs(m).max()), 4) for m in out[name + "_moves"]])
    np.savez_compressed(target, **out)
    print(Path(target).stat().st_size, "bytes", len(order), "joints")


if __name__ == "__main__":
    main(*sys.argv[1:])
