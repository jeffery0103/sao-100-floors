"""Clips of the lock-gleaner of floor 24, the check of its feet and the file writer. Needs only numpy.

python floor_024_goblin_clips.py     writes both GLB files again from work/goblin*.npz in a few seconds.
"""
from pathlib import Path

import numpy as np

from floor_024_goblin_motion import FOOT_OF_STAFF, GRIP, JOINTS, OUT, RIG, STAFF, STAFF_WAY, STAND, TAU, WORK, follow, pulse, seconds, solve, sway, v
from floor_024_rig import FPS, keys, limits, norm, skinned, step, write_glb

HANG = STAND["hand"]


# 輸出到上游共用怪物資料夾。共用檔以上游 main 為準（已含 #495 細修），
# 直接重跑會覆蓋細修版；重跑前須先確認上游版本並把細修併入本腳本。
SHARED = Path(__file__).resolve().parent.parent / "docs/shared/models/monsters"

def way(*a):
    return norm(np.array(a, float))


def at(t):
    """Runs through (time, value) pairs at this moment; rows of three stay rows."""
    return lambda *p: keys(t, *p)


def mixed(a, b, k):
    """Between two sets of numbers."""
    out = {}
    for n in set(a) | set(b):
        x, y = a.get(n, 0.0), b.get(n, 0.0)
        if np.ndim(x) or np.ndim(y):
            x, y = (np.asarray(x if np.ndim(x) else y, float), np.asarray(y if np.ndim(y) else x, float))
        out[n] = x * (1 - k) + y * k
    return out


def idle():
    """Breathes, looks to its right, then to its left, and sniffs."""
    out = []
    for t in seconds(4):
        k, w, b = at(t), TAU * t / 4, TAU * t / 2
        sniff = k((2.95, 0), (3.1, 1), (3.55, 1), (3.75, 0))
        look = k((.3, 0), (.62, -.48), (1.25, -.42), (1.62, .46), (2.5, .40), (2.95, 0))
        q = dict(STAND, hy=-.006 - .006 * np.cos(b), hx=.010 * np.sin(w), hr=-.015 * np.sin(w), cp=.018 * np.sin(b), shuL=.03 * np.sin(b), shuR=.02 * np.sin(b), np=-.025 * np.sin(b) - .10 * sniff, nw=look * .4, dw=look * .6,
                 cw=look * .12, dr=.10 * k((.3, 0), (.7, 1), (1.25, 1), (1.7, -1), (2.5, -1), (2.9, 0)), dp=.05 * k((.3, 0), (.7, 1), (2.5, 1), (2.9, 0)) - .12 * sniff + .05 * sniff * np.sin(t * TAU * 5), jaw=.035 * sniff * (1 + np.sin(t * TAU * 5)),
                 gill=.10 * np.sin(b - .6) + .10 * sniff * np.sin(t * TAU * 5), tailw=.16 * np.sin(w + .5), lid=max(pulse(t, .55), pulse(t, 1.45), pulse(t, 2.72)), curlL=.16 + .22 * (pulse(t, 1.9, .15, .1, .2) + pulse(t, 2.3, .15, .1, .2)),
                 coat=.03 + .03 * np.sin(b - 1), flexL=.1 + .04 * np.sin(b))
        q["hand"] = HANG + v(3 * np.sin(w), 2 * np.cos(b), 6 * np.sin(b - .5))
        q["wG"] = FOOT_OF_STAFF + way(26 + 5 * np.sin(w), 620, -22 + 4 * np.sin(b)) * GRIP
        q["wu"] = norm(q["wG"] - FOOT_OF_STAFF)
        out.append(q)
    return follow(out, True)


SNEAK = dict(time=34 / FPS, duty=.64, travel=.32)
RUN = dict(time=15 / FPS, duty=.32, travel=.46)
SPEED = {n: g["travel"] / g["duty"] / g["time"] for n, g in (("sneak", SNEAK), ("run", RUN))}


def sneak():
    """Bent low, toes first, the free hand feels the way; the head stays still while the body moves."""
    out = []
    for t in seconds(SNEAK["time"]):
        u = t / SNEAK["time"]
        w = TAU * u
        q = dict(hy=-.062 + .012 * np.cos(2 * w - 1.0), hx=.016 * np.sin(w + .5), hp=.20 + .02 * np.cos(2 * w), hr=.035 * np.sin(w + .5), hw=.10 * np.sin(w + 1.6), sw=-.05 * np.sin(w + 1.6), cw=-.10 * np.sin(w + 1.6), cp=.10, np=-.12 - .02 * np.cos(2 * w),
                 nw=.05 * np.sin(w + 1.6), dp=-.14, dw=.16 * np.sin(w), dr=.05 * np.sin(w), shuL=.12, shuR=.10, tail=-.05, tailw=.22 * np.sin(w + .6), coat=.10 + .06 * np.cos(2 * w), lid=.12, gill=-.10, curlL=.45 + .1 * np.sin(w))
        for s, start in (("L", 0), ("R", .5)):
            phase = (u - start) % 1
            z, y, pitch = step(phase, SNEAK["duty"], SNEAK["travel"], .105, peel=.60, heel=.80, toes=.22)
            q["F" + s] = (-.018, y, z + .015, pitch, .10, .30 * float(np.clip((phase - .86) / .1, 0, 1) * (phase < .985)))
        q["hand"] = v(6 + 8 * np.sin(w), -108 + 10 * np.cos(2 * w), 142 + 14 * np.sin(w + 1.6))
        q["flexL"], q["twistL"] = .55, -.3
        q["wG"], q["wu"], q["wf"] = v(-138, 252 + 5 * np.cos(2 * w - 1.4), 98 + 10 * np.sin(w)), way(.10, .20 + .02 * np.cos(2 * w), .95), np.array([-.2, -1, .2])
        out.append(q)
    return follow(out, True)


def run():
    """A hopping run with the staff low at the side and the free arm rowing."""
    out = []
    for t in seconds(RUN["time"]):
        u = t / RUN["time"]
        w = TAU * u
        q = dict(hy=-.020 + .034 * np.cos(2 * w + 1.5), hp=.34 + .03 * np.cos(2 * w), hr=.06 * np.sin(w + .4), hw=.20 * np.sin(w + 1.3), sw=-.12 * np.sin(w + 1.3), cw=-.26 * np.sin(w + 1.3), cp=.08, np=-.16, nw=.14 * np.sin(w + 1.3), dp=-.22 + .03 * np.cos(2 * w), dr=.05 * np.sin(w),
                 jaw=.14 + .03 * np.cos(2 * w), shuL=.14, shuR=.10, tail=.62 + .10 * np.cos(2 * w), curl=.10, tailw=.20 * np.sin(w), coat=.72 + .12 * np.cos(2 * w), gill=.22, curlL=.5)
        for s, start in (("L", 0), ("R", .5)):
            phase = (u - start) % 1
            z, y, pitch = step(phase, RUN["duty"], RUN["travel"], .19, peel=.45, heel=1.0, toes=.15)
            q["F" + s] = (-.030, y, z - .01, pitch, .05, 0)
        q["hand"] = v(40 - 14 * np.sin(w + 1.3), -120 + 26 * np.sin(w + 1.3), 92 + 84 * np.sin(w + 1.3))
        q["flexL"] = .3
        q["wG"], q["wu"], q["wf"] = v(-146, 250 + 11 * np.cos(2 * w + 1.2), 66 - 26 * np.sin(w + 1.3)), way(-.06, .14 + .04 * np.cos(2 * w), .98), np.array([-.3, -1, .1])
        out.append(q)
    return follow(out, True)


KNOCKS = (.62, .98, 1.34)


def taunt():
    """Knocks the staff on the ground three times, calls with the head thrown back and waves the others on."""
    out = []
    for t in seconds(2.1):
        k = at(t)
        on = k((0, 0), (.35, 1), (1.62, 1), (2.0, 0))
        lift = max(k((a - .24, 0), (a - .10, 1), (a, 0)) for a in KNOCKS)
        cry = max(k((a - .06, 0), (a + .04, 1), (a + .20, .75), (a + .30, .1)) for a in KNOCKS) * k((1.6, 1), (1.8, 0))
        q = dict(STAND, hy=-.02 * on + .020 * lift - .014 * cry, hp=-.10 * on, sp=-.06 * on, cp=-.10 * on - .04 * cry, np=-.30 * on - .05 * cry, dp=-.12 * on - .14 * cry, jaw=.10 * on + .52 * cry, dr=.10 * np.sin(t * 8) * on, dw=.16 * np.sin(t * 4.4) * on, shuL=.16 * on, shuR=.12 * lift + .08 * on,
                 gill=.30 * cry, tail=.25 * on, tailw=.30 * np.sin(t * 9) * on, coat=.10 * on + .12 * lift, gearw=.05 * np.sin(t * 17) * on, lid=.30 * cry, curlL=.16 + .1 * on)
        up = v(0, 46, 0) * lift
        q["wG"] = FOOT_OF_STAFF + STAFF_WAY * GRIP + up + v(8, 0, 8) * on
        q["wu"] = norm(STAFF_WAY + np.array([.02, 0, .03]) * on)
        wave = np.sin((t - .35) * TAU * 1.6)
        q["hand"] = HANG * (1 - on) + v(112 + 14 * wave, 76 + 18 * wave, 70 - 26 * wave) * on
        q["flexL"] = .1 + on * (.35 + .55 * wave)
        q["twistL"] = .1 - .9 * on
        q["poleL"] = np.array([.55, -.25, -1.0]) * (1 - on) + np.array([1.0, -.9, -.1]) * on
        out.append(q)
    return follow(out, False)


STRIKE = dict(windup=.62, hit=.80)


def strike():
    """Both hands on the staff: back over the right shoulder until .62 s, held for a moment, then down and across to the left; the hook is in front at .80 s."""
    out, g0 = [], STAND["wG"]
    for t in seconds(1.6):
        k = at(t)
        q = dict(hy=k((0, 0), (.42, -.05), (.62, -.06), (.80, -.105), (1.0, -.11), (1.5, 0)), hz=k((0, 0), (.42, -.06), (.62, -.075), (.80, .12), (1.0, .13), (1.45, 0)), hx=k((0, 0), (.5, -.025), (.8, .02), (1.0, .03), (1.5, 0)),
                 hp=k((0, 0), (.5, -.06), (.62, -.07), (.80, .18), (1.0, .20), (1.5, 0)), hw=k((0, 0), (.42, -.28), (.62, -.32), (.80, .22), (.96, .34), (1.5, 0)), sw=k((0, 0), (.45, -.14), (.62, -.17), (.80, .10), (.98, .18), (1.45, 0)), cw=k((0, 0), (.45, -.26), (.62, -.32), (.80, .14), (.98, .30), (1.45, 0)),
                 cp=k((0, 0), (.5, -.12), (.62, -.14), (.80, .14), (1.0, .16), (1.45, 0)), cr=k((0, 0), (.5, .08), (.8, -.06), (1.4, 0)), np=k((0, 0), (.5, .04), (.80, -.10), (1.4, 0)), nw=k((0, 0), (.45, .34), (.62, .40), (.80, -.10), (1.0, -.20), (1.45, 0)), dw=k((0, 0), (.45, .34), (.62, .40), (.80, -.10), (1.0, -.22), (1.45, 0)),
                 dp=k((0, 0), (.5, .08), (.80, -.18), (1.0, -.18), (1.45, 0)), dr=k((0, 0), (.5, .12), (.8, -.10), (1.4, 0)), jaw=k((0, 0), (.45, .10), (.66, .18), (.76, .62), (.94, .55), (1.25, 0)), shuL=k((0, 0), (.5, .16), (.8, .10), (1.4, 0)), shuR=k((0, 0), (.5, .26), (.8, .05), (1.4, 0)),
                 both=k((.10, 0), (.32, 1), (1.12, 1), (1.36, 0)), coat=k((0, 0), (.4, .10), (.66, .25), (.84, .95), (1.02, .70), (1.5, 0)), coats=k((.4, 0), (.62, .18), (.86, -.35), (1.1, -.2), (1.5, 0)), tail=k((0, 0), (.5, .15), (.82, .55), (1.1, .4), (1.55, 0)), tailw=k((0, 0), (.5, .3), (.85, -.4), (1.5, 0)),
                 gill=k((0, 0), (.5, .1), (.82, .45), (1.1, .2), (1.5, 0)), gearw=k((.5, 0), (.7, .2), (.88, -.4), (1.1, .15), (1.4, 0)), lid=k((.3, 0), (.5, .22), (.7, 0)), slideL=-.165, curlL=.2)
        q["wG"] = k((0, g0), (.20, v(-148, 340, 190)), (.45, v(-112, 402, 42)), (.62, v(-110, 410, 22)), (.71, v(-92, 408, 128)), (.80, v(-22, 296, 204)), (.94, v(40, 236, 176)), (1.06, v(42, 240, 172)), (1.30, v(-70, 300, 212)), (1.5, g0))
        q["wu"] = norm(k((0, STAFF_WAY), (.20, np.array([-.20, .95, -.10])), (.45, way(-.42, .66, -.62)), (.62, way(-.42, .56, -.72)), (.71, way(-.25, .92, .30)), (.80, way(.20, -.06, .98)), (.94, way(.74, -.30, .60)), (1.06, way(.74, -.28, .61)), (1.30, way(.05, .70, .55)), (1.5, STAFF_WAY)))
        q["wf"] = k((0, np.array([0, 0, 1.0])), (.25, np.array([.1, .1, 1.0])), (.45, np.array([.1, .75, .65])), (.62, np.array([.1, .80, .6])), (.71, np.array([.45, -.25, .9])), (.80, np.array([.50, -.86, 0])), (.94, np.array([.1, -.95, -.5])), (1.06, np.array([.1, -.95, -.5])), (1.30, np.array([.1, -.5, .9])), (1.5, np.array([0, 0, 1.0])))
        a, b = 34 / FPS, 41 / FPS
        lift = k((.60, 0), (.634, .5), (.70, 1), (.767, .5), (.80, 0), (a, 0), (a + .034, .5), (a + .1, .8), (b - .034, .5), (b, 0))
        q["FL"] = (.0, .060 * lift, k((.60, 0), (.634, .006), (.767, .194), (.80, .20), (a, .20), (a + .034, .194), (b - .034, .006), (b, 0)), .35 * k((.56, 0), (.62, 1), (.76, 0), (1.10, 0), (1.17, 1), (1.32, 0)), 0, .25 * k((.70, 0), (.75, 1), (.80, 0)))
        push = k((.60, 0), (.80, 1), (1.02, 1), (1.36, 0))
        q["FR"] = (0, 0, 0, .55 * push, .25 * k((.2, 0), (.45, 1), (1.1, 1), (1.4, 0)) * 0, 0)
        out.append(q)
    return follow(out, False)


THROW = dict(take=13 / FPS, release=28 / FPS)


def throw():
    """Takes a screw nut out of the net on the left hip and hurls it over the shoulder. It leaves the hand at .93 s; after that the nut is back in the net and the game may fly its own."""
    take, go, out = THROW["take"], THROW["release"], []
    for t in seconds(1.6):
        k = at(t)
        q = dict(STAND, hy=k((0, 0), (.38, -.045), (.70, -.03), (go, -.05), (1.1, -.07), (1.5, 0)), hz=k((0, 0), (.38, -.03), (.72, -.05), (go, .06), (1.1, .07), (1.5, 0)), hx=k((0, 0), (.38, .02), (.9, -.01), (1.5, 0)), hr=k((0, 0), (.38, -.12), (.68, .0), (1.5, 0)), cr=k((0, 0), (.38, -.16), (.70, .12), (go, -.10), (1.1, -.12), (1.5, 0)),
                 hw=k((0, 0), (.38, .14), (.72, .24), (go, -.14), (1.1, -.18), (1.5, 0)), sw=k((0, 0), (.38, .08), (.72, .16), (go, -.10), (1.1, -.14), (1.5, 0)), cw=k((0, 0), (.38, .10), (.72, .30), (go, -.24), (1.1, -.32), (1.5, 0)), cp=k((0, 0), (.40, .04), (.72, -.14), (go, .16), (1.1, .24), (1.5, 0)),
                 nw=k((0, 0), (.30, .12), (.45, .05), (.72, -.30), (go, .10), (1.1, .16), (1.5, 0)), dw=k((0, 0), (.22, .40), (.42, .40), (.66, -.38), (go, .14), (1.1, .20), (1.5, 0)), dp=k((0, 0), (.22, .22), (.42, .22), (.70, .0), (go, -.14), (1.1, -.18), (1.5, 0)), jaw=k((.5, 0), (.72, .12), (go, .42), (1.1, .36), (1.35, 0)),
                 shuL=k((0, 0), (.38, -.05), (.70, .30), (go, .30), (1.1, .05), (1.5, 0)), shfL=k((0, 0), (.70, -.2), (go, .25), (1.5, 0)), coat=k((0, 0), (.72, .06), (go, .30), (1.1, .42), (1.5, 0)), tail=k((0, 0), (.7, .2), (1.0, .4), (1.5, 0)), tailw=k((0, 0), (.7, .3), (1.05, -.35), (1.55, 0)), gill=k((0, 0), (.72, -.1), (1.0, .35), (1.5, 0)),
                 lid=max(k((.18, 0), (.26, .35), (.42, .35), (.5, 0)), 0), fistL=k((.30, 0), (take, .62), (go - .03, .62), (go + .03, 0)), scrap=float(take <= t + 1e-6 < go + 1e-3), curlL=k((.1, .16), (.3, .5), (.5, .5), (go, .2), (1.5, .16)))
        q["hand"] = k((0, HANG), (.20, v(70, -165, 20)), (.36, v(30, -206, -84)), (take, v(28, -204, -86)), (.56, v(104, -70, -96)), (.74, v(96, 78, -96)), (.84, v(66, 128, 30)), (go, v(20, 78, 168)), (1.06, v(-46, -92, 168)), (1.22, v(-10, -170, 120)), (1.5, HANG))
        q["poleL"] = k((0, np.array([.55, -.25, -1.0])), (.36, np.array([.9, .3, -.6])), (.74, np.array([1.0, -.5, .1])), (go, np.array([1.0, -.3, 0])), (1.5, np.array([.55, -.25, -1.0])))
        q["flexL"] = k((0, .1), (.4, .2), (.74, -.5), (go, .25), (1.06, .6), (1.5, .1))
        q["FL"] = (0, 0, 0, .40 * k((.60, 0), (go, 1), (1.12, 1), (1.4, 0)), 0, 0)
        out.append(q)
    return follow(out, False)


def hit():
    out = []
    for t in seconds(.7):
        k = at(t)
        h = k((0, 0), (.10, 1), (.22, .88), (.66, 0))
        q = dict(STAND, hz=-.075 * h, hy=-.045 * h, hx=.02 * h, hp=-.14 * h, hw=.16 * h, hr=.06 * h, cp=-.14 * h, cw=.18 * h, np=k((0, 0), (.09, -.24), (.24, .06), (.64, 0)), nw=.14 * h, dp=k((0, 0), (.10, -.22), (.26, .20), (.66, 0)), dw=.28 * h, dr=.22 * h, jaw=k((0, 0), (.08, .50), (.26, .22), (.5, 0)), lid=k((0, 0), (.07, 1), (.28, .9), (.42, 0)),
                 shuL=.25 * h, shuR=.10 * h, gill=.35 * h, tail=.35 * h, tailw=.4 * h, coat=-.05 * h, gearw=.4 * k((.04, 0), (.14, 1), (.3, -.6), (.48, .3), (.66, 0)), curlL=.16 + .5 * h)
        q["wG"] = STAND["wG"] + v(-4, 2, -22) * h
        q["wu"] = norm(q["wG"] - FOOT_OF_STAFF)
        q["hand"] = HANG * (1 - h) + v(86, -86, 130) * h
        q["flexL"] = .1 - .5 * h
        q["FR"] = (0, 0, 0, 0, 0, .30 * h)
        out.append(q)
    return follow(out, False)


FLEE = dict(off=9 / FPS, land=19 / FPS, turned=3.1416)


def flee():
    """Starts up, leaps round by half a turn (joint `root`) and lands in the first pose of `run`. Turn the creature itself by the same half turn when `run` begins."""
    off, land, out = FLEE["off"], FLEE["land"], []
    goal = {n: x for n, x in run()[0].items()}
    for t in seconds(27 / FPS):
        k = at(t)
        h = k((0, 0), (.10, 1), (.24, .9), (off + .05, 0))
        q = dict(STAND, hy=k((0, 0), (.10, .015), (.24, -.10), (off, .02), (.60, .0), (.8, 0)), hz=-.03 * h, hp=-.16 * h, cp=-.14 * h, np=-.12 * h, dp=.06 * h, jaw=k((0, 0), (.08, .62), (.40, .45), (.7, .2)), shuL=.35 * h, shuR=.2 * h, gill=.5 * h, tail=.5 * h, lid=-0.0, curlL=.05, dw=k((.14, 0), (.28, .5), (.6, 0)), nw=k((.14, 0), (.28, .3), (.6, 0)), coat=k((.2, 0), (.5, .6), (.9, .4)))
        q["hand"] = HANG * (1 - h) + v(96, 40, 110) * h
        q["flexL"] = .1 - .8 * h
        q["wG"] = k((0, STAND["wG"]), (.10, STAND["wG"] + v(0, 34, -20)), (.24, v(-140, 320, 190)), (.5, v(-146, 285, 110)))
        q["wu"] = norm(k((0, STAFF_WAY), (.12, STAFF_WAY), (.5, way(-.06, .5, .85))))
        q["wf"] = k((0, np.array([0, 0, 1.0])), (.2, np.array([0, -.2, 1.0])), (.5, np.array([-.2, -.9, .5])))
        air = k((off, 0), ((off + land) / 2, 1), (land, 0))
        for s, z in (("L", -.10), ("R", -.04)):
            q["F" + s] = np.array([0, .05 * air, z * air, .55 * k((.22, 0), (off, 1), (land, .2)), 0, 0])
        b = float(np.clip((t - off) / (26 / FPS - off), 0, 1))
        b = b * b * (3 - 2 * b)
        q = mixed(q, goal, b)
        if t >= land - 1e-6:  # on the ground again: both feet are where the run has them
            q["FL"], q["FR"] = goal["FL"], np.asarray(goal["FR"]) * 1.0
        elif t > off:
            c = (t - off) / (land - off)
            for s in "LR":
                q["F" + s] = np.asarray(q["F" + s]) * (1 - c) + np.asarray(goal["F" + s]) * c + np.array([0, .05 * air, 0, 0, 0, 0])
        q["rooty"] = .17 * np.sin(np.pi * np.clip((t - off) / (land - off), 0, 1)) if off < t < land else 0.0
        q["rooty_turn"] = np.pi * k((off, 0), (land, 1))
        out.append(q)
    last = follow(out, False)
    for n in goal:  # the soft parts arrive in the run as well
        for i in range(1, 6):
            if n in last[-i] and np.ndim(goal[n]) == 0:
                last[-i][n] = last[-i][n] * (i - 1) / 5 + goal[n] * (1 - (i - 1) / 5)
    return last


def death():
    """Reels, sinks on its knees and falls on its face; the staff drops beside it. The bucket stays on."""
    out = []
    for t in seconds(2.2):
        k = at(t)
        down = k((.62, 0), (1.02, 1.12), (1.14, 1.40), (1.24, 1.35), (1.36, 1.38))
        q = dict(STAND, hp=k((0, 0), (.14, -.16), (.50, .02), (.62, .06)) + down, hy=k((0, 0), (.14, -.02), (.55, -.17), (.70, -.20), (1.10, -.335), (1.3, -.34)), hz=k((0, 0), (.14, -.07), (.55, .02), (1.1, -.02)), hx=k((.1, 0), (.5, .03), (1.2, .0)), hr=k((.1, 0), (.4, .10), (1.1, .05)), hw=k((0, 0), (.3, .14), (1.1, .05)),
                 cp=k((0, 0), (.14, -.16), (.55, .20), (1.1, .08)), cw=k((0, 0), (.2, .15), (.7, 0)), np=k((0, 0), (.14, -.25), (.50, .30), (.95, -.30), (1.12, -.52), (1.3, -.46)), dp=k((0, 0), (.14, -.15), (.5, .25), (1.0, -.25), (1.14, -.55), (1.3, -.50)), dr=k((0, 0), (.3, .2), (.7, -.1), (1.2, .16)), dw=k((.6, 0), (1.2, .30)), jaw=k((0, 0), (.12, .6), (.5, .25), (1.0, .4), (1.2, .12)),
                 lid=k((.1, 0), (.5, .4), (1.2, .55), (1.7, 1)), shuL=k((0, 0), (.15, .25), (1.1, .1)), gill=k((0, 0), (.14, .35), (.6, -.1), (1.1, .25), (1.5, -.15)), tail=k((0, 0), (.2, .3), (.60, .62), (1.0, .15), (1.25, -.30), (1.6, -.36)), curl=k((.2, 0), (.6, .22), (1.0, .05), (1.3, .12)), coat=k((0, 0), (.8, .1), (1.02, .45), (1.3, -.02)), prone=k((.7, 0), (1.1, 1)), soft=k((.60, 0), (.80, 1)), rest=k((.95, 0), (1.14, 1)), gear=.06 * k((.9, 0), (1.2, 1)),
                 open=k((.60, 0), (.82, 1)), handR=k((0, HANG), (.6, v(60, -60, 180)), (.80, v(70, 70, 140)), (.95, v(86, 160, 50)), (1.10, v(92, 190, 8)), (1.3, v(96, 192, 0))), hand=k((0, HANG), (.16, v(90, -80, 120)), (.55, v(40, -170, 80)), (.80, v(50, 40, 150)), (.95, v(66, 150, 60)), (1.10, v(72, 180, 14)), (1.3, v(76, 184, 4))), flexL=k((.8, .1), (1.14, -.35)), flexR=k((.8, 0), (1.14, -.35)), curlL=.3, curlR=k((.6, 1.0), (1.0, .3)))
        q["wG"] = k((0, STAND["wG"]), (.14, STAND["wG"] + v(-3, 0, -14)), (.55, STAND["wG"] + v(-6, -4, 6)), (.80, v(-196, 250, 284)), (1.00, v(-212, 74, 300)), (1.08, v(-214, 13, 302)), (1.15, v(-214, 24, 302)), (1.22, v(-214, 13, 302)))
        q["wu"] = norm(k((0, STAFF_WAY), (.55, STAFF_WAY), (.80, way(-.22, .80, .42)), (1.00, way(-.28, .24, .93)), (1.08, way(-.28, .0, .95)), (1.15, way(-.28, .03, .95)), (1.22, way(-.28, .0, .95))))
        q["wf"] = k((0, np.array([0, 0, 1.0])), (.55, np.array([0, 0, 1.0])), (1.0, np.array([-.9, -.1, .2])), (1.1, np.array([-1.0, 0, -.28])))
        # The cloth and the keys at its belt slip back between the knees, so that nothing is pushed through the ground.
        q["tuckF"] = k((.46, 0), (.66, .38), (.80, .78), (.90, 1.0), (1.02, 1.0), (1.16, .34), (1.3, .34))
        q["tuckS"] = k((.78, 0), (.94, .36), (1.04, .30), (1.2, 0))
        q["hy"] += .085 * k((.76, 0), (.90, .8), (.96, 1), (1.02, .8), (1.16, 0))
        for s, z in (("L", -.02), ("R", .02)):
            kneel = k((.2, 0), (.55, 1))
            q["F" + s] = (0, 0, z - .05 * kneel - .46 * k((.64, 0), (1.14, 1)), .75 * kneel + .65 * k((.64, 0), (1.10, 1)), 0, 0)
        out.append(q)
    return follow(out, False)


CLIPS = dict(idle=idle, sneak=sneak, run=run, taunt=taunt, strike=strike, throw=throw, hit=hit, flee=flee, death=death)
LOOPS = ("idle", "sneak", "run")
AIR = dict(idle=.028, sneak=.016)  # metres the breeze moves the hem of the right sleeve


SINK = .02  # no part of any clip may be deeper in the ground


def lowest(mesh, poses):
    """Depth of the deepest point of every pose, with the staff: a row of (metres, number of the point or -1)."""
    out = []
    for p in poses:
        y = skinned(mesh["points"], mesh["joints"], mesh["weights"], RIG, p)[:, 1]
        i = RIG.index["weapon"]
        tool = (mesh["toolpoints"] @ p.world[i].T + p.place[i])[:, 1].min()
        out.append((tool, -1) if tool < y.min() else (y.min(), int(y.argmin())))
    return out


def clips(mesh, small):
    """All poses. A body that lies down is lifted until it rests on the ground, and with it the cloth and the gear of both models."""
    hard = np.isin(mesh["part"], ("Body", "Head", "Bucket"))
    legs = np.array([n[:-1] in ("shin", "foot", "toes", "lower", "hand") or n.startswith("tail") for n in RIG.names])
    hard &= ~legs[mesh["joints"][:, 0]]
    part = {k: mesh[k][hard] for k in ("points", "joints", "weights")}
    out = {}
    for name, make in CLIPS.items():
        poses, made = [], make()
        for q in made:
            p = solve(q)
            if q.get("soft"):
                low = skinned(part["points"], part["joints"], part["weights"], RIG, p)[:, 1].min()
                q["hy"] += (.012 - low) * q["soft"] * (1 if low < .012 else q["rest"])
                p = solve(q)
            stick = (mesh["toolpoints"] @ p.staff[0].T + p.staff[1])[:, 1].min()
            if stick < -.001:
                q["wG"] = np.asarray(q["wG"]) - [0, stick, 0]
                p = solve(q)
            poses.append(p)
        move = lambda poses: sway(poses, name in LOOPS, SPEED.get(name, 0), AIR.get(name, 0))  # noqa: B023, E731
        move(poses)
        if any(q.get("soft") for q in made):
            deep = np.maximum(-.008 - np.minimum(*([y for y, _ in lowest(m, poses)] for m in (mesh, small))), 0)
            wide = np.pad(deep, 2, "edge")
            wide = np.max([wide[i:len(wide) - 2 + i] for i in range(3)], 0)
            for i, more in enumerate(np.mean([wide[j:len(wide) - 2 + j] for j in range(3)], 0)):
                if more > 0:
                    made[i]["hy"] += more
                    poses[i] = solve(made[i])
            move(poses)
        out[name] = poses
    return out


DEBUG = False


def ground(mesh, small, made):
    """Deepest point of both models with the staff, and sliding of the feet while they carry."""
    names = np.array(RIG.names)[mesh["joints"][:, 0]]
    sole = mesh["part"] == "Feet"
    worst = {}
    for clip, poses in made.items():
        slide, before = 0, None
        for p in poses:
            at_ = skinned(mesh["points"][sole], mesh["joints"][sole], mesh["weights"][sole], RIG, p)
            if before is not None and clip != "death":
                back = np.array([0, 0, -SPEED[clip] / FPS]) if clip in SPEED else 0
                for limb in ("toesL", "toesR"):
                    k = names[sole] == limb
                    touch = (before[k][:, 1] < .007) & (at_[k][:, 1] < .007)
                    if touch.sum() > 4:
                        if DEBUG:
                            print(clip, limb, touch.sum(), np.median((at_[k] - before[k] - back)[touch], 0).round(4))
                        slide = max(slide, np.abs(np.median((at_[k] - before[k] - back)[touch], 0)[[0, 2]]).max())
            before = at_
        miss = max(p.miss for p in poses)
        text, low = "", 0
        for title, m in (("near", mesh), ("far", small)):
            (y, k), i = min((row, i) for i, row in enumerate(lowest(m, poses)))
            low = min(low, y)
            text += f"  {title} {y * 1000:6.1f} mm at {i / FPS:.2f} s ({m['part'][k] if k >= 0 else 'Staff'})"
        worst[clip] = dict(low=float(low), slide=float(slide), miss=float(miss))
        print(f"{clip:7s} frames {len(poses):3d} {text}  slide a frame {slide * 1000:5.1f} mm  arm or leg too short by {miss * 1000:5.1f} mm")
    return worst


def write():
    mesh, low = (dict(np.load(WORK / f"{n}.npz")) for n in ("goblin", "goblin_low"))
    made = clips(mesh, low)
    worst = ground(mesh, low, made)
    for name in LOOPS:
        a, b = (np.array(made[name][i].world) for i in (0, -1))
        if np.abs(a - b).max() > .03:
            raise RuntimeError(f"{name} does not close: {np.abs(a - b).max():.3f}")
    extras = dict(speed={k: round(float(x), 3) for k, x in SPEED.items()}, strike=STRIKE, throw={k: round(x, 3) for k, x in THROW.items()}, flee={k: round(x, 3) for k, x in FLEE.items()}, knocks=list(KNOCKS), loops=list(LOOPS))
    OUT.mkdir(parents=True, exist_ok=True)
    for name, title, m, size, has, most, heavy in (("monster_goblin", "Goblin", mesh, 1024, made, 17100, 1_200_000), ("monster_goblin_low", "GoblinLow", low, 512, None, 6000, 400_000)):
        tool = dict(points=m["toolpoints"], normals=m["toolnormals"], uv=m["tooluv"], faces=m["toolfaces"])
        facts = write_glb(SHARED / f"{name}.glb", title, m, RIG, (WORK / f"goblin_{size}.jpg").read_bytes(), has, extras if has else None, rigid=[("HookStaff", "weapon", tool)])
        print("staff", len(tool["faces"]), " with the staff", facts["triangles"] + len(tool["faces"]), end="   ")
        limits(facts, most, heavy, 50)
        if len(tool["faces"]) > 900:
            raise RuntimeError("the staff is too heavy")
    print("speed on the ground, m/s:", extras["speed"], " strike hits at", STRIKE["hit"], "s, the nut leaves the hand at", round(THROW["release"], 3), "s")
    if max(w["slide"] for w in worst.values()) > .012 or any(w["low"] < -SINK for w in worst.values()):
        raise RuntimeError("a foot slides or something sinks")


if __name__ == "__main__":
    write()
