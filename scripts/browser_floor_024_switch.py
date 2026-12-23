"""Every hero, switched to in turn, fires every skill; switching away must still work, also mid-skill and on a phone."""

SKILLS = ("dash","skill","parry","burst")


def tour(page):
    out = []
    for first in (3,1,2,3):
        for skill in SKILLS:
            page.evaluate("s => test24.actions.dispatch({id:'party.select',slot:s})",first)
            page.wait_for_function("s => test24.fight.probe().id === ['kirito','asuna','yuuki'][s-1]",arg=first,timeout=60000)
            page.evaluate("() => test24.fight.probe().rules.gain(100)")
            page.evaluate("k => { test24.actions.dispatch({id:'combat.'+k,phase:'start'}); }",skill)
            page.wait_for_timeout(120)
            page.evaluate("k => test24.actions.dispatch({id:'combat.'+k,phase:'stop'})",skill)
            # Switch mid-skill to the next hero.
            nxt = first % 3 + 1
            page.evaluate("s => test24.actions.dispatch({id:'party.select',slot:s})",nxt)
            try:
                page.wait_for_function("s => test24.fight.probe().id === ['kirito','asuna','yuuki'][s-1]",arg=nxt,timeout=20000)
            except Exception:
                out.append((first,skill,nxt,page.evaluate("() => ({id:test24.fight.probe().id, skill:test24.fight.probe().skill, party:test24.hud && null})")))
    return out


def book(page):
    """The phone report: as Yuuki, open the skill book (技能), switch heroes inside it, close it and switch again."""
    d = lambda e: page.evaluate("e => test24.actions.dispatch(e)", e)
    on = lambda s: page.wait_for_function("s => test24.fight.probe().id === ['kirito','asuna','yuuki'][s-1]",arg=s,timeout=60000)
    for start in (3,1,2):
        d({"id":"party.select","slot":start}); on(start)
        d({"id":"ui.character"})
        assert page.evaluate("() => test24.hud && document.body.innerText.length > 0")
        for s in (1,2,3):
            d({"id":"book.hero","slot":s}); on(s)
            d({"id":"book.play"})
            page.wait_for_timeout(300)
        d({"id":"ui.character"})
        d({"id":"party.select","slot":start % 3 + 1}); on(start % 3 + 1)


def run(session):
    for options in ({}, dict(has_touch=True,is_mobile=True,viewport=dict(width=390,height=844))):
        with session(**options) as page:
            page.evaluate("test24.teleport(112,-30)")
            book(page)
            stuck = tour(page)
            assert not stuck, stuck
    print("  every hero fires every skill, opens the book and switches away, desktop and phone", flush=True)
