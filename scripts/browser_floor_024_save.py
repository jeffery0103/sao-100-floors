"""The save page of the menu and the skill book's learning panel by touch, on a phone in landscape and portrait.
Set FLOOR24_SHOTS to a folder to keep daytime pictures of them."""
import os
from pathlib import Path

PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
PORTRAIT = dict(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
SAVE = "JSON.parse(localStorage.getItem('floor-024:save')||'{}')"
SHOTS = os.environ.get("FLOOR24_SHOTS")


def shot(page, name):
    if SHOTS:
        Path(SHOTS).mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(Path(SHOTS) / name))


def inside(page, selector, size):
    box = page.locator(selector).bounding_box()
    assert box and box["x"] >= -0.5 and box["y"] >= -0.5, (selector, box)
    assert box["x"] + box["width"] <= size["width"] + 1 and box["y"] + box["height"] <= size["height"] + 1, (selector, box)


def save_page(page, size, name):
    page.evaluate("window.slot = 8")
    page.locator("#openMenu").tap()
    page.wait_for_function("Boolean(document.querySelector('#menu')?.open)", timeout=5000)
    page.locator("#rail-save").tap()
    page.wait_for_selector("#menu[data-page=save]", timeout=5000)
    inside(page, "#menu", size)
    assert page.locator("#saveTime").inner_text().strip()
    assert page.evaluate(f"{SAVE}.version") == 1
    assert page.evaluate(f"Object.keys(localStorage).filter(k => k.startsWith('floor-024')).sort().join()") == "floor-024:save"
    for selector in ("#saveExport", "#saveImport", "#saveReset"):
        box = page.locator(selector).bounding_box()
        assert box and box["height"] >= 36, (selector, box)
    page.locator("#saveExport").tap()
    page.wait_for_function("document.querySelector('#saveOut')?.value.includes('floor-024-save')", timeout=5000)
    shot(page, name + "-export.png")
    # A wrong text changes nothing; the first press of reset only asks.
    page.locator("#saveIn").fill("nonsense")
    page.locator("#saveImport").tap()
    assert page.evaluate(f"{SAVE}.version") == 1
    page.locator("#saveReset").tap()
    page.wait_for_selector("#saveCancel", timeout=5000)
    shot(page, name + "-confirm.png")
    page.locator("#saveCancel").tap()
    page.wait_for_function("!document.querySelector('#saveCancel')", timeout=5000)
    page.locator("#menuClose").tap()
    page.wait_for_function("!document.querySelector('#menu').open", timeout=5000)


def book(page):
    page.evaluate("window.slot = 8; test24.teleport(114.7,-34); test24.face(Math.PI-.3)")
    page.keyboard.press("c") if page.viewport_size["width"] > 900 else page.locator("#openBook").tap()
    page.wait_for_selector("#book", state="visible", timeout=5000)
    page.locator("[data-key=slot-main]").tap()
    locked = page.locator("#bookList button.locked").first
    locked.tap()
    page.wait_for_function("document.querySelector('#skillMastery').textContent.includes('解鎖')", timeout=5000)
    assert page.locator("#skillSteps li").count() >= 2
    assert page.locator("#wear").is_disabled(), "an unlearned skill cannot be put on"
    shot(page, "book-learning.png")
    # In the yard the book can be read: the skill is lent for the rehearsal and the step is kept in the save.
    assert page.locator("#study").is_enabled()
    page.locator("#study").tap()
    page.wait_for_function("document.querySelector('#bookNote').textContent.includes('教材')", timeout=5000)
    assert page.evaluate(f"JSON.parse({SAVE}.data['floor-024:mastery']).read.length") == 1
    shot(page, "book-reading.png")
    # Away from the yard the same button says where to go.
    page.evaluate("test24.teleport(0,-5)")
    page.wait_for_function("document.querySelector('#study').disabled", timeout=5000)


def run(opened):
    with opened(**PHONE) as page:
        save_page(page, PHONE["viewport"], "phone-landscape")
        assert page.evaluate("test24.actions.dispatch({id:'menu.export'})") == "rejected", "the page is closed again"
    with opened(**PORTRAIT) as page:
        save_page(page, PORTRAIT["viewport"], "phone-portrait")
    with opened(**PHONE) as page:
        try:
            book(page)
        except Exception:
            shot(page, "book-learning-failed.png")
            raise
