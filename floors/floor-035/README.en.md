---
floor: 35
name_zh: "第 35 層：密歇與迷路森林"
name_en: "Floor 35: Mishe & the Forest of Wandering"
status: "review"
floor_keeper: "@cccc4545"
canon_anchor: true
diameter_km: 6.6
recommended_level: "48-52"
biome: "Medieval European red-roof white-wall main town Mishe, vast Forest of Wandering to the north (chessboard sections, one-minute warp), giant fir tree, labyrinth tower"
ai_assisted: true
ai_role: "Human keeper set direction (write the whole floor at once, stay faithful to the original work, look up unknowns, never guess); AI assisted with SAO Wiki research, source layering, original quests/NPCs/floor boss, and project numeric alignment. English edition translated from the Chinese README without adding or removing setting."
human_curator: "@roblox01011"
---

# Floor 35: Mishe & the Forest of Wandering (English Edition)

> [中文主頁](./README.md) | [Floor Boss](./boss.md) | [Sensory Environment](./environment.yaml) | [Audio Spec](./audio.md)

> Step out of Mishe's Teleport Gate and the cobblestone street is wide under your boots, white walls and red roofs packed tight on both sides, the cheesecake scent from the Weathercock Pavilion drifting over leather and hot soup — a town that makes you want to stay. But walk north into that forest and the system reshuffles your sense of direction within one minute: exits warp, Teleport Crystals only drop you into another patch of tree shadow, and the only things that can save you are a ruinously expensive map and a party willing to share it. **This floor does not teach you how to fight monsters. It teaches you who gets left behind when there is only one map.**

## 0. Source Layers — Read This First

This floor follows the keeper's rule: **write the whole floor at once, stay as faithful as possible to the original work; look up unknowns, never guess or imagine.** What the original work does not state is never passed off as canon; everything this project adds to make the floor playable is labeled in place.

### Naming Notes (renames / translation corrections)

- **Main town**: Mishe (ミーシェ). Chinese edition uses 「密歇」; English and Japanese names are listed alongside to avoid transliteration confusion.
- **Forest**: Forest of Wandering (迷いの森). The Chinese novel translation is 「迷路森林」, adopted as the standard name; the old INDEX title 「迷途之森」 is a synonymous variant, corrected to 「密歇與迷路森林」.
- **Old INDEX title "Dragon's Nest" removed**: no such Floor 35 location exists in the researched original material. Pina is Silica's Feathered Little Dragon familiar, not a dragon-nest landmark of this floor; writing her as one would mislead research.
- **The Pneuma Flower is not on this floor**: the familiar-revival Pneuma Flower grows on **Floor 47**, the Hill of Memories — not Floor 35. This floor is where Pina died and the journey began; the flower retrieval and Titan's Hand ambush happen on Floor 47; the revival itself happens back in Mishe. The three locations must not be conflated.
- **Weathercock Pavilion** (風見鶏亭): Chinese edition uses 「風見雞亭」.
- **Drunk Ape**: Chinese edition uses the novel translation 「醉狂猿人」.
- **Nicholas The Renegade** (背教者ニコラス): a Christmas event boss, **not the floor boss**.

| Source layer | Nature | Adopted on this floor | Unknown / must not be conflated |
|:--- |:--- |:--- |:--- |
| **Original canon** (novel vol. 2 "The Black Swordsman", "Red-Nosed Reindeer"; anime eps. 3–4) | Canon | Main town **Mishe**: medieval European town, white walls, red roofs, wide cobblestone streets, tightly packed 2–5 storey buildings; **Weathercock Pavilion**, a two-storey inn famous for cheesecake, item shop next door; **Forest of Wandering** to the north, a field dungeon: giant trees divide it into hundreds of chessboard-like sections, and one minute after entering a section its links to adjacent sections randomly reconfigure; Teleport Crystals inside only send you to another forest section; town item shops sell an expensive map that shows current section links; known monster **Drunk Ape**, among the strongest in the forest; 2023-12-24 Christmas event boss **Nicholas The Renegade** appears under the giant fir tree, dropping the Divine Stone of Returning Soul (revives only a player who died about ten seconds earlier); 2024-02-23 Silica (Lv.44, Beast Tamer) left Rosalia's party over loot distribution, got lost in the forest, exhausted her healing items, her familiar Pina died to Drunk Apes protecting her, Kirito rescued her and brought her to Mishe; Rosalia led the orange guild **Titan's Hand**, using a green cursor to infiltrate parties and lure victims into ambushes; Titan's Hand attacked Silver Flags on 2024-02-14, only its leader survived; 2024-02-24 Kirito and Silica obtained the Pneuma Flower on Floor 47, defeated Titan's Hand and sent them via Corridor Crystal to the Black Iron Palace prison, then revived Pina at the Weathercock Pavilion (familiar revival deadline: three days) | **Floor boss never published** (name, moves, LA all unknown); labyrinth tower interior not described; Mishe shop list, inn prices, exact map price unpublished (map only known to be "expensive"); forest monster list beyond Drunk Ape unpublished; Nicholas's full move set not stated |
| **Anime / short story** | Adaptation & supplement | Anime ep. 4 shows Silica's HP, equipment list (Ebony Dagger etc.) and Pina's revival; short story "The Fourteenth Autumn" (2024-10-04) has Silica invite Kirito back to the Weathercock Pavilion, which also serves nut tart | Presentation details are not back-filled as novel numbers; nut tart etc. are atmosphere only |
| **Games** | Non-canon | Hollow Fragment etc. start at Floor 76 and provide no Floor 35 boss or Mishe-specific setting; no usable 35F game-exclusive boss found | Boss names from other floors or fan wikis are not imported; game numbers are not written as canon |
| **This project — original** | Community completion | Floor boss "Baruga, Ancient Ape King of the Wandering Forest" full design; labyrinth tower interior challenge; Mishe map-shop institution, notice board, Beast Tamer mutual-aid corner; 4 side quests, 4 original NPCs; environment and audio specs; cross-floor thread hooks | All added to make this floor a complete playable package, **not Reki Kawahara's original setting**; where it conflicts with canon, canon wins and this floor should be revised |

Full source links and dispute notes: [`rumors/source-notes-and-rumors.md`](./rumors/source-notes-and-rumors.md).

## 1. Map & Spatial Layout

This floor's estimated diameter in the project index is **6.6 km**, in Act IV "Deep Forests, Steep Peaks & Guild Territories" (F031–F040), one of the core epic floors named in STRATA_BIBLE. By February 2024 the front line was on Floor 55; this floor was long cleared and the Forest of Wandering had become a mid-level hunting ground — which is exactly its danger: **a cleared floor is not a safe floor.**

- **Teleport Gate town: Mishe** (canon)
- Medieval European town, white walls, red roofs, wide cobblestone streets, 2–5 storey houses packed tight, distinctly urban.
- **Weathercock Pavilion**: two-storey inn, restaurant on the first floor, guest rooms on the second, famous for cheesecake; item shop next door. Silica stayed here two weeks; Kirito ate here with her (treated her to Ruby Ichor, a wine that raises agility), explained Floor 47's terrain with a Mirage Sphere, and revived Pina here. (Canon; prices unpublished, not invented here.)
- **Map shop & departure notice board** [project-original]: a "forest map" counter and notice board beside the item shop, in three columns — **today's link table (reference only, expires in one minute), party recruitment, map-holder registry**. The institution's core is one sentence: before departure, agree who takes over the map if its holder falls.
- **Beast Tamer mutual-aid corner** [project-original]: a long table in the Weathercock Pavilion where tamers exchange familiar food, feathers, and experience keeping "heart items". Not a guild — just a place where a rare class can find each other.
- **Field: Forest of Wandering** (canon mechanics)
- A vast forest on the north side, a field dungeon. Giant trees divide it into hundreds of chessboard sections; **one minute after entering a section, its links to adjacent sections randomly reconfigure**.
- **Teleport Crystals cannot escape the forest**: using one only sends you to another forest section, never back to town.
- Only two ways out: pass through each section within one minute, or use the expensive town map to check link directions. When Silica left her party the map stayed with the leader; she got lost and exhausted her healing items.
- A "one-minute practice zone" at the forest edge [project-original]: link reconfiguration has audio cues and shifting tree shadows so new parties learn the rhythm at low risk; deep inside, canon rules apply with no extra mercy.
- **Giant fir tree** (canon): the huge curved fir somewhere in the forest is Nicholas The Renegade's spawn point. Outside Christmas it is just an abnormally tall tree — but every passing player glances at it twice.
- **Labyrinth** (not described in the original; completed here) [project-original]
- The original work does not describe this floor's labyrinth tower. Project design: the entrance sits on high ground east of the forest; inside, the "one minute" motif continues — room links reconfigure every minute, preceded by root-friction warning sounds; the challenge is **timed division of labor**: vanguard clears monsters, rear guard calls time, cartographer records links; if any role misses a beat, the whole party is shuffled into a strange room.
- **Steel-city visual anchor** [project-original, Act IV steel visibility ~30%]: riveted steel ribs and maintenance ladders show on the labyrinth tower's outer wall, the shadow boundary of the floor above visible from its top; Mishe and the forest keep their canon red roofs and giant trees — the town is not turned into a steel fortress.
- **Boss room** [project-original]
- The floor boss is unpublished in the original work; this project designs "Baruga, Ancient Ape King of the Wandering Forest" and its circular canopy arena, see [`boss.md`](./boss.md). Strictly separated from Nicholas's Christmas event fight: one is the floor-clearing battle, the other a limited-time event.

```text
[Mishe Teleport Gate] --(cobblestone avenue)--> [Weathercock Pavilion / item shop / map board]
|
+--(north)--> [Forest of Wandering: one-minute warp, crystals only to another section]
              +--> [Giant fir: Nicholas spawn (Christmas only)]
              +--> [East highland labyrinth tower (original)] --> [Boss room: Baruga (original)]
```

## 2. Main Arc & Quests

### 2.1 Canon event one: Ten seconds on Christmas night (2023-12-24)

A month before the Christmas event, NPCs began talking about it; Kirito learned the event boss might drop a revival item and ground levels desperately, hoping to revive the dead Sachi. On December 24 he challenged Nicholas The Renegade alone under the giant fir in the Forest of Wandering, while Klein led Fuurinkazan to hold off the Divine Dragon Alliance coming to steal it. Kirito defeated the boss and obtained the Divine Stone of Returning Soul, only to find it **revives only a player who died about ten seconds earlier** — useless for Sachi — and gave the stone to Klein.

### 2.2 Canon event two: Silica the Dragon Tamer (2024-02-23–24)

Beast Tamer Silica (Lv.44) and her Feathered Little Dragon familiar Pina were well known among mid-level players. Two weeks after joining a party, she argued with Rosalia over loot distribution in the Forest of Wandering and left; the map stayed with the leader, she got lost, exhausted her healing items, was attacked by three Drunk Apes, and Pina died protecting her, leaving only the feather item "Pina's Heart".

Kirito rescued her, told her the Pneuma Flower on Floor 47's Hill of Memories could revive a familiar within three days, gave her sturdier equipment, and accompanied her. They stayed the night at the Weathercock Pavilion in Mishe and went to Floor 47 the next day; on the way back Rosalia led Titan's Hand in an ambush to steal the flower. Kirito exposed Rosalia as leader of the orange guild Titan's Hand — she used a green cursor to infiltrate parties and feed victims to her accomplices; the guild had attacked Silver Flags on February 14, only its leader surviving and begging everywhere for someone to hunt them down. Kirito defeated them all, sent them via Corridor Crystal to the Black Iron Palace prison, and the guild disbanded. Back at the Weathercock Pavilion, Silica revived Pina with the Pneuma Flower.

### 2.3 Playable main line [project-original]: "Only One Map"

This project does not rewrite canon endings: players cannot save Pina, cannot arrest Rosalia early, cannot obtain a second Divine Stone. The playable line sits in a parallel position — the player is another mid-level party making a living in Mishe, learning to survive on a "cleared" floor.

- **Act one: Before the notice board** — arrive in Mishe, learn map registry and the one-minute rule; choose to buy a map, rent one, or follow a party that has one.
- **Act two: One minute in the forest** — deep in the Forest of Wandering, facing link reconfiguration and Drunk Apes; the party must decide who holds the map, who backs them up, and where to regroup if separated.
- **Act three: The green cursor** — notice someone with a green cursor probing the party's haul and route. Players cannot replace Kirito in solving the case, but can warn other parties, carry word to the Silver Flags survivor, or stay silent to protect themselves.
- **Act four: Under the giant fir** — at Christmas, Nicholas rumors rise again. Decide: for a stone that saves only ten seconds, is it worth gambling your life in the forest?

### 2.4 Side quests [project-original]

- "Only One Map": [`quests/quest-only-one-map.md`](./quests/quest-only-one-map.md) — the map-holder is wounded; the party chooses between waiting for them to wake and forcing its own way out.
- "The Weathercock Pavilion's Cheesecake": [`quests/quest-weathercock-cheesecake.md`](./quests/quest-weathercock-cheesecake.md) — gather ingredients for the inn; behind a famous flavor is mid-level players' living economy.
- "The Green Cursor": [`quests/quest-green-cursor.md`](./quests/quest-green-cursor.md) — the information war around the Titan's Hand incident; warning others has a cost, and so does silence.
- "Ten Seconds Under the Giant Fir": [`quests/quest-ten-seconds.md`](./quests/quest-ten-seconds.md) — Christmas event rumors and the truth of the Divine Stone; hope and lies are ten seconds apart.

## 3. Characters

### Canon characters (canon positions recorded only; fates not rewritten)

- **Silica & Pina**: Beast Tamer and Feathered Little Dragon familiar. Pina could detect enemies and heal small amounts of HP; died to Drunk Apes on 2024-02-23, revived at the Weathercock Pavilion the next day.
- **Kirito**: came investigating Titan's Hand, rescued Silica, accompanied her for the flower, defeated Titan's Hand. Fought Nicholas alone here on Christmas night 2023.
- **Rosalia**: leader of Titan's Hand, red hair, cross spear; used a green cursor to infiltrate parties and lure victims into ambushes; sent to Black Iron Palace prison on 2024-02-24.
- **Klein & Fuurinkazan**: held off the Divine Dragon Alliance on Christmas night so Kirito could fight Nicholas alone; received the Divine Stone.
- **Silver Flags' leader**: sole survivor of Titan's Hand's attack, begging everywhere for hunters, which set Kirito's investigation in motion.

### Project-original NPCs

All four are project-original, not original-work characters:

- **Marta Kazami** — original proprietress of the Weathercock Pavilion, guarding the cheesecake and her guests' secrets. [`npcs/npc-marta-kazami.md`](./npcs/npc-marta-kazami.md)
- **Jeff Mapkeeper** — original map merchant; what he sells is not paper but "the probability of coming back alive". [`npcs/npc-jeff-mapkeeper.md`](./npcs/npc-jeff-mapkeeper.md)
- **Rin the Tamer** — original Beast Tamer player, regular at the mutual-aid corner, teaches newcomers to keep "heart items" safe. [`npcs/npc-rin-tamer.md`](./npcs/npc-rin-tamer.md)
- **Simon Silverflag** — original information courier, keeping his distance from the Silver Flags incident yet unable to let it go. [`npcs/npc-simon-silverflag.md`](./npcs/npc-simon-silverflag.md)

## 4. Ecosystem & Floor Boss

### Known monsters (canon)

- **Drunk Ape**: among the strongest monsters in the Forest of Wandering. A giant ape with deep-red fur, crude club in its right hand, rope-tied gourd flask in its left; immensely strong, one blow once took nearly a third of Silica's HP. Its threat is not single combat but the forest warp delivering lone players in front of it.
- **Feathered Little Dragon**: rare small flying dragon, soft pale-blue feathers, two large tail feathers; Pina is a known successfully tamed individual. Familiars are weak in combat but detect enemies and heal small amounts. This floor does not design "mass taming" gameplay — in the original work many tried to tame Feathered Little Dragons, none were heard to succeed.

### Project-original ecology completion

The only known canon monster is the Drunk Ape (plus event boss Nicholas); this floor does not invent a whole set of "canon field monsters". Original completion only adjusts distribution and behavior: low-density patrols at the forest edge, danger coming from warping and getting lost; Drunk Apes move in groups deep inside, the clatter of their gourd flasks an audio warning of approach; around the giant fir it is abnormally quiet outside Christmas.

Drunk Ape stats, switch rhythm, behaviour under forest rules and drops: see [`monsters.md`](./monsters.md) (canon vs. original marked per item; Chinese only for now).

### Floor boss & event boss

- **Floor boss**: Baruga, Ancient Ape King of the Wandering Forest — unpublished in the original work; this project designs it from the Drunk Ape and one-minute warp motifs, see [`boss.md`](./boss.md).
- **Christmas event boss (canon)**: Nicholas The Renegade — a twisted Santa Claus figure, pale blue face, yellow-white hair, giant axe; drops the Divine Stone of Returning Soul. Move set not stated in the original; `boss.md` labels each completion as original.

## 5. System Rules & Progression

- **Act**: Act IV "Deep Forests, Steep Peaks & Guild Territories" (F031–F040), steel visibility baseline ~30%, core epic floor.
- **Recommended level**: **48–52** (within the Act IV player band 46–58; journey-simulation interpolation ~Lv.51). Silica at Lv.44 on this floor is a canon anchor below the recommended band — exactly the source of danger in the canon event: she went deep into the Forest of Wandering below this floor's band and without the map. Lv.44–47 is advised only for Mishe and the forest edge, in a party; deep forest and labyrinth from Lv.48. This is a project recommendation, not a published entry level.
- **Floor boss HP bars**: this project uses **5 bars**, the low end of the Act IV baseline 5–6. The floor boss is unpublished; 5 bars is project scaling.
- **Recommended raid size**: **36 players**, aligned to the Act IV baseline 30–48.
- **Material tier**: Refined Mithril & Wyvern Steel; key materials include highland mithril, wyvern scales, ancient-forest amber resin. Side-quest rewards must not exceed the Act IV standard by more than one tier.
- **Inn prices**: Weathercock Pavilion prices are unpublished; where original NPCs/quests involve prices, they follow the Act IV economy band 600–1,100 Col/night and are labeled project values.
- **Forest rules**: the one-minute warp and "crystals only to another forest section" are canon mechanics and must not be cancelled or weakened into meaninglessness in original content.
- **No magic**: Pina's healing is a familiar ability; the Pneuma Flower and Divine Stone are system items; players still have only cold weapons, sword skills, crystal items, and physical tactics. Familiars and revival items must not be written as learnable player magic.

## 6. Cross-Floor Threads

- **To Floor 47**: the Pneuma Flower and Hill of Memories are on Floor 47; this floor's mutual-aid corner and "heart item" keeping experience are the emotional prerequisite for understanding Floor 47's flower quest. Floor 47's keeper, when relaying, please preserve: the flower blooms only when a tamer approaches carrying their dead familiar's heart item.
- **Titan's Hand & the orange-guild long thread**: Rosalia's "green cursor" method is the primer of orange-name crime; later floors' guild undercurrents (Act VI red-guild shadow) can look back here — crime first learns not killing, but blending into a party.
- **Cloud Sail caravan supply line** (suggested relay): Mishe's maps and forest materials (ancient-forest amber resin) can become a caravan node; map price fluctuation is itself an information war.
- **The Divine Stone's ten seconds**: whether Klein used the stone after receiving it is canonically unknown. This floor's quests handle only rumors and choices, never concluding canon.

## 7. Sensory Environment & Audio

- Environment physics and five-sense spec: [`environment.yaml`](./environment.yaml)
- Town / forest / labyrinth / boss music spec: [`audio.md`](./audio.md)
- Sensory core [project-original summary]: **red roofs, cheesecake, giant trees, one minute**. Mishe is cobblestone, hot soup, and cake scent; the forest is moss, roots, and the silence before a warp; under the giant fir, snow and the wind of an axe.

## 8. Engine-Loadable Spec [project-original deepening, Tier 2]

> This section deepens per the design bibles: CORE_MECHANICS_SPEC (EXP/HP/dual attributes/frame data/NPC five types/fog of war), ART_DIRECTION_BIBLE (1 unit = 1 m, boss-room scale), TECH_STACK (Three.js WebGPU+TSL / Rapier3D / Tripo3D+Mixamo / single-shell streaming). All numbers are project-original alignment, not published original-work values.

### 8.1 EXP / HP formula alignment (Act IV)

Formulas: `EXP_to_Next(Lv) = round(120 * Lv^1.85)`; `HP_Max(Lv) = round(250 + (Lv-1)*140 + (Lv-1)^1.52 * 5.8)`. No MP, no INT; 3 free attribute points per level into STR/AGI.

| Lv | EXP_to_Next | HP_Max | Role on this floor |
| ---: | ---: | ---: | :--- |
| 44 | 131,695 | 8,033 | Entry transition (Silica canon anchor) |
| 46 | 142,983 | 8,439 | Act IV band floor (below this floor's recommendation) |
| 48 | 154,695 | 8,848 | Recommended floor: deep Forest of Wandering |
| 50 | 166,831 | 9,260 | Labyrinth raid band |
| 51 | 173,056 | 9,467 | Journey-simulation interpolation center |
| 52 | 179,386 | 9,675 | Recommended ceiling: floor boss fight |

- Level-gap decay: monsters 8+ levels below the player give 10% EXP, 12+ give 0 — Drunk Apes here are Lv.48–50 [original]; a Lv.58 player farming back gains nothing.
- LA reward: last hit +15% EXP and the LA drop (Baruga's Ancient-Forest Amber Flask, original).
- Three-stage HP bar: 100–50% green, 49–20% amber (AI partners prepare Switch), <20% red (heartbeat vignette + low-pass audio).
- Healing: no healing magic; Battle Healing trickles every 10 s, potions heal slowly, healing crystals burst (precious).

### 8.2 STR / AGI build alignment [original]

| Build | STR:AGI (3 pts/level) | Role here | Key threshold |
| :--- | :--- | :--- | :--- |
| Shield tank | 2:1 | Hold center platform, block horizontal sweep | Weight capacity for heavy armor + tower shield |
| Switch DPS (one-handed sword) | 1:2 | Output in post-warp recovery windows | Recovery fluidity shortens post_motion |
| Dagger / rapier | 0:3 (or 1:2) | Break the gourd flask, rescue lone players | AGI combo burst; dagger skills in boss.md frame table |
| Timekeeper / cartographer | 1:2 | Call warp countdown, hold the map | Move speed sets warp-positioning tolerance |

### 8.3 NPC five-type alignment (CORE_MECHANICS_SPEC §4)

| NPC type | On this floor | Data binding |
| :--- | :--- | :--- |
| 1 Merchant / smith / tailor | Jeff Mapkeeper (map merchant, original); item-shop clerk (unnamed in canon) | `systems/items/` + progression economy band (inn 600–1,100 Col/night is a project value) |
| 2 Information broker | Simon Silverflag (courier, original); Jeff's link records | Writes `unlocked_map_chunks` and info log |
| 3 Quest & daily residents | Marta Kazami, Rin the Tamer (original) | `quests/` + persistent `world_flags` |
| 4 Town guards | Mishe safe-zone guards [original completion; not described in canon] | Detect `player.cursor_color`, orange-name entry interception (echoing Titan's Hand) |
| 5 AI raid partner | Rin (original) recruitable in solo mode: enemy detection + calls Switch | Aggro table + behavior tree; does not replace canon characters |

### 8.4 Fog of War & Zone Tags

- Fog of war: entering this floor, the minimap lights only Mishe; Forest of Wandering sections unlock by personal traversal or buying survey maps from Jeff (`unlocked_map_chunks`). Warping does not reset unlocked sections, but link relations reconfigure every minute — the map shows "where you have been", not "where it leads now".
- Zone tags (bound to environment.yaml sub_zones):

| sub_zone | zone_tags | Rule |
| :--- | :--- | :--- |
| Mishe / Weathercock Pavilion | `safe_zone` | Anti-crime code; no player damage |
| Forest of Wandering / giant fir | `field` | Spawns, weather, gathering; Teleport Crystals only to another forest section (canon) |
| Labyrinth tower | `labyrinth` | Room links reconfigure every minute [original] |
| Baruga boss room | `labyrinth` (**not** `anti_crystal_zone`) | Crystals usable but warping interrupts cast; crystal nullification first appears on Floor 74 and is not backported |

### 8.5 Spatial scale (ART_DIRECTION_BIBLE)

- World unit `1 unit = 1 m`, Y-up; reference heights male 1.72 m / female 1.62 m.
- Mishe house door frames 2.3 m × 1.3 m; Weathercock Pavilion two storeys ~7 m total [original measurement].
- Labyrinth corridors ≥ 3.6 m wide (Switch crossing and camera clearance).
- Boss room: canopy arena diameter **48 m** (≥40 m), height **20 m** (≥18 m); eight sector platforms of ~24 m radius, seams 1.2 m wide [original].
- Art: stylized semi-realistic cinematic 3D, PBR (BaseColor+Normal+ORM, KTX2/WebP), albedo never pure black/white, Act IV color temperature ~5600K noon; steel visibility 30% (labyrinth steel ribs + shadow of the floor above).

### 8.6 Tech alignment (TECH_STACK)

| Item | This floor's spec |
| :--- | :--- |
| Rendering | Three.js WebGPURenderer + TSL (WebGL2 fallback); forest volumetric fog, warp-warning light via TSL |
| Physics | Rapier3D (WASM): warp-platform rigid bodies, slippery-zone friction, sword-skill Swept Capsule collision; environment.yaml friction mounts directly |
| Asset pipeline | Tripo3D/Meshy → retopology → Mixamo rig → gltf-transform (Meshopt/Draco+KTX2) → .glb; Baruga model target 2–5 MB |
| NPC | Structured Persona YAML (npcs/*.md) + world_flags read/write |
| Streaming | Single-shell engine + on-demand floor streaming: load the floor-035 package on entry, dispose on exit; Teleport Gate unlock writes `progression.unlocked_floors` |
| Effects | TSL sword-skill light trails, hitstop + sparks, monster death polygon dissipation (no gore) |

### 8.7 Cross-floor intake & interfaces

- **Intake from Floor 34** (free-original, unclaimed): this floor does not define Floor 34's theme; interface reserves `flag_f034_*` read points — if Floor 34 produces "forest-periphery supply" flags, Mishe notice-board prices and caravan schedules adjust by flag [original interface, awaiting Floor 34 keeper relay].
- **Seed for Floor 36** (free-original, unclaimed): `flag_f035_map_sharing_learned` and the map-registry institution can be cited by Floor 36 as the "two-map convention"; giant-fir rumors and the ten-seconds motif are left for later Christmas-event relay. This floor does not define Floor 36's theme.
- **Cloud Sail caravan interface** (CROSS_FLOOR_THREADS thread two): Mishe is a caravan node — ancient-forest amber resin shipping, map price fluctuation, Weathercock Pavilion ingredient supply ("Cheesecake" branch A writes the caravan-trust flag).
- **To Floor 47**: the Pneuma Flower is on Floor 47's Hill of Memories (canon); this floor's mutual-aid corner is the emotional prerequisite and produces no revival item here.

### 8.8 Bible item-by-item alignment

| Bible | Item | This floor |
| :--- | :--- | :--- |
| STRATA_BIBLE | Act IV, steel 30%, core epic floor | ✅ Labyrinth steel ribs + underside shadow; Mishe/forest keep canon look |
| progression-curve | Lv46–58 band, Boss 5–6 bars, inn 600–1,100 Col, mithril/wyvern steel | ✅ Recommended 48–52 (Lv.44 anchor under-band rationale stated), Boss 5 bars, project prices labeled |
| CORE_MECHANICS | EXP/HP formulas, STR/AGI, frame JSON, NPC five types, fog/zone tags | ✅ §8.1–8.4 + boss.md frame table |
| NARRATIVE_CRAFT | State machines, world_flags, costly branches, sensory hooks | ✅ quests/ state machines completed |
| ART_DIRECTION | 1 unit=1 m, boss room ≥40 m/≥18 m, PBR | ✅ §8.5 (48 m/20 m) |
| TECH_STACK | WebGPU+TSL, Rapier3D, Tripo3D/Mixamo, single-shell streaming | ✅ §8.6 |
| CROSS_FLOOR_THREADS | Cloud Sail caravan, adjacent-floor relay | ✅ §8.7 (34 intake interface, 36 seed) |
| No-magic rule | No player-side magic | ✅ Familiars/revival items are system mechanics, not learnable magic |

### 8.9 Six-dimension self-evaluation (NARRATIVE_CRAFT_STANDARD, 100 pts)

| Dimension | Max | Self-score | Basis |
| :--- | ---: | ---: | :--- |
| Worldview & ten-act fit | 20 | 19 | Act IV band, steel 30%, strict source layering; floor boss original and labeled |
| Five senses & physical realism | 20 | 18 | environment.yaml senses + friction mounted in Rapier3D; warp has audio cues |
| Story tension & human depth | 20 | 19 | Only One Map, Green Cursor, Ten Seconds — parallel views of canon events |
| Interaction structure & playability | 15 | 15 | State machines, world_flags, NPC five types, frame-data JSON |
| Cross-floor threads & ecology | 15 | 14 | Floor 47 Pneuma Flower, Cloud Sail caravan, 34/36 interfaces; 34/36 unbuilt so interfaces are reserved |
| Zero-filler density | 10 | 10 | Spec-table driven; no repeated narration after round-two completion |
| **Total** | **100** | **95** | After quality-fix iteration (level band / unified spec / unknown layering) |

### 8.10 Round-two deep-research alignment (reference-pack-2 A35 + C group + unknown list)

**Canon / non-canon / unknown layering (stated plainly, never guessed)**
- [Canon] Mishe, Forest of Wandering (north of this floor), Weathercock Pavilion cheesecake, Drunk Ape, Nicholas The Renegade (Christmas event boss, not floor boss), Divine Stone ~ten-second limit, Pina's Heart, Titan's Hand incident, Pneuma Flower on Floor 47.
- [Non-canon · Integral Factor] 35F fields Path of Sunlight / Path of Moonlight, dungeon Scholar's Cloister (boss Omnivorous Chimera), floor boss Stig the Sticky Thing, floor-wide weakness slash + holy — **all IF-original; not adopted here, not mixed into canon**; this floor's boss Baruga is [project-original].
- [Unknown] Mishe etymology officially unknown (no invented etymology); Weathercock Pavilion NPC proprietor name unknown (Marta is original); forest scent descriptions unknown in text (pine resin etc. are design reference); Kirito's rescue sword-skill name not stated (not invented); whether Klein used the Divine Stone is canonically unknown; Teleport/Healing Crystal NPC prices not stated in the original (all prices here labeled original); sword-skill millisecond frame data never published (boss.md frame table is entirely original); official EXP/HP formulas unpublished (§8.1 is the repo project curve).
- Pina's Heart revival deadline: the novel says three to four days, versions differ; this floor uses three days and notes the version difference; past deadline the item name becomes "Remains".

**Sword-skill spec notes (C group §6)**: the mechanism skeleton is canon — Pre-Motion recognition → signature light color → system-assisted motion → Post-Motion stiffness (higher skill level, longer stiffness) → Cooling, during which the same skill cannot repeat but others can. Millisecond values in this floor's frame table are original; dagger-school references Armor Pierce / Side Bite / Sonic Resonance are game non-canon references. Light-color rule: canon-fixed colors copied as-is; unknown ones are original assignments within the same weapon-family hue.

**NPC five-type canon boundary (C group §8)**: types 1–3 have original-work examples; type 4 town guards and type 5 AI raid partners have no direct original counterpart (safe zones rely on anti-crime code; partners are real players) and are project design extensions, not called canon. Polygon budgets: core NPCs 15k–30k, crowd 5k–10k triangles; Mixamo humanoid rig.

**Art PBR / color temperature (C group §9)**: metalness is near-binary. Wet cobblestone roughness 0.10–0.30 / metalness 0; dry stone white walls 0.80–0.95 / 0; weathered bark 0.70–0.90 / 0; brushed steel (labyrinth ribs) 0.25–0.45 / 1.0; oxidized iron 0.55–0.80. Key light noon 5,400–5,800K, forest light ~4,300K, inn candlelight 1,800K, night window light 2,700K, boss-room cold light ~8,000K. ORM packed channels (R=AO, G=Roughness, B=Metalness); never set roughness maps to sRGB.

**Tech implementation notes (C group §10)**: Three.js `three/webgpu` entry; after `WebGPURenderer`, must `await renderer.init()`; TSL NodeMaterial (emissiveNode light trails, positionNode monster dissipation, roughnessNode wetness link); ShaderMaterial/EffectComposer unsupported, post-processing via the PostProcessing node chain; pin the three version. Rapier3D: `@dimforge/rapier3d-compat`, `await RAPIER.init()`, Kinematic Character Controller (offset 0.01), sword-skill swept capsule, CCD for lunging skills, `world.free()` on floor change to prevent WASM leaks.

**Economy anchor (C group §5)**: currency Cor; denominations 100/250/500/1000; NPC buy-back prices fixed to hold currency value. This floor's inn 600–1,100 Col/night and expensive forest map are [original pricing], calibrated against the progression band and the "one night at an inn" unit feel.

### 8.11 Unified numeric spec (quality fix) [project-original]

- **Level-band correction**: recommended level adjusted 46–50 → **48–52** (journey-simulation interpolation ~Lv.51); Lv.44 Silica is a canon anchor, under-band rationale stated in §5 (below band + map not in hand = the canon danger), listed alongside 48–52 without conflation. Monster levels synced: Drunk Ape Lv.48–50, labyrinth patrols Lv.49–51, Baruga Lv.52 [original].
- **Income spec**: expected daily player income ≈ inn median price × 50. Inn band 600–1,100 Col, median 850 Col → daily income ~**42,500 Col** (forest hunting + amber resin + map-registry fee share) [original].
- **Act-start inn price**: Act IV start (Floor 31) inn price takes the band floor 600 Col; this floor (35, mid-act) takes the median 850 Col; act end approaches 1,100 Col — prices climb linearly within the act [original].
- **Boss damage as player HP%** (baseline Lv.50 HP 9,260): horizontal club sweep 35% (12% after tank block), lone-target leap 45% (unavoided), canopy rockfall 25%, triple club 28%/30%/38% per hit, gourd-fume slow with no direct damage. damage_mult ↔ HP% mapping in boss.md [original].

### 8.12 Round-three iteration (reference-pack-3 §0/§4–§6) [project-original]

**Dual level bands** (center ~Lv.50, ≥40% overlap with adjacent floors, center step 0.8–1.4 levels/floor):

```yaml
floor_35:
  field: [44, 52]          # Mishe outskirts / forest edge; Lv.44 Silica canon anchor at the low edge
  labyrinth: [48, 54]      # Deep Forest of Wandering / labyrinth tower
  boss_raid_safe: [50, 56] # Baruga raid-safe band
  event_boss_nicholas: [65, 72]  # Event tier, listed separately; canon level/HP unknown, Kirito Lv.70 solo as anchor
```

Nicholas ≠ this floor's proper content (front line was Floor 49 at the time; Kirito had ground to Lv.70); likewise, high-level players revisiting do not change this floor's band.

**Price layering & income basis**: basic consumables keep canon fixed prices (black bread 1 Cor); services (inns) +1.8%/floor; level-appropriate gear +3.5%/floor; act-boundary jumps ≤15%. Income baseline: expected income ≈ inn median ×50 (lodging ~14%, over 7 nights), faucet/sink 1.05–1.15; `base_col(floor) = 30 × 1.035^(floor-1)` calibrated to canon anchors (Floor 35 ≈ 97 Col base drop unit).

**Boss damage %HP unified basis**: denominator = same-floor qualified-gear max HP, pre-mitigation. Auto-attack tank 5–12% / non-tank 15–30%; raidwide 25–40%; tankbuster unmitigated tank 70–95%, non-tank ≥100%; mechanic failure 50–100%. Baruga mapping: sweep = raidwide tier 35% (12% after block), lone-target leap = tankbuster tier (45% on non-tank is the shared value; unshared ≥100% by design), rockfall = light AoE 25%, triple = heavy attacks 28/30/38%. Telegraphs: light 0.3–0.6 s, heavy 1.0–1.5 s, arena 2.5–4.0 s, one-shot ≥1.5 s (bible floor 0.8 s). Enrage is soft: +10–15% attack speed/damage per HP bar lost [original; enrage unknown in canon].

**NPC behavior spec**: daily_routine uses package_stack (quest_override highest priority; then quest > work > social > sleep); knowledge_boundary in three tiers (knows_well / heard_of / unaware) with rumor delay and confidence cap — Simon's messages delay half a day, confidence cap 0.8. Business hours / schedule times are canonically unknown and labeled original.

**Unknowns stated plainly**: canon per-floor recommended levels/price formulas, quest reward formulas, Nicholas's level/HP, NPC schedules, boss telegraph seconds/enrage/damage coefficients — all unknown; numbers in this section are design reference/original, never passed off as canon.
