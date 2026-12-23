#!/usr/bin/env python3
"""
Idempotent SEO, Open Graph, JSON-LD, and Observatory backlink enricher for all
playable floor demo pages (docs/demos/*/*.html), shared lab HTML pages
(docs/shared/*/*.html), and docs/creature-library/index.html.
Safe to re-run at any time or in CI.
"""

from __future__ import annotations

import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
BASE_URL = "https://waterdolphinkiller.github.io/sao-100-floors"
OG_IMAGE = f"{BASE_URL}/og-image.jpg"

# Fix overly generic <title> strings while leaving custom creative titles intact
TITLE_OVERRIDES = {
    "demos/floor-030/index.html": "第 30 層：聽雨驛特里鐘與三十雨鐘（3D 實機世界）| SAO 100 Floors",
    "demos/floor-030/boss.html": "第 30 層 Boss 3D 實機試玩：三十雨鐘守衛 | SAO 100 Floors",
    "demos/floor-049/index.html": "第 49 層：邁延山丘與暗夜交易道（第一人稱 3D 實機）| SAO 100 Floors",
}

SHARED_META = {
    "demos/sky-lab/index.html": (
        "Sky Lab 全塔共用天空實驗室 — JST 塔鐘與 BSC5 星表",
        "SAO 100 Floors 全塔共用天空 v0.3 互動預覽：JST 現實塔鐘、真實太陽月亮相位、35 次 NASA 日蝕、BSC5 星表與光敏感減閃保護。",
    ),
    "shared/avatar/index.html": (
        "Kirito Multi-Form 3D Avatar Lab v2.0.0 — 71 動作庫與 8 款兵器",
        "SAO 100 Floors 跨層共用 46 骨角色與 71 組動作庫互動實驗室：單手劍、二刀流、星爆氣流斬、聖騎士重盾、轉移結晶與 Hitstop 即時檢視。",
    ),
    "shared/avatar/library.html": (
        "AVATAR 角色素材庫與 3D 預覽 — SAO 100 Floors",
        "SAO 100 Floors 統一角色素材查詢、3D 預覽與 AI 製作指南：搜尋 46 骨角色、動作代碼、武器與歷史動作對照。",
    ),
    "shared/near-weather/index.html": (
        "松徑冬光 Pineglow — 近景天氣共用模組試驗場 | SAO 100 Floors",
        "SAO 100 Floors 跨層共用近景天氣（near-weather）模組實機示範：降雪、雨幕、霧氣與 Sky Lab 共用天空來源即時連動。",
    ),
    "shared/aincrad-hud/index.html": (
        "Aincrad 雙指觸控 HUD 試驗場（RFC-0004）",
        "SAO 100 Floors 手機雙指觸控 HUD 與統一按鍵橋接試驗場，供第 1 至 100 層實機 Demo 共用。",
    ),
    "shared/aincrad-ui/index.html": (
        "SAO 共用系統選單 UI 互動預覽（19 SVG 圖示）",
        "無須載入 3D 場景的 SAO 原生系統選單互動預覽：6 大導覽、設定面板、畫質選擇與音量滑桿。",
    ),
    "shared/link-start-demo.html": (
        "SAO 共用 LINK START 帳號登入過場示範",
        "零依賴即插即用 LINK START 純白校準與 NerveGear 帳號登入過場示範，3 行程式碼即可接入第 2 至 100 層。",
    ),
    "creature-library/index.html": (
        "ACL 艾恩葛朗特生物素材庫 — 跨樓層怪物圖鑑與試接包 | SAO 100 Floors",
        "在艾恩葛朗特 100 層搜尋版本化 ACL 生物設計、預覽動作與習性，並下載可試接至各樓層的怪物素材包。",
    ),
}

SKIP_RELS = {
    "demos/floor-041/blockout.html",
    "shared/aincrad-hud/tests/harness.html",
    "shared/models/index.html",
    "shared/sky/regress/index.html",
}

# Head-only enrichment (do not overlay floating backlink pills onto custom app UIs)
HEAD_ONLY_RELS = {
    "creature-library/index.html",
    "shared/avatar/library.html",
    "shared/near-weather/index.html",
}


def canonical_url_for(rel_posix: str) -> str:
    if rel_posix.endswith("/index.html"):
        return f"{BASE_URL}/{rel_posix[:-len('index.html')]}"
    return f"{BASE_URL}/{rel_posix}"


def back_home_href(rel_posix: str) -> str:
    depth = len(Path(rel_posix).parts) - 1
    return "../" * depth if depth > 0 else "./"


def build_meta_for_page(rel_posix: str, current_title: str, floors_map: dict[int, dict]) -> tuple[str, str]:
    if rel_posix in SHARED_META:
        return SHARED_META[rel_posix]

    m = re.match(r"^demos/floor-(\d{3})/(.+)$", rel_posix)
    if not m:
        clean = current_title or "SAO 100 Floors Interactive Experience"
        return clean, f"{clean} — 艾恩葛朗特 100 層開源共創計畫瀏覽器實機體驗（SAO 100 Floors）。"

    floor_num = int(m.group(1))
    sub = m.group(2)
    f = floors_map.get(floor_num, {})
    name_zh = f.get("name") or f"第 {floor_num} 層"
    keeper = f.get("keeper") or "社群共創"
    biome = f.get("biome") or "自由探索、Boss 機制與全感官環境參數"
    clean_title = current_title or f"{name_zh} | SAO 100 Floors"

    if sub == "boss.html":
        desc = f"SAO 100 Floors 第 {floor_num} 層「{name_zh}」守層 Boss 3D 實機決戰廳（層主：{keeper}）：無魔法冷兵器對決、劍技軌跡與階段轉換機制。"
    elif sub in ("3d.html", "showcase.html", "blockout.html", "board.html", "gallery/index.html"):
        desc = f"SAO 100 Floors 第 {floor_num} 層「{name_zh}」互動體驗分頁（層主：{keeper}）——{biome}。"
    else:
        desc = f"SAO 100 Floors 第 {floor_num} 層「{name_zh}」瀏覽器實機世界（層主：{keeper}）：{biome}。免安裝點擊即玩。"
    return clean_title, desc


def enrich_file(html_path: Path, floors_map: dict[int, dict]) -> bool:
    rel_posix = html_path.relative_to(DOCS).as_posix()
    if rel_posix in SKIP_RELS:
        return False

    orig = html_path.read_text(encoding="utf-8")
    text = orig

    # 1. Fix overly generic titles
    if rel_posix in TITLE_OVERRIDES:
        new_title = TITLE_OVERRIDES[rel_posix]
        text = re.sub(
            r"(<title[^>]*>)(.*?)(</title>)",
            lambda m: f"{m.group(1)}{html.escape(new_title)}{m.group(3)}",
            text,
            count=1,
            flags=re.IGNORECASE | re.DOTALL,
        )

    title_m = re.search(r"<title[^>]*>(.*?)</title>", text, flags=re.IGNORECASE | re.DOTALL)
    current_title = re.sub(r"\s+", " ", html.unescape(title_m.group(1))).strip() if title_m else "SAO 100 Floors"

    og_title, desc_text = build_meta_for_page(rel_posix, current_title, floors_map)
    canonical = canonical_url_for(rel_posix)

    # 2. Build missing SEO head tags idempotently
    tags_to_add: list[str] = []
    if not re.search(r"""<meta\s+[^>]*name=["']description["']""", text, re.IGNORECASE):
        tags_to_add.append(f'  <meta name="description" content="{html.escape(desc_text, quote=True)}" />')
    if not re.search(r"""<meta\s+[^>]*name=["']robots["']""", text, re.IGNORECASE):
        tags_to_add.append('  <meta name="robots" content="index, follow, max-image-preview:large" />')
    if not re.search(r"""<link\s+[^>]*rel=["']canonical["']""", text, re.IGNORECASE):
        tags_to_add.append(f'  <link rel="canonical" href="{html.escape(canonical, quote=True)}" />')
    if not re.search(r"""<link\s+[^>]*rel=["']describedby["']""", text, re.IGNORECASE):
        tags_to_add.append(f'  <link rel="describedby" href="{BASE_URL}/llms.txt" type="text/markdown" />')
    if not re.search(r"""<meta\s+[^>]*property=["']og:title["']""", text, re.IGNORECASE):
        tags_to_add.extend([
            '  <meta property="og:type" content="website" />',
            '  <meta property="og:site_name" content="SAO 100 Floors" />',
            f'  <meta property="og:url" content="{html.escape(canonical, quote=True)}" />',
            f'  <meta property="og:title" content="{html.escape(og_title, quote=True)}" />',
            f'  <meta property="og:description" content="{html.escape(desc_text, quote=True)}" />',
            f'  <meta property="og:image" content="{OG_IMAGE}" />',
        ])
    if not re.search(r"""<meta\s+[^>]*name=["']twitter:card["']""", text, re.IGNORECASE):
        tags_to_add.extend([
            '  <meta name="twitter:card" content="summary_large_image" />',
            f'  <meta name="twitter:title" content="{html.escape(og_title, quote=True)}" />',
            f'  <meta name="twitter:description" content="{html.escape(desc_text, quote=True)}" />',
            f'  <meta name="twitter:image" content="{OG_IMAGE}" />',
        ])
    if not re.search(r'application/ld\+json', text, re.IGNORECASE):
        is_catalog = rel_posix in ("creature-library/index.html", "shared/avatar/library.html")
        main_type = "CollectionPage" if is_catalog else "WebApplication"
        main_node: dict = {
            "@type": main_type,
            "@id": f"{canonical}#main",
            "name": og_title,
            "url": canonical,
            "description": desc_text,
            "image": OG_IMAGE,
            "isPartOf": {"@type": "WebSite", "@id": f"{BASE_URL}/#website", "url": f"{BASE_URL}/"},
        }
        if not is_catalog:
            main_node.update({
                "applicationCategory": "GameApplication",
                "operatingSystem": "Web Browser (WebGL / WebGPU)",
                "isAccessibleForFree": True,
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
            })
        else:
            main_node["license"] = "https://creativecommons.org/licenses/by-sa/4.0/"
        ld_obj = {
            "@context": "https://schema.org",
            "@graph": [
                main_node,
                {
                    "@type": "BreadcrumbList",
                    "@id": f"{canonical}#breadcrumb",
                    "itemListElement": [
                        {"@type": "ListItem", "position": 1, "name": "SAO 100 Floors", "item": f"{BASE_URL}/"},
                        {"@type": "ListItem", "position": 2, "name": og_title, "item": canonical},
                    ],
                },
            ],
        }
        ld_json = json.dumps(ld_obj, ensure_ascii=False).replace("</", r"<\/")
        tags_to_add.append(f'  <script type="application/ld+json">{ld_json}</script>')

    if tags_to_add:
        block = "\n".join(tags_to_add) + "\n"
        if re.search(r"</head>", text, re.IGNORECASE):
            text = re.sub(r"</head>", lambda _: block + "</head>", text, count=1, flags=re.IGNORECASE)
        elif re.search(r"<body[\s>]", text, re.IGNORECASE):
            text = re.sub(r"<body", lambda _: block + "<body", text, count=1, flags=re.IGNORECASE)
        elif title_m:
            text = text.replace(title_m.group(0), title_m.group(0) + "\n" + block, 1)

    # 3. Add unobtrusive HTML backlink pill if no static observatory link exists
    if rel_posix not in HEAD_ONLY_RELS:
        has_static_backlink = bool(
            re.search(r'href=["\'](?:[^"\']*sao-100-floors|(?:\.\./){1,3}(?:#[a-z]+)?/?)["\']', text, re.IGNORECASE)
            or "sao-seo-backlink" in text
        )
        if not has_static_backlink and re.search(r"</body>", text, re.IGNORECASE):
            home_href = back_home_href(rel_posix)
            capsule = (
                f'  <a id="sao-seo-backlink" href="{home_href}" '
                'style="position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:25;'
                'padding:4px 12px;border-radius:999px;background:rgba(8,10,14,0.72);'
                'border:1px solid rgba(201,169,110,0.38);color:#e6ce9e;font-family:monospace;'
                'font-size:11px;letter-spacing:0.06em;text-decoration:none;opacity:0.74;'
                'backdrop-filter:blur(8px);white-space:nowrap;" '
                'title="返回 SAO 100 Floors 百層觀測塔">🏰 SAO 100 Floors 觀測塔 ↗</a>\n'
            )
            text = re.sub(r"</body>", lambda _: capsule + "</body>", text, count=1, flags=re.IGNORECASE)

    if text != orig:
        html_path.write_text(text, encoding="utf-8")
        return True
    return False


def main() -> int:
    floors = json.loads((DOCS / "floors-data.json").read_text(encoding="utf-8"))
    floors_map = {int(f["floor"]): f for f in floors}

    targets: list[Path] = []
    if (DOCS / "demos").is_dir():
        targets.extend(sorted((DOCS / "demos").rglob("*.html")))
    if (DOCS / "shared").is_dir():
        targets.extend(sorted((DOCS / "shared").rglob("*.html")))
    cl_index = DOCS / "creature-library" / "index.html"
    if cl_index.is_file():
        targets.append(cl_index)

    changed = 0
    for p in targets:
        if enrich_file(p, floors_map):
            changed += 1

    print(f"Enriched {changed} of {len(targets)} demo/shared/catalog HTML page(s) with SEO, OG, JSON-LD, and backlinks.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
