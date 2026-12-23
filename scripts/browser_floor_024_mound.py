"""A low turf mound on the west satellite isle is walked over with real keys: the hero rises to its top and comes down again.
Saves mound-walk-after.png (the hero on the mound) to .omc/floor-024-work/target-shots/."""
import os
from pathlib import Path

SHOTS = Path(os.environ.get("F024_SHOTS_T") or Path(__file__).resolve().parents[2] / "sao-100-floors/.omc/floor-024-work/target-shots")


def run(opened):
    with opened(viewport={"width": 960, "height": 540}) as page:
        page.evaluate("window.slot=0; test24.player.set(1812.56,.85,-948.2)")
        page.wait_for_timeout(4000)
        page.evaluate("test24.player.set(1812.56,.85,-948.2); test24.face(1.57)")
        page.wait_for_timeout(200)
        page.keyboard.down("w")
        heights, shot = [], False
        # Sample until the hero is back on the flat after the top (or 4 s): a busy machine walks the same path in more wall-clock time,
        # so a fixed number of samples could stop while the hero is still coming down.
        for i in range(66):
            page.wait_for_timeout(60)
            y = page.evaluate("test24.player.y")
            heights.append(y)
            if max(heights) > 1.0 and abs(y - .8) < .01:
                break
            if not shot and y > 1.05:
                SHOTS.mkdir(parents=True, exist_ok=True)
                page.evaluate("window.shotCamera=[[1809,2.3,-943.8],[1812.56,1.3,-945.9]]")
                page.wait_for_timeout(40)
                page.screenshot(path=str(SHOTS / "mound-walk-after.png"))
                page.evaluate("window.shotCamera=null")
                shot = True
        page.keyboard.up("w")
        top, end = max(heights), heights[-1]
        assert top > 1.0 and abs(end - .8) < .01 and abs(heights[0] - .8) < .01, heights
        assert -page.evaluate("test24.player.z") < 945.5, "did not get past the mound"
        print(f"  over the mound: up to {top:.2f} m and back to {end:.2f} m")
