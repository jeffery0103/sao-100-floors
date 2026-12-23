---
floor: 74
name_zh: "第 74 層：卡姆戴特與閃耀魔眼"
name_en: "Floor 74: Kamdet & The Gleam Eyes"
status: "draft"
floor_keeper: "@waqas86812"
pioneer_draft: "@roblox01011"
canon_anchor: true
diameter_km: 2.7
recommended_level: "82-88"
biome: "Brown hills and plains, old forest around the labyrinth, blue-flower meadow, obsidian labyrinth and domed boss room"
ai_assisted: true
ai_role: "AI-assisted pioneer draft retained; v0.1 handover metadata and original spatial brief drafted with AI; awaiting human review"
human_curator: "@waqas86812"
human_reviewed: false
---

# Floor 74: Kamdet & The Gleam Eyes (English Edition)

> [繁體中文主頁](./README.md) | [Floor Boss](./boss.md) | [Sensory Environment](./environment.yaml) | [Audio Spec](./audio.md) | [Source Notes & Rumors](./rumors/source-notes-and-rumors.md)

> Stepping out of Kamdet's Teleport Gate, the first thing you smell is dry earth and sun-baked clay tile; wind threads between brown hills and rattles the flag ropes against the brick tower by the plaza. The town is small, its low brown houses offering almost no green shade. Walk thirty minutes toward the labyrinth and the scenery sinks — old trees, green moss, hanging vines, and a meadow of blue flowers, behind which the obsidian labyrinth entrance opens in the mountainside. What frontline players remember this floor for is not the scenery, but the first time someone discovered inside a boss room: **crystals no longer work, and a way back is no longer guaranteed.**

## v0.1 handover — theme and construction brief

- **Claim:** [Issue #726](https://github.com/waterdolphinkiller/sao-100-floors/issues/726); incoming keeper `@waqas86812`, pioneer draft `@roblox01011`. This is a Tier 2 compatible expansion, not a rewrite of the pioneer draft. Existing lore notes, characters, quests, audio and boss proposals are retained.
- **Original design theme: “A way home you can see.”** A landscape worth exploring and resting in, with readable landmarks and a clear return route before the dungeon. New spatial decisions are original community designs, not reproductions of an official game or animation map.
- **Scale:** 2,700 m diameter. [map.yaml](./map.yaml) provides provisional coordinates, elevations, zone envelopes and route topology. Preserve pedestrian-scale streets and a gradual transition across open hills, woodland and meadow. The optional Windridge Lookout is an original scenic detour, never a mandatory progression gate.
- **Experience:** plaza and supply services → open hills (optional lookout) → woodland survey → meadow and the existing retreat camp → dungeon entrance → existing safe area → floor encounter. Only the town and dungeon safe area are marked safe; the outdoor camp is a field retreat anchor pending any separate safe-zone review.
- **Boss concept:** preserve the [pioneer dossier](./boss.md)'s readable telegraphs, team rotation and retreat management. This PR adds implementation boundaries and acceptance cases, not new models, skills, rewards or balance changes.
- **Adjacent floors:** the supplied F73/F75 snapshot has no explicit tower/stair coordinates. F74's tower and upward exit remain proposals awaiting coordination; adjacent floor files are unchanged.
- **Engineering boundary:** this PR is data and design only, with no playable browser entry and no claim of runtime integration. Before implementing 3D, review the applicable Integration S01–S08 modules and X01–X08 contracts against the chosen renderer. Section 8 retains the pioneer budget as a historical proposal; stricter current project-wide limits govern implementation.

**Next verifiable milestone:** one playable entry in `docs/demos/floor-074/`, testing the spawn, town safe zone, bidirectional routes, terrain boundaries, sensory transitions, input focus and isolated test saves before implementing models, combat, cross-floor settlement, mobile performance and human playtesting.

## 0. Source Layers — Read This First

This floor follows the keeper's rule: **build the whole floor at once, stay as faithful to the original work as possible; look up what is unknown, do not guess or imagine.** Every setting is therefore labeled by source. What the original work does not depict is never passed off as canon; what a game version changed is not mixed into canon; everything this project adds to make the floor playable is explicitly marked **[Original to this project]**.

| Source layer | Nature | What this floor adopts | What remains unknown / must not be conflated |
| :--- | :--- | :--- | :--- |
| **Original-work canon** (novel main story; anime episode 9 covers the same events) | Canon | Main town **Kamdet (カームデット)**; hills, plains, old forest around the labyrinth and a blue-flower meadow; labyrinth entrance set into the mountainside, obsidian-textured interior, multicolored paths and withered white trees; known monsters **Ragout Rabbit, Lizardman Lord, Demonic Servant**; floor boss **The Gleam Eyes**; Kirito and Asuna discovered the boss room on 2024-10-18; 12 members of the Aincrad Liberation Force (the Army), exhausted and underprepared, challenged the boss; the boss room was the first to contain an **anti-crystal area**; 20 participants in total, 3 Army members killed (Kobatz and two others); Kirito publicly revealed the Unique Skill **Dual Blades** for the first time and killed the boss with **Starburst Stream**; the Last Attack bonus went to Kirito | The LA item's name was never revealed; the boss's HP-bar count, full move list and phase thresholds are not stated in the canon sources checked; Kamdet's shops, inn, NPCs, side quests and daily institutions are not fully depicted |
| **Anime presentation differences** | Adaptation | The Gleam Eyes' eyes are mostly red in the anime, turning glowing blue when locking onto targets and slaughtering the Army; the serpentine tail is clearly visible; Starburst Stream is performed as 21 hits | In the novel Starburst Stream is **16 hits**; this floor's main text follows the novel's 16, with 21 recorded only in the rumors file for comparison |
| **Game: *Sword Art Online: Integral Factor*** | Non-canon | Floor 74 was added on 2021-10-13; field split into Labyrinth North/South; enemies weak to Slash/Holy; the boss fight adds breath and thrust attack/defense debuffs, strengthening below 50% HP, and Slash/Holy break mechanics; a character quest has Heathcliff accompany the player against The Gleam Eyes | Elemental weaknesses, debuff durations, reward values and boss rematches belong to that game's systems and are **not written as original-work mechanics**; this floor lists them side-by-side in the rumors file only, and any rhythm borrowed for boss design is labeled original item by item |
| **Original to this project** | Community completion | Kamdet's supply street, retreat notice board, surveying and repair services; satellite outpost and hidden maintenance layer; 4 side quests and 4 original NPCs; the boss's phased move table, Switch windows, recommended raid size and LA proposal; environment and music specs; cross-floor thread touchpoints | All of this was added to make the floor a complete playable package and is **not Reki Kawahara's original setting**; where it conflicts with canon, canon prevails and this floor should be revised |

Full source links, version differences and numeric disputes are in [`rumors/source-notes-and-rumors.md`](./rumors/source-notes-and-rumors.md).

## 1. Map & Spatial Layout

This floor's estimated diameter in the project index is **2.7 km**, in Act VII, "Frontline Resolve and the Trial of Despair" (F061–F075). The original terrain is not an ice-rock world: hills and plains dominate, turning to mountains and dense old forest around the labyrinth. The index's old name "Ice-Rock Labyrinth" did not match the sourced terrain and was corrected to "Kamdet & The Gleam Eyes."

- **Teleport Gate town: Kamdet** (original-work canon)
  - A small main town of mostly one-story brown houses with clay-tile roofs; a broad stone plaza at its center scattered with small decorative statues.
  - Almost no greenery inside town — trees grow mainly outside it. The plaza adjoins the town gate; brick towers flank the brick gate, whose three cross-shaped ornaments are the town's most striking feature.
  - Brown hills surround the town. The forest around the labyrinth is about a thirty-minute walk away.
  - On the morning of 2024-10-18 Kirito waited here for Asuna; Kuradeel came demanding Asuna return to the Knights of the Blood Oath headquarters, Kirito dueled him in Kamdet and shattered his weapon, and Asuna dismissed Kuradeel as her guard before the two headed for the labyrinth. (Canon)
- **[Original to this project] Frontline supply street**
  - Inn, weapon repair, potions and dry-goods shops along the short street from the central plaza to the gate. Kamdet is no bustling commercial city; shelves are stocked to one standard — "let a clearing party make one more labyrinth run": healing potions, antidotes, durability repair, rope, lighting and survey paper.
  - The plaza notice board has three columns: **labyrinth survey progress, party recruitment, retreat confirmation**. The third column is this project's original institution, born of this floor's lesson — before departing, confirm not only that you carry Teleport Crystals, but "if crystals fail, who holds the door, who covers the rear, who drags the wounded out."
  - Inn prices follow the Act VII economy band, about **3,200–6,500 Col per night**; long stays and guild block bookings are negotiable. Project values, not original-work prices.
- **[Original to this project] Blue-Flower Retreat Camp**
  - A small outpost at the edge of the blue-flower meadow, before the old forest. Canon establishes only that the meadow lies between forest and labyrinth; the camp itself, retreat flags and supply crates are original to this project.
  - Not a second town, but the last regroup point before entering the labyrinth: count potions, assign Switch order, agree on retreat signals, leave unneeded weight behind.
  - Camp flags use blue-flower-dyed cloth. In wind their snapping carries far across the meadow, so players know which way retreat lies without opening the map.
- **Field areas** (canon terrain + original routing)
  - **Brown hills and plains**: the main terrain around Kamdet. Open sightlines, little cover; at noon tile and dry earth radiate heat back, and as hill shadows lengthen at dusk, field monsters' activity bands contract toward the roads. (Terrain canon; monster activity rhythm original)
  - **Old forest around the labyrinth**: dense forest on the mountains, old trees covered in green lichen, branches trailing masses of vines. Kirito and Asuna once avoided the Army's march here; this project designs the forest paths as a zone where surveying and ambush coexist, and Search skills and formation discipline matter more than raw damage.
  - **Blue-flower meadow**: between the forest nearest the labyrinth and the labyrinth itself. The flowers stand out especially on overcast days — the visual anchor for "the labyrinth is close." Also a rare-ecology zone where the Ragout Rabbit may appear, but canon guarantees no fixed spawn point, and this floor does not write it as a farmable material monster.
- **Labyrinth** (canon + original mechanisms)
  - Entrance carved into the mountainside. Interior walls and floor have an obsidian texture; brown, white and multicolored paths run in different directions, withered white trees growing alongside.
  - Safe areas exist inside. Kirito, Asuna and Klein's Fuurinkazan rested in one and met the Army there; Kobatz demanded Kirito's survey data to the boss room, Kirito warned the Army was too few and too exhausted to challenge the boss, and the Army pressed on anyway. (Canon)
  - This project's original labyrinth challenge is **retreat management**: the multicolored paths are a survey-marking system, not decoration. Brown paths lead to known safe areas, white paths are mostly withered-tree patrol bands, and multicolored junctions are often where the Lizardman Lord's learning AI observes player tactics. Players who only push forward clearing monsters without checking marks behind them will lose their bearings among obsidian walls and white trees when retreating.
  - **Steel-castle visual anchor** (original to this project, answering Act VII steel visibility of about 65%): riveted steel ribs emerge from the labyrinth mountain's exterior, as if hooping the whole mountain into Aincrad's skeleton; looking up, the huge shadow boundary of the floor above is visible. Kamdet itself keeps its canon low brown houses and brick gate — the town is not turned into a steel fortress.
- **Boss room** (canon + original arena scale)
  - At the labyrinth's top floor, domed in shape; blue flames light the deep-blue boss. The Gleam Eyes once blocked the exit so the Army could not withdraw safely.
  - **Anti-crystal area**: Floor 74 is the first floor to set this trap in its boss room. Teleport Crystals cannot be used, and healing and other crystals cannot be relied on either; this is not merely higher damage — it removes the insurance players took for granted.
  - Unlike Floor 75, this floor does not write the boss room as sealing shut on entry with no way out. The canon emphasis is crystal failure, the boss blocking the door, and the party's condition collapsing; the doorway and positioning remain part of the tactics. Automatic sealing is Floor 75's further rule and is not mixed in early.

```text
[Kamdet Teleport Gate Plaza] --(hill road, ~30 min)--> [Old forest] --> [Blue-flower meadow] --> [Mountainside labyrinth entrance]
          |                                                        |                         |
          +--(original: supply street / retreat board)             +--(original: retreat camp) +--> [Obsidian labyrinth]
                                                                                                      |
                                                                                         [Safe area] --> [Domed boss room: anti-crystal]
```

## 2. Main Arc & Quests

### 2.1 The canon battle: a fight with no strategy meeting

Floor 74 was reached in early October 2024, after Floor 73's boss fell; the labyrinth was actively explored from October 9, and Kirito and Asuna discovered the boss room on October 18. Seeing The Gleam Eyes, the two withdrew at once rather than fighting unprepared.

That same day, an Army elite unit sent by Kibaou entered the labyrinth under Kobatz. The **12** soldiers were already exhausted from exploration, yet took Kirito's survey data and headed for the boss room. Kirito, Asuna and Fuurinkazan sensed the danger and followed; by the time they arrived the Army was pinned by the boss, the exit blocked, and Teleport Crystals useless inside the anti-crystal area.

Asuna charged in first to rescue them, Kirito and Klein following; Fuurinkazan helped move Army members to safety. The Gleam Eyes still killed Kobatz and two other Army members. Kirito was forced to reveal the Unique Skill Dual Blades he had hidden, asked Asuna and Klein to buy him preparation time, equipped Elucidator and Dark Repulser, and killed the boss with the novel's **16-hit** Starburst Stream; afterward his HP was down to a sliver.

Total participants were **20**: 12 Army, Kirito and Asuna, and 6 of Fuurinkazan. Casualties were **3** Army members. It was the first time since Floor 67's boss battle that players died to a floor boss — and the only known floor-boss victory won without a strategy meeting beforehand.

Afterward the Army survivors returned to report; the honor of linking to the next floor was left to Klein and Fuurinkazan. With Dual Blades exposed, Kirito became the talk of all Aincrad and drew Heathcliff's attention, leading into the duel in Floor 75's main town Collinia and the clearing that followed.

### 2.2 This project's playable main arc: *Before the Crystals Fell Silent* (original to this project)

This project does not rewrite the canon ending, nor let players "save Kobatz" to overturn canon. The playable arc sits in parallel positions before and after the battle: the player is another survey/supply party whose job is to look after retreat routes, information and survivors, and to understand why "carrying a Teleport Crystal" is not the same as "having a way back."

- **Act 1: Kamdet's notice board** — arrive in town and learn the retreat-confirmation institution; choose to resupply first, survey first, or establish the meadow camp first.
- **Act 2: Old forest and multicolored paths** — enter the forest and labyrinth front, facing the tactic-observing Lizardman Lord and high-strength Demonic Servants; decide whether to publish your survey data. Publishing saves more parties but may be used by the Army or rival guilds to advance recklessly; withholding keeps your edge while the information gap keeps killing people.
- **Act 3: Blue fire beyond the door** — the player does not replace Kirito against the boss, but handles the evacuation line, wounded and information relay around the safe area and boss room. When word of the anti-crystal area arrives, every standing retreat plan fails at once, and people must be brought out with positioning, shield-bearers and Switch.
- **Act 4: Three names** — return to Kamdet after the battle to register survivors, return effects and organize survey data. Canon leaves only Kobatz's name; the other two dead were never named. The quest does not invent canon identities for them — it makes the player face "two blanks in the roster."

### 2.3 Side quests (original to this project)

- *Retreat of the Blue-Flower Meadow*: [`quests/quest-blue-meadow-retreat.md`](./quests/quest-blue-meadow-retreat.md) — establish the retreat camp and learn to withdraw without crystals.
- *The Lizardman Lord's Learning Curve*: [`quests/quest-lizardman-learning-curve.md`](./quests/quest-lizardman-learning-curve.md) — study the tactic-observing Lizardman Lord; publishing or withholding information both carry costs.
- *The Road Heavy Armor Cannot Walk*: [`quests/quest-heavy-armor-road.md`](./quests/quest-heavy-armor-road.md) — Army supply and fatigue management; helping can save people and can also feed recklessness.
- *Three Names*: [`quests/quest-three-names.md`](./quests/quest-three-names.md) — after the boss battle, organize the survivor roster and effects, facing the two dead whose names canon never revealed.

## 3. Characters

### Canon characters (canon positions recorded only; fates not rewritten)

- **Kirito**: surveyed the labyrinth with Asuna and discovered the boss room; to save the Army survivors he revealed Dual Blades for the first time, killed The Gleam Eyes with Starburst Stream, and took the LA. The LA item's name was never revealed.
- **Asuna**: vice-commander of the Knights of the Blood Oath. That day in Kamdet she dismissed Kuradeel as her guard and went to the labyrinth with Kirito; when the Army was trapped she charged in first to rescue them.
- **Kuradeel**: Asuna's guard, who dueled Kirito in Kamdet, had his weapon shattered, and was ordered by Asuna to return to headquarters.
- **Klein and Fuurinkazan**: met Kirito and Asuna in the labyrinth safe area; helped rescue Army members in the boss battle and afterward established the link to the next floor.
- **Kobatz**: lieutenant colonel of the Aincrad Liberation Force, commanding the 12-man Army unit; refused retreat and warnings, and died to The Gleam Eyes.
- **Kibaou**: Army vice-commander who sent Kobatz's unit against the newest floor boss to restore the Army's standing; the failure fed into the later Thinker imprisonment incident.

### Original NPCs (original to this project)

All four are original to this project, not canon characters:

- **Maren Tova** — keeper of Kamdet's inn and supply street, maintainer of the retreat notice board. [`npcs/npc-maren-tova.md`](./npcs/npc-maren-tova.md)
- **Ian Surveyline** — original surveyor player who sells "verified retreat routes" rather than unfinished maps. [`npcs/npc-ian-surveyline.md`](./npcs/npc-ian-surveyline.md)
- **Bruno Heavy-Rivet** — original smith specializing in heavy armor, shields and zanbato-inflicted equipment damage. [`npcs/npc-bruno-heavy-rivet.md`](./npcs/npc-bruno-heavy-rivet.md)
- **Sera Ledger** — original Army logistics registrar responsible for the survivor roster, returning effects, and the blank name fields. [`npcs/npc-sera-ledger.md`](./npcs/npc-sera-ledger.md)

## 4. Ecosystem & Floor Boss

### Known monsters (canon)

- **Ragout Rabbit**: an S-class ultra-rare monster, extremely fast but not strong, worth little EXP; drops the rare ingredient "Ragout Rabbit Meat," sellable for at least 100,000 Col. On 2024-10-17 Kirito killed one with a thrown knife on his way out of the Floor 74 labyrinth and later gave the meat to Asuna to cook. Its value is rarity and cuisine, not combat threat; this floor designs no fixed farming spawn.
- **Lizardman Lord**: a Lv.82 monster of the Floor 74 labyrinth, carrying a scimitar and round shield and able to use Sword Skills such as **Fell Crescent**; defeating one grants 8,120 EXP and 1,000 Col. Its AI observes player tactics and adjusts, differing between individuals; the heart is a weak point for extra damage. Kirito once defeated one with the four-hit Horizontal Square, and Fuurinkazan handled several in the labyrinth.
- **Demonic Servant**: a skeletal swordsman of the Floor 74 labyrinth, over two meters tall, wreathed in eerie blue light, carrying a huge straight sword and a round metal shield; high strength, able to use Sword Skills such as **Vertical Square**. Its skeletal body resists swords; blunt weapons such as maces are its weakness. Kirito and Asuna once defeated one using Switch coordination.

### Original ecosystem completion (original to this project)

Canon knows only the three monsters above plus the boss; this floor does not invent a whole bestiary of "canon field monsters." To make the field playable, the original completion adjusts only distribution and behavior:

- Hills and plains are low-density patrol and gathering ground; danger comes from open sightlines, scarce cover and distance from town, not from monster density.
- The old forest is survey-and-ambush ground, vines and lichen reducing Search efficiency; a strung-out formation loses its tail first.
- The blue-flower meadow is a brief source of safety: the flower sea is conspicuous and the retreat camp visible — which is exactly why players relax their supply checks here.
- Inside the labyrinth, the Demonic Servant's frontal pressure contrasts with the Lizardman Lord's learning AI: the former tests blunt weapons, shield-bearers and Switch; the latter tests not repeating the same Sword Skill rhythm until it is read.

### Floor boss: The Gleam Eyes

A deep-blue demon-type boss: goat head, twisted long horns, rope-like bulging muscle, beast legs covered in deep-blue fur, wielding a huge zanbato-type weapon; it attacks with sword and fists and fires purple energy orbs from its mouth. The serpentine tail was not actually used in the canon battle. Full sourcing, original phased mechanics, Switch windows and the unknown-LA explanation are in [`boss.md`](./boss.md).

## 5. System Rules & Progression

- **Act**: Act VII, "Frontline Resolve and the Trial of Despair" (F061–F075), steel-visibility baseline about 65%. This floor puts its steel anchors in the labyrinth mountain's steel ribs and the shadow of the floor above, without changing Kamdet's canon low brown buildings.
- **Recommended level**: **82–88**, based on the Lizardman Lord's canon Lv.82 anchor and Act VII's player band of 78–96; a project recommendation, not a canon-published entry level.
- **Boss HP bars**: this project uses **8**, at the top of Act VII's 7–8 baseline. Canon sources checked do not state The Gleam Eyes' HP-bar count; 8 is project scaling, not passed off as canon.
- **Recommended raid size**: **42–48** for a formal attempt, aligned to Act VII. The canon battle's 20 people with no strategy meeting was an anomaly and a tragedy, not a recommended formation.
- **Material tier**: Crystallite Dragon-Steel / Stardust Alloy, key materials including crystallite ingots, extreme-cold dark iron and skeletal heavy-armor plates. Side-quest rewards must not exceed the Act VII standard by more than one tier.
- **Crystal rule**: the boss room is an anti-crystal area. Healing, teleport and other crystals cannot serve as boss-fight insurance; potions, shield-bearers, Switch, positioning and door control are the way back.
- **No magic**: the purple energy orbs are a monster ability; the player side still has only cold weapons, Sword Skills, crystal items and physical tactics. The Gleam Eyes' energy attacks must not be written as a player-learnable magic system.
- **Dual Blades**: a Unique Skill granted to the player with the fastest reaction speed; Kirito is its holder. This floor does not make Dual Blades obtainable by players, nor Starburst Stream a general Sword Skill reward.

## 6. Cross-Floor Threads

- **To Floor 75**: once The Gleam Eyes falls, the next floor's main town Collinia opens; the exposure of Dual Blades leads directly to Kirito's duel with Heathcliff, his joining the Knights of the Blood Oath, and Floor 75's sealing boss room. Floor 74 teaches players "crystals can fail"; Floor 75 then teaches "doors can close too."
- **Army thread**: Kobatz's death is not a single boss casualty but prior pressure behind the Army's standing, Kibaou's ambition and the Thinker imprisonment incident. This floor's original roster and supply side quests add only a logistics viewpoint and do not rewrite Army leadership's fate.
- ***The Unwritten Roster* pre-node** (original cross-floor relay): the long thread *The Frontline Clearing Group's Unwritten Roster* originally focuses on Floors 76–100; Floor 74 can serve as its emotional precursor — the first roster entry where "three people are known dead, but only one name is known." Later floors relaying this should preserve the weight of the blanks and not invent canon names for the two unpublished dead.
- **Cloudsail Caravan supply line** (suggested relay): Kamdet's supply street and the blue-flower retreat camp can become an observation point for frontline supply-price swings; if the caravan sets up here, it sells not luxuries but potions, repairs and "verified retreat information."

## 7. Sensory Environment & Audio

- Environment physics and five-sense spec: see [`environment.yaml`](./environment.yaml)
- Town / field / labyrinth / boss music spec: see [`audio.md`](./audio.md)
- Sensory core (original synthesis): **dry earth, blue flowers, obsidian, blue fire**. Kamdet is sun-baked tile and brick dust, the meadow damp floral scent and wind, the labyrinth cold stone, dead wood and the echo of metal shields, and the boss room nothing but blue flame and the low hum of a zanbato cutting air.

## 8. Engine Tech Spec (original to this project)

- **Rendering**: Three.js WebGPU + TSL (`three/webgpu` entry, await renderer.init(), NodeMaterial; ShaderMaterial/onBeforeCompile are incompatible and must be rewritten in TSL, post-processing via the PostProcessing node chain). Instanced flower clusters for the meadow, modular obsidian labyrinth walls, boss-room blue flames via emissiveNode plus particles; Sword Skill light trails as TSL trails, monster shattering via positionNode displacement.
- **Physics**: Rapier3D (@dimforge/rapier3d-compat, Kinematic Character Controller, swept-capsule Sword Skill hit tests to prevent tunneling, world.free() on floor unload). Zanbato blade-catching, door blocking and knockback via rigid bodies plus trigger zones; purple energy orbs are monster-ability hit zones, not player magic.
- **Assets**: Tripo3D only as original concept assistance (Kamdet street houses, blue flowers, retreat board), manually retopologized and manifest-registered before commit; concept art WebP ≤500KB, large .glb/.blend hosted externally with SHA-256 registered. No official screenshots, ripped models or unlicensed material.
- **Performance budget**: town Draw Calls ≤160, field ≤220, boss room ≤100; core NPCs 15k–30k tris, crowd 5k–10k, The Gleam Eyes ≤60k tris (original project budget).

## 9. EXP/HP, Economy, NPC Five Categories & Art Scale (original / project curves)

The original work publishes no official EXP/HP formula; the following uses the repo project formula: Lv82 EXP 416,617 / HP 16,207 (against the Lizardman Lord's canon Lv.82 anchor), Lv85 445,252 / 16,889, Lv88 474,760 / 17,576. The Lizardman Lord's 8,120 EXP / 1,000 Col on defeat is a canon anchor and is not rewritten by formula.
Unified economy spec: inn median about 4,850 Col (3,200–6,500 band), expected per-floor income ≈ inn median ×50 ≈ 242,500 Col (lodging about 14%, over 7 nights), faucet/sink 1.05–1.15, `base_col(floor)=30×1.035^(floor-1)` calibrated to canon anchors; basic consumables hold canon fixed prices, services +1.8%/floor, level-appropriate equipment +3.5%/floor, act-boundary jumps ≤15% — all original project conventions. Boss damage as player HP% is in boss.md §6.
NPC five categories (project classification): 1 Merchant/smith = Bruno, Maren's supply; 2 Information broker = Ian's verified surveying; 3 Quest residents = Maren, Sera; 4 Town guard = plaza patrol background template (project expansion; canon safe zones rely on the anti-crime code); 5 AI clearing companion = doorway wounded-team template (project expansion; canon companions are real players). All four NPC cards now carry persona YAML, daily_routine and knowledge_boundary.
Art scale: corridors ≥3.6 m, boss room ≥40 m / ceiling ≥18 m, door frames 2.3×1.3 m, characters 7.2–7.5 heads tall; PBR dry stone roughness 0.80–0.95 / metalness 0, oxidized iron 0.55–0.80 / 0.85–1.0, brushed steel 0.25–0.45 / 1.0, leather 0.50–0.80 / 0, cloth 0.85–1.00 / 0, albedo never pure black/white, ACES, packed ORM channels. Color temperature: noon 5,600K, dusk 2,900K, window light 2,700K, torches 1,800K, boss-room blue-flame cold ambient around 8,000K.

## 10. Six-Dimension Self-Review (after deepening; original self-assessment)

| Dimension | Score | Basis |
| :--- | :---: | :--- |
| Ten-act positioning (20) | 19 | Act VII, 2.7 km, steel visibility 65%, first anti-crystal area as canon anchor |
| Five-sense environment (20) | 19 | Dry earth / blue flowers / obsidian / blue fire, full environment parameters |
| Narrative tension (20) | 20 | A battle with no strategy meeting, 3 dead, Dual Blades revealed, roster blanks never invented |
| Interactive mechanics (15) | 14 | Three-phase boss frame data, Switch, doorway team, dual-solution side quests |
| Cross-floor connectivity (15) | 14 | Floor 73 retreat carry-over, Floor 75 sealing foreshadow, Army and Unwritten Roster threads |
| Zero filler (10) | 9 | Canon / Integral Factor / original tiering, unknowns stated as unknown, original content labeled per file |
| **Total (100)** | **95** | Self-assessment for review comparison, not a maintainer score |

## 11. Community Ideas Welcome

Welcome, everyone — please contribute ideas for this floor. We will integrate contributed ideas into the floor documents and credit who made them. (歡迎其他人補充想法，我們會負責整合進去並註明是誰做的。)
