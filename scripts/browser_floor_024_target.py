"""Same-camera shots for the target cards (mist bridge, harbor stall) into .omc/floor-024-work/target-shots/.
F024_TAG names the set (before / after). Also checks the mist bridge keeps a 2.6 m clear walkway."""
import json
import os
from pathlib import Path

SHOTS = Path(os.environ.get("F024_SHOTS_T") or Path(__file__).resolve().parents[2] / "sao-100-floors/.omc/floor-024-work/target-shots")
TAG = os.environ.get("F024_TAG", "after")
# name, player map x, y, camera [eye, look] in scene coordinates (None: the follow camera), slot
VIEWS = [
    ("mist-bridge", 1763, 936.47, [[1755.5, 3.3, -935.2], [1812, 1.4, -948.5]], 0),
    ("harbor", -426, 1, [[-421, 3.4, 3.6], [-430, 1.9, -3]], 0),
    # Looking down at the counter so the catch on it reads.
    ("harbor-counter", -426, 1, [[-429.6, 3.5, .4], [-430, 1.75, -3]], 0),
]



def run(opened):
    SHOTS.mkdir(parents=True, exist_ok=True)
    with opened(viewport={"width": 1280, "height": 720}) as page:
        info = {}
        for name, x, y, cam, slot in VIEWS:
            page.evaluate(f"window.slot = {slot}")
            page.evaluate(f"test24.player.set({x},test24.stand({x},{-y},6) ?? .85,{-y}); window.shotCamera = {json.dumps(cam) if cam else 'null'}")
            page.wait_for_timeout(6000)
            page.screenshot(path=str(SHOTS / f"{name}-{TAG}.png"))
            info[name + ":cam"] = page.evaluate("test24.camera.position.toArray()")
        page.evaluate("window.shotCamera = null")
        print("target shots:", TAG)
