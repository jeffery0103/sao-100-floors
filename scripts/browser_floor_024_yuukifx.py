"""Yuuki's signature light on the real page: each of her skills and the counter after Whirl Parry, cast on the yard dummy
in exact steps of 1/60 s. Set F024_YUUKIFX_SHOTS=<folder> to keep ingame-yuuki-<id>-<n>.png at release and impact;
F024_YUUKIFX_PHONE=1 plays them on a 390x844 touch phone instead of a 1280x720 laptop."""
import os
from math import pi
from pathlib import Path

from browser_floor_024_combo import STEPS, spot
from browser_floor_024_skills import KIT

SHOTS = os.environ.get("F024_YUUKIFX_SHOTS")
PHONE = dict(has_touch=True,is_mobile=True,viewport=dict(width=390,height=844)) if os.environ.get("F024_YUUKIFX_PHONE") else {}
# skill, button, the steps to look at: (cue, hit index, steps after it). The counter is cast through the main key here,
# with its own id, so that its light can be seen without a monster to parry.
CASTS = [
    ("swallow_turn","dash",[("release",0,0),("impact",-1,0),("impact",-1,8)]),
    ("violet_quartet","skill",[("impact",1,1),("impact",2,1),("impact",-1,0),("impact",-1,6)]),
    ("sky_flip","skill",[("release",0,-4),("impact",-1,0),("impact",-1,10)]),
    ("mothers_rosario","burst",[("impact",3,1),("impact",8,1),("impact",-1,0),("impact",-1,12)]),
    ("whirl_counter","skill",[("release",0,0),("impact",-1,0),("impact",-1,6)]),
]


def run(session):
    with session(**PHONE) as page:
        page.keyboard.press("Digit3")
        page.wait_for_function("() => test24.fight.probe().id === 'yuuki'",timeout=60000)
        page.evaluate(STEPS)
        page.evaluate(KIT)
        page.evaluate("""async () => {
          const list = (await import('./combat-data.js')).heroes.yuuki.skills;
          window.all = [...list,{...list[2].counter,slot:'main'}];
        }""")
        for skill, button, looks in CASTS:
            row = page.evaluate("""([id,button,near,looks,shots]) => {
              const {renderer} = review24, {info} = renderer, raw = all.find(s => s.id === id), {fight} = test24;
              fight.probe().rules.equip(raw); window.shotCamera = null; put(...near); ready(); put(...near); tick(20);
              // Over her shoulder towards the dummy, kept still and far enough back for the whole cross of Mother's Rosario.
              const P = test24.player;
              if (shots) window.shotCamera = id === 'mothers_rosario' ? [[P.x-4.6,P.y+2.4,P.z+3.4],[P.x+2,P.y+1.4,P.z-.1]] : [[P.x-3,P.y+2.2,P.z+2.4],[P.x+2,P.y+1.1,P.z-.1]];
              tick(3,() => {},true);
              info.autoReset = false;
              info.reset(); tick(1,() => {},true);
              window.idle = info.render.calls;
              const steps = looks.map(([cue,i,after]) => { const [start,end] = raw.hits.at(i); return (cue === 'release' ? start : Math.floor((start+end)/2))+after; });
              send(button);
              window.seen = 0; window.began = false; window.steps = steps;
              return {steps,idle};
            }""",[skill,button,spot(1.8,pi),looks,bool(SHOTS)])
            rows = []
            while True:
                got = page.evaluate("""() => {
                  const {renderer} = review24, {info} = renderer, {fight} = test24;
                  for (let k = 0; k < 900 && seen < steps.length; k++) {
                    const p = fight.probe();
                    if (p.skill) began = true; else if (began) break;
                    if (p.skill && p.t >= steps[seen]) {
                      info.reset(); tick(1,() => {},true);
                      seen++;
                      return {t:p.t,calls:info.render.calls-idle,...fight.yuukiFx};
                    }
                    tick(1);
                  }
                  info.autoReset = true;
                  tick(240);
                  window.shotCamera = null;
                  return {done:true,left:fight.yuukiFx};
                }""")
                if got.get("done"):
                    break
                rows.append(got)
                if SHOTS:
                    Path(SHOTS).mkdir(parents=True,exist_ok=True)
                    page.screenshot(path=str(Path(SHOTS)/f"ingame-yuuki-{skill}-{len(rows)}.png"))
            assert len(rows) == len(looks), f"{skill}: saw {len(rows)} of {len(looks)} moments {rows}"
            assert all(r["quads"] > 0 for r in rows), f"{skill}: no signature light {rows}"
            assert got["left"]["quads"] == 0 and got["left"]["tint"] == 0, f"{skill} left light behind {got}"
            assert max(r["tint"] for r in rows) <= .35, f"{skill} tint {rows}"
            # Her light is in the one mesh of skill-fx.js: one draw at most (calls also counts the shared strike sparks).
            assert max(r["draws"] for r in rows) <= 1, f"{skill} draws {rows}"
            print(f"  yuuki {skill}: {len(rows)} moments, at most {max(r['quads'] for r in rows)} quads, {max(r['draws'] for r in rows)} draw (scene +{max(r['calls'] for r in rows)}), tint {max(r['tint'] for r in rows):.2f}",flush=True)
