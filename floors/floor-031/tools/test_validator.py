import json, struct, subprocess, sys, tempfile, pathlib, shutil
ROOT = pathlib.Path(__file__).resolve().parents[3]
VAL = ROOT / 'floors/floor-031/tools/validate_floor_031_blockout.py'
BLOCK = ROOT / 'floors/floor-031/assets/blockout.json'
GLBS = [ROOT / 'docs/demos/floor-031/models/greystone_village_twin_crest_citadel.glb']
tmp = pathlib.Path(tempfile.mkdtemp())

def run(*a):
    r = subprocess.run([sys.executable, str(VAL), *map(str, a)], capture_output=True, text=True); return r.returncode, r.stdout

def edit_json(mut):
    d = json.loads(BLOCK.read_text(encoding='utf-8')); mut(d); p = tmp / 'b.json'; p.write_text(json.dumps(d), encoding='utf-8'); return p

def edit_glb(src, mut):
    raw = src.read_bytes(); jl, _ = struct.unpack('<I4s', raw[12:20]); j = json.loads(raw[20:20 + jl]); rest = raw[20 + jl:]
    mut(j); js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    out = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<I4s', len(js), b'JSON') + js + rest
    p = tmp / 'm.glb'; p.write_bytes(out); return p

fails = 0
def expect(name, code, out, want_fail, needle=None):
    global fails
    ok = (code != 0) == want_fail and (needle is None or needle in out)
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'\n{out}')); fails += (not ok)

c, o = run(); expect('real blockout passes', c, o, False)
c, o = run('--glb', *GLBS); expect('real GLB passes', c, o, False)
big = tmp / 'big.glb'; raw = GLBS[0].read_bytes(); big.write_bytes(raw + bytes(3 * 1024 * 1024)); c, o = run('--glb', big); expect('GLB over 3 MB is rejected', c, o, True, 'over the 3 MB limit')
c, o = run('--blockout', edit_json(lambda d: d['combat']['pillars'].pop())); expect('missing pillar_3 is rejected', c, o, True, 'pillar_3 missing')
c, o = run('--blockout', edit_json(lambda d: d['colliders'][0].update(ref='pillar_9'))); expect('dangling collider ref is rejected', c, o, True, 'not found')
c, o = run('--blockout', edit_json(lambda d: next(m for m in d['map']['markers'] if 'house' in m).update(world=[0, 0, 0]))); expect('shop marker that drifts from its house is rejected', c, o, True, 'does not match town.houses')
c, o = run('--blockout', edit_json(lambda d: d['map'].update(viewBox=[0, 0, 1000, 1000]))); expect('viewBox/image aspect mismatch is rejected', c, o, True, 'aspect')
c, o = run('--blockout', edit_json(lambda d: d['town']['houses'][0].update(x=999))); expect('house outside worldBounds is rejected', c, o, True, 'outside worldBounds')
c, o = run('--blockout', edit_json(lambda d: d['combat'].update(diameter=31))); expect('sanctum smaller than the 48 m spec is rejected', c, o, True, '48 m')
c, o = run('--blockout', edit_json(lambda d: d['links'][0].update(to='nowhere'))); expect('link to an unknown place is rejected', c, o, True, 'no marker')
c, o = run('--blockout', edit_json(lambda d: d.update(links=[l for l in d['links'] if l['to'] != 'mithril-valley']))); expect('place that no link reaches is rejected', c, o, True, 'mithril-valley: no link')
c, o = run('--blockout', edit_json(lambda d: next(l for l in d['links'] if 'lock' in l)['lock']['anyOf'].append({'flag': 'flag_f031_typo'}))); expect('lock with a flag the lore does not know is rejected', c, o, True, 'flag_f031_typo')
def gap(j):   # the exact failure the review described: a primitive referencing accessors that do not exist
    sm = j['meshes'][1]['primitives'][0]; sm['attributes']['POSITION'] = len(j['accessors']) + 1
c, o = run('--glb', edit_glb(GLBS[0], gap)); expect('GLB with a dangling accessor index is rejected', c, o, True, 'out of range')
def orphan(j):
    sm = j['meshes'][1]['primitives'][0]; sm['attributes']['NORMAL'] = sm['attributes']['POSITION']
c, o = run('--glb', edit_glb(GLBS[0], orphan)); expect('GLB with an orphaned accessor is rejected', c, o, True, 'never referenced')
def ext(j): j['extensionsUsed'].append('KHR_materials_foo'); j['extensionsRequired'].append('KHR_materials_foo')
c, o = run('--glb', edit_glb(GLBS[0], ext)); expect('unsupported required extension is rejected', c, o, True, 'not supported')
def nofb(j): j.pop('extensionsRequired')
c, o = run('--glb', edit_glb(GLBS[0], nofb)); expect('WebP-only textures without "required" are rejected (invalid glTF)', c, o, True, 'invalid')
def renamed(j): [m for m in j['materials'] if m['name'] == 'smoke'][0]['name'] = 'PaletteMaterial004'
c, o = run('--glb', edit_glb(GLBS[0], renamed)); expect('smoke material renamed by a palette merge is rejected', c, o, True, 'no material named smoke')
def smoke(j): [m for m in j['materials'] if m['name'] == 'smoke'][0].pop('alphaMode')
c, o = run('--glb', edit_glb(GLBS[0], smoke)); expect('smoke without BLEND is rejected', c, o, True, 'BLEND')
shutil.rmtree(tmp); print('FAILED' if fails else 'all validator tests passed'); sys.exit(1 if fails else 0)
