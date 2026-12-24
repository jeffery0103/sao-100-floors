#!/usr/bin/env python3
"""Export the Floor 31 blockout contract from the procedural builder (scene2.py, same folder).
The builder uses numpy's PRNG, which JavaScript cannot reproduce, so every random placement is BAKED into the JSON.
Writes two byte-identical files: the source of truth in floors/ and the copy that the static site (docs/) can serve."""
import json, sys, pathlib, numpy as np
ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import scene2 as S                                    # building the scene also fills S.LAYOUT

def rd(v, n=3):
    if isinstance(v, (bool, np.bool_)): return bool(v)
    if isinstance(v, np.ndarray): return rd(v.tolist(), n)
    if isinstance(v, (float, np.floating)): return round(float(v), n)
    if isinstance(v, (int, np.integer)): return int(v)
    if isinstance(v, (list, tuple)): return [rd(x, n) for x in v]
    if isinstance(v, dict): return {k: rd(x, n) for k, x in v.items()}
    return v

allv = np.vstack([c[0] for ch in S.b.m.values() for c in ch])
L = S.LAYOUT; PI = np.pi
sin, cos = np.sin, np.cos
OUT = ROOT / 'floors' / 'floor-031' / 'assets' / 'blockout.json'
SITE = ROOT / 'docs' / 'demos' / 'floor-031' / 'blockout.json'

# ---- Twin-Crest Citadel on its island. Drawn by citadel.js and citadel-island.js; the smaller citadel that scene2.py
# builds on a cliff is hidden by the page. Three wards, one above the other, seen from the town (south) as steps.
def mirror(right): return [[-x, z] for x, z in reversed(right)] + [list(p) for p in right]
LOWER = mirror([(20, -127), (52, -140), (71, -166), (76, -196), (68, -230), (42, -254), (0.01, -263)])
MIDDLE = mirror([(36, -154), (50, -172), (53, -200), (46, -228), (26, -245)])
UPPER = mirror([(32, -172), (37, -190), (37, -222), (26, -236)])
GATE_Z, KEEP_Z, KEEP_Y = -127.0, -216.0, 31.0
LAKE = {'center': [0, -190], 'radii': [107, 100], 'y': -2.0}

def beside(p, q, t, inward, w, d, **k):                # a building whose back is turned to the wall from p to q
    (px, pz), (qx, qz) = p, q; n = np.hypot(qx - px, qz - pz); nx, nz = (qz - pz) / n, -(qx - px) / n
    x, z = px + (qx - px) * t, pz + (qz - pz) * t
    if nx * (0 - x) + nz * (-190 - z) < 0: nx, nz = -nx, -nz
    return dict(x=x + nx * inward, z=z + nz * inward, yaw=float(np.arctan2(nx, nz)), w=w, d=d, **k)

E = [(20, -127), (52, -140), (71, -166), (76, -196), (68, -230)]
W = [(-x, z) for x, z in E]
halls = [
    beside(E[0], E[1], .56, 8.0, 19, 9.5, y=4, h=8.0, room='garrison-hall'),
    beside(W[0], W[1], .56, 8.0, 19, 9.5, y=4, h=8.0, room='barracks'),
    dict(x=-42.4, z=-199.0, yaw=-PI / 2, w=27.0, d=9.6, y=16, h=12.5, room='barracks'),
    dict(x=42.4, z=-192.0, yaw=PI / 2, w=13.0, d=9.6, y=16, h=9.5, room='home'),
    dict(x=42.4, z=-207.5, yaw=PI / 2, w=13.0, d=9.6, y=16, h=11.0, room='home')]
cottages = [beside(S_[i], S_[i + 1], t, 6.9, w, 7.2, y=4)
            for S_ in (E, W) for i, t, w in ((1, .3, 8.2), (1, .68, 9.4), (2, .2, 8.0), (2, .56, 9.3), (2, .9, 7.9), (3, .3, 9.2))]

# ---- the forest: taller and denser the deeper one goes; it reaches the edge of the floor
frng = np.random.default_rng(31177)
MINE_AT = (188, -160)
# The river leaves the lake, crosses the wood and falls over the edge of the floor. Its course runs through the three bridges.
RIVER = {'points': [[70, -138], [88, -120], [104, -106], [113, -90], [121, -80], [130, -69], [146, -58], [160, -41], [172, -34], [188, -26], [206, -6],
                    [232, 6], [256, 28], [272, 35.6], [290, 42], [322, 40], [352, 46]], 'halfWidth': 4.2, 'y': -2.02}
def bridge(id, kind, x, z, dx, dz, length): return dict(id=id, kind=kind, x=x, z=z, yaw=float(np.arctan2(dx, dz)), length=length)
BRIDGES = [bridge('road_bridge', 'stone', 121, -80, .78, -.63, 18.0), bridge('wood_bridge', 'timber', 172, -34, .47, -.88, 14.0),
           bridge('far_bridge', 'timber', 272, 35.6, .38, -.925, 14.0)]
def off_river(x, z):
    a = np.array(RIVER['points'][:-1], float); d = np.array(RIVER['points'][1:], float) - a
    t = np.clip(((np.array([x, z]) - a) * d).sum(1) / (d * d).sum(1), 0, 1)
    return float(np.hypot(*(a + d * t[:, None] - [x, z]).T).min())
def depth(x, z): return float(np.clip((np.hypot(x - 90, z * .55) - 10) / 215, 0, 1))
pines = []
def plant(kind, x, z, s, gap):
    if all((p[1] - x) ** 2 + (p[3] - z) ** 2 > (gap * (.55 + .45 * max(s, p[4]))) ** 2 for p in pines): pines.append([kind, round(float(x), 2), -0.1, round(float(z), 2), round(float(s), 2)])
for k, x, y, z, s in L['pines']:
    if k == 'forest': pines.append([k, x, y, z, round(s * (1 + 1.25 * depth(x, z)), 2)])
def free(x, z):
    lake = np.hypot((x - LAKE['center'][0]) / (LAKE['radii'][0] + 7), (z - LAKE['center'][1]) / (LAKE['radii'][1] + 7)) < 1
    return not lake and np.hypot(x - MINE_AT[0], z - MINE_AT[1]) > 50 and off_river(x, z) > 7 and np.hypot(x, z) < 330
for _ in range(5200):
    x, z = frng.uniform(100, 330), frng.uniform(-205, 150); d = depth(x, z)
    if free(x, z) and frng.random() < .06 + .5 * d: plant('forest', x, z, frng.uniform(.95, 1.5) * (1 + 1.25 * d), 3.4)
for _ in range(2600):                                  # the horizon: west, north and south
    x, z = frng.uniform(-332, 332), frng.uniform(-332, 332); r = np.hypot(x, z)
    if x > 92 and -205 < z < 150: continue
    if r < 150 or not free(x, z) or (-150 < x < -70 and -120 < z < 40) or (abs(x) < 16 and z > 0): continue
    if frng.random() < .05 + .4 * np.clip((r - 170) / 150, 0, 1): plant('outer', x, z, frng.uniform(1.2, 2.5), 5.2)

# ---- 2D map <-> world. The illustration is NOT to scale, so depth (z) is piecewise linear between control points.
VB = 1280 / 1344                                       # map.html draws the 1344x756 image in a 1280x720 viewBox
AXIS_X = 576 * VB                                      # the town/citadel axis in the illustration (arena disc centre: 575.9 px, measured)
AXIS = [('sanctum', KEEP_Z, 102), ('citadel_gate', GATE_Z, 272), ('gate_north', -79, 345), ('arena', 0, 478.7),
        ('fountain', 41, 563), ('gate_south', 79, 648)] # (feature, world z, image y); arena measured, others read by eye
X_MPU = 79.0 / (161.5 * VB)                            # town wall: x = 414 .. 737 px is 158 m

def nearest_house(x, z):
    i = min(range(len(L['houses'])), key=lambda k: (L['houses'][k]['x'] - x) ** 2 + (L['houses'][k]['z'] - z) ** 2)
    return i, [L['houses'][i]['x'], 0, L['houses'][i]['z']]

def lm(id, kind, zh, en, safe, art, world=None, dist=70, **k):
    return dict(id=id, kind=kind, name_zh=zh, name_en=en, safe=safe, art=[round(v, 1) for v in art], world=world, viewDistance=dist, **k)

def shop(id, zh, en, art, near):                       # shops have no bespoke model yet: bound to the nearest baked house
    i, w = nearest_house(*near)
    return lm(id, 'pin', zh, en, True, art, w, 42, house=i)

markers = [
    lm('teleport-plaza', 'waypoint', '轉移門廣場', 'Teleport Gate Plaza', True, (AXIS_X, 563 * VB), [S.FX, 0, S.FZ_], 60),
    shop('greystone-inn', '灰石旅宿', 'Greystone Inn', (604, 544), (31, 24)),          # ring0 house closest to the plaza (z=23, highest z in ring0) -> README: "next to the Teleport Gate Plaza"
    lm('central-arena', 'pin', '中央演武場', 'Central Arena', True, (AXIS_X, 478.7 * VB), [0, 0, 0], 75),
    shop('twin-scales', '雙秤雜貨鋪', 'Twin-Scales Sundries', (642, 454), (38, -17)),  # ring0 house 3: between the smithy and the forest/gate side, matches the README ASCII order (gate -> sundries -> smithy)
    shop('black-iron-smithy', '黑鐵鑄兵坊', 'Black-Iron Smithy', (642, 392), (41, -8)),  # ring0 house 2: sits almost exactly due east of the arena (z≈0) -> README: "east side of the Central Arena"
    lm('slum-alley', 'pin', '貧民窟暗巷', 'Slum Alley', True, (372, 372), [-105, 0, -40], 95),
    lm('black-market', 'domain', '地下暗影黑市', 'Shadow Black Market', False, (358, 292), [-94.7, 0, -53.9], 24, note='world = the drain house in the slum; the market is a room of its own in interiors.js'),
    lm('citadel-drawbridge', 'pin', '雙徽要塞：正門吊橋', 'Citadel Drawbridge', True, (AXIS_X, 308 * VB), [0, 3, -112], 60),
    lm('trap-corridor', 'pin', '雙徽要塞：機關走廊', 'Trap Corridor', False, (AXIS_X, 195 * VB), [0, 16, -168], 48, note='world = its door in the wall of the upper ward; the corridor is a room of its own in trap-corridor.js'),
    lm('boss-sanctum', 'domain', '雙徽殿堂（Boss 房）', 'Twin-Crest Sanctum', False, (AXIS_X, 102 * VB), [0, 40, KEEP_Z], 105),
    lm('forest-entrance', 'pin', '深林入口', 'Forest Entrance', False, (758, 454), [104, 0, 0], 70),
    lm('black-mist-forest', 'pin', '黑霧深林', 'Black Mist Forest', False, (848, 492), [155, 0, -30], 120),
    lm('mithril-valley', 'pin', '秘銀礦谷', 'Mithril Mine Valley', False, (850, 232), [MINE_AT[0], 0, MINE_AT[1]], 75),
    lm('east-gate', 'pin', '灰石鎮東門', 'East Gate', True, (704, 466), [80, 0, 0], 45),
    lm('west-gate', 'pin', '灰石鎮西門', 'West Gate', True, (414 * VB, 485 * VB), [-80, 0, 0], 45),
    lm('north-gate', 'pin', '灰石鎮北門', 'North Gate', True, (AXIS_X, 345 * VB), [0, 0, -80], 45),
    lm('garrison-hall', 'pin', '駐軍大廳', 'Garrison Hall', True, (632, 196), [halls[0]['x'], 4, halls[0]['z']], 45, note='exterior = the hall east of the citadel gate; the inside is a room of its own in interiors.js'),
]
# How the places hang together (README of the floor, plus the west gate of the map illustration). Read through links.js.
# Both ends are markers; a lock holds from -> to only. `via` = town gate passed on foot, `at` = where a door stands.
def link(a, b, kind='walk', **k): return dict(id=f'link_{a}_{b}', **{'from': a}, to=b, kind=kind, **k)

links = [
    link('greystone-inn', 'teleport-plaza'),
    link('teleport-plaza', 'central-arena'),
    link('central-arena', 'north-gate'),
    link('north-gate', 'citadel-drawbridge', via='gate_north'),
    link('citadel-drawbridge', 'trap-corridor', 'door', at=[0, 16, -171.6]),
    link('citadel-drawbridge', 'garrison-hall', 'door', at=[halls[0]['x'], 4, halls[0]['z']]),
    link('trap-corridor', 'boss-sanctum', 'door', at=[0, KEEP_Y, -197.6]),
    link('central-arena', 'west-gate'),
    link('west-gate', 'slum-alley', via='gate_west'),
    link('slum-alley', 'black-market', 'door', at=[-94.7, 0, -53.9],   # environment.yaml, black_market_and_karma
         lock={'anyOf': [{'karmaMax': -20}, {'flag': 'flag_f031_trial_dirty_win'}],
               'hint_zh': '守衛攔住了你：需要善惡值 ≤ -20，或以下三濫手段贏得試劍會。',
               'hint_en': 'The guard bars the way: karma of -20 or lower, or a dirty win in the arena trial.'}),
    link('black-market', 'boss-sanctum', 'tunnel', room='sluice-tunnel',   # quest-blackmarket-smuggle-tunnel.md: both endings leave the sluice open
         lock={'anyOf': [{'flag': 'flag_f031_bm_tunnel_breached'}, {'flag': 'flag_f031_bm_hostage_hint_leaked'}],
               'hint_zh': '暗道的水閘仍然關著：需要完成《排水道深處的暗門鑰匙》。',
               'hint_en': 'The sluice in the tunnel is still shut: finish the tunnel quest first.'}),
    link('central-arena', 'black-iron-smithy'),
    link('black-iron-smithy', 'twin-scales'),
    link('twin-scales', 'east-gate'),
    link('central-arena', 'east-gate'),
    link('east-gate', 'forest-entrance', via='gate_east'),
    link('forest-entrance', 'black-mist-forest'),
    link('black-mist-forest', 'mithril-valley'),
]
PILLAR_R = 20.0                                        # boss.md: the four black pillars stand at the hall's edge

data = {
    '$schema': './blockout.schema.json',
    'version': '1.5.0', 'floor': 31, 'zoneId': 'floor-031-greystone-twin-crest', 'units': 'm',
    'axes': {'up': '+Y', 'north': '-Z', 'south': '+Z', 'east': '+X', 'modelFront': '+Z'},
    'origin': 'arena centre, ground level (y = 0 is the cobble deck top)',
    'generator': {'builder': 'floors/floor-031/tools/scene2.py', 'seed': 42, 'ai_assisted': True, 'human_reviewed': False,
                  'note': 'numpy PRNG placements are baked into this file; runtime code must read them, never re-roll'},
    'worldBounds': {'min': [-350.0, -80.0, -350.0], 'max': [350.0, 110.0, 350.0]},
    'map': {
        'image': 'floor-031.webp', 'imageSize': [1344, 756], 'viewBox': [0, 0, 1280, 720],
        'calibration': {'type': 'axis-piecewise', 'originX': round(AXIS_X, 2), 'metersPerUnitX': round(X_MPU, 4), 'confidence': 'approximate',
                        'zPoints': [{'feature': f, 'z': z, 'y': round(y * VB, 2)} for f, z, y in AXIS],
                        'notes': 'Lore/tactical view only. The illustration compresses and stretches depth; never measure gameplay distances from it.'},
        'markers': markers},
    'links': links,
    'view3d': {'overview': {'target': [6, 14, -96], 'radius': 205, 'direction': [0.62, 0.62, 1]}, 'fogReferenceDistance': 260},
    'deck': {'shape': 'octagon', 'apothem': 80.0, 'topY': 0.0, 'thickness': 0.6, 'apronRadius': 338.0, 'apronTopY': -0.1},
    'town': {
        'wall': {'shape': 'octagon', 'apothem': S.AP, 'thickness': S.WT, 'baseY': S.WB, 'height': S.WHT,
                 'vertices': rd([list(v) for v in S.V8]), 'vertexTowerRadius': 5.23, 'towers': L['wallTowers']},
        # drawn by east-gate.js; the west and east gates are on the map illustration, not in scene2.py
        'gates': [{'id': 'gate_north', 'center': [0, -79.0], 'openingHalfWidth': 2.7, 'archRadius': 2.7},
                  {'id': 'gate_south', 'center': [0, 79.0], 'openingHalfWidth': 2.7, 'archRadius': 2.7,
                   'forecourt': {'shape': 'semicircle', 'radius': 15.0, 'centerZ': 80.0}},
                  {'id': 'gate_east', 'center': [79.0, 0], 'openingHalfWidth': 2.7, 'archRadius': 2.7},
                  {'id': 'gate_west', 'center': [-79.0, 0], 'openingHalfWidth': 2.7, 'archRadius': 2.7}],
        'rings': [{'index': 0, 'radius': 42.0, 'detail': 2}, {'index': 1, 'radius': 53.5, 'detail': 1}, {'index': 2, 'radius': 65.0, 'detail': 0}],
        'streets': {'anglesRad': rd([k * PI / 4 for k in range(8)], 4), 'halfWidth': 3.2, 'reference': 'angle 0 = south, counter-clockwise toward east'},
        'plaza': {'innerRing': [22.3, 23.4], 'outerRing': [39.2, 39.9], 'spokes': 12},
        'fountain': {'id': 'fountain', 'center': [S.FX, S.FZ_], 'rimRadius': 3.5},
        'market': {'id': 'arrivals_market', **S.MARKET},
        'houses': L['houses'], 'people': L['people']},
    'arena': {'id': 'arena', 'center': [0, 0], 'floorY': S.FL, 'floorRadius': 11.2, 'podiumRadius': [10.9, 11.6],
              'tiers': {'count': 6, 'rise': 0.36, 'depth': 1.5, 'innerRadius': 11.6}, 'outerWallRadius': [20.6, 21.3],
              'northTunnel': {'halfWidth': 1.9, 'z': [-10.8, -21.5]}, 'southOpening': {'halfAngle': 0.64, 'stairHalfWidth': 1.3},
              'braziers': [{'id': 'brazier_0', 'pos': [-1.82, 11.2]}, {'id': 'brazier_1', 'pos': [1.82, 11.2]}]},
    'cliff': {'plateauY': 28.0, 'ramp': {'id': 'ramp_bridge', 'from': [0, 0, -88.0], 'to': [0, 4.0, -122.5], 'halfWidth': 4.0,
              'drawbridge': {'from': -112.5, 'to': -122.5}}, 'note': 'the bridge from the north gate over the lake to the citadel'},
    'citadel': {'outline': LOWER, 'wallHeight': 7.0, 'wallThickness': 2.2, 'baseY': 4.0,
                'wards': [{'name': 'lower', 'y': 4, 'outline': LOWER}, {'name': 'middle', 'y': 16, 'outline': MIDDLE}, {'name': 'upper', 'y': 28, 'outline': UPPER}],
                'naturalFrom': -212.0, 'lake': LAKE, 'pool': {'center': [0, -180.5], 'halfWidth': 9.0, 'halfDepth': 4.2, 'y': 28.32},
                'gate': {'id': 'citadel_gate', 'center': [0, GATE_Z], 'towerOffsetX': 8.0, 'archRadius': 2.7},
                'towers': [p for p in LOWER if abs(p[0]) > 25], 'towerRadius': 3.5, 'halls': halls, 'houses': cottages,
                'sanctumExterior': {'center': [0, KEEP_Z], 'drumRadius': 17.0, 'baseY': KEEP_Y, 'domeTopY': 66.0, 'finialTopY': 102.0,
                                    'note': 'visual shell only (34 m); the 48 m playable interior is the combat frame below'}},
    'slum': {'id': 'slum', 'center': [-105.0, -40.0], 'slab': {'center': [-103.5, -43.0], 'size': [47.0, 118.0]}, 'marketEntrance': {'id': 'black_market_gate', 'x': -94.7, 'z': -53.9, 'yaw': 0.88},
             'houses': L['slum']},
    'forest': {'id': 'mistwood', 'center': [155.0, -30.0], 'river': RIVER, 'bridges': BRIDGES, 'pines': pines, 'fields': ['kind', 'x', 'y', 'z', 'scale']},
    'anchors': {
        'playerSpawn': {'id': 'playerSpawn', 'frame': 'world', 'pos': [0, 0, 50.0], 'facing': 'north', 'provisional': True},
        'bridgeApproach': {'id': 'bridgeApproach', 'frame': 'world', 'ref': 'ramp_bridge', 'at': 'from'},
        'sanctumCenter': {'id': 'sanctumCenter', 'frame': 'world', 'pos': [0, KEEP_Y, KEEP_Z]}},
    'combat': {
        'frame': 'local', 'origin': 'sanctum floor centre', 'worldCenter': [0, KEEP_Y, KEEP_Z],
        'diameter': 48.0, 'clearance': 18.0, 'floorY': 0.0, 'source': 'floors/floor-031/environment.yaml -> twin-crest-sanctum (48 m, >=18 m)',
        'anchors': {'playerSpawn': {'id': 'combat_playerSpawn', 'pos': [0, 0, 20.0], 'provisional': True}, 'bossSpawn': {'id': 'bossSpawn', 'pos': [0, 0, 0]}},
        'camera': {'maxRadius': 23.0, 'minY': 1.0, 'maxY': 16.0},
        'pillars': [{'id': f'pillar_{k}', 'pos': rd([PILLAR_R * sin(PI / 4 + k * PI / 2), PILLAR_R * cos(PI / 4 + k * PI / 2)], 3), 'triggerRadius': 12.0} for k in range(4)],
        'pillarsNote': 'Finalized by floor keeper review: 20 m radius, 45-degree diagonal placement, 12 m trigger radius per boss.md\'s four pillars at the hall edge with the boss at the centre.'},
    'colliders': (
        [{'id': f'col_pillar_{k}', 'frame': 'combat', 'ref': f'pillar_{k}', 'shape': 'cylinder', 'radius': 1.2, 'height': 14.0, 'layer': 'static'} for k in range(4)]
        + [{'id': 'col_sanctum_wall', 'frame': 'combat', 'shape': 'ring_inner', 'radius': 24.0, 'height': 18.0, 'thickness': 1.0, 'layer': 'static'},
           {'id': 'col_town_wall', 'frame': 'world', 'shape': 'polygon_extrude', 'pointsRef': 'town.wall.vertices', 'closed': True, 'thickness': S.WT, 'height': S.WHT, 'layer': 'static'},
           {'id': 'col_citadel_wall', 'frame': 'world', 'shape': 'polygon_extrude', 'pointsRef': 'citadel.outline', 'closed': False, 'thickness': 2.2, 'height': 7.0, 'layer': 'static'}]),
}
text = json.dumps(rd(data), ensure_ascii=False, separators=(',', ':')) + '\n'
for f in (OUT, SITE):
    f.parent.mkdir(parents=True, exist_ok=True); f.write_text(text, encoding='utf-8', newline='\n')
print('wrote', len(text.encode()), 'bytes x2 | houses', len(L['houses']), 'slum', len(L['slum']), 'pines', len(pines), 'markers', len(markers))
