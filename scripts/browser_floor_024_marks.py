"""The minimap in town on a phone: shops, the inn, the board and the people with errands are marked once the circle zooms in on the town."""
import os
import tempfile
from pathlib import Path

PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
# Scratch dir outside the repo; override with F024_WORK_DIR.
SHOTS = Path(os.environ.get("F024_WORK_DIR") or Path(tempfile.gettempdir()) / "floor-024-work") / "marks"
MINI = "canvas[width='256']"
# Pixels of the given glyph colour inside the minimap (the shop mark, the inn mark).
COLOUR = """([r, g, b]) => { const c = document.querySelector("canvas[width='256']"), d = c.getContext('2d').getImageData(0, 0, 256, 256).data;
  let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i]-r) < 6 && Math.abs(d[i+1]-g) < 6 && Math.abs(d[i+2]-b) < 6) n++; return n; }"""


def run(opened):
    SHOTS.mkdir(parents=True, exist_ok=True)
    with opened(**PHONE) as page:
        page.evaluate("test24.player.set(-60,.8,-20)")
        page.wait_for_timeout(3500)
        assert page.locator(MINI).count() == 1
        assert page.evaluate(COLOUR, [0xf2, 0xc5, 0x85]) > 20, "shop marks on the minimap"
        page.locator(MINI).screenshot(path=str(SHOTS / "minimap-town.png"))
        page.screenshot(path=str(SHOTS / "phone-town.png"))
        print("marks shots in", SHOTS, flush=True)
