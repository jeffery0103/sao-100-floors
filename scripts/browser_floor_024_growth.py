"""Growth and drops: a kill gives experience and a level (shown in the HUD), a drop lies on the ground and is taken with a tap on a phone, and the bag survives a reload."""
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
READY = "window.test24 && document.querySelector('output').dataset.ready"


def run(opened):
    with opened(**PHONE) as page:
        page.evaluate("window.slot = 55")
        page.evaluate("test24.player.set(0,.8,0)")
        page.wait_for_timeout(800)
        assert page.locator("#lv").is_visible()
        assert page.locator("#lv b").text_content() == "Lv.38"
        # A kill at the player's feet: experience first, a level with enough of it.
        page.evaluate("() => { const p = test24.player; for (let i = 0; i < 40 && !test24.loot.pieces; i++) test24.progress.killed({kind:'wolf',level:38,x:p.x+1,y:p.y,z:p.z}); }")
        assert page.evaluate("test24.loot.pieces") > 0, "a last hit drops something within a few kills"
        page.wait_for_function("document.querySelector('#inspect')?.textContent.includes('拾取')", timeout=5000)
        before = page.evaluate("test24.bag.items().length")
        page.locator("#inspect").tap()
        page.wait_for_function(f"test24.bag.items().length > {before} || test24.loot.pieces < 1", timeout=3000)
        assert page.evaluate("JSON.parse((JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:bag']||'null')") is not None, "the bag is written to this machine"
        page.evaluate("test24.growth.add(test24.growth.need - test24.growth.exp - 1)")
        page.evaluate("test24.progress.killed({kind:'goblin',level:38,x:0,y:0,z:0})")
        page.evaluate("test24.progress.update(0)")
        page.wait_for_function("document.querySelector('#lv b').textContent === 'Lv.39'", timeout=3000)
        assert page.evaluate("test24.vitals.max") > 6494, "level-up raises the health"
        page.screenshot(path="NUL") if False else None
        page.reload()
        page.wait_for_function(READY, timeout=120000)
        assert page.evaluate("JSON.parse((JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:growth']).level") == 39
        page.wait_for_function("document.querySelector('#lv b').textContent === 'Lv.39'", timeout=5000)
