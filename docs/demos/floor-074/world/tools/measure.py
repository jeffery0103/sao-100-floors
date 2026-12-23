"""Per-view cost for each quality tier, plus frame rate of the live loop on this machine. Writes JSON to argv[1]."""
import sys, json, time, platform, os
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent)); from browser import *
# Counts every texture allocated on the GPU, array textures and shadow maps included (scripts/demo_acceptance.py leaves arrays out).
HOOK = '''(()=>{const P=WebGL2RenderingContext.prototype,T=new Map();window.__T=T;let cur={};const B=P.bindTexture;P.bindTexture=function(t,x){cur[t]=x;return B.call(this,t,x)};const bpp={0x8058:4,0x8C43:4,0x881A:8,0x822E:4,0x8229:1,0x81A6:4,0x8CAC:4,0x88F0:4,0x8814:16,0x822D:2,0x8C3A:4,0x8057:2,0x81A5:2};
    for(const n of ['texStorage2D','texStorage3D']){const O=P[n];P[n]=function(t,l,f,w,h,d){const z=n=='texStorage3D'?d:1,k=cur[t==0x8513?0x8513:t];T.set(k,{w,h,z,l,f:f.toString(16),mb:w*h*z*(t==0x8513?6:1)*(bpp[f]||4)*(l>1?4/3:1)/1048576});return O.apply(this,arguments)}}
    const I=P.texImage2D;P.texImage2D=function(t,l,f,w,h){if(l===0&&typeof w=='number'&&arguments.length>=9){const k=cur[t>=0x8515&&t<=0x851A?0x8513:t];T.set(k,{w,h,z:1,l:1,f:f.toString(16),mb:w*h*(bpp[f]||4)/1048576})}return I.apply(this,arguments)};const D=P.deleteTexture;P.deleteTexture=function(t){T.delete(t);return D.call(this,t)};})()'''
s, root = serve(); cfg = json.loads((HERE.parents[1] / 'tests/acceptance.json').read_text()); out = {'env': {}, 'tiers': {}, 'fps': []}
with sync_playwright() as p:
    b = launch(p, gpu='--gpu' in sys.argv); out['env'] = {'browser': 'Chrome ' + b.version, 'os': platform.platform(), 'cpu_cores': os.cpu_count()}
    for q in ('low', 'medium', 'high'):
        pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.add_init_script(HOOK); pg.goto(f'{root}{BASE}?dev=1&loop=0&dynres=0&quality={q}'); pg.wait_for_function('window.__demo', timeout=240000)
        out['env']['renderer'] = pg.evaluate('''()=>{const g=window.__demo.renderer.getContext(),e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):''}''')
        rows = {v['name']: pg.evaluate('''v=>{const d=window.__demo;d.setView(v);const a={...d.stats};d.render(0);return {calls:d.stats.calls,triangles:d.stats.triangles,shadow_frame:{calls:a.calls,triangles:a.triangles}}}''', v) for v in cfg['views']}
        pg.evaluate('()=>{const d=__demo;d.setView({camera:null});d.start();return d.late}'); pg.evaluate("async()=>{for(const h of ['asuna','yuuki','kirito'])await __demo.hero.use(h)}")  # people, crowd and all three heroes in memory
        play = {}
        for n, o in {'gate': [-650, 900, 0], 'avenue': [-650, 872, 0], 'plaza': [-648, 806, .6], 'camp': [212, -512, .3], 'hillway': [-440, 222, 2.3], 'forest': [-218, -241, 1.8], 'meadow': [250, -560, -.9]}.items():
            play[n] = pg.evaluate('''async o=>{const d=__demo;d.player.put({x:o[0],z:o[1],yaw:o[2]});d.cam.reset();for(let i=0;i<12;i++){d.step(1/30,20);await new Promise(r=>setTimeout(r,30))}d.render(.016);const a={...d.stats};d.render(.001);return {calls:d.stats.calls,triangles:d.stats.triangles,shadow_frame:{calls:a.calls,triangles:a.triangles}}}''', o)
        play['fight, three monsters'] = pg.evaluate('''async()=>{const d=__demo,f=d.foes.list;d.player.put({x:590,z:-818,y:51.2,yaw:2.6});d.cam.reset();d.fight.S.energy=100;for(let i=0;i<40;i++){d.fight.S.hp=d.fight.S.max;d.step(1/30,2)}d.act({id:'combat.skill',phase:'tap'});let m={calls:0,triangles:0};for(let i=0;i<14;i++){d.step(1/30,2);d.render(.03);if(d.stats.calls>m.calls)m.calls=d.stats.calls;if(d.stats.triangles>m.triangles)m.triangles=d.stats.triangles}return {...m,shadow_frame:m}}''')
        tex = pg.evaluate('''()=>{const a=[...window.__T.values()],sc=x=>x.l===1&&x.w===innerWidth&&x.h===innerHeight,s=f=>+a.filter(f).reduce((n,x)=>n+x.mb,0).toFixed(1);return {gpu_textures_mb:s(x=>!sc(x)),screen_targets_mb:s(sc)}}''')
        net = pg.evaluate('''()=>{const e=performance.getEntriesByType('resource');return {n:e.length+1,bytes:e.reduce((a,r)=>a+r.encodedBodySize,0)}}''')
        out['tiers'][q] = {'views': rows, 'play': play, **tex, 'load_ms': pg.evaluate('window.__demo.loadMs'), 'requests': net['n'], 'download_mb': round(net['bytes'] / 1048576, 1), 'kit': pg.evaluate('window.__demo.kit.stats')}; pg.close(); print('  play', json.dumps({k: [v['calls'], v['triangles']] for k, v in play.items()})); print(q, json.dumps({k: v for k, v in out['tiers'][q].items() if k not in ('views', 'play')}))
        print('  worst', max(r['triangles'] for r in rows.values()), max(r['calls'] for r in rows.values()), 'shadow frame', max(r['shadow_frame']['triangles'] for r in rows.values()), max(r['shadow_frame']['calls'] for r in rows.values()))
    for q, w, h in (('low', 640, 360), ('low', 1280, 720), ('medium', 1280, 720)):
        pg = b.new_page(viewport={'width': w, 'height': h}); pg.goto(f'{root}{BASE}?dev=1&dynres=0&quality={q}&autostart=1'); pg.wait_for_function('window.__demo', timeout=240000); pg.wait_for_timeout(6000)
        r = pg.evaluate('''()=>new Promise(k=>{const t=[];let l=performance.now();const e=l+12000;(function f(){requestAnimationFrame(n=>{const c=performance.now();t.push(c-l);l=c;c<e?f():k(t)})})()})'''); r.sort(); out['fps'].append({'tier': q, 'size': f'{w}x{h}', 'frames': len(r), 'fps_mean': round(1000 * len(r) / sum(r), 2), 'frame_ms_median': round(r[len(r) // 2]), 'frame_ms_p95': round(r[int(len(r) * .95)])}); print(out['fps'][-1]); pg.close()
    b.close()
Path(sys.argv[1]).write_text(json.dumps(out, indent=1))
