"""The field foes of floor 85, after the team concept art: treefolk (mist forest), frenzy mushroom (forest trail),
poison crab (flowing-water corridor). Axes as in glTF: X to the creature's left, Y up, +Z forward, metres.

blender -b --factory-startup --python-exit-code 1 -P scripts/build_floor_085_foes.py [-- treefolk mushroom crab]
  -> $FLOOR085_MODEL_DIR (default: <tmp>/floor-085-models)/foe_<name>.glb and foe_<name>_low.glb, all on one 1024 picture.
Clips: Idle, Walk (in place; extras.walkSpeed is the ground speed it fits), Attack, Hit, Death.
"""
import os
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import floor_085_kit as kit  # noqa: E402
from floor_024_rig import FPS, Pose, Rig, aim, reach, rx, ry, rz, step, turn  # noqa: E402
from floor_085_kit import (TAU, Atlas, aim2, count, facet, fbm, hexc, join, lathe, length, lump, mix, moved, new, noise, rope,  # noqa: E402,F401
                           smooth, spline, tube, unit)

ROOT = HERE.parent
OUT = Path(os.environ.get("FLOOR085_MODEL_DIR") or Path(tempfile.gettempdir()) / "floor-085-models")
WORK = ROOT / "work"
UP = np.array([0, 1.0, 0])
SIDES = (("L", 1.0), ("R", -1.0))


def centres_on(path, points):
    """Places along a path (by length) nearest to each point."""
    s = np.r_[0, np.cumsum(length(np.diff(path, axis=0)))]
    return [float(s[np.argmin(length(path - np.asarray(p)))]) for p in points]


def along(part, bones, centres):
    kit.bind(part, bones)
    part.centres = centres
    return part


def rigid(part, bone):
    return kit.bind(part, [bone])


def ease(a, b, t):
    return smooth(a, b, t)


def pulse(t, a, b, c, d):
    """0 before a, up to 1 at b, held to c, back to 0 at d."""
    return ease(a, b, t) * (1 - ease(c, d, t))


def about(axis, angle):
    a = unit(np.asarray(axis, float))
    k = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(angle) * k + (1 - np.cos(angle)) * k @ k


def leaf_card(centre, normal, way, size, chart):
    """A leaf as a thin card of two faces: a pointed oval with a stalk end."""
    n, w = unit(normal), unit(way)
    s = np.cross(n, w)
    shape = [(0, 0), (.30, .28), (.62, .36), (1.0, 0), (.62, -.36), (.30, -.28)]
    pts = [centre + (w * a + s * b) * size for a, b in shape]
    out = new("Leaf")
    for face in (1, -1):
        base = len(out.p)
        out.p += [p + n * .004 * face for p in pts]
        out.axis += [centre] * len(pts)
        uv = [(a, .5 + b * .7) for a, b in shape]
        for i in range(1, len(pts) - 1):
            c = (base, base + i, base + i + 1) if face > 0 else (base, base + i + 1, base + i)
            u = [uv[0], uv[i], uv[i + 1]] if face > 0 else [uv[0], uv[i + 1], uv[i]]
            out.face(c, u, chart)
    return out


# =====================================================================
# treefolk (about 5.1 m to the top of the crown)
# =====================================================================

TREE_S = .80  # the treefolk is drawn at about 5 m below and shrunk to about 4 m


def tree_rig(scale=TREE_S):
    j = [("Root", None, (0, 0, 0)), ("Hips", "Root", (0, 1.48, 0)), ("Spine", "Hips", (0, 2.00, -.02)), ("Chest", "Spine", (0, 2.52, 0)),
         ("Neck", "Chest", (0, 3.00, .04)), ("Head", "Neck", (0, 3.20, .07)), ("Crown", "Head", (0, 3.86, 0))]
    for s, k in SIDES:
        j += [(f"UpperArm{s}", "Chest", (k * .80, 2.86, 0)), (f"ForeArm{s}", f"UpperArm{s}", (k * 1.16, 2.12, .10)), (f"Hand{s}", f"ForeArm{s}", (k * 1.32, 1.42, .20)),
              (f"Thigh{s}", "Hips", (k * .35, 1.42, 0)), (f"Shin{s}", f"Thigh{s}", (k * .50, .80, .05)), (f"Foot{s}", f"Shin{s}", (k * .60, .22, .06))]
    return Rig([(n, b, tuple(np.asarray(a, float) * scale)) for n, b, a in j])


def twist(amount=.07, turns=4.0, ridges=7):
    return lambda th, t: 1 + amount * np.sin(ridges * th + turns * t) + amount * .4 * np.sin(2 * ridges * th - turns * 1.5 * t + 1)


def tree_build():
    rig = tree_rig(1.0)
    at = lambda n: rig.at[rig.index[n]]  # noqa: E731
    skin, hung, paint = [], [], []
    # torso: six trunks wound about each other, parting in front of the chest over a dark hollow
    ys = [1.15, 1.45, 1.80, 2.25, 2.70, 2.95, 3.14]
    spread = lambda y: (np.interp(y, ys, [.40, .42, .34, .46, .60, .54, .16]), np.interp(y, ys, [.28, .30, .24, .30, .33, .28, .12]))  # noqa: E731
    thick = lambda y: np.interp(y, ys, [.20, .20, .17, .20, .23, .21, .13])  # noqa: E731

    def hollow(y):
        return .95 * ease(2.10, 2.60, y) * (1 - ease(2.80, 3.00, y))
    centre = lambda y: np.array([0, y, np.interp(y, [1.15, 1.80, 2.55, 3.14], [0, -.03, 0, .04])])  # noqa: E731
    mids = [(at("Hips") + at("Spine")) / 2, (at("Spine") + at("Chest")) / 2, (at("Chest") + at("Neck")) / 2, (at("Neck") + at("Head")) / 2]
    for j in range(6):
        keys, rads = [], []
        for y in np.linspace(1.15, 3.14, 10):
            th = j / 6 * TAU + .35 * TAU * (y - 1.15) / 2.0 + .3
            d = (th - np.pi / 2 + np.pi) % TAU - np.pi
            w = hollow(y)
            th = np.pi / 2 + np.sign(d) * (w + abs(d) * (np.pi - w) / np.pi)
            rx, rz = spread(y)
            keys.append(centre(y) + [rx * np.cos(th), 0, rz * np.sin(th)])
            rads.append(thick(y))
        yy = np.linspace(0, 1, len(rads))
        strand = rope("Trunk", keys, lambda t, r=np.array(rads), yy=yy: np.interp(t, yy, r), count(6, 4), "t_bark", rep=1.0, step=.14, caps=(True, True))
        skin.append(along(strand, ["Hips", "Spine", "Chest", "Neck"], centres_on(strand.path, mids)))
    core = rope("Hollow", [centre(y) for y in (1.95, 2.30, 2.65, 3.00)], lambda t: .30 - .08 * t, count(7, 4), "t_hollow", rep=9, step=.15, caps=(True, True))
    skin.append(along(core, ["Spine", "Chest", "Neck"], centres_on(core.path, mids[1:])))
    pelvis = lump("Pelvis", (0, 1.36, -.02), (.42, .24, .30), count(10, 6), count(6, 4), "t_torso", wobble=lambda th, i: 1 + .05 * np.sin(7 * th + i))
    skin.append(rigid(pelvis, "Hips"))
    paint.append(pelvis)
    # head with the face, and a nose
    keys = [(0, 2.96, .04), (0, 3.20, .07), (0, 3.45, .08), (0, 3.70, .04), (0, 3.96, -.02)]
    tt = np.array([0, .25, .5, .75, 1])

    def face_shape(th, t):
        brow = np.exp(-((th - 0) / .9) ** 2) * np.exp(-((t - .55) / .10) ** 2) * .18
        chin = np.exp(-((th - 0) / .6) ** 2) * np.exp(-((t - .18) / .10) ** 2) * .10
        return 1 + brow + chin + .04 * np.sin(9 * th + 3 * t)
    head = rope("Head", keys, lambda t: np.c_[np.interp(t, tt, [.22, .27, .30, .25, .16]), np.interp(t, tt, [.21, .25, .27, .22, .14])], count(14, 7), "t_face", rep=9,
                step=.08, up=(0, 0, 1), caps=(True, True), shape=face_shape, bulge=.3)
    skin.append(along(head, ["Neck", "Head"], [-.05, .25]))
    paint.append(head)
    nose = rope("Nose", [(0, 3.44, .33), (0, 3.34, .41), (0, 3.25, .45)], lambda t: .065 - .045 * t, count(6, 4), "t_bark", rep=1.0, step=.05)
    hung.append(rigid(nose, "Head"))
    # two of the trunks run on up the sides of the head into the crown, so the face sits in the wood
    for k in (1, -1):
        hs = rope("Trunk", [(k * .16, 3.00, -.06), (k * .27, 3.35, -.06), (k * .26, 3.70, -.08), (k * .10, 4.00, -.08)], lambda t: .10 - .03 * t, count(6, 4), "t_bark",
                  rep=1.0, step=.14, caps=(True, True))
        hung.append(rigid(hs, "Head"))
    # the crown: one great bough bending over to its left, smaller ones the other way and up, orange leaves at the ends
    crown = at("Crown")
    branches = [([(0, 3.85, -.02), (.15, 4.20, -.04), (.45, 4.55, -.02), (.95, 4.72, .05), (1.45, 4.58, .12), (1.82, 4.28, .16)], .13),
                ([(0, 3.88, 0), (-.10, 4.18, .01), (-.24, 4.48, -.04), (-.40, 4.70, -.06)], .08),
                ([(0, 3.90, -.04), (.04, 4.25, -.12), (.18, 4.62, -.18), (.34, 4.86, -.14)], .08)]
    tips = []
    dice = np.random.default_rng(85)
    for i, (b, r0) in enumerate(branches):
        b = [(x, 3.85 + (y - 3.85) * .72, z) for x, y, z in b]
        hung.append(rigid(rope("Branch", b, lambda t, r0=r0: r0 - (r0 - .022) * t, count(6, 4), "t_bark", rep=1.0, step=.14), "Crown"))
        tips.append(np.array(b[-1]))
        side = np.sign(b[-1][0] + .01)
        for m in range(2, len(b) - 1):
            p0 = np.array(b[m])
            out = unit(np.array([side * .5, .9, .6 * (-1) ** (m + i)]))
            twig = [p0, p0 + out * .22 + [0, .04, 0], p0 + out * .42 + [side * .06, 0, 0]]
            hung.append(rigid(rope("Twig", twig, lambda t: .035 - .026 * t, count(5, 3), "t_bark", rep=1.0, step=.14), "Crown"))
            tips.append(np.array(twig[-1]))
    leaves = count(5, 3)
    for tip in tips:
        for k in range(leaves):
            c = tip + dice.normal(0, .12, 3) * [1, .6, 1]
            way = unit(dice.normal(0, 1, 3) + [0, .4, 0])
            nrm = unit(np.cross(way, dice.normal(0, 1, 3)) + [0, .6, 0])
            hung.append(rigid(leaf_card(c, nrm, way, .26 + .08 * dice.random(), "t_leaf"), "Crown"))
    for s, k in SIDES:
        # arms
        keys = [(k * .55, 2.92, 0), (k * .86, 2.78, 0), (k * 1.04, 2.45, .05), (k * 1.17, 2.12, .10), (k * 1.26, 1.78, .15), (k * 1.33, 1.42, .20)]
        arm = rope("Arm", keys, lambda t: .22 - .09 * t + .02 * np.exp(-((t - .55) / .08) ** 2), count(10, 6), "t_bark", rep=1.0, step=.10, caps=(True, True), shape=twist(.08, 6.0, 5))
        mids = [at(f"UpperArm{s}") - [k * .1, 0, 0], (at(f"UpperArm{s}") + at(f"ForeArm{s}")) / 2, (at(f"ForeArm{s}") + at(f"Hand{s}")) / 2, at(f"Hand{s}") + [0, -.1, 0]]
        skin.append(along(arm, ["Chest", f"UpperArm{s}", f"ForeArm{s}", f"Hand{s}"], centres_on(arm.path, mids)))
        wrist = at(f"Hand{s}")
        for i, (a, l) in enumerate(((-.45, .62), (.05, .70), (.5, .52))):
            o = unit(np.array([k * (.35 + .25 * np.cos(a)), 0, np.sin(a) * .9 + .25]))
            f = [wrist + [0, .02, 0], wrist + o * .16 + [0, -.15, 0], wrist + o * .30 + [0, -.38, 0], wrist + o * .30 * (1.2 + .1 * i) + [0, -l, 0], wrist + o * .22 + [0, -l - .14, 0]]
            hung.append(rigid(rope("Finger", f, lambda t: .052 - .042 * t, count(6, 4), "t_bark", rep=1.0, step=.10), f"Hand{s}"))
        el = at(f"ForeArm{s}")
        for i, d in enumerate(((k * .30, .38, .05), (k * .20, .25, -.18))):
            tw = [el + [k * .08, .02, 0], el + np.array(d) * .5 + [k * .08, 0, 0], el + np.array(d) + [k * .08, 0, 0]]
            hung.append(rigid(rope("Twig", tw, lambda t: .035 - .028 * t, count(5, 3), "t_bark", rep=1.0, step=.1), f"ForeArm{s}"))
        # legs: three trunks each, wound together and opening at the ground into roots
        keys = [(k * .20, 1.58, 0), (k * .36, 1.18, .02), (k * .50, .80, .05), (k * .56, .50, .06), (k * .61, .28, .06), (k * .63, .21, .06)]
        mids = [at("Hips") + [k * .1, .1, 0], (at(f"Thigh{s}") + at(f"Shin{s}")) / 2, (at(f"Shin{s}") + at(f"Foot{s}")) / 2, at(f"Foot{s}") - [0, .1, 0]]
        path = kit.spline(np.array(keys, float), 12)
        for j in range(3):
            pts, rads = [], []
            for q, c in enumerate(path):
                t = q / (len(path) - 1)
                th = j / 3 * TAU + k * .55 * TAU * t + (.4 if s == "L" else 1.2)
                ro = .15 - .03 * t + .10 * ease(.8, 1, t)
                pts.append(c + [ro * np.cos(th), 0, ro * np.sin(th)])
                rads.append(.17 - .04 * t + .02 * ease(.8, 1, t))
            th = j / 3 * TAU + k * .55 * TAU + (.4 if s == "L" else 1.2)
            o = np.array([np.cos(th), 0, np.sin(th)])
            pts += [path[-1] + o * .42 + [0, -.10, 0], path[-1] + o * .70 + [0, -.165, 0]]
            rads += [.085, .03]
            seg = np.r_[0, np.cumsum(length(np.diff(np.array(pts), axis=0)))]
            yy = seg / seg[-1]
            st = rope("LegTrunk", pts, lambda t, r=np.array(rads), yy=yy: np.interp(t, yy, r), count(6, 4), "t_bark", rep=1.0, step=.14, caps=(True, True))
            skin.append(along(st, ["Hips", f"Thigh{s}", f"Shin{s}", f"Foot{s}"], centres_on(st.path, mids)))
        foot = at(f"Foot{s}")
        for i in range(count(3, 2)):
            a = (i + .5) / count(3, 2) * TAU + (.4 if s == "L" else 1.2) + np.pi / 3
            o = np.array([np.cos(a), 0, np.sin(a)])
            r = [foot + [0, .02, 0] + o * .16, foot + o * .36 + [0, -.10, 0], foot + o * .62 + [0, -.18, 0], foot + o * .74 + [0, -.192, 0]]
            hung.append(rigid(rope("Root", r, lambda t: .10 - .085 * t, count(5, 4), "t_bark", rep=1.0, step=.12), f"Foot{s}"))
        # moss on the shoulders and on the thighs
        for c, r_, b in (((k * .66, 3.00, .0), (.38, .15, .34), "Chest"), ((k * .38, 3.04, .08), (.26, .12, .26), "Chest"), ((k * .86, 2.93, -.05), (.22, .11, .21), f"UpperArm{s}"),
                         ((k * .46, 1.05, .22), (.18, .10, .12), f"Thigh{s}"), ((k * .60, .42, .20), (.18, .11, .14), f"Shin{s}")):
            m = lump("Moss", c, r_, count(8, 6), count(5, 4), "t_moss", wobble=lambda th, i: 1 + .12 * np.sin(5 * th + i))
            hung.append(rigid(m, b))
            if s == "L":
                paint.append(m)
    tips_ = {"Hips": at("Spine"), "Spine": at("Chest"), "Chest": at("Neck"), "Neck": at("Head"), "Head": crown}
    # shrink the drawn tree to its size in the game
    done = set()
    for part in skin + hung + paint:
        if id(part) not in done:
            done.add(id(part))
            kit.moved(part, s=TREE_S)
    tips_ = {b: np.asarray(v) * TREE_S for b, v in tips_.items()}
    return tree_rig(), tips_, skin, hung, paint


def tree_pose(rig, t, walk=None, idle=1.0, extra=None):
    """walk: phase 0..1 of a stride, or None. extra(q-free dict of local turns by joint) is laid over the base."""
    q = Pose(rig)
    ex = extra or {}
    w = TAU / 4.0
    q.set("Root", move=ex.get("root_move", (0, 0, 0)))
    hips_move = np.array([0, 0, 0.0])
    hips_rot = turn(.0, .03 * idle * np.sin(w * t), .015 * idle * np.sin(w * t + 1))
    legs = {}
    if walk is not None:
        bob = (-.05 * np.cos(walk * 2 * TAU) - .02) * TREE_S
        hips_move = np.array([0, bob, 0])
        hips_rot = turn(.04, .08 * np.sin(walk * TAU), -.05 * np.sin(walk * TAU))
        for s, k in SIDES:
            ph = walk + (0 if s == "L" else .5)
            z, y, p = step(ph, .62, .95 * TREE_S, .24 * TREE_S, heel=.0, toes=.0)
            legs[s] = (z, y)
    hips_rot = ex.get("hips", np.eye(3)) @ hips_rot
    q.set("Hips", world=hips_rot, move=hips_move + ex.get("hips_move", 0))
    q.set("Spine", local=turn(.02 * idle * np.sin(w * t + .5), .03 * idle * np.sin(w * t - .5)) @ ex.get("Spine", np.eye(3)))
    q.set("Chest", local=turn(.02 * idle * np.sin(w * t + 1.0), -.04 * (walk is not None) * np.sin((walk or 0) * TAU)) @ ex.get("Chest", np.eye(3)))
    q.set("Neck", local=turn(.03 * idle * np.sin(w * t + 1.5)) @ ex.get("Neck", np.eye(3)))
    q.set("Head", local=turn(.03 * idle * np.sin(w * t + 2.0), .06 * idle * np.sin(w * t * .5 * 2 + .3)) @ ex.get("Head", np.eye(3)))
    q.set("Crown", local=turn(.04 * np.sin(w * t * 2 + 2.5), 0, .05 * np.sin(w * t + 1.2)) @ ex.get("Crown", np.eye(3)))
    for s, k in SIDES:
        swing = 0 if walk is None else -.28 * np.sin((walk + (0 if s == "L" else .5)) * TAU)
        q.set(f"UpperArm{s}", local=turn(swing + .04 * idle * np.sin(w * t + k), 0, k * .03 * idle * np.sin(w * t + 2)) @ ex.get(f"UpperArm{s}", np.eye(3)))
        q.set(f"ForeArm{s}", local=turn(-.08 + .04 * idle * np.sin(w * t + k + 1) - (.10 if walk is not None else 0) * (1 + np.sin((walk or 0) * TAU)) / 2) @ ex.get(f"ForeArm{s}", np.eye(3)))
        q.set(f"Hand{s}", local=turn(.05 * idle * np.sin(w * t + k + 2)) @ ex.get(f"Hand{s}", np.eye(3)))
        # legs: the foot is placed, the knee found
        hip = q.set(f"Thigh{s}", local=np.eye(3))
        rest_foot = rig.at[rig.index[f"Foot{s}"]]
        if f"foot{s}" in ex:
            target = ex[f"foot{s}"]
        elif s in legs:
            z, y = legs[s]
            target = rest_foot + [0, y, z]
        else:
            target = rest_foot.copy()
        if ex.get("free_legs"):
            q.set(f"Shin{s}", local=ex.get(f"Shin{s}", np.eye(3)))
            q.set(f"Foot{s}", world=ex.get("feet", np.eye(3)))
            continue
        kr, fr = rig.at[rig.index[f"Shin{s}"]], rest_foot
        la, lb = length(kr - rig.at[rig.index[f"Thigh{s}"]]), length(fr - kr)
        side = hips_rot @ np.array([1.0, 0, 0])
        knee, foot, _ = reach(hip, target, la, lb, hips_rot @ np.array([k * .15, 0, 1.0]) + [0, 0, .0])
        q.set(f"Thigh{s}", world=aim(kr - rig.at[rig.index[f"Thigh{s}"]], knee - hip, side))
        q.set(f"Shin{s}", world=aim(fr - kr, foot - knee, side))
        q.set(f"Foot{s}", world=ry(.0))
    return q


def tree_clips(rig):
    clips = {}
    clips["Idle"] = [tree_pose(rig, f / FPS) for f in range(4 * FPS)]
    n = int(2.0 * FPS)
    clips["Walk"] = [tree_pose(rig, f / FPS, walk=f / n, idle=0) for f in range(n)]
    # Attack: shakes its crown, raises the right arm high and back, slams it down in front, then rights itself
    T = 1.9
    frames = []
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        up_ = pulse(t, .25, .80, .80, .95)
        slam = pulse(t, .80, .98, 1.25, 1.85)
        shake = pulse(t, 0, .1, .35, .5)
        ex = {"Crown": turn(.10 * shake * np.sin(t * 60), 0, .12 * shake * np.sin(t * 47)),
              "Chest": turn(-.12 * up_ + .30 * slam, .30 * up_ - .25 * slam), "Spine": turn(-.05 * up_ + .15 * slam, .10 * up_ - .1 * slam),
              "UpperArmR": turn(-2.7 * up_ - 1.15 * slam, 0, -.35 * up_ + .15 * slam), "ForeArmR": turn(-.9 * up_ + .2 * slam),
              "UpperArmL": turn(.25 * up_ - .2 * slam, 0, .2 * up_), "Head": turn(-.15 * up_ + .25 * slam),
              "hips_move": np.array([0, -.10 * slam, 0]) * TREE_S}
        frames.append(tree_pose(rig, t / T * 4.0, extra=ex))
    clips["Attack"] = frames
    # Hit
    T = .75
    frames = []
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        k = np.exp(-((t - .12) / .12) ** 2) if t > .12 else ease(0, .12, t)
        k = k * (1 - ease(.55, .75, t))
        ex = {"Chest": turn(-.22 * k, .08 * k), "Spine": turn(-.10 * k), "Head": turn(-.30 * k, -.1 * k), "Crown": turn(-.15 * k, 0, .1 * k * np.sin(t * 50)),
              "UpperArmL": turn(-.35 * k, 0, .25 * k), "UpperArmR": turn(-.30 * k, 0, -.25 * k), "hips_move": np.array([0, 0, -.06 * k]) * TREE_S}
        frames.append(tree_pose(rig, t / T * 4.0, extra=ex))
    clips["Hit"] = frames
    # Death: shudders, the roots tear up, it falls backwards like a felled tree
    T = 2.8
    frames = []
    pivot = np.array([0, 0, -.45]) * TREE_S
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        shud = pulse(t, 0, .15, .55, .8)
        fall = ease(.6, 2.15, t) ** 1.7
        a = -1.42 * fall + .05 * np.sin(np.clip((t - 2.15) / .3, 0, 1) * np.pi) * (t > 2.15)
        R = rx(a)
        hips = rig.at[rig.index["Hips"]]
        mv = pivot + R @ (hips - pivot) - hips
        ex = {"hips": R, "hips_move": mv, "free_legs": True, "ShinL": turn(-.25 * fall), "ShinR": turn(-.25 * fall), "feet": rx(a * .3),
              "Chest": turn(.05 * shud * np.sin(t * 40) + .12 * fall), "Head": turn(.22 * fall), "Crown": turn(.1 * shud * np.sin(t * 55) + .15 * fall),
              "UpperArmL": turn(-1.4 * fall, 0, .5 * fall), "UpperArmR": turn(-1.2 * fall, 0, -.6 * fall), "ForeArmL": turn(-.4 * fall), "ForeArmR": turn(-.5 * fall)}
        frames.append(tree_pose(rig, (t / T * 4.0) * (1 - fall), extra=ex, idle=1 - fall))
    clips["Death"] = frames
    return clips, dict(walkSpeed=round(.95 * TREE_S / (.62 * 2.0), 3))


# =====================================================================
# frenzy mushroom (about 1.9 m)
# =====================================================================

def mush_rig():
    j = [("Root", None, (0, 0, 0)), ("Body", "Root", (0, .55, 0)), ("Stem", "Body", (0, .92, 0)), ("Cap", "Stem", (0, 1.22, 0))]
    for s, k in SIDES:
        j += [(f"Foot{s}", "Root", (k * .21, .20, 0)), (f"Shelf{s}", "Stem", (k * .27, .76, .04))]
    return Rig(j)


CAP_PROFILE = np.array([(0, 1.86), (.16, 1.85), (.30, 1.80), (.40, 1.70), (.48, 1.56), (.56, 1.42), (.65, 1.28), (.74, 1.17), (.80, 1.11), (.79, 1.06),
                        (.72, 1.05), (.58, 1.10), (.42, 1.16), (.26, 1.21)])


def mush_build():
    rig = mush_rig()
    at = lambda n: rig.at[rig.index[n]]  # noqa: E731
    skin, hung, paint = [], [], []
    prof = CAP_PROFILE if kit.LOD["k"] > .7 else CAP_PROFILE[[0, 2, 4, 6, 8, 9, 11, 13]]
    rim_rows = prof[:, 0] > .6

    def ribs(th, i):
        lobe = np.abs(np.cos(4.5 * th)) ** .7 * 2 - 1
        return 1 + .085 * lobe * min(1, prof[i, 0] / .35) + .018 * np.cos(27 * th) * rim_rows[i]

    def wave(th, i):
        return (.035 * np.cos(9 * th) + .012 * np.sin(17 * th)) * rim_rows[i]
    cap = lathe("Cap", prof, count(36, 14), "m_cap", shape=ribs, lift=wave)
    hung.append(rigid(cap, "Cap"))
    paint.append(cap)
    stem_prof = np.array([(.0, 1.30), (.30, 1.24), (.27, 1.14), (.25, 1.02), (.26, .88), (.31, .72), (.36, .58), (.37, .47), (.30, .40), (.0, .38)])
    stem = lathe("Stem", stem_prof if kit.LOD["k"] > .7 else stem_prof[[0, 1, 3, 5, 7, 9]], count(18, 9), "m_stem",
                 shape=lambda th, i: 1 + .03 * np.sin(11 * th + i))
    kit.bind(stem, ["Body", "Stem", "Cap"])
    stem.soft = .12
    skin.append(stem)
    paint.append(stem)
    for s, k in SIDES:
        foot = lump("Foot", at(f"Foot{s}") + [0, .006, .01], (.20, .205, .22), count(12, 7), count(8, 5), "m_foot", wobble=lambda th, i: 1 + .04 * np.sin(4 * th + i))
        legp = rope("Leg", [(k * .10, .50, 0), (k * .16, .38, 0), at(f"Foot{s}") + [0, .05, 0]], lambda t: .20 - .03 * t, count(10, 6), "m_foot", rep=9, step=.05, caps=(False, False))
        hung.append(rigid(foot, f"Foot{s}"))
        skin.append(along(legp, ["Body", f"Foot{s}"], [.0, .16]))
        if s == "L":
            paint.append(foot)
        # bracket fungi: three stacked shelves a side
        for i, (c, r_, tilt) in enumerate((((k * .50, .78, .04), (.30, .060, .22), .10), ((k * .55, .64, .10), (.24, .052, .18), .16), ((k * .44, .60, -.10), (.19, .045, .15), .08))):
            ax = turn(0, 0, k * tilt)
            sh = lump("Shelf", c, r_, count(12, 7), count(6, 4), "m_shelf", axes=ax, wobble=lambda th, j: 1 + .07 * np.sin(5 * th + j))
            hung.append(rigid(sh, f"Shelf{s}"))
    # spore sacs under the rim, in three bunches
    dice = np.random.default_rng(7)
    for a0 in (.0, np.pi * .62, np.pi * 1.38, np.pi):
        for i in range(count(4, 2)):
            a = a0 + dice.normal(0, .16)
            r = .56 + .10 * dice.random()
            c = np.array([np.sin(a) * r, 1.02 + .05 * dice.random() - .07 * (i % 2), np.cos(a) * r * .95])
            if abs(np.cos(a)) > .85 and np.cos(a) > 0:
                continue  # keep the face clear
            rad = .085 + .035 * dice.random()
            hung.append(rigid(lump("Sac", c, (rad, rad * 1.15, rad), count(8, 5), count(6, 4), "m_sac"), "Cap"))
    tips = {"Body": at("Stem"), "Stem": at("Cap"), "Cap": at("Cap") + [0, .3, 0]}
    return rig, tips, skin, hung, paint


def mush_pose(rig, t, walk=None, idle=1.0, ex=None):
    ex = ex or {}
    q = Pose(rig)
    q.set("Root", move=ex.get("root_move", (0, 0, 0)))
    w = TAU / 2.0
    body_rot, body_move = turn(0, 0, .03 * idle * np.sin(w * t)), np.array([0, -.015 * idle * (1 + np.sin(2 * w * t)) / 2, 0])
    feet = {}
    if walk is not None:
        ph = walk * TAU
        body_rot = turn(.06, .10 * np.sin(ph), -.14 * np.sin(ph))
        body_move = np.array([-.05 * np.sin(ph), .03 * abs(np.sin(ph)) - .02, 0])
        for s, k in SIDES:
            z, y, _ = step(walk + (0 if s == "L" else .5), .55, .34, .13)
            feet[s] = np.array([0, y, z])
    q.set("Body", world=ex.get("body", np.eye(3)) @ body_rot, move=body_move + ex.get("body_move", 0))
    q.set("Stem", local=turn(.03 * idle * np.sin(w * t + 1)) @ ex.get("Stem", np.eye(3)))
    lagk = 0 if walk is None else -.08 * np.sin(walk * TAU - .8)
    q.set("Cap", local=turn(.03 * idle * np.sin(w * t + 2), 0, lagk) @ ex.get("Cap", np.eye(3)),
          move=np.array([0, .02 * idle * np.sin(2 * w * t + .5), 0]) + ex.get("cap_move", 0))
    for s, k in SIDES:
        q.set(f"Foot{s}", world=ex.get(f"foot_rot{s}", np.eye(3)), move=feet.get(s, np.zeros(3)) + ex.get(f"foot{s}", 0))
        flap = .08 * idle * np.sin(w * t + k) + (0 if walk is None else .15 * np.sin(walk * TAU + (0 if s == "L" else np.pi)))
        q.set(f"Shelf{s}", local=turn(0, 0, k * flap) @ ex.get(f"Shelf{s}", np.eye(3)))
    return q


def mush_clips(rig):
    clips = {"Idle": [mush_pose(rig, f / FPS) for f in range(2 * FPS)]}
    n = int(1.0 * FPS)
    clips["Walk"] = [mush_pose(rig, f / FPS, walk=f / n, idle=0) for f in range(n)]
    # Attack: draws the cap tight and low, then throws it up: the spores burst out at about 0.75 s
    T = 1.5
    fr = []
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        tight = pulse(t, .05, .65, .65, .80)
        burst = pulse(t, .66, .80, .95, 1.4)
        ex = {"cap_move": np.array([0, -.16 * tight + .10 * burst, .05 * burst]), "Cap": turn(.30 * tight - .25 * burst),
              "Stem": turn(.10 * tight - .12 * burst), "body_move": np.array([0, -.07 * tight + .03 * burst, 0]),
              "ShelfL": turn(0, 0, .35 * tight - .5 * burst), "ShelfR": turn(0, 0, -.35 * tight + .5 * burst)}
        fr.append(mush_pose(rig, t / T * 2.0, ex=ex))
    clips["Attack"] = fr
    T = .6
    fr = []
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        k = (ease(0, .08, t) - ease(.12, .6, t)) * 1.0
        ex = {"body": turn(-.25 * k), "Cap": turn(-.15 * k + .06 * np.sin(t * 40) * k, 0, .1 * k), "cap_move": np.array([0, .04 * k, -.04 * k])}
        fr.append(mush_pose(rig, t / T * 2.0, ex=ex))
    clips["Hit"] = fr
    T = 1.8
    fr = []
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        wob = pulse(t, 0, .1, .4, .6)
        fall = ease(.4, 1.25, t) ** 1.5
        R = rz(-1.35 * fall + .15 * wob * np.sin(t * 30))
        pivot = np.array([-.35, 0, 0])
        body = rig.at[rig.index["Body"]]
        ex = {"body": R, "body_move": pivot + R @ (body - pivot) - body, "Cap": turn(.2 * fall, 0, -.3 * fall), "cap_move": np.array([0, -.10 * fall, 0]),
              "footR": np.array([.08, .10 * fall, 0]), "foot_rotL": rz(-.8 * fall), "footL": np.array([-.12 * fall, .25 * fall, 0])}
        fr.append(mush_pose(rig, t / T * 2.0 * (1 - fall), idle=1 - fall, ex=ex))
    clips["Death"] = fr
    return clips, dict(walkSpeed=round(.34 / (.55 * 1.0), 3))


# =====================================================================
# poison crab (about 1.9 m with the claws up, 2.6 m across the legs)
# =====================================================================

LEG_ANGLE = (.62, .20, -.20, -.58)
DROP = .16  # the body sits this much lower than in the first round, on shorter legs


def crab_rig():
    D = DROP
    j = [("Root", None, (0, 0, 0)), ("Body", "Root", (0, .62 - D, 0))]
    for s, k in SIDES:
        j += [(f"Arm1{s}", "Body", (k * .46, .58 - D, .42)), (f"Arm2{s}", f"Arm1{s}", (k * .86, .80 - D, .60)), (f"Claw{s}", f"Arm2{s}", (k * .90, 1.15 - D, .57)),
              (f"Pincer{s}", f"Claw{s}", (k * .76, 1.44 - D, .55))]
        for i, a in enumerate(LEG_ANGLE):
            o = np.array([np.cos(a) * k, 0, np.sin(a)])
            hip = np.array([k * .60, .55 - D, .32 - .22 * i]) + o * .06
            j += [(f"Leg{i}A{s}", "Body", tuple(hip)), (f"Leg{i}B{s}", f"Leg{i}A{s}", tuple(hip + o * .24 + [0, .16, 0])),
                  (f"Leg{i}C{s}", f"Leg{i}B{s}", tuple(hip + o * .46 + [0, -.03, 0]))]
    return Rig(j)


def leg_tip(rig, s, i):
    k = 1 if s == "L" else -1
    a = LEG_ANGLE[i]
    o = np.array([np.cos(a) * k, 0, np.sin(a)])
    c = rig.at[rig.index[f"Leg{i}C{s}"]]
    return c + o * .08 + [0, -c[1] + .006, 0]


def crab_build():
    rig = crab_rig()
    at = lambda n: rig.at[rig.index[n]]  # noqa: E731
    skin, hung, paint = [], [], []
    dice = np.random.default_rng(31)
    # the shell: a high arched carapace of cut stone, ridged along the middle like a roof, pointed at the sides and the back
    prof = np.array([(0, 1.08), (.30, .96), (.62, .79), (.92, .57), (1.0, .47), (.88, .37), (.55, .31), (0, .29)])

    def roof(th, i):
        ridge = (i in (1, 2)) * (.30 if i == 1 else .12) * np.abs(np.sin(th))
        side = np.exp(-((np.abs(np.cos(th)) - 1) / .08) ** 2) * (i in (3, 4)) * .12
        back = np.exp(-((th + np.pi / 2) / .30) ** 2) * (i in (2, 3, 4)) * .12
        return 1 + ridge + side + back
    shell = lathe("Shell", prof, 8, "c_shell", centre=(0, 0, -.02), axes=np.diag([.95, 1, .80]), shape=roof)
    p = np.array(shell.p)
    shell.p = list(p + dice.normal(0, .03, p.shape) * (p[:, 1:2] > .40))
    shell = facet(shell)
    hung.append(rigid(shell, "Body"))
    paint.append(shell)

    def plate(th, y, radii, seed):
        r = np.interp(y, prof[4::-1, 1], prof[4::-1, 0]) * roof(th, 1 if y > .9 else 2 if y > .7 else 3) ** .5
        c = np.array([.95 * r * np.cos(th), y, .80 * r * np.sin(th) - .02])
        up = unit(np.array([c[0] / .95 ** 2, (c[1] - .29) / .75 ** 2, (c[2] + .02) / .80 ** 2]))
        c = c + up * radii[1] * .35
        e1 = unit(np.cross(up, [0, 0, 1]))
        axes = np.column_stack([e1, up, np.cross(e1, up)])
        pl = lump("Plate", c, radii, count(6, 5), count(4, 3), "c_rock", axes=axes)
        q = np.array(pl.p)
        pl.p = list(q + np.random.default_rng(seed).normal(0, .018, q.shape))
        return facet(pl)
    # raised blocks of rock on the back, as in the drawing
    for i, (th, y, r_) in enumerate(((.35, .86, (.24, .10, .20)), (np.pi - .35, .86, (.24, .10, .20)), (-.55, .82, (.24, .10, .20)), (-np.pi + .55, .82, (.24, .10, .20)),
                                     (np.pi / 2, .84, (.22, .09, .14)), (-np.pi / 2, .86, (.20, .09, .22)), (0, .62, (.16, .08, .24)), (np.pi, .62, (.16, .08, .24)),
                                     (.95, .66, (.18, .08, .16)), (np.pi - .95, .66, (.18, .08, .16)))):
        hung.append(rigid(plate(th, y, r_, 40 + i), "Body"))
    # mouth parts under the brow, and the eyes on their stalks
    for s, k in SIDES:
        for z, l in ((.74, .16), (.68, .12)):
            mp = rope("Mouth", [(k * .08, .40, z), (k * .09, .33, z + .03), (k * .05, .25 - l * .3, z + .02)], lambda t: .035 - .028 * t, count(5, 3), "c_limb", rep=9, step=.06)
            hung.append(rigid(mp, "Body"))
        st = rope("Stalk", [(k * .17, .44, .70), (k * .20, .58, .78), (k * .22, .68, .82)], lambda t: .028 + 0 * t, count(5, 3), "c_limb", rep=9, step=.05)
        hung.append(rigid(st, "Body"))
        hung.append(rigid(lump("Eye", (k * .23, .71, .83), (.05, .055, .05), count(8, 5), count(6, 4), "c_eye"), "Body"))
        # the claw arm
        keys = [(k * .34, .56 - DROP, .34), at(f"Arm1{s}"), (k * .68, .66 - DROP, .53), at(f"Arm2{s}"), (k * .93, .98 - DROP, .60), at(f"Claw{s}")]
        arm = rope("Arm", keys, lambda t: .10 - .02 * t + .015 * np.exp(-((t - .5) / .06) ** 2), count(8, 5), "c_limb", rep=.45, step=.06, caps=(True, True))
        mids = [at(f"Arm1{s}") - [k * .05, 0, .03], (at(f"Arm1{s}") + at(f"Arm2{s}")) / 2, (at(f"Arm2{s}") + at(f"Claw{s}")) / 2, at(f"Claw{s}") + [0, .05, 0]]
        skin.append(along(arm, ["Body", f"Arm1{s}", f"Arm2{s}", f"Claw{s}"], centres_on(arm.path, mids)))
        # the hand: a cut-stone box, then the great hooked finger turning in over the top
        w = at(f"Claw{s}")
        hand = rope("Hand", [w + [0, -.04, 0], w + [-k * .02, .18, -.01], w + [-k * .08, .40, -.03], w + [-k * .16, .50, -.05]],
                    lambda t: np.c_[.15 + .09 * np.sin(t * np.pi) - .05 * t, .19 + .11 * np.sin(t * np.pi) - .06 * t], count(5, 4), "c_chela", rep=9, step=.09,
                    up=(0, 0, 1), caps=(True, True), bulge=.15)
        q = np.array(hand.p)
        hand.p = list(q + np.random.default_rng(7).normal(0, .022, q.shape))
        hand = facet(hand)
        hung.append(rigid(hand, f"Claw{s}"))
        if s == "L":
            paint.append(hand)
        tip0 = w + [-k * .18, .52, -.04]
        fang = rope("Fang", [tip0, tip0 + [-k * .10, .17, .03], tip0 + [-k * .26, .25, .05], tip0 + [-k * .42, .19, .07], tip0 + [-k * .50, .08, .08]],
                    lambda t: .085 * (1 - t) ** .8 + .006, count(8, 5), "c_fang", rep=9, step=.05)
        hung.append(rigid(fang, f"Claw{s}"))
        pin = at(f"Pincer{s}")
        small = rope("Pincer", [pin, pin + [-k * .12, .05, .02], pin + [-k * .24, .03, .04], pin + [-k * .30, -.04, .05]], lambda t: .055 * (1 - t) ** .8 + .005,
                     count(7, 4), "c_fang", rep=9, step=.05)
        hung.append(rigid(small, f"Pincer{s}"))
        # rock blocks on the outside of the hand, and saw teeth along the inner edges of both fingers
        for c, nrm, r_ in ((w + [k * .245, .22, 0], (k, .15, 0), (.17, .06, .16)), (w + [k * .09, .28, .195], (k * .3, .2, 1), (.16, .055, .13)),
                           (w + [k * .07, .26, -.205], (k * .3, .2, -1), (.16, .055, .13)), (w + [-k * .08, .38, .04], (-k * .6, .8, 0), (.13, .05, .13))):
            up = unit(np.array(nrm, float))
            e1 = unit(np.cross(up, [0, 0, 1]))
            pl = lump("Plate", c, r_, count(6, 5), count(4, 3), "c_rock", axes=np.column_stack([e1, up, np.cross(e1, up)]))
            hung.append(rigid(facet(pl), f"Claw{s}"))
        for finger, other, bone, rad, idx in ((fang, small, f"Claw{s}", lambda t: .085 * (1 - t) ** .8 + .006, (.30, .42, .54, .66, .78)),
                                              (small, fang, f"Pincer{s}", lambda t: .055 * (1 - t) ** .8 + .005, (.30, .50, .70))):
            path = np.asarray(finger.path)
            aim_at = np.asarray(other.path)[len(other.path) // 2]
            for f_ in idx[:count(len(idx), 3)]:
                i = int(f_ * (len(path) - 1))
                tang = unit(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
                inward = aim_at - path[i]
                inward = unit(inward - tang * (inward @ tang))
                base = path[i] + inward * rad(f_) * .7
                tip = base + inward * .075 - tang * .025
                tooth = rope("Tooth", [base, (base + tip) / 2, tip], lambda t: .024 * (1 - t) + .003, count(4, 3), "c_toe", rep=9, step=.05)
                hung.append(rigid(tooth, bone))
        # legs: jointed, with pale bands at the joints, ending in long hooked points
        for i in range(4):
            A, B, C = at(f"Leg{i}A{s}"), at(f"Leg{i}B{s}"), at(f"Leg{i}C{s}")
            T = leg_tip(rig, s, i)
            for a_, b_, r0, r1, bone in ((A, B, .100, .086, f"Leg{i}A{s}"), (B, C, .088, .072, f"Leg{i}B{s}")):
                d = unit(b_ - a_)
                seg = rope("Leg", [a_ - d * .02, (a_ + b_) / 2 + [0, .02, 0], b_ + d * .02], lambda t, r0=r0, r1=r1: np.c_[r0 + (r1 - r0) * t, (r0 + (r1 - r0) * t) * 1.25],
                           count(7, 5), "c_limb", rep=.45, step=.08, up=(0, 1, 0), caps=(True, True))
                hung.append(rigid(seg, bone))
            d = unit(T - C)
            o = unit((T - C) * [1, 0, 1])
            K = C + (T - C) * .30
            base = rope("Leg", [C - d * .02, K], lambda t: np.c_[.074 - .010 * t, (.074 - .010 * t) * 1.2], count(7, 5), "c_limb", rep=.45, step=.08, up=(0, 1, 0), caps=(True, True))
            hung.append(rigid(base, f"Leg{i}C{s}"))
            hook = rope("Toe", [K, K + (T - K) * .5 + o * .045 + [0, .02, 0], T], lambda t: .066 * (1 - t) ** 1.15 + .003, count(7, 5), "c_toe", rep=9, step=.05)
            hung.append(rigid(hook, f"Leg{i}C{s}"))
            for c, r_, dd, bone in ((B, .102, unit(C - B), f"Leg{i}B{s}"), (C, .086, d, f"Leg{i}C{s}"), ((A + B) / 2 + [0, .02, 0], .100, unit(B - A), f"Leg{i}A{s}"),
                                    ((B + C) / 2 + [0, .02, 0], .086, unit(C - B), f"Leg{i}B{s}"), (K, .078, d, f"Leg{i}C{s}")):
                band = rope("Band", [c - dd * .025, c + dd * .025], lambda t, r_=r_: np.c_[r_ + 0 * t, r_ * 1.22 + 0 * t], count(7, 5), "c_band", rep=9, step=.05,
                            up=(0, 1, 0), caps=(False, False))
                hung.append(rigid(band, bone))
    tips = {"Body": at("Body") + [0, .2, 0]}
    return rig, tips, skin, hung, paint


def crab_pose(rig, t, walk=None, idle=1.0, ex=None):
    ex = ex or {}
    q = Pose(rig)
    q.set("Root", move=ex.get("root_move", (0, 0, 0)))
    w = TAU / 2.0
    bob = .015 * idle * np.sin(2 * w * t)
    body_rot = turn(.02 * idle * np.sin(w * t), .03 * idle * np.sin(w * t + 1))
    tips = {}
    if walk is not None:
        bob = .025 * np.cos(walk * 2 * TAU)
        body_rot = turn(.03, 0, .04 * np.sin(walk * TAU))
        for s, k in SIDES:
            for i in range(4):
                group = (i % 2) ^ (s == "R")
                z, y, _ = step(walk + .5 * group + .08 * i, .55, .26, .10)
                tips[(s, i)] = np.array([0, y, z])
    body_rot = ex.get("body", np.eye(3)) @ body_rot
    body_move = np.array([0, bob, 0]) + ex.get("body_move", 0)
    q.set("Body", world=body_rot, move=body_move)
    for s, k in SIDES:
        q.set(f"Arm1{s}", local=turn(.05 * idle * np.sin(w * t + k), .05 * idle * np.sin(w * t + 1 + k)) @ ex.get(f"Arm1{s}", np.eye(3)))
        q.set(f"Arm2{s}", local=turn(.04 * idle * np.sin(w * t + 2 + k)) @ ex.get(f"Arm2{s}", np.eye(3)))
        q.set(f"Claw{s}", local=turn(0, 0, k * .06 * idle * np.sin(w * t + 3 + k)) @ ex.get(f"Claw{s}", np.eye(3)))
        snap = .25 * idle * max(0, np.sin(w * t * 1 + k * 1.3)) ** 8
        q.set(f"Pincer{s}", local=rz(-k * (.15 + snap)) @ ex.get(f"Pincer{s}", np.eye(3)))
        for i in range(4):
            names = [f"Leg{i}A{s}", f"Leg{i}B{s}", f"Leg{i}C{s}"]
            A0, B0, C0 = (rig.at[rig.index[n]] for n in names)
            T0 = leg_tip(rig, s, i)
            hip = q.set(names[0], local=np.eye(3))
            fold = ex.get("fold", 0.0)
            if fold > 0:
                # dying: the legs curl in under the body, each about its own hinge
                hinge = np.cross(unit((T0 - A0) * [1, 0, 1]), UP)
                q.set(names[0], local=about(hinge, -.25 * fold))
                q.set(names[1], local=about(hinge, -1.35 * fold))
                q.set(names[2], local=about(hinge, -.9 * fold))
                continue
            target = T0 + tips.get((s, i), np.zeros(3)) + ex.get("tip", 0)
            target = np.array([target[0], max(target[1], 0.0) if (s, i) not in tips else target[1], target[2]])
            ankle_goal = target + (C0 - T0)
            o_rest = unit((T0 - A0) * [1, 0, 1])
            o_now = unit((target - hip) * [1, 0, 1])
            hinge_r, hinge_n = np.cross(o_rest, UP), np.cross(o_now, UP)
            knee, ankle, _ = reach(hip, ankle_goal, length(B0 - A0), length(C0 - B0), UP * 1.0 + o_now * .2)
            q.set(names[0], world=aim2(B0 - A0, knee - hip, hinge_r, hinge_n))
            q.set(names[1], world=aim2(C0 - B0, ankle - knee, hinge_r, hinge_n))
            q.set(names[2], world=aim2(T0 - C0, target - ankle, hinge_r, hinge_n))
    return q


def crab_clips(rig):
    clips = {"Idle": [crab_pose(rig, f / FPS) for f in range(2 * FPS)]}
    n = int(.9 * FPS)
    clips["Walk"] = [crab_pose(rig, f / FPS, walk=f / n, idle=0) for f in range(n)]
    T = 1.3
    fr = []
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        rise = pulse(t, .05, .45, .45, .60)
        hit = pulse(t, .48, .62, .80, 1.25)
        ex = {"body": turn(-.12 * rise + .15 * hit), "body_move": np.array([0, .05 * rise - .01 * hit, .10 * hit])}
        for s, k in SIDES:
            ex[f"Arm1{s}"] = turn(-.35 * rise + .42 * hit, k * -.15 * hit)
            ex[f"Arm2{s}"] = turn(-.30 * rise + .70 * hit)
            ex[f"Claw{s}"] = turn(.2 * rise + .5 * hit)
            ex[f"Pincer{s}"] = rz(-k * (.45 * rise - .30 * hit))
        fr.append(crab_pose(rig, t / T * 2.0, ex=ex))
    clips["Attack"] = fr
    T = .6
    fr = []
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        k_ = ease(0, .07, t) - ease(.12, .6, t)
        ex = {"body": turn(-.18 * k_, 0, .08 * k_ * np.sin(t * 40)), "body_move": np.array([0, .04 * k_, -.10 * k_])}
        for s, k in SIDES:
            ex[f"Arm1{s}"] = turn(-.25 * k_, 0, k * .2 * k_)
        fr.append(crab_pose(rig, t / T * 2.0, ex=ex))
    clips["Hit"] = fr
    T = 1.8
    fr = []
    for f in range(int(T * FPS) + 1):
        t = f / FPS
        shud = pulse(t, 0, .1, .4, .6)
        drop = ease(.35, 1.0, t)
        ex = {"body": turn(.10 * drop, 0, .05 * shud * np.sin(t * 45) + .10 * drop), "body_move": np.array([0, -.26 * drop, 0]), "fold": ease(.3, 1.2, t)}
        for s, k in SIDES:
            ex[f"Arm1{s}"] = turn(.5 * drop, 0, k * -.35 * drop)
            ex[f"Arm2{s}"] = turn(.7 * drop)
            ex[f"Claw{s}"] = turn(.5 * drop)
            ex[f"Pincer{s}"] = rz(k * .2 * drop)
        fr.append(crab_pose(rig, t / T * 2.0 * (1 - drop), idle=1 - drop, ex=ex))
    clips["Death"] = fr
    return clips, dict(walkSpeed=round(.26 / (.55 * .9), 3))


# =====================================================================
# paint
# =====================================================================

BARK, BARK_DARK, BARK_LIGHT = hexc("9A7350"), hexc("5A3D27"), hexc("CDA676")
MOSS, MOSS_DARK, FLOWER = hexc("7E913C"), hexc("55682A"), hexc("9DB2F2")


def bark2d(u, v, seed=0):
    p = kit.flat(u * 2, v * 4, seed)
    warp = fbm(p, 2.0, seed) - .5
    strands = np.abs(np.sin((v * 9 + warp * 1.2 + u * .15) * np.pi))
    out = mix(BARK_DARK, BARK, smooth(.05, .45, strands))
    out = mix(out, BARK_LIGHT, smooth(.75, .98, strands) * .7)
    knots = fbm(kit.flat(u * 6, v * 8, seed + 3), 1.0, seed + 3)
    out = mix(out, BARK_DARK * .8, smooth(.68, .76, knots) * .6)
    moss = smooth(.66, .71, fbm(kit.flat(u * 1.5, v * 2.5, seed + 9), 1.0, seed + 9))
    out = mix(out, mix(MOSS, MOSS_DARK, smooth(.4, .6, noise(kit.flat(u * 20, v * 20, 1), 1.0, 2))), moss * .85)
    dots = smooth(.80, .86, noise(kit.flat(u * 30, v * 40, 5), 1.0, 5)) * moss
    return mix(out, FLOWER, dots)


def paint_bark(p, n, u, v):
    return bark2d(u, v, 1)


paint_bark.flat = True


def bark3d(p, n):
    ang = np.arctan2(p[:, 0], p[:, 2])
    warp = fbm(p, 3.0, 4) - .5
    strands = np.abs(np.sin((ang * 5 / np.pi + warp * 1.5 + p[:, 1] * .4) * np.pi))
    out = mix(BARK_DARK, BARK, smooth(.05, .45, strands))
    out = mix(out, BARK_LIGHT, smooth(.75, .98, strands) * .7)
    moss = smooth(.62, .68, fbm(p, 1.6, 9)) * smooth(-.2, .5, n[:, 1])
    out = mix(out, mix(MOSS, MOSS_DARK, smooth(.4, .6, noise(p, 25.0, 2))), moss * .85)
    return mix(out, FLOWER, smooth(.82, .88, noise(p, 30.0, 5)) * moss)


def paint_torso(p, n, u, v):
    p = p / TREE_S
    out = bark3d(p, n)
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    # the dark hollow in the chest, pointed at the bottom
    wide = np.clip((y - 2.22) * .60, 0, .24)
    hollow = (z > 0) * smooth(.02, -.02, np.abs(x) - wide) * smooth(2.22, 2.30, y) * smooth(2.88, 2.80, y)
    out = mix(out, hexc("2A170C"), hollow * .95)
    rim = (z > 0) * smooth(.05, .0, np.abs(np.abs(x) - wide)) * smooth(2.2, 2.3, y) * smooth(2.9, 2.8, y)
    out = mix(out, BARK_LIGHT, rim * .5)
    return kit.cel(out, n, dark=.80)


def paint_face(p, n, u, v):
    p = p / TREE_S
    out = bark3d(p, n)
    x, y, z = p[:, 0] / 1.3, p[:, 1], p[:, 2]
    front = smooth(.0, .5, n[:, 2])
    for k in (1, -1):
        e = (p - [k * .125, 3.47, .28]) / [.058, .028, .10]
        r = np.sqrt((e ** 2).sum(1))
        out = mix(out, hexc("2A170C"), smooth(1.5, 1.1, r) * front)
        out = mix(out, hexc("FFB347"), smooth(1.0, .6, r) * front)
        out = mix(out, hexc("FFF0B0"), smooth(.45, .2, r) * front)
        brow = stroke_line(x, y, [(k * .02, 3.50), (k * .10, 3.54), (k * .18, 3.53)], .018)
        out = mix(out, hexc("3A2414"), brow * front)
    mouth = stroke_line(x, y, [(-.10, 3.24), (-.04, 3.22), (.04, 3.22), (.10, 3.24)], .014) * front
    out = mix(out, hexc("2A170C"), mouth)
    for k in (1, -1):
        cheek = stroke_line(x, y, [(k * .13, 3.38), (k * .15, 3.28), (k * .13, 3.18)], .010) * front
        out = mix(out, BARK_DARK, cheek * .8)
    return kit.cel(out, n, dark=.80)


def stroke_line(x, y, pts, w):
    best = np.full(len(x), 9.0)
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - dx * t, y - ay - dy * t))
    return smooth(w, w * .4, best)


def paint_moss(p, n, u, v):
    p = p / TREE_S
    k = fbm(p, 9.0, 3)
    out = mix(MOSS_DARK, MOSS, smooth(.35, .65, k))
    out = mix(out, hexc("A4B456"), smooth(.65, .8, k) * .6)
    out = mix(out, MOSS_DARK * .8, smooth(-.2, -.6, n[:, 1]))
    fl = smooth(.83, .88, noise(p, 22.0, 8)) * smooth(0, .4, n[:, 1])
    out = mix(out, FLOWER, fl)
    out = mix(out, hexc("FFF6C0"), smooth(.90, .93, noise(p, 22.0, 8)) * fl)
    return kit.cel(out, n, dark=.82)


def paint_leaf(p, n, u, v):
    out = mix(hexc("D9792C"), hexc("F2B254"), smooth(.0, .8, u))
    vein = smooth(.035, .01, np.abs(v - .5)) + smooth(.03, .01, np.abs(np.abs(v - .5) - (u - .25) * .5)) * (u > .25) * .6
    out = mix(out, hexc("A4501E"), np.clip(vein, 0, 1) * .7)
    out = mix(out, hexc("6E3A18"), smooth(.12, .0, u))
    return out


paint_leaf.flat = True


def paint_hollow(p, n, u, v):
    k = fbm(kit.flat(u * 3, v * 3, 4), 1.0, 4)
    return mix(hexc("140B05"), hexc("3A2410"), smooth(.3, .8, k) * .6)


paint_hollow.flat = True


def paint_leafball(p, n, u, v):
    p = p / TREE_S
    k = fbm(p, 7.0, 4)
    cells = noise(p, 16.0, 6)
    out = mix(hexc("B85A22"), hexc("E08A34"), smooth(.35, .62, k))
    out = mix(out, hexc("F5B85A"), smooth(.62, .78, cells) * smooth(-.2, .6, n[:, 1]))
    out = mix(out, hexc("7A3714"), smooth(.30, .18, cells) * .8)
    return kit.cel(out, n, dark=.78)


def paint_cap(p, n, u, v):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    ang = np.arctan2(x, z)
    rr = np.hypot(x, z)
    top = smooth(-.15, .15, n[:, 1] + .05 * (rr > .7))
    rib = np.cos(9 * ang)
    base = mix(hexc("A93220"), hexc("D9502C"), smooth(-.6, .9, rib))
    base = mix(base, hexc("EE7A3E"), smooth(.55, .8, fbm(np.c_[ang * 3, y * 6, rr * 4], 1.0, 4)) * .55)
    streak = fbm(np.c_[ang * 12, y * 2.5, np.zeros_like(y)], 1.0, 6)
    base = mix(base, hexc("8A2618"), smooth(.55, .7, streak) * .5)
    lip = smooth(.66, .78, rr) * smooth(1.25, 1.10, y)
    base = mix(base, hexc("E0603A"), lip * .5)
    ruff = np.abs(np.sin(ang * 40)) * lip
    base = mix(base, hexc("8E2A1A"), smooth(.85, 1.0, ruff) * .6)
    # gills underneath
    gill = np.abs(np.sin(ang * 46))
    under = mix(hexc("EBDDBE"), hexc("B8A27A"), smooth(.75, 1.0, gill) * .8)
    under = mix(under, hexc("8F7550"), smooth(.35, .2, rr) * .3)
    out = mix(under, base, top)
    return kit.cel(out, n, dark=.78)


def paint_stem(p, n, u, v):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    ang = np.arctan2(x, z)
    fib = np.abs(np.sin(ang * 22 + fbm(p, 6.0, 2) * 3))
    out = mix(hexc("E9DCC0"), hexc("F6EEDA"), smooth(.4, 1, fib))
    f1, f2 = worley_(p, 9.0, 3)
    veins = smooth(.06, .015, f2 - f1) * smooth(.78, .45, y)
    out = mix(out, hexc("B7A57C"), veins * .75)
    out = mix(out, hexc("C9B892"), smooth(1.15, 1.28, y) * .5)
    front = smooth(.2, .6, n[:, 2])
    for k in (1, -1):
        e = (p - [k * .080, .93, 0]) / [.034, .060, 1]
        r = np.hypot(e[:, 0], e[:, 1])
        out = mix(out, hexc("2E1A10"), smooth(1.0, .8, r) * front)
        out = mix(out, hexc("7A4A28"), smooth(.6, .3, r) * front * .6)
        hl = np.hypot(e[:, 0] + .3, e[:, 1] - .35)
        out = mix(out, hexc("FFFFFF"), smooth(.32, .18, hl) * front)
    return kit.cel(out, n, dark=.84)


def paint_foot(p, n, u, v):
    f1, f2 = worley_(p, 10.0, 5)
    out = mix(hexc("E6D9BB"), hexc("F2E9D2"), smooth(.0, .5, n[:, 1]))
    out = mix(out, hexc("B3A278"), smooth(.06, .015, f2 - f1) * .7)
    moss = smooth(.30, .10, p[:, 1]) * smooth(.4, .6, fbm(p, 8.0, 2))
    out = mix(out, hexc("9AA85A"), moss * .8)
    return kit.cel(out, n, dark=.84)


def paint_shelf(p, n, u, v):
    top = u < .5
    r = np.where(top, u * 2, (1 - u) * 2)
    bands = np.sin(r * 18)
    t = mix(hexc("A44A22"), hexc("D9873E"), smooth(-.4, .6, bands))
    t = mix(t, hexc("F0D4A0"), smooth(.80, .95, r))
    b = mix(hexc("EAD8B0"), hexc("C9B285"), smooth(.85, 1.0, r) * .5)
    return np.where(top[:, None], t, b)


paint_shelf.flat = True


def paint_sac(p, n, u, v):
    out = mix(hexc("F7C45A"), hexc("E08A20"), smooth(.2, .9, u))
    dots = smooth(.72, .80, noise(kit.flat(u * 18, v * 30, 2), 1.0, 2))
    out = mix(out, hexc("FFE59A"), dots * .8)
    out = mix(out, hexc("FFFFFF"), smooth(.22, .10, np.hypot(u - .22, (v - .3) * .6)) * .8)
    return out


paint_sac.flat = True


def worley_(p, freq, seed=0):
    q = p * freq
    cell = np.floor(q).astype(np.int64)
    f1, f2 = np.full(len(p), 9.0), np.full(len(p), 9.0)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = cell + [dx, dy, dz]
                jit = np.stack([kit._hash(c, seed + k) for k in range(3)], 1)
                d = length(q - (c + jit))
                f2 = np.where(d < f1, f1, np.minimum(f2, d))
                f1 = np.minimum(f1, d)
    return f1, f2


STONE, STONE_DARK, STONE_LIGHT, VEIN = hexc("3C5A50"), hexc("22362F"), hexc("6E8C78"), hexc("62E0D2")


def stone(p, n, seed=1, freq=6.0):
    f1, f2 = worley_(p, freq, seed)
    k = fbm(p, 5.0, seed)
    out = mix(STONE_DARK, STONE, smooth(.2, .8, k))
    out = mix(out, STONE_LIGHT, smooth(.6, .9, k) * .5 * smooth(0, .6, n[:, 1]))
    vein = smooth(.045, .012, f2 - f1) * smooth(.45, .60, fbm(p, 2.5, seed + 7))
    out = mix(out, VEIN, vein * .85)
    out = mix(out, mix(STONE_DARK, VEIN, .35), smooth(.66, .74, fbm(p, 4.0, seed + 11)) * .5)
    moss = smooth(.58, .66, fbm(p, 3.0, seed + 4)) * smooth(.3, .8, n[:, 1])
    out = mix(out, hexc("6E8C3C"), moss * .8)
    return out


def paint_shell(p, n, u, v):
    out = stone(p, n)
    below = smooth(-.1, -.4, n[:, 1])
    plates = np.abs(np.sin(p[:, 2] * 22))
    under = mix(hexc("A8A57A"), hexc("7C7A55"), smooth(.85, 1, plates))
    out = mix(out, under, below)
    return kit.cel(out, n, dark=.74, soft=.06)


def paint_rock(p, n, u, v):
    q = kit.flat(u * 1.5, v * 1.5, 6)
    return stone(q, np.tile([0, 1.0, 0], (len(u), 1)), 5, 4.0)


paint_rock.flat = True


def paint_band(p, n, u, v):
    out = mix(hexc("C2BE92"), hexc("8E8C62"), smooth(.2, .0, np.minimum(u, 1 - u)) * .8)
    return mix(out, hexc("5E6A48"), smooth(.35, .5, np.abs(v - .5)) * .5)


paint_band.flat = True


def paint_chela(p, n, u, v):
    return kit.cel(stone(p, n, 3, 9.0), n, dark=.74, soft=.06)


def paint_limb(p, n, u, v):
    out = mix(hexc("5E6A48"), hexc("8C9668"), smooth(.25, .0, np.minimum(v, 1 - v)) * .7 + .15)
    band = (u % 1.0)
    out = mix(out, hexc("3E4632"), smooth(.10, .0, band) + smooth(.90, 1.0, band))
    out = mix(out, hexc("B2B088"), smooth(.4, .5, v) * smooth(.6, .5, v) * .5)
    moss = smooth(.62, .7, fbm(kit.flat(u * 3, v * 4, 2), 1.0, 2))
    return mix(out, hexc("6E8C3C"), moss * .7)


paint_limb.flat = True


def paint_fang(p, n, u, v):
    out = mix(hexc("4E6A2A"), hexc("C8E04A"), smooth(.05, .65, u))
    out = mix(out, hexc("ECF59A"), smooth(.7, 1.0, u) * .6)
    spots = smooth(.70, .78, noise(kit.flat(u * 14, v * 10, 3), 1.0, 3)) * smooth(.8, .3, u)
    out = mix(out, hexc("3E5420"), spots * .8)
    return mix(out, hexc("FFFFE0"), smooth(.06, .0, np.abs(v - .25)) * .35)


paint_fang.flat = True


def paint_toe(p, n, u, v):
    return mix(hexc("6B7650"), hexc("C9C79A"), smooth(.3, 1.0, u))


paint_toe.flat = True


def paint_eye(p, n, u, v):
    out = mix(hexc("FF9A2E"), hexc("C04A10"), smooth(.3, .9, u))
    out = mix(out, hexc("2A0A04"), smooth(.06, .02, np.abs(v - .25)) * smooth(.2, .35, u) * smooth(.8, .6, u))
    return mix(out, hexc("FFFFFF"), smooth(.20, .08, np.hypot(u - .25, v - .2)))


paint_eye.flat = True


def charts(atlas):
    atlas.chart("t_bark", 256, 256, paint_bark)
    atlas.chart("t_torso", 288, 288, paint_torso)
    atlas.chart("t_face", 224, 224, paint_face)
    atlas.chart("t_moss", 160, 128, paint_moss)
    atlas.chart("t_leaf", 96, 64, paint_leaf)
    atlas.chart("t_hollow", 64, 64, paint_hollow)
    atlas.chart("m_cap", 352, 288, paint_cap)
    atlas.chart("m_stem", 256, 224, paint_stem)
    atlas.chart("m_foot", 160, 128, paint_foot)
    atlas.chart("m_shelf", 128, 128, paint_shelf)
    atlas.chart("m_sac", 64, 64, paint_sac)
    atlas.chart("c_shell", 320, 256, paint_shell)
    atlas.chart("c_chela", 192, 160, paint_chela)
    atlas.chart("c_limb", 128, 128, paint_limb)
    atlas.chart("c_fang", 128, 64, paint_fang)
    atlas.chart("c_toe", 64, 32, paint_toe)
    atlas.chart("c_eye", 32, 32, paint_eye)
    atlas.chart("c_rock", 128, 128, paint_rock)
    atlas.chart("c_band", 64, 32, paint_band)


# =====================================================================
# out
# =====================================================================

FOES = dict(treefolk=(tree_build, tree_clips), mushroom=(mush_build, mush_clips), crab=(crab_build, crab_clips))


def rigid_points(q, rig, groups):
    out = []
    for bone, mesh in groups:
        i = rig.index[bone]
        out.append(mesh["points"] @ q.world[i].T + q.place[i])
    return np.concatenate(out)


def settle(frames, rig, mesh, groups, floor=0.0):
    """Lift a pose whose lowest point went under the ground, and over the last part of a fall let it come down onto it."""
    for f, q in enumerate(frames):
        low = min(kit.lowest(mesh, rig, q), rigid_points(q, rig, groups)[:, 1].min() if groups else 9)
        land = ease(.45, .80, f / max(len(frames) - 1, 1))
        d = floor - low if low < floor else (floor - low) * land
        if abs(d) > 1e-6:
            q.move[0] = q.move[0] + np.array([0, d, 0])
            q.place = [p + np.array([0, d, 0]) for p in q.place]


def merged(parts):
    """The rigid parts of one bone as one mesh, so that each bone carries at most one extra mesh."""
    by = {}
    for p in parts:
        by.setdefault(p.bones[0], []).append(p)
    return by


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    names = [a for a in args if a in FOES] or list(FOES)
    OUT.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(exist_ok=True)
    atlas = Atlas(1024)
    charts(atlas)
    atlas.pack()
    print("atlas used", atlas.used)
    kit.LOD["k"] = 1.0
    built = {n: FOES[n][0]() for n in FOES}
    paint = [p for n in FOES for p in built[n][4]]
    for n in FOES:
        for p in built[n][2] + built[n][3]:
            if p.chart and p.chart[0] in ("t_bark", "t_leaf", "t_hollow", "m_shelf", "m_sac", "c_limb", "c_fang", "c_toe", "c_eye", "c_rock", "c_band") and p not in paint:
                paint.append(p)
    for p in paint:
        p.n = p.normals()
    pic = atlas.paint(paint)
    image = {s: kit.jpeg_bytes(pic, WORK / f"floor085_foes_{s}.jpg", s, 90) for s in (1024, 512)}
    for name in names:
        for version in ("fine", "low"):
            kit.LOD["k"] = 1.0 if version == "fine" else .5
            rig, tips, skin, hung, _ = FOES[name][0]()
            # one skinned mesh: the hard pieces are skinned whole to their one bone, so each foe is a single draw
            mesh = kit.skin_mesh(skin + hung, atlas, rig, tips)
            rmesh = []
            clips, extras = FOES[name][1](rig)
            gl = []
            settle(clips["Death"], rig, mesh, gl)
            tris = len(mesh["faces"]) + sum(len(m["faces"]) for _, _, m in rmesh)
            pts = mesh["points"]
            extras.update(height=round(float(pts[:, 1].max()), 2), clips=list(clips))
            title = f"foe_{name}" + ("" if version == "fine" else "_low")
            facts = kit.write_glb(OUT / f"{title}.glb", title, mesh, rig, image[1024 if version == "fine" else 512], clips, extras=extras, rigid=rmesh, thin=.0004)
            facts["triangles"] = tris
            kit.check(facts, 8000 if version == "fine" else 3500, 45)
            print("FOE", name, version, "triangles", tris, "joints", len(rig.names), "height", extras["height"], "walk", extras["walkSpeed"])
            for clip, frames in clips.items():
                lows = [kit.lowest(mesh, rig, q) for q in frames]
                a, b = frames[0].locals(), frames[-1].locals()
                gap = max(np.abs(a[1] - b[1]).max(), np.abs(np.abs(np.einsum("ij,ij->i", a[0], b[0])) - 1).max())
                print(f"  {clip:7s} frames {len(frames):3d} lowest {min(lows) * 1000:7.1f} mm  first-last {gap * 1000:6.1f}")


def Pose_rest(rig):
    q = Pose(rig)
    for n in rig.names:
        q.set(n)
    return q


if __name__ == "__main__":
    main()
