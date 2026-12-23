"""Measures and skeleton of Bell-back, the guardian of floor 24. Needs only numpy.

Axes as in glTF: X to the creature's left, Y up, +Z forward, metres. The hammer is the right claw (-X), the slim claw the left one (+X).
Heights and lengths are read off the side view of the sheet (6.8 mm a pixel), the width is stretched to the 5.2 m of the order.
"""
import numpy as np

from floor_024_rig import Rig  # noqa: F401

TAU = 2 * np.pi

# Upper bells, front to rear: z of the crown, crown height, half width, reach ahead, reach behind, rim height ahead, at the side, behind.
BELLS = ((1.02, 2.92, 1.60, .84, .84, 2.34, 1.90, 1.80), (.40, 3.40, 1.52, .62, .60, 2.80, 2.50, 2.36), (-.20, 3.18, 1.49, .56, .56, 2.56, 2.32, 2.18), (-.74, 2.94, 1.55, .52, .52, 2.34, 2.12, 2.00),
         (-1.23, 2.69, 1.70, .48, .48, 2.12, 1.92, 1.82), (-1.67, 2.43, 1.85, .44, .46, 1.92, 1.72, 1.64), (-2.03, 2.17, 2.10, .44, .50, 1.72, 1.40, 1.46))
# Side bells under the upper ones 2 to 6: z, half width, reach ahead, reach behind, rim height ahead, at the side, behind.
SIDES = {1: (.16, 2.60, .72, .58, 1.74, 1.52, 1.36), 2: (-.40, 2.56, .58, .56, 1.70, 1.47, 1.32), 3: (-.92, 2.45, .55, .54, 1.64, 1.42, 1.28), 4: (-1.40, 2.28, .52, .52, 1.58, 1.38, 1.25), 5: (-1.84, 2.04, .50, .48, 1.52, 1.34, 1.24)}

# Walking legs of the left side: hip, knee, ankle, tip.
LEGS = (((1.00, .98, .74), (1.62, 1.28, .88), (2.02, .40, .98), (2.08, .016, 1.00)), ((1.04, .98, -.16), (1.70, 1.28, -.18), (2.10, .40, -.20), (2.16, .016, -.20)), ((.96, .96, -1.08), (1.56, 1.26, -1.40), (1.94, .40, -1.52), (2.00, .016, -1.53)))


def frame(along, open_):
    """Rows: towards the open side (c), across, along the hand (l)."""
    l = np.array(along, float) / np.linalg.norm(along)  # noqa: E741
    c = np.array(open_, float) - l * (np.array(open_, float) @ l)
    c /= np.linalg.norm(c)
    return np.array([c, np.cross(l, c), l])


HAMMER = dict(side="R", k=-1, shoulder=(-1.00, .98, 1.55), elbow=(-1.85, 1.08, 1.95), wrist=(-1.66, 1.045, 2.46), frame=frame((.02, -1, .12), (.80, 0, -.60)))
SLIM = dict(side="L", k=1, shoulder=(1.00, .98, 1.55), elbow=(1.86, 1.08, 1.92), wrist=(1.74, 1.03, 2.40), frame=frame((-.36, -.72, .60), (-.80, 0, -.45)), hinge=(.13, 0, .31))

EYE = dict(foot=(.36, 1.83, 2.15), head=(.59, 2.10, 2.34))
FEELER = ((.30, 1.60, 2.42), (.42, 1.70, 2.80), (.52, 1.48, 3.14))
BARB = (.16, 1.46, 2.46)
REEDS = ((1, .10), (0, 1.22), (0, -1.22))  # which bell they grow behind, and how far to the side

TABLE = [("root", None, (0, 0, 0)), ("body", "root", (0, 1.30, 0)), ("head", "body", (0, 1.75, 1.35)), ("tail", "body", (0, 1.35, -1.95))]
for i, b in enumerate(BELLS):
    TABLE.append((f"plate{i + 1}", "body", (0, b[7], b[0] - b[4]) if i > 2 else (0, b[6], b[0])))  # the rear four turn about their hind rim
for i, (n, x) in enumerate(REEDS):
    b = BELLS[n]
    TABLE.append((f"reed{i + 1}", f"plate{n + 1}", (x, b[1] - .20 - .28 * abs(x), b[0] - .36)))
for s, k in (("L", 1), ("R", -1)):
    m = np.array([k, 1, 1])
    TABLE += [("eye" + s, "head", m * EYE["foot"]), ("lid" + s, "eye" + s, m * EYE["head"]), ("jaw" + s, "head", m * (.25, 1.35, 2.0)), ("barb" + s, "head", m * BARB)]
    TABLE += [(f"feeler{n}{s}", up, m * p) for n, up, p in zip("ABC", ("head", "feelerA" + s, "feelerB" + s), FEELER)]
    TABLE += [(f"gill{i + 1}{s}", "body", m * (.02, BELLS[i][1] - .64, BELLS[i][0] - .06)) for i in range(3, 7)]
for a in (HAMMER, SLIM):
    s = a["side"]
    TABLE += [("armA" + s, "body", a["shoulder"]), ("armB" + s, "armA" + s, a["elbow"]), ("hand" + s, "armB" + s, a["wrist"])]
TABLE.append(("fingerL", "handL", np.array(SLIM["wrist"]) + np.array(SLIM["hinge"]) @ SLIM["frame"]))
for s, k in (("L", 1), ("R", -1)):
    for i, row in enumerate(LEGS, 1):
        TABLE += [(f"leg{i}{n}{s}", up, (p[0] * k, p[1], p[2])) for n, up, p in zip("ABC", ("body", f"leg{i}A{s}", f"leg{i}B{s}"), row)]
# The shell is drawn 5.2 m wide and then narrowed to 3.6 m, as on the sheet. Shell pieces are squeezed with the joints they hang on;
# what hangs on them only moves inwards. Legs and arms are given where they end up.
BROAD = 1.80 / 2.60
SQUEEZED = ("Bell", "Hollow", "Side", "Moss", "Head", "Trunk", "Tile", "Tail", "Gill", "Stem")
SHIFT = {}
for name, up, p in TABLE:
    shell = name in ("root", "body", "head", "tail") or name.startswith("plate")
    SHIFT[name] = 0.0 if name.startswith(("arm", "leg", "hand", "finger")) else p[0] * (BROAD - 1) if shell or up in ("body", "head", "tail") or up.startswith("plate") else SHIFT[up]


def lower(y):
    """The shell sinks onto the legs and keeps its back at 3.4 m: the rims come down 0.4 m, the keel 0.15 m."""
    return y + np.interp(y, (0, .80, 1.40, 3.40), (0, -.15, -.40, 0))


def flat(name):
    """Joints whose pieces are lowered point by point; the rest move whole."""
    return name in ("root", "body", "tail") or name.startswith(("plate", "gill"))


DROP = {}
for name, up, p in TABLE:
    rim = p[1] + .40 if name == "head" else p[1]  # the head sinks with the rim above it
    DROP[name] = 0.0 if name.startswith(("arm", "leg", "hand", "finger")) else lower(rim) - rim if flat(name) or name == "head" else DROP[up]
JOINTS = {n: np.array(p, float) for n, _, p in TABLE}  # as drawn: the builder works with these
RIG = Rig([(n, up, np.array(p, float) + [SHIFT[n], DROP[n], 0]) for n, up, p in TABLE])
