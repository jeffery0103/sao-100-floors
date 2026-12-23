---
ai_assisted: true
ai_role: "AI 協助彙整候選模型與授權條件；共用素材庫的既有結論由層主人工核對後標註，未下載任何外部素材"
human_curator: "@dimon-kee"
---

# Floor 049 — model shortlist (for the floor keeper to decide; nothing downloaded)

> **SUPERSEDED IN PART, 2026-12-20.** The repo already ships a shared model library at
> `docs/shared/models/` (45 models in `manifest.json`, 82.29 MB of `.glb`, 53 `.glb` on disk,
> **CC BY-SA 4.0, "original non-commercial fan creation"**). Reference it with the manifest's own
> `relative_base: "../../shared/models/"` and load it with `getSmartGltfLoader()` from
> `../floor-001/glb-rig-loader.js`. Referencing a file already in the repo adds no binary and is
> not redistribution, so **the outside-source hunt below, and the Quaternius redistribution
> problem, do not apply to anything that library already covers.**
>
> Verified against the manifest on disk, not from a summary. For this floor it holds
> `monster_armored_cave_spider` (1964 KB, 95k tris, 1.9 m) — a plausible stand-in for the truss
> spider, whose behaviour is already written — and `prop_polyhedron_crystal` (964 KB, 0.45 m).
> Note `all_models_include_full_pbr_color_textures: false`: not every model carries full PBR.
> Nothing in it matches the lamp moths, the lamp-snuffing weasel, the giant columns, the night
> trusses, the hand lanterns or the carts; those still have to be made. **Check that library
> first; read the rest of this file only for what it does not cover.**

Status: the repo ships **zero** models for this floor. `modelloader.js` is wired up; scenes fall back to procedural geometry until a model is listed in `models/manifest.json` (`{"enabled": ["name.glb"]}`).

Caveat: sizes below are from memory, **not re-verified** (no downloads, no per-asset license check). Open each page and confirm the license line before picking.

The site-level licenses were checked on 2026-12-17 against third-party write-ups, **not against each site's own license page**. Kenney, Poly Haven and ambientCG are CC0. Quaternius has moved off CC0 and is ruled out (see the table). Poly Pizza and Sketchfab are per-model. Re-read the license file shipped inside any pack before committing it.

## Hard limits (read from `scripts/validate_demos.py`)
- Image (png/jpg/jpeg/webp) under `docs/demos`: **<= 500 KB** each (`MAX_IMAGE_BYTES = 500*1024`)
- `.glb` under `docs/demos`: **<= 3 MB** each (`MAX_GLB_BYTES = 3*1024*1024`)
- Floor-001's own models are meshopt + 1K WebP; match that. Raw glTF from the sites below usually exceeds 3 MB, so budget a `gltfpack -cc -tc` / meshopt pass (a conversion tool, not an asset).
- `CONTRIBUTING.md`: no official game unpacked assets, no unlicensed third-party work. `docs/shared/models/` already labels repo-made assets CC BY-SA 4.0; third-party CC0 files would need their own credit line, so decide where they live.

## Sources (outside libraries — only for what `docs/shared/models/` does not cover)
 | Source | License | Link |
|---|---|---|
| Poly Haven models | CC0 | https://polyhaven.com/models |
| Kenney | CC0 | https://kenney.nl/assets |
| Quaternius | **NOT usable here.** Newer packs ship the Quaternius Asset License v1.0 (updated 2026-08-28), which forbids redistributing the assets themselves. Committing a file into this public repo *is* redistribution. | https://quaternius.com |
| ambientCG (textures only) | CC0 | https://ambientcg.com |
| Sketchfab, filter "Downloadable" + license CC0 | per model; CC-BY needs credit | https://sketchfab.com/features/free-3d-models |
| Poly Pizza (aggregator) | mixed CC0 / CC-BY, shown per model | https://poly.pizza |

## Needs, by item
| Item (from README / environment.yaml) | Best candidate | License | Rough size (raw -> after meshopt) | Verdict |
|---|---|---|---|---|
| Lamp shop / stall (燈鋪) | Kenney "Fantasy Town Kit" / "Medieval Town"-style market stall pieces (Quaternius ruled out: license) | CC0 | tiny, <200 KB each | Partial: generic stall exists, lantern-filter signage must be made ourselves |
| Hand lanterns, filtered lamps | Poly Haven lantern/oil-lamp props (Quaternius ruled out: license) | CC0 | 0.3-3 MB raw -> <500 KB | Base mesh OK; colored filter plates = our own emissive material |
| Cargo cart / wagon (貨車) | Poly Haven wooden cart if present (Quaternius ruled out: license) | CC0 | 0.2-2 MB | Likely available |
| Crates, barrels, sacks (cargo) | Kenney / Poly Haven (wooden crate, barrel) | CC0 | <300 KB each | Available |
| Caravan figures (商隊), porters | Kenney characters (Quaternius ruled out: license) | CC0 | 0.2-1 MB | Generic OK; "unlit porter" look is a material choice |
| Pack beasts (Trench Plodder is original) | Poly Haven / Poly Pizza CC0 animals as stand-in only (Quaternius ruled out: license) | CC0 | 0.3-1 MB | Stand-in; plodder itself must be custom |
| Shrine (神龕) | Kenney small shrine or Poly Haven stone altar | CC0 | <1 MB | Generic only; this floor's shrine is original design -> custom |
| Milestone / distance stone (里程石) | Poly Haven rock/stone pillar + our own numerals | CC0 | <1 MB | Make: simple box + engraved texture is cheaper |
| Riveted steel pillar detail (鉚接鋼柱, 1.9 m rivets) | ambientCG metal/rivet plates (Metal, MetalPlates series) for texture; Poly Haven metal props | CC0 | 1K texture ~0.5-1.5 MB raw -> WebP <500 KB | Texture: yes. The 46 m pillar and Night Beam truss: **must be procedural/own** |
| Dome Market steel ribs and stained glass | none useful | - | - | **Own** (procedural, already the plan) |
| Terrace hills, flax fields | ambientCG ground/grass textures | CC0 | 1K WebP <500 KB | Texture only; terrain stays procedural |
| Valley walls, cliffs | Poly Haven rock scans (cliff/rock face) | CC0 | heavy raw (5-50 MB) -> must be cut hard | Use textures, not scan meshes |
| Boss (Light-breaker, bankruptcy-by-light concept) | none | - | - | **Own** |
| Monsters: Lampmoth, Truss Weaver, Snuffer Marten, Trench Plodder | none matching | - | - | **Own** (no usable third-party creature source) |
| Key NPCs, ledger/record objects, lantern-register station | generic buildings only | CC0 | - | NPC visuals **own**; building shells could borrow Kenney kit |
| HDR environment (like floor-001 sunlit sky) | Poly Haven HDRIs (dusk / golden hour / night) | CC0 | 1K .hdr ~1-2 MB | Available; floor-049 needs an amber dusk and a cold night sky, so two files |

## Not found / must be made ourselves
Boss, all four named monsters, the four giant riveted pillars and Night Beam truss, Dome Market, the shrine design, lamp-filter plates, caravan "unlit porter" look. Treat everything else as generic filler on top of procedural scenes.

## Suggested pick order (smallest risk first)
1. ambientCG metal/rivet + ground textures (CC0, textures only, no mesh conversion)
2. Poly Haven dusk + night HDRIs
3. Kenney crates, barrels, stalls, lanterns (CC0, small). Quaternius is out: its license forbids redistribution.
Everything beyond that: decide per item after license page check.
