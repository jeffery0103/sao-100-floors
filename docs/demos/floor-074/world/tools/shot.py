"""python3 tools/shot.py out_dir [--q medium] [--size 1280x720] [--time afternoon] name=x,y,z:tx,ty,tz ..."""
import sys, time, json, argparse
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent)); from browser import *
ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('views', nargs='*'); ap.add_argument('--q', default='medium'); ap.add_argument('--size', default='1280x720'); ap.add_argument('--time', default='afternoon'); ap.add_argument('--fmt', default='jpg'); ap.add_argument('--hud', action='store_true'); ap.add_argument('--ay', action='store_true', help='y is above ground')
a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True); w, h = map(int, a.size.split('x')); s, root = serve()
with sync_playwright() as p:
    b = launch(p); pg = b.new_page(viewport={'width': w, 'height': h}); err = []
    pg.on('console', lambda m: err.append(m.text[:600]) if m.type in ('error',) else None); pg.on('pageerror', lambda e: err.append('PAGE ' + str(e)[:600])); pg.on('response', lambda r: err.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    t = time.time(); pg.goto(f'{root}{BASE}?dev=1&loop=0&dynres=0&quality={a.q}&time={a.time}')
    try: pg.wait_for_function('window.__demo||document.querySelector("#status").textContent.includes("failed")', timeout=280000)
    except Exception as e: print('TIMEOUT', pg.inner_text('#status'), err[:12]); sys.exit(1)
    print('load', round(time.time() - t, 1), 's', pg.inner_text('#status')); 
    for e in err[:10]: print('ERR', e)
    if not pg.evaluate('!!window.__demo'): sys.exit(1)
    pg.evaluate('document.querySelector("#dev").hidden=true')
    pg.evaluate('''async()=>{const d=window.__demo;for(let i=0;i<40&&!d.scene.environment;i++){d.render(.05);await new Promise(r=>setTimeout(r,60))}}'''); print('env', pg.evaluate('!!window.__demo.scene.environment'))
    for v in a.views:
        n, r = v.split('='); c, g = [[float(x) for x in q.split(',')] for q in r.split(':')]; t = time.time()
        st = pg.evaluate('([c,g,ay,hud])=>{const d=window.__demo;if(ay){c[1]+=Math.max(d.hf.at(c[0],c[2]),d.phy.level(c[0],c[2]));g[1]+=d.hf.at(g[0],g[2])}d.setView({camera:{position:c,target:g}});if(hud)document.querySelector("#hud").hidden=false;return d.stats}', [c, g, a.ay, a.hud]); f = out / f'{n}.{a.fmt}'; pg.screenshot(path=str(f), **({'type': 'jpeg', 'quality': 88} if a.fmt == 'jpg' else {})); print(n, round(time.time() - t, 1), 's', json.dumps(st))
    for e in err[10:20]: print('ERR', e)
    b.close()
