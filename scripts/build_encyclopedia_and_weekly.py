#!/usr/bin/env python3
"""
Zero-dependency Static Floor Encyclopedia & Weekly Release Report Generator
for SAO 100 Floors. Runs during GitHub Pages builds (before build_seo_files.py)
and writes gitignored static HTML + Markdown companion pages to:

  - docs/floors/index.html & docs/floors/index.md
  - docs/floors/floor-XXX/index.html & index.md  (every built dossier in floors/)
  - docs/weekly/index.html & docs/weekly/index.md
  - docs/weekly/YYYY-Www/index.html & index.md   (every ISO week in git history)

Reuses docs/styles.css editorial tokens (Obsidian / Ivory / Brass / Ruby) with
zero external dependencies and zero modifications to the homepage design.
"""

from __future__ import annotations

import datetime as _dt
import html
import json
import math
import re
import subprocess
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
FLOORS_DIR = ROOT / "floors"
DEMOS_DIR = DOCS / "demos"
OUT_FLOORS = DOCS / "floors"
OUT_WEEKLY = DOCS / "weekly"

BASE_URL = "https://waterdolphinkiller.github.io/sao-100-floors"
REPO_URL = "https://github.com/waterdolphinkiller/sao-100-floors"
OG_IMAGE = f"{BASE_URL}/og-image.jpg"
PROTOTYPE_2D_FLOORS = {11, 49}
FLOOR_DIR_RE = re.compile(r"^floor-(\d{3})$")

ENC_STYLE = """
  <style>
    .enc-wrap { max-width: 1120px; margin: 0 auto; padding: 108px clamp(20px, 4vw, 48px) 84px; }
    .enc-crumb { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-family: "JetBrains Mono", monospace; font-size: 11.5px; color: var(--ink-muted); margin-bottom: 18px; }
    .enc-crumb a { color: var(--brass-bright); text-decoration: none; }
    .enc-crumb a:hover { text-decoration: underline; }
    .enc-head { padding-bottom: 24px; border-bottom: 1px solid var(--line-subtle); margin-bottom: 28px; }
    .enc-eyebrow { font-family: "JetBrains Mono", monospace; font-size: 11px; letter-spacing: 0.14em; color: var(--brass); text-transform: uppercase; }
    .enc-head h1 { font-family: "Noto Serif TC", serif; font-size: clamp(26px, 3.6vw, 42px); line-height: 1.24; margin: 10px 0 8px; color: var(--ink-ivory); }
    .enc-en { font-size: 15px; color: var(--ink-stone); margin-bottom: 14px; }
    .enc-quote { border-left: 2px solid var(--brass); padding: 10px 16px; background: rgba(201,169,110,0.06); color: var(--ink-ivory); font-size: 14.5px; line-height: 1.8; margin: 14px 0 18px; }
    .enc-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
    .enc-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin: 22px 0 30px; }
    .enc-stat { background: var(--bg-surface); border: 1px solid var(--line-subtle); border-top: 2px solid var(--brass-hairline); padding: 14px 16px; }
    .enc-stat dt { font-family: "JetBrains Mono", monospace; font-size: 10.5px; letter-spacing: 0.1em; color: var(--brass); text-transform: uppercase; margin-bottom: 4px; }
    .enc-stat dd { font-size: 14.5px; color: var(--ink-ivory); word-break: break-word; }
    .enc-card { background: var(--bg-surface); border: 1px solid var(--line-subtle); padding: 22px 24px; margin-bottom: 22px; }
    .enc-card h2 { font-family: "Noto Serif TC", serif; font-size: 20px; color: var(--ink-ivory); margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid var(--line-subtle); }
    .enc-card h3 { font-size: 15.5px; color: var(--brass-bright); margin: 16px 0 8px; }
    .enc-card p { color: var(--ink-stone); font-size: 14.5px; line-height: 1.8; margin: 8px 0; }
    .enc-card ul { margin: 8px 0 8px 20px; color: var(--ink-stone); font-size: 14px; line-height: 1.75; }
    .enc-card li { margin: 4px 0; }
    .enc-card code { font-family: "JetBrains Mono", monospace; font-size: 12.5px; color: var(--brass-bright); background: rgba(255,255,255,0.04); padding: 1px 5px; border-radius: 3px; }
    .enc-card a { color: var(--brass-bright); }
    .enc-table-wrap { overflow-x: auto; }
    table.enc-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    table.enc-table th, table.enc-table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line-subtle); vertical-align: top; }
    table.enc-table th { font-family: "JetBrains Mono", monospace; font-size: 11px; letter-spacing: 0.08em; color: var(--brass); text-transform: uppercase; white-space: nowrap; }
    table.enc-table td a { color: var(--ink-ivory); text-decoration: none; font-weight: 500; }
    table.enc-table td a:hover { color: var(--brass-bright); text-decoration: underline; }
    .enc-badge { display: inline-block; font-family: "JetBrains Mono", monospace; font-size: 10.5px; padding: 2px 7px; border: 1px solid var(--brass-hairline); color: var(--brass-bright); background: rgba(201,169,110,0.08); white-space: nowrap; }
    .enc-badge.live { border-color: rgba(52,224,161,0.45); color: #69e0cf; background: rgba(52,224,161,0.08); }
    .enc-badge.open { border-color: var(--line-subtle); color: var(--ink-muted); background: transparent; }
    .enc-pager { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; margin-top: 30px; padding-top: 20px; border-top: 1px solid var(--line-subtle); font-family: "JetBrains Mono", monospace; font-size: 12px; }
    .enc-pager a { color: var(--brass-bright); text-decoration: none; }
    .enc-pager a:hover { text-decoration: underline; }
    .enc-faq details { border-top: 1px solid var(--line-subtle); padding: 12px 0; }
    .enc-faq details:first-of-type { border-top: 0; }
    .enc-faq summary { cursor: pointer; color: var(--ink-ivory); font-size: 14.5px; font-weight: 500; }
    .enc-faq p { margin-top: 8px; }
    .enc-toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 18px; }
    .enc-toolbar input { flex: 1; min-width: 220px; background: var(--bg-surface); border: 1px solid var(--line-subtle); color: var(--ink-ivory); padding: 9px 14px; font: inherit; font-size: 13.5px; }
    .enc-chip { display: inline-block; margin: 2px 6px 2px 0; padding: 2px 8px; font-family: "JetBrains Mono", monospace; font-size: 11px; border: 1px solid var(--line-subtle); color: var(--ink-stone); }
    .enc-list-plain { list-style: none; margin: 0; padding: 0; }
    .enc-list-plain li { padding: 8px 0; border-bottom: 1px solid var(--line-subtle); font-size: 13.5px; color: var(--ink-stone); display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
    .enc-list-plain li a { color: var(--ink-ivory); text-decoration: none; }
    .enc-list-plain li a:hover { color: var(--brass-bright); text-decoration: underline; }
    .enc-meta-sm { font-family: "JetBrains Mono", monospace; font-size: 11px; color: var(--ink-muted); white-space: nowrap; }
  </style>
"""


def run_git(*args: str, timeout: int = 12) -> str:
    try:
        res = subprocess.run(
            ["git", *args],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
        )
        return res.stdout.strip()
    except Exception:
        return ""


def git_lastmod(rel_path: str, fallback: str) -> str:
    out = run_git("log", "-1", "--format=%cs", "--", rel_path)
    return out if re.fullmatch(r"\d{4}-\d{2}-\d{2}", out) else fallback


def parse_frontmatter(text: str) -> tuple[dict[str, str], str]:
    m = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n?", text, re.S)
    if not m:
        return {}, text
    meta: dict[str, str] = {}
    for line in m.group(1).splitlines():
        s = line.strip()
        if not s or s.startswith("#") or ":" not in s:
            continue
        k, v = s.split(":", 1)
        meta[k.strip()] = v.strip().strip('"').strip("'")
    return meta, text[m.end():]


def extract_blockquote(body: str) -> str:
    lines = []
    for raw in body.splitlines():
        s = raw.strip()
        if s.startswith(">"):
            lines.append(re.sub(r"^>\s*", "", s))
        elif lines:
            break
    return clean_md_inline(" ".join(lines))[:420]


def clean_md_inline(s: str) -> str:
    s = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", s)
    s = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", s)
    s = re.sub(r"`([^`]+)`", r"\1", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"\*([^*]+)\*", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


def format_inline_html(raw: str) -> str:
    esc = html.escape(raw)
    esc = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", esc)
    esc = re.sub(r"`([^`]+)`", r"<code>\1</code>", esc)
    return esc


def md_excerpt_to_html(body: str, max_blocks: int = 24, max_chars: int = 2600) -> str:
    """Safe, stdlib Markdown subset renderer (headings, paragraphs, bullet lists)."""
    out: list[str] = []
    in_ul = False
    in_code = False
    chars = 0
    blocks = 0

    def close_ul() -> None:
        nonlocal in_ul
        if in_ul:
            out.append("</ul>")
            in_ul = False

    for raw in body.splitlines():
        s = raw.strip()
        if s.startswith("```"):
            in_code = not in_code
            continue
        if in_code:
            continue
        if not s:
            close_ul()
            continue
        if s.startswith("![") or s.startswith("|") or s.startswith("---") or s.startswith(">") or s.startswith("# "):
            continue
        if s.startswith("## "):
            close_ul()
            title = re.sub(r"\s*\([^)]*Template[^)]*\)\s*", "", s[3:]).strip()
            out.append(f"<h3>{format_inline_html(title)}</h3>")
            blocks += 1
        elif s.startswith("### "):
            close_ul()
            out.append(f"<h3>{format_inline_html(s[4:].strip())}</h3>")
            blocks += 1
        elif re.match(r"^[-*]\s+", s):
            if not in_ul:
                out.append("<ul>")
                in_ul = True
            item = re.sub(r"^[-*]\s+", "", s)
            # Strip markdown links cleanly to text only inside generated static excerpt
            item = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", item)
            out.append(f"<li>{format_inline_html(item)}</li>")
            chars += len(item)
            blocks += 1
        else:
            close_ul()
            para = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", s)
            out.append(f"<p>{format_inline_html(para)}</p>")
            chars += len(para)
            blocks += 1
        if blocks >= max_blocks or chars >= max_chars:
            break
    close_ul()
    return "\n".join(out)


def parse_env_yaml(path: Path) -> dict[str, object]:
    """Extract key physics/climate/sensory fields from environment.yaml without PyYAML."""
    if not path.is_file():
        return {}
    text = path.read_text(encoding="utf-8", errors="replace")

    def grab(pattern: str) -> str:
        m = re.search(pattern, text, re.M)
        return m.group(1).strip().strip('"').strip("'") if m else ""

    scents: list[str] = []
    sm = re.search(r"olfactory_scents:(.*?)(?:\n[a-z_]+:|\Z)", text, re.S)
    if sm:
        for note in re.findall(r'note:\s*["\']?([^"\'\r\n]+)["\']?', sm.group(1)):
            scents.append(note.strip())

    return {
        "gravity": grab(r"^\s*gravity_m_s2:\s*([\d.]+)"),
        "pressure": grab(r"^\s*atmospheric_pressure_kpa:\s*([\d.]+)"),
        "temp_day": grab(r"^\s*day:\s*(-?[\d.]+)"),
        "temp_night": grab(r"^\s*night:\s*(-?[\d.]+)"),
        "humidity": grab(r"^\s*humidity_percent:\s*([\d.]+)"),
        "wind_dir": grab(r'^\s*dominant_direction:\s*["\']?([^"\'\r\n]+)["\']?'),
        "wind_speed": grab(r"^\s*speed_m_s_range:\s*(\[[^\]]+\])"),
        "gust": grab(r'^\s*gust_character:\s*["\']?([^"\'\r\n]+)["\']?'),
        "dome_height": grab(r"^\s*sky_dome_ceiling_height_m:\s*([\d.]+)"),
        "steel_vis": grab(r'^\s*steel_castle_visibility:\s*["\']?([^"\'\r\n]+)["\']?'),
        "scents": scents[:4],
    }


def parse_boss_md(path: Path) -> dict[str, object]:
    if not path.is_file():
        return {}
    raw = path.read_text(encoding="utf-8", errors="replace")
    meta, body = parse_frontmatter(raw)
    heading_m = re.search(r"^#\s+(.+)$", body, re.M)
    heading = clean_md_inline(re.sub(r"^[^\w\u4e00-\u9fff]+", "", heading_m.group(1))) if heading_m else ""
    name = meta.get("name_zh") or heading or ""
    name_en = meta.get("name_en") or ""
    weak_raw = meta.get("weaknesses", "")
    weaknesses = [w.strip().strip('"').strip("'") for w in weak_raw.strip("[]").split(",") if w.strip().strip('"').strip("'")]
    return {
        "name": name,
        "name_en": name_en,
        "hp_bars": meta.get("hp_bars", ""),
        "archetype": meta.get("archetype", ""),
        "raid_size": meta.get("recommended_raid_size", ""),
        "last_attack_bonus": meta.get("last_attack_bonus", ""),
        "weaknesses": weaknesses[:6],
        "quote": extract_blockquote(body),
    }


def parse_audio_md(path: Path) -> str:
    if not path.is_file():
        return ""
    raw = path.read_text(encoding="utf-8", errors="replace")
    _, body = parse_frontmatter(raw)
    q = extract_blockquote(body)
    if q:
        return q
    for line in body.splitlines():
        s = line.strip()
        if s and not s.startswith(("#", "|", "-", "```", "!")):
            return clean_md_inline(s)[:280]
    return ""


def page_shell(
    *,
    title: str,
    description: str,
    canonical: str,
    base_rel: str,
    jsonld: dict,
    body_html: str,
    md_alternate: str | None = None,
    extra_script: str = "",
) -> str:
    ld_str = json.dumps(jsonld, ensure_ascii=False, indent=2).replace("</", r"<\/")
    md_tag = f'\n  <link rel="alternate" type="text/markdown" href="{html.escape(md_alternate)}" title="Markdown Companion" />' if md_alternate else ""
    return f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='%23efa633' d='M12 1 21 12 12 23 3 12Z'/%3E%3Cpath fill='%23213648' d='M12 6 16 12 12 18 8 12Z'/%3E%3C/svg%3E" />
  <title>{html.escape(title)}</title>
  <meta name="description" content="{html.escape(description, quote=True)}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <meta name="theme-color" content="#08090B" />
  <link rel="canonical" href="{html.escape(canonical, quote=True)}" />
  <link rel="describedby" href="{BASE_URL}/llms.txt" type="text/markdown" />{md_tag}
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="SAO 100 Floors" />
  <meta property="og:locale" content="zh_TW" />
  <meta property="og:url" content="{html.escape(canonical, quote=True)}" />
  <meta property="og:title" content="{html.escape(title, quote=True)}" />
  <meta property="og:description" content="{html.escape(description, quote=True)}" />
  <meta property="og:image" content="{OG_IMAGE}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{html.escape(title, quote=True)}" />
  <meta name="twitter:description" content="{html.escape(description, quote=True)}" />
  <meta name="twitter:image" content="{OG_IMAGE}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Noto+Serif+TC:wght@500;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="{base_rel}styles.css?v=7" />{ENC_STYLE}
  <script type="application/ld+json">
{ld_str}
  </script>
</head>
<body>
  <header class="topbar scrolled">
    <a class="brand" href="{base_rel}">
      <span class="brand-mark" aria-hidden="true"></span>
      <span class="brand-text">SAO 100 FLOORS</span>
    </a>
    <nav class="nav" aria-label="百科導覽">
      <a class="nav-link" href="{base_rel}">← 3D 觀測塔</a>
      <a class="nav-link" href="{base_rel}floors/">百層百科</a>
      <a class="nav-link" href="{base_rel}weekly/">每週戰報</a>
      <a class="nav-link" href="{base_rel}leaderboard/">貢獻榜</a>
      <a class="nav-cta" href="{REPO_URL}" target="_blank" rel="noopener">GitHub ↗</a>
    </nav>
  </header>
  <main class="enc-wrap">
{body_html}
  </main>
  <footer>
    <div class="footer-inner">
      <div>
        <strong style="color:var(--ink-ivory);font-weight:600;">SAO 100 Floors</strong> — 非官方、非營利開源同人世界觀檔案庫（CC BY-SA 4.0 + MIT）。
      </div>
      <div class="footer-links">
        <a href="{base_rel}">繁體中文首頁</a>
        <a href="{base_rel}en/">English</a>
        <a href="{base_rel}ja/">日本語</a>
        <a href="{base_rel}floors/">百層百科</a>
        <a href="{base_rel}weekly/">每週戰報</a>
        <a href="{base_rel}llms.txt">llms.txt</a>
        <a href="{base_rel}feed.xml">RSS/Atom</a>
        <a href="{base_rel}sitemap.xml">sitemap.xml</a>
      </div>
    </div>
  </footer>{extra_script}
</body>
</html>
"""


def build_floor_encyclopedia(floors: list[dict], today: str) -> tuple[int, list[dict]]:
    floors_map = {int(f["floor"]): f for f in floors}
    built_dirs = sorted(
        (d for d in FLOORS_DIR.iterdir() if d.is_dir() and FLOOR_DIR_RE.match(d.name)),
        key=lambda p: int(p.name.split("-")[1]),
    )
    OUT_FLOORS.mkdir(parents=True, exist_ok=True)
    index_records: list[dict] = []

    built_nums = [int(d.name.split("-")[1]) for d in built_dirs]
    for idx, folder in enumerate(built_dirs):
        num = int(folder.name.split("-")[1])
        pad = f"{num:03d}"
        rec = floors_map.get(num, {"floor": num, "name": f"第 {num} 層", "diameter_km": 10.0, "status": "draft"})
        readme_path = folder / "README.md"
        readme_raw = readme_path.read_text(encoding="utf-8", errors="replace") if readme_path.is_file() else ""
        fm, body = parse_frontmatter(readme_raw)

        name_zh = fm.get("name_zh") or rec.get("name") or f"第 {num} 層"
        name_en = fm.get("name_en") or rec.get("name_en") or f"Floor {num}"
        biome = fm.get("biome") or rec.get("biome") or "開源共創艾恩葛朗特樓層規格"
        keeper = fm.get("floor_keeper") or rec.get("keeper") or "社群共創"
        rec_level = fm.get("recommended_level") or rec.get("recommended_level") or "—"
        diam = float(fm.get("diameter_km") or rec.get("diameter_km") or 1.0)
        area_km2 = math.pi * (diam / 2.0) ** 2
        canon = str(fm.get("canon_anchor", rec.get("canon_anchor", False))).lower() in ("true", "1", "yes")
        quote = extract_blockquote(body) or biome

        env = parse_env_yaml(folder / "environment.yaml")
        boss = parse_boss_md(folder / "boss.md")
        audio_summary = parse_audio_md(folder / "audio.md")

        demo_dir = DEMOS_DIR / f"floor-{pad}"
        has_demo = bool(rec.get("has_demo")) or (demo_dir / "index.html").is_file()
        demo_kind = "2d" if num in PROTOTYPE_2D_FLOORS else "3d"
        demo_subpages = [
            extra for extra in ("boss.html", "3d.html", "showcase.html", "board.html", "gallery/index.html")
            if (demo_dir / extra).is_file()
        ]
        quests_count = len(list((folder / "quests").glob("*.md"))) if (folder / "quests").is_dir() else 0
        npcs_count = len(list((folder / "npcs").glob("*"))) if (folder / "npcs").is_dir() else 0
        lastmod = git_lastmod(f"floors/{folder.name}", today)

        page_dir = OUT_FLOORS / f"floor-{pad}"
        page_dir.mkdir(parents=True, exist_ok=True)
        canonical = f"{BASE_URL}/floors/floor-{pad}/"
        demo_url = f"{BASE_URL}/demos/floor-{pad}/" if has_demo else ""

        play_tag = f"（{demo_kind.upper()} 實機可玩）" if has_demo else "（開源設定檔）"
        title = f"{name_zh}{play_tag} | SAO 100 Floors 百層百科"
        desc = f"SAO 刀劍神域艾恩葛朗特 {name_zh}（{name_en}）：直徑 {diam:.2f} km、建議等級 {rec_level}、層主 {keeper}。{biome}。"
        if has_demo:
            desc += f" 支援免安裝瀏覽器 {demo_kind.upper()} 實機探索與 Boss 戰。"

        # Build action buttons
        actions = []
        if has_demo:
            actions.append(f'<a class="btn-ivory" href="../../demos/floor-{pad}/">⚔️ LINK START · 進入 {demo_kind.upper()} 實機</a>')
        for sp in demo_subpages:
            label = {"boss.html": "👹 Boss 決戰廳", "3d.html": "🧊 3D 場景", "showcase.html": "🎬 Showcase", "board.html": "🗺 戰術板", "gallery/index.html": "🖼 圖鑑"}.get(sp, sp)
            sp_href = sp.replace("index.html", "")
            actions.append(f'<a class="btn-brass" href="../../demos/floor-{pad}/{sp_href}">{label} ↗</a>')
        actions.append(f'<a class="btn-brass" href="{REPO_URL}/tree/main/floors/floor-{pad}" target="_blank" rel="noopener">GitHub 原始設定檔 ↗</a>')

        # Build environment HTML table
        env_rows = []
        if env.get("gravity"):
            env_rows.append(("重力 / 氣壓", f"{env['gravity']} m/s² · {env.get('pressure', '—')} kPa"))
        if env.get("temp_day") or env.get("temp_night"):
            env_rows.append(("日 / 夜氣溫", f"{env.get('temp_day', '—')} °C / {env.get('temp_night', '—')} °C"))
        if env.get("humidity"):
            env_rows.append(("濕度", f"{env['humidity']}%"))
        if env.get("wind_dir") or env.get("wind_speed"):
            wtxt = f"{env.get('wind_dir', '')} {env.get('wind_speed', '')} m/s".strip()
            if env.get("gust"):
                wtxt += f" — {env['gust']}"
            env_rows.append(("風場特徵", wtxt))
        if env.get("dome_height"):
            env_rows.append(("人工天穹高度", f"{env['dome_height']} m"))
        if env.get("steel_vis"):
            env_rows.append(("鋼鐵外殼可見度", str(env["steel_vis"])))
        if env.get("scents"):
            env_rows.append(("環境氣味筆記", "；".join(str(x) for x in env["scents"])))

        env_html = ""
        if env_rows:
            rows_markup = "".join(f"<tr><th>{html.escape(k)}</th><td>{html.escape(v)}</td></tr>" for k, v in env_rows)
            env_html = f"""    <section class="enc-card">
      <h2>全感官物理與環境規格（environment.yaml）</h2>
      <div class="enc-table-wrap"><table class="enc-table"><tbody>{rows_markup}</tbody></table></div>
    </section>"""

        boss_html = ""
        if boss and boss.get("name"):
            b_meta = []
            if boss.get("hp_bars"):
                b_meta.append(f'<span class="enc-chip">HP 條數：{html.escape(str(boss["hp_bars"]))}</span>')
            if boss.get("raid_size"):
                b_meta.append(f'<span class="enc-chip">建議攻略人數：{html.escape(str(boss["raid_size"]))}</span>')
            if boss.get("archetype"):
                b_meta.append(f'<span class="enc-chip">{html.escape(str(boss["archetype"]))}</span>')
            weak_html = f"<p><strong>弱點與破防提示：</strong>{html.escape('、'.join(boss['weaknesses']))}</p>" if boss.get("weaknesses") else ""
            la_html = f"<p><strong>LA 終結獎勵（Last Attack Bonus）：</strong>{html.escape(str(boss['last_attack_bonus']))}</p>" if boss.get("last_attack_bonus") else ""
            b_quote = f'<p class="enc-quote">{html.escape(str(boss["quote"]))}</p>' if boss.get("quote") else ""
            boss_html = f"""    <section class="enc-card">
      <h2>守層 Boss：{html.escape(str(boss['name']))}{f" ({html.escape(str(boss['name_en']))})" if boss.get('name_en') else ""}</h2>
      <div style="margin-bottom:10px;">{''.join(b_meta)}</div>
      {b_quote}{weak_html}{la_html}
      <p><a href="{REPO_URL}/blob/main/floors/floor-{pad}/boss.md" target="_blank" rel="noopener">查看完整 Boss 階段機制（boss.md）↗</a></p>
    </section>"""

        audio_html = ""
        if audio_summary:
            audio_html = f"""    <section class="enc-card">
      <h2>原創配樂與聲景藍圖（audio.md）</h2>
      <p>{html.escape(audio_summary)}</p>
      <p><a href="{REPO_URL}/blob/main/floors/floor-{pad}/audio.md" target="_blank" rel="noopener">查看完整音訊編曲規格（audio.md）↗</a></p>
    </section>"""

        # FAQ tailored with real floor facts for AI search / GEO extraction
        faq_pairs = [
            (
                f"第 {num} 層「{name_zh}」有免安裝瀏覽器試玩版嗎？",
                f"有的！可直接點擊本頁上方的 LINK START 進入 {demo_kind.upper()} 實機世界（{demo_url}），完全免費免安裝。" if has_demo
                else f"目前第 {num} 層已完成結構化世界觀與環境規格建檔，尚未部署瀏覽器 3D 實機版；歡迎透過 GitHub 倉庫 floors/floor-{pad}/ 認領或協作開發。",
            ),
            (
                f"第 {num} 層的地圖規模與建議攻略等級是多少？",
                f"圓盤直徑為 {diam:.2f} km（約 {area_km2:.1f} km²），建議等級區間為 {rec_level}，現任層主（Floor Keeper）為 {keeper}。"
                + ("本層屬於《刀劍神域》原著錨點樓層。" if canon else "本層為全球社群原創共創樓層。"),
            ),
        ]
        if boss and boss.get("name"):
            faq_pairs.append((
                f"第 {num} 層的守層 Boss 是誰？",
                f"守層 Boss 為「{boss['name']}」" + (f"（{boss['name_en']}）" if boss.get("name_en") else "") + "，嚴守無魔法冷兵器與 Switch 團隊戰術。",
            ))

        faq_markup = "".join(
            f'<details{" open" if i == 0 else ""}><summary>{html.escape(q)}</summary><p>{html.escape(a)}</p></details>'
            for i, (q, a) in enumerate(faq_pairs)
        )

        # Prev / Next floor internal link bar
        prev_link = f'<a href="../floor-{built_nums[idx - 1]:03d}/">← 第 {built_nums[idx - 1]:03d} 層</a>' if idx > 0 else '<span></span>'
        next_link = f'<a href="../floor-{built_nums[idx + 1]:03d}/">第 {built_nums[idx + 1]:03d} 層 →</a>' if idx + 1 < len(built_nums) else '<span></span>'

        # JSON-LD @graph
        graph: list[dict] = [
            {
                "@type": "TechArticle",
                "@id": f"{canonical}#article",
                "headline": f"{name_zh} ({name_en})",
                "description": desc,
                "url": canonical,
                "inLanguage": "zh-Hant",
                "dateModified": lastmod,
                "image": OG_IMAGE,
                "author": {"@type": "Organization", "name": "SAO 100 Floors Community", "url": REPO_URL},
                "publisher": {"@type": "Organization", "name": "SAO 100 Floors Community", "url": REPO_URL},
                "isPartOf": {"@type": "WebSite", "url": f"{BASE_URL}/"},
                "license": "https://creativecommons.org/licenses/by-sa/4.0/",
            },
            {
                "@type": "BreadcrumbList",
                "@id": f"{canonical}#breadcrumb",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "SAO 100 Floors", "item": f"{BASE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "百層百科", "item": f"{BASE_URL}/floors/"},
                    {"@type": "ListItem", "position": 3, "name": name_zh, "item": canonical},
                ],
            },
            {
                "@type": "FAQPage",
                "@id": f"{canonical}#faq",
                "mainEntity": [
                    {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}}
                    for q, a in faq_pairs
                ],
            },
        ]
        if has_demo:
            graph.append({
                "@type": "VideoGame",
                "@id": f"{canonical}#game",
                "name": f"{name_zh} ({demo_kind.upper()})",
                "url": demo_url,
                "operatingSystem": "Web Browser (WebGL2 / WebGPU)",
                "gamePlatform": "Web Browser",
                "isAccessibleForFree": True,
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
                "image": OG_IMAGE,
            })

        modules_str = " / ".join(
            lbl for ok, lbl in (
                (readme_path.is_file(), "地圖拓撲"),
                ((folder / "environment.yaml").is_file(), "五感環境"),
                ((folder / "boss.md").is_file(), "Boss 戰"),
                ((folder / "audio.md").is_file(), "配樂藍圖"),
                (quests_count > 0, f"任務 ×{quests_count}"),
                (npcs_count > 0, f"NPC ×{npcs_count}"),
            ) if ok
        ) or "基礎骨架"

        body_html = f"""    <nav class="enc-crumb" aria-label="麵包屑">
      <a href="../../">SAO 100 Floors</a><span>/</span>
      <a href="../">百層百科</a><span>/</span>
      <span>Floor {pad}</span>
    </nav>
    <header class="enc-head">
      <div class="enc-eyebrow">FLOOR {pad} · Ø {diam:.2f} KM · {'CANON ANCHOR' if canon else 'OPEN CO-CREATION'}{' · PLAYABLE ' + demo_kind.upper() if has_demo else ''}</div>
      <h1>{html.escape(name_zh)}</h1>
      <div class="enc-en">{html.escape(name_en)}</div>
      <p class="enc-quote">{html.escape(quote)}</p>
      <div class="enc-actions">{''.join(actions)}</div>
    </header>
    <dl class="enc-grid">
      <div class="enc-stat"><dt>圓盤直徑 / 面積</dt><dd>{diam:.2f} km · 約 {area_km2:.1f} km²</dd></div>
      <div class="enc-stat"><dt>建議等級</dt><dd>{html.escape(rec_level)}</dd></div>
      <div class="enc-stat"><dt>層主（Floor Keeper）</dt><dd>{html.escape(keeper)}</dd></div>
      <div class="enc-stat"><dt>已建檔模組（{lastmod}）</dt><dd>{html.escape(modules_str)}</dd></div>
    </dl>
    <section class="enc-card">
      <h2>樓層空間結構與核心設定</h2>
      {md_excerpt_to_html(body)}
      <p style="margin-top:14px;"><a href="{REPO_URL}/blob/main/floors/floor-{pad}/README.md" target="_blank" rel="noopener">在 GitHub 閱讀完整 README.md ↗</a></p>
    </section>
{env_html}
{boss_html}
{audio_html}
    <section class="enc-card enc-faq">
      <h2>常見問題</h2>
      {faq_markup}
    </section>
    <nav class="enc-pager" aria-label="上下層切換">
      {prev_link}
      <a href="../">↑ 返回百層百科總目錄</a>
      {next_link}
    </nav>"""

        (page_dir / "index.html").write_text(
            page_shell(
                title=title,
                description=desc,
                canonical=canonical,
                base_rel="../../",
                jsonld={"@context": "https://schema.org", "@graph": graph},
                body_html=body_html,
                md_alternate=f"{canonical}index.md",
            ),
            encoding="utf-8",
        )

        # Companion Markdown for AI agents
        md_lines = [
            f"# {name_zh} ({name_en})",
            "",
            f"> {quote}",
            "",
            f"- Encyclopedia URL: {canonical}",
            f"- Playable Demo: {demo_url or 'Not yet deployed (spec dossier ready)'}",
            f"- Source Dossier: {REPO_URL}/tree/main/floors/floor-{pad}",
            f"- Diameter / Area: {diam:.2f} km (~{area_km2:.1f} km²)",
            f"- Recommended Level: {rec_level}",
            f"- Floor Keeper: {keeper}",
            f"- Modules: {modules_str}",
            f"- Last Updated: {lastmod}",
        ]
        if boss and boss.get("name"):
            md_lines.append(f"- Floor Boss: {boss['name']} ({boss.get('name_en', '')})")
        if env.get("temp_day") or env.get("gravity"):
            md_lines.append(f"- Environment: gravity={env.get('gravity', '—')} m/s², pressure={env.get('pressure', '—')} kPa, temp={env.get('temp_day', '—')}/{env.get('temp_night', '—')} °C, wind={env.get('wind_dir', '—')} {env.get('wind_speed', '')}")
        (page_dir / "index.md").write_text("\n".join(md_lines) + "\n", encoding="utf-8")

        index_records.append({
            "floor": num,
            "pad": pad,
            "name_zh": name_zh,
            "name_en": name_en,
            "biome": biome,
            "diameter_km": diam,
            "level": rec_level,
            "keeper": keeper,
            "canon": canon,
            "has_demo": has_demo,
            "demo_kind": demo_kind if has_demo else "",
            "boss": str(boss.get("name", "")) if boss else "",
            "lastmod": lastmod,
        })

    # Write docs/floors/index.html (Master Directory)
    table_rows = []
    for r in index_records:
        badge = f'<span class="enc-badge live">{r["demo_kind"].upper()} 實機</span>' if r["has_demo"] else '<span class="enc-badge">規格建檔</span>'
        play_cell = f'<a href="../demos/floor-{r["pad"]}/">Link Start ↗</a>' if r["has_demo"] else "—"
        table_rows.append(
            f'<tr data-q="{html.escape((r["pad"] + " " + r["name_zh"] + " " + r["name_en"] + " " + r["biome"] + " " + r["keeper"] + " " + r["boss"]).lower(), quote=True)}" data-live="{"1" if r["has_demo"] else "0"}">'
            f'<td><code>F{r["pad"]}</code></td>'
            f'<td><a href="./floor-{r["pad"]}/">{html.escape(r["name_zh"])}</a><br /><small style="color:var(--ink-muted);">{html.escape(r["name_en"])}</small></td>'
            f'<td>{badge}</td>'
            f'<td>{r["diameter_km"]:.2f} km<br /><small style="color:var(--ink-muted);">Lv.{html.escape(r["level"])}</small></td>'
            f'<td>{html.escape(r["boss"] or "—")}</td>'
            f'<td>{html.escape(r["keeper"])}</td>'
            f'<td>{play_cell}</td>'
            f'</tr>'
        )
    playable_n = sum(1 for r in index_records if r["has_demo"])
    idx_desc = f"SAO 100 Floors 完整百層百科索引：收錄 {len(index_records)} 個已建檔樓層的純文字規格、五感環境參數、守層 Boss、層主資訊與 {playable_n} 座免安裝瀏覽器實機世界直達連結。"
    idx_body = f"""    <nav class="enc-crumb" aria-label="麵包屑">
      <a href="../">SAO 100 Floors</a><span>/</span><span>百層百科總目錄</span>
    </nav>
    <header class="enc-head">
      <div class="enc-eyebrow">AINCRAD ENCYCLOPEDIA · {len(index_records)} DOSSIERS · {playable_n} PLAYABLE</div>
      <h1>艾恩葛朗特百層百科總目錄</h1>
      <p class="enc-quote">每層自動由倉庫 <code>floors/floor-XXX/</code> 原始規格生成，收錄空間拓撲、五感物理參數（<code>environment.yaml</code>）、守層 Boss、配樂藍圖與免安裝 3D／2D 試玩入口。</p>
      <div class="enc-actions">
        <a class="btn-ivory" href="../#showcase">🎮 3D 實機展示牆</a>
        <a class="btn-brass" href="../weekly/">📰 每週戰報</a>
        <a class="btn-brass" href="https://github.com/waterdolphinkiller/sao-100-floors/issues/new?template=floor-claim.yml" target="_blank" rel="noopener">認領未開拓樓層 ↗</a>
      </div>
    </header>
    <section class="enc-card">
      <div class="enc-toolbar">
        <input id="enc-search" type="search" placeholder="搜尋層數、名稱、Boss、層主或地貌（如 015、Arcturia、狼）" aria-label="搜尋樓層百科" />
        <label style="font-size:13px;color:var(--ink-stone);display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input id="enc-live-only" type="checkbox" /> 僅顯示實機可玩 ({playable_n})</label>
      </div>
      <div class="enc-table-wrap">
        <table class="enc-table" id="enc-table">
          <thead><tr><th>層數</th><th>名稱</th><th>狀態</th><th>規模</th><th>守層 Boss</th><th>層主</th><th>試玩</th></tr></thead>
          <tbody>{''.join(table_rows)}</tbody>
        </table>
      </div>
    </section>"""

    filter_js = """
  <script>
    const q = document.getElementById('enc-search');
    const lo = document.getElementById('enc-live-only');
    const rows = Array.from(document.querySelectorAll('#enc-table tbody tr'));
    function apply() {
      const term = (q.value || '').trim().toLowerCase();
      const only = lo.checked;
      rows.forEach(tr => {
        const okQ = !term || tr.dataset.q.includes(term);
        const okL = !only || tr.dataset.live === '1';
        tr.hidden = !(okQ && okL);
      });
    }
    q.addEventListener('input', apply);
    lo.addEventListener('change', apply);
  </script>"""

    idx_jsonld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": f"{BASE_URL}/floors/#collection",
                "name": "艾恩葛朗特百層百科總目錄 | SAO 100 Floors",
                "description": idx_desc,
                "url": f"{BASE_URL}/floors/",
                "dateModified": today,
                "isPartOf": {"@type": "WebSite", "url": f"{BASE_URL}/"},
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "SAO 100 Floors", "item": f"{BASE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "百層百科", "item": f"{BASE_URL}/floors/"},
                ],
            },
            {
                "@type": "ItemList",
                "numberOfItems": len(index_records),
                "itemListElement": [
                    {"@type": "ListItem", "position": i, "name": r["name_zh"], "url": f"{BASE_URL}/floors/floor-{r['pad']}/"}
                    for i, r in enumerate(index_records, start=1)
                ],
            },
        ],
    }

    (OUT_FLOORS / "index.html").write_text(
        page_shell(
            title=f"艾恩葛朗特百層百科總目錄（{len(index_records)} 層建檔 / {playable_n} 座實機）| SAO 100 Floors",
            description=idx_desc,
            canonical=f"{BASE_URL}/floors/",
            base_rel="../",
            jsonld=idx_jsonld,
            body_html=idx_body,
            md_alternate=f"{BASE_URL}/floors/index.md",
            extra_script=filter_js,
        ),
        encoding="utf-8",
    )
    md_idx = [
        f"# SAO 100 Floors — 百層百科總目錄（{len(index_records)} 層建檔 / {playable_n} 座實機）",
        "",
        f"> {idx_desc}",
        "",
        "| Floor | Name | Boss | Keeper | Playable |",
        "| :---: | :--- | :--- | :--- | :--- |",
    ]
    for r in index_records:
        md_idx.append(
            f"| {r['pad']} | [{r['name_zh']}]({BASE_URL}/floors/floor-{r['pad']}/) | {r['boss'] or '—'} | {r['keeper']} | {r['demo_kind'].upper() if r['has_demo'] else '—'} |"
        )
    (OUT_FLOORS / "index.md").write_text("\n".join(md_idx) + "\n", encoding="utf-8")
    return len(index_records), index_records


def build_weekly_reports(today: str, lb_meta: dict | None) -> list[dict]:
    """Generate ISO-week HTML + Markdown changelog reports from real git history."""
    OUT_WEEKLY.mkdir(parents=True, exist_ok=True)
    raw = run_git("log", "--no-merges", "-n", "1600", "--format=%H%x1f%cI%x1f%an%x1f%s%x1e")
    by_week: dict[str, list[dict]] = defaultdict(list)
    seen_subjects: set[tuple[str, str]] = set()

    for chunk in raw.split("\x1e"):
        chunk = chunk.strip()
        if not chunk:
            continue
        parts = chunk.split("\x1f")
        if len(parts) != 4:
            continue
        sha, iso_date, author, subj = parts
        subj = subj.strip()
        if not subj or re.match(r"^(merge |wip[: ]|chore\(deps\))", subj, re.I):
            continue
        try:
            dt = _dt.date.fromisoformat(iso_date[:10])
        except ValueError:
            continue
        iy, iw, _ = dt.isocalendar()
        week_id = f"{iy}-W{iw:02d}"
        if (week_id, subj.lower()) in seen_subjects:
            continue
        seen_subjects.add((week_id, subj.lower()))

        cat = "other"
        fl_m = re.search(r"floor[- ]?(\d{1,3})", subj, re.I)
        target_url = f"{REPO_URL}/commit/{sha}"
        floor_num = int(fl_m.group(1)) if fl_m else None
        if floor_num is not None:
            pad = f"{floor_num:03d}"
            if (DEMOS_DIR / f"floor-{pad}" / "index.html").is_file() and re.search(r"feat|demo|3d|boss|pbr|render|hud|audio|sound|save", subj, re.I):
                cat = "demo"
                target_url = f"{BASE_URL}/demos/floor-{pad}/"
            else:
                cat = "floor"
                if (OUT_FLOORS / f"floor-{pad}" / "index.html").is_file():
                    target_url = f"{BASE_URL}/floors/floor-{pad}/"
        elif re.search(r"shared|avatar|sky|weather|model|pbr|hud|creature|acl|seo|geo|leaderboard|ledger", subj, re.I):
            cat = "shared"
        elif re.search(r"docs|charter|rfc|lore|readme|guide|policy", subj, re.I):
            cat = "docs"

        by_week[week_id].append({
            "sha": sha,
            "date": iso_date[:10],
            "iso": iso_date,
            "author": author.strip(),
            "title": subj,
            "cat": cat,
            "url": target_url,
            "floor": floor_num,
        })

    weeks_sorted = sorted(by_week.keys(), reverse=True)[:24]
    summaries: list[dict] = []

    for week_id in weeks_sorted:
        entries = by_week[week_id]
        authors = sorted({e["author"] for e in entries})
        touched_floors = sorted({e["floor"] for e in entries if e["floor"] is not None})
        latest_date = max(e["date"] for e in entries)
        first_date = min(e["date"] for e in entries)

        groups = [
            ("demo", "實機世界與 3D／Boss 升級"),
            ("floor", "樓層世界觀與規格建檔"),
            ("shared", "全塔共用系統、資產與 SEO／排行榜"),
            ("docs", "治理憲章、RFC 與文件"),
            ("other", "其他工程改進"),
        ]
        sections_html = []
        for key, label in groups:
            g_items = [e for e in entries if e["cat"] == key][:40]
            if not g_items:
                continue
            li_html = "".join(
                f'<li><a href="{html.escape(e["url"])}">{html.escape(e["title"])}</a>'
                f'<span class="enc-meta-sm">{html.escape(e["date"])} · {html.escape(e["author"])}</span></li>'
                for e in g_items
            )
            sections_html.append(f'    <section class="enc-card"><h2>{html.escape(label)}（{len([e for e in entries if e["cat"] == key])}）</h2><ul class="enc-list-plain">{li_html}</ul></section>')

        lb_section = ""
        lb_week_link = ""
        if lb_meta and lb_meta.get("currentWeek") == week_id and lb_meta.get("top10"):
            rows = "".join(
                f'<tr><td>#{row.get("rank")}</td><td><a href="{html.escape(row.get("githubUrl") or REPO_URL)}" target="_blank" rel="noopener">{html.escape(row.get("name", ""))}</a></td><td>{html.escape(str(row.get("total", "")))}</td><td>{html.escape(row.get("role", ""))}</td></tr>'
                for row in lb_meta["top10"]
            )
            lb_section = f'    <section class="enc-card"><h2>本週攻略組 Top 10 榮譽席</h2><div class="enc-table-wrap"><table class="enc-table"><thead><tr><th>名次</th><th>貢獻者</th><th>綜合分</th><th>主要領域</th></tr></thead><tbody>{rows}</tbody></table></div><p style="margin-top:12px;"><a href="../../leaderboard/">查看完整可驗證排行榜 ↗</a></p></section>'
        if (DOCS / "leaderboard" / "weekly" / week_id / "index.html").is_file():
            lb_week_link = f'<a class="btn-brass" href="../../leaderboard/weekly/{week_id}/">🏆 同週排行榜快照 ↗</a>'

        floors_chips = "".join(
            f'<a class="enc-chip" style="text-decoration:none;" href="../../floors/floor-{n:03d}/">F{n:03d}</a>'
            if (OUT_FLOORS / f"floor-{n:03d}" / "index.html").is_file()
            else f'<span class="enc-chip">F{n:03d}</span>'
            for n in touched_floors[:40]
        )

        wdir = OUT_WEEKLY / week_id
        wdir.mkdir(parents=True, exist_ok=True)
        canonical = f"{BASE_URL}/weekly/{week_id}/"
        desc = f"SAO 100 Floors {week_id} 開發週報（{first_date} 至 {latest_date}）：共 {len(entries)} 筆實質更新、{len(authors)} 位參與者、涵蓋 {len(touched_floors)} 個樓層。"

        body_html = f"""    <nav class="enc-crumb" aria-label="麵包屑">
      <a href="../../">SAO 100 Floors</a><span>/</span>
      <a href="../">每週戰報</a><span>/</span>
      <span>{week_id}</span>
    </nav>
    <header class="enc-head">
      <div class="enc-eyebrow">WEEKLY DISPATCH · {week_id} · {first_date} → {latest_date}</div>
      <h1>SAO 100 Floors 開發週報 {week_id}</h1>
      <p class="enc-quote">本週彙整 <strong>{len(entries)}</strong> 筆實質提交（不含 merge），共有 <strong>{len(authors)}</strong> 位貢獻帳號協作推進 <strong>{len(touched_floors)}</strong> 個樓層與共用系統。</p>
      <div class="enc-actions">
        <a class="btn-ivory" href="../../floors/">📚 百層百科總目錄</a>
        {lb_week_link}
        <a class="btn-brass" href="../../feed.xml">RSS / Atom Feed</a>
      </div>
    </header>
    <dl class="enc-grid">
      <div class="enc-stat"><dt>實質提交數</dt><dd>{len(entries)}</dd></div>
      <div class="enc-stat"><dt>參與貢獻者</dt><dd>{len(authors)}</dd></div>
      <div class="enc-stat"><dt>觸及樓層</dt><dd>{len(touched_floors)}</dd></div>
      <div class="enc-stat"><dt>統計區間</dt><dd>{first_date} → {latest_date}</dd></div>
    </dl>
    {f'<section class="enc-card"><h2>本週推進樓層索引</h2><div>{floors_chips}</div></section>' if floors_chips else ''}
{lb_section}
{chr(10).join(sections_html)}
    <nav class="enc-pager" aria-label="週報切換">
      <a href="../">← 返回全部每週戰報</a>
      <a href="../../leaderboard/">攻略組貢獻排行榜 →</a>
    </nav>"""

        jsonld = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "BlogPosting",
                    "@id": f"{canonical}#post",
                    "headline": f"SAO 100 Floors 開發週報 {week_id}",
                    "description": desc,
                    "url": canonical,
                    "datePublished": latest_date,
                    "dateModified": latest_date,
                    "inLanguage": "zh-Hant",
                    "image": OG_IMAGE,
                    "author": {"@type": "Organization", "name": "SAO 100 Floors Community", "url": REPO_URL},
                    "publisher": {"@type": "Organization", "name": "SAO 100 Floors Community", "url": REPO_URL},
                },
                {
                    "@type": "BreadcrumbList",
                    "itemListElement": [
                        {"@type": "ListItem", "position": 1, "name": "SAO 100 Floors", "item": f"{BASE_URL}/"},
                        {"@type": "ListItem", "position": 2, "name": "每週戰報", "item": f"{BASE_URL}/weekly/"},
                        {"@type": "ListItem", "position": 3, "name": week_id, "item": canonical},
                    ],
                },
            ],
        }

        (wdir / "index.html").write_text(
            page_shell(
                title=f"SAO 100 Floors 開發週報 {week_id}（{len(entries)} 筆更新）",
                description=desc,
                canonical=canonical,
                base_rel="../../",
                jsonld=jsonld,
                body_html=body_html,
                md_alternate=f"{canonical}index.md",
            ),
            encoding="utf-8",
        )

        md_w = [
            f"# SAO 100 Floors 開發週報 {week_id}",
            "",
            f"> {desc}",
            "",
            f"- Report URL: {canonical}",
            f"- Period: {first_date} → {latest_date}",
            "",
            "## Highlights",
            "",
        ]
        for e in entries[:30]:
            md_w.append(f"- [{e['title']}]({e['url']}) ({e['date']}, {e['author']})")
        (wdir / "index.md").write_text("\n".join(md_w) + "\n", encoding="utf-8")

        summaries.append({
            "week": week_id,
            "first": first_date,
            "latest": latest_date,
            "commits": len(entries),
            "authors": len(authors),
            "floors": len(touched_floors),
        })

    # Write docs/weekly/index.html
    w_rows = "".join(
        f'<tr><td><a href="./{s["week"]}/"><strong>{s["week"]}</strong></a></td>'
        f'<td>{s["first"]} → {s["latest"]}</td>'
        f'<td>{s["commits"]}</td><td>{s["authors"]}</td><td>{s["floors"]}</td></tr>'
        for s in summaries
    )
    w_desc = f"SAO 100 Floors 開源開發每週戰報歸檔，自動彙整每週新增 3D 世界、樓層設定、共用系統與攻略組貢獻動態（共 {len(summaries)} 期）。"
    w_body = f"""    <nav class="enc-crumb" aria-label="麵包屑">
      <a href="../">SAO 100 Floors</a><span>/</span><span>每週戰報歸檔</span>
    </nav>
    <header class="enc-head">
      <div class="enc-eyebrow">WEEKLY DISPATCH ARCHIVE · {len(summaries)} ISSUES</div>
      <h1>SAO 100 Floors 每週戰報歸檔</h1>
      <p class="enc-quote">由 GitHub 提交紀錄與貢獻帳本自動生成，完整保留艾恩葛朗特 100 層每週的真實推進軌跡、實機升級與參與者名錄。</p>
      <div class="enc-actions">
        <a class="btn-ivory" href="../floors/">📚 百層百科總目錄</a>
        <a class="btn-brass" href="../leaderboard/weekly/">🏆 排行榜每週快照</a>
        <a class="btn-brass" href="../feed.xml">Atom 更新源</a>
      </div>
    </header>
    <section class="enc-card">
      <div class="enc-table-wrap">
        <table class="enc-table">
          <thead><tr><th>週期</th><th>區間</th><th>實質提交</th><th>參與者</th><th>觸及樓層</th></tr></thead>
          <tbody>{w_rows}</tbody>
        </table>
      </div>
    </section>"""

    w_jsonld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": f"{BASE_URL}/weekly/#collection",
                "name": "SAO 100 Floors 每週戰報歸檔",
                "description": w_desc,
                "url": f"{BASE_URL}/weekly/",
                "dateModified": today,
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "SAO 100 Floors", "item": f"{BASE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "每週戰報", "item": f"{BASE_URL}/weekly/"},
                ],
            },
        ],
    }

    (OUT_WEEKLY / "index.html").write_text(
        page_shell(
            title="SAO 100 Floors 每週戰報歸檔 — 100 層開源開發紀實",
            description=w_desc,
            canonical=f"{BASE_URL}/weekly/",
            base_rel="../",
            jsonld=w_jsonld,
            body_html=w_body,
            md_alternate=f"{BASE_URL}/weekly/index.md",
        ),
        encoding="utf-8",
    )
    (OUT_WEEKLY / "index.md").write_text(
        "# SAO 100 Floors 每週戰報歸檔\n\n"
        + "\n".join(f"- [{s['week']} ({s['first']} → {s['latest']})]({BASE_URL}/weekly/{s['week']}/): {s['commits']} commits, {s['authors']} authors, {s['floors']} floors" for s in summaries)
        + "\n",
        encoding="utf-8",
    )
    return summaries


def main() -> int:
    floors_path = DOCS / "floors-data.json"
    floors = json.loads(floors_path.read_text(encoding="utf-8")) if floors_path.is_file() else []
    lb_meta_path = DOCS / "leaderboard" / "meta.json"
    lb_meta = json.loads(lb_meta_path.read_text(encoding="utf-8")) if lb_meta_path.is_file() else None
    today = run_git("log", "-1", "--format=%cs") or _dt.date.today().isoformat()

    n_floors, _ = build_floor_encyclopedia(floors, today)
    weeks = build_weekly_reports(today, lb_meta if isinstance(lb_meta, dict) else None)
    print(f"Generated {n_floors} floor encyclopedia pages (+ index) and {len(weeks)} weekly report(s) (+ index).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
