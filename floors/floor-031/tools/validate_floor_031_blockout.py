#!/usr/bin/env python3
"""Validate Floor 31 blockout.json and (optionally) exported .glb files. Stdlib only.
usage: validate_floor_031_blockout.py [--blockout PATH] [--glb PATH ...] [--pillars N]
With no arguments it checks the committed contract, its site copy and the committed model.
Exit code 1 on any error. Warnings never fail the build."""
import argparse, json, math, struct, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[3]
DEFAULT = ROOT / 'floors' / 'floor-031' / 'assets' / 'blockout.json'
SITE = ROOT / 'docs' / 'demos' / 'floor-031' / 'blockout.json'          # the copy the static site serves
PEOPLE_KINDS = {'townswoman', 'traveller', 'merchant', 'ranger'}
VILLAGERS = ROOT / 'docs' / 'demos' / 'floor-031' / 'models' / 'villagers'
MODEL = ROOT / 'docs' / 'demos' / 'floor-031' / 'models' / 'greystone_village_twin_crest_citadel.glb'
MAX_GLB_BYTES = 3 * 1024 * 1024                                          # same redline as scripts/validate_demos.py
ALLOWED_EXT = {'EXT_texture_webp', 'KHR_texture_basisu', 'EXT_meshopt_compression', 'KHR_mesh_quantization', 'KHR_texture_transform'}   # what world-engine.js can load
errors, warns = [], []
def err(m): errors.append(m)
def warn(m): warns.append(m)

def walk(o, path='$'):
    if isinstance(o, dict):
        for k, v in o.items(): yield from walk(v, f'{path}.{k}')
    elif isinstance(o, list):
        for i, v in enumerate(o): yield from walk(v, f'{path}[{i}]')
    else: yield path, o

def collect_ids(o, out, path='$'):
    if isinstance(o, dict):
        if isinstance(o.get('id'), str): out.setdefault(o['id'], []).append(path)
        for k, v in o.items(): collect_ids(v, out, f'{path}.{k}')
    elif isinstance(o, list):
        for i, v in enumerate(o): collect_ids(v, out, f'{path}[{i}]')

def entity_xz(ids_idx, e, depth=0):
    """resolve an entity/anchor/marker to a world (x, z); follows ref/at"""
    if depth > 4: raise ValueError('ref loop')
    if 'ref' in e:
        base = ids_idx[e['ref']]
        if 'at' in e: base = {'pos': base[e['at']]}
        return entity_xz(ids_idx, base, depth + 1)
    for k in ('pos', 'center', 'from', 'world'):
        if k in e:
            v = e[k]; return (v[0], v[2]) if len(v) == 3 else (v[0], v[1])
    raise ValueError('no position')

def dig(d, dotted):
    for k in dotted.split('.'): d = d[k]
    return d

def check_blockout(d, n_pillars):
    for k in ('version', 'floor', 'units', 'axes', 'worldBounds', 'map', 'town', 'arena', 'cliff', 'citadel', 'anchors', 'combat', 'colliders', 'links'):
        if k not in d: err(f'missing top-level key "{k}"')
    if errors: return
    if d['units'] != 'm': err('units must be "m"')
    if d['axes'].get('north') != '-Z' or d['axes'].get('modelFront') != '+Z': err('axes must be north=-Z, modelFront=+Z')
    for p, v in walk(d):
        if isinstance(v, float) and not math.isfinite(v): err(f'non-finite number at {p}')
    ids = {}; collect_ids(d, ids)
    for i, paths in ids.items():
        if len(paths) > 1: err(f'duplicate id "{i}" at {paths}')
    idx = {}
    def index_entities(o):
        if isinstance(o, dict):
            if isinstance(o.get('id'), str): idx[o['id']] = o
            for v in o.values(): index_entities(v)
        elif isinstance(o, list):
            for v in o: index_entities(v)
    index_entities(d)
    # required anchors / ids
    need = ['playerSpawn', 'bridgeApproach', 'sanctumCenter']
    for a in need:
        if a not in d['anchors']: err(f'anchors.{a} missing')
    for name, an in d['anchors'].items():
        if 'ref' in an and an['ref'] not in idx: err(f'anchors.{name}: ref "{an["ref"]}" not found')
        elif 'ref' in an or 'pos' in an:
            try: entity_xz(idx, an)
            except Exception as e_: err(f'anchors.{name}: cannot resolve ({e_})')
    for a in ('playerSpawn', 'bossSpawn'):
        if a not in d['combat']['anchors']: err(f'combat.anchors.{a} missing')
    pil = d['combat']['pillars']; pid = {p['id'] for p in pil}
    for k in range(n_pillars):
        if f'pillar_{k}' not in pid: err(f'pillar_{k} missing (expected {n_pillars} pillars)')
    # world bounds
    wb = d['worldBounds']; lo, hi = wb['min'], wb['max']
    if not all(l < h for l, h in zip(lo, hi)): err('worldBounds min must be < max')
    def inside(x, z, tag):
        if not (lo[0] <= x <= hi[0] and lo[2] <= z <= hi[2]): err(f'{tag} outside worldBounds: ({x}, {z})')
    for h in d['town']['houses']:
        inside(h['x'], h['z'], 'town house')
        if not (3 <= h['w'] <= 15 and 3 <= h['d'] <= 15): err(f'implausible house size {h}')
        r = math.hypot(h['x'], h['z'])
        if r > d['town']['wall']['apothem'] - d['town']['wall']['thickness']: err(f'house outside town wall: {h}')
    for p in d['town'].get('people', []):
        inside(p['x'], p['z'], 'person')
        if p['kind'] not in PEOPLE_KINDS: err(f'unknown person kind {p["kind"]}')
        if not (VILLAGERS / f'{p["kind"]}.glb').is_file(): err(f'missing model villagers/{p["kind"]}.glb')
    for h in d['slum']['houses']: inside(h['x'], h['z'], 'slum house')
    for p in d['forest']['pines']: inside(p[1], p[3], 'pine')
    # town geometry sanity
    ap = d['town']['wall']['apothem']
    for v in d['town']['wall']['vertices']:
        if abs(math.hypot(*v) - ap / math.cos(math.pi / 8)) > 0.05: err(f'wall vertex not on octagon: {v}')
    if d['deck']['apothem'] < ap: err('deck must extend at least to the wall apothem')
    # combat slice (spec: 48 m diameter, >= 18 m clearance)
    c = d['combat']
    if c['diameter'] < 48: err('combat.diameter < 48 m (environment.yaml spec)')
    if c['clearance'] < 18: err('combat.clearance < 18 m (environment.yaml spec)')
    R = c['diameter'] / 2
    for p in pil:
        if math.hypot(*p['pos']) > R - 1.5: err(f'{p["id"]} too close to / outside sanctum wall')
    for name, a in c['anchors'].items():
        if math.hypot(a['pos'][0], a['pos'][2]) > R - 1.0: err(f'combat anchor {name} outside sanctum')
    if not (0 < c['camera']['maxRadius'] < R): err('combat.camera.maxRadius must be inside the sanctum')
    if any(p.get('provisional') for p in pil): warn('pillar radius/angles are still marked provisional (boss.md fixes only the count and edge placement)')
    # colliders must resolve
    for col in d['colliders']:
        if col['frame'] not in ('world', 'combat'): err(f'{col["id"]}: bad frame')
        if 'ref' in col and col['ref'] not in ids: err(f'{col["id"]}: ref "{col["ref"]}" not found')
        if 'pointsRef' in col:
            try: dig(d, col['pointsRef'])
            except Exception: err(f'{col["id"]}: pointsRef "{col["pointsRef"]}" not found')
        if col['shape'] == 'cylinder' and not (col.get('radius', 0) > 0 and col.get('height', 0) > 0): err(f'{col["id"]}: cylinder needs radius+height')
    for k in range(n_pillars):
        if not any(col.get('ref') == f'pillar_{k}' for col in d['colliders']): err(f'no collider references pillar_{k}')
    # map: aspect, calibration, markers
    m = d['map']; w, h = m['imageSize']; vb = m['viewBox']
    if abs(vb[2] / vb[3] - w / h) > 0.005: err(f'viewBox aspect {vb[2]/vb[3]:.4f} != image aspect {w/h:.4f}')
    cal = m['calibration']; zp = cal.get('zPoints', [])
    if not cal.get('metersPerUnitX', 0) > 0: err('calibration.metersPerUnitX must be > 0')
    if len(zp) < 2 or any(b['z'] <= a['z'] or b['y'] <= a['y'] for a, b in zip(zp, zp[1:])): err('calibration.zPoints must be 2+ points, increasing in z and y'); return
    def project(x, z):
        i = 0
        while i < len(zp) - 2 and z > zp[i + 1]['z']: i += 1
        a, b = zp[i], zp[i + 1]
        return cal['originX'] + x / cal['metersPerUnitX'], a['y'] + (z - a['z']) / (b['z'] - a['z']) * (b['y'] - a['y'])
    for mk in m['markers']:
        ax, ay = mk['art']
        if not (vb[0] <= ax <= vb[0] + vb[2] and vb[1] <= ay <= vb[1] + vb[3]): err(f'marker {mk["id"]}: art position outside the viewBox')
        if mk['world'] is None: warn(f'marker {mk["id"]} has no 3D position ({mk.get("note", "not modelled")})'); continue
        x, _, z = mk['world']; inside(x, z, f'marker {mk["id"]}')
        if 'house' in mk:
            h = d['town']['houses'][mk['house']]
            if math.hypot(h['x'] - x, h['z'] - z) > 0.01: err(f'marker {mk["id"]}: world does not match town.houses[{mk["house"]}]')
        px, py = project(x, z)
        if math.hypot(px - ax, py - ay) > 90: warn(f'marker {mk["id"]}: drawn {math.hypot(px - ax, py - ay):.0f} map units from its projected 3D position')

    check_links(d, idx, inside)

def check_links(d, idx, inside):
    places = {mk['id'] for mk in d['map']['markers']}; joined = {}
    lore = '\n'.join(p.read_text(encoding='utf-8') for p in (ROOT / 'floors' / 'floor-031').rglob('*') if p.suffix in ('.md', '.yaml') and 'tools' not in p.parts)
    for l in d['links']:
        ends = [l['from'], l['to']]
        for e in ends:
            if e not in places: err(f'{l["id"]}: no marker "{e}"')
        joined.setdefault(ends[0], set()).add(ends[1]); joined.setdefault(ends[1], set()).add(ends[0])
        if l['kind'] not in ('walk', 'door', 'tunnel'): err(f'{l["id"]}: unknown kind "{l["kind"]}"')
        if l['kind'] == 'door' and 'at' not in l: err(f'{l["id"]}: a door needs "at"')
        if 'at' in l: inside(l['at'][0], l['at'][2], l['id'])
        if 'via' in l and l['via'] not in idx: err(f'{l["id"]}: gate "{l["via"]}" not found')
        for c in l.get('lock', {}).get('anyOf', []):
            if 'flag' in c and c['flag'] not in lore: err(f'{l["id"]}: flag "{c["flag"]}" is not in the floor\'s own documents')
            if not ('flag' in c or 'karmaMax' in c): err(f'{l["id"]}: a lock condition needs karmaMax or flag')
    seen, queue = set(), ['teleport-plaza']
    while queue:
        p = queue.pop()
        if p in seen: continue
        seen.add(p); queue += joined.get(p, ())
    for p in sorted(places - seen): err(f'marker {p}: no link leads there from teleport-plaza')

def check_glb(path, wb=None):
    tag = pathlib.Path(path).name
    raw = open(path, 'rb').read()
    if len(raw) > MAX_GLB_BYTES: err(f'{tag}: {len(raw) / 1048576:.2f} MB is over the 3 MB limit (compress with Meshopt)')
    magic, ver, total = struct.unpack('<4sII', raw[:12])
    if magic != b'glTF' or ver != 2 or total != len(raw): err(f'{tag}: bad GLB header/length'); return
    jl, jt = struct.unpack('<I4s', raw[12:20]); j = json.loads(raw[20:20 + jl]); off = 20 + jl
    bl, bt = struct.unpack('<I4s', raw[off:off + 8]); bo = off + 8
    if jt != b'JSON' or bt != b'BIN\x00': err(f'{tag}: bad chunk types'); return
    acc, bvs = j['accessors'], j['bufferViews']
    refs = []
    for mi, mesh in enumerate(j['meshes']):
        for q in mesh['primitives']:
            refs += list(q['attributes'].values()) + ([q['indices']] if 'indices' in q else [])
            if q['material'] >= len(j['materials']): err(f'{tag}: bad material index')
    bad = [r for r in refs if not 0 <= r < len(acc)]
    if bad: err(f'{tag}: accessor index out of range: {bad}'); return
    gaps = sorted(set(range(len(acc))) - set(refs)); dup = len(refs) - len(set(refs))
    if gaps: err(f'{tag}: accessors never referenced (gap/orphan): {gaps}')
    if dup: err(f'{tag}: accessor referenced more than once ({dup})')
    sizes = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}; cs = {5121: 1, 5123: 2, 5125: 4, 5126: 4}
    norm = {5120: 127, 5121: 255, 5122: 32767, 5123: 65535}; cs.update({5120: 1, 5122: 2})
    for i, a in enumerate(acc):
        bv = bvs[a['bufferView']]; size = sizes[a['type']] * cs[a['componentType']]; stride = bv.get('byteStride', size)
        if a.get('byteOffset', 0) + stride * (a['count'] - 1) + size > bv['byteLength']: err(f'{tag}: accessor {i} overruns its bufferView')
        mo = bv.get('extensions', {}).get('EXT_meshopt_compression')          # compressed views point at real bytes here
        src = mo or bv
        if j['buffers'][src['buffer']].get('extensions'): err(f'{tag}: accessor {i} reads the meshopt fallback buffer')
        elif src.get('byteOffset', 0) + src['byteLength'] > bl: err(f'{tag}: accessor {i} data overruns the buffer')
        if mo and mo['count'] * mo['byteStride'] != bv['byteLength']: err(f'{tag}: accessor {i} meshopt count/stride mismatch')
        if a.get('byteOffset', 0) % cs[a['componentType']]: err(f'{tag}: accessor {i} misaligned')
    # world transform per mesh (this asset only uses translation + scale)
    xf = {}
    def visit(ni, t, sc):
        nd = j['nodes'][ni]
        if 'matrix' in nd or 'rotation' in nd: warn(f'{tag}: node {ni} is rotated; bounds check skips it'); return
        s2, t2 = nd.get('scale', [1, 1, 1]), nd.get('translation', [0, 0, 0])
        t = [t[k] + sc[k] * t2[k] for k in range(3)]; sc = [sc[k] * s2[k] for k in range(3)]
        if 'mesh' in nd: xf[nd['mesh']] = (t, sc)
        for c in nd.get('children', []): visit(c, t, sc)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: visit(r, [0, 0, 0], [1, 1, 1])
    for mi, mesh in enumerate(j['meshes']):
        for q in mesh['primitives']:
            n = acc[q['attributes']['POSITION']]['count']
            for k, a in q['attributes'].items():
                if acc[a]['count'] != n: err(f'{tag}: attribute {k} count != POSITION count')
            if 'indices' in q:
                ia = acc[q['indices']]; bv = bvs[ia['bufferView']]
                if 'extensions' not in bv:                                    # compressed indices need a decoder: the browser test covers them
                    dt = '<%d%s' % (ia['count'], 'H' if ia['componentType'] == 5123 else 'I')
                    mx = max(struct.unpack_from(dt, raw, bo + bv['byteOffset'] + ia.get('byteOffset', 0)))
                    if mx >= n: err(f'{tag}: index {mx} >= vertex count {n}')
                if ia['componentType'] == 5123 and n > 65535: err(f'{tag}: uint16 indices with >65535 vertices')
            pa = acc[q['attributes']['POSITION']]
            if 'min' not in pa or 'max' not in pa: err(f'{tag}: POSITION lacks min/max')
            elif wb and mi in xf:
                t, sc = xf[mi]; q_ = norm.get(pa['componentType'], 1) if pa.get('normalized') else 1
                lo_, hi_ = ([t[k] + sc[k] * v[k] / q_ for k in range(3)] for v in (pa['min'], pa['max']))
                if any(a < l - 0.05 for a, l in zip(lo_, wb['min'])) or any(a > h + 0.05 for a, h in zip(hi_, wb['max'])):
                    err(f'{tag}: {j["materials"][q["material"]]["name"]} bounds exceed blockout worldBounds')
    used, req = set(j.get('extensionsUsed', [])), set(j.get('extensionsRequired', []))
    if not req <= used: err(f'{tag}: extensionsRequired not listed in extensionsUsed')
    for e in used | req:
        if e not in ALLOWED_EXT: err(f'{tag}: extension {e} not supported by the viewer loader')
    for t in j.get('textures', []):
        if 'source' not in t and not req: err(f'{tag}: texture without source but extension not required (invalid)')
    for m in j['materials']:
        pb = m['pbrMetallicRoughness']
        if 'metallicRoughnessTexture' in pb and pb.get('metallicFactor', 1) == 1.0 and m['name'] not in ('iron', 'steel'):
            warn(f'{tag}: {m["name"]} has metallicFactor 1.0 with an ORM texture (lossy compression can leak metallic)')
    names = [n.get('name') for n in j['nodes']]
    for need in ('Diorama_Opaque', 'Smoke'):
        if need not in names: err(f'{tag}: node {need} missing (the viewer relies on it)')
    if 'Smoke' in names:
        sm = [m for m in j['materials'] if m['name'] == 'smoke']
        if not sm: err(f'{tag}: no material named smoke (weather opacity would stop working)')
        elif (sm[0].get('alphaMode') != 'BLEND'): err(f'{tag}: smoke must be alphaMode BLEND')
    print(f'  {tag}: {len(acc)} accessors, nodes {names}, extensions used={sorted(used)} required={sorted(req) or "none"}')

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--blockout', default=str(DEFAULT)); ap.add_argument('--glb', nargs='*', default=[]); ap.add_argument('--pillars', type=int, default=4)
    a = ap.parse_args()
    d = json.load(open(a.blockout, encoding='utf-8'))
    print('blockout:', a.blockout, '| version', d.get('version'))
    check_blockout(d, a.pillars)
    if a.blockout == str(DEFAULT):
        if not SITE.exists() or SITE.read_bytes() != DEFAULT.read_bytes(): err('docs/demos/floor-031/blockout.json differs from floors/floor-031/assets/blockout.json (run export_blockout.py)')
        if not a.glb: a.glb = [str(MODEL)]
    for g in a.glb:
        try: check_glb(g, d.get('worldBounds'))
        except Exception as e_: err(f'{pathlib.Path(g).name}: validator could not parse file ({type(e_).__name__}: {e_})')
    for w in warns: print('WARN ', w)
    for e in errors: print('ERROR', e)
    print('RESULT:', 'FAIL (%d errors)' % len(errors) if errors else 'PASS', '| %d warnings' % len(warns))
    sys.exit(1 if errors else 0)
