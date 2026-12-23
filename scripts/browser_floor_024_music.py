"""Music and quest board in a real browser. Usage: browser_floor_024_music.py [picture folder]"""
import sys
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_024 import Handler, ROOT
from browser_floor_024_travel import Game

PLAYING = "[test24.music.playing, test24.ambient.playing.sort()]"


class Quiet(Handler):
    def handle(self):
        try:
            super().handle()
        except ConnectionError:
            pass


def check(browser, url, out=None):
    # winter=off: the year-end event plays its own town piece, so the calendar must not decide this check.
    game = Game(browser, url, query="?map=review&winter=off")
    page = game.page
    page.evaluate("window.slot=2")

    def expect(track, label, bed=None, wait=12000):
        try:
            page.wait_for_function("([t,b]) => { const [p,a] = %s; return p === t && (b === null || a.includes(b)); }" % PLAYING, arg=[track, bed], timeout=wait)
        except Exception:
            raise AssertionError((label, track, bed, page.evaluate(PLAYING), game.errors[:3]))
        print("PASS", label)

    game.stand(-11, -8, .9)
    page.wait_for_timeout(800)
    assert page.evaluate(PLAYING)[0] is None, "music before the first action"
    page.keyboard.press("w")
    expect("town-day", "city track starts after the first key", "amb-plaza-crowd")
    game.stand(112, -30)
    expect("field-combat", "fight track takes over in the training yard")
    game.stand(0, -12)
    expect("town-day", "city track returns")
    page.evaluate("test24.send({id:'sound.toggle'})")
    assert not page.evaluate("Boolean(test24.sound.line)"), "the sound switch silences everything"
    page.evaluate("test24.send({id:'sound.toggle'})")
    expect("town-day", "the sound switch brings it back")
    game.stand(395, -694)
    expect("harbor", "harbor theme and beds on the lake", "amb-lake-wave")
    game.stand(0, -1460)
    expect("field-explore", "field theme in the reed shore", "amb-reeds")

    if out:
        out.mkdir(parents=True, exist_ok=True)
        for name, slot, spot, cam in [
            ("board-day", 2, (-13.6, 14.6, 0), [[-10.4, 2.3, 12.2], [-16, 1.9, 18]]),
            ("board-wide", 2, (-13.6, 14.6, 0), [[0, 2.6, -1], [-15, 2, 17]]),
            ("board-near", 2, (-11, 11, 0), [[-14.4, 2.1, 15.6], [-16.5, 2.1, 18.5]]),
            ("board-night", 24, (-13.6, 14.6, 0), [[-10.4, 2.3, 12.2], [-16, 1.9, 18]])]:
            page.evaluate("([s,c])=>{window.slot=s;window.shotCamera=c}", [slot, cam])
            game.stand(*spot)
            page.wait_for_timeout(2500)
            page.screenshot(path=out/f"{name}.jpg", type="jpeg", quality=86)
            now = game.read()
            print(name, now["draws"], "draws", now["triangles"], "triangles")
        page.evaluate("window.shotCamera=null")
    # The board must stop the walker.
    game.stand(-14.4, 16.2, 0)
    closest = page.evaluate("""async () => { let least = 99;
      for (const [x,z] of [[-14.4,16.2],[-19.4,18.5],[-16.5,21.4]]) for (const key of ['w','a','s','d']) {
        test24.teleport(x,z); dispatchEvent(new KeyboardEvent('keydown',{key,code:'Key'+key.toUpperCase(),bubbles:true}));
        const end = performance.now()+1600;
        while (performance.now() < end) { const p = test24.read(); least = Math.min(least,Math.hypot(p.x+16.5,p.z-18.5)); await new Promise(requestAnimationFrame); }
        dispatchEvent(new KeyboardEvent('keyup',{key,code:'Key'+key.toUpperCase(),bubbles:true}));
      } return least; }""")
    assert 1.2 <= closest < 2.2, ("walker and quest board", closest)
    print("PASS the quest board stops the walker at", round(closest, 2), "m")
    game.close()


def run(session):
    """Entry point for browser_floor_024.py. The test needs its own fixture, so it opens its own page."""
    check(*session.args)


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT/"docs")))
    Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge")
        check(browser, f"http://127.0.0.1:{server.server_port}/demos/floor-024/", out)
        browser.close()


if __name__ == "__main__":
    main()
