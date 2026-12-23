"""Col, the two shops, the inn and the potions by touch on a phone: buying and selling in the dialogue box, the quick bar."""
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
OPEN = "(()=>{const e=document.querySelector('#clueDialog');return Boolean(e && e.open)})()"
WALLET = "JSON.parse((JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:wallet']||'{}').col ?? 0"
SPOTS = {"merchant": (-84.9, 36.6), "grocer": (-121.55, 2.3), "inn": (-29.2, 13.2)}


def stand(page, name, label):
    x, y = SPOTS[name]
    page.evaluate(f"test24.player.set({x},.8,{-y})")
    page.wait_for_function(f"document.querySelector('#inspect')?.textContent.includes('{label}')", timeout=20000)
    page.locator("#inspect").tap()
    page.wait_for_function(OPEN, timeout=5000)


def night(page):
    for s in range(48, 120):
        page.evaluate(f"window.slot = {s}")
        page.wait_for_timeout(150)
        if page.evaluate("test24.hours()") >= 23:
            return
    raise AssertionError("no night slot")


def tap(page, text):
    page.locator("#clueChoices button", has_text=text).first.tap()


def run(opened):
    with opened(**PHONE) as page:
        page.evaluate("window.slot = 8")  # daytime: the travelling merchant keeps hours
        stand(page, "merchant", "旅行商人")
        assert "旅行商人" in page.locator("#clueDialog").inner_text()
        box = page.locator("#clueDialog").bounding_box()
        assert box["y"] >= 0 and box["y"] + box["height"] <= 390 + 1, box
        tap(page, "買東西")
        page.evaluate("test24.wallet.spend(test24.wallet.col)")  # the wallet starts with Col, so empty it
        tap(page, "回復藥水")
        assert "Col 不夠" in page.locator("#clueDialog").inner_text()
        page.evaluate("test24.wallet.add(1000)")
        tap(page, "回復藥水")
        tap(page, "回復藥水")
        assert page.evaluate("test24.bag.count('potion')") == 2
        assert page.evaluate(WALLET) == 820, page.evaluate(WALLET)
        tap(page, "返回")
        page.evaluate("test24.bag.add('wood',3)")
        tap(page, "賣素材")
        tap(page, "針葉硬木")
        assert "共得 54 Col" in page.locator("#clueDialog").inner_text()
        tap(page, "確認賣出")
        assert page.evaluate(WALLET) == 874
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        page.reload()
        page.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')", timeout=90000)
        assert page.evaluate(WALLET) == 874, "the wallet survives a reload"
        assert page.evaluate("test24.shop.stockOf('merchant').potion") == 2, "so does the stock"
        page.evaluate("window.slot = 8")

        # The quick bar: a potion by touch, with its cooldown shown.
        page.evaluate("test24.vitals.hurt(900)")
        page.wait_for_function("document.querySelector('#quick button[data-item=potion]')", timeout=5000)
        assert "874 Col" in page.locator("#quick b").inner_text()
        before = page.evaluate("test24.vitals.now")
        page.locator("#quick button[data-item=potion]").tap()
        page.wait_for_function(f"test24.vitals.now > {before}", timeout=8000)
        assert page.evaluate("test24.bag.count('potion')") == 1
        assert "wait" in page.locator("#quick button[data-item=potion]").get_attribute("class")

        # The backpack page uses the same box.
        page.keyboard.press("KeyB")
        page.wait_for_function("document.querySelector('#menu')?.open", timeout=5000)
        assert "回復藥水" in page.locator("#menu").inner_text()
        page.keyboard.press("Escape")
        page.wait_for_function("!document.querySelector('#menu').open", timeout=5000)

        # The inn charges only when health is short.
        page.evaluate("test24.vitals.hurt(2000)")
        page.evaluate("test24.vitals.restore()")
        page.evaluate("test24.vitals.hurt(500)")
        stand(page, "inn", "客棧")
        tap(page, "住宿")
        assert page.evaluate("test24.vitals.now") == page.evaluate("test24.vitals.max")
        assert page.evaluate(WALLET) == 524
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)

        # The grocer is open at night; the merchant is not.
        night(page)
        stand(page, "grocer", "雜貨店")
        assert "買東西" in page.locator("#clueChoices").inner_text()
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        stand(page, "merchant", "旅行商人")
        assert "休息中" in page.locator("#clueDialog").inner_text()
        page.keyboard.press("Escape")
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        page.wait_for_function("!test24.shop.opened", timeout=5000)


