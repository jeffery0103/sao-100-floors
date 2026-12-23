"""The main line: a dialogue has a skip button (touch and Esc) that keeps the results, the sluice console opens the side canal for good,
and the progress is still there after a reload."""
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
OPEN = "(()=>{const e=document.querySelector('#clueDialog');return Boolean(e && e.open)})()"
STORY = "JSON.parse((JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:story']||'{}')"
READY = "window.test24 && document.querySelector('output').textContent.includes('WASD')"


def at(page, x, y, level=.8):
    page.evaluate(f"test24.player.set({x},{level},{-y})")


def talk(page, label, touch):
    page.wait_for_function(f"document.querySelector('#inspect')?.textContent.includes('{label}')", timeout=20000)
    if touch:
        page.locator("#inspect").tap()
    else:
        page.locator("#inspect").click()
    page.wait_for_function(OPEN, timeout=5000)


def run(opened):
    with opened(**PHONE) as page:
        page.evaluate("window.slot = 55")
        at(page, 400, 691.5)
        talk(page, "和岳說話", True)
        # While the scene plays, skip is on screen and the plain close button is not.
        assert page.locator("#clueSkip").is_visible()
        assert not page.locator("#clueClose").is_visible()
        box = page.locator("#clueSkip").bounding_box()
        assert box["y"] + box["height"] <= 390, box
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        assert "duel1" in page.evaluate(f"{STORY}.beats"), "skipping keeps the result"
    with opened() as page:
        page.evaluate("window.slot = 55")
        at(page, 0, 0)
        at(page, 400, 691.5)
        talk(page, "和岳說話", False)
        page.keyboard.press("Escape")
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        page.wait_for_function(f"{STORY}.beats?.includes('duel1')", timeout=5000)
        talk(page, "和岳說話", False)
        # Skipping the rematch gives a fixed result (Yue wins) and starts no duel; the player may challenge again.
        page.keyboard.press("Escape")
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        page.wait_for_function(f"{STORY}.beats?.includes('duel2')", timeout=5000)
        assert not page.evaluate("test24.wilds.duelling")
    with opened() as page:
        page.evaluate("window.slot = 55")
        page.evaluate("localStorage.setItem('floor-024.bells',JSON.stringify({version:1,found:['logbook','buoy']}));localStorage.setItem('floor-024.bells.map','1')")
        page.reload()
        page.wait_for_function(READY, timeout=90000)
        page.evaluate("window.slot = 55")
        at(page, 0, 2377, 3.0)
        page.wait_for_timeout(1500)
        assert not page.evaluate("JSON.parse((JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:flags']||'{}').flags?.includes?.('flag_f024_channel_open')"), "closed until the desk is used"
        page.evaluate("window.__alive = 1")
        talk(page, "查看控制台", False)
        page.locator("#clueSkip").click()
        page.wait_for_function("(JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:flags']?.includes('flag_f024_channel_open')", timeout=5000)
        # No reload: the page is the same one, and the new grade is open at once.
        page.wait_for_timeout(1500)
        assert page.evaluate("window.__alive") == 1
        assert "canal" in page.evaluate(f"{STORY}.beats")
        assert page.evaluate(f"{STORY}.resume") is None
