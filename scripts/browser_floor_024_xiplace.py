"""Xi on the pier: only from 19:00 to 21:00 and after the main line, with a talk that keeps her, and no download otherwise."""
DONE = """localStorage.setItem('floor-024.bells',JSON.stringify({version:1,found:['logbook','buoy']}));
localStorage.setItem('floor-024.bells.map','1');"""
DAY = 48 * 7  # a clear evening
SEEN = """() => {
  let sword, body;
  review24.scene.traverse(o => { if (o.name === 'Sword_X' && o.material.opacity !== undefined) sword ??= o; if (o.isSkinnedMesh && o.material.name === 'Xi' && o.material.colorWrite) body = o; });
  if (!body) return null;
  let root = body;
  while (root.parent !== review24.scene) root = root.parent;
  return {shown:root.visible ? body.material.opacity : 0,yaw:root.rotation.y,x:root.position.x,z:root.position.z};
}"""


def at(page, hour):
    page.evaluate("h => { window.slot = h; }", DAY + (hour - 9) * 2)


def near(page):
    page.evaluate("test24.teleport(-433.8,.6)")
    page.evaluate("test24.face(0)")


# A townsman's picture is only uploaded once he walks into view, at any moment of the test.
# So everything in the scene is uploaded before counting; what is left over from her still shows.
COUNT = """() => {
  const {renderer,scene} = review24;
  scene.traverse(({material}) => { for (const m of [material].flat()) for (const t of Object.values(m ?? {})) if (t?.isTexture && t.image && !t.isRenderTargetTexture) renderer.initTexture(t); });
  return [test24.read().geometry,renderer.info.memory.textures];
}"""


def run(opened):
    with opened() as page:
        asked = []
        page.on("request", lambda r: asked.append(r.url) if "xi.glb" in r.url else None)
        prompt = page.locator("#inspect")
        # Her hour, but the quest is not done.
        at(page, 20)
        near(page)
        page.wait_for_timeout(1500)
        assert page.evaluate(SEEN) is None and not asked, asked
        page.context.add_init_script(DONE + f"window.slot = {DAY} + {(18 + 59/60 - 9) * 2};")
        page.reload()
        page.wait_for_function("window.test24", timeout=120000)
        near(page)
        page.wait_for_timeout(1500)
        assert page.evaluate(SEEN) is None and not asked, asked
        assert "18:30" in page.locator("#board").text_content()
        # Her hour, but the player is in the city.
        page.evaluate("test24.teleport(0,0)")
        at(page, 19)
        page.wait_for_timeout(1500)
        assert not asked, asked
        before = page.evaluate("test24.read().geometry")
        # Every frame is watched in the page: asking from here would miss the start on a busy machine.
        page.evaluate(f"window.rise = []; (function watch() {{ const s = ({SEEN})(); if (s) rise.push(s.shown); if (!(s?.shown === 1)) requestAnimationFrame(watch); }})()")
        near(page)
        page.wait_for_function(f"({SEEN})()?.shown === 1", timeout=60000)
        page.wait_for_timeout(2500)
        here = page.evaluate(SEEN)
        turn = page.evaluate("y => { const want = Math.atan2(test24.player.z-1.6,-436.05-test24.player.x), d = want-y; return Math.abs(Math.atan2(Math.sin(d),Math.cos(d))); }", here["yaw"])
        rise = page.evaluate("rise")
        leap = max(b - a for a, b in zip([0, *rise], rise))
        print(f"  fades in over {sum(0 < k < 1 for k in rise)} frames, at most {leap:.3f} a frame, turned to the player within {turn:.2f} rad")
        assert leap < .05 and turn < .15 and len(asked) == 1, (leap, turn, asked)
        assert prompt.text_content() == "F · 和她說話"
        # She blocks the way like everyone else.
        page.evaluate("test24.teleport(-434.2,1.6)")
        page.keyboard.down("w")
        page.wait_for_timeout(1500)
        page.keyboard.up("w")
        gap = page.evaluate("Math.hypot(test24.player.x+436.05,test24.player.z-1.6)")
        print(f"  walker stops {gap:.2f} m from her")
        assert gap > .6
        near(page)
        page.keyboard.press("f")
        dialog = page.locator("#clueDialog")
        dialog.wait_for(state="visible")
        assert page.locator("#clue").text_content() == "汐"
        at(page, 21)
        page.wait_for_timeout(4500)
        assert page.evaluate(SEEN)["shown"] == 1, "left in the middle of the talk"
        page.keyboard.press("Escape")
        dialog.wait_for(state="hidden")
        page.wait_for_function(f"({SEEN})() === null", timeout=20000)
        page.wait_for_timeout(500)
        assert prompt.is_hidden()
        # Going away frees her at once, and the next visit brings her back.
        at(page, 20)
        near(page)
        page.wait_for_function(f"({SEEN})()?.shown === 1", timeout=60000)
        page.evaluate("test24.teleport(0,0)")
        page.wait_for_function(f"({SEEN})() === null", timeout=20000)
        # The same spot and hour without her: whatever the two visits made is gone.
        page.evaluate("test24.teleport(-320,0)")
        page.wait_for_timeout(800)
        left = page.evaluate(COUNT)
        at(page, 20)
        near(page)
        page.wait_for_function(f"({SEEN})()?.shown === 1", timeout=60000)
        page.evaluate("test24.teleport(-320,0)")
        page.wait_for_function(f"({SEEN})() === null", timeout=20000)
        page.wait_for_timeout(800)
        again = page.evaluate(COUNT)
        print(f"  geometries and textures after two visits {left}, after three {again} (start {before})")
        assert again == left, (left, again)
