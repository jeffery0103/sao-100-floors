"""Herb gathering, 葛芸's stall, the brewing bar and drinking, by touch on a phone."""
import os as _os, tempfile as _tempfile
from pathlib import Path as _Path
# Scratch/concept dir outside the repo; override with F024_WORK_DIR.
WORK_DIR = _Path(_os.environ.get("F024_WORK_DIR") or _Path(_tempfile.gettempdir()) / "floor-024-work")
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
OPEN = "(()=>{const e=document.querySelector('#clueDialog');return Boolean(e && e.open)})()"
STALL = (-30, 100.2)


def tap(page, text):
    page.locator("#clueChoices button", has_text=text).first.tap()


def run(opened):
    with opened(**PHONE) as page:
        # The 2-second pick and the timing bar are the flow without the shared minigames (browser_floor_024_minigames.py plays those).
        page.route("**/floor-024/minigame-flag.js", lambda route: route.fulfill(status=200, content_type="text/javascript", body="export const minigames = false;"))
        page.reload()
        page.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')", timeout=90000)
        assert page.evaluate("test24.life.on") is False
        page.evaluate("window.slot = 8")
        nodes = page.evaluate("test24.herbs.nodes().map(n => ({id:n.id,x:n.at[0],y:n.at[1],state:n.state}))")
        assert len(nodes) >= 10, nodes
        sea = [n for n in nodes if n["id"].startswith("herb-white-seam")]
        assert sea, "white seam leaf has spots on the causeway"

        # A pick by touch: the inspect button, a short bar, one plant in the bag.
        x, y = sea[0]["x"], sea[0]["y"]
        page.evaluate(f"test24.player.set({x},.8,{-y})")
        page.wait_for_function("document.querySelector('#inspect')?.textContent.includes('白縫葉')", timeout=20000)
        page.locator("#inspect").tap()
        page.wait_for_function("test24.bag.count('herb-white-seam') === 1", timeout=8000)
        state = page.evaluate("test24.herbs.nodes().find(n => n.id === '%s').state" % sea[0]["id"])
        assert state == "respawning", state

        # 葛芸 buys it back in the morning, and the bar makes a bottle.
        page.evaluate("test24.wallet.add(1000)")
        page.evaluate("test24.bag.add('herb-white-seam',2); test24.bag.add('herb-ladle-lily',1)")
        page.evaluate(f"test24.player.set({STALL[0]},.8,{-STALL[1]})")
        page.wait_for_function("document.querySelector('#inspect')?.textContent.includes('葛芸')", timeout=20000)
        page.locator("#inspect").tap()
        page.wait_for_function(OPEN, timeout=5000)
        box = page.locator("#clueDialog").bounding_box()
        assert box["y"] >= 0 and box["y"] + box["height"] <= 391, box
        tap(page, "代調")
        tap(page, "回復藥水")
        meter = page.locator("#clueMeter")
        assert meter.is_visible() and meter.locator(".zone").bounding_box()["width"] > 8
        stop = page.locator("#clueChoices button", has_text="停").first.bounding_box()
        assert stop["height"] >= 44 and stop["width"] >= 100, stop
        bar = meter.bounding_box()
        assert bar["x"] >= 0 and bar["x"] + bar["width"] <= 845, bar
        page.screenshot(path=str(WORK_DIR / "batch43-shots/brew-bar-phone.png"))
        tap(page, "停")
        assert page.evaluate("test24.bag.count('potion')") == 1
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)

        # Drinking it: the heal runs, and the herb pick is saved.
        page.evaluate("test24.vitals.hurt(500)")
        before = page.evaluate("test24.vitals.now")
        assert page.evaluate("test24.items.use('potion').ok")
        page.wait_for_timeout(1500)
        assert page.evaluate("test24.vitals.now") > before
        page.reload()
        page.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')", timeout=90000)
        assert page.evaluate("test24.herbs.nodes().find(n => n.id === '%s').state" % sea[0]["id"]) == "respawning"
