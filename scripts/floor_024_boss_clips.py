"""The clips of Bell-back, 60 steps a second. Wind-up times are those of system-design.md, section 守層戰.

Clips stay in place. Only `sweep` turns the joint `root` (half a turn to its right) and `brake` moves it ahead; drop these tracks to do that from outside.
Every clip that is no loop starts and ends in the first pose of `idle`, except sleep -> wake, charge -> rush -> brake and death; `stagger` and `crash` start in the blow, fade into them in a tenth of a second.
"""
import numpy as np

from floor_024_boss_body import HAMMER, LEGS, SLIM, TAU
from floor_024_boss_motion import FPS, REST, hold, lowest, solve
from floor_024_rig import blend, keys, lag, ry, step

SETS = np.array([[0, 1, 0], [1, 0, 1]])  # the two sets of three legs: side (left, right), leg


# ---------- claws ----------
# Place of the wrist, direction along the hand, direction of its open side. x counts outwards.
def poses(arm, **rows):
    return {k: hold(arm, *v) for k, v in rows.items()}


BAY = (-.8, 0, -.6)
ARMS = dict(
    R=poses(HAMMER, rest=((1.66, 1.045, 2.46), (-.02, -1, .12), BAY), carry=((1.72, 1.34, 2.34), (-.05, -.96, .28), BAY), fore=((2.02, 1.66, 2.18), (.25, .10, 1), (-.8, -.4, .2)), high=((2.00, 2.32, 1.66), (.20, .64, .74), (-.8, .1, .1)),
            back=((2.02, 2.36, 1.46), (.24, .78, .46), (-.8, .1, .2)), cock=((1.62, 1.02, 2.50), (.62, -.10, .78), (.2, -.2, -1)), down=((1.30, 1.14, 2.98), (-.16, -.96, .22), BAY), wide=((2.28, 1.30, 1.62), (1, -.06, .02), (0, -.2, -1)), trail=((2.10, 1.95, .90), (.86, -.02, -.50), (0, -.3, -1)),
            ram=((1.55, 1.42, 2.62), (-.34, -.06, .94), (-.5, -.7, 0)), low=((2.00, .90, 2.38), (.22, -.32, .92), (-.95, 0, .2)), shove=((1.50, .86, 2.84), (-.06, -.22, .97), (-.95, 0, 0)), flung=((2.22, 1.86, 1.62), (.72, .52, -.42), (-.5, .4, -.6)),
            brace=((2.12, 1.08, 2.30), (.16, -.97, .16), BAY), limp=((2.16, .80, 2.12), (.90, -.10, .40), (-.3, -.5, -.8)), plant=((1.30, 1.08, 2.90), (-.08, -.97, .20), BAY), heave=((1.36, 1.06, 3.04), (-.08, -.72, .68), BAY), tuck=((1.78, .76, 2.16), (-.30, -.06, .95), (-.7, -.4, -.5))),
    L=poses(SLIM, rest=((1.74, 1.00, 2.40), (-.36, -.72, .60), (-.80, 0, -.45)), carry=((1.76, 1.24, 2.30), (-.38, -.62, .68), (-.80, 0, -.45)), fore=((1.96, 1.60, 2.16), (-.1, .30, .95), (-1, 0, 0)), high=((2.00, 2.02, 1.66), (.14, .96, .18), (-1, .1, 0)),
            guard=((1.60, 1.22, 2.50), (-.84, -.24, .50), (-.4, -.6, -.5)), wide=((2.16, 1.16, 1.90), (.60, -.22, .76), (-.8, 0, .5)), low=((1.98, .62, 2.30), (.10, -.24, .96), (-1, 0, 0)), shove=((1.50, .60, 2.80), (-.12, -.20, .97), (-1, 0, 0)),
            plant=((1.42, 1.14, 2.78), (-.22, -.80, .55), (-.9, 0, -.3)), brace=((2.14, 1.04, 2.20), (.30, -.80, .52), (-.9, 0, .3)), heave=((1.48, .98, 3.02), (-.16, -.50, .85), (-.9, 0, -.2)), limp=((2.00, .46, 1.96), (.34, -.14, .93), (-1, 0, .2)), tuck=((1.66, .48, 2.10), (-.72, -.10, .68), (-.6, -.3, -.6))))


def claw(t, side, *rows, push=(0, 0, 0)):
    """Through (time, name of a pose) or (time, name, power): a power above 1 starts slowly and stops hard. push: shift of the wrist on top."""
    i = int(np.clip(np.searchsorted([r[0] for r in rows], t, side="right") - 1, 0, len(rows) - 1))
    at, turned = ARMS[side][rows[i][1]]
    if i < len(rows) - 1 and t > rows[0][0]:
        u = (t - rows[i][0]) / (rows[i + 1][0] - rows[i][0])
        u = u ** rows[i + 1][2] if len(rows[i + 1]) > 2 else u * u * (3 - 2 * u)
        to, then = ARMS[side][rows[i + 1][1]]
        at, turned = at + (to - at) * u, blend(turned, then, u)
    return at + np.array(push) * [1 if side == "L" else -1, 1, 1], turned


# ---------- feet ----------

def stand(f, plans, way=None, lift=.22):
    """Shift of every tip at frame f. plans[set]: rows of (touch, leave, frame of the way where this place is the resting place, outwards, ahead).
    way(frame) -> ahead, yaw of the root. Between two rows the foot flies; it is led as seen from the root."""
    way = way or (lambda f: (0.0, 0.0))
    out = np.zeros((2, 3, 3))

    def seen(side, i, row, f):
        _, _, then, wide, ahead = row
        z, yaw = way(then)
        p = ry(yaw) @ (REST[side][i] + [wide * (1, -1)[side], 0, ahead]) + [0, 0, z]
        z, yaw = way(f)
        return ry(yaw).T @ (p - [0, 0, z])
    for side in (0, 1):
        for i in range(3):
            rows = plans[SETS[side, i]] if isinstance(plans, (list, tuple)) else plans[side, i]
            n = max(k for k, r in enumerate(rows) if r[0] <= f)
            if f <= rows[n][1]:
                p = seen(side, i, rows[n], f)
            else:
                a, b = rows[n], rows[n + 1]
                u = (f - a[1]) / (b[0] - a[1])
                p = seen(side, i, a, a[1]) * (1 - u * u * (3 - 2 * u)) + seen(side, i, b, b[0]) * u * u * (3 - 2 * u)
                p[1] += min(lift, .02 * (b[0] - a[1])) * np.sin(np.pi * u) ** .8
            out[side, i] = p - REST[side][i]
    return out


# ---------- what follows ----------

def follow(frames, loop):
    """Bells, reeds, feelers, eyes and tail lag behind the body, the hind bells later than the fore ones."""
    get = lambda k: np.array([q.get(k, 0.0) for q in frames])  # noqa: E731
    late = lambda v, s: v - lag(v, s, loop, FPS)  # noqa: E731
    pitch, roll, yaw, ahead, aside, high = (get(k) for k in ("bp", "br", "bw", "bz", "bx", "by"))
    nod = [np.clip(-.45 * late(pitch, .05 + .02 * i) - .28 * late(high, .05 + .018 * i) + .20 * late(ahead, .05 + .02 * i), -.10, .10) for i in range(7)]
    hang = [np.clip(-.55 * late(roll, .05 + .02 * i) - .16 * late(aside, .05 + .02 * i), -.07, .07) for i in range(7)]
    hop = [np.clip(-.35 * late(high, .03 + .012 * i), 0, .07) for i in range(7)]
    soft = dict(reedp=np.clip(-1.1 * late(pitch, .14) - .8 * late(ahead, .12) + .3 * late(high, .10), -.5, .5), reedr=np.clip(-1.1 * late(roll, .14) + .8 * late(aside, .12), -.5, .5),
                feelp=np.clip(-1.0 * late(pitch, .12) - .5 * late(ahead, .12) - .9 * late(high, .11), -.4, .4), feelw=np.clip(-.9 * late(yaw, .13) - .5 * late(aside, .12), -.4, .4),
                eyep=np.clip(-.5 * late(pitch, .06) - .5 * late(high, .05), -.25, .25), tp=np.clip(-.6 * late(pitch, .10) - .5 * late(high, .08), -.25, .25), tw=np.clip(-.6 * late(yaw, .12), -.25, .25))
    for f, q in enumerate(frames):
        much = 1 if loop else min(1, (len(frames) - 1 - f) / 12)  # all hangs still where the next clip begins
        q["tilt"] = np.broadcast_to(q.get("tilt", 0.0), 7) + [much * n[f] for n in nod]
        q["sway"] = np.broadcast_to(q.get("sway", 0.0), 7) + [much * n[f] for n in hang]
        q["lift"] = np.broadcast_to(q.get("lift", 0.0), 7) + [much * n[f] for n in hop]
        for k, v in soft.items():
            q[k] = q.get(k, 0.0) + much * float(v[f])
    return frames


def seconds(length):
    return np.arange(round(length * FPS) + 1) / FPS


def feel(q, w, much=1.0):
    """The feelers search by themselves, the mouth works slowly. w runs a whole number of times through 2 pi in a loop."""
    q["feelp"], q["feelw"], q["feelo"] = q.get("feelp", 0) + much * .06 * np.sin(w), q.get("feelw", 0) + much * .05 * (np.sin(w + 1.2) - np.sin(1.2)), q.get("feelo", 0) + much * .04 * (np.sin(w + 2.4) - np.sin(2.4))
    q["jaw"] = q.get("jaw", 0) + much * .05 * (.5 - .5 * np.cos(w))
    return q


def wave(t, start, each, rise, count=7, back=True):
    """One after the other from 0 to 1, the last bell first."""
    s = np.clip((t - start - each * (count - 1 - np.arange(count) if back else np.arange(count))) / rise, 0, 1)
    return s * s * (3 - 2 * s)


def spring(t, start, rate=3.2, fade=5.0):
    """What is left of a hard stop: a swing that dies away."""
    return np.where(t > start, np.exp(-fade * np.clip(t - start, 0, None)) * np.sin(TAU * rate * np.clip(t - start, 0, None)), 0.0)


# ---------- calm ----------
DOWN = dict(by=-.60, bp=.03)  # how it lies
LYING = dict(lid=.98, eyes=.30, eyep=.22, feelp=.34, feelo=-.10, hp=.10)


def sleep():
    """Lies on its keel, the claws before the face, the hoods over the eyes. The bells rise and sink with the breath."""
    out = []
    for t in seconds(4):
        b = np.sin(TAU * t / 4)
        q = dict(LYING, by=DOWN["by"] + .018 * b, bp=DOWN["bp"] - .008 * b, lift=.016 * (1 + b) * np.linspace(.4, 1, 7), tilt=-.018 * (1 + b) * np.linspace(.3, 1, 7), armR=claw(t, "R", (0, "tuck")), armL=claw(t, "L", (0, "tuck")), tp=.06 * b, keel=1,
                 feelw=.04 * np.sin(TAU * t / 4 + 1), reedr=.03 * b)
        q["feelp"] += .03 * b
        out.append(q)
    return follow(out, True)


def wake():
    """A bell twitches, the hoods open, the bells shake themselves from the last to the first, then it presses itself up and sets the hammer down."""
    out = []
    for t in seconds(3):
        k = lambda *p: keys(t, *p)  # noqa: E731
        shake = k((.85, 0), (1.05, 1), (1.45, .8), (1.75, 0))
        q = {n: v * k((.55, 1), (1.3, 0)) for n, v in LYING.items()}
        q.update(lid=k((.20, .98), (.42, .45), (.60, .80), (.95, 0), (1.9, 0), (2.0, .7), (2.1, 0)), eyew=k((.7, 0), (1.0, .28), (1.35, -.25), (1.8, 0)), by=k((0, -.60), (1.15, -.60), (1.35, -.66), (2.05, .10), (2.35, -.03), (2.6, 0)),
                 bp=k((0, .03), (1.15, .03), (1.45, -.03), (2.0, .05), (2.4, 0)), br=.035 * shake * np.sin(TAU * 4.5 * t) + k((1.3, 0), (1.7, .05), (2.1, -.03), (2.5, 0)),
                 tilt=-.10 * np.sin(np.pi * np.clip((t - .10) / .25, 0, 1)) * np.array([0, 0, 0, 0, 0, .5, 1]) - .10 * shake * np.sin(TAU * 4.5 * t - .8 * np.arange(7)), sway=.06 * shake * np.sin(TAU * 4.5 * t - .6 * np.arange(7)),
                 lift=.05 * shake * np.abs(np.sin(TAU * 4.5 * t - .8 * np.arange(7))), feelp=k((0, .34), (.5, .30), (1.0, -.25), (1.6, .10), (2.2, 0)),
                 armR=claw(t, "R", (0, "tuck"), (1.30, "tuck"), (1.95, "carry"), (2.22, "carry"), (2.44, "rest", 1.8)), armL=claw(t, "L", (0, "tuck"), (1.20, "tuck"), (1.85, "carry"), (2.5, "rest")), pinch=k((1.6, 0), (1.9, .25), (2.2, 0)), keel=k((1.45, 1), (1.75, 0)))
        out.append(q)
    return follow(out, False)


def idle():
    """Stands, the hammer on the ground. It breathes, looks from side to side, feels the air, and once shuts its eyes."""
    out = []
    for t in seconds(4):
        w, b = TAU * t / 4, TAU * t / 2
        blink = keys(t, (2.70, 0), (2.80, 1), (2.86, 1), (3.02, 0))
        q = dict(by=.022 * np.sin(b), bx=.014 * np.sin(w), br=.008 * np.sin(w), bp=-.008 * np.sin(b), hw=.05 * np.sin(w), hp=.015 * np.sin(b), eyew=.20 * np.sin(w), lid=.95 * blink, tilt=-.010 * np.sin(b - .3 * np.arange(7)) - .010 * np.sin(.3 * np.arange(7)),
                 pinch=.10 * np.sin(w) ** 2 + .16 * keys(t, (1.2, 0), (1.38, 1), (1.5, 0), (1.68, 1), (1.8, 0)), armR=claw(t, "R", (0, "rest")), armL=claw(t, "L", (0, "rest"), push=(.02 * np.sin(w), .05 * np.sin(w) ** 2, .02 * np.sin(b))))
        out.append(feel(q, w))
    return follow(out, True)


def rest():
    """Sits low after a fight that it has won or while nobody is near: half shut eyes, long breaths, the slim claw combs a feeler."""
    out = []
    for t in seconds(4):
        w = TAU * t / 4
        q = dict(by=-.42 + .020 * np.sin(w), bp=.02 - .006 * np.sin(w), br=.012 * np.sin(w + 1), hp=.06, lid=.42 + .08 * np.sin(w), eyew=.10 * np.sin(w + .5), eyep=.06, feelp=.16, lift=.010 * (1 + np.sin(w)) * np.linspace(.3, 1, 7),
                 tilt=-.012 * (1 + np.sin(w)) * np.linspace(.3, 1, 7), armR=claw(t, "R", (0, "tuck"), push=(.10, .02, .10)), armL=claw(t, "L", (0, "guard"), push=(.10, -.34 + .05 * np.sin(w), .05 * np.sin(w + 1))), pinch=.12 + .12 * np.sin(2 * w))
        out.append(feel(q, w, 1.2))
    return follow(out, True)


# ---------- ways of going ----------
# time of one round, share of it on the ground, way of a foot on the ground (metres, or radians for a turn)
GAITS = dict(walk=dict(time=96 / FPS, duty=60 / 96, travel=1.20), stride=dict(time=36 / FPS, duty=18 / 36, travel=1.32), rush=dict(time=26 / FPS, duty=10 / 26, travel=1.50), turnL=dict(time=60 / FPS, duty=36 / 60, travel=.44), turnR=dict(time=60 / FPS, duty=36 / 60, travel=.44))
SPEED = {k: g["travel"] / g["duty"] / g["time"] for k, g in GAITS.items()}


def gait(name, u, lift, late=0.0):
    """Legs 1 and 3 of one side go with leg 2 of the other, `late` later from leg to leg backwards."""
    g, out = GAITS[name], np.zeros((2, 3, 3))
    for side in (0, 1):
        for i in range(3):
            along, up, _ = step((u - .5 * SETS[side, i] - late * i) % 1, g["duty"], g["travel"], lift)
            if name.startswith("turn"):
                out[side, i] = ry(along * (1 if name == "turnL" else -1)) @ REST[side][i] - REST[side][i] + [0, up, 0]
            else:
                out[side, i] = (0, up, along)
    return out


def walk():
    """Slow and heavy: the body sinks when a set of legs takes the load and rolls over to the other side, the hammer swings along."""
    out, n = [], GAITS["walk"]["time"]
    for t in seconds(n):
        u = t / n
        w = TAU * u
        q = dict(feet=gait("walk", u, .26, 2 / 96), by=-.02 + .034 * np.cos(2 * w - 1.3) + .012 * np.cos(4 * w - 1), br=.034 * np.sin(w - .5), bw=.030 * np.sin(w + .6), bx=.045 * np.sin(w - .4), bp=.012 + .014 * np.sin(2 * w - .4), bz=.03 * np.sin(2 * w + .5), hw=-.03 * np.sin(w + .3), eyew=.06 * np.sin(w),
                 armR=claw(t, "R", (0, "carry"), push=(.03 * np.sin(w - 1), .06 * np.sin(2 * w - 2.2), .13 * np.sin(w - .9))), armL=claw(t, "L", (0, "carry"), push=(0, .05 * np.sin(2 * w - 1), -.11 * np.sin(w - .7))), pinch=.08)
        out.append(feel(q, w, .7))
    return follow(out, True)


def stride():
    """The quick way to the place from which it turns the flow: low, the hammer before the breast, two beats a round."""
    out, n = [], GAITS["stride"]["time"]
    for t in seconds(n):
        u = t / n
        w = TAU * u
        q = dict(feet=gait("stride", u, .24), by=-.10 + .036 * np.cos(2 * w - 1.4), br=.026 * np.sin(w - .4), bw=.040 * np.sin(w + .5), bx=.030 * np.sin(w - .4), bp=.05 + .016 * np.sin(2 * w - .5), lid=.22, hw=-.04 * np.sin(w), feelp=-.22,
                 armR=claw(t, "R", (0, "carry"), push=(-.16, .05 + .06 * np.sin(2 * w - 2), .16 + .07 * np.sin(w - .9))), armL=claw(t, "L", (0, "guard"), push=(0, .05 * np.sin(2 * w - 1), .04 * np.sin(w))))
        out.append(feel(q, w, .6))
    return follow(out, True)


def turning(name, k):
    out, n = [], GAITS[name]["time"]
    for t in seconds(n):
        u = t / n
        w = TAU * u
        q = dict(feet=gait(name, u, .24, 1 / 60), by=-.03 + .030 * np.cos(2 * w - 1.2), br=-k * .02 + .022 * np.sin(w - .4), bw=k * (.05 + .02 * np.sin(2 * w)), bp=.012 * np.sin(2 * w), bx=.025 * np.sin(w), hw=k * .16, eyew=k * .30,
                 armR=claw(t, "R", (0, "carry"), push=(.06 * k, .05 * np.sin(2 * w - 2), .05 * np.sin(w))), armL=claw(t, "L", (0, "carry"), push=(0, .04 * np.sin(2 * w - 1), -.05 * np.sin(w))), pinch=.06)
        out.append(feel(q, w, .7))
    return follow(out, True)


def turn_left():
    return turning("turnL", 1)


def turn_right():
    return turning("turnR", -1)


# ---------- attacks ----------
DRIFT = dict(windup=1.60, hit=1.76, until=2.0)


def drift():
    """Push the drift logs. It sinks low in front with both claws spread flat before it and draws back, the bells swing more and more; at 1.6 s the whole body shoves ahead."""
    out = []
    for t in seconds(3.0):
        k = lambda *p: keys(t, *p)  # noqa: E731
        swing = k((.3, 0), (1.5, 1), (1.62, .9), (2.4, 0)) * np.sin(TAU * 1.9 * t - .45 * np.arange(7))
        q = dict(by=k((0, 0), (.55, -.30), (1.45, -.36), (1.62, -.34), (1.78, -.22), (2.1, -.24), (2.75, 0)), bz=k((0, 0), (.70, -.34), (1.45, -.46), (1.60, -.44), (1.78, .44), (2.1, .40), (2.8, 0)), bp=k((0, 0), (.60, .13), (1.5, .15), (1.62, .12), (1.78, -.02), (2.1, .02), (2.7, 0)),
                 br=.018 * k((.3, 0), (1.4, 1), (1.65, 0)) * np.sin(TAU * 1.9 * t), bx=k((1.60, 0), (1.80, .03), (2.4, 0)), lid=k((.2, 0), (.6, .25), (2.0, .25), (2.5, 0)), hp=k((.2, 0), (.7, -.12), (1.6, -.14), (1.8, .04), (2.5, 0)), jaw=k((.5, 0), (1.2, .2), (1.7, 0)),
                 sway=.085 * swing, tilt=-.03 * np.abs(swing), feelp=k((.2, 0), (.8, -.35), (1.6, -.45), (1.8, .2), (2.5, 0)),
                 armR=claw(t, "R", (0, "rest"), (.16, "rest"), (.64, "low"), (1.58, "low"), (1.76, "shove", 1.3), (2.10, "shove"), (2.50, "carry"), (2.80, "rest"), push=(0, .10 * np.sin(np.pi * np.clip((t - .2) / .4, 0, 1)), k((.64, 0), (1.45, -.20), (1.58, -.18), (1.76, 0)))),
                 armL=claw(t, "L", (0, "rest"), (.10, "rest"), (.58, "low"), (1.58, "low"), (1.76, "shove", 1.3), (2.10, "shove"), (2.45, "carry"), (2.75, "rest"), push=(0, .12 * np.sin(np.pi * np.clip((t - .12) / .4, 0, 1)), k((.64, 0), (1.45, -.20), (1.58, -.18), (1.76, 0)))), pinch=k((.4, 0), (.8, -.10), (2.0, -.1), (2.5, 0)))
        out.append(q)
    return follow(out, False)


RING = dict(windup=1.80, hit=1.80, until=1.95)


def ring():
    """Shake the ground like a bell. It rises to its full height with both claws up while the bells scrape over each other faster and faster; at 1.8 s it lets itself fall."""
    out = []
    for t in seconds(3.1):
        k = lambda *p: keys(t, *p)  # noqa: E731
        rub, i = k((.45, 0), (.9, .6), (1.55, 1), (1.68, .9), (1.80, 0)), np.arange(7)
        beat = TAU * (2.2 * t + .55 * max(t - .5, 0) ** 2)
        q = dict(by=k((0, 0), (.25, -.10), (.95, .30), (1.50, .34), (1.66, .37), (1.80, -.42), (1.92, -.34), (2.15, -.37), (2.9, 0)) if t < 1.66 or t > 1.80 else .37 - .79 * ((t - 1.66) / .14) ** 2, bp=k((0, 0), (.25, .04), (.95, -.07), (1.66, -.09), (1.80, .04), (2.0, 0), (2.8, 0)),
                 br=.022 * rub * np.sin(beat * .5), bx=.03 * rub * np.sin(beat * .5), tilt=.115 * rub * np.sin(beat - 1.15 * i) - .08 * rub + .12 * spring(t, 1.80, 4) * np.linspace(.6, 1, 7), lift=.07 * rub * (1 + np.sin(beat - 1.15 * i)) / 2 + .05 * np.abs(spring(t, 1.80, 4)),
                 sway=.05 * rub * np.cos(beat * .5 - .9 * i), lid=k((.3, 0), (.9, .30), (1.7, .30), (1.8, .8), (2.1, .3), (2.6, 0)), hp=k((.2, 0), (.9, -.08), (1.7, -.10), (1.8, .12), (2.5, 0)), jaw=k((.4, 0), (1.0, .3), (1.8, 0)), feelp=k((.2, 0), (.9, -.40), (1.66, -.45), (2.0, .12), (2.5, 0)), feelo=k((.2, 0), (.9, .2), (2.0, 0)),
                 armR=claw(t, "R", (0, "rest"), (.12, "rest"), (.50, "fore"), (.86, "high"), (1.62, "high"), (1.80, "rest", 1.5), (3.0, "rest"), push=(.02 * rub * np.sin(beat), .04 * rub * np.sin(beat), 0)),
                 armL=claw(t, "L", (0, "rest"), (.08, "rest"), (.45, "fore"), (.82, "high"), (1.62, "high"), (1.81, "rest", 1.5), (3.0, "rest"), push=(.02 * rub * np.sin(beat + 1), .04 * rub * np.sin(beat + 1), 0)), pinch=k((.4, 0), (.8, .3), (1.7, .3), (1.84, 0)))
        out.append(q)
    return follow(out, False)


STRIKE = dict(windup=.90, hit=1.00, until=1.10)


def strike():
    """The hammer goes up beside the shell until .55 s, hangs there, and comes down before the face at 1.0 s. It stays down a moment: the gap for an answer."""
    out = []
    for t in seconds(2.4):
        k = lambda *p: keys(t, *p)  # noqa: E731
        q = dict(by=k((0, 0), (.20, -.10), (.60, .18), (.88, .22), (1.00, -.24), (1.14, -.18), (1.45, -.20), (2.15, 0)), bz=k((0, 0), (.50, -.20), (.88, -.26), (1.00, .38), (1.45, .36), (2.2, 0)), bp=k((0, 0), (.20, .04), (.60, -.13), (.88, -.16), (1.00, .13), (1.16, .10), (1.5, .10), (2.2, 0)),
                 br=k((0, 0), (.20, -.03), (.60, .07), (.88, .09), (1.00, -.06), (1.5, -.04), (2.1, 0)), bw=k((0, 0), (.55, -.10), (.88, -.14), (1.00, .12), (1.5, .10), (2.2, 0)), bx=k((0, 0), (.60, .10), (.88, .12), (1.0, -.05), (2.0, 0)),
                 hw=k((.1, 0), (.6, .08), (.9, .10), (1.0, -.06), (2, 0)), hp=k((.1, 0), (.6, .06), (.9, .10), (1.0, -.08), (1.6, 0)), eyew=k((0, 0), (.5, .12), (1.0, -.10), (2.0, 0)), lid=k((.1, 0), (.5, .28), (1.5, .25), (2.0, 0)), feelp=k((.1, 0), (.6, -.25), (.95, -.3), (1.06, .30), (1.7, 0)), jaw=k((.2, 0), (.7, .25), (1.0, 0)),
                 tilt=.10 * spring(t, 1.0, 4, 6) * np.linspace(.5, 1, 7),
                 armR=claw(t, "R", (0, "rest"), (.08, "rest"), (.34, "fore"), (.60, "high"), (.86, "back"), (1.00, "down", 1.5), (1.50, "down"), (1.90, "carry"), (2.20, "rest")),
                 armL=claw(t, "L", (0, "rest"), (.45, "guard"), (1.50, "guard"), (2.1, "rest")))
        if 1.0 <= t <= 1.5:  # the hammer lies on the ground while the body gives way
            q["armR"] = (np.array([q["armR"][0][0], ARMS["R"]["down"][0][1] + .05 * np.sin(np.pi * min(1, (t - 1.0) / .12)), q["armR"][0][2]]), q["armR"][1])
        out.append(q)
    return follow(out, False)


SWEEP = dict(windup=1.10, hit=1.25, until=1.40, turn=-float(np.pi))


def sweep_way(f):
    t = f / FPS
    return 0.0, keys(t, (.96, 0.0), (1.10, -.34), (1.40, -2.46), (1.58, -2.98), (1.80, SWEEP["turn"]))


def sweep():
    """Sweep while turning. It lies down on its keel, lifts all bells a little, stretches the hammer out to the right and winds up to the left.
    At 1.1 s the legs let go and it spins on its keel half a turn to the right, the hammer runs around behind it; then the legs catch it."""
    out = []
    off = {(s, i): [(-9, 57 + (i == 1), 0, 0, 0), (100 + 3 * ((i + s) % 3), 999, 999, 0, 0)] for s in (0, 1) for i in range(3)}
    for t in seconds(2.6):
        k, f = lambda *p: keys(t, *p), round(t * FPS)  # noqa: E731
        spin = k((.97, 0), (1.10, 1), (1.50, 1), (1.74, 0))
        feet = stand(f, off, sweep_way, .34)
        for s in (0, 1):
            for i in range(3):
                feet[s, i] += spin * np.array([(1, -1)[s] * .10, .10, 0])
        q = dict(rootw=sweep_way(f)[1], feet=feet, by=k((0, 0), (.50, -.56), (1.00, -.60), (1.60, -.60), (1.80, -.52), (2.35, 0)), bw=k((0, 0), (.40, .05), (.98, .34), (1.12, .16), (1.45, -.10), (1.75, .04), (2.2, 0)), br=k((0, 0), (.9, .04), (1.12, -.04), (1.4, -.05), (1.8, .03), (2.3, 0)),
                 bp=k((0, 0), (.4, .03), (.9, .0), (1.8, .02), (2.3, 0)), tilt=-.13 * k((.35, 0), (.80, 1), (1.55, 1), (1.85, 0)) * np.linspace(.5, 1.3, 7), lift=.09 * k((.35, 0), (.80, 1), (1.55, 1), (1.85, 0)) * np.linspace(.5, 1.2, 7), sway=.05 * k((.9, 0), (1.15, 1), (1.45, .8), (1.8, 0)),
                 hw=k((.3, 0), (.9, -.24), (1.2, -.30), (1.7, 0)), eyew=k((.2, 0), (.6, -.45), (1.5, -.4), (2.0, 0)), lid=k((.1, 0), (.5, .28), (1.6, .28), (2.1, 0)), feelp=k((.2, 0), (.7, .12), (1.1, -.2), (1.9, 0)), feelw=k((1.0, 0), (1.2, .5), (1.5, .4), (1.9, 0)),
                 armR=claw(t, "R", (0, "rest"), (.14, "rest"), (.46, "carry"), (.80, "cock"), (1.06, "cock"), (1.26, "wide"), (1.44, "trail"), (1.58, "trail"), (1.85, "high"), (2.15, "carry"), (2.40, "rest"), push=(0, .04 * np.sin(np.pi * np.clip((t - .9) / .9, 0, 1)), 0)), armL=claw(t, "L", (0, "rest"), (.12, "rest"), (.60, "carry"), (1.75, "carry"), (2.3, "rest")), keel=k((.38, 0), (.52, 1), (1.70, 1), (1.84, 0)))
        out.append(q)
    return follow(out, False)


FLOW = dict(walk="stride", lead=3.0, windup=1.50, hit=1.50, until=1.75)


def flow():
    """Turn the flow. It steps wide, plants both claws far apart, presses its nose down, spreads the rear bells and strains so that they tremble; at 1.5 s it heaves the water away."""
    out = []
    plans = {}
    for s in (0, 1):
        for i in range(3):
            first, home = 6 + 8 * ((2 * i + 3 * s) % 5 if i else 2 * s), 128 + 7 * ((2 * i + 3 * s) % 5)
            plans[s, i] = [(-9, first, 0, 0, 0), (first + 13, home, 0, .20, (-.10, -.30, -.42)[i]), (home + 15, 999, 0, 0, 0)]
    for t in seconds(3.0):
        k, f = lambda *p: keys(t, *p), round(t * FPS)  # noqa: E731
        strain = k((.75, 0), (1.0, .6), (1.46, 1), (1.52, 0))
        tremble = strain * np.sin(TAU * 11 * t)
        q = dict(feet=stand(f, plans, lift=.20), by=k((0, 0), (.55, -.30), (1.0, -.40), (1.46, -.34), (1.60, .10), (1.95, .04), (2.6, 0)) + .006 * tremble, bz=k((0, 0), (.55, -.16), (1.0, -.02), (1.46, .12), (1.60, .46), (1.95, .42), (2.6, 0)), bp=k((0, 0), (.60, .12), (1.0, .17), (1.46, .21), (1.62, -.13), (1.95, -.08), (2.6, 0)),
                br=.006 * tremble, open=.30 * k((.45, 0), (1.0, .8), (1.46, 1), (1.62, 0)) + .012 * tremble, tilt=-.05 * strain + .02 * strain * np.sin(TAU * 11 * t - np.arange(7) * 1.4) + .10 * spring(t, 1.62, 3.5, 5) * np.linspace(.5, 1, 7), lift=.02 * strain, hp=k((.2, 0), (.8, .10), (1.46, .16), (1.6, -.12), (2.4, 0)), lid=k((.2, 0), (.7, .45), (1.5, .60), (1.7, .2), (2.3, 0)), jaw=k((.8, 0), (1.4, .3), (1.6, 0)),
                 feelp=k((.2, 0), (.8, .30), (1.46, .36), (1.64, -.40), (2.4, 0)),
                 armR=claw(t, "R", (0, "rest"), (.10, "rest"), (.36, "carry"), (.62, "brace"), (1.46, "brace"), (1.62, "heave", 1.4), (1.95, "heave"), (2.35, "carry"), (2.70, "rest"), push=(0, 0, .0)), armL=claw(t, "L", (0, "rest"), (.04, "rest"), (.30, "carry"), (.56, "brace"), (1.46, "brace"), (1.62, "heave", 1.4), (1.95, "heave"), (2.30, "carry"), (2.65, "rest")))
        out.append(q)
    return follow(out, False)


CHARGE = dict(windup=1.20, hit=1.20, until=None, run="rush", stop="brake")


def pace(u):
    """The running pose, also the last one of `charge` and the first one of `brake`. u: share of the round."""
    w = TAU * u
    return dict(by=-.16 + .030 * np.cos(2 * w - 1.4), br=.020 * np.sin(w - .4), bw=.030 * np.sin(w + .5), bp=.10 + .014 * np.sin(2 * w - .5), bz=.10, lid=.40, hp=-.10, hw=-.03 * np.sin(w), feelp=-.72, feelo=-.05, eyes=.12, jaw=.1,
                armR=claw(0, "R", (0, "ram"), push=(0, .03 * np.sin(2 * w - 2), .04 * np.sin(w - .9))), armL=claw(0, "L", (0, "guard"), push=(0, .04 * np.sin(2 * w - 1), .03 * np.sin(w))), tilt=.012 * np.sin(2 * w - .8 * np.arange(7)))


def charge():
    """Wind-up of the charge. The hammer comes before the face like a ram, the body draws back and low, the fore legs scrape the ground twice; at 1.2 s it goes off (then `rush`)."""
    out, end = [], pace(0.0)
    scrape = {}
    for s in (0, 1):
        for i in range(3):
            a = (26, 44)[s] if i == 0 else None
            scrape[s, i] = [(-9, a, 0, 0, 0), (a + 12, 999, 0, 0, -.34)] if a else [(-9, (10, 18)[s] + (6 if i == 2 else 0), 0, 0, 0), ((10, 18)[s] + (6 if i == 2 else 0) + 12, 999, 0, .06, -.14)]
    go = gait("rush", 0, .22)
    for t in seconds(1.2):
        k, f = lambda *p: keys(t, *p), round(t * FPS)  # noqa: E731
        last = k((1.02, 0), (1.2, 1))
        feet = stand(f, scrape, lift=.18)
        if last:  # the first stride takes off
            feet = feet * (1 - last) + go * last + [0, .10, 0] * np.full((2, 3, 1), np.sin(np.pi * last) ** .5)
        q = dict(feet=feet, by=k((0, 0), (.45, -.26), (1.02, -.34), (1.2, end["by"])), bz=k((0, 0), (.45, -.26), (1.02, -.48), (1.2, end["bz"])), bp=k((0, 0), (.45, .08), (1.02, .06), (1.2, end["bp"])), br=k((.4, 0), (.55, .03), (.75, -.03), (.95, .01), (1.2, end["br"])), bw=k((0, 0), (1.0, 0), (1.2, end["bw"])),
                 lid=k((.1, 0), (.5, .40), (1.2, .40)), hp=k((.1, 0), (.5, -.12), (1.2, -.10)), feelp=k((.1, 0), (.5, -.60), (1.2, -.72)), feelo=k((.1, 0), (.5, -.05), (1.2, -.05)), eyes=k((.1, 0), (.6, .12), (1.2, .12)), jaw=k((.1, 0), (.6, .1), (1.2, .1)), tilt=-.05 * k((.3, 0), (.8, 1), (1.05, 1), (1.2, 0)) + last * end["tilt"],
                 armR=claw(t, "R", (0, "rest"), (.10, "rest"), (.36, "carry"), (.66, "ram"), (1.2, "ram"), push=(end["armR"][0] - ARMS["R"]["ram"][0]) * [-1, 1, 1] * last + np.array([0, 0, -1]) * k((.66, 0), (1.02, .34), (1.2, 0))),
                 armL=claw(t, "L", (0, "rest"), (.55, "guard"), (1.2, "guard"), push=(end["armL"][0] - ARMS["L"]["guard"][0]) * last + np.array([0, 0, -1]) * k((.66, 0), (1.02, .30), (1.2, 0))))
        out.append(q)
    return follow(out, False)


def rush():
    out, n = [], GAITS["rush"]["time"]
    for t in seconds(n):
        out.append(dict(pace(t / n), feet=gait("rush", t / n, .22)))
    return follow(out, True)


BRAKE = dict(forward=2.7, time=.9)


def brake_way(f):
    u = np.clip(f / FPS / BRAKE["time"], 0, 1)
    return BRAKE["forward"] * (1 - (1 - u) ** 3), 0.0


def brake():
    """Stop out of the run: 2.7 m in .9 s in ever shorter steps, the body leans back, the hammer drops as an anchor, the bells clap forward."""
    out = []
    plans = ([(0, 9, 4.5, 0, 0), (17, 31, 24, 0, .10), (42, 70, 999, 0, .10), (84, 999, 999, 0, 0)], [(-9, 0, -4.5, 0, 0), (8, 20, 14, 0, .12), (30, 56, 48, 0, .16), (70, 999, 999, 0, 0)])
    start = pace(0.0)
    for t in seconds(1.9):
        k, f = lambda *p: keys(t, *p), round(t * FPS)  # noqa: E731
        q = {n: v * k((0, 1), (.5, 0)) for n, v in start.items() if n not in ("armR", "armL", "by", "bp", "bz")}
        q.update(rootz=float(brake_way(f)[0]), feet=stand(f, plans, brake_way, .22), by=k((0, start["by"]), (.18, -.26), (.60, -.30), (.95, -.16), (1.15, -.20), (1.7, 0)), bz=k((0, start["bz"]), (.35, -.22), (.80, -.10), (1.0, .12), (1.25, .04), (1.7, 0)), bp=k((0, start["bp"]), (.22, -.14), (.60, -.10), (.95, .09), (1.2, .0), (1.6, .0)),
                 tilt=.10 * spring(t, .9, 2.6, 4) * np.linspace(.5, 1, 7), armR=claw(t, "R", (0, "ram"), (.30, "carry"), (.90, "carry"), (1.10, "rest", 1.5), (1.9, "rest")), armL=claw(t, "L", (0, "guard"), (.5, "carry"), (1.2, "rest")))
        out.append(q)
    return follow(out, False)


# ---------- broken guard, change, death ----------
STAGGER, CRASH = dict(open=.54, shut=2.05), dict(open=.68, shut=2.62)


def broken(length, open_, shut, crash):
    """The hammer is flung up and back, the body rocks back and drops on its fore legs. The rear bells spring open from the last to the first and the gills shine until `shut`."""
    out = []
    for t in seconds(length):
        k = lambda *p: keys(t, *p)  # noqa: E731
        o = wave(t, open_ - .37, .05, .22, 4) * (1 - wave(t, shut, .05, .18, 4, False)) + .10 * spring(t, open_, 3, 5) * (t < shut)
        pant = k((open_, 0), (open_ + .3, 1), (shut - .1, 1), (shut + .1, 0))
        if crash:
            by, bz, bp = k((0, -.14), (.10, -.22), (.30, .02), (.62, -.40), (.80, -.34), (shut, -.36), (length - .26, 0)), k((0, .20), (.08, .44), (.30, -.30), (.62, -.10), (shut, -.06), (length - .26, 0)), k((0, .10), (.08, .16), (.30, -.16), (.62, .13), (.80, .10), (shut, .12), (length - .26, 0))
            right = ((0, "ram"), (.10, "ram"), (.34, "fore"), (.50, "flung"), (.84, "limp", 1.8), (shut - .1, "limp"), (shut + .16, "carry"), (length - .06, "rest"))
        else:
            by, bz, bp = k((0, -.05), (.18, .10), (.50, -.42), (.66, -.36), (shut, -.38), (length - .20, 0)), k((0, .20), (.18, -.34), (.50, -.12), (shut, -.08), (length - .20, 0)), k((0, .05), (.18, -.22), (.50, .14), (.66, .11), (shut, .13), (length - .20, 0))
            right = ((0, "fore"), (.16, "flung"), (.36, "flung"), (.66, "limp", 1.8), (shut - .1, "limp"), (shut + .14, "carry"), (length - .02, "rest"))
        breath = np.sin(TAU * 1.5 * (t - open_))
        q = dict(by=by + .018 * pant * breath, bz=bz, bp=bp, br=k((0, 0), (.20, -.13), (.55, .07), (shut, .05), (length - .1, 0)) + .012 * pant * np.sin(TAU * .75 * t), bw=k((0, 0), (.20, -.16), (.60, -.05), (shut, -.03), (length - .1, 0)), bx=k((0, 0), (.2, .12), (.6, .05), (length - .1, 0)),
                 open=o, beat=pant * np.sin(TAU * 1.5 * (t - open_) + .6), tilt=-.03 * pant * np.r_[0, 0, 0, np.sin(TAU * 1.5 * (t - open_) - .7 * np.arange(4))], hp=k((0, 0), (.2, -.14), (.55, .16), (shut, .14), (length - .1, 0)), hr=k((.2, 0), (.6, .08), (shut, .06), (length - .1, 0)), hw=.05 * pant * np.sin(TAU * .75 * t),
                eyes=k((0, 0), (.12, .34), (.5, .06), (shut, .06), (length - .1, 0)), eyew=.22 * pant * np.sin(TAU * 1.1 * t), lid=k((0, .2), (.1, 0), (.5, .06), (shut, .06), (length - .1, 0)), feelp=k((0, 0), (.15, -.4), (.55, .40), (shut, .34), (length - .1, 0)), jaw=.12 * pant * (1 + breath),
                 armR=claw(t, "R", *right), armL=claw(t, "L", (0, "guard"), (.20, "carry"), (.62, "limp", 1.6), (shut - .05, "limp"), (shut + .14, "carry"), (length - .02, "rest")), pinch=k((.1, 0), (.3, .35), (.8, .2), (shut, .2), (length - .1, 0)))
        out.append(q)
    return follow(out, False)


def stagger():
    return broken(2.4, STAGGER["open"], STAGGER["shut"], False)


def crash():
    return broken(3.0, CRASH["open"], CRASH["shut"], True)


def shift():
    """Change of phase, 4 s. It crouches, rears up with both claws high and all bells spread, rings from head to tail, slams down at 2.5 s, and the bells clap shut one after the other."""
    out = []
    plans = {(s, i): [(-9, 34 + 3 * s, 0, 0, 0), (150 + s, 190 + 12 * s, 0, .10, .16), (204 + 12 * s, 999, 0, 0, 0)] if i == 0 else [(-9, 999, 0, 0, 0)] for s in (0, 1) for i in range(3)}
    for t in seconds(4.0):
        k, f = lambda *p: keys(t, *p), round(t * FPS)  # noqa: E731
        up, i = k((.60, 0), (1.15, 1), (2.28, 1), (2.50, 0)), np.arange(7)
        ring_ = k((1.1, 0), (1.4, 1), (2.2, 1), (2.36, 0))
        feet, aside = stand(f, plans, lift=.2), k((.70, 0), (1.15, 1), (2.28, 1), (2.43, 0))
        for s in (0, 1):  # the fore legs hang in the air
            feet[s, 0] += [aside, up, aside] * np.array([(1, -1)[s] * .12, .98 + .06 * np.sin(TAU * 1.6 * t + 2 * s), .04])
        q = dict(feet=feet, by=k((0, 0), (.45, -.34), (.60, -.34), (1.15, .42), (2.28, .46), (2.50, -.40), (2.62, -.32), (2.85, -.35), (3.8, 0)), bz=k((0, 0), (.45, -.05), (1.15, -.42), (2.28, -.44), (2.50, .16), (3.0, .10), (3.8, 0)), bp=k((0, 0), (.45, .08), (1.15, -.36), (2.28, -.38), (2.50, .10), (2.64, .04), (3.8, 0)),
                 br=.03 * ring_ * np.sin(TAU * 2.4 * t), open=.62 * wave(t, .95, .07, .30, 4) * (1 - wave(t, 2.50, .10, .16, 4, False)) * (1 + .22 * ring_ * np.sin(TAU * 2.4 * t - .9 * np.arange(4))), beat=ring_ * np.sin(TAU * 2.4 * t), tilt=.10 * ring_ * np.sin(TAU * 2.4 * t - .9 * i) + .10 * spring(t, 2.50, 4, 5) * np.linspace(.5, 1, 7), lift=.05 * ring_ * (1 + np.sin(TAU * 2.4 * t - .9 * i)),
                 hp=k((.1, 0), (.5, .10), (1.15, -.20), (2.28, -.22), (2.56, .14), (3.4, 0)), jaw=k((.8, 0), (1.2, .45), (2.3, .45), (2.6, 0)), lid=k((.1, 0), (.5, .6), (1.0, 0), (2.4, 0), (2.5, .8), (2.8, .3), (3.8, 0)), eyes=k((.7, 0), (1.2, -.14), (2.4, -.1), (2.8, 0)), feelp=k((.2, 0), (.5, .2), (1.2, -.55), (2.26, -.5), (2.66, .15), (3.4, 0)), feelo=k((.8, 0), (1.2, -.10), (2.4, -.10), (2.7, 0)),
                 armR=claw(t, "R", (0, "rest"), (.14, "rest"), (.60, "carry"), (.90, "fore"), (1.20, "high"), (2.26, "high"), (2.50, "down", 1.5), (3.00, "down"), (3.45, "carry"), (3.80, "rest"), push=(.10 * up, .34 * up, -.10 * up)),
                 armL=claw(t, "L", (0, "rest"), (.10, "rest"), (.55, "carry"), (.86, "fore"), (1.16, "high"), (2.26, "high"), (2.51, "plant", 1.5), (3.00, "plant"), (3.40, "carry"), (3.75, "rest"), push=(.10 * up, .34 * up, -.10 * up)), pinch=k((.8, 0), (1.15, .35), (2.3, .35), (2.5, 0)))
        out.append(q)
    return follow(out, False)


DEATH = dict(down=1.65, still=3.4)


def death():
    """It rears once more, the gills flicker, the legs give way one after the other. It comes down on its keel at 1.65 s, the bells sink shut one by one, the hoods close over the eyes."""
    out = []
    for t in seconds(4.0):
        k = lambda *p: keys(t, *p)  # noqa: E731
        feet = np.zeros((2, 3, 3))
        for s in (0, 1):
            for i in range(3):
                late = .07 * ((2 * i + 3 * s) % 5)
                go = k((1.05 + late, 0), (1.55 + late, 1))
                way = REST[s][i] * [1, 0, 1] / np.linalg.norm(REST[s][i] * [1, 0, 1])
                feet[s, i] = -way * .34 * go + [0, .22 * np.sin(np.pi * go) + .005 * go, 0]
        o = .85 * wave(t, .25, .06, .24, 4) * (1 - wave(t, 1.95, .30, .22, 4, True))
        q = dict(feet=feet, curl=k((1.1, 0), (1.8, .35)), by=k((0, 0), (.40, .20), (.80, .10), (1.10, .04), (1.65, -.60), (1.76, -.56), (1.90, -.60)), bz=k((0, 0), (.40, -.30), (.9, -.14), (1.65, 0), (1.9, .02)), bp=k((0, 0), (.40, -.20), (.80, -.06), (1.20, .02), (1.65, .09), (1.80, .05), (2.1, .05)), br=k((0, 0), (.4, .06), (.85, -.10), (1.3, .05), (1.68, .07), (1.85, .045)),
                 bw=k((0, 0), (.5, .08), (1.0, -.05), (1.6, .03)), open=o, beat=k((.4, 0), (.6, 1), (1.6, .6), (2.4, 0)) * np.sin(TAU * 2 * t), tilt=.09 * spring(t, 1.65, 3.5, 4) * np.linspace(.5, 1, 7), hp=k((0, 0), (.4, -.18), (1.2, .05), (1.7, .14), (2.6, .16)), hr=k((1.2, 0), (2.2, .05)), jaw=k((0, 0), (.4, .4), (1.4, .2), (2.4, .05)),
                 eyes=k((0, 0), (.4, -.1), (1.5, .15), (2.8, .42)), eyep=k((1.5, 0), (2.8, .26)), lid=k((.3, 0), (1.4, .35), (1.9, .40), (2.3, .40), (3.2, .98)), feelp=k((0, 0), (.4, -.45), (1.2, .0), (1.75, .36), (2.6, .42)), feelo=k((1.5, 0), (2.5, .14)),
                 armR=claw(t, "R", (0, "rest"), (.10, "rest"), (.46, "fore"), (.80, "fore"), (1.30, "carry"), (1.72, "limp", 1.8)), armL=claw(t, "L", (0, "rest"), (.08, "rest"), (.42, "fore"), (.85, "fore"), (1.66, "limp", 1.7)), pinch=k((.2, 0), (.5, .4), (1.2, .1), (2.4, .28)), keel=k((1.50, 0), (1.66, 1)))
        out.append(q)
    return follow(out, False)


CLIPS = dict(sleep=sleep, wake=wake, idle=idle, rest=rest, walk=walk, stride=stride, turnL=turn_left, turnR=turn_right, drift=drift, ring=ring, strike=strike, sweep=sweep, flow=flow, charge=charge, rush=rush, brake=brake, stagger=stagger, crash=crash, shift=shift, death=death)
LOOPS = ("sleep", "idle", "rest", "walk", "stride", "turnL", "turnR", "rush")
# Way of the root while a clip runs in place: metres a second ahead, radians a second to the left.
PACE = dict(walk=(SPEED["walk"], 0), stride=(SPEED["stride"], 0), rush=(SPEED["rush"], 0), turnL=(0, SPEED["turnL"]), turnR=(0, -SPEED["turnR"]))
# Light of the gills, 0 to 1 over the seconds of a clip. The game may set any other value.
GLOW = {k: [[0, 0]] for k in CLIPS}
GLOW.update(stagger=[[.15, 0], [.50, 1], [2.0, 1], [2.3, 0]], crash=[[.30, 0], [.64, 1], [2.58, 1], [2.9, 0]], shift=[[.9, 0], [1.2, .55], [1.5, .35], [1.8, .6], [2.1, .35], [2.36, .6], [2.8, 0]],
            death=[[.2, 0], [.5, .8], [.7, .35], [.85, .75], [1.1, .3], [1.3, .55], [1.8, .25], [3.0, 0]])


FEEL = [(f"{n}{s}", np.array([k, 1, 1]) * np.array(p)) for s, k in (("L", 1), ("R", -1)) for n, p in (("feelerB", (.10, -.22, .34)), ("feelerC", (.03, -.22, .18)), ("feelerC", (.08, -.86, .32)), ("barb", (.18, -.54, .42)))]
BODY = ("bx", "by", "bz", "bp", "bw", "br")


def most(good, high=1.0, rounds=8):
    """The largest share of `high` that is still good."""
    if good(high):
        return high
    low = 0.0
    for _ in range(rounds):
        mid = (low + high) / 2
        low, high = (mid, high) if good(mid) else (low, mid)
    return low


def early(v, reach, loop):
    """The largest value `reach` steps around, with soft ends: what has to happen at one step begins before it."""
    v = np.r_[v[-2 * reach - 1:-1], v, v[1:2 * reach + 1]] if loop else np.pad(v, 2 * reach, mode="edge")
    v = np.array([v[i:i + 2 * reach + 1].max() for i in range(len(v) - 2 * reach)])
    soft = np.hanning(2 * reach + 3)[1:-1]
    return np.convolve(v, soft / soft.sum(), "valid")


SHELL = ["body", "tail", "jawL", "jawR", "head"]


def settle(mesh, frames, loop):
    """Fits the drawn poses to the ground: the body leans no further than the legs reach, a claw lies on the ground and not in it, and the feelers rise in time."""
    less = np.array([0.0 if solve(q).miss < .008 else 1 - most(lambda k: solve(dict(q, **{n: k * q.get(n, 0.0) for n in BODY})).miss < .008) for q in frames])
    for q, k in zip(frames, 1 - early(less, 5, loop)):
        q.update({n: k * q.get(n, 0.0) for n in BODY})
        if q.get("keel"):
            q["by"] += (.006 - lowest(mesh, solve(q), SHELL)[0]) * q["keel"]
    sink = np.array([max(0.0, .006 - lowest(mesh, solve(q), SHELL + ["barbL", "barbR"])[0]) for q in frames])
    for q, up in zip(frames, early(sink, 6, loop)):  # nothing of the body goes into the ground
        q["by"] += up
    for q in frames:
        p = solve(q)
        for s in "RL":
            deep = .004 - lowest(mesh, p, ["hand" + s, "fingerL"] if s == "L" else ["handR"])[0]
            if deep > 0:
                q["arm" + s] = (q["arm" + s][0] + [0, deep, 0], q["arm" + s][1])
    free = lambda q, up: min(p.spot(n, v)[1] for p in [solve(dict(q, feelp=q["feelp"] - up))] for n, v in FEEL) > .05  # noqa: E731
    need = np.array([0.0 if all(free(q, up) for up in (0, .2, .4, .6)) else max((up + .1 for up in np.arange(0, 1.15, .1) if not free(q, up)), default=0) for q in frames])
    high = early(need, 9, loop)
    if not loop and not need[-1]:  # the next clip begins with hanging feelers
        high *= np.clip(np.arange(len(need))[::-1] / 12, 0, 1)
    for q, up in zip(frames, high):
        q["feelp"] -= up
    return [solve(q) for q in frames]


def clips(mesh):
    """All poses. With `keel` the body is laid on the ground whatever its tilt."""
    return {name: settle(mesh, make(), name in LOOPS) for name, make in CLIPS.items()}


# The shell: three balls along the spine, their tops at the back (3.4 m), none below the ground.
HITS = dict(hammer=("handR", (0, 0, .62), .62), claw=("handL", (.04, 0, .80), .5), head=("head", (0, .12, .55), .8), shellA=("body", (0, 1.16, 1.15), 1.3), shellB=("body", (0, 1.16, -.15), 1.3), shellC=("body", (0, .96, -1.40), 1.3), gills=("body", (0, 2.11, -1.75), 1.5))


def facts(made):
    """Numbers for the game. points: joint, place seen from it and radius for what hits and what can be hit; at: where the hammer is at the moment of the hit."""
    points = {}
    for name, (joint, at, r) in HITS.items():
        f = dict(hammer=HAMMER, claw=SLIM).get(name)
        points[name] = dict(joint=joint, at=[round(float(v), 3) for v in (np.array(at) @ f["frame"] if f else at)], radius=r)
    moves = {}
    for name, m in dict(drift=DRIFT, ring=RING, strike=STRIKE, sweep=SWEEP, flow=FLOW, charge=CHARGE).items():
        pose = made[name][min(round(m["hit"] * FPS), len(made[name]) - 1)]
        moves[name] = dict({k: v for k, v in m.items() if v is not None}, at=[round(float(v), 2) for v in pose.spot("handR", points["hammer"]["at"])])
    return dict(speed={k: round(float(v), 3) for k, v in SPEED.items()}, moves=moves, points=points, open=dict(stagger=[STAGGER["open"], STAGGER["shut"]], crash=[CRASH["open"], CRASH["shut"]]), brake=BRAKE, death=DEATH, tips=[[round(a - b, 4) for a, b in zip(row[3], row[2])] for row in LEGS])
