"""Functional checks in a real browser: loading, walking every road, walls, slopes, water, stairs, interiors, travel points.
python3 tools/verify.py [--json out.json]   exit code 1 on any failure."""
import sys, json, argparse, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent)); from browser import *
ap = argparse.ArgumentParser(); ap.add_argument('--json'); a = ap.parse_args(); s, root = serve(); res = []
def ok(name, good, note=''): res.append({'name': name, 'pass': bool(good), 'note': str(note)}); print(('PASS ' if good else 'FAIL ') + name + ('  ' + str(note) if note != '' else ''))
JS = r'''()=>{ const d=window.__demo, P=d.player, H=Math.hypot; const T={};
 // walk towards targets with the same step() the game uses; returns where it got stuck, if anywhere
 T.walk=(pts,{run=true,tol=1.6,max=60}={})=>{ let t=0,far=0; for(const [x,z] of pts){ let n=0,best=1e9,still=0; while(H(x-P.p.x,z-P.p.z)>tol){ const dx=x-P.p.x,dz=z-P.p.z; P.yaw=Math.atan2(-dx,-dz); const q=H(dx,dz); if(q<best-.02){best=q;still=0}else still++; let side=0; if(still>25) side=(Math.floor(still/45)%2?1:-1); P.step(side,1,1/30,{run}); t+=1/30; if(++n>max*30||P.p.y<-20) return {ok:false,at:[+P.p.x.toFixed(1),+P.p.y.toFixed(1),+P.p.z.toFixed(1)],want:[+x.toFixed(1),+z.toFixed(1)],t:+t.toFixed(0)}; } } return {ok:true,at:[+P.p.x.toFixed(1),+P.p.y.toFixed(1),+P.p.z.toFixed(1)],t:+t.toFixed(0)}; };
 T.put=o=>P.put(o); T.push=(yaw,sec,run=true)=>{ P.yaw=yaw; for(let i=0;i<sec*30;i++) P.step(0,1,1/30,{run}); return {x:P.p.x,y:P.p.y,z:P.p.z,g:P.grounded}; };
 T.settle=()=>{ const y0=P.p.y; for(let i=0;i<45;i++) P.step(0,0,1/30); return {dy:P.p.y-y0,y:P.p.y,g:P.grounded,on:P.on,x:P.p.x,z:P.p.z}; }; T.curve=pts=>{const o=[];for(let i=0;i<pts.length-1;i++){const a=pts[Math.max(0,i-1)],b=pts[i],c=pts[i+1],d=pts[Math.min(pts.length-1,i+2)];for(let j=0;j<10;j++){const t=j/10,f=k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t);o.push([f(0),f(1)])}}o.push(pts[pts.length-1].slice(0,2));return o}; window.__t=T; }'''
with sync_playwright() as p:
    b = launch(p); pg = b.new_page(viewport={'width': 640, 'height': 360}); errs = []; bad = []
    pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)[:300])); pg.on('response', lambda r: bad.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    t = time.time(); pg.goto(f'{root}{BASE}?dev=1&loop=0&dynres=0&quality=low'); pg.wait_for_function('window.__demo', timeout=240000); pg.evaluate(JS); E = pg.evaluate
    ok('world loads', True, f'{E("window.__demo.loadMs")} ms in this environment'); ok('no HTTP 4xx/5xx', not bad, bad[:3] or ''); W = E('window.__demo.world')
    ok('batch complete', E('window.__demo.kit.stats.objects') > 4000, json.dumps(E('window.__demo.kit.stats'))); ok('trees decoded', E('window.__demo.forest.n') == W['stats']['trees'], W['stats']['trees']); ok('collision triangles', E('window.__demo.phy.count') > 20000, E('window.__demo.phy.count'))
    g = E('window.__demo.renderer.getContext().getError()'); ok('no WebGL error', g == 0, g)
    sp = W['spawns']['south-gate']; E('o=>window.__t.put(o)', sp); r = E('window.__t.settle()'); ok('default spawn stands on ground', r['g'] and abs(r['dy']) < .1, r['y'])
    for st in W['stones']:
        E('s=>window.__t.put({x:s.arrive[0],z:s.arrive[1],y:s.y,yaw:s.yaw})', st); r = E('window.__t.settle()'); drift = ((r['x'] - st['arrive'][0]) ** 2 + (r['z'] - st['arrive'][1]) ** 2) ** .5; ok(f'travel point {st["id"]}', r['g'] and abs(r['dy']) < .4 and drift < .3, f'y {r["y"]:.2f} drift {drift:.2f}')
    rd = {q['id']: q['pts'] for q in W['roads']}; TT = lambda u, v: [W['townOrigin'][0] + u, W['townOrigin'][1] + v]
    E('o=>window.__t.put(o)', sp); r = E('p=>window.__t.walk(p)', [TT(0, 6), TT(0, -8), TT(3.6, -20), TT(-4.5, -26), TT(-8.5, -44), TT(-8, -66), TT(-14, -80), TT(6, -100), TT(18, -107), TT(34, -118), TT(53, -129), TT(66, -146.6), [-583, 730]]); ok('walk: south gate, avenue, square, plaza, north-east gate', r['ok'], json.dumps(r))
    main = rd['supply-to-hills'] + rd['hills-to-woodland'][1:] + rd['woodland-to-meadow'][1:] + rd['meadow-to-entrance'][1:]
    r = E('p=>window.__t.walk(p.flatMap(q=>window.__t.curve(q)))', [rd[k] for k in ('supply-to-hills', 'hills-to-woodland', 'woodland-to-meadow', 'meadow-to-entrance')]); ok('walk: town to labyrinth on the map.yaml route (2 bridges)', r['ok'], json.dumps(r))
    for k in ('lookout-detour', 'windmill-path', 'lake-path', 'meadow-to-camp', 'colonnade-path'):
        q = E('p=>window.__t.curve(p)', rd[k]); q = q[:-6] if k in ('windmill-path', 'lookout-detour') else q; E('o=>window.__t.put(o)', {'x': q[0][0], 'z': q[0][1]}); r = E('p=>window.__t.walk(p)', q); r2 = E('p=>window.__t.walk(p)', q[::-1]); ok(f'walk: {k} both ways', r['ok'] and r2['ok'], json.dumps([r, r2]) if not (r['ok'] and r2['ok']) else '')
    E('o=>window.__t.put(o)', {'x': -336, 'z': -444}); r = E('p=>window.__t.walk(p,{tol:.8})', [[-336, -449], [-336, -459], [-336, -468], [-333, -480], [-336, -487]]); ok('stairs: surface to the sunken hall floor', r['ok'] and abs(r['at'][1] - 21) < .8, json.dumps(r)); r = E('p=>window.__t.walk(p,{tol:.8})', [[-333, -480], [-336, -468], [-336, -459], [-336, -447], [-336, -441]]); ok('stairs: back to the surface', r['ok'] and r['at'][1] > 33, json.dumps(r))
    lab = E('''()=>{const F=window.__demo.world.facade,f=(s,t)=>[F.x+F.fx*s-F.fz*t,F.z+F.fz*s+F.fx*t];return [f(20,0),f(4,0),f(-10,0),f(-22,0),f(-36,0),f(-50,2),f(-55.5,2.6)]}'''); E('o=>window.__t.put(o)', {'x': lab[0][0], 'z': lab[0][1]}); r = E('p=>window.__t.walk(p,{tol:1})', lab); ok('labyrinth: court, steps, passage, Hall of Paths', r['ok'] and abs(r['at'][1] - 51.2) < .5, json.dumps(r))
    dr = E('''async()=>{const d=window.__demo,o=[];for(const [a,b] of [['lift-hall','lift-refuge'],['lift-refuge','lift-boss'],['lift-boss','lift-hall']]){const m=d.travel.request(b);for(let i=0;i<60;i++){d.travel.step(1/30);await 0}o.push([b,m,+d.player.p.y.toFixed(1)])}return o}'''); ok('lift stones reach 135 m, 250 m and back', [round(x[2]) for x in dr] == [135, 250, 51], json.dumps(dr))
    w = W['wall']; esc = 0; tries = 0
    for i in range(len(w)):
        a0, b0 = w[i], w[(i + 1) % len(w)]; mx, mz = (a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2
        if abs(mz) < 1: mx = 16
        if i == 5: mx, mz = 50, -155.3
        cx, cz = 0, -85; L = ((mx - cx) ** 2 + (mz - cz) ** 2) ** .5; ux, uz = (mx - cx) / L, (mz - cz) / L
        import math
        x, z = TT(mx + ux * 9, mz + uz * 9); E('o=>window.__t.put(o)', {'x': x, 'z': z}); r = E('([y,s])=>window.__t.push(y,s)', [math.atan2(ux, uz), 5]); d0 = (r['x'] - W['townOrigin'][0]) * ux + (r['z'] - W['townOrigin'][1]) * uz; dm = mx * ux + mz * uz; tries += 1; esc += d0 < dm - 1.0
    ok('town wall stops the player from outside', esc == 0, f'{tries} runs, {esc} got through')
    E('o=>window.__t.put(o)', {'x': -644, 'z': 852}); r = E('window.__t.push(0,4)'); E('o=>window.__t.put(o)', {'x': -644, 'z': 846}); r = E('p=>window.__t.walk(p,{tol:.7,run:false})', [[-644, 840.5], [-644, 836], [-641.6, 833.5], [-639.6, 833.5], [-638.6, 834.4]]); ok('inn: enter, hall, guest room', r['ok'], json.dumps(r))
    r = E('''()=>{const d=window.__demo,P=d.player;P.put({x:-150,z:346});for(let i=0;i<300;i++){P.yaw=-1.57;P.step(0,1,1/30,{run:true})}return {x:P.p.x,wade:P.wade}}'''); ok('deep water stops wading', r['wade'] < 1.3, json.dumps(r))
    r = E('''()=>{const d=window.__demo,P=d.player;let n=0,bad=[];let s=5;const R=()=>(s=s*16807%2147483647)/2147483647;for(let i=0;i<400;i++){const a=R()*6.283,q=1250*Math.sqrt(R()),x=Math.cos(a)*q,z=Math.sin(a)*q;P.put({x,z});P.yaw=R()*6.283;for(let k=0;k<60;k++)P.step(0,1,1/30,{run:true});const h=d.hf.at(P.p.x,P.p.z);if(P.p.y<h-1.2&&!d.phy.inside(P.p.x,P.p.y,P.p.z)&&!d.phy.hole(P.p.x,P.p.z)){bad.push([P.p.x,P.p.y,P.p.z,h].map(v=>+v.toFixed(1)))}n++}return {n,bad}}'''); ok('400 random runs never sink below the terrain', not r['bad'], json.dumps(r['bad'][:4]))
    r = E('''()=>{const d=window.__demo,P=d.player,o=[];for(let i=0;i<16;i++){const a=i/16*6.283;P.put({x:Math.cos(a)*1200,z:Math.sin(a)*1200});for(let k=0;k<900;k++){P.yaw=Math.atan2(-P.p.x,-P.p.z);P.step(0,1,1/30,{run:true})}o.push(Math.hypot(P.p.x,P.p.z))}return Math.max(...o)}'''); ok('floor rim cannot be crossed', r < W['radius'] - 20, f'furthest {r:.0f} m of {W["radius"]}')
    ms = E('''()=>{const d=window.__demo,P=d.player;P.put({x:-654,z:786});const t=performance.now();for(let i=0;i<2000;i++){P.yaw+=.05;P.step(0,1,1/60,{run:true})}return (performance.now()-t)/2000}'''); ok('collision cost per step', ms < 1.5, f'{ms:.3f} ms on this CPU')
    fav = [e for e in errs if 'GL Driver Message' not in e]; ok('no console errors', not fav, fav[:3] or ''); b.close()
n = sum(not r['pass'] for r in res); print(f'{len(res) - n}/{len(res)} passed')
if a.json: Path(a.json).write_text(json.dumps(res, ensure_ascii=False, indent=1))
sys.exit(1 if n else 0)
