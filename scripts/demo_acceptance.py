"""Shared demo acceptance: fixed-view screenshots and per-view budgets on desktop and phone.

Floors expose window.__demo = {renderer, scene, camera, setView?}. See docs/shared/acceptance/README.md.
"""
import argparse
import functools
import http.server
import json
import math
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROBE = ROOT / "docs/shared/acceptance/probe.js"
METRICS = ("draw_calls", "triangles", "texture_mb", "frame_ms_p95")
DEFAULT_IGNORE_HTTP = ("/favicon.ico",)
DEFAULT_DEVICES = {
    "desktop": {"width": 1280, "height": 720, "scale": 1, "touch": False},
    "phone": {"width": 844, "height": 390, "scale": 3, "touch": True},
}


class ConfigError(ValueError):
    pass


def is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def positive_int(data, key, default):
    v = data.get(key, default)
    if not isinstance(v, int) or isinstance(v, bool) or v <= 0:
        raise ConfigError(f"{key} must be a positive integer")
    return v


def load_config(data, demo=None):
    """Validate and normalise a config dict. Returns a new dict with every view's budgets merged."""
    if not isinstance(data, dict):
        raise ConfigError("config must be an object")
    demo = demo or data.get("demo")
    if not demo or not str(demo).endswith(".html"):
        raise ConfigError("demo must point at an .html file")
    devices = {}
    for name, dev in (data.get("devices") or DEFAULT_DEVICES).items():
        base = DEFAULT_DEVICES.get(name, DEFAULT_DEVICES["desktop"])
        merged = {**base, **dev}
        for key in ("width", "height"):
            if not isinstance(merged[key], int) or isinstance(merged[key], bool) or merged[key] <= 0:
                raise ConfigError(f"devices.{name}.{key} must be a positive integer")
        devices[name] = merged
    budgets = data.get("budgets") or {}
    for dev, limits in budgets.items():
        if dev not in devices:
            raise ConfigError(f"budgets.{dev} names an unknown device")
        check_limits(limits, f"budgets.{dev}")
    views = data.get("views")
    if not isinstance(views, list) or not views:
        raise ConfigError("views must be a non-empty list")
    names, out = set(), []
    for i, view in enumerate(views):
        name = view.get("name") if isinstance(view, dict) else None
        if not name or not all(c.isalnum() or c in "-_" for c in name):
            raise ConfigError(f"views[{i}].name must be letters, digits, - or _")
        if name in names:
            raise ConfigError(f"duplicate view name {name}")
        names.add(name)
        cam = view.get("camera")
        if cam is not None:
            for key in ("position", "target"):
                v = cam.get(key)
                if v is not None and (not isinstance(v, list) or len(v) != 3
                                      or not all(is_number(n) for n in v)):
                    raise ConfigError(f"views[{i}].camera.{key} must be three numbers")
        own = view.get("budgets") or {}
        for dev, limits in own.items():
            if dev not in devices:
                raise ConfigError(f"views[{i}].budgets.{dev} names an unknown device")
            check_limits(limits, f"views[{i}].budgets.{dev}")
        merged = {dev: {**budgets.get(dev, {}), **own.get(dev, {})} for dev in devices}
        only = view.get("devices") or list(devices)
        if any(d not in devices for d in only):
            raise ConfigError(f"views[{i}].devices names an unknown device")
        out.append({**view, "budgets": merged, "devices": only})
    return {
        "demo": str(demo).replace("\\", "/"),
        "devices": devices,
        "views": out,
        "ready_timeout_ms": positive_int(data, "ready_timeout_ms", 60000),
        "settle_ms": positive_int(data, "settle_ms", 1500),
        "sample_ms": positive_int(data, "sample_ms", 2000),
        "ignore_http": ignore_list(data.get("ignore_http")),
    }


def ignore_list(extra):
    if extra is None:
        extra = []
    if not isinstance(extra, list) or not all(isinstance(x, str) and x for x in extra):
        raise ConfigError("ignore_http must be a list of URL path suffixes")
    return list(DEFAULT_IGNORE_HTTP) + extra


def http_ignored(url, ignore):
    path = url.split("?", 1)[0].split("#", 1)[0]
    return any(path.endswith(s) for s in ignore)


def check_limits(limits, where):
    if not isinstance(limits, dict):
        raise ConfigError(f"{where} must be an object")
    for key, value in limits.items():
        if key not in METRICS:
            raise ConfigError(f"{where}.{key} is not one of {', '.join(METRICS)}")
        if not is_number(value) or value <= 0:
            raise ConfigError(f"{where}.{key} must be a positive number")


def compare(measured, limits):
    """Return a list of 'metric value > limit' for each exceeded budget. Missing measurements fail."""
    over = []
    for key, limit in limits.items():
        value = measured.get(key)
        if value is None:
            over.append(f"{key} not measured")
        elif value > limit:
            over.append(f"{key} {value:g} > {limit:g}")
    return over


def view_url(base, view):
    query = view.get("query", "").lstrip("?")
    return base + ("?" + query if query else "")


def markdown(report):
    lines = [f"# Demo acceptance: {report['demo']}", "", f"Result: **{'PASS' if report['ok'] else 'FAIL'}**", "",
             "| view | device | draw calls | triangles | texture MB | p95 ms | result |",
             "|---|---|---:|---:|---:|---:|---|"]
    fmt = lambda v, d=0: "-" if v is None else f"{v:,.{d}f}"
    for r in report["results"]:
        m = r.get("measured") or {}
        lines.append(f"| {r['view']} | {r['device']} | {fmt(m.get('draw_calls'))} | {fmt(m.get('triangles'))} | "
                     f"{fmt(m.get('texture_mb'), 1)} | {fmt(m.get('frame_ms_p95'), 1)} | "
                     f"{'ok' if not r['problems'] else '; '.join(r['problems'])} |")
    if report["errors"]:
        lines += ["", "## Page errors", ""] + [f"- {e}" for e in report["errors"]]
    return "\n".join(lines) + "\n"


def serve(root):
    handler = functools.partial(QuietHandler, directory=str(root))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def run_device(browser, cfg, base, name, dev, out, errors):
    from playwright.sync_api import Error as PlaywrightError
    ctx = browser.new_context(viewport={"width": dev["width"], "height": dev["height"]},
                              device_scale_factor=dev.get("scale", 1),
                              has_touch=dev.get("touch", False), is_mobile=dev.get("touch", False))
    ctx.add_init_script(path=str(PROBE))
    results = []
    for view in cfg["views"]:
        if name not in view["devices"]:
            continue
        page = ctx.new_page()
        tag = f"{view['name']}/{name}"
        page.on("pageerror", lambda e, t=tag: errors.append(f"{t}: {e}"))
        # Chromium also logs a console error for a failed resource; skip it when the URL is ignored.
        page.on("console", lambda m, t=tag: errors.append(f"{t}: {m.text}") if m.type == "error"
                and not http_ignored((m.location or {}).get("url", ""), cfg["ignore_http"]) else None)
        page.on("response", lambda r, t=tag: errors.append(f"{t}: HTTP {r.status} {r.url}")
                if r.status >= 400 and not http_ignored(r.url, cfg["ignore_http"]) else None)
        problems, measured = [], None
        try:
            page.goto(view_url(base, view), wait_until="load")
            page.wait_for_function("() => window.__acceptance?.ready()", timeout=cfg["ready_timeout_ms"])
            page.evaluate("v => window.__acceptance.view(v)", view)
            page.wait_for_timeout(view.get("settle_ms", cfg["settle_ms"]))
            page.evaluate("() => window.__acceptance.reset()")
            page.wait_for_timeout(view.get("sample_ms", cfg["sample_ms"]))
            measured = page.evaluate("() => window.__acceptance.sample()") or {}
            measured["texture_mb"] = page.evaluate("() => window.__acceptance.textureMB()")
            page.screenshot(path=str(out / f"{view['name']}-{name}.png"))
            problems = compare(measured, view["budgets"][name])
            if not measured.get("frames"):
                problems.append("no frames rendered")
        except PlaywrightError as exc:
            problems.append(f"browser: {str(exc).splitlines()[0]}")
        page.close()
        results.append({"view": view["name"], "device": name, "measured": measured,
                        "budgets": view["budgets"][name], "problems": problems})
        print(f"{'ok  ' if not problems else 'FAIL'} {tag} {measured}", flush=True)
    ctx.close()
    return results


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("config", type=Path, help="JSON config (see docs/shared/acceptance/example.json)")
    p.add_argument("--demo", help="override the demo path in the config, relative to the repo root")
    p.add_argument("--out", type=Path, default=Path("acceptance-out"), help="folder for screenshots and reports")
    p.add_argument("--channel", default=None, help="browser channel, e.g. msedge or chrome")
    p.add_argument("--device", action="append", help="only run these devices")
    p.add_argument("--headed", action="store_true")
    args = p.parse_args(argv)
    try:
        cfg = load_config(json.loads(args.config.read_text(encoding="utf-8")), args.demo)
    except (ConfigError, json.JSONDecodeError) as exc:
        print(f"config error: {exc}", file=sys.stderr)
        return 2
    if not (ROOT / cfg["demo"]).is_file():
        print(f"config error: {cfg['demo']} not found", file=sys.stderr)
        return 2
    from playwright.sync_api import sync_playwright
    args.out.mkdir(parents=True, exist_ok=True)
    server = serve(ROOT)
    base = f"http://127.0.0.1:{server.server_address[1]}/{cfg['demo']}"
    errors, results = [], []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel=args.channel, headless=not args.headed,
                                         args=["--use-angle=default", "--ignore-gpu-blocklist"])
            for name, dev in cfg["devices"].items():
                if args.device and name not in args.device:
                    continue
                results += run_device(browser, cfg, base, name, dev, args.out, errors)
            browser.close()
    finally:
        server.shutdown()
    report = {"demo": cfg["demo"], "results": results, "errors": errors,
              "ok": bool(results) and not errors and not any(r["problems"] for r in results)}
    (args.out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    (args.out / "report.md").write_text(markdown(report), encoding="utf-8")
    print(("PASS" if report["ok"] else "FAIL") + f" report: {args.out / 'report.md'}")
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
