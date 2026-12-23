"""Skeleton and clips of Reedshade, the black marsh wolf of floor 24. Needs only numpy.

python floor_024_wolf_motion.py     writes both GLB files again from work/wolf*.npz (made by build_floor_024_wolf.py) and checks the clips.
Clips stay in place. Only `leap` moves the joint `root` forward; drop that track to move the wolf from outside.
"""
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from floor_024_rig import FPS, Pose, Rig, aim, blend, keys, lag, limits, norm, reach, roll_over, rx, rz, skinned, step, turn, write_glb  # noqa: E402

# 輸出到上游共用怪物資料夾。共用檔以上游 main 為準（已含 #495 細修），
# 直接重跑會覆蓋細修版；重跑前須先確認上游版本並把細修併入本腳本。
SHARED = HERE.parent / "docs/shared/models/monsters"
WORK, OUT = HERE.parent / "work", HERE.parent / "docs/demos/floor-024"
TAU = 2 * np.pi

# ---------- skeleton ----------
MIDDLE = [("root", None, (0, 0, 0)), ("hips", "root", (0, .82, -.30)), ("spine", "hips", (0, .835, -.12)), ("chest", "spine", (0, .83, .10)), ("neckA", "chest", (0, .90, .32)),
          ("neckB", "neckA", (0, 1.03, .43)), ("head", "neckB", (0, 1.14, .51)), ("jaw", "head", (0, 1.06, .56)), ("maneBack", "neckA", (0, 1.00, .42)), ("maneChest", "neckA", (0, .95, .42)),
          ("tail1", "hips", (0, .880, -.405)), ("tail2", "tail1", (0, .765, -.520)), ("tail3", "tail2", (0, .615, -.592)), ("tail4", "tail3", (0, .455, -.643)), ("tail5", "tail4", (0, .290, -.670))]
SIDE = [("ear", "head", (.085, 1.21, .525)), ("lid", "head", (.060, 1.150, .655)), ("reed", "neckA", (.222, 1.045, .345)),
        ("blade", "chest", (.100, .920, .200)), ("foreA", "blade", (.125, .715, .365)), ("foreB", "foreA", (.124, .575, .262)), ("foreC", "foreB", (.108, .205, .298)), ("foreD", "foreC", (.107, .055, .318)),
        ("hindA", "hips", (.100, .800, -.320)), ("hindB", "hindA", (.128, .545, -.235)), ("hindC", "hindB", (.129, .345, -.432)), ("hindD", "hindC", (.131, .055, -.408))]
TABLE = MIDDLE + [(n + s, p if p in dict((m[0], 1) for m in MIDDLE) else p + s, (x * k, y, z)) for s, k in (("L", 1), ("R", -1)) for n, p, (x, y, z) in SIDE]
RIG = Rig(TABLE)
JOINTS = {n: RIG.at[i] for i, n in enumerate(RIG.names)}
X = np.array([1.0, 0, 0])
TIPS, HIGH = .150, .052  # where the claws touch the ground: ahead of and below the joint of the paw
PAWS = ("FL", "FR", "HL", "HR")

# ---------- pose ----------
# Numbers of a pose: hips shift x y z and pitch yaw roll, then pitch and yaw along the body. Anything left out is 0.
# A paw is (aside, up, forward, pitch, fold): shift from its resting place, heel up, and how much the leg folds above it.
STAND = {"FL": (0, 0, -.058, 0, 0), "FR": (0, 0, .058, 0, 0), "HL": (0, 0, -.105, 0, 0), "HR": (0, 0, .165, 0, 0)}


def solve(q):
    g = lambda k: q.get(k, 0.0)  # noqa: E731
    p = Pose(RIG)
    p.set("root", np.eye(3), move=(0, g("rooty"), g("rootz")))
    p.set("hips", turn(g("hp"), g("hw"), g("hr")), move=(g("hx"), g("hy"), g("hz")))
    p.set("spine", turn(g("sp"), g("sw"), g("sr")))
    p.set("chest", turn(g("cp"), g("cw"), g("cr")))
    p.set("neckA", turn(g("np"), g("nw"), g("nr")))
    p.set("neckB", turn(g("mp"), g("mw"), g("mr")))
    p.set("head", turn(g("dp"), g("dw"), g("dr")))
    p.set("jaw", turn(g("jaw")))
    p.set("maneBack", turn(g("mane"), g("manew")))
    p.set("maneChest", turn(-.45 * g("mane") + g("manec"), g("manew")))
    for i in range(1, 6):
        p.set(f"tail{i}", turn(g(f"tp{i}"), 0) @ rz(g(f"tw{i}")))
    for s, k in (("L", 1), ("R", -1)):
        p.set("ear" + s, turn(-g("ear") - g("ear" + s), -k * .5 * g("ear")))
        p.set("lid" + s, move=np.array([.0030 * k, -.0125, .0030]) * g("lid"))
        p.set("reed" + s, turn(g("reed"), g("reedw")))
        leg(p, q["F" + s], s, k, g("limp"), True)
        leg(p, q["H" + s], s, k, g("limp"), False)
    return p


def leg(p, paw, s, k, limp, front):
    """Puts the paw where it should be and bends the rest of the leg after it."""
    names = [n + s for n in (("foreA", "foreB", "foreC", "foreD") if front else ("hindA", "hindB", "hindC", "hindD"))]
    a, b, c, d = names
    x, y, z, pitch, fold = paw
    body = p["chest" if front else "hips"]
    root = p.place[0]
    # On the ground the toes stay flat while the heel comes up; only the last push rolls over the claws. In the air the paw hangs freely.
    toe = pitch * (.22 + .78 * float(np.clip(y / .07, 0, 1))) if pitch > 0 else pitch
    goal = root + JOINTS[d] + [x * k, y, z] + (roll_over(toe, TIPS, HIGH) if toe > 0 else 0)
    foot = turn(toe)
    # How far the paw is ahead of its resting place under the body.
    ahead = (body.T @ (goal - p.spot("chest" if front else "hips")) - (JOINTS[d] - JOINTS["chest" if front else "hips"]))[2]
    if front:
        p.set("blade" + s, rx(np.clip(-.95 * ahead, -.42, .42)))
    start = p.set(a)
    if front:
        lower = rx(np.clip(-.35 * ahead, -.3, .3) + .85 * max(pitch, 0) + 1.35 * fold)
    else:
        lower = rx(np.clip(-1.15 * ahead, -.45, .55) + .75 * max(pitch, 0) + .85 * fold)
    la, lb = np.linalg.norm(RIG.rest(a, b)), np.linalg.norm(RIG.rest(b, c))
    side = body @ X
    first, straight = lower, aim(RIG.rest(c, d), goal - start, side)
    if np.linalg.norm(goal - lower @ RIG.rest(c, d) - start) < abs(la - lb) * 1.02:
        straight = body @ rx(-1.35)  # too near: the lower joint lies down instead
    for k_ in np.linspace(0, 1, 11):
        # Too far: straighten the lower joint towards the hip, as a real leg does.
        lower = blend(first, straight, k_)
        ankle = goal - lower @ RIG.rest(c, d)
        bend, ankle2, miss = reach(start, ankle, la, lb, body @ np.array([0, 0, -1.0 if front else 1.0]))
        if miss < 1e-4:
            break
    p.miss = max(getattr(p, "miss", 0), miss * (1 - limp))
    ra, rb = aim(RIG.rest(a, b), bend - start, side), aim(RIG.rest(b, c), ankle2 - bend, side)
    if limp:
        # Lying: the leg hangs from the body, loosely bent.
        loose = [body @ rz(.26 if s == "R" else -.06) @ rx(v) for v in ((-.45, -.15, .20, .45) if front else (-.35, -.05, .10, .50))]
        ra, rb, lower, foot = (blend(m, n, limp) for m, n in zip((ra, rb, lower, foot), loose))
    p.set(a, world=ra)
    p.set(b, world=rb)
    p.set(c, world=lower)
    p.set(d, world=foot)


# ---------- soft parts ----------

def follow(frames, loop):
    """Tail, mane, ears and reeds lag behind the body."""
    get = lambda k: np.array([q.get(k, 0.0) for q in frames])  # noqa: E731
    pitch, yaw, high, far = get("hp"), get("hw") + get("sw") + get("cw"), get("hy") + get("rooty"), get("hz")
    chest = pitch + get("sp") + get("cp") + get("np")
    lift, sway, curl = get("tail"), get("tailw"), get("curl")
    for i in range(1, 6):
        wait = .035 + .05 * i
        a = (pitch - lag(pitch, wait, loop)) * -.55 + (high - lag(high, wait, loop)) * -1.6 + (far - lag(far, wait, loop)) * .9
        # The root of the tail lifts, the rest curls back down.
        a = a + lag(lift, .02 + .03 * i, loop) * (1, .35, 0, -.15, -.2)[i - 1] + lag(curl, .02 + .03 * i, loop)
        w = lag(sway, .01 + .055 * i, loop) * (.5, .7, .9, 1, 1.1)[i - 1] + (yaw - lag(yaw, wait, loop)) * .8
        for q, v, u in zip(frames, a, w):
            q[f"tp{i}"], q[f"tw{i}"] = float(v), float(u)
    for key, wait, k, h in (("mane", .10, .55, -1.3), ("reed", .16, .9, -2.4), ("ear", .06, .35, -.5)):
        own = get(key)
        a = own + (chest - lag(chest, wait, loop)) * -k + (high - lag(high, wait, loop)) * h * (-1 if key == "ear" else 1) + (far - lag(far, wait, loop)) * (.8 if key != "ear" else -.5)
        for q, v in zip(frames, np.clip(a, -.75, .75)):
            q[key] = float(v)
    turned = yaw + get("nw")
    for q, v in zip(frames, (turned - lag(turned, .12, loop)) * -.7):
        q["manew"] = q["reedw"] = float(v)
    return frames


def pulse(t, at, rise=.07, hold=.04, fall=.11):
    return keys(t, (at - rise, 0.0), (at, 1.0), (at + hold, 1.0), (at + hold + fall, 0.0))


def seconds(length):
    return np.arange(round(length * FPS) + 1) / FPS


# ---------- clips ----------

def idle():
    out = []
    for t in seconds(4):
        w, b = TAU * t / 4, TAU * t / 2
        q = dict(STAND, hy=-.004 + .004 * np.cos(b), hx=.006 * np.sin(w), cp=-.012 * np.sin(b), np=.018 * np.sin(b - .5) + .03 * np.sin(w + 1), mp=.01 * np.sin(b - .9), dp=-.02 * np.sin(b - .6) - .02 * np.sin(w + 1),
                 nw=.05 * np.sin(w), dw=.10 * np.sin(w - .3), dr=.03 * np.sin(w - .8), tailw=.11 * np.sin(w + .4), mane=.035 * np.sin(b - .8), manec=.02 * np.sin(b - .4), reed=.05 * np.sin(b - 1.2),
                 lid=max(pulse(t, .9), pulse(t, 2.95), pulse(t, 3.22)), earL=.22 * pulse(t, 1.7, .06, .03, .12), earR=.20 * pulse(t, 2.3, .06, .03, .12))
        out.append(q)
    return follow(out, True)


WALK = dict(time=28 / FPS, duty=.62, travel=.50)
RUN = dict(time=16 / FPS, duty=.28, travel=.60)
SPEED = {"walk": WALK["travel"] / WALK["duty"] / WALK["time"], "run": RUN["travel"] / RUN["duty"] / RUN["time"]}


def walk():
    out = []
    for t in seconds(WALK["time"]):
        u = t / WALK["time"]
        w = TAU * u
        q = dict(hy=-.022 + .009 * np.cos(2 * w - 1.2), hr=.035 * np.sin(w + .6), hw=.05 * np.sin(w + 1.9), sw=-.05 * np.sin(w + 1.9), cw=-.045 * np.sin(w + 1.9), cr=-.05 * np.sin(w + .2), cp=.015 * np.sin(2 * w),
                 np=.10 + .035 * np.cos(2 * w + .5), dp=-.06 - .03 * np.cos(2 * w), nw=.03 * np.sin(w + 1.9), tailw=.10 * np.sin(w + 1.0), tail=.05, lid=.0)
        for name, start, centre in (("HL", 0, .03), ("FL", .25, .0), ("HR", .5, .03), ("FR", .75, .0)):
            front = name[0] == "F"
            phase = (u - start) % 1
            z, y, pitch = step(phase, WALK["duty"], WALK["travel"], .085 if front else .07, heel=.55 if front else .60)
            s = (phase - WALK["duty"]) / (1 - WALK["duty"])
            fold = np.sin(np.pi * np.clip(s, 0, 1) ** .8) if s > 0 else 0
            q[name] = (-.030, y, z + centre, pitch, .75 * fold if front else .5 * fold)
        out.append(q)
    return follow(out, True)


def run():
    out = []
    for t in seconds(RUN["time"]):
        u = t / RUN["time"]
        w = TAU * u
        gather = np.cos(w - .35)  # 1: back rounded, hind legs under the body; -1: stretched
        q = dict(hy=-.045 + .050 * np.cos(w + .95), hp=-.22 * gather + .02, sp=.22 * gather, cp=.17 * gather - .02, np=.22 - .12 * gather, mp=.10 - .05 * gather, dp=-.24 + .10 * gather,
                 hr=.05 * np.sin(w), cr=-.05 * np.sin(w), tail=.75 + .12 * np.sin(w + .5), curl=.05, ear=.35, mane=-.10, jaw=.10, hz=.02 * np.cos(w))
        for name, start, centre in (("HL", .0, .10), ("HR", .11, .13), ("FL", .42, .05), ("FR", .54, .05)):
            front = name[0] == "F"
            phase = (u - start) % 1
            z, y, pitch = step(phase, RUN["duty"], RUN["travel"], .20 if front else .17, peel=.62, heel=.75, toes=.15)
            s = (phase - RUN["duty"]) / (1 - RUN["duty"])
            fold = np.sin(np.pi * np.clip(s, 0, 1) ** .75) if s > 0 else 0
            q[name] = (-.035, y, z + centre, pitch, (.95 if front else .55) * fold)
        out.append(q)
    return follow(out, True)


LOW = dict(hy=-.095, hz=.0, hp=.06, cp=.08, np=.50, mp=.18, dp=-.46, jaw=.20, ear=.55, mane=.24, tail=.45, lid=.18)  # growling stance


def growl():
    out = []
    for t in seconds(2):
        w = TAU * t / 2
        shake = np.sin(w * 11) * .5 + np.sin(w * 17 + 1) * .5
        q = dict(STAND, **LOW)
        q["hy"] += .005 * np.cos(2 * w)
        q["cp"] += -.014 * np.sin(2 * w)
        q["np"] += .02 * np.sin(w) + .003 * shake
        q["dw"], q["nw"] = .07 * np.sin(w + .5), .04 * np.sin(w)
        q["dr"] = .035 * np.sin(w + .2) + .004 * shake
        q["jaw"] += .03 * np.sin(2 * w - .4) + .014 * shake
        q["mane"] += .04 * np.sin(2 * w - .6)
        q["tailw"] = .06 * np.sin(w)
        out.append(q)
    return follow(out, True)


def bite():
    """0 to .54 s the wind-up: weight back, head high, jaws open. .54 to .66 the lunge, shut at .66, a tear, then back."""
    out = []
    for t in seconds(1.3):
        k = lambda *p: keys(t, *p)  # noqa: E731
        q = dict(hz=k((0, 0), (.36, -.135), (.54, -.155), (.66, .205), (.84, .19), (1.22, 0)), hy=k((0, 0), (.36, -.105), (.54, -.125), (.66, -.055), (.84, -.07), (1.22, 0)),
                 hp=k((0, 0), (.40, -.06), (.54, -.07), (.66, .06), (.84, .05), (1.2, 0)), sp=k((.1, 0), (.5, -.03), (.66, .04), (1.1, 0)), cp=k((0, 0), (.42, -.09), (.54, -.10), (.66, .10), (.84, .09), (1.2, 0)),
                 np=k((0, 0), (.40, -.20), (.54, -.23), (.65, .40), (.84, .44), (1.2, 0)), mp=k((0, 0), (.42, -.04), (.54, -.05), (.65, .16), (.84, .20), (1.2, 0)),
                 dp=k((0, 0), (.40, -.04), (.54, -.10), (.64, -.42), (.72, -.22), (.84, -.20), (1.2, 0)), jaw=k((0, 0), (.20, .05), (.44, .54), (.55, .62), (.61, .66), (.665, .06), (.86, .04), (1.0, 0)),
                 dr=k((0, 0), (.50, .16), (.62, -.08), (.72, -.26), (.80, .22), (.88, -.10), (1.05, 0)), dw=k((.64, 0), (.72, .20), (.80, -.18), (.89, .08), (1.0, 0)), nw=k((.64, 0), (.73, .10), (.81, -.10), (.95, 0)),
                 ear=k((0, 0), (.30, .55), (.9, .55), (1.2, 0)), mane=k((0, 0), (.42, .24), (.66, .14), (1.2, 0)), tail=k((0, 0), (.45, .35), (.66, .60), (1.2, 0)), lid=k((.3, 0), (.5, .2), (.9, .25), (1.2, 0)))
        lift = k((.50, 0), (.58, 1), (.66, 0), (.96, 0), (1.06, .8), (1.16, 0))
        q["FL"] = (0, .07 * lift, STAND["FL"][2] + k((.50, 0), (.66, .20), (.96, .20), (1.16, 0)), .35 * k((.48, 0), (.54, 1), (.64, 0), (.94, 0), (1.0, 1), (1.12, 0)), .6 * lift)
        lift = k((.53, 0), (.61, 1), (.69, 0), (1.06, 0), (1.15, .8), (1.24, 0))
        q["FR"] = (0, .05 * lift, STAND["FR"][2] + k((.53, 0), (.69, .13), (1.06, .13), (1.24, 0)), .3 * k((.50, 0), (.57, 1), (.67, 0), (1.04, 0), (1.10, 1), (1.20, 0)), .5 * lift)
        push = k((.52, 0), (.66, 1), (.84, 1), (1.12, 0))
        q["HL"] = STAND["HL"][:3] + (.50 * push, 0)
        q["HR"] = STAND["HR"][:3] + (.18 * push, 0)
        out.append(q)
    return follow(out, False)


LEAP = dict(forward=2.4, off=20 / FPS, land=34 / FPS)  # whole frames, so that a paw never touches while the root still moves


def leap():
    """Wind-up to .50, the forepaws leave at .56, the hind paws at .66, the forepaws land at 1.14, the hind paws at 1.28."""
    off, land, out = LEAP["off"], LEAP["land"], []
    for t in seconds(1.8):
        k = lambda *p: keys(t, *p)  # noqa: E731
        air = np.clip((t - off) / (land - off), 0, 1)
        q = dict(rootz=LEAP["forward"] * air, hy=k((0, 0), (.40, -.22), (.50, -.235), (off, .02), (.78, .24), (.90, .30), (1.02, .22), (land, -.01), (1.26, -.15), (1.40, -.12), (1.72, 0)),
                 hz=k((0, 0), (.40, -.10), (.50, -.11), (off, .22), (.80, .10), (land, .02), (1.24, .15), (1.42, .10), (1.72, 0)),
                 hp=k((0, 0), (.40, -.05), (.50, -.10), (off, -.36), (.80, -.16), (.96, .10), (land, .26), (1.26, .05), (1.5, .03), (1.72, 0)),
                 sp=k((0, 0), (.45, .08), (off, -.06), (.85, -.08), (1.05, .02), (1.24, .16), (1.45, .05), (1.72, 0)), cp=k((0, 0), (.45, .05), (off, -.04), (.85, -.02), (land, .02), (1.26, .08), (1.72, 0)),
                 np=k((0, 0), (.40, .36), (.50, .38), (off, .12), (.90, .20), (land, -.14), (1.26, .20), (1.72, 0)), mp=k((0, 0), (.45, .15), (off, .02), (.90, .08), (1.26, .06), (1.72, 0)),
                 dp=k((0, 0), (.42, -.38), (off, -.02), (.80, -.10), (1.0, -.16), (land, -.06), (1.26, -.10), (1.72, 0)), jaw=k((.2, 0), (.48, .10), (.74, .66), (1.06, .70), (1.16, .10), (1.35, .04), (1.6, 0)),
                 ear=k((0, 0), (.4, .5), (1.2, .5), (1.6, 0)), mane=k((0, 0), (.45, .25), (off, .10), (1.0, .30), (1.3, .2), (1.7, 0)), tail=k((0, 0), (.45, .2), (off, .5), (.90, 1.35), (1.14, 1.0), (1.4, .4), (1.75, 0)),
                 curl=k((.6, 0), (.9, .14), (1.2, .05), (1.5, 0)), lid=k((.3, 0), (.5, .2), (1.2, .2), (1.6, 0)))
        for n, up, down, ahead in (("FL", .55, land, .10), ("FR", .58, land + 1 / FPS, .22)):
            z = k((up, STAND[n][2]), (off + .02, .12), (.86, .46), (1.02, .44), (down, ahead), (1.42, ahead), (1.62, STAND[n][2]))
            y = k((up, 0), (off, .20), (.82, .47), (.98, .33), (down - 1 / FPS, .09), (down, 0), (1.42, 0), (1.52, .05), (1.62, 0))
            q[n] = (0, y, z, k((up - .06, 0), (up, .30), (.76, .55), (.94, -.25), (down, 0)) + .3 * k((1.40, 0), (1.46, 1), (1.58, 0)), .62 * k((up, 0), (off, 1), (.84, .25), (1.0, .0), (1.1, 0)))
        for n, down, ahead in (("HL", 38 / FPS, .06), ("HR", 39 / FPS, .20)):
            z = k((off, STAND[n][2]), (.78, -.46), (.94, -.50), (1.12, -.10), (down, ahead), (1.50, ahead), (1.70, STAND[n][2]))
            y = k((off, 0), (off + 1 / FPS, .06), (.80, .22), (.96, .36), (1.12, .22), (down - 1 / FPS, .07), (down, 0), (1.50, 0), (1.60, .05), (1.70, 0))
            q[n] = (0, y, z, k((.52, 0), (off, .62), (.80, 1.15), (.98, 1.05), (1.14, .25), (down, 0)) + .3 * k((1.48, 0), (1.54, 1), (1.66, 0)), .75 * k((.9, 0), (1.08, 1), (down, 0)))
        out.append(q)
    return follow(out, False)


def hit():
    out = []
    for t in seconds(.6):
        k = lambda *p: keys(t, *p)  # noqa: E731
        hurt = k((0, 0), (.10, 1), (.20, .85), (.58, 0))
        q = dict(STAND, hz=-.10 * hurt, hy=-.055 * hurt, hx=-.035 * hurt, hp=-.05 * hurt, hr=-.06 * hurt, cp=-.06 * hurt, cw=-.10 * hurt, np=k((0, 0), (.09, -.34), (.24, -.10), (.58, 0)), nw=-.26 * hurt, dw=-.30 * hurt,
                 dr=-.22 * hurt, dp=k((0, 0), (.10, .30), (.26, .05), (.58, 0)), jaw=k((0, 0), (.08, .34), (.24, .16), (.45, 0)), lid=k((0, 0), (.06, 1), (.22, .9), (.36, 0)), ear=.6 * hurt, tail=-.12 * hurt, mane=.2 * hurt)
        out.append(q)
    return follow(out, False)


def death():
    """The legs give way, the body sinks and rolls onto its right side and stays there."""
    out = []
    for t in seconds(2):
        k = lambda *p: keys(t, *p)  # noqa: E731
        roll = k((.30, 0), (.62, .22), (.98, 1.32), (1.10, 1.50), (1.20, 1.44), (1.34, 1.48))
        q = dict(hr=roll, hx=k((.2, 0), (.6, -.06), (1.0, -.30), (1.4, -.33)), hy=k((0, 0), (.12, -.015), (.34, -.16), (.62, -.34), (.98, -.60), (1.2, -.66)), hz=k((0, 0), (.14, -.03), (.6, .0), (1.2, .03)),
                 hp=k((0, 0), (.14, -.02), (.45, .12), (.9, .04), (1.3, 0)), cp=k((0, 0), (.14, -.03), (.5, .10), (1.2, 0)), cw=k((0, 0), (.9, 0), (1.4, .05)), np=k((0, 0), (.16, -.42), (.50, .30), (.90, .10), (1.12, -.04), (1.4, .05)),
                 mp=k((.2, 0), (.5, .2), (1.4, .02)), nr=k((.7, 0), (1.15, .06), (1.3, .02)), dp=k((0, 0), (.16, .20), (.55, .10), (1.2, -.08)), dr=k((.5, 0), (.9, -.15), (1.16, .10), (1.35, .04)),
                 jaw=k((0, 0), (.14, .42), (.6, .18), (1.1, .30), (1.5, .20)), lid=k((.3, 0), (.6, .35), (1.2, .55), (1.55, 1)), ear=k((0, 0), (.2, .4), (1.2, .15)), tail=k((0, 0), (.3, .3), (1.1, .25), (1.6, .30)), curl=k((.8, 0), (1.5, -.05)),
                 limp=k((.88, 0), (1.08, 1)), soft=k((.56, 0), (.68, 1)))
        for n, slide in (("FL", .06), ("FR", .10), ("HL", -.02), ("HR", -.05)):
            away = k((.55, 0), (1.02, .30)) * (1 if n[1] == "L" else -1)  # both pairs slip out to the left
            q[n] = (away, k((.55, 0), (.75, .03), (.95, .26), (1.1, .26)) if n[1] == "R" else k((.55, 0), (.75, .03), (.95, .12)), STAND[n][2] + slide * k((.3, 0), (.9, 1)), k((.22, 0), (.5, .35), (1, .3)), 0)
        out.append(q)
    return follow(out, False)


CLIPS = dict(idle=idle, walk=walk, run=run, growl=growl, bite=bite, leap=leap, hit=hit, death=death)
LOOPS = ("idle", "walk", "run", "growl")


def clips(mesh):
    """All poses. A body that lies down is lifted until nothing but fur goes into the ground."""
    hard = np.isin(mesh["part"], ("Body", "Paws", "Skull", "Jaw", "Nose"))
    bare = np.array([n[:-1] in ("foreC", "foreD", "hindC", "hindD") for n in RIG.names])  # the lower legs may hang
    hard &= ~bare[mesh["joints"][:, 0]]
    part = {k: mesh[k][hard] for k in ("points", "joints", "weights")}
    out = {}
    for name, make in CLIPS.items():
        poses = []
        for q in make():
            p = solve(q)
            if q.get("soft"):
                low = skinned(part["points"], part["joints"], part["weights"], RIG, p)[:, 1].min()
                q["hy"] += (.004 - low) * q["soft"]
                p = solve(q)
            poses.append(p)
        out[name] = poses
    return out


# ---------- checks ----------

DEBUG = 0


def ground(mesh, made):
    """Sinking of any hard part, and sliding of the paws while they carry: the sole points must move with the ground."""
    names = np.array(RIG.names)[mesh["joints"][:, 0]]
    sole = mesh["part"] == "Paws"
    hard = np.isin(mesh["part"], ("Body", "Paws", "Skull", "Jaw", "Nose"))
    gaits = {"walk": WALK, "run": RUN}
    worst = {}
    for clip, poses in made.items():
        low, slide, miss = 0, 0, max(getattr(p, "miss", 0) for p in poses)
        before = None
        for i, p in enumerate(poses):
            all_ = skinned(mesh["points"][hard], mesh["joints"][hard], mesh["weights"][hard], RIG, p)
            low = min(low, all_[:, 1].min())
            at = skinned(mesh["points"][sole], mesh["joints"][sole], mesh["weights"][sole], RIG, p)
            if before is not None and clip != "death":
                back = np.array([0, 0, -SPEED[clip] / FPS]) if clip in gaits else 0
                for limb in ("foreDL", "foreDR", "hindDL", "hindDR"):
                    k = names[sole] == limb
                    touch = (before[k][:, 1] < .006) & (at[k][:, 1] < .006)
                    if touch.sum() > 3:
                        slide = max(slide, np.abs(np.median((at[k] - before[k] - back)[touch], 0)[[0, 2]]).max())
            before = at
            if DEBUG and slide > DEBUG:
                print(clip, i, limb, slide)
                slide = 0
        worst[clip] = dict(frames=len(poses), low=round(float(low) * 1000, 1), slide=round(float(slide) * 1000, 1), miss=round(float(miss) * 1000, 1))
        print(f"{clip:6s} frames {len(poses):3d}  lowest {low * 1000:6.1f} mm  slide a frame {slide * 1000:5.1f} mm  leg too short by {miss * 1000:5.1f} mm")
    return worst


def write():
    mesh, low = (dict(np.load(WORK / f"{n}.npz")) for n in ("wolf", "wolf_low"))
    made = clips(mesh)
    worst = ground(mesh, made)
    for name in LOOPS:
        a, b = (np.array(made[name][i].world) for i in (0, -1))
        if np.abs(a - b).max() > .02:
            raise RuntimeError(f"{name} does not close: {np.abs(a - b).max():.3f}")
    extras = dict(speed={k: round(float(v), 3) for k, v in SPEED.items()}, leap=LEAP, bite=dict(windup=.54, hit=.66), loops=list(LOOPS))
    OUT.mkdir(parents=True, exist_ok=True)
    limits(write_glb(SHARED / "monster_reedshade_wolf.glb", "Wolf", mesh, RIG, (WORK / "wolf_1024.jpg").read_bytes(), made, extras), 22000, 1_300_000)
    limits(write_glb(SHARED / "monster_reedshade_wolf_low.glb", "WolfLow", low, RIG, (WORK / "wolf_512.jpg").read_bytes()), 7200, 400_000)
    print("speed on the ground, m/s:", extras["speed"], " leap forward", LEAP["forward"], "m")
    if any(w["low"] < (-60 if n == "death" else -12) for n, w in worst.items()) or max(w["slide"] for w in worst.values()) > 12:
        raise RuntimeError("a paw slides or sinks")


if __name__ == "__main__":
    write()
