"""Draw floors/floor-084/assets/map.svg from floors/floor-084/map.yaml.

The look follows the floor keeper's concept art in floors/floor-084/images/:
a ring-shaped steel deck over a sea of clouds, bronze lamps, a mirror
observatory on a central platform, a counterweight pit with a gantry and a
spired fortress.

Usage (from repo root):
  python3 floors/floor-084/assets/gen_map.py floors/floor-084/map.yaml floors/floor-084/assets/map.svg
Needs PyYAML and Pillow (Pillow only for the concept-art thumbnails).
"""
import base64
import io
import math
import os
import random
import sys
from xml.sax.saxutils import escape

import yaml

src, out = sys.argv[1], sys.argv[2]
m = yaml.safe_load(open(src, encoding="utf-8"))
floor_dir = os.path.dirname(os.path.abspath(src))
Z = {z["id"]: z for z in m["zones"]}
R = m["dimensions"]["radius_m"]
DECK = m["dimensions"]["ring_deck"]
RC, RW = DECK["centerline_radius_m"], DECK["width_m"]
RI, RO = RC - RW / 2, RC + RW / 2
SHELL = m["dimensions"]["outer_shell_ring_m"]
rnd = random.Random(84)

W, H = 1600, 1120
CX, CY, PR = 520, 580, 470
S = PR / R


def P(x, y):
    return CX + x * S, CY - y * S


def A(deg, r):
    """Ring position (0° = east, counter-clockwise) -> screen."""
    a = math.radians(deg)
    return P(r * math.cos(a), r * math.sin(a))


def f(v):
    return f"{v:.1f}"


def t(x, y, s, cls, anchor="start"):
    return f'<text x="{f(x)}" y="{f(y)}" class="{cls}" text-anchor="{anchor}">{escape(s)}</text>'


def tw(s, cjk=18, latin=9.5):
    return sum(cjk if ord(c) > 0x2E80 else latin for c in s)


def arc(a0, a1, r):
    """SVG arc along the ring from a0 to a1 (degrees, map orientation)."""
    x0, y0 = A(a0, r)
    x1, y1 = A(a1, r)
    large = 1 if abs(a1 - a0) > 180 else 0
    sweep = 0 if a1 > a0 else 1   # counter-clockwise on the map is counter-clockwise on screen
    return f"M{f(x0)} {f(y0)}A{f(r * S)} {f(r * S)} 0 {large} {sweep} {f(x1)} {f(y1)}"


def pt(p):
    return "%s,%s" % tuple(map(f, P(p["x"], p["y"])))


def lm(zone_id, lm_id):
    return next(l for l in Z[zone_id]["landmarks"] if l["id"] == lm_id)


o = []
o.append(f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{W}" height="{H}" viewBox="0 0 {W} {H}"
     font-family="Inter,'Noto Sans TC','Noto Sans CJK TC','PingFang TC','Microsoft JhengHei',sans-serif" role="img" aria-labelledby="title desc">
  <title id="title">084 星穹鋼鐵之城｜全層俯視圖、主路高度剖面與概念圖拍攝位置</title>
  <desc id="desc">北朝上，等比例俯視，由 floors/floor-084/map.yaml 程序化繪製，造型依層主的三張概念圖。
    城市是一圈環形鋼甲板，中央鏤空可見雲海。主路從西北的星穹王城沿西環、南環到鉚火工棚與風橋橋頭，
    經三衡風橋跨越雲淵到中央的子午觀星台，再經配重井迷宮到東北的鋼冠殿與外緣的東側天梯。
    外殼檢修層在南環甲板下方，北環在通關前封鎖。右側為主路高度剖面與三張概念圖。標 * 的座標為暫定。</desc>
  <defs>
    <radialGradient id="sky" cx="50%" cy="45%" r="75%">
      <stop offset="0" stop-color="#16203A"/><stop offset="1" stop-color="#070B16"/>
    </radialGradient>
    <radialGradient id="sunset" cx="0%" cy="60%" r="80%">
      <stop offset="0" stop-color="#F0A060" stop-opacity=".30"/><stop offset=".5" stop-color="#C07A6A" stop-opacity=".10"/>
      <stop offset="1" stop-color="#C07A6A" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="mirror" cx="40%" cy="40%" r="70%">
      <stop offset="0" stop-color="#C8D4FF"/><stop offset=".35" stop-color="#6A7FD0"/><stop offset="1" stop-color="#1A2350"/>
    </radialGradient>
    <radialGradient id="glow" r="50%"><stop offset="0" stop-color="#FFD27A" stop-opacity=".75"/><stop offset="1" stop-color="#FFD27A" stop-opacity="0"/></radialGradient>
    <radialGradient id="pit" r="50%"><stop offset="0" stop-color="#05070D"/><stop offset=".75" stop-color="#151B28"/><stop offset="1" stop-color="#2B3240"/></radialGradient>
    <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5C6370"/><stop offset="1" stop-color="#3A404B"/></linearGradient>
    <filter id="clouds" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="5" seed="84"/>
      <feColorMatrix type="matrix" values="0 0 0 0 .72  0 0 0 0 .76  0 0 0 0 .86  1.6 0 0 0 -.62"/>
    </filter>
    <filter id="soft"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="blur2"><feGaussianBlur stdDeviation="2.2"/></filter>
    <filter id="mw"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="disc"><circle cx="{CX}" cy="{CY}" r="{f(SHELL[1] * S)}"/></clipPath>
    <style>
      .shell {{ fill:none; stroke:#3C4554; stroke-width:{f((SHELL[1] - SHELL[0]) * S)} }}
      .spoke {{ stroke:#4C5666; stroke-width:1.3; opacity:.7 }}
      .deck {{ fill:none; stroke:url(#steel); stroke-width:{f(RW * S)} }}
      .deckedge {{ fill:none; stroke:#B08A55; stroke-width:1.4 }}
      .lamp {{ fill:#FFC86E }}
      .bld {{ fill:#363D4A; stroke:#1E232C; stroke-width:.6 }}
      .win {{ fill:#FFC86E; opacity:.85 }}
      .plat {{ fill:url(#steel); stroke:#B08A55; stroke-width:1.6 }}
      .bridge {{ fill:none; stroke:#545B66; stroke-width:7; stroke-linecap:round }}
      .bridgerail {{ fill:none; stroke:#B08A55; stroke-width:1; }}
      .bronze {{ fill:#9A7444; stroke:#5A4122; stroke-width:1 }}
      .banner {{ fill:#A3262E }}
      .sealed {{ fill:none; stroke:#C24A4A; stroke-width:{f(RW * S * .55)}; stroke-dasharray:3 5; opacity:.55 }}
      .main {{ fill:none; stroke:#FFD27A; stroke-width:3.2; stroke-linecap:round; stroke-linejoin:round }}
      .mainglow {{ fill:none; stroke:#FFB84A; stroke-width:10; stroke-linecap:round; stroke-linejoin:round; opacity:.35 }}
      .opt {{ fill:none; stroke:#C9D3DF; stroke-width:2.2; stroke-dasharray:8 6 }}
      .cut {{ fill:none; stroke:#8FE3A8; stroke-width:2.6; stroke-dasharray:2 6; stroke-linecap:round }}
      .ret {{ fill:none; stroke:#8EB8F0; stroke-width:2.2; stroke-dasharray:12 5 3 5 }}
      .star {{ fill:#FFE38A; stroke:#0B1020; stroke-width:1 }}
      .badge {{ fill:#0B1020; stroke:#FFD27A; stroke-width:2 }}
      .bn {{ font-size:13px; font-weight:700; fill:#FFD27A; font-family:'JetBrains Mono',Consolas,monospace }}
      .plate {{ fill:#0B1020; opacity:.72 }}
      .name {{ font-size:17px; font-weight:700; fill:#F2F5FA }}
      .sub {{ font-size:12.5px; fill:#AAB6C6 }}
      .h1 {{ font-size:28px; font-weight:800; fill:#F4F7FB }}
      .h2 {{ font-size:15px; fill:#93A3B8 }}
      .h3 {{ font-size:17px; font-weight:700; fill:#EEF2F7 }}
      .key {{ font-size:14px; fill:#C9D3DF }}
      .note {{ font-size:12.5px; fill:#8798AE }}
      .gridt {{ font-size:12px; fill:#5D6E86 }}
      .grid {{ stroke:#2A374A; stroke-width:1 }}
      .axis {{ stroke:#4A5B73; stroke-width:1.2 }}
      .pf {{ fill:#FFD27A; fill-opacity:.12 }}
      .pl {{ fill:none; stroke:#FFD27A; stroke-width:3; stroke-linejoin:round }}
      .pdash {{ fill:none; stroke:#C9D3DF; stroke-width:2; stroke-dasharray:6 6 }}
      .cam {{ fill:#8EB8F0; fill-opacity:.22; stroke:#8EB8F0; stroke-width:1.5 }}
      .camn {{ font-size:14px; font-weight:800; fill:#0B1020 }}
      .abyss {{ font-size:22px; font-weight:700; fill:#DDE5F2; opacity:.55; letter-spacing:6px }}
      .retl {{ font-size:13px; font-weight:700; fill:#8EB8F0 }}
      .thumb {{ fill:none; stroke:#8EB8F0; stroke-width:1.5 }}
    </style>
  </defs>
  <rect width="{W}" height="{H}" fill="url(#sky)"/>
  <ellipse cx="900" cy="300" rx="900" ry="120" transform="rotate(-24 900 300)" fill="#6A5A9A" opacity=".22" filter="url(#mw)"/>''')

# stars
for _ in range(320):
    x, y = rnd.uniform(0, W), rnd.uniform(0, H)
    o.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{rnd.choice((.5, .7, .9, 1.2))}" fill="#E8EEFF" opacity="{rnd.uniform(.25, .9):.2f}"/>')

# header
o.append(t(40, 52, f"第 084 層｜{m['name_zh'].split('：')[-1]}", "h1"))
o.append(t(40, 78, f"{m['name_en']} · 直徑 {m['dimensions']['diameter_m']/1000:.2f} km · 北朝上 · 等比例 · map.yaml v{m['map_version']}", "h2"))

# --- cloud sea inside the shell -------------------------------------------
o.append('<g clip-path="url(#disc)">')
o.append(f'<circle cx="{CX}" cy="{CY}" r="{f(SHELL[1] * S)}" fill="#1A2336"/>')
o.append(f'<rect x="{CX - PR}" y="{CY - PR}" width="{2 * PR}" height="{2 * PR}" filter="url(#clouds)"/>')
o.append(f'<rect x="{CX - PR}" y="{CY - PR}" width="{2 * PR}" height="{2 * PR}" fill="url(#sunset)"/>')
o.append("</g>")

# shell ring and support spokes from deck to shell
o.append(f'<circle class="shell" cx="{CX}" cy="{CY}" r="{f(sum(SHELL) / 2 * S)}"/>')
for a in range(0, 360, 4):
    x0, y0 = A(a, SHELL[0])
    x1, y1 = A(a + 2, SHELL[1])
    o.append(f'<line class="spoke" x1="{f(x0)}" y1="{f(y0)}" x2="{f(x1)}" y2="{f(y1)}"/>')
for a in range(0, 360, 15):
    x0, y0 = A(a, RO)
    x1, y1 = A(a, SHELL[0])
    o.append(f'<line class="spoke" x1="{f(x0)}" y1="{f(y0)}" x2="{f(x1)}" y2="{f(y1)}" stroke-width="2.4"/>')

# --- ring deck --------------------------------------------------------------
o.append(f'<circle class="deck" cx="{CX}" cy="{CY}" r="{f(RC * S)}"/>')
for r in (RI, RO):
    o.append(f'<circle class="deckedge" cx="{CX}" cy="{CY}" r="{f(r * S)}"/>')
# buildings on the outer half of the deck
skip = [(18, 62), (190, 214)]          # fortress, forge are drawn separately
a = 0.0
while a < 360:
    step = rnd.uniform(2.6, 3.8)
    if not any(lo <= a <= hi for lo, hi in skip):
        w = step * .82 * math.pi / 180 * (RC + 18) * S
        d = rnd.uniform(.38, .5) * RW * S
        x, y = A(a, RC + 17)
        rot = -a + 90
        o.append(f'<g transform="translate({f(x)},{f(y)}) rotate({f(rot)})"><rect class="bld" x="{f(-w/2)}" y="{f(-d/2)}" width="{f(w)}" height="{f(d)}" rx="1"/>'
                 f'<rect class="win" x="{f(-w/2 + 1.5)}" y="{f(d/2 - 2.6)}" width="{f(max(w - 3, 1))}" height="1.3"/></g>')
    a += step
# lamps on both deck edges
for a in range(0, 360, 3):
    for r in (RI + 3, RO - 3):
        x, y = A(a + (1.5 if r > RC else 0), r)
        o.append(f'<circle class="lamp" cx="{f(x)}" cy="{f(y)}" r="1.25"/>')

# sealed north arc
sealed = Z["north-ring-sealed"]["ring_arc_deg"]
o.append(f'<path class="sealed" d="{arc(sealed[0], sealed[1], RC - 14)}"/>')
for a in sealed:
    x, y = A(a, RC - 10)
    o.append(f'<g transform="translate({f(x)},{f(y)})"><rect x="-6" y="-2" width="12" height="9" rx="2" fill="#C24A4A"/><path d="M-3.5 -2v-3a3.5 3.5 0 0 1 7 0v3" fill="none" stroke="#C24A4A" stroke-width="2"/></g>')

# --- royal city: palace dome, banners, teleport gate glow -------------------
gx, gy = P(Z["astral-royal-city"]["center"]["x"], Z["astral-royal-city"]["center"]["y"])
o.append(f'<circle cx="{f(gx)}" cy="{f(gy)}" r="26" fill="url(#glow)"/>')
pal = lm("astral-royal-city", "f84-royal-palace")["pos"]
px, py = P(pal["x"], pal["y"])
o.append(f'<circle cx="{f(px)}" cy="{f(py)}" r="12" fill="#2C3A52" stroke="#C9A36A" stroke-width="1.6"/>')
for k in range(6):
    o.append(f'<line x1="{f(px)}" y1="{f(py)}" x2="{f(px + 12 * math.cos(k * math.pi / 3))}" y2="{f(py + 12 * math.sin(k * math.pi / 3))}" stroke="#C9A36A" stroke-width=".8"/>')
o.append(f'<circle cx="{f(px)}" cy="{f(py)}" r="4" fill="#FFD27A" opacity=".8"/>')
for dx in (-16, 16):
    o.append(f'<rect class="banner" x="{f(px + dx - 2)}" y="{f(py - 6)}" width="4" height="10"/>')

# --- forge: twin chimneys with smoke drifting SE (wind from NW) -------------
for l in [lm("rivetfire-workshop", "f84-twin-chimneys")["pos"]]:
    cx_, cy_ = P(l["x"], l["y"])
    for dx, dy in ((-6, -5), (6, 5)):
        sx, sy = cx_ + dx, cy_ + dy
        o.append(f'<path d="M{f(sx)} {f(sy)}c18 4 30 18 58 22s40 16 62 30" fill="none" stroke="#C9CED8" stroke-width="7" opacity=".35" filter="url(#soft)" stroke-linecap="round"/>')
        o.append(f'<circle cx="{f(sx)}" cy="{f(sy)}" r="5.5" class="bronze"/><circle cx="{f(sx)}" cy="{f(sy)}" r="2.6" fill="#1A1F28"/>')
fx, fy = P(Z["rivetfire-workshop"]["center"]["x"], Z["rivetfire-workshop"]["center"]["y"])
o.append(f'<g transform="translate({f(fx)},{f(fy)}) rotate(-110)"><rect x="-16" y="-9" width="32" height="18" rx="2" class="bld"/><rect x="-13" y="5" width="26" height="1.6" class="win"/></g>')

# --- bridges ----------------------------------------------------------------
wb = Z["three-balance-wind-bridge"]["span"]
obs = Z["meridian-observatory"]
shaft = Z["counterweight-shaft-labyrinth"]
hall = Z["steel-crown-hall"]


def bridge(points, curve=None):
    if curve:
        d = f"M{pt(points[0]).replace(',', ' ')}Q{curve[0]:.1f} {curve[1]:.1f} {pt(points[1]).replace(',', ' ')}"
    else:
        d = "M" + " L".join(pt(p).replace(",", " ") for p in points)
    o.append(f'<path class="bridge" d="{d}"/><path class="bridgerail" d="{d}" stroke-dasharray="1 7" stroke="#FFC86E" stroke-width="2.6"/>')


bridge([wb["from"], wb["to"]])
bridge([obs["center"], shaft["center"]])
town = Z["astral-royal-city"]["center"]
ret_ctrl = P(-420, 40)
bridge([obs["center"], town], curve=ret_ctrl)
# truss catwalk under the abyss (hull deck shortcut)
cw = lm("hull-maintenance-deck", "f84-truss-catwalk")["points"]
o.append(f'<line x1="{pt(cw[0]).split(",")[0]}" y1="{pt(cw[0]).split(",")[1]}" x2="{pt(cw[1]).split(",")[0]}" y2="{pt(cw[1]).split(",")[1]}" stroke="#3A4250" stroke-width="4" opacity=".8"/>')

# --- observatory platform: dome, giant mirror, armillary --------------------
ox, oy = P(obs["center"]["x"], obs["center"]["y"])
o.append(f'<circle class="plat" cx="{f(ox)}" cy="{f(oy)}" r="{f(obs["radius_m"] * S)}"/>')
for k in range(24):
    a = k * 15
    o.append(f'<circle class="lamp" cx="{f(ox + (obs["radius_m"] - 4) * S * math.cos(math.radians(a)))}" cy="{f(oy + (obs["radius_m"] - 4) * S * math.sin(math.radians(a)))}" r="1.3"/>')
dome = lm("meridian-observatory", "f84-glass-dome")["pos"]
dx_, dy_ = P(dome["x"], dome["y"])
o.append(f'<circle cx="{f(dx_)}" cy="{f(dy_)}" r="13" fill="#2C3A52" stroke="#C9A36A" stroke-width="1.5"/>')
for k in range(8):
    o.append(f'<line x1="{f(dx_)}" y1="{f(dy_)}" x2="{f(dx_ + 13 * math.cos(k * math.pi / 4))}" y2="{f(dy_ + 13 * math.sin(k * math.pi / 4))}" stroke="#C9A36A" stroke-width=".7"/>')
o.append(f'<circle cx="{f(dx_)}" cy="{f(dy_)}" r="5" fill="#FFD27A" opacity=".7"/>')
mir = lm("meridian-observatory", "f84-giant-mirror")["pos"]
mx, my = P(mir["x"], mir["y"])
o.append(f'<g transform="translate({f(mx)},{f(my)}) rotate(-32)">'
         f'<ellipse rx="27" ry="13" fill="none" stroke="#9A7444" stroke-width="4"/>'
         f'<ellipse rx="23.5" ry="10.5" fill="url(#mirror)" stroke="#D9B27A" stroke-width="1.4"/>'
         + "".join(f'<circle cx="{f(rnd.uniform(-17, 17))}" cy="{f(rnd.uniform(-6, 6))}" r=".7" fill="#FFF"/>' for _ in range(14))
         + '<circle cx="0" cy="15" r="3.5" class="bronze"/></g>')
arm = lm("meridian-observatory", "f84-armillary")["pos"]
ax_, ay_ = P(arm["x"], arm["y"])
o.append(f'<circle cx="{f(ax_)}" cy="{f(ay_)}" r="5" fill="none" stroke="#C9A36A" stroke-width="1.4"/><ellipse cx="{f(ax_)}" cy="{f(ay_)}" rx="5" ry="2" fill="none" stroke="#C9A36A"/>')

# --- counterweight pit with gantry and weight --------------------------------
sx_, sy_ = P(shaft["center"]["x"], shaft["center"]["y"])
sr = shaft["radius_m"] * S
o.append(f'<circle cx="{f(sx_)}" cy="{f(sy_)}" r="{f(sr)}" fill="url(#pit)" stroke="#B08A55" stroke-width="1.6"/>')
for k, rr in enumerate((.8, .62, .45)):
    o.append(f'<circle cx="{f(sx_)}" cy="{f(sy_)}" r="{f(sr * rr)}" fill="none" stroke="#4E5664" stroke-width="2"/>')
    for j in range(0, 360, 20 + k * 6):
        o.append(f'<circle class="lamp" cx="{f(sx_ + sr * rr * math.cos(math.radians(j)))}" cy="{f(sy_ + sr * rr * math.sin(math.radians(j)))}" r="1"/>')
o.append(f'<g transform="translate({f(sx_)},{f(sy_)}) rotate(-35)">'
         f'<rect x="{f(-sr * .78)}" y="-5" width="7" height="10" class="bronze"/><rect x="{f(sr * .78 - 7)}" y="-5" width="7" height="10" class="bronze"/>'
         f'<rect x="{f(-sr * .78)}" y="-2" width="{f(sr * 1.56)}" height="4" fill="#6E5332"/>'
         f'<circle r="7.5" fill="#B08A55" stroke="#5A4122"/><circle r="4.5" fill="none" stroke="#5A4122"/></g>')

# --- steel crown hall: spired fortress ---------------------------------------
hx, hy = P(hall["center"]["x"], hall["center"]["y"])
hr = hall["radius_m"] * S * 1.4   # icon drawn 1.4x for legibility
spikes = []
for k in range(8):
    a = math.radians(k * 45 + 22.5)
    b1, b2 = a - .22, a + .22
    spikes.append(f'<path d="M{f(hx + hr * math.cos(b1))} {f(hy + hr * math.sin(b1))}L{f(hx + hr * 1.75 * math.cos(a))} {f(hy + hr * 1.75 * math.sin(a))}L{f(hx + hr * math.cos(b2))} {f(hy + hr * math.sin(b2))}z" fill="#4D5461" stroke="#1E232C"/>')
o.extend(spikes)
oct_ = " ".join(f"{f(hx + hr * 1.08 * math.cos(math.radians(k * 45 + 22.5)))},{f(hy + hr * 1.08 * math.sin(math.radians(k * 45 + 22.5)))}" for k in range(8))
o.append(f'<polygon points="{oct_}" fill="#5A616E" stroke="#B08A55" stroke-width="1.4"/>')
o.append(f'<circle cx="{f(hx)}" cy="{f(hy)}" r="{f(hr * .62)}" fill="none" stroke="#6FD0E0" stroke-width="2.2" stroke-dasharray="3 2"/>')
for a in hall["mechanics_geometry"]["load_pillar_angles_deg"]:
    o.append(f'<rect x="{f(hx + hr * .8 * math.cos(math.radians(a)) - 2)}" y="{f(hy - hr * .8 * math.sin(math.radians(a)) - 2)}" width="4" height="4" fill="#E8EEF5"/>')
st = hall["mechanics_geometry"]["grand_stair"]
stx, sty = P(st["x"], st["y"])
o.append(f'<g transform="translate({f(stx)},{f(sty)}) rotate(45)">' + "".join(f'<line x1="-8" x2="8" y1="{k * 2.6}" y2="{k * 2.6}" stroke="#C9CED8" stroke-width="1.2"/>' for k in range(5)) + "</g>")
o.append(f'<rect class="banner" x="{f(stx + 2)}" y="{f(sty - 16)}" width="5" height="11"/>')
# sky arch at the outer balcony
ar = Z["east-sky-stairs"]["center"]
arx, ary = P(ar["x"], ar["y"])
o.append(f'<g transform="translate({f(arx)},{f(ary)}) rotate(-30)"><path d="M-8 6V-1a8 8 0 0 1 16 0V6" fill="none" stroke="#D9B27A" stroke-width="3"/><circle cx="0" cy="-2" r="10" fill="url(#glow)"/></g>')

# wind flags
for p in lm("three-balance-wind-bridge", "f84-wind-flags")["points"]:
    x, y = P(p["x"], p["y"])
    o.append(f'<path d="M{f(x + 6)} {f(y + 6)}V{f(y - 9)}l11 3.5-11 3.5" fill="#A3262E" stroke="#D9B27A" stroke-width="1.2"/>')

# --- routes overlay ----------------------------------------------------------
br_from, br_to = wb["from"], wb["to"]
main_d = (arc(150, 268, RC - 8)
          + " L" + pt(br_from).replace(",", " ") + " L" + pt(br_to).replace(",", " ")
          + " L" + pt(obs["center"]).replace(",", " ") + " L" + pt(shaft["center"]).replace(",", " ")
          + " L" + pt(hall["center"]).replace(",", " ") + " L" + pt(ar).replace(",", " "))
o.append(f'<path class="mainglow" d="{main_d}" filter="url(#blur2)"/><path class="main" d="{main_d}"/>')
hatch = lm("rivetfire-workshop", "f84-maintenance-hatch")["pos"]
o.append(f'<path class="opt" d="M{pt(Z["rivetfire-workshop"]["center"]).replace(",", " ")} L{pt(hatch).replace(",", " ")} {arc(207, 275, RC + 26).replace("M", "L", 1)}"/>')
o.append(f'<path class="cut" d="{arc(275, 300, RC + 26)} L{pt(cw[1]).replace(",", " ")} L{pt(shaft["center"]).replace(",", " ")}"/>')
o.append(f'<path class="ret" d="M{pt(obs["center"]).replace(",", " ")}Q{ret_ctrl[0]:.1f} {ret_ctrl[1]:.1f} {pt(town).replace(",", " ")}"/>')
o.append(f'<path class="ret" d="{arc(45, 150, RC + 8)}"/>')

# feature captions
o.append(t(*P(470, -150), "中央雲淵", "abyss", "middle"))
rx_, ry_ = P(-330, 205)
o.append(f'<text x="{f(rx_)}" y="{f(ry_)}" class="retl" text-anchor="middle" transform="rotate(32 {f(rx_)} {f(ry_)})">星軌回橋</text>')

# side-quest stars
for q in m["side_quest_points"]:
    x, y = P(q["pos"]["x"], q["pos"]["y"])
    pts = " ".join(f"{f(x + (8 if i % 2 == 0 else 3.4) * math.sin(i * math.pi / 5))},{f(y - (8 if i % 2 == 0 else 3.4) * math.cos(i * math.pi / 5))}" for i in range(10))
    o.append(f'<polygon class="star" points="{pts}"/>')

# concept-art camera cones
for i, c in enumerate(m["concept_art"]):
    cam = c["camera"]
    x, y = cam["x"], cam["y"]
    r = math.hypot(x, y)
    if r > SHELL[1] - 20:              # off-floor aerial viewpoint: pin to the rim
        x, y = x * (SHELL[1] - 20) / r, y * (SHELL[1] - 20) / r
    X0, Y0 = P(x, y)
    h = math.radians(cam["heading_deg"])
    L = 64
    pts = [(X0, Y0)]
    for dh in (-.38, .38):
        pts.append((X0 + L * math.sin(h + dh), Y0 - L * math.cos(h + dh)))
    o.append(f'<path class="cam" d="M{f(pts[0][0])} {f(pts[0][1])}L{f(pts[1][0])} {f(pts[1][1])}A{L} {L} 0 0 1 {f(pts[2][0])} {f(pts[2][1])}z"/>')
    o.append(f'<circle cx="{f(X0)}" cy="{f(Y0)}" r="10" fill="#8EB8F0"/>' + t(X0, Y0 + 5, str(i + 1), "camn", "middle"))

# --- zone badges and labels ----------------------------------------------------
order = ["astral-royal-city", "rivetfire-workshop", "south-ring-promenade", "three-balance-wind-bridge",
         "meridian-observatory", "counterweight-shaft-labyrinth", "hull-maintenance-deck",
         "steel-crown-hall", "east-sky-stairs", "north-ring-sealed"]
num = {zid: f"{i + 1:02d}" for i, zid in enumerate(order)}
badge_at = {"three-balance-wind-bridge": {"x": -12.0, "y": -440.0}}
# label anchor in screen px (x, y, text-anchor)
lab = {
    "astral-royal-city": (244, 372, "start"), "rivetfire-workshop": (214, 694, "start"),
    "south-ring-promenade": (488, 806, "end"), "three-balance-wind-bridge": (540, 792, "start"),
    "meridian-observatory": (452, 668, "end"), "counterweight-shaft-labyrinth": (740, 516, "start"),
    "hull-maintenance-deck": (468, 1000, "middle"), "steel-crown-hall": (738, 410, "end"),
    "east-sky-stairs": (902, 352, "start"), "north-ring-sealed": (520, 284, "middle"),
}
for zid in order:
    z = Z[zid]
    c = badge_at.get(zid, z["center"])
    x, y = P(c["x"], c["y"])
    o.append(f'<circle class="badge" cx="{f(x)}" cy="{f(y)}" r="12"/>' + t(x, y + 4.5, num[zid], "bn", "middle"))
    lx, ly, anc = lab[zid]
    star = " *" if z.get("provisional") else ""
    name = z["name_zh"].replace("（守層 Boss 房）", "").replace("（往第 085 層）", " → 85")
    name = f'{num[zid]} {name}{star}'
    sub = f'Lv {z["recommended_level"]} · z {z["floor_z"]:+.0f} m'
    if zid == "steel-crown-hall":
        sub += " · Boss"
    if zid == "north-ring-sealed":
        sub = "通關後開放"
    wmax = max(tw(name, 17.5, 9), tw(sub, 13, 6.3))
    x0 = {"start": lx - 6, "middle": lx - wmax / 2 - 6, "end": lx - wmax - 6}[anc]
    o.append(f'<rect class="plate" x="{f(x0)}" y="{f(ly - 17)}" width="{f(wmax + 12)}" height="40" rx="5"/>')
    o.append(t(lx, ly, name, "name", anc) + t(lx, ly + 17, sub, "sub", anc))

# compass, wind, scale
nx, ny = CX + PR - 10, CY - PR + 10
o.append(f'<path d="M{nx} {ny - 26}l9 24h-18z" fill="#EEF2F7"/>' + t(nx, ny + 14, "N", "h3", "middle"))
wx, wy = 70, 130
o.append(f'<line x1="{wx}" y1="{wy}" x2="{wx + 44}" y2="{wy + 44}" stroke="#9FC3E6" stroke-width="3"/><path d="M{wx + 50} {wy + 50}l-13 -3 10 -10z" fill="#9FC3E6"/>')
o.append(t(wx - 20, wy - 14, "主風向 西北 → 東南", "key"))
sx, sy = 60, CY + PR + 20
o.append(f'<path d="M{sx} {sy}h{f(250 * S)}" stroke="#EEF2F7" stroke-width="3"/><path d="M{sx} {sy - 6}v12M{f(sx + 250 * S)} {sy - 6}v12" stroke="#EEF2F7" stroke-width="2"/>')
o.append(t(sx + 125 * S, sy - 10, "250 m", "key", "middle"))

# --- right panel: legend --------------------------------------------------------
LX = 1040
o.append(t(LX, 120, "圖例", "h3"))
MAIN_KM = sum(r["distance_m"] for r in m["routes"] if not r.get("optional")) / 1000
rows = [
    ('<line x1="0" y1="0" x2="40" y2="0" class="mainglow"/><line x1="0" y1="0" x2="40" y2="0" class="main"/>', f"主路（約 {MAIN_KM:.1f} km）"),
    ('<line x1="0" y1="0" x2="40" y2="0" class="opt"/>', "可選支路：工棚下行到甲板下檢修層"),
    ('<line x1="0" y1="0" x2="40" y2="0" class="cut"/>', "捷徑：修好回程梯後通往配重井井底"),
    ('<line x1="0" y1="0" x2="40" y2="0" class="ret"/>', "回程路線：星軌回橋、北環（解鎖後）"),
    ('<line x1="0" y1="0" x2="40" y2="0" stroke="#C24A4A" stroke-width="10" stroke-dasharray="3 5" opacity=".6"/>', "北環封鎖段（橋鎖）"),
    ('<path d="M14 6V-9l11 3.5-11 3.5" fill="#A3262E" stroke="#D9B27A" stroke-width="1.2"/>', "三衡風橋風旗"),
    ('<polygon class="star" points="20,-8 22.5,-2.5 28,-2.5 23.5,1 25,7 20,3.5 15,7 16.5,1 12,-2.5 17.5,-2.5"/>', "支線〈星圖借據〉觀測點"),
    ('<path class="cam" d="M8 0L40 -12A34 34 0 0 1 40 12z"/><circle cx="8" cy="0" r="7" fill="#8EB8F0"/>', "概念圖拍攝位置與方向"),
    ('<line x1="0" y1="0" x2="40" y2="0" stroke="#3C4554" stroke-width="12"/>', "外殼承重環（不開放行走）"),
]
for i, (g, s) in enumerate(rows):
    y = 148 + i * 27
    o.append(f'<g transform="translate({LX},{y})">{g}</g>' + t(LX + 56, y + 5, s, "key"))

# concept-art thumbnails
TY = 400
o.append(t(LX, TY, "層主概念圖", "h3"))
try:
    from PIL import Image
    for i, c in enumerate(m["concept_art"]):
        im = Image.open(os.path.join(floor_dir, c["file"])).convert("RGB")
        im.thumbnail((336, 189))
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=70)
        b64 = base64.b64encode(buf.getvalue()).decode()
        x, y = LX + i * 178, TY + 14
        o.append(f'<image x="{x}" y="{y}" width="168" height="94.5" xlink:href="data:image/jpeg;base64,{b64}" href="data:image/jpeg;base64,{b64}"/>')
        o.append(f'<rect class="thumb" x="{x}" y="{y}" width="168" height="94.5" rx="2"/>')
        o.append(f'<circle cx="{x + 14}" cy="{y + 14}" r="10" fill="#8EB8F0"/>' + t(x + 14, y + 19, str(i + 1), "camn", "middle"))
except ImportError:
    o.append(t(LX, TY + 40, "（安裝 Pillow 後重跑可嵌入縮圖）", "note"))
o.append(t(LX, TY + 128, "1 風橋上望觀星台　2 北側高空俯瞰　3 南緣側望甲板與桁架", "note"))

# elevation profile along the main route
prof = ["astral-royal-city", "rivetfire-workshop", "three-balance-wind-bridge", "meridian-observatory",
        "counterweight-shaft-labyrinth", "steel-crown-hall", "east-sky-stairs"]
dist = {(r["from"], r["to"]): r["distance_m"] for r in m["routes"]}
zof = {zid: Z[zid]["floor_z"] for zid in prof}
zof["three-balance-wind-bridge"] = wb["from"]["floor_z"]   # profile point = bridgehead
pts, d = [], 0.0
for i, zid in enumerate(prof):
    if i:
        d += dist[(prof[i - 1], zid)]
    pts.append((d, zof[zid], zid))
total = pts[-1][0]
PX, PY, PW, PH = LX + 40, 610, 480, 270
zmin, zmax = -40, 60
X = lambda v: PX + 16 + v / total * (PW - 32)
Yz = lambda v: PY + PH - (v - zmin) / (zmax - zmin) * PH
o.append(t(LX, 570, "主路高度剖面", "h3"))
o.append(t(LX, 590, "橫軸為沿路距離，縱軸為 floor_z（王城廣場 = 0 m）", "note"))
for v in (-30, 0, 30, 60):
    o.append(f'<line class="grid" x1="{PX}" y1="{f(Yz(v))}" x2="{PX + PW}" y2="{f(Yz(v))}"/>' + t(PX - 8, Yz(v) + 4, f"{v:+d}", "gridt", "end"))
o.append(f'<line class="axis" x1="{PX}" y1="{PY + PH}" x2="{PX + PW}" y2="{PY + PH}"/>')
line = " ".join(f"{f(X(a))},{f(Yz(b))}" for a, b, _ in pts)
o.append(f'<polygon class="pf" points="{f(X(0))},{f(Yz(zmin))} {line} {f(X(total))},{f(Yz(zmin))}"/>')
o.append(f'<polyline class="pl" points="{line}"/>')
lab_z = [lv["floor_z"] for lv in shaft["levels"]]
a6, a7 = pts[4][0], pts[5][0]
dip = [(a6, lab_z[0]), (a6 + (a7 - a6) * .25, lab_z[1]), (a6 + (a7 - a6) * .45, lab_z[2]), (a6 + (a7 - a6) * .8, lab_z[3]), (a7, hall["floor_z"])]
o.append('<polyline class="pdash" points="%s"/>' % " ".join(f"{f(X(a))},{f(Yz(b))}" for a, b in dip))
o.append(t(X(a6 + (a7 - a6) * .45) + 8, Yz(lab_z[2]) + 16, "迷宮 L2–L3 下探", "note"))
hz = Z["hull-maintenance-deck"]["floor_z"]
hx2 = X(pts[1][0] + 300)
o.append(f'<line class="pdash" x1="{f(X(pts[1][0]))}" y1="{f(Yz(pts[1][1]))}" x2="{f(hx2)}" y2="{f(Yz(hz))}"/>')
o.append(t(hx2 + 6, Yz(hz) + 4, "07 檢修層 −30 m", "note"))
for a, b, zid in pts:
    x, y = X(a), Yz(b)
    o.append(f'<circle class="badge" cx="{f(x)}" cy="{f(y)}" r="11"/>' + t(x, y + 4, num[zid], "bn", "middle"))
o.append(t(X(0), PY + PH + 22, "0 m", "gridt", "middle") + t(X(total), PY + PH + 22, f"{total:,.0f} m", "gridt", "middle"))

o.append(t(LX, 1000, "佈局依層主三張概念圖；標 * 為暫定座標。實機 v1 將主路拉直壓縮為約 248 m，", "note"))
o.append(t(LX, 1020, "對照表見 map.yaml 的 demo_mapping。AI 協作草稿，待層主 @Angus20030 審校。", "note"))
o.append("</svg>\n")

open(out, "w", encoding="utf-8").write("\n".join(o))
print("wrote", out)
