"""The cut-in before a burst and its full-screen light, on the real page in exact steps of 1/60 s.
Set F024_BURST_SHOTS=<folder> to keep pictures of the cut-in and of the burst."""
import os
from math import pi
from pathlib import Path

from browser_floor_024_combo import STEPS, spot
from browser_floor_024_skills import KIT

SHOTS = os.environ.get("F024_BURST_SHOTS")


def shot(page, name):
    if SHOTS:
        Path(SHOTS).mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(Path(SHOTS)/name))


def run(session):
    for mobile in (False,True):
        options = dict(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True) if mobile else {}
        with session(**options) as page:
            page.evaluate(STEPS)
            page.evaluate(KIT)
            page.evaluate("([x,z]) => { put(x,z); ready(); put(x,z); }",spot(1.8,pi))
            row = page.evaluate("""() => {
              const {fight,camera} = test24;
              const taken = send('burst');
              tick(1);
              const first = fight.cinema;
              tick(30,() => {},true);
              const cut = fight.cinema, close = camera.position.distanceTo(test24.player.clone().setY(test24.player.y+1.5)), shown = getComputedStyle(document.querySelector('#burst-cinema')).display;
              const b = document.querySelector('#burst-cinema .name b'), size = b.getBoundingClientRect();
              return {taken,phase:first?.phase,cut:cut?.phase,name:b.textContent,close,shown,width:size.width,height:size.height,view:innerWidth,skill:fight.probe().skill};
            }""")
            assert row["taken"] == "accepted" and row["phase"] == "cut" and row["cut"] == "cut" and row["skill"] is None, row
            assert row["shown"] == "block" and row["name"] == "咆哮八度" and row["close"] < 2.2, row
            assert row["width"] <= row["view"] and row["height"] >= 30, row
            shot(page,f"cutin{'-phone' if mobile else ''}.png")
            row = page.evaluate("""() => {
              const {fight} = test24, before = fight.probe().hits;
              let flash = 0, burst = false, n = 0;
              for (; n < 120 && !fight.probe().skill; n++) tick(1);
              for (let i = 0; i < 400 && fight.probe().skill; i++) {
                tick(1,() => {},true);
                const c = fight.cinema;
                if (c?.phase === 'burst') burst = true;
                if (c?.flash > flash) flash = c.flash;
                if (c?.last && c.flash > .9) break;
              }
              return {waited:n,burst,flash,hits:fight.probe().hits-before};
            }""")
            assert 30 <= row["waited"] <= 60 and row["burst"] and row["flash"] > .5 and row["hits"] >= 1, row
            shot(page,f"burst{'-phone' if mobile else ''}.png")
            row = page.evaluate("() => { tick(240); return {left:test24.fight.cinema,shown:getComputedStyle(document.querySelector('#burst-cinema')).display}; }")
            assert row["left"] is None and row["shown"] == "none", row
    print("  burst: cut-in with the name, flashes on the blows, cleared after; desktop and phone",flush=True)
