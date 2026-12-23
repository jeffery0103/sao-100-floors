"""Tests for scripts/validate_skills.py (warnings-only skill check).

Run from the repository root:  python scripts/test_validate_skills.py -v
"""
from __future__ import annotations

import io
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import validate_skills as V  # noqa: E402

TEMPLATE = V.ROOT / "templates" / "skill-template.md"
REL = "systems/skills/sword-skills/x.md"


def template_fm() -> dict:
    return V.read_frontmatter(TEMPLATE.read_text(encoding="utf-8"))


def codes(fm: dict, rel: str = REL) -> list[str]:
    return [c for c, _ in V.check_skill(fm, rel)]


class Parser(unittest.TestCase):
    def test_template_reads(self):
        fm = template_fm()
        self.assertEqual(fm["skill_id"], "vertical_arc_example")
        self.assertEqual(fm["floors_usable"], [1, 100])
        self.assertEqual(fm["combat_spec"]["hits"][1], {"at_ms": 430, "damage_mult": 1.3})
        self.assertEqual(fm["floor_tuning"], {})

    def test_nested_and_comments(self):
        fm = V.parse_yaml('a: "x # y"  # note\nb:\n  c: [[1, 2], [3, 4]]\n  d:\n    - k: 1\n      v: 2\n')
        self.assertEqual(fm, {"a": "x # y", "b": {"c": [[1, 2], [3, 4]], "d": [{"k": 1, "v": 2}]}})


class CheckSkill(unittest.TestCase):
    def test_template_is_clean(self):
        self.assertEqual(V.check_skill(template_fm(), REL), [])

    def test_old_frames_get_ms_hint(self):
        fm = template_fm()
        fm["combat_spec"]["frames_60fps"] = {"startup": 12}
        msgs = [m for c, m in V.check_skill(fm, REL) if c == "K004"]
        self.assertEqual(len(msgs), 1)
        self.assertIn("200", msgs[0])

    def test_balance_warns_unless_note(self):
        fm = template_fm()
        fm["combat_spec"]["hits"][1]["damage_mult"] = 3.0
        self.assertIn("K006", codes(fm))
        fm["balance_note"] = "收招硬直更長"
        self.assertNotIn("K006", codes(fm))

    def test_hits_order_and_required(self):
        fm = template_fm()
        fm["combat_spec"]["hits"].reverse()
        self.assertIn("K005", codes(fm))
        del fm["source_ref"]
        self.assertIn("K001", codes(fm))

    def test_unique_directory(self):
        fm = template_fm()
        fm["unique"] = True
        self.assertIn("K007", codes(fm))
        self.assertNotIn("K007", codes(fm, "systems/skills/unique-skills/x.md"))

    def test_life_skill_skips_combat(self):
        fm = {"skill_id": "cooking", "name_zh": "料理", "name_en": "Cooking",
              "source": "canon", "source_ref": "1", "is_combat_skill": False}
        self.assertEqual(codes(fm), [])


class Run(unittest.TestCase):
    def test_duplicate_id_and_exit_zero(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            d = root / "systems" / "skills" / "sword-skills"
            d.mkdir(parents=True)
            text = TEMPLATE.read_text(encoding="utf-8")
            (d / "a.md").write_text(text, encoding="utf-8")
            (d / "b.md").write_text(text, encoding="utf-8")
            report = V.run(root)
            self.assertEqual([c for _, c, _ in report], ["K003"])
        with redirect_stdout(io.StringIO()):
            self.assertEqual(V.main([]), 0)


if __name__ == "__main__":
    unittest.main()
