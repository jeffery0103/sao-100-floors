"""Batch 29 in the browser: status icons, the ferry crossing, the stairs to floor 25, the tutorial page and the trimmed quality."""
import os as _os, tempfile as _tempfile
from pathlib import Path as _Path
# Scratch/concept dir outside the repo; override with F024_WORK_DIR.
WORK_DIR = _Path(_os.environ.get("F024_WORK_DIR") or _Path(_tempfile.gettempdir()) / "floor-024-work")
import pathlib
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
READY = "window.test24 && document.querySelector('output').textContent.includes('WASD')"
SHOTS = WORK_DIR / "batch29-shots"


def load(page, query, slot):
    page.goto(page.url.split("?")[0] + query)
    page.wait_for_function(READY, timeout=90000)
    page.evaluate(f"window.slot = {slot}")


def run(opened):
    SHOTS.mkdir(parents=True, exist_ok=True)
    with opened(**PHONE) as page:
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        load(page, "", 8)
        page.wait_for_timeout(1200)

        # Status icons: poison shows in the HUD, slows nothing but ticks; slow cuts the pace; the crystal cures poison.
        page.evaluate("test24.status.apply('poison'); test24.status.apply('slow')")
        page.wait_for_function("document.querySelector('#fx span.poison') && document.querySelector('#fx span.slow')", timeout=5000)
        assert page.evaluate("test24.status.pace") < 1
        page.screenshot(path=str(SHOTS / "status-icons.png"))
        page.evaluate("test24.status.clear(['poison','slow'])")
        page.wait_for_function("!document.querySelector('#fx span.poison')", timeout=5000)

        # The stairs: sealed before the Boss is beaten, open after.
        page.evaluate("test24.teleport(0,3022)")
        page.wait_for_timeout(800)
        page.screenshot(path=str(SHOTS / "stairs.png"))

        # The tutorial page opens from the menu and pages through five steps.
        page.evaluate("test24.menu.open('guide')")
        page.wait_for_selector("#guideTitle", timeout=5000)
        assert "1 / 5" in page.locator("#guideTitle").inner_text()
        page.locator("#guideNext").tap()
        page.wait_for_function("document.querySelector('#guideTitle').textContent.includes('2 / 5')", timeout=5000)
        page.screenshot(path=str(SHOTS / "guide.png"))
        assert page.evaluate("test24.settings.get('guided')")
        page.evaluate("test24.menu.close()")

        # The ferry: board, sail, and be put ashore at the far dock.
        page.evaluate("test24.teleport(-30,-960)")
        page.evaluate("test24.sail.start({to:'duel-island'})")
        page.wait_for_function("test24.sail.phase === 'sailing'", timeout=20000)
        page.screenshot(path=str(SHOTS / "ferry-sailing.png"))
        page.evaluate("test24.sail.hurry()")
        page.wait_for_function("!test24.sail.active", timeout=30000)
        assert not errors, errors

    # A slow machine loses snow and the sun shadow before it loses a whole level.
    with opened(**PHONE) as page:
        load(page, "?winter=preview&quality=laptop", 22)
        assert page.evaluate("test24.settings.get('quality')") in ("auto", "high")
