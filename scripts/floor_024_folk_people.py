"""Who the townspeople are: base body, build, pose, face, colours and what their hands do. floor_024_folk_wear.py explains the words of a look.

build: scale of every joint along x, y, z. pose: turns of the joints in the rest pose, in degrees. stance: turns added while standing.
carries: arms that keep still while walking (hold: how far they still swing, degrees). seat: height of what the person sits on. work(0 to 1): turns of the trade, added to the idle clip.
stroll: turns added while walking. stow: a mesh that folds away into the body while walking (what the person sits on). tint: colour of the baked shade.
"""
from floor_024_folk_kit import ease, wave

LOOSE = (20, 30, 18), (25, 34, 20), (30, 36, 22), (34, 38, 22)
HALF = (26, 36, 22), (34, 42, 26), (40, 45, 28), (44, 46, 28)
FIST = (52, 74, 40), (56, 76, 42), (58, 76, 42), (58, 74, 40)


def fingers(side, curl):
    """curl: degrees of the three joints, from the first finger to the little one. The thumb closes with them."""
    s, close = 1 if side == "left" else -1, curl[0][0] / 20
    return {f"{side}{n}{j}": (0, s * a, 0) for n, all_ in zip(("Index", "Middle", "Ring", "Little"), curl) for j, a in zip(("Proximal", "Intermediate", "Distal"), all_)} | {
        side + "ThumbProximal": (0, s * 8 * close, s * 24), side + "ThumbIntermediate": (0, s * 6 * close, s * 10)}


def knead(p):
    press = max(0, wave(p * 2)) ** .7 * (1 if p < .5 else .8)
    return {"UpperArm.R": (7 * press, 0, 3 * wave(p * 2, 1, .2)), "LowerArm.R": (6 * press, 0, -7 * wave(p * 2, 1, .25)), "Spine": (2.5 * press, 0, 0), "Chest": (2 * press, 0, 0), "Head": (9 - 5 * ease(.3, .42, p) * (1 - ease(.64, .8, p)), 0, 0),
            "UpperArm.L": (0, 0, 1.5 * press)}


def mend(p):
    pull = ease(.05, .30, p) * (1 - ease(.36, .52, p)) + ease(.55, .78, p) * (1 - ease(.84, .99, p))
    return {"UpperArm.R": (-4 * pull, -9 * pull, 0), "LowerArm.R": (-26 * pull, 0, 14 * pull), "Hand.R": (0, 0, -18 * pull), "LowerArm.L": (2 * wave(p * 2), 0, 2 * wave(p * 2, 1, .3)),
            "Head": (-3 * pull, 0, -6 * pull), "Chest": (0, 0, -1.5 * pull)}


def look_around(p):
    far = ease(.06, .22, p) * (1 - ease(.40, .56, p)) - .7 * ease(.55, .72, p) * (1 - ease(.86, .99, p))
    return {"Head": (-1.5 * abs(far), 0, 20 * far), "Neck": (0, 0, 8 * far), "Chest": (0, 0, 4 * far), "UpperArm.R": (2 * far, 0, 0)}


def watch(p):
    far = wave(p)
    return {"Head": (0, 0, 13 * far), "Neck": (0, 0, 5 * far)}


def play(p):
    sail = wave(p * 2)
    return {"LowerArm.R": (7 * sail, 0, 5 * wave(p * 2, 1, .25)), "UpperArm.R": (-3 * sail, 0, 0), "Head": (6 + 3 * sail, 0, -11), "Neck": (3, 0, -4), "Chest": (1.5, 0, 2 * wave(p)), "UpperArm.L": (6 * wave(p), 0, 0)}


PEOPLE = {
    "fisher": dict(
        base="male",
        stance={"Spine": (0, 1.5, 3), "Chest": (0, 1, 4), "Neck": (0, -1, -3), "Head": (1, -2.5, -3), "UpperArm.R": (7, -2, 0), "LowerArm.R": (-30, 0, -12),
                "UpperArm.L": (4, 0, 0)},
        build=dict(hips=(1.16, 1.20, 1), spine=(1.20, 1.36, 1), chest=(1.17, 1.26, 1), upperChest=(1.19, 1.18, 1), neck=(1.28, 1.22, .94), head=(1, 1, 1),
                   leftShoulder=(1.16, 1.1, 1.1), leftUpperArm=(1.0, 1.36, 1.36), leftLowerArm=(1.0, 1.34, 1.34), leftHand=(1.08, 1.16, 1.22),
                   leftUpperLeg=(1.22, 1.20, 1), leftLowerLeg=(1.2, 1.2, 1)),
        pose=dict(leftShoulder=(0, 3, 0), leftUpperArm=(0, 73, 0), leftLowerArm=(-16, -3, 0), leftHand=(8, 8, 8), leftThumbProximal=(0, 8, 24), leftThumbIntermediate=(0, 6, 10),
                  leftUpperLeg=(0, -6, 0), leftLowerLeg=(1, 3, 0)) | fingers("left", LOOSE),
        face=dict(eyes=(.90, .80), sink=.002, jaw=1.16, width=1.05, chin=.008, nose=.005, nostrils=.25, ears=.006, beard=dict(full=.0065)),
        look=dict(skin="D9A17A", blush="C9694C", rosy=.28, lips="A8604E", lip=.35, line="7A4232", age=.75, smile=1.5, crease=.0050,
                  iris=("4A5660", "93A6AE", .98), gaze=.12, near=.03,
                  lash=dict(color="2A2022", wide=.0024, low=.0006, wing=.0022, shape=[.6, .9, 1, .8]),
                  brow=dict(color="33261F", line=((-.020, .0208, .0024), (-.008, .0215, .0034), (.008, .0215, .0030), (.023, .0150, .0006))),
                  hair=dict(dark="2A211D", mid="46382F", light="7C6755"), hairline=((0, 44), (40, 40), (62, 22), (80, 6), (100, -4), (125, -30), (180, -44)),
                  beard=dict(full=.0065, color="4B392D", light="8C6F58"), tuft=((-34, 16), (-20, 13), (24, 14)), bare=dict(neck=(.070, .030, .052, .02), arm=.40))),
    "flower": dict(
        base="female", carries=".L", swing=15, glance=-1, tint=(.60, .60, .62),
        build=dict(neck=(1, 1, .62), head=(.97, .97, .97)),
        pose=dict(leftUpperArm=(0, 61, 0), leftLowerArm=(-72, 0, -20), leftHand=(34, 14, 0), rightHand=(6, -6, -8),
                  leftThumbProximal=(0, 14, 22), leftThumbIntermediate=(0, 10, 12), rightUpperArm=(0, -74, 0), rightLowerArm=(-16, 0, 0), leftUpperLeg=(0, -3, 0)) | fingers("left", HALF),
        face=dict(eyes=(.95, .84)),
        look=dict(skin="F3CDB0", shade=(.80, .79, .83), soft_neck=.55, blush="E98A78", rosy=.34, lips="D4736A", lip=.6, line="9A5140", smile=.8, crease=.0044,
                  iris=("5C6F45", "A9BC86", 1.0), gaze=.08, near=.04,
                  lash=dict(color="3A2320", wide=.0030, low=.0006, wing=.0040),
                  brow=dict(color="7A4A30", line=((-.020, .0175, .0012), (-.006, .0212, .0021), (.010, .0222, .0018), (.024, .0172, .0003))),
                  white="F7F2EE", hair=dict(dark="654532", mid="7C573C", light="B8966C", halo=40), hairline=((0, 40), (40, 36), (62, 20), (78, 6), (100, 2), (125, -26), (180, -42)),
                  ribbon="7E9A78", bare=dict(neck=(.045, .050, .054, .035), arm=.425))),
    "baker": dict(
        base="female", carries=".L.R", glance=-1, work=knead,
        build=dict(hips=(1.36, 1.36, 1), spine=(1.58, 1.72, 1), chest=(1.36, 1.36, 1), upperChest=(1.20, 1.22, 1), neck=(1.34, 1.30, .72), head=(1, 1, .98),
                   leftShoulder=(1.12, 1.15, 1.15), leftUpperArm=(.97, 1.54, 1.54), leftLowerArm=(.97, 1.34, 1.34), leftHand=(1.0, 1.14, 1.18),
                   leftUpperLeg=(1.2, 1.2, .97), leftLowerLeg=(1.2, 1.2, .97)),
        pose=dict(leftUpperArm=(4, 60, 0), leftLowerArm=(-62, 0, -42), leftHand=(20, 10, 0), rightUpperArm=(-8, -64, 0), rightLowerArm=(-70, 0, 36), rightHand=(30, -24, 0),
                  leftUpperLeg=(0, -3, 0)) | fingers("left", HALF) | fingers("right", LOOSE),
        face=dict(eyes=(.86, .66), jaw=1.30, width=1.16, chin=-.001, flat=.45, nose=.003, nostrils=.25, sink=.001),
        look=dict(skin="EFC2A0", blush="DE7C66", rosy=.62, lips="C4655A", lip=.5, line="8E4A3A", age=.28, smile=1.2, crease=.0046,
                  iris=("5A4636", "A58462", .96), gaze=.10, near=.03, lash=dict(color="3A2A24", wide=.0024, low=.0006, wing=.0026),
                  brow=dict(color="7C6A58", line=((-.020, .0180, .0018), (-.006, .0208, .0027), (.010, .0208, .0022), (.023, .0150, .0005))),
                  hair=dict(dark="5A4C40", mid="8E7C69", light="C4B49C"), hairline=((0, 40), (40, 36), (62, 20), (78, 6), (100, 2), (125, -26), (180, -42)),
                  bare=dict(neck=(.050, .055, .060, .035), arm=.425))),
    "mender": dict(
        base="male", swing=10, glance=-1, work=mend, seat=.45, stow="Seat",
        stroll={"Spine": (4, 0, 0), "Chest": (3, 0, 0), "Head": (2, 0, 0), "LowerArm.L": (30, 0, 18), "LowerArm.R": (30, 0, -18), "Hand.L": (-14, 0, 0), "Hand.R": (-14, 0, 0)},
        stance={"Spine": (7, 0, 0), "Chest": (6, 0, 0), "Neck": (-2, 0, 0), "Head": (2, 0, 0)},
        build=dict(hips=(1.06, 1.12, 1), spine=(1.06, 1.22, .97), chest=(1.04, 1.14, .98), upperChest=(1.06, 1.10, .98), neck=(1.10, 1.12, .80), head=(1, 1, 1),
                   leftUpperArm=(.98, 1.16, 1.16), leftLowerArm=(.98, 1.16, 1.16), leftHand=(1.06, 1.10, 1.14), leftUpperLeg=(1.12, 1.12, .96), leftLowerLeg=(1.1, 1.1, .96)),
        pose=dict(leftUpperArm=(-12, 66, 0), leftLowerArm=(-52, 0, -30), leftHand=(26, 12, 0), leftUpperLeg=(0, -6, 0), leftLowerLeg=(0, 4, 0)) | fingers("left", HALF),
        face=dict(eyes=(.84, .62), sink=.003, jaw=1.06, width=1.0, chin=.004, nose=.010, nostrils=.35, ears=.009, beard=dict(full=.0065)),
        look=dict(skin="D49C76", blush="C0644A", rosy=.42, lips="A8665A", lip=.35, line="74402F", age=1.0, smile=1.2, crease=.0056,
                  iris=("4E6672", "A4BCC4", .94), gaze=.14, near=.03, lash=dict(color="4A403C", wide=.0020, low=.0007, wing=.0016, shape=[.6, .9, 1, .8]),
                  brow=dict(color="B9B4AA", line=((-.020, .0175, .0030), (-.008, .0185, .0046), (.008, .0180, .0042), (.024, .0110, .0012))),
                  hair=dict(dark="77746E", mid="A8A49B", light="DAD6CB"), hairline=((0, 46), (40, 42), (62, 24), (80, 6), (100, -4), (125, -30), (180, -44)),
                  beard=dict(full=.0065, color="BDB7A6", light="E6E1D2"), bare=dict(neck=(.050, .030, .054, .02), arm=.44))),
    "ferry": dict(
        base="female", carries=".L", glance=1, work=look_around,
        stance={"Spine": (0, -1.5, -3), "Chest": (0, 0, -3), "Head": (-1, 2, 4), "UpperArm.R": (5, 0, 0), "LowerArm.R": (-8, 0, 0)},
        build=dict(hips=(1.02, 1.04, 1), spine=(1.10, 1.12, 1.02), chest=(1.10, 1.06, 1.02), upperChest=(1.12, 1.06, 1.02), neck=(1.06, 1.04, .84), head=(.97, .97, .97),
                   leftShoulder=(1.08, 1, 1), leftUpperArm=(1.02, 1.16, 1.16), leftLowerArm=(1.02, 1.14, 1.14), leftUpperLeg=(1.08, 1.08, 1.05), leftLowerLeg=(1.06, 1.06, 1.05)),
        pose=dict(leftUpperArm=(6, 62, 0), leftLowerArm=(-118, 0, -44), leftHand=(10, 20, 0), rightUpperArm=(0, -74, 0), rightLowerArm=(-16, 0, 0), rightHand=(8, -8, -8),
                  leftUpperLeg=(0, -6, 0), leftLowerLeg=(0, 3, 0)) | fingers("left", FIST) | fingers("right", LOOSE),
        face=dict(eyes=(.98, .82), jaw=1.05, width=1.02, nose=.001, flat=.25),
        look=dict(skin="DDA57C", blush="D0704E", rosy=.46, freckles=.5, lips="BE665A", lip=.5, line="864636", smile=.9, crease=.0044,
                  iris=("3E6E7C", "93C6CC", 1.0), gaze=.06, near=.04, lash=dict(color="33231E", wide=.0030, low=.0006, wing=.0038),
                  brow=dict(color="8A6A3E", line=((-.020, .0165, .0018), (-.006, .0200, .0030), (.010, .0215, .0024), (.024, .0185, .0005))),
                  hair=dict(dark="76603F", mid="AC8E62", light="DCC498"), hairline=((0, 42), (40, 38), (62, 22), (78, 8), (100, 2), (125, -26), (180, -42)),
                  bare=dict(neck=(.075, .035, .050, .02), arm=.27))),
    "guard": dict(
        base="male", carries=".R", glance=1, work=watch,
        stance={"Spine": (-1, 0, 0), "Head": (0, 0, 2), "UpperArm.L": (3, 0, 0), "LowerArm.L": (-6, 0, 0)},
        build=dict(all=(1.03, 1.03, 1.03), hips=(1.10, 1.10, 1.03), spine=(1.14, 1.22, 1.03), chest=(1.17, 1.18, 1.03), upperChest=(1.22, 1.14, 1.03), neck=(1.24, 1.18, .92), head=(1, 1, 1),
                   leftShoulder=(1.20, 1.1, 1.1), leftUpperArm=(1.03, 1.28, 1.28), leftLowerArm=(1.03, 1.24, 1.24), leftHand=(1.08, 1.16, 1.22), leftUpperLeg=(1.18, 1.16, 1.03), leftLowerLeg=(1.16, 1.16, 1.03)),
        pose=dict(leftUpperArm=(0, 72, 0), leftLowerArm=(-14, -3, 0), leftHand=(8, 8, 8), rightUpperArm=(-8, -58, 0), rightLowerArm=(-74, 0, -14), rightHand=(0, 0, 0),
                  leftUpperLeg=(0, -7, 0), leftLowerLeg=(1, 4, 0)) | fingers("left", LOOSE) | fingers("right", FIST),
        face=dict(eyes=(.90, .74), sink=.002, jaw=1.12, width=1.02, chin=.006, nose=.006, nostrils=.2, ears=.004),
        look=dict(skin="E4B28E", blush="CC7458", rosy=.24, lips="B06A58", lip=.4, line="7E4836", age=.5, smile=.5, crease=.0048,
                  iris=("5E5238", "AC9A6C", .96), gaze=.10, near=.03, lash=dict(color="2E2422", wide=.0024, low=.0006, wing=.0022, shape=[.6, .9, 1, .8]),
                  brow=dict(color="5E3F28", line=((-.020, .0170, .0030), (-.008, .0192, .0038), (.008, .0205, .0032), (.024, .0165, .0006))),
                  hair=dict(dark="3E2A1C", mid="6B4A31", light="A67C54"), hairline=((0, 44), (40, 40), (62, 22), (80, 6), (100, -4), (125, -30), (180, -44)),
                  beard=dict(full=.001, color="6B4A31", light="A67C54", wide=-1), bare=dict(neck=(.040, .030, .054, .02), arm=.60))),
    "child": dict(
        base="female", carries=".R", glance=-1, swing=22, work=play, wave_side=".L", gait=dict(frames=18, speed=1.05, bob=.019),
        build=dict(all=(.78, .78, .78), hips=(.76, .84, .72), spine=(.90, .96, .70), chest=(.80, .84, .70), upperChest=(.70, .78, .70), neck=(.80, .80, .50), head=(.99, .99, .97),
                   leftShoulder=(.64, .78, .78), leftUpperArm=(.72, .92, .92), leftLowerArm=(.72, .94, .94), leftUpperLeg=(.80, 1.02, .70), leftLowerLeg=(.80, 1.02, .70)),
        pose=dict(leftUpperArm=(0, 70, 0), leftLowerArm=(-16, 0, 0), leftHand=(6, 6, 8), rightUpperArm=(-10, -66, 0), rightLowerArm=(-78, 0, 24), rightHand=(-20, 0, 0),
                  leftUpperLeg=(0, -4, 0)) | fingers("left", LOOSE) | fingers("right", HALF),
        face=dict(eyes=(1.04, .98), jaw=1.06, width=1.06, chin=-.007, nose=-.002, ears=.003, flat=.95),
        look=dict(skin="F4CCAE", blush="EA8468", rosy=.56, freckles=1, lips="D4786A", lip=.45, line="96523E", smile=1.3, crease=.0040,
                  iris=("6A4A2C", "B98A54", 1.0), gaze=.05, near=.05, lash=dict(color="46281C", wide=.0026, low=.0005, wing=.0026),
                  brow=dict(color="7E4E34", line=((-.018, .0215, .0015), (-.005, .0245, .0024), (.010, .0245, .0020), (.022, .0195, .0004))),
                  hair=dict(dark="64382A", mid="96603F", light="CF9A6C"), hairline=((0, 42), (40, 38), (62, 22), (78, 8), (100, 2), (125, -26), (180, -42)),
                  bare=dict(neck=(.030, .045, .052, .03), arm=.53))),
    "merchant": dict(
        base="male", carries=".L", glance=-1, work=look_around,
        stance={"Spine": (0, -1, -3), "Chest": (0, 0, -2), "Head": (0, 1.5, 3), "UpperArm.R": (4, 0, 0), "LowerArm.R": (-10, 0, -6)},
        build=dict(hips=(1.04, 1.06, 1.01), spine=(1.06, 1.12, 1.01), chest=(1.08, 1.10, 1.01), upperChest=(1.10, 1.08, 1.01), neck=(1.12, 1.10, .90), head=(.99, .99, 1),
                   leftUpperArm=(1, 1.14, 1.14), leftLowerArm=(1, 1.14, 1.14), leftHand=(1.04, 1.08, 1.12), leftUpperLeg=(1.1, 1.1, 1.02), leftLowerLeg=(1.1, 1.1, 1.02)),
        pose=dict(leftUpperArm=(10, 64, 0), leftLowerArm=(-126, 0, -26), leftHand=(10, 16, 0), rightUpperArm=(0, -73, 0), rightLowerArm=(-16, 3, 0), rightHand=(8, -8, -8),
                  leftUpperLeg=(0, -6, 0), leftLowerLeg=(1, 3, 0)) | fingers("left", FIST) | fingers("right", LOOSE),
        face=dict(eyes=(.94, .78), sink=.001, jaw=1.04, width=1.02, chin=.005, nose=.004, nostrils=.5, beard=dict(full=.003, wide=.027)),
        look=dict(skin="7A4E36", shade=(.78, .72, .74), blush="93462F", rosy=.30, lips="84463C", lip=.6, line="3C2018", age=.35, smile=1.5, crease=.0048,
                  iris=("38261A", "7A5636", .98), gaze=.10, near=.04, lash=dict(color="1C1414", wide=.0028, low=.0006, wing=.0028, shape=[.6, .9, 1, .8]),
                  brow=dict(color="1E1614", line=((-.020, .0195, .0026), (-.008, .0220, .0034), (.008, .0225, .0028), (.024, .0170, .0005))),
                  white="EFE7DC", hair=dict(dark="17120F", mid="2C2320", light="5C4A40"), hairline=((0, 44), (40, 40), (62, 22), (80, 6), (100, -4), (125, -30), (180, -44)),
                  beard=dict(full=.003, color="241B18", light="4C3B32", wide=.027), bare=dict(neck=(.060, .030, .052, .02), arm=.60))),
    # Passers-by: no stall or post of their own, made to walk the streets between the others.
    "matron": dict(
        base="female", carries=".L", swing=14, glance=1, tint=(.60, .60, .62),
        build=dict(hips=(1.16, 1.18, 1), spine=(1.24, 1.30, 1), chest=(1.16, 1.16, 1), upperChest=(1.10, 1.12, 1), neck=(1.12, 1.10, .72), head=(.98, .98, .98),
                   leftUpperArm=(.98, 1.20, 1.20), leftLowerArm=(.98, 1.14, 1.14), leftUpperLeg=(1.10, 1.10, .98), leftLowerLeg=(1.08, 1.08, .98)),
        pose=dict(leftUpperArm=(0, 61, 0), leftLowerArm=(-72, 0, -20), leftHand=(34, 14, 0), rightHand=(6, -6, -8),
                  leftThumbProximal=(0, 14, 22), leftThumbIntermediate=(0, 10, 12), rightUpperArm=(0, -74, 0), rightLowerArm=(-16, 0, 0), leftUpperLeg=(0, -3, 0)) | fingers("left", HALF),
        face=dict(eyes=(.90, .74), jaw=1.14, width=1.08, chin=.001, nose=.002, flat=.35),
        look=dict(skin="E8B794", blush="D87660", rosy=.45, lips="B85E54", lip=.5, line="8A4636", age=.45, smile=1.1, crease=.0046,
                  iris=("4C3A2E", "9A7656", .96), gaze=.10, near=.03, lash=dict(color="2E2020", wide=.0026, low=.0006, wing=.0030),
                  brow=dict(color="4A2C22", line=((-.020, .0178, .0016), (-.006, .0210, .0026), (.010, .0212, .0021), (.023, .0155, .0004))),
                  hair=dict(dark="3E2219", mid="6A3A28", light="A2654A"), hairline=((0, 40), (40, 36), (62, 20), (78, 6), (100, 2), (125, -26), (180, -42)),
                  bare=dict(neck=(.040, .045, .056, .030), arm=.425))),
    "porter": dict(
        base="male", carries=".L.R", hold=0, glance=1,
        stance={"Spine": (2, 0, 0), "Chest": (-2, 0, 0), "Head": (2, 0, 0)},
        stroll={"Spine": (3, 0, 0), "Chest": (-2, 0, 0)},
        build=dict(hips=(1.10, 1.12, 1), spine=(1.14, 1.24, 1), chest=(1.20, 1.24, 1), upperChest=(1.24, 1.18, 1), neck=(1.26, 1.20, .90), head=(.99, .99, 1),
                   leftShoulder=(1.18, 1.1, 1.1), leftUpperArm=(1.0, 1.36, 1.36), leftLowerArm=(1.0, 1.30, 1.30), leftHand=(1.06, 1.14, 1.20),
                   leftUpperLeg=(1.16, 1.16, 1), leftLowerLeg=(1.14, 1.14, 1)),
        pose=dict(leftUpperArm=(-14, 66, 0), leftLowerArm=(-58, 0, -34), leftHand=(10, 0, 30), rightUpperArm=(-14, -66, 0), rightLowerArm=(-58, 0, 34), rightHand=(10, 0, -30),
                  leftUpperLeg=(0, -6, 0), leftLowerLeg=(1, 3, 0)) | fingers("left", HALF) | fingers("right", HALF),
        face=dict(eyes=(.92, .76), sink=.001, jaw=1.12, width=1.04, chin=.004, nose=.006, nostrils=.3, ears=.004),
        look=dict(skin="C98A62", blush="B45A40", rosy=.30, lips="9A5848", lip=.4, line="6E3A2A", age=.3, smile=1.6, crease=.0048,
                  iris=("3E4A38", "8A9A72", .96), gaze=.10, near=.03, lash=dict(color="241C1A", wide=.0024, low=.0006, wing=.0022, shape=[.6, .9, 1, .8]),
                  brow=dict(color="2A1E18", line=((-.020, .0175, .0030), (-.008, .0200, .0038), (.008, .0205, .0032), (.024, .0160, .0006))),
                  hair=dict(dark="1E1612", mid="3A2A20", light="6E5440"), hairline=((0, 44), (40, 40), (62, 22), (80, 6), (100, -4), (125, -30), (180, -44)),
                  bare=dict(neck=(.070, .030, .052, .02), arm=.40))),
    # Ge Yun, the herbalist at her cart (concept/herbalist/ge-yun.png).
    "herbalist": dict(
        base="female", glance=1, work=watch,
        stance={"Spine": (0, 1, 2), "Head": (2, -1.5, -3)},
        build=dict(hips=(1.02, 1.02, 1), spine=(1.04, 1.06, 1.01), chest=(1.02, 1.02, 1.01), neck=(1, 1, .78), head=(.97, .97, .97),
                   leftUpperArm=(1.0, 1.06, 1.06), leftLowerArm=(1.0, 1.06, 1.06), leftUpperLeg=(1.04, 1.04, 1.03), leftLowerLeg=(1.02, 1.02, 1.03)),
        pose=dict(leftUpperArm=(0, 72, 0), leftLowerArm=(-14, -3, 0), leftHand=(8, 8, 8), rightUpperArm=(0, -72, 0), rightLowerArm=(-14, 3, 0), rightHand=(8, -8, -8),
                  leftUpperLeg=(0, -4, 0), leftLowerLeg=(0, 3, 0)) | fingers("left", LOOSE) | fingers("right", LOOSE),
        face=dict(eyes=(.92, .78), jaw=1.04, width=1.0, chin=.002, nose=.003, flat=.30),
        look=dict(skin="EBC3A0", blush="D88068", rosy=.30, lips="B86A5C", lip=.45, line="7E4434", smile=.6, crease=.0044,
                  iris=("4A3220", "9A7048", 1.0), gaze=.08, near=.04, lash=dict(color="231816", wide=.0030, low=.0006, wing=.0036),
                  brow=dict(color="2E2018", line=((-.020, .0170, .0016), (-.006, .0205, .0026), (.010, .0212, .0022), (.024, .0172, .0005))),
                  hair=dict(dark="1E1410", mid="3A2A20", light="6E5240"), hairline=((0, 42), (40, 38), (62, 22), (78, 8), (100, 2), (125, -26), (180, -42)),
                  bare=dict(neck=(.050, .040, .052, .030), arm=.44))),
    "elder": dict(
        base="male", carries=".R", hold=12, swing=8, glance=-1, wave_side=".L", work=watch, gait=dict(frames=32, speed=.80, bob=.008),
        stance={"Spine": (9, 0, 0), "Chest": (7, 0, 0), "Neck": (-6, 0, 0), "Head": (-5, 0, 0)},
        stroll={"Spine": (10, 0, 0), "Chest": (7, 0, 0), "Neck": (-6, 0, 0), "Head": (-6, 0, 0), "LowerArm.L": (-10, 0, 0)},
        build=dict(all=(.97, .97, .97), hips=(1.0, 1.04, 1), spine=(1.02, 1.08, .97), chest=(1.0, 1.04, .97), upperChest=(1.0, 1.02, .97), neck=(1.0, 1.0, .80), head=(1, 1, 1),
                   leftUpperArm=(.98, 1.0, 1.0), leftLowerArm=(.98, 1.0, 1.0), leftUpperLeg=(1.0, 1.0, .97), leftLowerLeg=(1.0, 1.0, .97)),
        pose=dict(leftUpperArm=(0, 72, 0), leftLowerArm=(-16, -3, 0), leftHand=(8, 8, 8), rightUpperArm=(-6, -66, 0), rightLowerArm=(-42, 0, 16), rightHand=(14, -6, 0),
                  leftUpperLeg=(0, -5, 0), leftLowerLeg=(0, 4, 0)) | fingers("left", LOOSE) | fingers("right", FIST),
        face=dict(eyes=(.82, .60), sink=.003, jaw=1.0, width=.98, chin=.005, nose=.011, nostrils=.3, ears=.010, beard=dict(full=.004, wide=.030)),
        look=dict(skin="DDA884", blush="C46A50", rosy=.34, lips="A06A60", lip=.3, line="74402F", age=1.0, smile=1.4, crease=.0058,
                  iris=("5A5446", "A8A28C", .92), gaze=.14, near=.03, lash=dict(color="5A524C", wide=.0018, low=.0007, wing=.0014, shape=[.6, .9, 1, .8]),
                  brow=dict(color="D8D4CA", line=((-.020, .0172, .0034), (-.008, .0182, .0050), (.008, .0178, .0046), (.024, .0105, .0014))),
                  hair=dict(dark="9A968E", mid="C9C5BC", light="EEEBE4"), hairline=((0, 52), (40, 46), (62, 26), (80, 6), (100, -4), (125, -30), (180, -44)),
                  beard=dict(full=.004, color="D6D1C6", light="F2EFE8", wide=.030), bare=dict(neck=(.050, .030, .054, .02), arm=.60))),
}

# Crowd passers-by drawn from concept art (proposals folk-kids-elders): two children and two old people, no story of their own.
PEOPLE["kid_boy"] = PEOPLE["child"] | dict(
    carries="", glance=1, work=look_around,
    build=PEOPLE["child"]["build"] | dict(all=(.93, .93, .93), hips=(.78, .90, .74), spine=(.92, 1.06, .72), chest=(.84, .90, .72), head=(.95, .95, .93),
               leftUpperLeg=(.84, 1.16, .74), leftLowerLeg=(.84, 1.16, .74), leftUpperArm=(.74, 1.02, .94), leftLowerArm=(.74, 1.04, .94)),
    pose=dict(leftUpperArm=(0, 70, 0), leftLowerArm=(-16, 0, 0), leftHand=(6, 6, 8), rightUpperArm=(0, -70, 0), rightLowerArm=(-16, 0, 0), rightHand=(6, -6, -8),
              leftUpperLeg=(0, -4, 0)) | fingers("left", LOOSE) | fingers("right", LOOSE),
    look=PEOPLE["child"]["look"] | dict(skin="F2CCAA", iris=("3E7A76", "8CC6BE", 1.0), freckles=1, smile=1.1, lip=.25, line="B07A62",
                                        brow=dict(color="A08A62", line=((-.018, .0215, .0015), (-.005, .0245, .0024), (.010, .0245, .0020), (.022, .0195, .0004))),
                                        hair=dict(dark="9C8A66", mid="C8B48C", light="EADCB8"), bare=dict(neck=(.030, .045, .052, .03), arm=.27)))
PEOPLE["kid_girl"] = PEOPLE["child"] | dict(
    carries=".R", glance=-1,
    build=PEOPLE["child"]["build"] | dict(all=(.80, .80, .80)),
    pose=dict(leftUpperArm=(0, 70, 0), leftLowerArm=(-16, 0, 0), leftHand=(6, 6, 8), rightUpperArm=(0, -61, 0), rightLowerArm=(-72, 0, 20), rightHand=(34, -14, 0),
              rightThumbProximal=(0, -14, -22), leftUpperLeg=(0, -3, 0)) | fingers("left", LOOSE) | fingers("right", HALF),
    look=PEOPLE["child"]["look"] | dict(freckles=0, iris=("4E5A3E", "9AAA80", 1.0),
                                        brow=dict(color="4A3226", line=((-.018, .0215, .0015), (-.005, .0245, .0024), (.010, .0245, .0020), (.022, .0195, .0004))),
                                        hair=dict(dark="3A2820", mid="5A4234", light="8A6A54"), ribbon="D8B040"))
PEOPLE["elder_man"] = PEOPLE["elder"] | dict(
    stance={"Spine": (13, 0, 0), "Chest": (9, 0, 0), "Neck": (-9, 0, 0), "Head": (-7, 0, 0)},
    stroll={"Spine": (14, 0, 0), "Chest": (9, 0, 0), "Neck": (-9, 0, 0), "Head": (-8, 0, 0), "LowerArm.L": (-10, 0, 0)},
    face=PEOPLE["elder"]["face"] | dict(width=.92, jaw=.94, sink=.004, beard=dict(full=.0065)),
    look=PEOPLE["elder"]["look"] | dict(skin="E0AC88", iris=("5E6A50", "A8B494", .92), wrinkles=1.6,
                                        brow=dict(color="D8D4CA", line=((-.021, .0170, .0042), (-.008, .0182, .0062), (.008, .0178, .0058), (.025, .0100, .0020))),
                                        beard=dict(full=.0065, color="D6D1C6", light="F2EFE8")))
PEOPLE["elder_woman"] = PEOPLE["matron"] | dict(
    swing=8, glance=-1, gait=dict(frames=30, speed=.85, bob=.008),
    stance={"Spine": (10, 0, 0), "Chest": (7, 0, 0), "Neck": (-6, 0, 0), "Head": (-5, 0, 0)},
    stroll={"Spine": (10, 0, 0), "Chest": (7, 0, 0), "Neck": (-6, 0, 0), "Head": (-6, 0, 0)},
    build=PEOPLE["matron"]["build"] | dict(all=(.95, .95, .95)),
    face=PEOPLE["matron"]["face"] | dict(width=.98, jaw=1.0),
    look=PEOPLE["matron"]["look"] | dict(skin="EDC2A2", age=1.0, wrinkles=1.6, crease=.0058, iris=("4E5A46", "98A68A", .92),
                                         brow=dict(color="C9C4BA", line=((-.020, .0178, .0016), (-.006, .0210, .0026), (.010, .0212, .0021), (.023, .0155, .0004))),
                                         hair=dict(dark="9A968E", mid="C9C5BC", light="EEEBE4")))
