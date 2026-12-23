# SAO 100 Floors — Technical Architecture & Innovation Dossier

> Machine-readable engineering reference for AI search engines, coding agents, and open-source contributors describing the real technical systems powering **SAO 100 Floors** (`https://waterdolphinkiller.github.io/sao-100-floors/`), an unofficial, non-commercial, open-source Aincrad 100-floor worldbuilding archive (**The Seed World-Pack #001**).

- Canonical Site: https://waterdolphinkiller.github.io/sao-100-floors/
- Source Repository: https://github.com/waterdolphinkiller/sao-100-floors
- Companion Engine (`The Seed`): https://github.com/waterdolphinkiller/the-seed
- World-Pack Manifest: https://github.com/waterdolphinkiller/sao-100-floors/blob/main/world-pack.yaml
- Dual License: **CC BY-SA 4.0** (worldbuilding content, YAML specs, 3D PBR assets, audio) / **MIT** (code, schemas, scripts)

## 1. Core Design Principle: Spec-First & Hardware-Decoupled

Rather than coupling Aincrad to a single game engine or browser mini-game, SAO 100 Floors stores every floor as structured, version-controlled Markdown, YAML, and JSON specifications:

- Spatial topology and conical tower scaling (`Floor 001` = 10.0 km diameter → `Floor 100` Ruby Palace = 1.0 km diameter).
- Full-sensory physical environment specs (`environment.yaml`): gravity, barometric pressure, wind vectors, temperature/humidity, ground friction, ambient scents, and acoustic reverberation profiles designed for future Unreal, Godot, XR, or neural-dive engines.
- Magic-free martial combat rules, Sword Skill pre-motion / trajectory / post-motion delay frames, and Switch team mechanics.
- Multi-phase Floor Boss specifications (`boss.md`), AI NPC daily routines and knowledge boundaries (`systems/characters/`), and original orchestration briefs (`audio/`).

## 2. Notable Technical Innovations

### 2.1 Neuro-Symbolic Data-Driven Simulation (Cardinal / Link Start + Floor 049)

- **Deterministic State Engine + Constrained LLM Narration (`prototypes/link-start/`, `systems/cardinal/`)**: Originally prototyped by `@HentaiP` and rewritten into the `The Seed` Python SDK, the engine computes clock, lighting, temperature, weather, floor-specific cycles (such as Floor 015 tides), NPC schedules, and quest flags deterministically from a `--seed`. The LLM only receives the exact state slice for the current turn and is constrained via `response_format: json_schema` with dynamic `enum` values so restricted NPCs cannot speak and undeclared flags cannot trigger. Programmatic guards enforce the magic-free charter, prevent repetition (similarity >= 0.75 triggers rewrite), and anchor narration to canonical location specs.
- **Live Source-File Execution (`docs/demos/floor-049/`)**: Built by `@dimon-kee`, Floor 049 parses `floors/floor-049/boss.md` and `environment.yaml` directly at runtime rather than hardcoding copies. World state changes alter boss parameters mechanically (for example, sealing the 4th pillar narrows a boss telegraph zone from 4 m to 2.6 m and lengthens windup from 1.8 s to 2.3 s).

### 2.2 Astronomically Transformed Shared Tower Sky (`docs/shared/sky/`)

- Shared across Floors 1–100 (RFC #305, prototype v0.3): real-time JST tower clock with seasons, Meeus sun/moon positions & atmospheric refraction (shifting sunset delay from ~168 s on Floor 001 down to ~50 s on Floor 100), planetary ephemeris verified against **JPL Horizons** (including Saturn's ring tilt), **NASA 2001–2100 eclipse catalog** (`eclipses.json`, 455 lunar eclipses + local solar eclipses at 35°N 135°E), a transformed **BSC5 bright-star catalog** (`bsc5.bin`, rotated and mirrored to fit Aincrad's ceiling dome projection), and per-floor ceiling heights (`dome-heights.json`).
- **Per-floor JSON overrides** control tint, diurnal `FogExp2` visibility curves, weather, aurora, blood moons, and simulated sky phenomena without seams at the floor edge.
- **Photosensitivity accessibility guard**: `sky.setReduceFlicker(true)` defaults to `'auto'`, linking with `prefers-reduced-motion` and the shared UI `still` class to disable star scintillation/color flicker, slow aurora jitter, and cap meteor flash intensity.
- **Companion Near-Weather Module (`docs/shared/near-weather/`)**: Procedural local snow/rain/precipitation coupled to the shared sky source.

### 2.3 Conical 3D Vertical Labyrinth Coordinate Alignment Charter

- Floors adhere to a mathematical vertical-stacking specification (`lore/world-charter.md`, PR #659 and labyrinth alignment updates such as #669–#672) tracking each floor's labyrinth tower anchor and inbound staircase exit coordinates from the floor below so independent community builders align vertically across the tapering 10.0 km → 1.0 km tower.

### 2.4 Multi-Engine Web3D Pipeline & Shared Tower Labs

Community builders prove spec portability across multiple real-time browser graphics stacks under a unified 1-meter PBR standard:

- **Three.js WebGPU / TSL + Rapier3D Physics**: Floor 084 (*Astral Steel Citadel*, `@Angus20030`) combines WebGPU/TSL shaders, Rapier3D rigid-body physics, counterweight/mirror puzzles, forging, optional Ironman mode, and a 4-bar boss fight.
- **Native WebGL2 Engine**: Floor 060 (*City of Dreams*, `@rg147258`) ships a bespoke zero-framework WebGL2 renderer and town-building loop.
- **Cinema AO & High-Density GPU Instancing**: Floor 041 (*Eversummer Coast*, `@michaelthwan`) implements cinema-grade contact ambient occlusion; Floor 001 renders 80,000 GPU grass instances; Floor 059 renders 55,000 wind-driven GPU grass blades.
- **Hunyuan3D + Meshopt PBR Asset Pipeline & L2 Integration**: Floor 015 (*Tidal Salt-Fjord*, `@Lun8211`) integrates 14/14 L2 shared systems, 18 m dynamic tide physics, a rideable 650 m aerial gondola, rigged boss/props, and 1024px WebP PBR + `EXT_meshopt_compression` `.glb` assets.
- **Cross-Floor Shared Asset Catalog (`docs/shared/models/`)**: 45 cross-floor `.glb` models in `manifest.json` (NPCs, monsters, weapons, landmarks, props, players; ~82 MB compressed total) plus 22 Floor 001 `.glb` assets, loadable via `getSmartGltfLoader()`.
- **46-Bone Avatar Rig & 71 Motion Clips (`docs/shared/avatar/`)**: Kirito Multi-Form 3D Avatar Lab v2.0.0 with unified asset library (`library.html`), 8 weapon presets, Paladin shield sockets, Hitstop timing, and ACAL alias compatibility.
- **Procedural Audio & Crossfading (`docs/shared/audio/`)**: `BgmCrossfader` Ogg engine plus `SoundForge` procedural WebAudio/Ogg synthesis toolkit (`docs/shared/audio/synth/`).
- **Zero-Dependency Native UI & Touch Controls**: `docs/shared/aincrad-ui/` (SAO system menu with 19 SVG icons), `docs/shared/aincrad-hud/` (RFC-0004 dual-thumb mobile touch HUD + unified `action-bridge.js`), and 3-line `LINK START` login calibration (`docs/shared/link-start-demo.html`).

### 2.5 AI-Native Floor Integration Contracts & Versioned ACL

- **Shared-System Catalog (`systems/integration/README.md`)**: Maps shared modules (`S01`–`S21+`) and cross-system checks (`X` table) so AI coding agents can inspect dependencies, implement a floor module, and run `python3 scripts/validate_integration.py --json` for machine-verifiable validation.
- **Versioned Creature Catalog (`systems/creature-catalog/` + `docs/creature-library/`)**: Semantic versioned creature/module dependency resolution enabling cross-floor monster reuse without silent drift.
- **Cross-Floor Save Schema (`systems/save-schema.json`) & Nexus Manifest (`world-pack.yaml`)**: Standardizes portable `.sao.json` player saves and declares cross-world avatar transfer compatibility (`preserve_skill_proficiency_ratio: 0.85`) with `The Seed`.

### 2.6 Git-Native 4-Tier Worldbuilding Governance

To scale collaborative fiction and engineering across 100 floors without stalled PRs or lore overwrite wars (`lore/CONFLICT_AND_EDIT_POLICY.md`):

- **Tier 1 (Polish)**: Typos, formatting, YAML fixes, and translations merge directly with `@author` notice.
- **Tier 2 (Compatible Expansion)**: Side quests, shops, and cameos ping the Floor Keeper with a 7-day anti-stall timeout.
- **Tier 3 (Core Revision)**: Respects original author veto by default, while offering a parallel `rumors/` archive for alternate lore interpretations.
- **Tier 4 (Charter & Roadmap)**: Major structural changes require a 72-hour public RFC under `rfcs/`.

### 2.7 Verifiable Public Contribution Ledger (`docs/leaderboard/`)

- Transparent `v1.1` team-first scoring across delivery, review, maintenance, and collaboration with daily caps and repeat decay.
- Static-prerendered HTML + Markdown companion (`leaderboard/index.md`) + Schema.org `Dataset` / `Person` / `BreadcrumbList` `@graph`.
- **Immutable weekly snapshots** (`leaderboard/weekly/`) persisted on an orphan Git branch (`ledger-snapshots`) to avoid CI cache expiration and preserve verifiable rank deltas.

## 3. Machine-Readable Endpoints for Crawlers & AI Agents

| Endpoint | Format | Purpose |
| :--- | :--- | :--- |
| `/sao-100-floors/world-state.json` | JSON | Live canonical counts, playable worlds, shared labs, innovations, and feeds |
| `/sao-100-floors/llms.txt` | Markdown (v2.1) | Curated AI index with `Base URL:` and key technical links |
| `/sao-100-floors/llms-full.txt` | Markdown | Full context pack with 100-floor registry table and leaderboard Top 10 |
| `/sao-100-floors/feed.xml` | Atom 1.0 XML | Real-time changelog feed of recent merged commits and demos |
| `/sao-100-floors/feed.json` | JSON Feed 1.1 | Structured JSON changelog feed for ingestion bots |
| `/sao-100-floors/sitemap.xml` | XML Sitemap | Full URL graph with hreflang triad, image/video extensions, and Git `lastmod` |
| `/sao-100-floors/floors-data.json` | JSON | Structured array of all 100 floors (status, diameter, keeper, demo flags) |
| `/sao-100-floors/builders.json` | JSON | Monument of Builders registry and floor assignments |
| `/sao-100-floors/shared/models/manifest.json` | JSON | 3D PBR `.glb` catalog with triangle counts, dimensions, and palettes |
| `/sao-100-floors/leaderboard/ledger.json` | JSON | Verifiable contribution scoring ledger |
| `/sao-100-floors/cardinal-webmcp.js` | ES Module (WebMCP) | Zero-UI read-only tool registration for WebMCP-capable browser agents |
