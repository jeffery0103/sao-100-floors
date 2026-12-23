"""Pictures of play: hero, townspeople, dialogue, fights, windows. python3 tools/play_shots.py [folder] [name ...]"""
import sys, io
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent)); from browser import *
out = Path(sys.argv[1] if len(sys.argv) > 1 else HERE.parents[1] / 'docs/captures'); out.mkdir(parents=True, exist_ok=True); only = set(sys.argv[2:]); s, root = serve()
SET = '''async o=>{const d=__demo,W=ms=>new Promise(r=>setTimeout(r,ms));d.fight.clear();if(d.ui.talk.active)for(let i=0;i<30&&d.ui.talk.active;i++){d.ui.talk.choosing?d.ui.talk.choose(1):d.ui.talk.next();await W(170)}
 d.setTime(o.time??'afternoon');if(o.hero&&d.hero.id!==o.hero)await d.hero.use(o.hero);d.player.put({x:o.at[0],z:o.at[1],y:o.y,yaw:o.yaw});d.player.pitch=o.pitch??-.12;d.cam.setOptions({distance:o.d??4.3});d.cam.reset();d.hero.face=o.face??o.yaw;for(let i=0;i<(o.warm??8);i++){d.step(1/30,20);if(o.warm)await W(25)}
 if(o.face!==undefined)d.hero.face=o.face;for(const a of o.acts??[]){if(typeof a==='number'){for(let i=0;i<a;i++){d.fight.S.hp=Math.max(d.fight.S.hp,d.fight.S.max*.7);d.step(1/60,1)}}else if(a==='full')d.fight.S.energy=100;else{d.act({phase:'tap',value:1,...(typeof a==='string'?{id:a}:a)});await W(20)}}
 document.querySelector('#notice').style.display=o.notice?'':'none';d.render(.016);d.drawHud();d.render(.001)}'''
FOE = "o=>{const f=__demo.foes.list.filter(f=>f.alive&&(o.kind?f.kind===o.kind:true))[o.n??0];const a=f.yaw+(o.side??0);return {at:[f.p.x+Math.sin(a)*o.r,f.p.z+Math.cos(a)*o.r],y:f.p.y,yaw:Math.atan2(Math.sin(a),Math.cos(a))+(o.turn??0),face:a}}"
SHOTS = {
 'play-gate': dict(at=[-650, 899], yaw=.12, notice=1), 'play-plaza': dict(at=[-647, 804], yaw=.35, hero='asuna', warm=24, d=4.8), 'play-dusk': dict(at=[-655, 845], yaw=-.35, time='dusk', hero='yuuki', warm=20),
 'play-talk': dict(at=[-656.6, 856.9], yaw=.8, hero='kirito', acts=['world.interact', 50]), 'play-camp': dict(at=[211, -523], yaw=.95, hero='asuna', d=5),
 'play-lizardman': dict(foe=dict(kind='lizardman', r=6, turn=.45), hero='kirito', acts=[70, 'combat.skill', 44]), 'play-servant': dict(foe=dict(kind='servant', n=2, r=5, turn=-.4), hero='asuna', acts=[60, 'combat.dash', 30]), 'play-meadow-fight': dict(foe=dict(kind='lizardman', n=1, r=5, turn=.4), hero='yuuki', acts=[60, 'combat.skill', 40]), 'play-burst': dict(foe=dict(kind='lizardman', n=1, r=4, turn=.4), hero='kirito', acts=[40, 'full', 'combat.burst', 50]), 'play-first-person': dict(at=[212, -524], yaw=1.1, first=1)}
with sync_playwright() as p:
    b = launch(p); pg = b.new_page(viewport={'width': 1600, 'height': 900}); pg.on('pageerror', lambda e: print('PAGE', str(e)[:300])); pg.goto(f'{root}{BASE}?dev=1&loop=0&dynres=0&mute=1&quality=high'); pg.wait_for_function('window.__demo', timeout=240000); pg.evaluate("()=>{document.querySelector('#dev').hidden=true;return __demo.late}")
    def save(n): Image.open(io.BytesIO(pg.screenshot(timeout=120000))).convert('RGB').save(out / f'{n}.webp', quality=86); print(n, flush=True)
    if not only or 'play-title' in only: pg.evaluate('()=>{__demo.render(.01)}'); pg.wait_for_timeout(400); save('play-title')
    pg.evaluate('()=>__demo.start()')
    for n, o in SHOTS.items():
        if only and n not in only: continue
        if 'foe' in o: o = {**o, **pg.evaluate(FOE, o['foe'])}
        pg.evaluate('v=>{__demo.cam.first=v}', bool(o.get('first'))); pg.evaluate(SET, o); pg.wait_for_timeout(500); save(n)
    if not only or 'play-map' in only:
        pg.evaluate('()=>{__demo.cam.first=false}'); pg.evaluate(SET, dict(at=[-644, 800], yaw=.4)); pg.evaluate('''async()=>{const d=__demo,P=d.people.get('maren'),W=ms=>new Promise(r=>setTimeout(r,ms));if(d.story.state('blue-meadow-retreat')==='unknown'){d.player.put({x:P.p.x+1.2,z:P.p.z+1,y:P.p.y});d.step(.03,3);d.act({id:'world.interact',phase:'tap',value:1});for(let i=0;i<30;i++){await W(170);if(!d.ui.talk.active)break;d.ui.talk.choosing?d.ui.talk.choose(0):d.ui.talk.next()}}d.marks.add(-184,320);d.marks.add(120,-560);d.start();d.open('map')}'''); pg.wait_for_timeout(500); save('play-map')
        for m in ('log', 'heroes'): pg.evaluate('m=>{__demo.ui.close();__demo.start();__demo.open(m)}', m); pg.wait_for_timeout(500); save('play-' + m)
    b.close()
