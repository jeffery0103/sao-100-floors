"""The skill book with real keys, clicks and fingers: opening, the demonstration beside it, another skill put on and used."""
from playwright.sync_api import expect

READY = "window.slot=6; test24.teleport(114.7,-34); test24.face(Math.PI-.3)"
BOXES = """() => [...document.querySelectorAll('#book button')].filter(b => !b.hidden).map(b => {
  const {width,height} = b.getBoundingClientRect(); return [b.textContent,width,height]; }).filter(([,w,h]) => w < 47.9 || h < 47.9)"""
FREE = "() => { const {x,y} = test24.player.clone().setY(test24.player.y+1).project(test24.camera), r = document.querySelector('#menu').getBoundingClientRect(); return {x:(x+1)/2*innerWidth,y:(1-y)/2*innerHeight,right:r.right,top:r.top}; }"


def legacy(page):
    """A save from before the mastery record keeps every skill learned, so these checks can put any skill on."""
    page.evaluate("localStorage.clear(); localStorage.setItem('floor-024:flags','{\"version\":1,\"flags\":[]}')")
    page.reload()
    page.wait_for_function("document.querySelector('output').dataset.ready === 'true'",timeout=90000)


def other(page, slot):
    """The first skill of a slot that is not in use."""
    page.locator(f"[data-key=slot-{slot}]").click()
    return page.locator("#bookList button:not(.worn)").first


def desktop(session):
    with session() as page:
        legacy(page)
        page.evaluate(READY)
        page.wait_for_function("test24.fight.probe().drawn")
        page.keyboard.press("c")
        expect(page.locator("#book")).to_be_visible()
        expect(page.locator("#skillTitle")).to_contain_text("音速衝擊")
        page.wait_for_function("test24.fight.probe().skill === '音速衝擊'")
        spot = page.evaluate("test24.player.toArray()")
        page.wait_for_function("!test24.fight.probe().skill")
        page.wait_for_function("test24.fight.probe().skill")
        state = page.evaluate("() => ({at:test24.player.toArray(),hits:test24.fight.probe().hits,energy:test24.fight.probe().energy})")
        assert state == {"at":spot,"hits":0,"energy":0}, state
        place = page.evaluate(FREE)
        assert place["x"] > place["right"]+60, place
        page.keyboard.press("Escape")
        expect(page.locator("#book")).not_to_be_visible()
        # Q from the first day, then another one in its place.
        page.keyboard.press("c")
        button = other(page,"main")
        name = button.evaluate("b => b.firstChild.textContent")
        button.click()
        expect(page.locator("#wear")).to_have_text("裝上")
        page.locator("#wear").click()
        expect(page.locator("#wear")).to_have_text("使用中")
        page.keyboard.press("c")
        expect(page.locator("#book")).not_to_be_visible()
        expect(page.locator("[data-act=main] span")).to_have_text(name)
        page.wait_for_function("!test24.fight.probe().rules.view()[1].left",timeout=15000)
        page.keyboard.press("e")
        page.wait_for_function("name => test24.fight.probe().skill === name",arg=name)
        page.wait_for_function("test24.fight.probe().hits > 0")
        # Just after a blow the book opens, but says why nothing can be changed.
        page.keyboard.press("c")
        other(page,"main").click()
        expect(page.locator("#bookNote")).to_contain_text("秒後才能更換")
        expect(page.locator("#wear")).to_be_disabled()
        expect(page.locator("#wear")).to_be_enabled(timeout=15000)
        page.keyboard.press("Escape")
        kept = page.evaluate("(JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:loadout']")
        page.reload()
        page.wait_for_function("document.querySelector('output').dataset.ready === 'true'",timeout=90000)
        assert page.evaluate("(JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:loadout']") == kept
        page.evaluate(READY)
        expect(page.locator("[data-act=main] span")).to_have_text(name)
        print(f"  desktop: {name} put on, used and kept")


def keys(session):
    with session() as page:
        legacy(page)
        page.evaluate(READY)
        page.keyboard.press("c")
        page.locator("[data-key=slot-dash]").focus()
        for key in ["ArrowDown","ArrowDown","Enter"]: page.keyboard.press(key)
        expect(page.locator("#skillTitle")).to_contain_text("格擋")
        page.wait_for_function("test24.fight.probe().poser && document.activeElement.dataset.key === 'slot-guard'")
        page.keyboard.press("ArrowRight")
        assert page.evaluate("document.activeElement.parentElement.id") == "bookList"
        # The other hero in the same slot.
        page.locator("[data-key=hero-asuna]").click()
        expect(page.locator("#skillTitle")).to_contain_text("架開",timeout=60000)
        page.keyboard.press("m")
        expect(page.locator("#mapDialog")).not_to_be_visible()
        page.keyboard.press("c")


def calm(session):
    with session(reduced_motion="reduce") as page:
        legacy(page)
        page.evaluate(READY)
        page.wait_for_function("test24.fight.probe().drawn")
        page.keyboard.press("c")
        page.wait_for_timeout(1500)
        assert page.evaluate("test24.fight.probe().skill") is None
        page.locator("#playSkill").click()
        page.wait_for_function("test24.fight.probe().skill")
        page.wait_for_function("!test24.fight.probe().skill")
        page.wait_for_timeout(1500)
        assert page.evaluate("test24.fight.probe().skill") is None


def phone(session, width, height):
    with session(has_touch=True,is_mobile=True,viewport={"width":width,"height":height}) as page:
        legacy(page)
        page.evaluate(READY)
        page.locator("#openBook").tap()
        expect(page.locator("#book")).to_be_visible()
        page.wait_for_timeout(400)
        if height < 500:
            hidden = page.evaluate("""() => { const p = document.querySelector('#book').getBoundingClientRect();
                return [...document.querySelectorAll('#bookList button')].slice(0,6).filter(b => { const r = b.getBoundingClientRect(); return r.top < p.top-1 || r.bottom > p.bottom+1; }).length; }""")
            assert hidden == 0, f"first 6 skills need scrolling: {hidden}"
        page.locator("[data-key=slot-main]").tap()
        page.locator("#bookList button:not(.worn)").last.tap()
        small = page.evaluate(BOXES)
        assert not small, small
        page.wait_for_timeout(300)
        place = page.evaluate(FREE)
        assert place["x"] > place["right"]+40 or place["y"] < place["top"]-40, place
        name = page.locator("#skillTitle").evaluate("b => b.firstChild.textContent")
        page.locator("#wear").tap()
        expect(page.locator("#wear")).to_have_text("使用中")
        page.locator("#menuClose").tap()
        expect(page.locator("[data-act=main] span")).to_have_text(name)


def run(session):
    desktop(session)
    keys(session)
    calm(session)
    for width, height in ((390,844),(844,390)): phone(session,width,height)
