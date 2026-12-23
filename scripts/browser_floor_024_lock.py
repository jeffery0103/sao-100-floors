"""葛芸's real stall, the chest lockpick dial, the 1A2B ruler quest and the lost pets, by touch on a phone."""
import os as _os, tempfile as _tempfile
from pathlib import Path as _Path
# Scratch/concept dir outside the repo; override with F024_WORK_DIR.
WORK_DIR = _Path(_os.environ.get("F024_WORK_DIR") or _Path(_tempfile.gettempdir()) / "floor-024-work")
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
OPEN = "(()=>{const e=document.querySelector('#clueDialog');return Boolean(e && e.open)})()"
READY = "window.test24 && document.querySelector('output').textContent.includes('WASD')"


def tap(page, text):
    page.locator("#clueChoices button", has_text=text).first.tap()


def inside(page):
    box = page.locator("#clueDialog").bounding_box()
    assert box["y"] >= 0 and box["y"] + box["height"] <= 391 and box["x"] >= 0 and box["x"] + box["width"] <= 845, box


def close(page):
    page.locator("#clueSkip").tap()
    page.wait_for_function(f"!({OPEN})", timeout=5000)


def talk(page, label):
    page.wait_for_function("document.querySelector('#inspect')?.textContent.includes(%r)" % label, timeout=20000)
    page.locator("#inspect").tap()
    page.wait_for_function(OPEN, timeout=5000)


def run(opened):
    with opened(**PHONE) as page:
        page.evaluate("window.slot = 8")
        # 葛芸's stall is the real cart and the real keeper, with a collision at the cart.
        page.evaluate("test24.player.set(-30,.8,-100.2)")
        page.wait_for_function("test24.herbalist.cart && test24.herbalist.model", timeout=30000)
        assert page.evaluate("test24.stand(-30,-102.2)") is None, "the cart blocks the walker"

        # Chests of the reed shore: a locked box, tools in the bag, the dial by finger.
        page.evaluate("test24.player.set(-5,.8,-1460)")
        page.wait_for_timeout(3000)
        page.evaluate("test24.player.set(-24,.8,-1458)")
        talk(page, "木箱")
        inside(page)
        page.locator("#clueChoices button", has_text="沒有撬鎖工具").first.wait_for(timeout=3000)
        page.evaluate("test24.bag.add('lockpick',3); test24.bag.add('unlocker',1)")
        tap(page, "撬鎖")
        dial = page.locator("#clueDial")
        assert dial.is_visible()
        box = dial.bounding_box()
        assert box["width"] >= 90 and box["height"] >= 90, box
        page.evaluate("test24.chests.dial(180)")
        before = page.evaluate("test24.chests.view().dial.angle")
        cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        page.mouse.move(cx, cy - box["height"] / 2 + 4)
        page.mouse.down()
        page.mouse.move(cx + box["width"] / 2 - 4, cy, steps=6)
        page.mouse.up()
        assert page.evaluate("test24.chests.view().dial.angle") != before, "the dial follows the finger"
        stop = page.locator("#clueChoices button", has_text="試轉").first.bounding_box()
        assert stop["height"] >= 44 and stop["width"] >= 100, stop
        for sel in ["#clueDial", "#clueMeter", "#clueChoices button"]:
            for item in page.locator(sel).all():
                b = item.bounding_box()
                assert b and b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= 845 and b["y"] + b["height"] <= 391, (sel, b)
        for item in page.locator("#clueChoices button").all():
            assert item.bounding_box()["height"] >= 44, item.text_content()
        assert page.locator("#clueMeter .zone").bounding_box()["width"] > 8
        page.evaluate("test24.chests.dial(test24.chests.puzzle('reed-1').state.slots[0].angle)")
        page.wait_for_function("getComputedStyle(document.querySelector('#clueDial')).getPropertyValue('--glow') === '1'", timeout=3000)
        page.screenshot(path=str(WORK_DIR / "batch45-shots/lockpick-phone-full.png"))
        page.evaluate("test24.chests.dial(0)")
        tap(page, "先放著")
        tap(page, "使用開鎖工具")
        tap(page, "消耗 1 件開鎖工具")
        tap(page, "全部拿走")
        assert page.evaluate("test24.bag.count('unlocker')") == 0
        if page.evaluate(OPEN):
            close(page)
        assert page.evaluate("test24.chests.spots().length") == 4, "the taken chest is gone from the spots"

        # Lost pet: the fisher's commission is on offer.
        page.evaluate("test24.player.set(-92.7,.8,-39.3)")
        page.wait_for_function("test24.pets.spots().some(s => s.name.startsWith('pet:ask'))", timeout=5000)

        # The ruler wants the channel open: the page is loaded again with the flag.
        page.goto(page.url.split("?")[0] + "?flag=flag_f024_channel_open")
        page.wait_for_function(READY, timeout=90000)
        page.evaluate("window.slot = 8")
        page.evaluate("test24.player.set(-11,.8,27)")
        talk(page, "橋匠芮")
        inside(page)
        close(page)
        page.evaluate("test24.player.set(-11,5.2,-2996)")
        page.wait_for_timeout(1500)
        assert page.evaluate("test24.rulers.spots().length") >= 1
