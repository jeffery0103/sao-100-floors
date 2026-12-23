"""The year-end event in the browser (?winter=preview): the mast and its lamps, a giver on the plaza, the line cut on the crab, nothing with ?winter=off."""
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
OPEN = "(()=>{const e=document.querySelector('#clueDialog');return Boolean(e && e.open)})()"
READY = "window.test24 && document.querySelector('output').textContent.includes('WASD')"


def load(page, query, slot):
    page.goto(page.url.split("?")[0] + query)
    page.wait_for_function(READY, timeout=90000)
    page.evaluate(f"window.slot = {slot}")


def run(opened):
    with opened(**PHONE) as page:
        load(page, "?winter=preview", 22)
        page.wait_for_timeout(1500)
        scene = page.evaluate("({open:test24.winter.open, mast:test24.winterScene.group.visible, lit:test24.winterScene.lit, at:test24.winterScene.group.position.toArray()})")
        assert scene["open"] and scene["mast"], scene
        assert scene["at"][0] == -16 and scene["at"][2] == -17, scene
        assert page.evaluate("test24.hours() >= 18 || test24.hours() < 5"), "slot 22 is night"
        assert page.evaluate("test24.winterScene.lit") > 1, "the lamps burn at night"
        page.evaluate("window.slot = 8")
        page.wait_for_timeout(800)
        assert page.evaluate("test24.winterScene.lit") < 1, "and are out by day"
        page.evaluate("window.slot = 22")

        # The fir and the city decorations: loaded only now, lit at night, the hook lantern only after the third commission, and solid.
        page.wait_for_function("test24.xmas.built", timeout=60000)
        fir = page.evaluate("({phone:test24.xmas.phone, tree:test24.xmas.tree.visible, light:test24.xmas.light.intensity, planned:Object.fromEntries(['wreath','ribbon','candle','icicle','snowman','gifts'].map(k => [k,test24.xmas.planned(k).length])), hooked:test24.xmas.hooked, solid:test24.xmas.solid(16,12), walk:test24.city.stand(16,12,.8)})")
        assert fir["phone"] and fir["tree"] and (fir["light"] > 0) != fir["phone"], fir
        for key, most in (("wreath", 12), ("ribbon", 10), ("candle", 24), ("icicle", 16), ("snowman", 4), ("gifts", 6)):
            assert 0 < fir["planned"][key] <= most, (key, fir)
        assert not fir["hooked"] and fir["solid"] and fir["walk"] is None, fir
        # The halos are full from afar and shrink and almost vanish within 15 m, so the ribbons and ornaments can be read.
        page.evaluate("window.shotCamera = [[-30,5,-12],[16,4,-12]]")
        page.wait_for_function("test24.xmas.glints.material.opacity > .5", timeout=10000)
        far = page.evaluate("test24.xmas.glints.material.size")
        page.evaluate("window.shotCamera = [[8,3.4,-8],[16,4,-12]]")
        page.wait_for_function("test24.xmas.glints.material.opacity < .15", timeout=10000)
        assert page.evaluate("test24.xmas.glints.material.size") < far * .6, far
        page.evaluate("window.shotCamera = null")
        page.evaluate("Object.defineProperty(test24.winter, 'hung', {get: () => 'fish', configurable: true})")
        page.wait_for_function("test24.xmas.hooked", timeout=5000)
        page.evaluate("window.slot = 8")
        page.wait_for_function("test24.xmas.glints.material.opacity < .1 && test24.xmas.light.intensity === 0", timeout=15000)
        page.evaluate("window.slot = 22")

        # The snow cover, the camera's proxy of the tree, the keepsake lamp that turns, and the ice that is not ground.
        page.wait_for_function("test24.snowCover.amount.value > .9", timeout=30000)
        assert page.evaluate("test24.scene && test24.camera && true")
        assert page.evaluate("(() => { let found = false; test24.solids.forEach(s => { if (s === test24.mastBlock) found = true; }); return found; })()"), "the camera meets the tree"
        page.evaluate("test24.winter.bag.add('winter-lamp'); test24.winter.openPage(); test24.winter.choose('keep')")
        page.wait_for_function("test24.winterScene.held.visible", timeout=5000)
        before = page.evaluate("test24.winterScene.held.rotation.y")
        page.evaluate("test24.winter.choose('turn')")
        page.wait_for_function(f"Math.abs(test24.winterScene.held.rotation.y - {before}) > .5", timeout=5000)
        page.evaluate("test24.winter.close()")
        page.wait_for_function("!test24.winterScene.held.visible", timeout=5000)

        page.evaluate("test24.player.set(-12.4,.8,-15.6)")
        page.wait_for_function("document.querySelector('#inspect')?.textContent.includes('說話')", timeout=20000)
        page.locator("#inspect").tap()
        page.wait_for_function(OPEN, timeout=5000)
        assert "預覽模式" in page.locator("#clueDialog").inner_text()
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)

        page.evaluate("test24.teleport(-22.2,-1452.2)")
        page.wait_for_function("test24.crabLead.cuttable", timeout=20000)
        page.wait_for_function("document.querySelector('#inspect')?.textContent.includes('剪斷')", timeout=20000)
        page.locator("#inspect").tap()
        page.wait_for_function(OPEN, timeout=5000)
        assert page.evaluate("test24.winter.horn"), "the line is cut once and the horn is in hand"
        page.locator("#clueSkip").tap()
        page.wait_for_function("test24.crabLead.gone", timeout=20000)
        page.evaluate("test24.teleport(-17,-1455)")
        page.wait_for_function("test24.winterScene.sheets.visible", timeout=10000)
        assert page.evaluate("test24.winterScene.sheets.count") > 5, "ice lies in the lee bay"

    with opened(**PHONE) as page:
        load(page, "?winter=off", 22)
        page.wait_for_timeout(1000)
        assert not page.evaluate("test24.winter.open")
        assert not page.evaluate("test24.winterScene.group.visible"), "no mast with ?winter=off"
        assert not page.evaluate("test24.xmas.group.visible || test24.xmas.built || test24.xmas.solid(16,12)"), "no fir or decorations with ?winter=off"
        assert not page.evaluate("test24.winterScene.sheets.visible") and page.evaluate("test24.snowCover.amount.value") == 0, "and no ice or snow"

    # What the mast, its lamps and the snow add to a frame, shadows included: the phone and the laptop budget are 50,000 and 120,000 for a view.
    FRAME = """async () => {
      const w = test24.winterScene, x = test24.xmas, mine = [w.group, w.tree, x.group, ...(test24.nearLayer.layer ? [test24.nearLayer.layer.group] : [])];
      const frame = () => new Promise(done => { window.samples = []; (function wait() { samples.length > 2 ? done(samples.at(-1)) : requestAnimationFrame(wait); })(); });
      const whole = await frame(), upd = w.update, xupd = x.update, was = mine.map(o => o.visible);
      w.update = () => {}; x.update = () => {};
      mine.forEach(o => { o.visible = false; });
      const bare = await frame();
      w.update = upd; x.update = xupd;
      mine.forEach((o, i) => { o.visible = was[i]; });
      return [whole[2] - bare[2], whole[2]];
    }"""
    for level, most in (("phone", 50000), ("laptop", 120000)):
        with opened(**PHONE) as page:
            load(page, "?review&winter=preview&quality=" + level, 22)
            page.wait_for_timeout(1500)
            for at, look, stand in (((-11, 2.5, -11), (-16, 3.2, -17), (-9, -9)), ((-4, 4, -4), (-16, 3, -17), (-5, -5)), ((0, 4.5, 14), (0, 4, -14), (0, 12)), ((-12, 3.5, 18), (-14, 1.5, 36), (-12, 18)), ((97, 3.6, -50), (97.5, 2, -66), (97, -50))):
                page.evaluate(f"test24.teleport({stand[0]},{stand[1]})")
                page.evaluate(f"window.shotCamera=[{list(at)},{list(look)}]")
                page.wait_for_timeout(2500)
                added, whole = page.evaluate(FRAME)
                print(f"  {level} mast from {at}: winter and its decorations add {added} triangles (frame {whole})", flush=True)
                assert added <= most * 3 // 5, added
