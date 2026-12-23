"""Life-skill minigames on a phone: one herb pick, one cast and one brew, played with taps and holds on the shared panel.
Plays them when minigame-flag.js turns them on (the module is upstream now) or F024_MINIGAMES points at a copy of docs/shared/minigames;
otherwise only the flag-off page is checked."""
import os
import time
from pathlib import Path

PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
PORTRAIT = dict(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
SHOTS = Path(os.environ.get("F024_SHOTS") or Path(__file__).resolve().parents[2] / "sao-100-floors/.omc/floor-024-work/minigames-shots")
FLAG = Path(__file__).resolve().parents[1] / "docs/demos/floor-024/minigame-flag.js"
ON = bool(os.environ.get("F024_MINIGAMES")) or "minigames = true" in FLAG.read_text(encoding="utf8")
G = "test24.life.current"
# 澄's kit desk sits at the west end of her stall (life.js kitDesk), clear of the logbook.
KIT = (-433.6, 3)


def shot(page, name):
    SHOTS.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(SHOTS / f"after-{name}.png"))


def state(page):
    return page.evaluate(f"(()=>{{const g={G}; return g ? {{phase:g.phase, done:g.done, st:g.state, r:g.result()}} : null}})()")


def center(page, sel):
    b = page.locator(sel).first.bounding_box()
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def canvas_at(page, x, y):
    b = page.locator("#life canvas").bounding_box()
    return b["x"] + x * b["width"], b["y"] + y * b["height"]


def button(page, text):
    page.locator("#life .mg-row button", has_text=text).first.click()


def hold(page, down):
    x, y = center(page, "#life .mg-hold")
    page.mouse.move(x, y)
    (page.mouse.down if down else page.mouse.up)()


def wait_game(page, kind):
    # The first time, a lesson box comes first: read it and start.
    page.wait_for_function(f"test24.life.opened", timeout=10000)
    if page.evaluate("Boolean(test24.life.view())"):
        page.wait_for_function("document.querySelector('#clueDialog')?.open", timeout=5000)
        if kind == "herbs":  # 葛芸 teaches: her portrait sits by the name
            page.wait_for_function("(() => { const i = document.querySelector('#cluePortrait'); return i && !i.hidden && i.complete && i.naturalWidth === 256; })()", timeout=5000)
            shot(page, "portrait-lesson")
        page.locator("#clueChoices button", has_text="開始").first.tap()
    page.wait_for_function(f"test24.life.playing === '{kind}' && document.querySelector('#life canvas')", timeout=10000)
    page.wait_for_timeout(400)


def check_title(page):
    # The floor title sits in the strip the panel keeps free: the canvas drawing starts below it.
    head = page.locator("#life header span").bounding_box()
    cv = page.locator("#life canvas").bounding_box()
    inset = page.evaluate("(() => { const c = document.querySelector('#life canvas'); const x = c.getContext('2d'); const W = c.width; let y = 0; for (; y < 120; y++) { const d = x.getImageData(W/2, y, 1, 1).data; if (d[0] + d[1] + d[2] > 60) break; } return y * c.getBoundingClientRect().height / c.height; })()")
    assert head["y"] + head["height"] <= cv["y"] + inset + 2, (head, cv, inset)


def check_layout(page):
    box = page.locator("#life").bounding_box()
    vw, vh = page.viewport_size["width"], page.viewport_size["height"]
    assert box["x"] >= 0 and box["x"] + box["width"] <= vw + 1, box
    assert box["y"] >= 0 and box["y"] + box["height"] <= vh + 1, box
    assert not page.locator("#stick").is_visible() and not page.locator("#combat").is_visible()
    h = page.locator("#life .mg-hold").bounding_box()
    assert h["height"] >= 44, h


def play_herb(page):
    s = state(page)
    target = next(p for p in s["st"]["plants"] if p["variant"] == 0)
    page.mouse.click(*canvas_at(page, target["x"], target["y"]))
    page.wait_for_function(f"{G}.phase !== 'find'", timeout=3000)
    shot(page, "herb-phone")
    hold(page, True)
    page.wait_for_function(f"{G}.state.soil <= 0.1", timeout=6000)
    hold(page, False)
    page.wait_for_function(f"{G}.phase === 'tool'", timeout=3000)
    button(page, {"cut": "剪莖", "pinch": "摘花", "dig": "挖根"}[s["st"]["herb"]["method"]])
    end = time.time() + 30
    down = False
    while time.time() < end:
        s = state(page)
        if s is None or s["done"]:
            break
        st = s["st"]
        br, (lo, hi) = st["branch"], st["band"]
        if br is None:
            continue
        import math
        a = math.radians(br["angle"])
        px, py = 0.5 + 0.2 * math.sin(a), 0.55 - 0.2 * math.cos(a) * 16 / 9
        try:
            x, y = canvas_at(page, px, py)
        except TypeError:
            break  # finished meanwhile
        if not down and st["pressure"] < lo + 0.03:
            page.mouse.move(x, y)
            page.mouse.down()
            down = True
        elif down and st["pressure"] > (lo + hi) / 2:
            page.mouse.up()
            down = False
        page.wait_for_timeout(15)
    if down:
        page.mouse.up()


def play_fish(page):
    hold(page, True)
    page.wait_for_function(f"{G}.state.power > 0.6", timeout=4000)
    hold(page, False)
    end, down, shown, log = time.time() + 90, False, False, []
    while time.time() < end:
        s = state(page)
        if s is None or s["done"]:
            break
        st, ph = s["st"], s["phase"]
        if not log or log[-1] != ph:
            log.append(ph)
        if ph == "bite":
            if not shown:
                shot(page, "fishing-bite-phone"); shown = True
            hold(page, True); down = True
        elif ph == "fight":
            hi = st["tension"] > 0.62
            if down and hi:
                hold(page, False); down = False
            elif not down and not hi:
                hold(page, True); down = True
        page.wait_for_timeout(10)
    if down and page.locator("#life").count():
        hold(page, False)
    print("fishing phases:", log, state(page) and state(page)["r"])


def play_brew(page):
    s = state(page)
    order = s["st"]["recipe"]["order"]
    for _ in order:
        for _ in range(12):
            g = state(page)["st"]["grinding"]
            if not g or g["fineness"] >= g["target"]:
                break
            button(page, "研磨")
        button(page, "下一樣")
    page.wait_for_function(f"{G}.phase === 'brew'", timeout=3000)
    lo, hi = s["st"]["recipe"]["temp"]
    mid = (lo + hi) / 2

    def keep(t_goal, secs):
        end, down = time.time() + secs, False
        while time.time() < end:
            t = state(page)["st"]["temp"]
            if not down and t < t_goal - 1.5:
                hold(page, True); down = True
            elif down and t >= t_goal:
                hold(page, False); down = False
            page.wait_for_timeout(20)
        if down:
            hold(page, False)

    keep(mid + 2, 7)
    names = page.evaluate(f"{G}.state.recipe.orderNames")
    for n in names:
        button(page, "投入 " + n)
        keep(mid + 2, 0.6)
    shot(page, "alchemy-phone")
    stir = s["st"]["recipe"]["stir"]
    for _ in range(stir["turns"]):
        keep(mid + 1, 0.4)
        button(page, "順時針" if stir["dir"] == "cw" else "逆時針")
    button(page, "出鍋")


def go(page, x, y, label, tap=True):
    page.evaluate(f"test24.player.set({x},.8,{-y})")
    page.wait_for_function(f"document.querySelector('#inspect')?.textContent.includes('{label}')", timeout=20000)
    if tap:
        page.locator("#inspect").tap()


KIT_LABEL = "向澄領取第一套釣具"


def check_kit_prompt(page):
    # The kit desk must win over the net mender (folk-places.js) and the logbook beside it, and stay put.
    go(page, *KIT, KIT_LABEL, tap=False)
    page.wait_for_timeout(600)
    text = page.locator("#inspect").text_content()
    assert KIT_LABEL in text and "補網" not in text, text


def morning(page):
    for slot in range(48):
        page.evaluate(f"window.slot = {slot}")
        page.wait_for_timeout(60)
        if 6 <= page.evaluate("test24.hours()") < 9.5:
            return
    raise AssertionError("no morning slot")


def run(opened):
    if not ON:
        with opened(**PHONE) as page:
            assert page.evaluate("test24.life.on") is False
            assert page.evaluate("test24.life.spots().length") == 0
        print("minigames: flag off only (set F024_MINIGAMES to play them)")
        return
    # Desktop: the same prompt at the kit desk.
    with opened() as page:
        page.wait_for_function("test24.life.on", timeout=15000)
        morning(page)
        check_kit_prompt(page)
        print("kit prompt (desktop):", page.locator("#inspect").text_content())

    with opened(**PHONE) as page:
        page.wait_for_function("test24.life.on", timeout=15000)
        morning(page)
        bag = lambda i: page.evaluate(f"test24.bag.count('{i}')")

        # Herbs: the white seam leaf on the causeway replaces the 2-second bar.
        node = page.evaluate("test24.herbs.nodes().find(n => n.id === 'herb-white-seam:0').at")
        go(page, node[0], node[1], "白縫葉")
        wait_game(page, "herbs")
        check_layout(page)
        check_title(page)
        play_herb(page)
        page.wait_for_function("!test24.life.opened", timeout=10000)
        herb_ok = bag("herb-white-seam") == 1
        print("herbs:", "picked" if herb_ok else "failed", page.evaluate("test24.herbs.state('herb-white-seam:0')"))

        # Fishing at the dawn harbour with one bait, after 澄 hands out the first kit.
        check_kit_prompt(page)
        go(page, *KIT, "釣具")
        page.wait_for_function("test24.bag.hasKeyItem('f024_gear_01')", timeout=5000)
        page.evaluate("test24.bag.add('bait',1)")
        go(page, -431, -6, "釣魚")
        wait_game(page, "fishing")
        check_layout(page)
        assert bag("bait") == 0
        play_fish(page)
        page.wait_for_function("!test24.life.opened", timeout=10000)
        fish = page.evaluate("Object.keys(test24.life.record.fishing.caught)")
        print("fishing:", fish or "got away")

        # Brewing at 葛芸's stall: herbs and fee leave at the start.
        page.evaluate("test24.wallet.add(1000); test24.bag.add('herb-white-seam',2); test24.bag.add('herb-ladle-lily',1)")
        seam = bag("herb-white-seam")
        go(page, -30, 100.2, "葛芸")
        page.wait_for_function("document.querySelector('#clueDialog')?.open", timeout=5000)
        page.locator("#clueChoices button", has_text="代調").first.tap()
        page.locator("#clueChoices button", has_text="回復藥水").first.tap()
        wait_game(page, "alchemy")
        check_layout(page)
        assert bag("herb-white-seam") == seam - 2
        play_brew(page)
        page.wait_for_function("!test24.life.opened", timeout=10000)
        made = bag("potion") > 0 or bag("f024_fail_potion") == 1
        assert made, "a bottle or the failure piece"
        print("alchemy:", "potion" if bag("f024_fail_potion") == 0 else "failed brew")
        # The result banner stays 1.4 s before the panel goes (life.js), then the touch controls come back.
        page.wait_for_function("!document.body.classList.contains('mg-on')", timeout=3000)

    # Portrait: the panel sits at the bottom, full width.
    with opened(**PORTRAIT) as page:
        page.wait_for_function("test24.life.on", timeout=15000)
        page.evaluate("test24.bag.add('bait',1)")
        morning(page)
        check_kit_prompt(page)
        go(page, *KIT, "釣具")
        go(page, -431, -6, "釣魚")
        wait_game(page, "fishing")
        check_layout(page)
        check_title(page)
        shot(page, "fishing-portrait")
        page.locator("#life header button").tap()
        page.wait_for_function("!test24.life.opened", timeout=5000)
