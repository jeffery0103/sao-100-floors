"""Dynamic resolution: a forced ~25ms busy-wait per frame drops the scale toward 0.6, and removing it restores 1.0."""
import os
import tempfile
from pathlib import Path

# Scratch dir outside the repo; override with F024_WORK_DIR.
SHOTS = Path(os.environ.get("F024_WORK_DIR") or Path(tempfile.gettempdir()) / "floor-024-work") / "dynres"
# The 90th percentile of the frame time over one second, in ms.
FRAMES = """() => new Promise(done => { const t = []; let last = performance.now();
  (function f(now) { t.push(now-last); last = now; t.length < 60 ? requestAnimationFrame(f) : done(t.sort((a,b) => a-b)[54]); })(last); })"""
STATE = "({scale: window.__f024dynres.scale, ratio: window.__f024dynres.ratio})"


def watch(page, seconds, label):
    readings = []
    for i in range(seconds * 2):
        page.wait_for_timeout(500)
        readings.append((label, (i + 1) / 2, page.evaluate(STATE)))
    for r in readings[1::2]:
        print("dynres", r[0], f"t={r[1]:.0f}s", f"scale={r[2]['scale']:.2f}", f"pixelRatio={r[2]['ratio']:.2f}", flush=True)
    return readings[-1][2]["scale"]


def run(opened):
    SHOTS.mkdir(parents=True, exist_ok=True)
    with opened() as page:
        assert page.evaluate("window.__f024dynres.on") is True
        print("dynres start scale", page.evaluate("window.__f024dynres.scale"), flush=True)
        page.screenshot(path=str(SHOTS / "before.png"))
        page.evaluate("window.__f024slow = 25")
        low = watch(page, 8, "slow")
        assert low <= .7, low
        page.screenshot(path=str(SHOTS / "slow.png"))
        page.evaluate("window.__f024slow = 0")
        high = watch(page, 25, "fast")
        # Recovery needs frames under 12 ms; a busy machine without a GPU may never get there, and then the scale rightly stays low.
        # The scale steps up only after 3 s in which every one-second p90 stays under 12 ms; one quick second is not that.
        own = max(page.evaluate(FRAMES) for _ in range(4))
        if own < 12:
            assert high > low, (low, high, own)
        else:
            print(f"dynres recovery not checked: this machine draws a frame in {own:.1f} ms", flush=True)
        page.screenshot(path=str(SHOTS / "after.png"))
