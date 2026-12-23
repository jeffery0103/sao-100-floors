"""AI-assisted (Claude Code), reviewed by jeffery0103.

Checks the optional v1.0 additions in systems/save-schema.json (RFC #386):
existing v1.0 saves stay valid (including floor 84's, whose world_flags keys
are f084_*), and the shared-module fixture passes. The flag_fNNN_* naming rule
is checked by save.js when a floor writes, not by the schema.
Run from the repo root: python docs/shared/aincrad-save/tests/test_save_schema.py -v
Needs jsonschema (pinned in systems/creatures/requirements.txt).
"""
import copy
import json
import unittest
from pathlib import Path

from jsonschema import Draft202012Validator

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
SCHEMA = json.loads((ROOT / "systems/save-schema.json").read_text(encoding="utf-8"))
FIXTURE = json.loads((HERE / "fixtures/aincrad-save-mixed-floors.json").read_text(encoding="utf-8"))
# Same shape as docs/demos/floor-084/runtime/hud-audio.js write() at 0637add
F084_V10 = json.loads((HERE / "fixtures/floor-084-v10-save.json").read_text(encoding="utf-8"))
V10_SAVE = {
    "schema_version": "1.0",
    "player": {"handle": "PLAYER", "level": 34, "exp": 0, "hp": 5800, "hp_max": 5800, "col": 0, "cursor_color": "Green"},
    "progression": {"current_floor": 15, "unlocked_floors": [1, 15], "cleared_bosses": [15]},
    "inventory": {"equipped": {"main_hand": None}, "items": [{"item_id": "tide-cleaver", "qty": 1, "durability": 400}], "crystals": {"healing": 2}},
    "world_flags": {"flag_f015_boss_cleared": True},
}


class SaveSchemaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Draft202012Validator.check_schema(SCHEMA)
        cls.v = Draft202012Validator(SCHEMA)

    def errors(self, doc):
        return [e.message for e in self.v.iter_errors(doc)]

    def test_v10_save_still_valid(self):
        self.assertEqual(self.errors(V10_SAVE), [])

    def test_shared_module_fixture_valid(self):
        self.assertEqual(self.errors(FIXTURE), [])

    def test_unknown_top_level_and_item_fields_kept_valid(self):
        doc = copy.deepcopy(V10_SAVE)
        doc["vale032_market"] = {"mode": "trial"}
        doc["inventory"]["items"][0]["x_floor_note"] = 1
        self.assertEqual(self.errors(doc), [])

    def test_version_strings(self):
        for ok in ("1.0", "1.1"):
            self.assertEqual(self.errors({**V10_SAVE, "schema_version": ok}), [])
        self.assertTrue(self.errors({**V10_SAVE, "schema_version": "2.0"}))

    def test_floor084_v10_save_still_valid(self):
        self.assertEqual(self.errors(F084_V10), [])

    def test_digest_fields_are_optional_strings(self):
        self.assertEqual(self.errors({**V10_SAVE, "save_meta": {"digest": "0123456789abcdef", "legacy_digest": "0123456789abcdef", "save_id": "0123456789abcdef"}}), [])
        for key in ("digest", "legacy_digest", "save_id"):
            with self.subTest(key=key):
                self.assertTrue(self.errors({**V10_SAVE, "save_meta": {key: 5}}))

    def test_flag_names_not_enforced_by_schema(self):
        # v1.0 never restricted world_flags keys; save.js enforces flag_fNNN_* on write
        for other in ("boss_cleared", "flag_f15_x", "f084_story"):
            with self.subTest(other=other):
                doc = copy.deepcopy(V10_SAVE)
                doc["world_flags"][other] = True
                self.assertEqual(self.errors(doc), [])
        doc = copy.deepcopy(V10_SAVE)
        doc["world_flags"]["flag_f015_x"] = None
        self.assertTrue(self.errors(doc), "flag values are still typed")

    def test_key_items(self):
        doc = copy.deepcopy(V10_SAVE)
        doc["key_items"] = [{"item_id": "item-f021-soran-heirloom-flute", "qty": 1, "from_floor": 94}]
        self.assertEqual(self.errors(doc), [])
        doc["key_items"][0]["qty"] = 2
        self.assertTrue(self.errors(doc))

    def test_item_category_and_indestructible(self):
        doc = copy.deepcopy(V10_SAVE)
        doc["inventory"]["items"][0].update(category="equipment", indestructible=False, key_item=False)
        self.assertEqual(self.errors(doc), [])
        doc["inventory"]["items"][0]["key_item"] = "yes"
        self.assertTrue(self.errors(doc))
        doc["inventory"]["items"][0]["key_item"] = False
        doc["inventory"]["items"][0]["category"] = "weapon"
        self.assertTrue(self.errors(doc))

    def test_item_from_floor_and_obtained_at_not_validated(self):
        # older saves may already use these names with other types
        doc = copy.deepcopy(V10_SAVE)
        doc["inventory"]["items"][0].update(from_floor="town", obtained_at_iso=0)
        self.assertEqual(self.errors(doc), [])
        fields = SCHEMA["properties"]["inventory"]["properties"]["items"]["items"]["properties"]
        for name in ("from_floor", "obtained_at_iso"):
            self.assertEqual(list(fields[name]), ["description"])

    def test_floor_world_must_be_object(self):
        doc = copy.deepcopy(V10_SAVE)
        doc["floor015_world"] = {"gate": "open"}
        self.assertEqual(self.errors(doc), [])
        doc["floor015_world"] = "open"
        self.assertTrue(self.errors(doc))

    def test_progression_resume(self):
        # Same cases as the validate() test in save.test.mjs
        ok = {"floor": 80, "scene": "camp", "safe_point": "fire"}
        good = [ok, {"floor": 1, "scene": None, "safe_point": None}, {"floor": 100, "scene": "", "safe_point": None}, {**ok, "x_note": 1}]
        bad = [
            {**ok, "floor": 0}, {**ok, "floor": 101}, {**ok, "floor": 1.5}, {**ok, "floor": "80"},
            {"scene": "camp", "safe_point": "fire"}, {"floor": 80, "safe_point": "fire"}, {"floor": 80, "scene": "camp"},
            {**ok, "scene": 3}, {**ok, "safe_point": False}, None, "camp", [],
        ]
        for cases, valid in ((good, True), (bad, False)):
            for resume in cases:
                with self.subTest(resume=resume):
                    doc = copy.deepcopy(V10_SAVE)
                    doc["progression"]["resume"] = resume
                    self.assertEqual(not self.errors(doc), valid)


if __name__ == "__main__":
    unittest.main()
