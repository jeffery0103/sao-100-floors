"""The Mist Isles and the causeway kit: the models load near and are let go far, the isles and the roads to them can be seen
within the budget, and the kit shows its own pieces in place of the gray boxes."""
import os as _os, tempfile as _tempfile
from pathlib import Path as _Path
# Scratch/concept dir outside the repo; override with F024_WORK_DIR.
WORK_DIR = _Path(_os.environ.get("F024_WORK_DIR") or _Path(_tempfile.gettempdir()) / "floor-024-work")
import os
from pathlib import Path

SHOTS = WORK_DIR / "batch21-shots"
MIST = "(() => { let there = false; review24.scene.traverse(o => { if (o.name === 'mist-isles') there = true; }); return there; })()"
KIT = "(() => { let n = 0; review24.scene.traverse(o => { if (o.isInstancedMesh && o.name.startsWith('causeway:') && o.visible) n += o.count; }); return n; })()"
# Draws and triangles of a frame with and without this scenery (the isles, the kit and the gray boxes), shadows included.
FRAME = """async () => {
  const mine = [];
  review24.scene.traverse(o => { if (o.name === 'mist-isles' || o.name === 'causeway-kit' || o.name === 'causeway') mine.push(o); });
  const frame = () => new Promise(done => {
    window.samples = [];
    (function wait() { samples.length > 2 ? done(samples.at(-1)) : requestAnimationFrame(wait); })();
  });
  const whole = await frame();
  const was = mine.map(o => o.visible);
  mine.forEach(o => { o.visible = false; });
  const bare = await frame();
  mine.forEach((o, i) => { o.visible = was[i]; });
  return [0, whole[1] - bare[1], whole[2] - bare[2], whole[2]];
}"""
# Map x, y and the heading: the isles from the plaza and the pier, the bridges, then the causeway at its start, its platform, from far and at the sluice.
VIEWS = [("mist-plaza", 1848, 944.5, 1.57), ("mist-east", 1870, 950, 0), ("mist-west", 1830, 950, 3.14), ("mist-north", 1850, 962, -1.57),
         ("mist-pier", 1850, 934, 1.57), ("mist-bridge", 1790, 943, 0), ("causeway-start", 0, 1475, -1.57), ("causeway-platform", 0, 1924, -1.57),
         ("causeway-far", 0, 1700, -1.57), ("causeway-sluice", 0, 2370, -1.57)]


def run(opened):
    with opened() as page:
        page.goto(page.url + "?review")
        page.wait_for_function("window.test24", timeout=120000)
        asked = []
        page.on("request", lambda r: asked.append(r.url) if "mist" in r.url and r.url.endswith(".glb") else None)
        page.evaluate("test24.teleport(1000,-950)")
        page.wait_for_timeout(1200)
        assert not asked and not page.evaluate(MIST), "nothing asked 850 m away"
        page.evaluate("test24.teleport(1550,-950)")
        page.wait_for_function(MIST, timeout=60000)
        page.evaluate("test24.teleport(1000,-950)")
        page.wait_for_timeout(1200)
        assert not page.evaluate(MIST), "let go beyond 450 m"
        page.evaluate("test24.teleport(1848,-944.5)")
        page.wait_for_function(MIST, timeout=60000)
        y = page.evaluate("test24.player.y")
        assert abs(y - .8) < .1, y
    SHOTS.mkdir(parents=True, exist_ok=True)
    for level, most in (("laptop", 120000), ("phone", 50000)):
        with opened() as page:
            page.goto(page.url + "?review&quality=" + level)
            page.wait_for_function("window.test24", timeout=120000)
            for name, x, y, yaw in VIEWS:
                # The teleport lands at .8; the causeway climbs from .8 at 1468 to 3.0 at 2380.
                rise = .8 + 2.2 * (y - 1468) / 912 if name.startswith("causeway") else .8
                page.evaluate(f"test24.player.set({x},{rise},{-y})")
                page.evaluate(f"test24.face({yaw})")
                page.wait_for_timeout(2500)
                draws, triangles, whole = page.evaluate(FRAME)[1:]
                kit = page.evaluate(KIT)
                print(f"  {level} {name}: {draws} draws, {triangles} triangles (frame {whole}), {kit} kit pieces")
                assert triangles <= most, (level, name, triangles)
                if name.startswith("causeway") and name != "causeway-far":
                    assert kit > 0, (level, name)
                if level == "phone" or os.environ.get("SHOTS_ALL"):
                    page.screenshot(path=str(SHOTS / f"{level}-{name}.png"))
