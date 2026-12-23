"""Skeleton and clips of the saw-brow marsh crab of floor 24. Needs only numpy.

python floor_024_crab_motion.py     writes both GLB files again from work/crab*.npz (made by build_floor_024_crab.py) and checks the clips.
Clips stay in place. Only `charge` moves the joint `root` forward; drop that track to move the crab from outside.
The big claw is the right one (-X), the small claw the left one (+X).
"""
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from floor_024_rig import FPS, Pose, Rig, blend, keys, lag, limits, norm, reach, skinned, step, turn, write_glb  # noqa: E402

# 輸出到上游共用怪物資料夾。共用檔以上游 main 為準（已含 #495 細修），
# 直接重跑會覆蓋細修版；重跑前須先確認上游版本並把細修併入本腳本。
SHARED = HERE.parent / "docs/shared/models/monsters"
WORK, OUT = HERE.parent / "work", HERE.parent / "docs/demos/floor-024"
TAU = 2 * np.pi

# ---------- skeleton ----------
# Walking legs of the left side: hip, knee, ankle, tip.
LEGS = (((.285, .275, .170), (.482, .294, .252), (.618, .165, .375), (.668, .004, .412)), ((.315, .290, .065), (.625, .342, .105), (.800, .180, .130), (.862, .004, .138)),
        ((.305, .285, -.095), (.620, .337, -.185), (.785, .172, -.240), (.842, .004, -.258)), ((.255, .280, -.235), (.470, .325, -.405), (.580, .165, -.505), (.616, .004, -.540)))


def hand_frame(yaw, pitch, roll, k):
    """Rows: towards the open side (c), across the hand, along the hand (l). Without turns the hand points ahead and opens downwards."""
    return np.array([(0, -1.0, 0), (-k, 0, 0), (0, 0, 1.0)]) @ turn(pitch, yaw, roll).T


BIG = dict(side="R", k=-1, frame=hand_frame(.20, -.36, -.22, -1), shoulder=(-.285, .365, .335), elbow=(-.565, .408, .415), wrist=(-.625, .440, .520), hinge=(.041, 0, .111))
SMALL = dict(side="L", k=1, frame=hand_frame(-.52, -.06, .25, 1), shoulder=(.285, .370, .335), elbow=(.535, .376, .448), wrist=(.568, .355, .545), hinge=(.020, 0, .165))

TABLE = [("root", None, (0, 0, 0)), ("body", "root", (0, .36, 0))]
for s, k in (("L", 1), ("R", -1)):
    TABLE += [("eye" + s, "body", (.108 * k, .628, .374)), ("jaw" + s, "body", (.045 * k, .440, .505)), ("palp" + s, "body", (.064 * k, .375, .515))]
for a in (BIG, SMALL):
    s = a["side"]
    TABLE += [("armA" + s, "body", a["shoulder"]), ("armB" + s, "armA" + s, a["elbow"]), ("hand" + s, "armB" + s, a["wrist"]), ("finger" + s, "hand" + s, tuple(np.array(a["wrist"]) + np.array(a["hinge"]) @ a["frame"]))]
for s, k in (("L", 1), ("R", -1)):
    for i, row in enumerate(LEGS, 1):
        TABLE += [(f"leg{i}{n}{s}", up, (p[0] * k, p[1], p[2])) for n, up, p in zip("ABC", ("body", f"leg{i}A{s}", f"leg{i}B{s}"), row)]
RIG = Rig(TABLE)
JOINTS = {n: RIG.at[i] for n, i in RIG.index.items()}


UP = np.array([0, 1.0, 0])
STILL = np.zeros((2, 4, 3))  # shift of every foot: side (left, right), leg, x y z


# ---------- arms ----------

def point(rest, now):
    """The shortest turn from one direction to another."""
    a, b = norm(np.asarray(rest, float)), norm(np.asarray(now, float))
    v, c = np.cross(a, b), a @ b
    m = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + m + m @ m / (1 + c)


def arm_pose(arm, upper, block, along, open_, finger=0.0):
    """Turns of upper arm, wrist block and hand, seen from the body. Directions are (outwards, up, forward):
    of the upper arm, of the wrist block, along the hand, and towards its open side."""
    s, frame = arm["side"], arm["frame"]
    way = lambda v: norm(np.array(v, float) * [arm["k"], 1, 1])  # noqa: E731
    l, c = way(along), way(open_)  # noqa: E741
    c = norm(c - l * (c @ l))
    across = np.cross(l, c) * np.sign(np.cross(frame[2], frame[0]) @ frame[1])
    return (point(RIG.rest("armA" + s, "armB" + s), way(upper)), point(RIG.rest("armB" + s, "hand" + s), way(block)), np.stack([c, across, l]).T @ frame, finger)


def poses(arm, **rows):
    return dict({k: arm_pose(arm, *v) for k, v in rows.items()}, rest=(np.eye(3), np.eye(3), np.eye(3), 0.0))


ARMS = dict(
    R=poses(BIG, up=((.90, .02, .44), (.30, .93, .15), (.10, .98, .10), (-1, .0, .22), .10), wide=((.88, .03, .47), (.42, .88, .05), (.42, .90, .0), (-.9, .2, .42), .38),
            back=((.92, .11, .39), (.62, .78, .02), (.46, .86, -.18), (-.45, .2, .90), .42), strike=((.82, .07, .57), (-.10, .25, 1), (-.16, .56, .82), (-.50, -.75, .40), .30), shut=((.83, .08, .55), (-.12, .12, 1), (-.22, .40, .88), (-.55, -.75, .20), -.21),
            reach=((.80, .06, .60), (-.05, .15, 1), (.12, .16, 1), (-.93, -.36, .05), .34), snap=((.82, .06, .57), (-.12, .08, 1), (-.06, .12, 1), (-.91, -.40, .0), -.17),
            fall=((.80, .04, .60), (.15, .40, .90), (-.25, .45, .85), (-.95, .0, .1), .30), guard=((.80, .03, .60), (-.1, .45, .9), (-.45, .25, .80), (-.2, -1, .2), -.2), limp=((.72, -.05, .69), (.20, -.17, .93), (-.42, .0, .90), (-.95, .0, -.4), .25)),
    L=poses(SMALL, up=((.90, .12, .42), (.40, .90, .15), (.22, .95, .12), (-1, .0, .25), .16), wide=((.86, .14, .46), (.50, .84, .1), (.50, .86, .05), (-.9, .2, .40), .40), down=((.45, -.12, .86), (.05, -.30, .95), (-.42, -.15, .88), (-.25, -.5, -.8), .30),
            pick=((.45, -.14, .86), (.05, -.32, .95), (-.42, -.21, .87), (-.25, -.5, -.8), -.14), mouth=((.74, -.06, .67), (-.15, .10, .97), (-.97, .17, .14), (-.1, -.1, -1), -.12), leave=((.80, .02, .60), (.0, .10, 1), (-.80, .05, .60), (-.3, -.6, -.6), .15),
            guard=((.78, .05, .62), (-.2, .35, .9), (-.75, .25, .60), (-.2, -.8, .3), -.15), limp=((.66, -.18, .73), (.15, -.30, .94), (-.45, -.12, .88), (-.95, -.12, -.5), .22)))


def arms(t, side, *rows, finger=None):
    """Through (time, name of a pose) or (time, name, power): the way to it starts slowly with a power above 1 and stops hard. finger: keys on top."""
    i = int(np.clip(np.searchsorted([r[0] for r in rows], t, side="right") - 1, 0, len(rows) - 1))
    a = ARMS[side][rows[i][1]]
    if i == len(rows) - 1 or t <= rows[0][0]:
        out = list(a)
    else:
        u = (t - rows[i][0]) / (rows[i + 1][0] - rows[i][0])
        u = u ** rows[i + 1][2] if len(rows[i + 1]) > 2 else u * u * (3 - 2 * u)
        b = ARMS[side][rows[i + 1][1]]
        out = [blend(m, n, u) for m, n in zip(a[:3], b[:3])] + [a[3] + (b[3] - a[3]) * u]
    out[3] += finger if finger else 0.0
    return out


# ---------- one pose ----------

def swing(rest, now, side0, side1):
    def frame(d, s):
        s = norm(s - norm(d) * (norm(d) @ s))
        return np.c_[s, norm(d), np.cross(s, norm(d))]
    return frame(now, side1) @ frame(rest, side0).T


def solve(q):
    g = lambda k: q.get(k, 0.0)  # noqa: E731
    p = Pose(RIG)
    p.set("root", np.eye(3), move=(0, 0, g("rootz")))
    p.set("body", turn(g("bp"), g("bw"), g("br")), move=(g("bx"), g("by"), g("bz")))
    for s, k in (("L", 1), ("R", -1)):
        p.set("eye" + s, turn(g("eye") + g("eyep" + s), g("eyew"), g("eyer") - k * g("splay")))
        p.set("jaw" + s, turn(-.4 * g("jaw"), -k * g("jaw")))
        p.set("palp" + s, turn(g("palp" + s), 0, k * .5 * g("palp" + s)))
        a, b, h, finger = q.get("arm" + s, ARMS[s]["rest"])
        body, sway = p["body"], turn(*q.get("sway" + s, (0, 0, 0)))
        p.set("armA" + s, world=body @ sway @ a)
        p.set("armB" + s, world=body @ sway @ b)
        p.set("hand" + s, world=body @ sway @ turn(*q.get("turn" + s, (0, 0, 0))) @ h)
        n = np.cross((BIG if s == "R" else SMALL)["frame"][2], (BIG if s == "R" else SMALL)["frame"][0])
        m = np.array([[0, -n[2], n[1]], [n[2], 0, -n[0]], [-n[1], n[0], 0]])
        p.set("finger" + s, np.eye(3) + np.sin(finger) * m + (1 - np.cos(finger)) * m @ m)
        for i in range(4):
            leg(p, i, s, k, q.get("feet", STILL)[0 if s == "L" else 1][i], g("curl"))
    return p


def leg(p, i, s, k, shift, curl):
    """The tip is set first; the toe leans after the distance from the hip, thigh and shin follow."""
    hip0, knee0, ankle0, tip0 = (np.array(v) * [k, 1, 1] for v in LEGS[i])
    a, b, c = (f"leg{i + 1}{n}{s}" for n in "ABC")
    goal = p.place[0] + tip0 + shift
    start = p.set(a)
    flat = np.array([1.0, 0, 1.0])
    away0, away = norm((tip0 - hip0) * flat), norm((goal - start) * flat)
    side0, side = np.cross(UP, away0), np.cross(p["body"] @ UP, away)
    far = np.linalg.norm((goal - start) * flat) - np.linalg.norm((tip0 - hip0) * flat)
    la, lb = np.linalg.norm(knee0 - hip0), np.linalg.norm(ankle0 - knee0)
    rest = ankle0 - tip0
    high, inward = rest[1], -(rest @ away0)
    first = np.arctan2(inward, high) + 1.6 * far - curl
    best = None
    for more in np.linspace(0, .9, 10):
        for sign in (1, -1):
            lean = first + sign * more
            ankle = goal + np.linalg.norm([high, inward]) * (UP * np.cos(lean) - away * np.sin(lean))
            knee, ankle2, miss = reach(start, ankle, la, lb, p["body"] @ UP + .35 * away)
            if best is None or miss < best[0] - 1e-5:
                best = (miss, knee, ankle2)
        if best[0] < 1e-4:
            break
    miss, knee, ankle = best
    p.miss = max(getattr(p, "miss", 0), miss)
    p.set(a, world=swing(knee0 - hip0, knee - start, side0, side))
    p.set(b, world=swing(ankle0 - knee0, ankle - knee, side0, side))
    p.set(c, world=swing(tip0 - ankle0, goal - ankle, side0, side))


# ---------- clips ----------

def seconds(length):
    return np.arange(round(length * FPS) + 1) / FPS


def pulse(t, at, rise=.07, hold=.04, fall=.11):
    return keys(t, (at - rise, 0.0), (at, 1.0), (at + hold, 1.0), (at + hold + fall, 0.0))


def follow(frames, loop):
    """Eye stalks, feelers and fingers lag behind the body."""
    get = lambda k: np.array([q.get(k, 0.0) for q in frames])  # noqa: E731
    pitch, far, aside, high, roll = get("bp"), get("bz"), get("bx"), get("by"), get("br")
    nod = -.8 * (pitch - lag(pitch, .07, loop)) - 3.0 * (far - lag(far, .07, loop)) - 1.6 * (high - lag(high, .06, loop))
    tip = 3.0 * (aside - lag(aside, .07, loop)) - .8 * (roll - lag(roll, .07, loop))
    for q, a, b in zip(frames, np.clip(nod, -.5, .5), np.clip(tip, -.5, .5)):
        q["eye"], q["eyer"] = q.get("eye", 0) + float(a), q.get("eyer", 0) + float(b)
        for s in "LR":
            q["palp" + s] = q.get("palp" + s, 0) + float(a) * .6
    return frames


def chew(q, w, much=1.0):
    """Feelers brush in turn, the jaws work between them. w runs a whole number of times through 2 pi in a loop."""
    q["palpL"], q["palpR"] = q.get("palpL", 0) + much * (.16 * np.sin(w) + .04), q.get("palpR", 0) + much * (.16 * np.sin(w + 2.4) + .04)
    q["jaw"] = q.get("jaw", 0) + much * .14 * (.5 + .5 * np.sin(w + 1.1))
    return q


def idle():
    out = []
    for t in seconds(4):
        w, b = TAU * t / 4, TAU * t / 2
        q = dict(by=-.004 + .006 * np.sin(b), bx=.007 * np.sin(w), br=.008 * np.sin(w + .5), bp=.010 * np.sin(b - .6), eyew=.22 * np.sin(w + .4), eye=.05 * np.sin(b + 1),
                 eyepL=-1.05 * pulse(t, 1.35, .07, .05, .16), eyepR=-1.05 * pulse(t, 2.85, .07, .05, .16), splay=.05 * np.sin(w),
                 armR=arms(t, "R", (0, "rest"), finger=.14 + .14 * np.sin(w - 1.6) - .26 * pulse(t, 3.3, .10, .03, .22)),
                 armL=arms(t, "L", (0, "rest"), (.5, "rest"), (1.15, "leave"), (1.95, "leave"), (2.8, "rest"), finger=.10 + .26 * pulse(t, .95, .18, .06, .10) + .28 * pulse(t, 1.55, .16, .06, .10) - .10 * pulse(t, 2.15, .10, .06, .2)),
                 swayR=(.030 * np.sin(b - 1.0), .03 * np.sin(w - .4), 0), swayL=(.025 * np.sin(b - .5), .03 * np.sin(w), 0))
        out.append(chew(q, TAU * t * 1.5))
    return follow(out, True)


def feed():
    """The small claw picks food from the mud and brings it to the mouth; there the feelers take it over."""
    out = []
    for t in seconds(3):
        w = TAU * t / 3
        k = lambda *p: keys(t, *p)  # noqa: E731
        eat = k((.2, .35), (1.35, .35), (1.55, 1.5), (2.35, 1.5), (2.7, .35))
        q = dict(by=-.016 + k((0, 0), (.65, -.026), (.95, -.026), (1.5, .004), (2.3, .004), (3, 0)), bp=.04 + k((0, 0), (.65, .065), (.95, .065), (1.5, -.015), (2.3, -.01), (3, 0)), bw=.02 * np.sin(w), br=k((0, 0), (.7, -.03), (1.5, .012), (3, 0)),
                 eye=k((0, .06), (.6, .30), (1.0, .28), (1.5, .02), (2.4, .0), (3, .06)), eyew=k((0, .02), (.6, .16), (1.4, -.05), (2.2, -.20), (3, .02)),
                 armL=arms(t, "L", (0, "leave"), (.70, "down"), (.86, "pick"), (.98, "pick"), (1.50, "mouth"), (2.36, "mouth"), (3, "leave"), finger=.14 * k((1.85, 0), (2.0, 1), (2.2, 0))),
                 turnL=(.0, k((1.5, 0), (1.66, .05), (1.80, -.03), (1.95, .05), (2.1, -.03), (2.3, 0)), .0), armR=arms(t, "R", (0, "rest"), finger=.12 + .10 * np.sin(w)), swayR=(.02 * np.sin(w), .0, 0))
        out.append(chew(q, TAU * t * 2, eat))
    return follow(out, True)


SIDE = dict(time=16 / FPS, duty=9 / 16, travel=.30)
WALK = dict(time=32 / FPS, duty=20 / 32, travel=.14)
SPEED = {"side": SIDE["travel"] / SIDE["duty"] / SIDE["time"], "walk": WALK["travel"] / WALK["duty"] / WALK["time"]}


def feet(u, gait, axis, lift, late):
    """Two sets of four legs take turns: 1 and 3 of one side with 2 and 4 of the other; the rear pairs follow by `late`."""
    out = np.zeros((2, 4, 3))
    for side in (0, 1):
        for i in range(4):
            start = .5 * ((i + side) % 2) + late * (i > 1)
            along, up, _ = step((u - start) % 1, gait["duty"], gait["travel"], lift)
            out[side, i] = [along - (1, -1)[side] * .022 * (i in (1, 2)) if axis == 0 else 0, up, (along - .035 * (i == 0)) if axis == 2 else -.10 * (i == 0)]  # leg 1 runs further back, clear of the arm
    return out


def side():
    """Runs to its own left (+X). Played backwards it runs to the right."""
    out = []
    for t in seconds(SIDE["time"]):
        u = t / SIDE["time"]
        w = TAU * u
        q = dict(by=-.030 + .009 * np.cos(2 * w + .6), br=.035 + .014 * np.sin(2 * w), bw=.030 * np.sin(w), bx=.008 * np.sin(2 * w + 1), bp=.012 * np.sin(w + .5), feet=feet(u, SIDE, 0, .085, 1 / 16), eyew=.45, eyer=-.05,
                 armR=arms(t, "R", (0, "rest"), finger=.05), armL=arms(t, "L", (0, "rest"), finger=.05), swayR=(-.03 + .035 * np.sin(2 * w), .05, 0), swayL=(-.02 + .035 * np.sin(2 * w + .8), .04, 0))
        out.append(chew(q, w, .3))
    return follow(out, True)


def walk():
    out = []
    for t in seconds(WALK["time"]):
        u = t / WALK["time"]
        w = TAU * u
        q = dict(by=-.010 + .006 * np.cos(2 * w), br=.020 * np.sin(w), bw=.025 * np.sin(w + .8), bp=.02 + .008 * np.sin(2 * w), feet=feet(u, WALK, 2, .06, 2 / 32), eyew=.10 * np.sin(w), eye=.06,
                 armR=arms(t, "R", (0, "rest"), finger=.10 + .05 * np.sin(w)), armL=arms(t, "L", (0, "rest"), finger=.08), swayR=(.03 * np.sin(w - .6), .03 * np.sin(w), 0), swayL=(.03 * np.sin(w + 2.4), .03 * np.sin(w), 0))
        out.append(chew(q, w, .5))
    return follow(out, True)


THREAT = dict(by=.040, bz=-.055, bp=-.17)  # last pose of `threat`, first of `charge`


def threat():
    """Both claws go up by .45 s and stay; two bubble lines rise meanwhile. From 1.7 s the body draws back for the charge."""
    out = []
    for t in seconds(2):
        k = lambda *p: keys(t, *p)  # noqa: E731
        held = k((.40, 0), (.60, 1), (1.65, 1), (1.85, 0))
        w = TAU * (t - .45) / 1.1
        q = dict(by=k((0, 0), (.14, -.030), (.42, .078), (.58, .060), (1.65, .060), (2, THREAT["by"])), bz=k((0, 0), (.42, -.02), (1.65, -.02), (2, THREAT["bz"])), bp=k((0, 0), (.14, .05), (.44, -.21), (.60, -.17), (2, THREAT["bp"])),
                 br=.030 * held * np.sin(w), bx=.020 * held * np.sin(w + .4), bw=.04 * held * np.sin(w), eye=k((0, 0), (.14, -.25), (.45, .24), (2, .20)), splay=k((.1, 0), (.45, .12), (2, .12)), jaw=k((.1, 0), (.40, .45), (1.0, .30), (1.4, .50), (2, .45)),
                 palpL=k((.1, 0), (.45, .40), (2, .35)), palpR=k((.1, 0), (.45, .40), (2, .35)),
                 armR=arms(t, "R", (0, "rest"), (.10, "rest"), (.44, "wide"), (.64, "up"), (1.66, "up"), (2, "back"), finger=-.31 * pulse(t, .98, .07, .02, .16) - .31 * pulse(t, 1.36, .07, .02, .16)),
                 armL=arms(t, "L", (0, "rest"), (.14, "rest"), (.48, "wide"), (.68, "up"), (1.70, "up"), (2, "wide"), finger=-.26 * pulse(t, .90, .06, .02, .12) - .26 * pulse(t, 1.17, .06, .02, .12) - .26 * pulse(t, 1.44, .06, .02, .12)),
                 swayR=(.04 * held * np.sin(w * 2), 0, .06 * held * np.sin(w)), swayL=(.04 * held * np.sin(w * 2 + 1), 0, .06 * held * np.sin(w + .6)))
        out.append(q)
    return follow(out, False)


CHARGE = dict(forward=3.5, off=6 / FPS, stop=21 / FPS, hit=19 / FPS)
# Frames on the ground in the rush: (touch, place, leave, place), seen from the root. On the ground a foot falls back by the way of one frame.
PACE = CHARGE["forward"] / 15
RUSH = (((0, 0, 7, -PACE), (11, PACE, 13, -PACE), (17, PACE, 19, -PACE), (22, .05, 34, .05), (38, 0, 99, 0)), ((0, 0, 5, 0), (8, PACE, 10, -PACE), (14, PACE, 16, -PACE), (20, .19, 28, .19 - PACE), (32, 0, 99, 0)))
UNDER = (-.20, -.03, .04, .15)  # the fore legs land less far ahead, the rear legs less far behind


def rush(f, rows):
    """Forward and up of one foot at frame f."""
    for (_, _, left, behind), (touch, ahead, _, _) in zip(rows, rows[1:]):
        if left < f < touch:
            u = (f - left) / (touch - left)
            return behind + (ahead - behind) * u * u * (3 - 2 * u), .075 * np.sin(np.pi * u)
    touch, ahead, left, behind = next(r for r in rows if r[0] <= f <= r[2])
    go = np.clip(f, 6, 21) - np.clip(touch, 6, 21)
    return ahead - PACE * go, 0.0


def charge():
    """From the last pose of `threat`: a crouch, 3.5 m in half a second, the big claw comes down at .63 s, then a slow recovery."""
    out = []
    for t in seconds(1.9):
        f = round(t * FPS)
        k = lambda *p: keys(t, *p)  # noqa: E731
        run = k((.16, 0), (.24, 1), (.60, 1), (.70, 0))
        move = np.zeros((2, 4, 3))
        for s in (0, 1):
            for i in range(4):
                z, y = rush(f, RUSH[(i + s) % 2])
                move[s, i] = (0, y * (.5 if i == 0 else 1), z + UNDER[i] * k((.17, 0), (.27, 1), (.63, 1), (.74, 0)) * (y > 0 or 7 < f < 20))
        q = dict(rootz=CHARGE["forward"] * float(np.clip((t - CHARGE["off"]) / (CHARGE["stop"] - CHARGE["off"]), 0, 1)), feet=move,
                 by=k((0, THREAT["by"]), (.17, -.060), (.28, -.015), (.55, .010), (.66, -.060), (.85, -.050), (1.2, -.030), (1.75, 0)) + .008 * run * np.sin(TAU * f / 3), bz=k((0, THREAT["bz"]), (.17, -.085), (.24, -.07), (.33, .03), (.56, .03), (.70, .13), (.90, .10), (1.55, 0)),
                 bp=k((0, THREAT["bp"]), (.17, -.06), (.30, .02), (.52, -.10), (.65, .15), (.85, .11), (1.3, .05), (1.75, 0)), bw=k((.2, 0), (.50, -.16), (.64, .16), (.9, .12), (1.5, 0)), br=k((.3, 0), (.52, .05), (.65, -.06), (1.2, 0)),
                 eye=k((0, .20), (.17, -.10), (.30, -.45), (.60, -.50), (.80, .05), (1.3, 0)), splay=k((0, .12), (.5, .05), (1.2, 0)), jaw=k((0, .45), (.60, .55), (.75, .1), (1.2, .0)), palpL=k((0, .35), (.7, .2), (1.2, 0)), palpR=k((0, .35), (.7, .2), (1.2, 0)),
                 armR=arms(t, "R", (0, "back"), (.48, "back"), (.60, "strike", 1.8), (.65, "shut", 1), (1.0, "shut"), (1.70, "rest"), finger=.12 * k((.2, 0), (.48, 1), (.60, 0))),
                 armL=arms(t, "L", (0, "wide"), (.35, "guard"), (.75, "guard"), (1.45, "rest")), swayR=(k((.62, 0), (.68, .05), (.80, -.03), (1.0, .03), (1.5, 0)), 0, 0))
        out.append(q)
    return follow(out, False)


PINCH = dict(windup=.70, hit=.80)


def pinch():
    """0 to .70 s the big claw is drawn back and opened, it shoots out and shuts at .80, holds, and comes back."""
    out = []
    for t in seconds(1.6):
        k = lambda *p: keys(t, *p)  # noqa: E731
        q = dict(by=k((0, 0), (.45, -.040), (.70, -.048), (.81, -.015), (1.05, -.02), (1.5, 0)), bz=k((0, 0), (.45, -.085), (.70, -.10), (.81, .125), (1.05, .11), (1.5, 0)), bp=k((0, 0), (.50, -.10), (.70, -.11), (.81, .08), (1.05, .06), (1.5, 0)),
                 bw=k((0, 0), (.50, -.15), (.70, -.18), (.81, .20), (1.05, .17), (1.5, 0)), br=k((0, 0), (.50, .05), (.70, .06), (.81, -.05), (1.4, 0)), bx=k((0, 0), (.6, -.03), (.81, .03), (1.5, 0)),
                 eye=k((0, 0), (.4, .12), (.70, .15), (.80, -.35), (1.0, 0), (1.5, 0)), eyew=k((0, 0), (.5, .20), (.70, .24), (.81, -.18), (1.4, 0)), jaw=k((.1, 0), (.6, .4), (.9, .1), (1.4, 0)),
                 armR=arms(t, "R", (0, "rest"), (.48, "back"), (.70, "back"), (.78, "reach", 1.5), (.81, "snap", 1), (1.05, "snap"), (1.55, "rest"), finger=k((.48, 0), (.70, .14), (.78, 0)) - .05 * k((.95, 0), (1.0, 1), (1.08, 0))),
                 armL=arms(t, "L", (0, "rest"), (.45, "guard"), (1.0, "guard"), (1.5, "rest")), swayR=(0, .10 * k((.48, 0), (.70, -1), (.80, 0)), 0), turnR=(0, 0, k((.82, 0), (.89, .10), (.97, -.10), (1.05, 0))))
        out.append(q)
    return follow(out, False)


def hit():
    out = []
    for t in seconds(.6):
        k = lambda *p: keys(t, *p)  # noqa: E731
        hurt = k((0, 0), (.09, 1), (.18, .85), (.57, 0))
        q = dict(by=-.055 * hurt, bz=-.085 * hurt, bx=.020 * hurt, bp=-.13 * k((0, 0), (.08, 1), (.22, .35), (.5, 0)), br=.09 * hurt, bw=.10 * hurt, eye=-.95 * k((0, 0), (.07, 1), (.26, .9), (.5, 0)), splay=.1 * hurt, jaw=.5 * k((0, 0), (.08, 1), (.4, 0)),
                 armR=arms(t, "R", (0, "rest"), (.12, "guard"), (.24, "guard"), (.60, "rest")), armL=arms(t, "L", (0, "rest"), (.10, "guard"), (.24, "guard"), (.58, "rest")))
        out.append(q)
    return follow(out, False)


def death():
    """Rears once, then the legs fold one after the other, the body drops on its belly and the claws fall."""
    out = []
    for t in seconds(2.2):
        k = lambda *p: keys(t, *p)  # noqa: E731
        fold = np.zeros((2, 4, 3))
        for s, side_ in enumerate((1, -1)):
            for i in range(4):
                late = .05 * ((i * 3 + s * 2 * (i > 0)) % 4)
                go = k((.38 + late, 0), (.80 + late, 1 if i else .90), (1.05 + late, .86), (1.25 + late, .90))
                out_ = norm(np.array(LEGS[i][3]) * [1, 0, 1])
                fold[s, i] = (-out_[0] * .25 * side_ * go, .05 * np.sin(np.pi * k((.38 + late, 0), (.80 + late, 1))) + .013 * go, -out_[2] * .20 * go - .08 * go * (i == 0))
        q = dict(feet=fold, curl=k((.4, 0), (1.0, 1.15), (1.4, 1.05)), by=k((0, 0), (.16, .055), (.32, .05), (.74, -.165), (.84, -.150), (.95, -.17)), bp=k((0, 0), (.17, -.22), (.34, -.18), (.74, .05), (.95, .02), (2, .02)), br=k((0, 0), (.2, .05), (.5, -.05), (.75, .08), (1.0, .055)),
                 bz=k((0, 0), (.2, -.05), (.8, -.02)), eye=k((0, 0), (.12, -.4), (.5, .1), (.80, .55), (.95, .25), (1.5, .9), (1.7, .85)), splay=k((.6, 0), (1.5, .35)), jaw=k((0, 0), (.15, .6), (.8, .3), (1.5, .45)), palpL=k((.7, 0), (1.3, .5)), palpR=k((.8, 0), (1.5, .4)),
                 armR=arms(t, "R", (0, "rest"), (.26, "wide"), (.40, "wide"), (.66, "fall"), (1.0, "limp", 1.7), finger=k((.96, 0), (1.05, .14), (1.3, 0))), armL=arms(t, "L", (0, "rest"), (.22, "wide"), (.36, "wide"), (.78, "limp", 1.7)), soft=k((.55, 0), (.72, 1)))
        out.append(q)
    return follow(out, False)


CLIPS = dict(idle=idle, feed=feed, side=side, walk=walk, threat=threat, charge=charge, pinch=pinch, hit=hit, death=death)
LOOPS = ("idle", "feed", "side", "walk")


# ---------- checks and files ----------

def lowest(mesh, pose, names=None):
    at = np.array(RIG.names)[mesh["joints"][:, 0]]
    k = np.ones(len(at), bool) if names is None else np.isin(at, names)
    y = skinned(mesh["points"][k], mesh["joints"][k], mesh["weights"][k], RIG, pose)[:, 1]
    return y.min(), at[k][np.argmin(y)]


def clips(mesh):
    """All poses. A body that lies is lifted until it rests on the ground."""
    out = {}
    for name, make in CLIPS.items():
        out[name] = []
        for q in make():
            p = solve(q)
            if q.get("soft"):
                q["by"] += (.003 - lowest(mesh, p, ["body"])[0]) * q["soft"]
                p = solve(q)
            out[name].append(p)
    return out


def ground(mesh, made):
    """Sinking of any part, sliding of tips that carry, and legs too short for their place."""
    tips = [(f"leg{i + 1}C{s}", (np.array(LEGS[i][3]) - LEGS[i][2]) * [k, 1, 1]) for s, k in (("L", 1), ("R", -1)) for i in range(4)]
    pace = dict(side=np.array([-SPEED["side"], 0, 0]) / FPS, walk=np.array([0, 0, -SPEED["walk"]]) / FPS)
    for clip, poses_ in made.items():
        low = min((*lowest(mesh, p), i) for i, p in enumerate(poses_))
        at = np.array([[p.spot(n, v) for n, v in tips] for p in poses_])
        touch = (at[1:, :, 1] < .006) & (at[:-1, :, 1] < .006)
        slide = np.abs(at[1:] - at[:-1] - pace.get(clip, 0))[..., [0, 2]].max(-1)
        slide = (slide * touch).max() if clip != "death" else 0
        miss = max(p.miss for p in poses_)
        print(f"{clip:7s} frames {len(poses_):3d}  lowest {low[0] * 1000:6.1f} mm ({low[1]}, frame {low[2]})  slide a frame {slide * 1000:4.1f} mm  leg too short by {miss * 1000:4.1f} mm")
        if low[0] < -.012 or slide > .004 or miss > .002:
            print("   ^ a tip slides, sinks or cannot be reached")


def write(shape=False):
    mesh, low = (dict(np.load(WORK / f"{n}.npz")) for n in ("crab", "crab_low"))
    OUT.mkdir(parents=True, exist_ok=True)
    made, extras = {}, None
    if not shape:
        made = clips(mesh)
        ground(mesh, made)
        for name in LOOPS:
            if np.abs(np.array(made[name][0].world) - np.array(made[name][-1].world)).max() > .02:
                raise RuntimeError(f"{name} does not close")
        extras = dict(level=38, speed={k: round(float(v), 3) for k, v in SPEED.items()}, charge={k: round(v, 3) for k, v in CHARGE.items()}, pinch=PINCH, threat=dict(raised=.45, bubbles=[.3, 2.0]), loops=list(LOOPS))
        print("speed on the ground, m/s:", extras["speed"], " charge", extras["charge"], " pinch", PINCH)
    limits(write_glb(SHARED / "monster_crab.glb", "Crab", mesh, RIG, (WORK / "crab_1024.jpg").read_bytes(), made, extras), 16000, 1_100_000, 48)
    limits(write_glb(SHARED / "monster_crab_low.glb", "CrabLow", low, RIG, (WORK / "crab_512.jpg").read_bytes()), 5400, 400_000, 48)


if __name__ == "__main__":
    write()
