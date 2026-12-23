"""共用登入動畫：音訊還在等待恢復時按 SKIP，不可留下未處理的錯誤；其他錯誤仍要看得到。

python scripts/browser_link_start_login.py
"""
from functools import partial
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server

# 讓 resume() 一直等待：skip 後由 close() 使它失敗，和瀏覽器在忙碌時的行為相同
PENDING = """(broken) => { const Real = window.AudioContext; window.__audio = { made: 0, resumed: 0, closed: 0 };
  window.AudioContext = class extends Real { constructor() { super(); this.fail = []; window.__audio.made++; }
    get state() { return this.done ? 'closed' : 'suspended'; }
    resume() { window.__audio.resumed++; return broken ? Promise.reject(new Error('audio device lost')) : new Promise((_, no) => this.fail.push(no)); }
    close() { this.done = true; window.__audio.closed++; for (const no of this.fail) no(new DOMException('AudioContext is closed.', 'InvalidStateError')); return Promise.resolve(); } }; }"""


def run(b, base, broken):
    page = b.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "/shared/link-start-login.js")
    page.set_content("<body></body>")
    page.evaluate(PENDING, broken)
    page.evaluate("import('/shared/link-start-login.js').then((m) => { m.launchLinkStartLogin({ floorNumber: 1, floorTitle: 'test', playerId: 'TEST' }).then((r) => { window.__result = r; }); })")
    page.wait_for_function("window.__audio.resumed > 0", timeout=15000)
    page.evaluate("document.querySelector('.sao-ls-skip').click()")
    page.wait_for_function("window.__audio.closed > 0", timeout=5000)
    page.wait_for_timeout(200)
    assert page.evaluate("window.__result.skipped") is True
    assert page.locator(".sao-ls-skip").count() == 0
    page.close()
    return errors


def main():
    srv = Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs")))
    Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}"
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        errors = run(b, base, False)
        assert not errors, f"skipping left errors: {errors}"
        errors = run(b, base, True)
        assert errors and all("audio device lost" in e for e in errors), f"real audio error was hidden: {errors}"
        b.close()
    print("browser_link_start_login: OK")


if __name__ == "__main__":
    main()
