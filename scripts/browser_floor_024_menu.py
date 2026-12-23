"""The menu and the backpack by touch: the list of pages, tabs, use and drop, quick slots by tap and by drag, settings that survive a reload, Escape, and both phone orientations."""
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
PORTRAIT = dict(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
MENU_OPEN = "Boolean(document.querySelector('#menu')?.open)"
CLOSED = "!document.querySelector('#menu').open"


def inside(page, selector, size):
    box = page.locator(selector).bounding_box()
    assert box and box["x"] >= -0.5 and box["y"] >= -0.5, (selector, box)
    assert box["x"] + box["width"] <= size["width"] + 1 and box["y"] + box["height"] <= size["height"] + 1, (selector, box)


PANEL_ANIMATION = "() => getComputedStyle(document.querySelector('#menu .panel')).animationName"


def tap_text(page, selector, text):
    page.locator(selector, has_text=text).first.tap()


def opened_menu(page):
    page.locator("#openMenu").tap()
    page.wait_for_function(MENU_OPEN, timeout=5000)


def bag_page(page):
    page.wait_for_selector("#menu[data-page=bag]", timeout=5000)


def layout(page, size):
    page.evaluate("test24.bag.add('potion',2); test24.bag.add('bun',2); test24.bag.add('wood',3)")
    opened_menu(page)
    inside(page, "#menu", size)
    bag_page(page)
    inside(page, "#menu", size)
    # Every control stays on the screen and big enough for a thumb.
    for selector in (".mtab", ".mpick", ".mslot", "#menuClose"):
        box = page.locator("#menu " + selector).first.bounding_box()
        assert box and box["height"] >= 36 and box["width"] >= 36, (selector, box)
        assert box["x"] + box["width"] <= size["width"] + 1 and box["y"] + box["height"] <= size["height"] + 1, (selector, box)
    page.locator("#menuClose").tap()
    page.wait_for_function(CLOSED, timeout=5000)


def run(opened):
    with opened(reduced_motion='reduce', **PHONE) as page:
        opened_menu(page)
        assert page.evaluate(PANEL_ANIMATION) == 'none', 'reduced motion keeps the window still'
    with opened(**PHONE) as page:
        page.evaluate("window.slot = 8")
        page.evaluate("test24.bag.add('potion',2); test24.bag.add('bun',2); test24.bag.add('wood',3); test24.vitals.hurt(600)")
        before = page.evaluate("test24.player.x")
        opened_menu(page)
        assert page.evaluate(PANEL_ANIMATION) != 'none', 'the window opens with its animation'
        assert page.evaluate("test24.actions.dispatch({id:'item.use',slot:1})") == "rejected", "the menu pauses the world"
        assert page.locator("#menu nav button").count() == 8, "the SAO rail has eight pages"
        inside(page, "#menu", PHONE["viewport"])
        bag_page(page)
        assert page.locator(".mtab").count() == 3
        tap_text(page, ".mpick", "回復藥水")
        assert "回復藥水" in page.locator(".mdetail").inner_text()
        hp = page.evaluate("test24.vitals.now")
        page.locator("#menuUse").tap()
        page.wait_for_function(f"test24.items && test24.vitals.now >= {hp}", timeout=5000)
        assert page.evaluate("test24.bag.count('potion')") == 1
        assert page.locator("#menuNote").inner_text().strip()

        # Quick slots: a tap on the slot with the bun selected, then a drag of the potion to slot 3.
        tap_text(page, ".mpick", "船工鹹卷")
        page.locator(".mslot[data-slot='1']").tap()
        assert page.evaluate("test24.settings.get('quick')[0]") == "bun"
        page.locator(".mpick", has_text="回復藥水").first.tap()
        grip = page.locator(".mitem", has_text="回復藥水").locator(".grip").bounding_box()
        slot = page.locator(".mslot[data-slot='3']").bounding_box()
        page.mouse.move(grip["x"] + grip["width"] / 2, grip["y"] + grip["height"] / 2)
        page.mouse.down()
        page.mouse.move(slot["x"] + slot["width"] / 2, slot["y"] + slot["height"] / 2, steps=6)
        page.mouse.up()
        assert page.evaluate("test24.settings.get('quick')") == ["bun", "crystal-heal", "potion"], page.evaluate("test24.settings.get('quick')")

        # Materials can be dropped (asked first); key items cannot.
        page.locator(".mtab[data-tab=material]").tap()
        page.locator("#menuDrop").tap()
        assert page.evaluate("test24.bag.count('wood')") == 3
        page.locator("#menuDrop").tap()
        assert page.evaluate("test24.bag.count('wood')") == 2
        page.locator(".mtab[data-tab=key]").tap()
        assert page.locator("#menuDrop").count() == 0 and page.locator("#menuUse").count() == 0

        # Settings: the values stay after a reload.
        page.locator("#rail-settings").tap()
        page.wait_for_selector("#menu[data-page=settings]", timeout=5000)
        page.locator(".mrow2[data-key=music] .mstep").first.tap()
        page.locator(".mrow2[data-key=skipStory] .mval").tap()
        page.locator(".mrow2[data-key=sensitivity] .mstep").last.tap()
        music = page.evaluate("test24.settings.get('music')")
        assert music < 1 and page.evaluate("test24.settings.get('skipStory')") is True
        assert page.evaluate("test24.sound.volume.music") == music
        page.locator("#menuClose").tap()
        page.wait_for_function(CLOSED, timeout=5000)
        assert abs(page.evaluate("test24.player.x") - before) < 0.01, "the player did not move"
        page.reload()
        page.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')", timeout=90000)
        assert page.evaluate("test24.settings.get('music')") == music
        assert page.evaluate("test24.settings.get('quick')")[0] == "bun"
        assert page.evaluate("test24.settings.get('skipStory')") is True

        # Escape is the menu key when nothing else is open; the rail is always there, so it closes in one step.
        page.keyboard.press("Escape")
        page.wait_for_function(MENU_OPEN, timeout=5000)
        page.keyboard.press("Escape")
        page.wait_for_function(CLOSED, timeout=5000)
        page.keyboard.press("KeyB")
        page.wait_for_selector("#menu[data-page=bag]", timeout=5000)
        page.keyboard.press("Escape")
        page.wait_for_function(CLOSED, timeout=5000)

        # Skills and the map are pages of the same window: the rail swaps them without closing it.
        opened_menu(page)
        page.locator("#rail-map").tap()
        page.wait_for_selector("#menu[data-page=map]", timeout=5000)
        assert page.locator("#menu #mapCanvas canvas").count() == 1
        page.locator("#rail-skills").tap()
        page.wait_for_selector("#menu[data-page=skills]", timeout=5000)
        assert page.locator("#menu #bookList button").count() > 0
        page.locator("#rail-log").tap()
        page.wait_for_selector("#menu[data-page=log]", timeout=5000)
        page.locator("#rail-bag").tap()
        page.wait_for_selector("#menu[data-page=bag]", timeout=5000)
        assert page.locator("#menu").evaluate("d => d.open")
        page.keyboard.press("Escape")
        page.wait_for_function(CLOSED, timeout=5000)
        page.locator("#openMap").tap()
        page.wait_for_selector("#menu[data-page=map]", timeout=5000)
        page.keyboard.press("Escape")
        page.wait_for_function(CLOSED, timeout=5000)

    with opened(**PORTRAIT) as page:
        layout(page, PORTRAIT["viewport"])
    with opened(viewport={"width": 915, "height": 412}, has_touch=True, is_mobile=True) as page:
        layout(page, {"width": 915, "height": 412})
