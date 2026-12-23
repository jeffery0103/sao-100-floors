"""Mouse, keyboard and thumb buttons send the combat actions, and dragging only turns the camera."""
import time

ACTS = ("attack","dodge","dash","main","guard","burst")

# Stands in for the fight: takes every combat action and writes it down.
RECORD = """() => {
  const {actions,hud} = test24, {dispatch} = actions;
  window.sent = [];
  actions.dispatch = e => {
    if (!/^combat|sprint/.test(e.id)) return dispatch(e);
    sent.push(e.id.split('.')[1]+':'+(e.phase ?? 'fire'));
    return window.refuse ? 'rejected' : 'accepted';
  };
  if (test24.fight) test24.fight.view = () => ({ready:true});
  hud.render({combat:{ready:true}});
}"""


def sent(page):
    return page.evaluate("sent.splice(0)")


def expect_sent(page, want, what):
    got = sent(page)
    assert got == want, f"{what}: {got}, wanted {want}"


# Playwright releases the button only after the page has answered the press, so a pause while the first pictures are
# drawn would turn a click into a long press.
CALM = """() => new Promise(done => {
  let last = performance.now(), calm = 0;
  requestAnimationFrame(function next() {
    const now = performance.now();
    calm = now-last < 60 ? calm+1 : 0;
    last = now;
    calm < 40 ? requestAnimationFrame(next) : done();
  });
})"""


def mouse(session):
    with session() as page:
        page.evaluate(CALM)
        page.evaluate("""() => addEventListener('contextmenu',e => { window.menu = e.defaultPrevented; })""")
        page.evaluate(RECORD)
        yaw = page.evaluate("test24.actions.yaw")
        page.mouse.move(640,300)
        # A busy machine can stretch one press past the 250 ms confirm window (pointer-intent.js); that press
        # rightly becomes a cancel, so it is clicked again. Only a short press that still cancels is a failure.
        for i in range(20):
            for tries in range(4):
                t = time.monotonic()
                page.mouse.down()
                page.mouse.move(643,301)
                page.mouse.up()
                page.mouse.move(640,300)
                slow = time.monotonic()-t > .2
                got = sent(page)
                if got == ["attack:start","attack:stop"]:
                    break
                assert slow and got in (["attack:start","attack:cancel"],[]), f"click {i}: {got}"
                page.evaluate(CALM)
            else:
                raise AssertionError(f"click {i} stayed slow")
        assert page.evaluate("test24.actions.yaw") == yaw, "clicks turned the camera"

        page.mouse.down()
        page.mouse.move(840,300,steps=10)
        page.mouse.up()
        assert "attack:stop" not in sent(page), "a drag attacked"
        turned = page.evaluate("test24.actions.yaw")-yaw
        assert abs(turned+1.6) < 1e-6, f"200 px turned {turned}"

        page.mouse.move(640,300)
        page.mouse.down()
        page.wait_for_timeout(400)
        page.mouse.up()
        expect_sent(page,["attack:start","attack:cancel"],"long hold")

        # A short click of the right button dodges. Dragged or held it belongs to the camera.
        yaw = page.evaluate("test24.actions.yaw")
        for _ in range(10):
            page.mouse.click(640,300,button="right")
        expect_sent(page,["sprint:fire"]*10,"right clicks")
        page.mouse.down(button="right")
        page.mouse.move(740,300,steps=4)
        page.mouse.up(button="right")
        expect_sent(page,[],"right drag")
        assert abs(page.evaluate("test24.actions.yaw")-yaw+.8) < 1e-6, "the right button does not turn the camera"
        page.mouse.down(button="right")
        page.wait_for_timeout(400)
        page.mouse.up(button="right")
        expect_sent(page,[],"right held")
        assert page.evaluate("window.menu") is True, "the context menu opened"
        # Both buttons down turn the camera once.
        yaw = page.evaluate("test24.actions.yaw")
        page.mouse.down(button="right")
        page.mouse.down()
        page.mouse.move(640,300,steps=4)
        page.mouse.up()
        page.mouse.up(button="right")
        assert abs(page.evaluate("test24.actions.yaw")-yaw-.8) < 1e-6 and not {"attack:stop","sprint:fire"} & set(sent(page)), "both buttons"

        for key, want in (("q",["dash:fire"]),("e",["skill:fire"]),("t",["burst:fire"]),("r",["parry:start","parry:stop"]),
                          ("Shift",["sprint:start","sprint:stop"]),("n",["sprint:start","sprint:stop"])):
            page.keyboard.press(key)
            expect_sent(page,want,key)
        page.keyboard.down("Shift")
        page.keyboard.down("n")
        page.keyboard.up("Shift")
        expect_sent(page,["sprint:start"],"N takes over from Shift")
        page.evaluate("dispatchEvent(new Event('blur'))")
        page.keyboard.up("n")
        expect_sent(page,["sprint:stop"],"running ends with the focus")

        page.evaluate("window.refuse = true")
        page.mouse.click(740,300,delay=80)
        expect_sent(page,["attack:start"],"click while an attack waits")
        page.evaluate("window.refuse = false")

        page.keyboard.down("r")
        page.evaluate("dispatchEvent(new Event('blur'))")
        page.keyboard.up("r")
        expect_sent(page,["parry:start","parry:stop"],"focus lost")
        page.keyboard.down("r")
        page.keyboard.press("m")
        expect_sent(page,["parry:start","parry:stop"],"map opened")
        page.keyboard.up("r")
        page.keyboard.press("Escape")
        for act, shown in (("dash",True),("main",True),("guard",True),("burst",True),("attack",False),("dodge",False)):
            assert page.locator(f"[data-act={act}]").is_visible() == shown, f"{act} on a desktop"


def phone(session, width, height):
    with session(has_touch=True,is_mobile=True,viewport=dict(width=width,height=height)) as page:
        assert not page.locator("#combat").is_visible(), "buttons without a fight"
        page.evaluate(RECORD)
        page.evaluate("test24.teleport(-430,0)")
        page.locator("#inspect").wait_for()
        boxes = {name:page.locator(selector).bounding_box() for name, selector in (
            ("stick","#stick"),("prompt","#inspect"),("map","#minimap"),("panel","aside"),
            *((act,f"[data-act={act}]") for act in ACTS))}
        for name, a in boxes.items():
            assert a["x"] >= 0 and a["y"] >= 0 and a["x"]+a["width"] <= width and a["y"]+a["height"] <= height, f"{name} off screen"
            assert name not in ACTS or min(a["width"],a["height"]) >= 48, f"{name} is too small"
            for other, b in boxes.items():
                if name >= other or {name,other} <= {"map","panel"}:
                    continue
                apart = (a["x"]+a["width"] <= b["x"] or b["x"]+b["width"] <= a["x"]
                         or a["y"]+a["height"] <= b["y"] or b["y"]+b["height"] <= a["y"])
                round_pair = {name,other} <= set(ACTS)
                if round_pair:
                    gap = ((a["x"]+a["width"]/2-b["x"]-b["width"]/2)**2+(a["y"]+a["height"]/2-b["y"]-b["height"]/2)**2)**.5
                    apart = gap >= (a["width"]+b["width"])/2+4
                assert apart, f"{name} covers {other} at {width}x{height}"
        for act, want in (("attack","attack:fire"),("dash","dash:fire"),("main","skill:fire"),("burst","burst:fire"),("dodge","sprint:fire")):
            page.locator(f"[data-act={act}]").tap()
            expect_sent(page,[want],act)
        page.touchscreen.tap(width/2,height*.4)
        expect_sent(page,[],"tap on the picture")

        # One thumb walks while the other guards, and letting go of one leaves the other.
        cdp = page.context.new_cdp_session(page)
        middle = lambda b, dy=0: dict(x=b["x"]+b["width"]/2,y=b["y"]+b["height"]/2+dy)
        stick, guard = dict(id=1,**middle(boxes["stick"],-40)), dict(id=2,**middle(boxes["guard"]))
        touch = lambda kind, *points: cdp.send("Input.dispatchTouchEvent",dict(type=kind,touchPoints=list(points)))
        touch("touchStart",stick)
        touch("touchStart",stick,guard)
        page.wait_for_function("sent.includes('parry:start') && test24.actions.forward > .9")
        touch("touchEnd",guard)
        page.wait_for_function("sent.includes('parry:stop')")
        assert page.evaluate("test24.actions.forward") > .9, "releasing the guard stopped the walk"
        touch("touchEnd")
        page.wait_for_function("test24.actions.forward === 0")


def run(session):
    mouse(session)
    for size in ((390,844),(844,390),(320,568)):
        phone(session,*size)
