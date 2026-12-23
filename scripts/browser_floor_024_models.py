"""The figures of the floor: the keepers and the blades load with the page, the monsters and the guardian with their grounds, the year-end
decorations follow ?winter, and the floor's own Kirito, Asuna and Yuuki, switched with 1, 2 and 3."""

READY = "window.test24 && document.querySelector('output').textContent.includes('WASD')"
LOADED = "name => performance.getEntriesByType('resource').some(r => r.name.includes(name))"


def loaded(page, name, timeout=60000):
    page.wait_for_function(f"({LOADED})({name!r})", timeout=timeout)


def run(opened):
    with opened() as page:
        page.add_init_script("performance.setResourceTimingBufferSize(2000)")
        page.goto(page.url.split("?")[0] + "?winter=on")
        page.wait_for_function(READY, timeout=120000)
        for name in ("npc_cheng.glb", "npc_hoen.glb", "arms.glb", "smithy.glb", "tailor.glb", "winter_mast.glb"):
            loaded(page, name)
        loaded(page, "hero_kirito")
        # The monsters of a ground come with the ground, once the player is near its stone.
        page.evaluate("test24.teleport(-30,-1460)")
        for name in ("winter_crab.glb", "monsters/monster_crab.glb", "monsters/monster_reedshade_wolf.glb"):
            loaded(page, name)
        page.evaluate("test24.teleport(1033,-1856)")
        loaded(page, "monsters/monster_lockguard.glb")
        # Every figure stands on something and plays its clip.
        page.evaluate("test24.teleport(-30,-1460)")
        page.wait_for_timeout(800)
        page.evaluate("test24.teleport(-114,-28)")
        loaded(page, "npc_daiheng.glb")
        page.evaluate("test24.teleport(-16,-20)")
        loaded(page, "xmas_fir")
        # The guardian is brought in from its stone in the lock chamber, not with the page.
        page.evaluate("test24.teleport(-14,-2940)")
        loaded(page, "boss.glb")

        for key, name in (("Digit2", "hero_asuna"), ("Digit3", "hero_yuuki")):
            # A switch asked for while the last figure is still being set up is ignored.
            page.wait_for_timeout(3000)
            page.keyboard.press(key)
            loaded(page, name)
        page.wait_for_timeout(500)
        assert "載入失敗" not in page.locator("output").text_content()
