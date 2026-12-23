"""Shared launcher for the headless checks. Uses software WebGL when no GPU is present."""
import http.server, threading, functools, os, socketserver
from pathlib import Path
from playwright.sync_api import sync_playwright
HERE = Path(__file__).resolve(); DOCS = HERE.parents[4]; BASE = '/demos/floor-074/world/'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve(root=DOCS):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(root))); threading.Thread(target=s.serve_forever, daemon=True).start(); return s, f'http://127.0.0.1:{s.server_port}'
def launch(p, gpu=False):
    a = ['--ignore-gpu-blocklist', '--disable-background-networking', '--disable-component-update', '--disable-sync'] + ([] if gpu else ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    kw = {'channel': os.environ.get('BROWSER_CHANNEL', 'chrome')}
    return p.chromium.launch(args=a, **kw)
