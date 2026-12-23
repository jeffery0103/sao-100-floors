"""The signature light of the seven sword skills on the real page, cast on the yard dummy in exact steps of 1/60 s.
Set F024_SKILLFX_SHOTS=<folder> to keep ingame-<id>-<n>.png at the release and impact moments;
F024_SKILLFX_PHONE=1 plays them on a 390x844 touch phone (phone quality) instead of a 1280x720 laptop."""
import os
from math import pi
from pathlib import Path

from browser_floor_024_combo import STEPS, spot
from browser_floor_024_skills import KIT

SHOTS = os.environ.get("F024_SKILLFX_SHOTS")
PHONE = dict(has_touch=True,is_mobile=True,viewport=dict(width=390,height=844)) if os.environ.get("F024_SKILLFX_PHONE") else {}
# hero, skill, button, the steps to look at: (cue, hit index, steps after it).
CASTS = [
    ("kirito","sonic_leap","dash",[("glow",0,-3),("release",0,1),("impact",-1,1),("impact",-1,14)]),
    ("kirito","vertical_arc","skill",[("release",0,3),("impact",-1,1),("impact",-1,10)]),
    ("kirito","horizontal_square","skill",[("release",0,4),("release",1,4),("release",2,4),("impact",-1,1),("impact",-1,12)]),
    ("kirito","howling_octave","burst",[("release",2,2),("impact",-1,0),("impact",-1,8)]),
    # No signature light of its own (skill-fx-data.js): here for the burst overlay under the HUD.
    ("kirito","starburst_stream","burst",[("impact",5,1),("impact",-1,0),("impact",-1,10)]),
    ("asuna","shooting_star","dash",[("glow",0,-2),("release",0,0),("impact",-1,1),("impact",-1,12)]),
    ("asuna","linear","skill",[("release",0,1),("impact",-1,0),("impact",-1,6)]),
    ("asuna","star_splash","burst",[("impact",3,1),("impact",6,1),("impact",-1,0),("impact",-1,14)]),
]

# During a burst: the overlay is shown, stacks under the HUD, and every HUD control it spans is still what a touch hits.
UNDER = """() => {
  const cinema = document.getElementById('burst-cinema'), z = e => Number(getComputedStyle(e).zIndex) || 0;
  const hud = [...document.querySelectorAll('header,nav,#minimap,#combat')].filter(e => e.offsetParent || getComputedStyle(e).position === 'fixed');
  const covered = [...document.querySelectorAll('header button,nav button,#combat button')].filter(b => {
    const r = b.getBoundingClientRect();
    if (!r.width || getComputedStyle(b).visibility === 'hidden') return false;
    const at = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return at && cinema.contains(at);
  }).map(b => b.id || b.dataset.act);
  return {shown:getComputedStyle(cinema).display,cinema:z(cinema),hud:Math.min(...hud.map(z)),covered};
}"""


def run(session):
    for hero, key in (("kirito","1"),("asuna","2")):
        with session(**PHONE) as page:
            page.keyboard.press(key)
            page.wait_for_function("id => test24.fight.probe().id === id",arg=hero,timeout=60000)
            page.evaluate(STEPS)
            page.evaluate(KIT)
            page.evaluate("async hero => { window.all = (await import('./combat-data.js')).heroes[hero].skills; }",hero)
            for _, skill, button, looks in [c for c in CASTS if c[0] == hero]:
                row = page.evaluate("""([id,button,near,looks,shots]) => {
                  const {renderer} = review24, {info} = renderer, raw = all.find(s => s.id === id), {fight} = test24;
                  fight.probe().rules.equip(raw); window.shotCamera = null; put(...near); ready(); put(...near); tick(20);
                  // Over the hero's shoulder towards the dummy, kept still, for the pictures.
                  const P = test24.player;
                  if (shots) window.shotCamera = [[P.x-3,P.y+2.2,P.z+2.4],[P.x+2,P.y+1.1,P.z-.1]];
                  tick(3,() => {},true);
                  const auto = info.autoReset; info.autoReset = false;
                  const calls = () => { info.reset(); tick(1,() => {},true); return info.render.calls; };
                  const idle = calls(), idleFx = fight.skillFx.quads;
                  const steps = looks.map(([cue,i,after]) => {
                    const [start,end] = raw.hits.at(i);
                    return (cue === 'glow' ? start : cue === 'release' ? start : Math.floor((start+end)/2))+after;
                  });
                  send(button);
                  const seen = [];
                  let most = 0, quads = 0, tint = 0, began = false;
                  for (let k = 0; k < 900 && seen.length < steps.length; k++) {
                    const p = fight.probe();
                    if (p.skill) began = true; else if (began) break;
                    if (p.skill && p.t >= steps[seen.length]) {
                      info.reset(); tick(1,() => {},true);
                      most = Math.max(most,info.render.calls);
                      const shown = fight.skillFx;
                      seen.push({t:p.t,quads:shown.quads,tint:shown.tint});
                      quads = Math.max(quads,shown.quads); tint = Math.max(tint,shown.tint);
                      window.__shot = seen.length;
                      return {pending:true,seen,idle,most,quads,tint,steps,idleFx};
                    }
                    tick(1);
                  }
                  info.autoReset = auto;
                  return {pending:false,seen,idle,most,quads,tint,steps,idleFx};
                }""",[skill,button,spot(1.8,pi),looks,bool(SHOTS)])
                rows, n, steps = [], 0, row["steps"]
                while row["pending"]:
                    n += 1
                    if SHOTS:
                        Path(SHOTS).mkdir(parents=True,exist_ok=True)
                        page.screenshot(path=str(Path(SHOTS)/f"ingame-{skill}-{n}.png"))
                    rows.append(row["seen"][-1])
                    if button == "burst":
                        under = page.evaluate(UNDER)
                        assert under["cinema"] < under["hud"], f"{skill}: burst overlay over the HUD {under}"
                        assert not under["covered"], f"{skill}: HUD covered during the burst {under}"
                        if PHONE and n == 1:
                            was = page.get_attribute("#sound","aria-pressed")
                            page.tap("#sound")
                            assert page.get_attribute("#sound","aria-pressed") != was, f"{skill}: tap lost during the burst"
                            page.tap("#sound")
                    row = page.evaluate("""([id,steps,count]) => {
                      const {renderer} = review24, {info} = renderer, {fight} = test24;
                      for (let k = 0; k < 900 && count < steps.length; k++) {
                        const p = fight.probe();
                        if (!p.skill) break;
                        if (p.t >= steps[count]) {
                          info.reset(); tick(1,() => {},true);
                          const shown = fight.skillFx;
                          return {pending:true,seen:[{t:p.t,quads:shown.quads,tint:shown.tint,calls:info.render.calls}]};
                        }
                        tick(1);
                      }
                      info.autoReset = true;
                      tick(240);
                      window.shotCamera = null;
                      return {pending:false,seen:[],left:fight.skillFx};
                    }""",[skill,steps,n])
                assert n == len(looks), f"{skill}: saw {n} of {len(looks)} moments {rows}"
                assert skill == "starburst_stream" or all(r["quads"] > 0 for r in rows), f"{skill}: no signature light {rows}"
                assert row["left"]["quads"] == 0 and row["left"]["tint"] == 0, f"{skill} left light behind {row}"
                tinted = [r["tint"] for r in rows]
                if skill == "linear":
                    assert 0 < max(tinted) <= .45, f"linear flash {tinted}"
                if skill in ("sonic_leap","vertical_arc","horizontal_square","shooting_star"):
                    assert max(tinted) == 0, f"{skill} tints {tinted}"
                if SHOTS and button == "burst":
                    # The cut-in with the called name, on the HUD's brightness.
                    page.evaluate("([x,z]) => { put(x,z); ready(); put(x,z); tick(20); send('burst'); tick(1); tick(30,() => {},true); }",spot(1.8,pi))
                    assert page.evaluate("() => test24.fight.cinema?.phase") == "cut"
                    page.screenshot(path=str(Path(SHOTS)/f"cutin-{skill}.png"))
                    page.evaluate("() => { for (let k = 0; k < 900 && (test24.fight.cinema || test24.fight.probe().skill); k++) tick(1); tick(240); }")
                print(f"  {skill}: {n} moments, at most {max(r['quads'] for r in rows)} quads, HUD clear, tint {max(tinted):.2f}",flush=True)
