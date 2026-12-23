"""Takes the bare face out of a VRoid base model (CC0) and writes it as a small GLB to build characters from.

python build_floor_024_anime_head.py Base_Female.vrm data/floor_024_anime_head.glb
Kept: face skin, ears and the inset eye sheets, with the closed-eye shape. Left out: every texture, hair, body, clothes."""
import json
from pathlib import Path
import struct
import sys

import numpy as np

KINDS = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
SIZES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read(path):
    """The JSON of a GLB and a reader for its accessors."""
    data = Path(path).read_bytes()
    size = struct.unpack("<I", data[12:16])[0]
    info, body = json.loads(data[20:20 + size]), data[28 + size:]

    def chunk(view, kind, count, offset=0):
        v = info["bufferViews"][view]
        return np.frombuffer(body, KINDS[kind], count, v.get("byteOffset", 0) + offset)

    def values(index):
        a = info["accessors"][index]
        wide = SIZES[a["type"]]
        out = np.zeros((a["count"], wide), KINDS[a["componentType"]])
        if "bufferView" in a:
            out[:] = chunk(a["bufferView"], a["componentType"], a["count"] * wide, a.get("byteOffset", 0)).reshape(-1, wide)
        if "sparse" in a:
            s = a["sparse"]
            at = chunk(s["indices"]["bufferView"], s["indices"]["componentType"], s["count"], s["indices"].get("byteOffset", 0))
            out[at] = chunk(s["values"]["bufferView"], a["componentType"], s["count"] * wide, s["values"].get("byteOffset", 0)).reshape(-1, wide)
        return out
    return info, values


def write(path, parts, note):
    """parts: {name: (points, faces, {shape: moves})}"""
    body, views, accessors, meshes = b"", [], [], []

    def store(array, kind, shape, **more):
        nonlocal body
        views.append(dict(buffer=0, byteOffset=len(body), byteLength=array.nbytes))
        accessors.append(dict(bufferView=len(views) - 1, componentType=kind, count=len(array), type=shape, **more))
        body += array.tobytes() + b"\0" * (-array.nbytes % 4)
        return len(accessors) - 1

    def limits(p):
        return dict(min=p.min(0).tolist(), max=p.max(0).tolist())
    for name, (points, faces, shapes) in parts.items():
        p = points.astype("<f4")
        moved = {k: m.astype("<f4") for k, m in shapes.items()}
        meshes.append(dict(name=name, extras=dict(targetNames=list(moved)), primitives=[dict(
            attributes=dict(POSITION=store(p, 5126, "VEC3", **limits(p))), indices=store(faces.astype("<u2").ravel(), 5123, "SCALAR"),
            targets=[dict(POSITION=store(m, 5126, "VEC3", **limits(m))) for m in moved.values()])]))
    info = dict(asset=dict(version="2.0", generator="build_floor_024_anime_head.py", copyright=note), buffers=[dict(byteLength=len(body))],
                bufferViews=views, accessors=accessors, meshes=meshes, nodes=[dict(name=m["name"], mesh=i) for i, m in enumerate(meshes)],
                scenes=[dict(nodes=list(range(len(meshes))))], scene=0)
    text = json.dumps(info, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    head = struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(body))
    Path(path).write_bytes(head + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(body), b"BIN\0") + body)


def main(source, target):
    info, values = read(source)
    face = next(m for m in info["meshes"] if m["name"].startswith("Face"))
    parts = face["primitives"]
    names = (face.get("extras") or parts[0]["extras"])["targetNames"]
    points = values(parts[0]["attributes"]["POSITION"]).astype(float)
    shut = values(parts[0]["targets"][next(i for i, n in enumerate(names) if n.endswith("Fcl_EYE_Close"))]["POSITION"])
    out = {}
    for part in parts:
        kind = info["materials"][part["material"]]["name"]
        name = "Eye" if "EyeWhite" in kind else ("Ears" if "Skin" in out else "Skin") if kind.endswith("Face_00_SKIN") else None
        if name:
            used, faces = np.unique(values(part["indices"]), return_inverse=True)
            # Seams of the old texture are sewn up.
            _, first, same = np.unique(points[used].round(5), axis=0, return_index=True, return_inverse=True)
            faces = same.ravel()[faces.ravel()].reshape(-1, 3)
            faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 2] != faces[:, 0])]
            out[name] = points[used][first], faces, {"Blink": shut[used][first]}
            print(name, len(first), "points", len(faces), "faces, the closed eye moves up to", round(float(np.abs(out[name][2]["Blink"]).max()), 4))
    write(target, out, "CC0, VRoid Project, opengameart.org/content/vroid-studio-cc0-models, face of " + Path(source).name)
    print(Path(target).stat().st_size, "bytes")


if __name__ == "__main__":
    main(*sys.argv[1:])
