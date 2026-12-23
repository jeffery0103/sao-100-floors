"""The near props of the second batch: cloth knots on the mist bridge rails and the fish basket at the stall's left leg.
Desktop draws the full models, a phone the _low ones, neither beyond reach. Shots (F024_TAG) to .omc/floor-024-work/target-shots/."""
import os
from pathlib import Path

SHOTS = Path(os.environ.get("F024_SHOTS_T") or Path(__file__).resolve().parents[2] / "sao-100-floors/.omc/floor-024-work/target-shots")
TAG = os.environ.get("F024_TAG", "after")
COUNT = "n => { const m = test24.scene.getObjectByName(n); return m ? (m.visible ? m.count : 0) : -1; }"
VIEWS = (("knots", 1780, 939.5, [[1779.2, 1.9, -941.2], [1786, 1.6, -940.2]]),
         ("basket", -428, 0, [[-430.4, 1.6, -0.6], [-432.4, .95, -2.3]]))


def run(opened):
    SHOTS.mkdir(parents=True, exist_ok=True)
    for kind, options in (("desktop", {"viewport": {"width": 1280, "height": 720}}),
                          ("phone", {"viewport": {"width": 844, "height": 390}, "has_touch": True, "is_mobile": True})):
        with opened(**options) as page:
            page.evaluate("window.slot = 0")
            full, low = ("", "Low") if kind == "desktop" else ("Low", "")
            for name, x, y, cam in VIEWS:
                page.evaluate(f"test24.player.set({x},.85,{-y}); window.shotCamera = {cam}")
                page.wait_for_timeout(4000)
                prop = "Knot" if name == "knots" else "Basket"
                shown, hidden = page.evaluate(COUNT, "harbor:" + prop + full), page.evaluate(COUNT, "harbor:" + prop + low)
                if TAG == "before" and shown == -1:
                    page.screenshot(path=str(SHOTS / f"{name}-{kind}-before.png"))
                    continue
                assert shown > 0 and hidden == 0, (name, kind, shown, hidden)
                page.screenshot(path=str(SHOTS / f"{name}-{kind}-{TAG}.png"))
                print(f"  {kind} {name}: {shown} drawn")
            if TAG != "before":
                # Far from both: none drawn.
                page.evaluate("test24.player.set(0,.85,-60); window.shotCamera = null")
                page.wait_for_timeout(1500)
                for n in ("Knot", "KnotLow", "Basket", "BasketLow"):
                    assert page.evaluate(COUNT, "harbor:" + n) == 0, n
