"""The bag filter: typed with real keys it narrows the list, keeps the focus while the page redraws, and the letters
do not walk the hero or open other panels. The box must be drawn on screen on a desktop and on a phone in landscape.
Also checks that the gear page shows STR and AGI. Shots (F024_TAG) in .omc/floor-024-work/target-shots/."""
import os
from pathlib import Path

SHOTS = Path(os.environ.get("F024_SHOTS_T") or Path(__file__).resolve().parents[2] / "sao-100-floors/.omc/floor-024-work/target-shots")
TAG = os.environ.get("F024_TAG", "after")
OPEN = "() => document.querySelector('#menu')?.open || document.querySelector('dialog#menu[open]')"


def run(opened):
    SHOTS.mkdir(parents=True, exist_ok=True)
    for name, options in (("desktop", {"viewport": {"width": 1280, "height": 720}}),
                          ("phone", {"viewport": {"width": 844, "height": 390}, "has_touch": True, "is_mobile": True})):
        with opened(**options) as page:
            page.evaluate("test24.bag.add('potion',2); test24.bag.add('bun',2); test24.bag.add('wood',3)")
            page.evaluate("test24.actions.dispatch({id:'ui.menu'})")
            page.wait_for_selector("#menu[data-page=bag]", timeout=5000)
            page.wait_for_timeout(300)
            box = page.locator("#bagFilter")
            if TAG == "before" and not box.count():
                page.screenshot(path=str(SHOTS / f"bag-{name}-before.png"))
                continue
            rect = box.bounding_box()
            view = options["viewport"]
            assert rect and rect["width"] > 40 and rect["height"] > 16, rect
            assert 0 <= rect["x"] and rect["x"] + rect["width"] <= view["width"] and 0 <= rect["y"] and rect["y"] + rect["height"] <= view["height"], rect
            # Painted, not hidden: the pixel at the middle of the box is the box itself.
            assert page.evaluate("([x,y]) => document.elementFromPoint(x,y)?.id", [rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2]) == "bagFilter"
            names = page.locator(".mpick span").all_inner_texts()
            first = names[0][0]
            where = page.evaluate("[test24.player.x,test24.player.z]")
            box.click()
            page.keyboard.type(first + "w", delay=60)
            page.keyboard.press("Backspace")
            page.wait_for_timeout(200)
            assert page.evaluate("document.activeElement?.id") == "bagFilter", "the box lost the focus"
            assert page.locator("#bagFilter").input_value() == first
            shown = page.locator(".mpick span").all_inner_texts()
            assert shown and all(first in s for s in shown), shown
            assert page.evaluate("[test24.player.x,test24.player.z]") == where, "typing walked the hero"
            assert page.locator("#menu[data-page=bag]").count() == 1, "typing left the bag page"
            page.screenshot(path=str(SHOTS / f"bag-{name}-after.png"))
            page.locator("#bagFilter").fill("")
            page.locator("#bagFilter").dispatch_event("input")
            page.wait_for_timeout(200)
            assert len(page.locator(".mpick span").all_inner_texts()) == len(names)
            if name == "desktop":
                page.evaluate("test24.actions.dispatch({id:'menu.page',page:'gear'})")
                page.wait_for_selector("#menu[data-page=gear]", timeout=5000)
                heads = page.locator("#menu h3").all_inner_texts()
                assert any("STR 84" in h and "AGI 47" in h for h in heads) and any("STR 47" in h and "AGI 84" in h for h in heads), heads
                page.screenshot(path=str(SHOTS / f"gear-stats-{TAG}.png"))
            print(f"  {name}: filter drawn at {rect['x']:.0f},{rect['y']:.0f} {rect['width']:.0f}x{rect['height']:.0f}, {len(names)} -> {len(shown)} items for '{first}'")
