"""Check skill files against templates/skill-template.md (warnings only).

Warning mode: always exits 0 so it never blocks a PR. Use --strict locally to exit 1
when there are warnings. Standard library only.

Time unit: milliseconds (`ms`) is the only machine-read unit, matching
systems/CORE_MECHANICS_SPEC.md §3 (`pre_motion_ms`, `post_motion_delay_ms`,
`hits[].at_ms`). Old 60fps frame or second fields get a conversion hint.

Scanned locations:
  systems/skills/sword-skills/*.md    skills usable on every floor
  systems/skills/unique-skills/*.md   unique skills
  floors/floor-NNN/skills/*.md        skills that only appear on that floor

Codes:
  K001  missing required field
  K002  bad value (id format, enum, range)
  K003  skill_id used by more than one file
  K004  old frame / second timing field: write ms instead (hint shows the value)
  K005  hit timing out of order or outside the motion
  K006  outside the suggested balance range for its tier and no balance_note
  K007  unique skill outside unique-skills/ (or the reverse)
  K008  more than 5 skill files changed in this PR (needs --base)

Usage (from the repository root):
  python scripts/validate_skills.py
  python scripts/validate_skills.py --base origin/main   # also count changed files
  python scripts/validate_skills.py --strict
"""
from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GLOBS = ("systems/skills/sword-skills/*.md", "systems/skills/unique-skills/*.md",
         "floors/floor-[0-9][0-9][0-9]/skills/*.md")
MAX_SKILLS_PER_PR = 5
FRAME_MS = 1000 / 60
ID_RE = re.compile(r"^[a-z][a-z0-9]*(_[a-z0-9]+)*$")
FRONTMATTER = re.compile(r"^\ufeff?---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|$)", re.S)
REQUIRED = ("skill_id", "name_zh", "name_en", "source", "is_combat_skill")
REQUIRED_COMBAT = ("weapon_category", "tier", "combat_spec")
SOURCES = {"canon", "original"}
# tier: (min hits, max hits or None, min total mult, max total mult, min recovery ms)
BALANCE = {
    "basic": (1, 1, 1.0, 2.2, 200),
    "normal": (2, 3, 2.0, 3.5, 233),
    "dash": (1, 2, 1.3, 2.0, 233),
    "advanced": (4, 8, 5.0, 8.5, 500),
    "unique": (1, None, None, None, 600),
}
OLD_TIMING = ("frames_60fps", "hit_frames_60fps", "motion_duration_sec", "post_motion_delay_sec")


# ---- minimal YAML subset reader (mappings, block lists, flow [..] / {..}, scalars) ----

def _scalar(text: str):
    t = text.strip()
    if len(t) >= 2 and t[0] == t[-1] and t[0] in "\"'":
        return t[1:-1]
    low = t.lower()
    if low in ("true", "false"):
        return low == "true"
    if low in ("null", "~", ""):
        return None
    try:
        return int(t)
    except ValueError:
        pass
    try:
        return float(t)
    except ValueError:
        return t


def _flow(text: str, i: int = 0):
    """Parse a flow value starting at text[i]; return (value, next index)."""
    while i < len(text) and text[i] == " ":
        i += 1
    if i < len(text) and text[i] in "[{":
        close = "]" if text[i] == "[" else "}"
        is_map = text[i] == "{"
        out = {} if is_map else []
        i += 1
        while True:
            while i < len(text) and text[i] in " ,":
                i += 1
            if i >= len(text):
                raise ValueError("unclosed flow collection")
            if text[i] == close:
                return out, i + 1
            if is_map:
                j = text.index(":", i)
                key = _scalar(text[i:j])
                val, i = _flow(text, j + 1)
                out[str(key)] = val
            else:
                val, i = _flow(text, i)
                out.append(val)
    j, quote = i, None
    while j < len(text):
        c = text[j]
        if quote:
            if c == quote:
                quote = None
        elif c in "\"'":
            quote = c
        elif c in ",]}":
            break
        j += 1
    return _scalar(text[i:j]), j


def _value(text: str):
    t = text.strip()
    if t[:1] in "[{":
        return _flow(t)[0]
    return _scalar(t)


def _strip_comment(line: str) -> str:
    quote = None
    for k, c in enumerate(line):
        if quote:
            if c == quote:
                quote = None
        elif c in "\"'":
            quote = c
        elif c == "#" and (k == 0 or line[k - 1] in " \t"):
            return line[:k].rstrip()
    return line.rstrip()


def parse_yaml(text: str):
    lines = []
    for raw in text.splitlines():
        line = _strip_comment(raw)
        if line.strip():
            lines.append((len(line) - len(line.lstrip(" ")), line.strip()))
    value, _ = _block(lines, 0, lines[0][0] if lines else 0)
    return value if value is not None else {}


def _block(lines, i, indent):
    if i >= len(lines):
        return None, i
    if lines[i][1].startswith("- ") or lines[i][1] == "-":
        out = []
        while i < len(lines) and lines[i][0] == indent and lines[i][1][:1] == "-":
            rest = lines[i][1][1:].strip()
            if not rest:
                val, i = _block(lines, i + 1, lines[i + 1][0]) if i + 1 < len(lines) else (None, i + 1)
                out.append(val)
                continue
            if rest[:1] not in "[{\"'" and re.match(r"^[^:]+:(\s|$)", rest):
                sub = [(indent + 2, rest)]
                j = i + 1
                while j < len(lines) and lines[j][0] > indent:
                    sub.append(lines[j])
                    j += 1
                val, _ = _block(sub, 0, indent + 2)
                out.append(val)
                i = j
                continue
            out.append(_value(rest))
            i += 1
        return out, i
    out = {}
    while i < len(lines) and lines[i][0] == indent:
        m = re.match(r"^([^:]+):(?:\s+(.*))?$", lines[i][1])
        if not m:
            raise ValueError(f"cannot read line: {lines[i][1]}")
        key, rest = m.group(1).strip().strip("\"'"), (m.group(2) or "").strip()
        i += 1
        if rest:
            out[key] = _value(rest)
        elif i < len(lines) and (lines[i][0] > indent or
                                 (lines[i][0] == indent and lines[i][1][:1] == "-")):
            out[key], i = _block(lines, i, lines[i][0])
        else:
            out[key] = None
    return out, i


def read_frontmatter(text: str):
    m = FRONTMATTER.match(text)
    return parse_yaml(m.group(1)) if m else None


# ---- checks ----

def _num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _find_old(node, path=""):
    if isinstance(node, dict):
        for k, v in node.items():
            p = f"{path}.{k}" if path else k
            if k in OLD_TIMING:
                yield p, v
            yield from _find_old(v, p)


def _ms_hint(key: str, value) -> str:
    def conv(v):
        if _num(v):
            return round(v * FRAME_MS) if "frames" in key else round(v * 1000)
        if isinstance(v, list):
            return [conv(x) for x in v]
        if isinstance(v, dict):
            return {k: conv(x) for k, x in v.items()}
        return v
    unit = "60fps frames" if "frames" in key else "seconds"
    return f"{key} uses {unit}; ms is the only machine-read unit (about {conv(value)} ms)"


def check_skill(fm: dict, rel: str) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    for key in REQUIRED:
        if fm.get(key) in (None, ""):
            out.append(("K001", f"missing {key}"))
    sid = fm.get("skill_id")
    if isinstance(sid, str) and not ID_RE.match(sid):
        out.append(("K002", f"skill_id '{sid}' is not snake_case"))
    src = fm.get("source")
    if src is not None and src not in SOURCES:
        out.append(("K002", f"source must be canon or original, got '{src}'"))
    if src == "canon" and not fm.get("source_ref"):
        out.append(("K001", "canon skill without source_ref"))
    if fm.get("name_ja") and src != "canon":
        out.append(("K002", "name_ja is only for canon skills"))
    prof = fm.get("required_proficiency")
    if prof is not None and (not _num(prof) or not 0 <= prof <= 1000):
        out.append(("K002", "required_proficiency must be 0-1000"))
    fu = fm.get("floors_usable")
    if fu is not None and not (isinstance(fu, list) and len(fu) == 2 and all(_num(x) for x in fu)
                               and 1 <= fu[0] <= fu[1] <= 100):
        out.append(("K002", "floors_usable must be [first, last] within 1-100"))
    for path, value in _find_old(fm):
        out.append(("K004", _ms_hint(path, value)))

    in_unique = "/unique-skills/" in "/" + rel.replace("\\", "/")
    if fm.get("unique") is True and not in_unique:
        out.append(("K007", "unique: true but file is not in systems/skills/unique-skills/"))
    if in_unique and fm.get("unique") is not True:
        out.append(("K007", "file in unique-skills/ should set unique: true"))

    if fm.get("is_combat_skill") is not True:
        return out
    for key in REQUIRED_COMBAT:
        if fm.get(key) in (None, ""):
            out.append(("K001", f"missing {key}"))
    tier = fm.get("tier")
    if tier is not None and tier not in BALANCE:
        out.append(("K002", f"tier must be one of {', '.join(BALANCE)}"))
    spec = fm.get("combat_spec")
    if not isinstance(spec, dict):
        return out
    pre, post, hits = spec.get("pre_motion_ms"), spec.get("post_motion_delay_ms"), spec.get("hits")
    for key, v in (("pre_motion_ms", pre), ("post_motion_delay_ms", post)):
        if not _num(v) or v < 0:
            out.append(("K001", f"combat_spec.{key} must be a number of ms >= 0"))
    if not isinstance(hits, list) or not hits:
        out.append(("K001", "combat_spec.hits must list at least one hit"))
        return out
    times, mults = [], []
    for n, hit in enumerate(hits, 1):
        if not isinstance(hit, dict) or not _num(hit.get("at_ms")) or not _num(hit.get("damage_mult")):
            out.append(("K001", f"combat_spec.hits[{n}] needs at_ms and damage_mult"))
            return out
        times.append(hit["at_ms"])
        mults.append(hit["damage_mult"])
    if times != sorted(times) or len(set(times)) != len(times):
        out.append(("K005", "hits[].at_ms must increase"))
    if _num(pre) and times[0] < pre:
        out.append(("K005", f"first hit at {times[0]} ms is before pre_motion_ms {pre}"))
    dur = spec.get("motion_ms")
    if _num(dur) and times[-1] > dur:
        out.append(("K005", f"last hit at {times[-1]} ms is after motion_ms {dur}"))

    if tier in BALANCE and not fm.get("balance_note"):
        lo_h, hi_h, lo_m, hi_m, min_rec = BALANCE[tier]
        total = round(sum(mults), 3)
        if len(hits) < lo_h or (hi_h is not None and len(hits) > hi_h):
            out.append(("K006", f"{tier}: {len(hits)} hits, suggested {lo_h}-{hi_h or 'any'}"))
        if lo_m is not None and not lo_m <= total <= hi_m:
            out.append(("K006", f"{tier}: total damage_mult {total}, suggested {lo_m}-{hi_m}"))
        if _num(post) and post < min_rec:
            out.append(("K006", f"{tier}: post_motion_delay_ms {post}, suggested >= {min_rec}"))
    return out


def skill_files(root: Path) -> list[Path]:
    files = set()
    for g in GLOBS:
        files.update(p for p in root.glob(g) if p.is_file())
    return sorted(files)


def changed_skill_files(root: Path, base: str) -> list[str]:
    res = subprocess.run(["git", "diff", "--name-only", "--diff-filter=AM", base, "HEAD"],
                         cwd=root, capture_output=True, text=True, check=False)
    if res.returncode != 0:
        return []
    pats = [re.compile(r"^systems/skills/(sword|unique)-skills/[^/]+\.md$"),
            re.compile(r"^floors/floor-\d{3}/skills/[^/]+\.md$")]
    return [f for f in res.stdout.splitlines() if any(p.match(f) for p in pats)]


def run(root: Path, base: str | None = None) -> list[tuple[str, str, str]]:
    report: list[tuple[str, str, str]] = []
    seen: dict[str, str] = {}
    for path in skill_files(root):
        rel = path.relative_to(root).as_posix()
        try:
            fm = read_frontmatter(path.read_text(encoding="utf-8"))
        except (ValueError, UnicodeDecodeError) as exc:
            report.append((rel, "K002", f"cannot read frontmatter: {exc}"))
            continue
        if fm is None:
            report.append((rel, "K001", "no frontmatter"))
            continue
        for code, msg in check_skill(fm, rel):
            report.append((rel, code, msg))
        sid = fm.get("skill_id")
        if isinstance(sid, str):
            if sid in seen:
                report.append((rel, "K003", f"skill_id '{sid}' also used in {seen[sid]}"))
            else:
                seen[sid] = rel
    if base:
        changed = changed_skill_files(root, base)
        if len(changed) > MAX_SKILLS_PER_PR:
            report.append(("(pr)", "K008", f"{len(changed)} skill files changed, suggested <= {MAX_SKILLS_PER_PR}"))
    return report


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--base", help="git ref to count changed skill files against")
    ap.add_argument("--strict", action="store_true", help="exit 1 if there are warnings")
    args = ap.parse_args(argv)
    report = run(ROOT, args.base)
    gha = os.environ.get("GITHUB_ACTIONS") == "true"
    for rel, code, msg in report:
        print(f"::warning file={rel}::{code} {msg}" if gha else f"[WARN] {rel}: {code} {msg}")
    print(f"Skill check: {len(skill_files(ROOT))} file(s), {len(report)} warning(s) (warnings only)")
    return 1 if args.strict and report else 0


if __name__ == "__main__":
    sys.exit(main())
