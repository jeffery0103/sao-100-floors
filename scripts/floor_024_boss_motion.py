"""Pose solver, checks and files of Bell-back, the guardian of floor 24. Needs only numpy.

python floor_024_boss_motion.py     writes both GLB files again from work/boss*.npz (made by build_floor_024_boss.py) and checks the clips of floor_024_boss_clips.py.
What a clip sets first: the body, the places of the six tips and of both wrists, the bells. Legs and arms are solved from that, so whatever carries cannot slide.
"""
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from floor_024_boss_body import HAMMER, LEGS, RIG, SLIM, frame  # noqa: E402
from floor_024_rig import Pose, limits, norm, reach, skinned, turn, write_glb  # noqa: E402

FPS = 60
WORK, OUT = HERE.parent / "work", HERE.parent / "docs/demos/floor-024"
UP = np.array([0, 1.0, 0])
STILL = np.zeros((2, 3, 3))  # shift of every tip: side (left, right), leg, x y z
REST = [np.array([[p[3][0] * k, p[3][1], p[3][2]] for p in LEGS]) for k in (1, -1)]

# Open bells 4 to 7: how far each tilts back, how far it rises and goes back.
OPEN = dict(pitch=(-.80, -.86, -.92, -.98), up=(.50, 1.00, 1.48, 1.92), back=(.06, -.10, -.28, -.48))
RISE = (.10, .10, .10, .10)  # way of the gills
LEAN = (.10, .20, .28, .34)


def hold(arm, wrist, along, open_):
    """Place of a wrist for the right or left claw, seen from the root, and the turn of the hand. x and the x of both directions count outwards."""
    m = np.array([arm["k"], 1, 1])
    f = frame(m * along, m * open_)
    return np.array(wrist, float) * m, f.T @ arm["frame"]


def swing(rest, now, side0, side1):
    def axes(d, s):
        s = norm(s - norm(d) * (norm(d) @ s))
        return np.c_[s, norm(d), np.cross(s, norm(d))]
    return axes(now, side1) @ axes(rest, side0).T


def solve(q):
    g = lambda k: q.get(k, 0.0)  # noqa: E731
    p = Pose(RIG)
    p.miss = p.short = 0
    p.set("root", turn(0, g("rootw"), 0), move=(g("rootx"), 0, g("rootz")))
    p.set("body", turn(g("bp"), g("bw"), g("br")), move=(g("bx"), g("by"), g("bz")))
    p.set("head", turn(g("hp"), g("hw"), g("hr")))
    p.set("tail", turn(g("tp"), g("tw"), 0))
    tilt, lift, sway = (np.broadcast_to(q.get(k, 0.0), 7) for k in ("tilt", "lift", "sway"))
    wide = np.broadcast_to(q.get("open", 0.0), 4)
    for i in range(7):
        o = wide[i - 3] if i > 2 else 0.0
        pitch, up, back = (o * OPEN[k][i - 3] if i > 2 else 0.0 for k in ("pitch", "up", "back"))
        p.set(f"plate{i + 1}", turn(tilt[i] + pitch, 0, sway[i]), move=(0, lift[i] + up, back))
    for i in range(3):
        p.set(f"reed{i + 1}", turn(g("reedp"), 0, g("reedr")))
    for s, k, side in (("L", 1, 0), ("R", -1, 1)):
        p.set("eye" + s, turn(g("eyep"), g("eyew") + k * g("eyeo"), -k * g("eyes")))
        p.set("lid" + s, turn(g("lid"), 0, 0))
        p.set("jaw" + s, turn(.5 * g("jaw"), k * g("jaw"), 0))
        p.set("barb" + s, turn(g("feelp") * .8, g("feelw"), 0))
        for n, f in (("A", .6), ("B", .9), ("C", 1.2)):
            p.set(f"feeler{n}{s}", turn(f * g("feelp"), f * (g("feelw") + k * g("feelo")), 0))
        for i in range(3, 7):
            o, beat = wide[i - 3], g("beat")
            p.set(f"gill{i + 1}{s}", turn(1.52 * (1 - o) - LEAN[i - 3] * o + .03 * beat, 0, k * .04 * beat), move=(0, RISE[i - 3] * o, 0))
        arm(p, HAMMER if s == "R" else SLIM, *q.get("arm" + s, (None, None)))
        for i in range(3):
            leg(p, i, s, k, q.get("feet", STILL)[side][i], g("curl"))
    m = SLIM["frame"][1]
    cross, a = np.array([[0, -m[2], m[1]], [m[2], 0, -m[0]], [-m[1], m[0], 0]]), g("pinch")
    p.set("fingerL", np.eye(3) + np.sin(a) * cross + (1 - np.cos(a)) * cross @ cross)
    return p


def arm(p, data, wrist=None, hand=None):
    """The wrist is set first. The elbow goes outwards and up."""
    s, k = data["side"], data["k"]
    a0, b0, c0 = (np.array(data[n]) for n in ("shoulder", "elbow", "wrist"))
    goal = p.place[0] + p.world[0] @ (c0 if wrist is None else wrist)
    start, pole = p.set("armA" + s), np.array([k * 1.0, .45, -.1])
    elbow, end, miss = reach(start, goal, np.linalg.norm(b0 - a0), np.linalg.norm(c0 - b0), p["body"] @ pole)
    p.short = max(p.short, miss)
    side0, side = np.cross(pole, c0 - a0), np.cross(p["body"] @ pole, end - start)
    p.set("armA" + s, world=swing(b0 - a0, elbow - start, side0, side))
    p.set("armB" + s, world=swing(c0 - b0, end - elbow, side0, side))
    p.set("hand" + s, world=p.world[0] @ (np.eye(3) if hand is None else hand))


def leg(p, i, s, k, shift, curl):
    """The tip is set first; the toe leans after the distance from the hip, thigh and shin follow in the upright plane of the leg."""
    hip0, knee0, ankle0, tip0 = (np.array(v) * [k, 1, 1] for v in LEGS[i])
    a, b, c = (f"leg{i + 1}{n}{s}" for n in "ABC")
    goal = p.place[0] + p.world[0] @ (tip0 + shift)
    start, flat = p.set(a), np.array([1.0, 0, 1.0])
    away0, away = norm((tip0 - hip0) * flat), norm((goal - start) * flat)
    side0, side = np.cross(UP, away0), np.cross(p["body"] @ UP, away)
    far = np.linalg.norm((goal - start) * flat) - np.linalg.norm((tip0 - hip0) * flat)
    la, lb, rest = np.linalg.norm(knee0 - hip0), np.linalg.norm(ankle0 - knee0), ankle0 - tip0
    high, inward = rest[1], -(rest @ away0)
    first, best = np.arctan2(inward, high) + .75 * far - curl, None
    for more in np.linspace(0, 1.2, 13):
        for sign in (1, -1):
            lean = first + sign * more
            ankle = goal + np.hypot(high, inward) * (UP * np.cos(lean) - away * np.sin(lean))
            knee, ankle2, miss = reach(start, ankle, la, lb, p["body"] @ UP + .55 * away)
            if best is None or miss < best[0] - 1e-5:
                best = (miss, knee, ankle2)
        if best[0] < 1e-4:
            break
    miss, knee, ankle = best
    p.miss = max(p.miss, miss)
    p.set(a, world=swing(knee0 - hip0, knee - start, side0, side))
    p.set(b, world=swing(ankle0 - knee0, ankle - knee, side0, side))
    p.set(c, world=swing(tip0 - ankle0, goal - ankle, side0, side))


# ---------- checks and files ----------

def lowest(mesh, pose, names=None):
    """Height and joint of the lowest point, over all joints or some."""
    at = np.array(RIG.names)[mesh["joints"][:, 0]]
    k = np.ones(len(at), bool) if names is None else np.isin(at, names)
    y = skinned(mesh["points"][k], mesh["joints"][k], mesh["weights"][k], RIG, pose)[:, 1]
    return y.min(), at[k][np.argmin(y)]


def ground(mesh, made, pace):
    """Sinking of any part, sliding of tips that carry, limbs too short for their place, and the fastest turn of a joint in one step."""
    tips = [(f"leg{i + 1}C{s}", (np.array(LEGS[i][3]) - LEGS[i][2]) * [k, 1, 1]) for s, k in (("L", 1), ("R", -1)) for i in range(3)]
    names = np.array(RIG.names)
    for clip, poses in made.items():
        low = min((*lowest(mesh, p), i) for i, p in enumerate(poses))
        at = np.array([[p.spot(n, v) for n, v in tips] for p in poses])
        touch = (at[1:, :, 1] < .020) & (at[:-1, :, 1] < .020)  # a tip rests at 16 mm, the round of its end
        ahead, spin = pace.get(clip, (0, 0))
        back = np.stack([at[:-1, :, 0] - at[:-1, :, 2] * spin / FPS, at[:-1, :, 2] + at[:-1, :, 0] * spin / FPS - ahead / FPS], -1)
        slide = (np.linalg.norm(at[1:][..., [0, 2]] - back, axis=-1) * touch).max()
        w = np.array([p.world for p in poses])
        turned = np.arccos(np.clip((np.einsum("fnij,fnij->fn", w[1:], w[:-1]) - 1) / 2, -1, 1))
        f, j = np.unravel_index(turned.argmax(), turned.shape)
        print(f"{clip:8s} {(len(poses) - 1) / FPS:5.2f} s  lowest {low[0] * 1000:6.1f} mm ({low[1]}, {low[2]})  slide {slide * 1000:5.1f} mm  leg short {max(p.miss for p in poses) * 1000:5.1f}  arm short {max(p.short for p in poses) * 1000:5.1f} (step {int(np.argmax([p.short for p in poses]))})  fastest {np.degrees(turned[f, j]):4.1f} deg ({names[j]}, {f})")


def write(shape=False):
    from floor_024_boss_clips import GLOW, LOOPS, PACE, clips, facts
    mesh, low = (dict(np.load(WORK / f"{n}.npz")) for n in ("boss", "boss_low"))
    OUT.mkdir(parents=True, exist_ok=True)
    made, extras = {}, None
    if not shape:
        made = clips(mesh)
        ground(mesh, made, PACE)
        for name in LOOPS:
            if np.abs(np.array(made[name][0].world) - np.array(made[name][-1].world)).max() > .02:
                raise RuntimeError(f"{name} does not close")
        extras = dict(facts(made), glow=GLOW, loops=list(LOOPS))
    for name, title, m, size, image, triangles, most in (("boss", "Bellback", mesh, 2048, WORK / "boss_2048.jpg", 45000, 3_000_000), ("boss_low", "BellbackLow", low, 1024, WORK / "boss_1024.jpg", 16000, 900_000)):
        image = image.read_bytes()
        if len(image) > 500_000:
            raise RuntimeError(f"the picture of {size} has {len(image)} bytes")
        lamp = ("BellbackGill", np.isin(m["part"], ("Gill", "Hollow"))[m["faces"][:, 0]], 1.0)
        limits(write_glb(OUT / f"{name}.glb", title, m, RIG, image, made if name == "boss" else None, extras if name == "boss" else None, fps=FPS, lamp=lamp, stand=solve({}), thin=4e-4), triangles, most, 70)
        print("picture", len(image))


if __name__ == "__main__":
    write()
