"""The new figures are the only ones: Yuuki, the new Kirito and the new Asuna fight monsters like the others, with no switch in the address."""

READY = "window.test24 && document.querySelector('output').textContent.includes('WASD')"


def run(session):
    with session() as page:
        for hero, key in (("kirito", None), ("asuna", "Digit2"), ("yuuki", "Digit3")):
            page.goto(page.url.split("?")[0] + "?foes=wolf")
            page.wait_for_function(READY, timeout=120000)
            if key:
                page.keyboard.press(key)
            page.wait_for_function(f"test24.fight.probe().id === '{hero}'", timeout=60000)
            assert page.evaluate("Boolean(test24.fight.probe().poser.bone('head').parent.parent.parent.getObjectByName('TipsR'))"), hero
            page.evaluate("test24.teleport(112,-30)")
            page.wait_for_function("document.querySelector('#hp b').textContent < 6494", timeout=60000)
            page.evaluate("""() => { const t = setInterval(() => {
              test24.actions.dispatch({id:'combat.attack',phase:'start'}); test24.actions.dispatch({id:'combat.attack',phase:'stop'});
              if (test24.fight.probe().foes.all.some(f => f.health < f.spec.health)) clearInterval(t); },200) }""")
            page.wait_for_function("test24.fight.probe().foes.all.some(f => f.health < f.spec.health)", timeout=60000)
        assert page.evaluate("localStorage.length === 0 || !Object.values(localStorage).includes('yuuki')")
    print("  kirito, asuna, yuuki: loaded by default, each hits a wolf and is hit by it", flush=True)
