"""The LINK START opening: it plays first and the scene is built after SKIP, with no page error and no 404."""


def run(session):
    with session() as page:
        base = page.url.split("?")[0]
        extra = page.context.new_page()
        errors = []
        extra.on("pageerror", lambda error: errors.append(str(error)))
        extra.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        extra.on("response", lambda response: errors.append(response.url) if response.status >= 400 else None)
        extra.route("**/floor-024/main.js", __import__("browser_floor_024").instrument)

        extra.goto(base + "?login=1")
        extra.wait_for_selector(".sao-ls-overlay.active", timeout=15000)
        assert extra.evaluate("!window.test24 && !document.querySelector('body > canvas')"), "the scene waits for the opening"
        extra.locator(".sao-ls-skip").click()
        extra.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')", timeout=90000)
        extra.wait_for_function("!document.querySelector('.sao-ls-overlay')", timeout=5000)
        assert extra.evaluate("sessionStorage.getItem('floor-024.login') === '1'"), "a played opening is remembered for the tab"

        extra.goto(base + "?login=1&nologin")
        extra.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')", timeout=90000)
        assert not extra.evaluate("!!document.querySelector('.sao-ls-overlay')"), "?nologin goes straight to the scene"
        assert not errors, errors
        extra.close()
