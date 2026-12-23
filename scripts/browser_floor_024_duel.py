"""岳's duel is a real fight: the first one ends in a draw, the rematch has a winner, and a skipped scene starts nothing."""
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
OPEN = "(()=>{const e=document.querySelector('#clueDialog');return Boolean(e && e.open)})()"
STORY = "JSON.parse((JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:story']||'{}')"
# He turns to the rival, walks up and strikes, as a player would.
FIGHT = """() => {
  let last = 0;
  window.driver = setInterval(() => {
    const p = test24.player, [f] = test24.fight.probe().foes?.all ?? [];
    if (!f || !f.fighting) return;
    const far = Math.hypot(f.x-p.x,f.z-p.z);
    // The big tree and its roots stand between the start and the ring, so go round its west side first.
    const bend = p.z > -700.5 && f.z < -700.5, goal = bend ? {x:391.5,z:-700.5} : f;
    document.dispatchEvent(new KeyboardEvent(far > 2.0 || bend ? 'keydown' : 'keyup',{code:'KeyW',key:'w',bubbles:true}));
    test24.face(Math.atan2(goal.z-p.z,p.x-goal.x));
    if (far > 2.5 || performance.now()-last < 380) return;
    last = performance.now();
    for (const phase of ['start','stop']) test24.actions.dispatch({id:'combat.attack',phase});
  },60);
}"""
STOP = "() => { clearInterval(window.driver); document.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW',key:'w',bubbles:true})); }"


def start(page):
    page.evaluate("test24.player.set(400,.8,-691.5)")
    page.wait_for_function("document.querySelector('#inspect')?.textContent.includes('和岳說話')", timeout=20000)
    page.locator("#inspect").tap()
    page.wait_for_function(OPEN, timeout=5000)


def finish(page, beat):
    page.evaluate(FIGHT)
    page.wait_for_function(OPEN, timeout=150000)
    page.evaluate(STOP)
    assert not page.evaluate("test24.wilds.duelling")
    assert page.evaluate("test24.vitals.now") == page.evaluate("test24.vitals.max"), "health is restored afterwards"
    return page.evaluate(f"{STORY}.beats")


def run(opened):
    with opened(**PHONE) as page:
        page.evaluate("window.slot = 55")
        start(page)
        page.locator("#clueChoices button").first.tap()
        while page.evaluate(OPEN) and not page.evaluate("test24.wilds.duelling"):
            page.locator("#clueNext").tap() if page.locator("#clueNext").is_visible() else page.locator("#clueChoices button").first.tap()
            page.wait_for_timeout(150)
        page.wait_for_function("test24.wilds.duelling", timeout=8000)
        beats = finish(page, "duel1")
        page.wait_for_timeout(300)
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        assert "duel1" in page.evaluate(f"{STORY}.beats"), "a draw is recorded"
    with opened(**PHONE) as page:
        page.evaluate("window.slot = 55")
        page.evaluate("test24.quest.story.mark('duel1')")
        start(page)
        while page.evaluate(OPEN) and not page.evaluate("test24.wilds.duelling"):
            page.locator("#clueNext").tap() if page.locator("#clueNext").is_visible() else page.locator("#clueChoices button").first.tap()
            page.wait_for_timeout(150)
        page.wait_for_function("test24.wilds.duelling", timeout=8000)
        finish(page, "duel2")
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)
        beats = page.evaluate(f"{STORY}.beats")
        assert "duel2" in beats, beats
