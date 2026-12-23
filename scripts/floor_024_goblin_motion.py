"""Skeleton and clips of the lock-gleaner of floor 24. Needs only numpy.

The clips are in floor_024_goblin_clips.py. The hook staff is set first, the hands follow it. Clips stay in place; only `flee` turns the joint `root` half round.
"""
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from floor_024_rig import FPS, Pose, Rig, blend, keys, lag, limits, norm, reach, rx, ry, rz, skinned, step, turn, write_glb  # noqa: E402

WORK, OUT = HERE.parent / "work", HERE.parent / "docs/demos/floor-024"
TAU, PX = 2 * np.pi, 480.0
X, Y, Z = np.eye(3)


def v(*a):
    """Sheet pixels to metres."""
    return np.array(a, float) / PX


def ortho(d, n):
    d = norm(np.asarray(d, float))
    return d, norm(np.asarray(n, float) - d * (d @ n))


# ---------- skeleton ----------
SHOULDER, ELBOW, WRIST = np.array([78., 395, 38]), np.array([138., 306, 30]), np.array([200., 196, 66])
# The left hand: along the fingers, back of the hand, towards the thumb.
D0, N0 = ortho(WRIST - ELBOW, (.30, .20, .93))
S0 = np.cross(D0, N0)
FLIP = np.array([-1.0, 1, 1])
PALM = (50, 0, -18)  # where the staff lies in the hand: along, towards the thumb, behind the back of the hand


def in_hand(a, b, c):
    """A place in the left hand, in sheet pixels."""
    return WRIST + D0 * a + S0 * b + N0 * c


MIDDLE = [("root", None, (0, 0, 0)), ("hips", "root", (0, 235, -20)), ("spine", "hips", (0, 285, -20)), ("chest", "spine", (0, 345, -8)), ("neck", "chest", (0, 418, 52)), ("head", "neck", (0, 455, 105)),
          ("jaw", "head", (0, 470, 92)), ("lid", "head", (0, 490, 165)), ("tail1", "hips", (0, 205, -66)), ("tail2", "tail1", (0, 100, -98)), ("tail3", "tail2", (0, 42, -136)),
          ("gearS", "hips", (8, 293, 54)), ("gearF", "hips", (14, 288, 58)), ("coat1", "hips", (0, 300, -105)), ("coat2", "coat1", (0, 215, -122)), ("scrap", "hips", (100, 170, -38))]
SIDE = [("ear", "head", (78, 478, 98)), ("shoulder", "chest", (28, 400, 30)), ("upper", "shoulder", SHOULDER), ("lower", "upper", ELBOW), ("hand", "lower", WRIST),
        ("thumb", "hand", in_hand(30, 18, -2)), ("fingA1", "hand", in_hand(60, 22, 0)), ("fingA2", "fingA1", in_hand(97, 31, 0)), ("fingB1", "hand", in_hand(66, 0, 0)), ("fingB2", "fingB1", in_hand(106, -2, 0)),
        ("fingC1", "hand", in_hand(58, -24, 0)), ("fingC2", "fingC1", in_hand(90, -37, 0)),
        ("thigh", "hips", (48, 232, -8)), ("shin", "thigh", (86, 165, 50)), ("foot", "shin", (71, 46, 0)), ("toes", "foot", (84, 10, 62))]
CENTRE = {n for n, _, _ in MIDDLE}
TABLE = [(n, p, v(*c)) for n, p, c in MIDDLE] + [(n + s, p if p in CENTRE else p + s, v(*c) * ([1, 1, 1] if s == "L" else FLIP)) for s in "LR" for n, p, c in SIDE]
TABLE.append(("weapon", "handR", v(*in_hand(*PALM)) * FLIP))
TABLE.append(("sleeveR", "lowerR", v(*(ELBOW + D0 * 14)) * FLIP))  # carries the long under side of the right sleeve
DRAPE = -norm(np.cross(D0, norm(np.array([1.0, 0, 0]) - D0 * D0[0])))  # the way it hangs from the arm, on the left side
RIG = Rig(TABLE)
JOINTS = {n: RIG.at[i] for i, n in enumerate(RIG.names)}
HAND = {"L": (D0, S0, N0), "R": (D0 * FLIP, S0 * FLIP, N0 * FLIP)}
STAFF = HAND["R"][1], HAND["R"][0]  # at rest the staff points to the thumb and its hook along the fingers
GRIP = v(325)[0]  # from the ring at the foot of the staff to the right hand


def basis(a, b):
    """Columns: a, b made square to it, and their cross product."""
    a, b = ortho(a, b)
    return np.c_[a, b, np.cross(a, b)]


def carry(a0, b0, a1, b1):
    """The rotation that brings a0 to a1 and b0 as near to b1 as it goes."""
    return basis(a1, b1) @ basis(a0, b0).T


def about(axis, a):
    k = norm(np.asarray(axis, float))
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


# ---------- pose ----------
# Anything left out is 0. Feet: (aside, up, forward, heel up, turned out, toes up), shifts from the resting place in metres.
FEET = {"FL": (0, 0, .0, 0, 0, 0), "FR": (0, 0, .0, 0, 0, 0)}
FIST = dict(a=1.42, b=1.72, thumb=1.0)


def solve(q):
    g = lambda k, d=0.0: q.get(k, d)  # noqa: E731
    p = Pose(RIG)
    p.miss = 0.0
    p.set("root", ry(g("rooty_turn")), move=(g("rootx"), g("rooty"), g("rootz")))
    p.set("hips", turn(g("hp"), g("hw"), g("hr")), move=(g("hx"), g("hy"), g("hz")))
    p.set("spine", turn(g("sp"), g("sw"), g("sr")))
    p.set("chest", turn(g("cp"), g("cw"), g("cr")))
    p.set("neck", turn(g("np"), g("nw"), g("nr")))
    p.set("head", turn(g("dp"), g("dw"), g("dr")))
    p.set("jaw", turn(g("jaw")))
    p.set("lid", move=np.array([0, -.0235, .0035]) * g("lid"))
    for i in (1, 2, 3):
        p.set(f"tail{i}", turn(g(f"tp{i}"), g(f"tw{i}")))
    for n in ("gearS", "gearF"):
        p.set(n, turn(g(n + "p"), 0, g(n + "r") * (1 if n == "gearF" else .35)))
    p.set("coat1", turn(g("coat1"), g("coatw")))
    p.set("coat2", turn(g("coat2"), g("coatw")))
    for s, k in (("L", 1), ("R", -1)):
        p.set("ear" + s, turn(g("ear"), -k * g("eary")) @ rz(k * g("earz")))
        leg(p, q.get("F" + s, FEET["F" + s]), s, k, g("limp"), g("limpleg" + s))
        p.set("shoulder" + s, turn(0, k * -g("shf" + s), k * g("shu" + s)))
        p.set("upper" + s)
    staff(p, q)
    arm(p, q, "R", -1)
    arm(p, q, "L", 1)
    # The staff has its own place in space and is told to the hand that carries it.
    i, h = RIG.index["weapon"], RIG.index["handR"]
    p.world[i], p.place[i] = p.staff
    p.move[i] = p.world[h].T @ (p.place[i] - p.place[h]) - (RIG.at[i] - RIG.at[h])
    if "scrap" in q:
        i, h = RIG.index["scrap"], RIG.index["hips"]
        k = q["scrap"]
        hand = p.place[RIG.index["handL"]] + p["handL"] @ v(*(D0 * 66 + N0 * -20))
        home = p.place[h] + p.world[h] @ (RIG.at[i] - RIG.at[h])
        p.world[i], p.place[i] = p.world[h], home * (1 - k) + hand * k
        p.move[i] = p.world[h].T @ (p.place[i] - p.place[h]) - (RIG.at[i] - RIG.at[h])
    else:
        p.set("scrap")
    p.set("sleeveR")
    return p


def leg(p, f, s, k, limp, bent):
    """The ball of the foot is set, the heel turns about it, hip and knee follow."""
    x, y, z, pitch, out, toe = f
    a, b, c, d = ("thigh" + s, "shin" + s, "foot" + s, "toes" + s)
    base = p.world[0]
    if pitch < 0:  # on its heel: the ball comes up
        y = y + .18 * np.sin(-pitch)
    droop = min(.6 * pitch, .8 * np.arcsin(np.clip(y / .21, 0, 1))) if pitch > 0 else pitch  # long toes hang only as far as there is room
    R = base @ ry(out * k) @ rx(pitch)
    ball = p.place[0] + base @ (JOINTS[d] + [x * k, y, z])
    ankle = ball + R @ (JOINTS[c] - JOINTS[d])
    start = p.set(a)
    la, lb = np.linalg.norm(RIG.rest(a, b)), np.linalg.norm(RIG.rest(b, c))
    knee = p["hips"] @ rx(.1) @ ry(out * k) @ np.array([.36 * k, .15, 1.0])
    bend, ankle2, miss = reach(start, ankle, la, lb, knee)
    p.miss = max(p.miss, miss * (1 - limp))
    side0 = np.cross(RIG.rest(a, b), RIG.rest(b, c))
    side = np.cross(bend - start, ankle2 - bend)
    ra, rb = carry(RIG.rest(a, b), side0, bend - start, side), carry(RIG.rest(b, c), side0, ankle2 - bend, side)
    foot, toes = R, base @ ry(out * k) @ rx(droop - toe)
    if limp:
        body = p["hips"]
        loose = [body @ ry(.35 * k) @ rx(t) for t in (-.5 - bent, .25 + .3 * bent, .5, .7)]
        ra, rb, foot, toes = (blend(m, n, limp) for m, n in zip((ra, rb, foot, toes), loose))
    for n, w in zip((a, b, c, d), (ra, rb, foot, toes)):
        p.set(n, world=w)


def staff(p, q):
    """wG: place of the right grip, wu: way to the hook, wf: way the hook points. Seen from the root, or from the chest with `held` = 1."""
    base = p.world[0]
    G, u, f = (np.asarray(q[n], float) for n in ("wG", "wu", "wf"))
    R = base @ carry(*STAFF, u, f)
    place = p.place[0] + base @ G
    held = q.get("held", 0)
    if held:
        c = p["chest"]
        R2, at2 = c @ carry(*STAFF, u, f), p.place[RIG.index["chest"]] + c @ (G - JOINTS["chest"])
        R, place = blend(R, R2, held), place * (1 - held) + at2 * held
    p.staff = (R, place)


def arm(p, q, s, k):
    """Right hand: on the staff, `slide` metres from its usual place. Left hand: free at `hand` (from the shoulder, seen from the chest), or on the staff by `both`."""
    d0, s0, n0 = HAND[s]
    a, b, c = "upper" + s, "lower" + s, "hand" + s
    start = p.place[RIG.index[a]]
    chest = p["chest"]
    la, lb = np.linalg.norm(RIG.rest(a, b)), np.linalg.norm(RIG.rest(b, c))
    pole = chest @ np.array(q.get("pole" + s, (.55 * k, -.25, -1.0)), float) * [1, 1, 1]
    palm = d0 * PALM[0] / PX + n0 * PALM[2] / PX
    R, G = p.staff
    u = R @ STAFF[0]

    def on_staff(slide, along):
        grip = G + u * slide
        if along is None:
            way = grip - start
        else:
            way = chest @ np.asarray(along, float)
        # fingers square to the staff
        hand = carry(s0, d0, u, way)
        return grip - hand @ palm, hand
    tight = 1.0
    if s == "R":
        free = q.get("open", 0)
        wrist, hand = on_staff(q.get("slide", 0.0), q.get("gripR"))
        if free:
            w2 = start + chest @ (np.asarray(q["handR"], float) * FLIP)
            wrist = wrist * (1 - free) + w2 * free
        tight = 1 - free
    else:
        free = 1 - q.get("both", 0)
        wrist = start + chest @ np.asarray(q.get("hand", v(38, -206, 74)), float)
        if free < 1:
            w2, hand2 = on_staff(q.get("slideL", .2), q.get("gripL"))
            wrist = wrist * free + w2 * (1 - free)
        tight = 1 - free
    bend, wrist2, miss = reach(start, wrist, la, lb, pole)
    if s == "R" and not free or s == "L" and not free:
        p.miss = max(p.miss, miss)
    side0 = np.cross(RIG.rest(a, b), RIG.rest(b, c))
    side = np.cross(bend - start, wrist2 - bend)
    ra, rb = carry(RIG.rest(a, b), side0, bend - start, side), carry(RIG.rest(b, c), side0, wrist2 - bend, side)
    loose = rb @ about(s0, -q.get("flex" + s, 0) * k) @ about(d0, q.get("twist" + s, 0) * k)
    if s == "R":
        hand = blend(hand, loose, free) if free else hand
    else:
        hand = blend(hand2, loose, free) if free < 1 else loose
    p.set(a, world=ra)
    p.set(b, world=rb)
    p.set(c, world=hand)
    fist = max(tight, q.get("fist" + s, 0))
    curl = -s0 if s == "L" else s0
    for n, w, more in (("A", .96, .30), ("B", 1.0, -.05), ("C", 1.04, -.50)):
        ease_ = q.get("curl" + s, .16) * (1 - fist)
        p.set(f"fing{n}1{s}", about(curl, FIST["a"] * w * fist + ease_) @ about(n0 * k, more * fist))
        p.set(f"fing{n}2{s}", about(curl, FIST["b"] * w * fist + ease_ * 1.3))
    rest = norm(d0 * .72 + s0 * .62 - n0 * .25)
    over = norm(d0 * .50 - s0 * .12 - n0 * .86)
    axis = np.cross(rest, over)
    p.set("thumb" + s, about(axis, np.arccos(np.clip(rest @ over, -1, 1)) * fist * FIST["thumb"]))


# ---------- soft parts ----------

def follow(frames, loop):
    """Gills, tail, coat and gear lag behind the body."""
    get = lambda k: np.array([q.get(k, 0.0) for q in frames])  # noqa: E731
    pitch, yaw, high, far = get("hp"), get("hw"), get("hy") + get("rooty"), get("hz")
    for q, a in zip(frames, pitch):  # hanging things stay upright
        q["_hang"] = -a
    for i in (1, 2, 3):
        wait = .05 + .06 * i
        a = get("tail") * (1, .35, .1)[i - 1] - .6 * (pitch - lag(pitch, wait, loop)) - 1.5 * (high - lag(high, wait, loop)) + get("curl")
        w = lag(get("tailw"), .02 + .07 * i, loop) * (.6, .9, 1.1)[i - 1] - .8 * (yaw - lag(yaw, wait, loop))
        for q, x, y in zip(frames, a, w):
            q[f"tp{i}"], q[f"tw{i}"] = float(x), float(y)
    head = pitch + get("sp") + get("cp") + get("np") + get("dp")
    turned = yaw + get("sw") + get("cw") + get("nw") + get("dw")
    ears = get("gill") - .6 * (head - lag(head, .09, loop)) + 2.0 * (high - lag(high, .08, loop))
    aside = -.7 * (turned - lag(turned, .10, loop))
    for q, a, w in zip(frames, np.clip(ears, -.6, .6), np.clip(aside, -.5, .5)):
        q["ear"], q["earz"] = float(a), q.get("gillz", 0.0) + 0.0
        q["_aside"] = float(w)
    for name, wait, gain in (("gearS", .11, 2.35), ("gearF", .14, 2.8)):
        swing = -(pitch) * .8 + gain * (high - lag(high, wait, loop)) * .6 + 1.4 * (far - lag(far, wait, loop)) + get("gear")
        roll = -get("hr") * .8 + .9 * (yaw - lag(yaw, wait, loop)) + get("gearw")
        swing = swing * (1 - get("prone")) + get("gear") * get("prone")
        for q, a, r in zip(frames, np.clip(swing, -.9, .35), np.clip(roll, -.5, .5)):
            q[name + "p"], q[name + "r"] = float(min(a, .06)) + q.get("tuck" + name[-1], 0.0), float(r)
    flow = get("coat")
    for i, wait in ((1, .09), (2, .17)):
        a = lag(flow, wait, loop) * (.55 if i == 1 else .6) - pitch * (.5 if i == 1 else .2) - 1.6 * (high - lag(high, wait, loop)) + 1.2 * (far - lag(far, wait, loop))
        for q, x in zip(frames, np.clip(a, -.10, 1.1)):
            q[f"coat{i}"] = float(x)
    for q, w in zip(frames, -.6 * (yaw - lag(yaw, .12, loop)) + get("coats")):
        q["coatw"] = float(w)
    return frames


def sway(poses, loop, speed=0.0, air=0.0):
    """The long side of the right sleeve swings as a weight on a spring below the forearm. speed: of the ground, so the air blows it back. air: size of a light breeze."""
    long, beat, damp, small = .23, 10.5, .34, 6
    i, arm_ = RIG.index["sleeveR"], RIG.index["lowerR"]
    way, down = DRAPE * FLIP, np.array([0, -1.0, 0])
    rest = REST_ARM.T @ down
    anchor = np.array([p.place[i] for p in poses])
    hang = np.array([norm(p.world[arm_] @ way + .45 * (down - p.world[arm_] @ rest)) for p in poses])
    n = len(poses) - 1
    t = np.arange(n + 1) / n * TAU
    wind = np.c_[np.sin(t * max(1, round(n / 50))) * air, 0 * t, np.sin(t * max(1, round(n / 75)) + 1) * air - .022 * speed]
    goal = anchor + hang * long + wind * (1 if loop or not air else np.sin(t / 2)[:, None])
    x, u = goal[0].copy(), np.zeros(3)
    place = np.empty_like(goal)
    for turn_ in range(6 if loop else 1):
        place[0] = x
        for k in range(n):
            pull = (goal[k + 1] - goal[k]) * FPS
            for s in range(small):
                g = goal[k] + (goal[k + 1] - goal[k]) * (s + 1) / small
                u = u + (beat * beat * (g - x) - 2 * damp * beat * (u - .45 * pull)) / (FPS * small)
                x = x + u / (FPS * small)
            place[k + 1] = x
    for p, a, b in zip(poses, anchor, place):
        h, d = p.world[arm_] @ way, norm(b - a)
        axis = np.cross(h, d)
        angle = np.arctan2(np.linalg.norm(axis), h @ d)
        p.world[i] = about(axis, .50 * np.tanh(angle / .50)) @ p.world[arm_]


def seconds(length):
    return np.arange(round(length * FPS) + 1) / FPS


def pulse(t, at, rise=.07, hold=.04, fall=.11):
    return keys(t, (at - rise, 0.0), (at, 1.0), (at + hold, 1.0), (at + hold + fall, 0.0))


# The standing pose of the sheet: the staff is planted beside the right foot.
FOOT_OF_STAFF, STAFF_WAY = v(-181, 4, 262), norm(np.array([26., 620, -22]))
STAND = dict(FL=(0, 0, 0, 0, 0, 0), FR=(0, 0, 0, 0, 0, 0), wG=FOOT_OF_STAFF + STAFF_WAY * GRIP, wu=STAFF_WAY, wf=(0, 0, 1.0), hand=v(44, -207, 70), twistL=.1, flexL=.1, dp=0.0)
REST_ARM = solve(STAND)["lowerR"]
