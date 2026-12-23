"""A passer-by in the town: the prompt appears beside them, the button opens the box and the close button ends it."""

OPEN = "(()=>{const e=document.querySelector('#clueDialog');return Boolean(e && e.open)})()"


def run(opened):
    with opened() as page:
        # The sky slot drives the clock; slot 55 is half past noon.
        page.evaluate("window.slot = 55")
        page.evaluate("test24.player.set(-123.4,0.8,-3.9)")
        page.wait_for_function("document.querySelector('#inspect')?.textContent.includes('和城鎮守衛說話')", timeout=15000)
        page.locator("#inspect").click()
        page.wait_for_function(OPEN, timeout=5000)
        assert "城鎮守衛" in page.locator("#clueDialog").inner_text()
        page.locator("#clueClose button").click()
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        # Far from everyone the button has nothing to say about them.
        page.evaluate("test24.player.set(0,0.8,0)")
        page.wait_for_timeout(600)
        assert "說話" not in page.locator("#inspect").text_content()
