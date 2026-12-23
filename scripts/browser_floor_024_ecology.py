"""Who is out at which hour (ecology.js): the roster follows the clock, the herons stand on the Mist Isles, and a change of hour is made out of sight."""
import json

KNOWN = json.dumps(dict(version=1, places=["panareze", "reed-shore", "sunken-town", "mist-isles"], routes=[], charts=[]))
KINDS = "() => (foes()?.all ?? []).map(f => f.kind).sort().join()"
# The test clock shows 9 + slot/2 hours: slot 44 is the morning, 12 the afternoon, 24 the night.
HOURS = "() => test24.hours()"


def kinds(page):
    return page.evaluate(KINDS)


def run(session):
    with session() as page:
        page.evaluate("record => localStorage.setItem('floor-024:map',record)", KNOWN)
        page.reload()
        page.wait_for_function("window.test24 && document.querySelector('output').dataset.ready", timeout=120000)
        page.evaluate("() => { window.foes = () => test24.fight.probe().foes; }")
        # The isles: herons in the morning, sunning ones at noon, tidal slimes at night; no more than six anywhere.
        for slot, expect in ((12, "heron,heron"), (44, "heron,heron,heron"), (24, "slime,slime")):
            page.evaluate(f"window.slot={slot}")
            page.evaluate("test24.player.set(1850,.8,-946)")
            page.wait_for_function("foes()", timeout=90000)
            page.wait_for_function(f"({KINDS})() === '{expect}'", timeout=60000)
            page.evaluate("test24.player.set(0,.8,-100)")
            page.wait_for_function("!foes()", timeout=60000)
        # Out of sight and not fighting, the shore changes with the hour.
        page.evaluate("window.slot=44")
        page.evaluate("test24.player.set(-5,.22,-1460)")
        page.wait_for_function("foes()", timeout=90000)
        morning = kinds(page)
        assert "wolf" in morning and "crab" in morning and "moth" not in morning, morning
        page.evaluate("window.slot=24")
        page.evaluate("test24.player.set(-5,.22,-1500)")
        page.wait_for_function(f"({KINDS})().includes('moth')", timeout=90000)
        assert "crab" not in kinds(page) or "frostcrab" in kinds(page)
        assert page.evaluate("foes().all.length") <= 6
