import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from demo_acceptance import ConfigError, check_limits, compare, http_ignored, load_config, markdown, view_url

BASE = {"demo": "docs/demos/floor-xxx/index.html", "views": [{"name": "gate"}]}


class ConfigTest(unittest.TestCase):
    def test_view_budget_overrides_device_budget(self):
        cfg = load_config({**BASE, "budgets": {"phone": {"triangles": 50000, "draw_calls": 100}},
                           "views": [{"name": "gate", "budgets": {"phone": {"triangles": 60000}}}]})
        self.assertEqual(cfg["views"][0]["budgets"]["phone"], {"triangles": 60000, "draw_calls": 100})
        self.assertEqual(cfg["views"][0]["budgets"]["desktop"], {})

    def test_default_devices(self):
        cfg = load_config(BASE)
        self.assertTrue(cfg["devices"]["phone"]["touch"])
        self.assertFalse(cfg["devices"]["desktop"]["touch"])

    def test_demo_override(self):
        self.assertEqual(load_config(BASE, "docs\\demos\\a\\index.html")["demo"], "docs/demos/a/index.html")

    def test_rejects(self):
        bad = [
            {**BASE, "demo": "x.js"},
            {**BASE, "views": []},
            {**BASE, "views": [{"name": "a"}, {"name": "a"}]},
            {**BASE, "views": [{"name": "a b"}]},
            {**BASE, "budgets": {"phone": {"fps": 30}}},
            {**BASE, "budgets": {"phone": {"triangles": -1}}},
            {**BASE, "budgets": {"watch": {"triangles": 1}}},
            {**BASE, "views": [{"name": "a", "camera": {"position": [1, 2]}}]},
            {**BASE, "views": [{"name": "a", "devices": ["tv"]}]},
        ]
        for data in bad:
            with self.assertRaises(ConfigError, msg=data):
                load_config(data)


    def test_rejects_nan_and_infinity_limits(self):
        for v in (math.nan, math.inf, -math.inf):
            with self.assertRaises(ConfigError, msg=v):
                check_limits({"triangles": v}, "b")
            with self.assertRaises(ConfigError, msg=v):
                load_config({**BASE, "budgets": {"phone": {"triangles": v}}})

    def test_rejects_bool_and_non_finite_types(self):
        bad = [
            {**BASE, "devices": {"phone": {"width": True}}},
            {**BASE, "devices": {"desktop": {"height": False}}},
            {**BASE, "views": [{"name": "a", "camera": {"position": [True, 0, 0]}}]},
            {**BASE, "views": [{"name": "a", "camera": {"target": [0, math.nan, 0]}}]},
            {**BASE, "views": [{"name": "a", "camera": {"target": [0, 0, math.inf]}}]},
        ]
        for data in bad:
            with self.assertRaises(ConfigError, msg=data):
                load_config(data)

    def test_bad_timeouts_raise_config_error(self):
        for key in ("ready_timeout_ms", "settle_ms", "sample_ms"):
            for v in (None, "abc", True, -5, 1.5):
                with self.assertRaises(ConfigError, msg=(key, v)):
                    load_config({**BASE, key: v})
        self.assertEqual(load_config(BASE)["ready_timeout_ms"], 60000)

    def test_favicon_404_ignored_by_default(self):
        ignore = load_config(BASE)["ignore_http"]
        self.assertTrue(http_ignored("http://h/favicon.ico", ignore))
        self.assertTrue(http_ignored("http://h/favicon.ico?v=2", ignore))
        self.assertFalse(http_ignored("http://h/docs/a/model.glb", ignore))
        extra = load_config({**BASE, "ignore_http": ["/missing.ogg"]})["ignore_http"]
        self.assertTrue(http_ignored("http://h/a/missing.ogg", extra))
        with self.assertRaises(ConfigError):
            load_config({**BASE, "ignore_http": "favicon.ico"})


class CompareTest(unittest.TestCase):
    def test_pass_and_fail(self):
        self.assertEqual(compare({"triangles": 50000}, {"triangles": 50000}), [])
        self.assertEqual(compare({"triangles": 50001}, {"triangles": 50000}), ["triangles 50001 > 50000"])

    def test_missing_measurement_fails(self):
        self.assertEqual(compare({}, {"draw_calls": 10}), ["draw_calls not measured"])

    def test_url_and_report(self):
        self.assertEqual(view_url("http://h/i.html", {"query": "?t=1"}), "http://h/i.html?t=1")
        self.assertEqual(view_url("http://h/i.html", {}), "http://h/i.html")
        text = markdown({"demo": "d", "ok": False, "errors": ["boom"], "results": [
            {"view": "v", "device": "phone", "measured": {"triangles": 3}, "problems": ["x"]}]})
        self.assertIn("FAIL", text)
        self.assertIn("| v | phone | - | 3 |", text)


if __name__ == "__main__":
    unittest.main()
