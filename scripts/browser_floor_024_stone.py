"""The channel-causeway travel stone: the model stands at its stop, and its glow follows whether the stop is recorded.
Writes causeway-stone-unlit.png and causeway-stone-lit.png to minigames-shots/."""
import os
from pathlib import Path

SHOTS = Path(os.environ.get("F024_SHOTS") or Path(__file__).resolve().parents[2] / "sao-100-floors/.omc/floor-024-work/minigames-shots")
READ = """(() => {
  const stone = test24.scene.getObjectByName('causeway-stone');
  if (!stone) return null;
  let glow = null, tris = 0;
  stone.traverse(o => {
    if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count)/3;
    for (const m of [o.material].flat()) if (m?.name === 'CausewayStone_Glow') glow = m.emissiveIntensity;
  });
  const p = stone.position;
  return {at:[p.x,p.y,p.z], yaw:stone.rotation.y, glow, tris,
    usable:test24.travel.points().find(q => q.place.id === 'channel-causeway').usable};
})()"""


def look(page, name):
    # Stand back on the causeway: walking up to the stone records the stop.
    page.evaluate("test24.teleport(1,-1940); window.shotCamera = [[5.5,3.6,-1920.5],[1.6,2.4,-1924]]")
    page.wait_for_timeout(1500)
    SHOTS.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(SHOTS / name))


def run(opened):
    for search, lit in (("", False), ("?travel=all", True)):
        with opened(viewport={"width": 960, "height": 540}) as page:
            if search:
                page.goto(page.url.split("?")[0] + search)
                page.wait_for_function("window.test24", timeout=90000)
            page.wait_for_function("test24.scene.getObjectByName('causeway-stone')", timeout=30000)
            page.wait_for_timeout(500)
            r = page.evaluate(READ)
            assert r["usable"] is lit, r
            x, y, z = r["at"]
            assert abs(x - 1.6) < .01 and abs(y - 1.9) < .05 and abs(z + 1924) < .01, r
            assert abs(r["yaw"] + 3.14159 / 2) < .01 and r["tris"] <= 800, r
            assert r["glow"] == (1.6 if lit else 0), r
            look(page, f"causeway-stone-{'lit' if lit else 'unlit'}.png")
            assert page.evaluate(READ)["glow"] == r["glow"], "the shot must show the state checked"
            if not lit:
                # Walking up records the stop and lights the stone.
                page.evaluate("test24.teleport(1.6,-1921.5)")
                page.wait_for_function("test24.travel.points().find(q => q.place.id === 'channel-causeway').usable", timeout=10000)
                page.wait_for_timeout(300)
                assert page.evaluate(READ)["glow"] == 1.6
            print("causeway stone:", r)
