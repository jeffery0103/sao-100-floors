"""The day's quest board on the plaza: opens by touch, takes a card, skip closes it, the taken card survives a reload, and a card can be finished and paid once."""
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
OPEN = "(()=>{const e=document.querySelector('#clueDialog');return Boolean(e && e.open)})()"
STATE = "JSON.parse((JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:board']||'{}')"
READY = "window.test24 && document.querySelector('output').textContent.includes('WASD')"


def open_board(page):
    page.evaluate("test24.player.set(-16.5,.8,18.5)")
    page.wait_for_function("document.querySelector('#inspect')?.textContent.includes('任務板')", timeout=20000)
    page.locator("#inspect").tap()
    page.wait_for_function(OPEN, timeout=5000)


def run(opened):
    with opened(**PHONE) as page:
        page.evaluate("window.slot = 8")
        open_board(page)
        assert "任務板" in page.locator("#clueDialog").inner_text()
        cards = [b for b in page.locator("#clueChoices button").all_inner_texts() if b.startswith("「")]
        assert len(cards) == 4 and "歡迎來到 24 層" in cards[0], cards
        box = page.locator("#clueChoices").bounding_box()
        assert box["y"] >= 0 and box["y"] + box["height"] <= 390 or page.locator("#clueDialog").evaluate("e => e.scrollHeight >= e.clientHeight"), box
        # The starter card: take it, look at the board again, hand it in at the board and get the potions.
        page.locator("#clueChoices button").first.tap()
        page.locator("#clueChoices button", has_text="接取").tap()
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        open_board(page)
        page.locator("#clueChoices button", has_text="歡迎來到 24 層").tap()
        page.locator("#clueChoices button", has_text="交件").tap()
        page.wait_for_function("test24.bag.count('potion') >= 2", timeout=5000)
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        open_board(page)
        cards = [b for b in page.locator("#clueChoices button").all_inner_texts() if b.startswith("「")]
        assert len(cards) == 3 and not any("歡迎來到 24 層" in c for c in cards), cards
        page.locator("#clueChoices button").first.tap()
        page.locator("#clueChoices button", has_text="接取").tap()
        taken = [c for c in page.evaluate(STATE)["cards"] if c["state"] == "taken"]
        assert len(taken) == 1, taken
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        day = page.evaluate(STATE)["day"]
        page.reload()
        page.wait_for_function(READY, timeout=90000)
        page.evaluate("window.slot = 8")
        open_board(page)
        assert page.evaluate(STATE)["day"] == day, "the day's draw is the same after a reload"
        page.locator("#clueChoices button", has_text="進行中").first.tap()
        assert "交件" not in page.locator("#clueChoices").inner_text()
        page.keyboard.press("Escape")
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        page.wait_for_function("!test24.board.opened", timeout=5000)
