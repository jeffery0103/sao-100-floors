---
floor: 80
name_zh: "第 80 層：雲層穿破點（高空強風與外殼鋼架之層）"
name_en: "Floor 80: Cloudbreak Point — High-Altitude Gale & Outer Steel Truss"
status: "draft"
floor_keeper: "@jeffery0103"
canon_anchor: false
hero_floor: true
act: 8
diameter_km: 2.1
recommended_level: "100-104"
biome: "Above-cloud high-altitude gale, exposed outer steel truss, low-pressure starvault catwalk, and gearwork wind-tunnel"
ai_assisted: true
human_curator: "@jeffery0103"
---

# Floor 80: Cloudbreak Point (English Edition)

> [中文主頁](./README.md) | [Spatial Map Spec](./map.yaml) | [Sensory Environment](./environment.yaml) | [Bestiary](./monsters.md) | [Economy & Forging](./economy.md) | [Art & PBR Prompts](./art-prompts.md) | [Floor Boss](./boss.md) | [Audio Spec](./audio.md)

> *Opening for players who enter directly from the URL with no Floor 79 clear. Players coming up from Floor 79 get the [stair-tower opening](./vignettes/first-arrival.md) instead.*
>
> The instant the Teleport Gate light dims, thin chilled air seeping through the southern `24 × 18 m` steel wind-gate frame hits your lungs—sharp with high-altitude ozone and cold iron. Beneath your boots are riveted steel plates humming with a steady 52 Hz structural vibration. Above, a 42 m frosted-glass dome and crisscrossing steel ribs cast pale lattice shadows across the deck, with the massive diagonal trusses of Floor 81's underside looming dimly beyond the glass; only through the narrow gate-slit ahead can you glimpse a sliver of surging grey-white clouds. The first unobstructed view of the cloud sea and stratospheric stars waits outside that southern wind gate—unlocked once you check in with Reinhart over your first bowl of hot broth.

Floor 80 is a **Hero Floor** of **Act VIII (*Above the Clouds*)**, with a disc diameter of **2.1 km (radius 1.05 km)** and **80% steel visibility**. Floor 80's sky-dome lights are not lit; overhead is the steel framework of Floor 81's underside. Its core survival loop centers on **low atmospheric pressure (72.4 kPa, simulated for playability), sub-zero cold (-4°C day / -14°C night), and 18–26 m/s crosswinds**:

- **Hypothermia Gauge (max 720 pts)**: Leaving heated wind-shelters accumulates **+1 pt/s** (reaching 720 pts in 12 minutes triggers the *Hypothermia & Low Pressure* debuff: -35% stamina recovery, +0.15 s sword-skill recovery delay). Inside heated wind-shelters (Helios Outpost dome `R = 300 m`, and within `10 m` of each lit outer brazier; defined in [`map.yaml`](./map.yaml) `warm_zones`), the gauge drops by **-3 pts/s**.
- **Protections (multiplicative stacking; potion overrides to ×0)**:
  - **Low-Pressure Buffer Potion**: Halts hypothermia accumulation completely (**×0**) for **20 minutes**.
  - **Standard Windproof Cloak** (Ember Pavilion shop): **×0.5** accumulation rate (+0.5 pts/s alone).
  - **Rare Cloak — [`Stratosphere-Weave Windcloak`](./items/stratosphere-weave-cloak.md)**: **×0.25** accumulation rate (+0.25 pts/s alone).
  - **Hot Spiced Broth** (Ember Pavilion): **×0.5** for 20 minutes; **Three Outer Braziers lit**: **×0.5** along the Outer Truss Walkway (e.g., Rare Cloak × Broth = +0.125 pts/s; with Braziers lit = +0.0625 pts/s).

---

## 1. Spatial Layout (All Interior Zones Within 1.05 km Radius)

Full 3D meter-scale coordinates are defined in [`map.yaml`](./map.yaml) and bound to the 14 `sub_zones` in [`environment.yaml`](./environment.yaml):

- **Main Town — Helios Cloudbreak Outpost** (*South 0.74 km, Ø 0.60 km*): Enclosed by a thick stone plinth and a **300 m radius, 42 m tall frosted-glass and steel-rib wind-dome** (with secondary airtight gates along the N/E/SW perimeter wall); the `60 × 45 m` Teleport Gate plaza sits inside the dome's southern bay facing the **`24 × 18 m` steel wind-gate frame** (`y = -1040 m`, 10 m inside the cloud-sea railing), linked northward via a ~0.36 km wind-shielded cable walkway to the central three load-bearing steel pillars. Inside, a **16 m cross-avenue** separates the wind-sheltered shops from the Cloud-Sail Caravan's **Ember Pavilion** (`(40, -840)`, a `34 × 44 m` stone-walled, five-steel-arch indoor stove hall with dual braziers, oak dining tables, caged hanging lamps, and a resident caravan supply clerk behind the L-shaped counter; same `-3 pts/s` dome warm-zone rate), **Cloudperch Inn** (`(-85, -790)`, **7,200 Col** per night—double steel shutters dull the 52 Hz hull hum so exhausted squads can rest), the **Caravan Freight Dock** (`(155, -670)`, depot prices shift -12%/+15% with *Lighting the Three Outer Braziers*), Karen's pressurized forge, and **Shu's Wind Observation Tower** (`(65, -550)`, 26 m high, whose upper `z = 22–26 m` cabin pierces the dome shell through an airtight steel collar to log raw high-altitude winds and unlock the wind-tunnel reversal timetable).
- **Starvault Catwalk** (*Cantilevered 180 m south from `y = -1040 m` to `-1220 m`*): Unroofed steel-grating bridge suspended over the cloud deck, ending at the riveted bronze plate of *The Unwritten Roster*.
- **Outer Truss Walkway** (*East rim arc `R = 1.035 km`, 0.70 km arc, 15 m wide*): Half-open girder catwalk (18–26 m/s crosswinds) lined with 3 unlit coal-oil brazier stations at 220 / 440 / 660 m; primary gathering route for **Cloud-Sea High-Pressure Starsteel**.
- **Froststeel Cistern** (*West 0.55 km, 0.45 × 0.30 km*): Stepped steel basins that catch cloud-surge fog, which freezes into the ice: a translucent fresh layer over packed older ice (`μ ≈ 0.12`, 3–6 m slide on hard stops without crampons); primary source of **Sky-Vault Wind Crystals**.
- **F079 Service Shaft** (*Southwest rim 0.92 km*): Locked vertical maintenance shaft bearing forged calibration marks tied to Cross-Floor Thread 1 (Floor 79's fourth unnamed prototype blade, *Cloudcleaver*).
- **Cloudbreak Ascent Stair-Tower (F079 Exit)** (*Southwest `(-750, -480)`, R = 890 m, radius 14 m*): Spiral staircase exit piercing the 25 m floor slab (chassis) from the Floor 79 Boss room (`197.4 m` NW of the locked Service Shaft). After the Teleport Gate is activated, it remains an open crystal-free two-way shortcut between Floors 79 and 80 (leeward wind factor `0.40`, no brazier warmth).
- **Inter-Zone Ground Surfaces & Micro-Landmarks (v0.5, see [`map.yaml`](./map.yaml) & [`environment.yaml`](./environment.yaml))**: Open deck space between the 14 zones is divided into five physical surface types—*Caravan Diamond-Plate Roads* (`μ = 0.76`), *Bare Girder Seam Zones* (`μ = 0.65`, 12 m rivet grid & 48 m expansion joints), *Frost-Patch Ice Zones* (W/NW `μ = 0.22`, -2°C), *Angled Wind-Baffle Arrays* (0.45 leeward wind factor), and *Retired Machinery Fields* (`μ = 0.68`)—linked by 10 named tactical micro-landmarks (`L-01`–`L-10`) for shelter, navigation, and climbing.
- **Six Outer Field Districts (v0.3, see [`map.yaml`](./map.yaml))**:
  - **F1 SE Counterweight Rigging Yard** `(520, -480)` — Four 28 m counterweight booms swing and clank overhead in crosswinds thick with antifreeze oil and damp coal dust. Caravan crews hoist fuel toward the Outer Truss while fending off *Starsteel Shear-Falcons* and patrol-type *Wind-Tunnel Piston Automatons*, directly supporting *Lighting the Three Outer Braziers* (Thread 2).
  - **F2 NE Starsteel Girder Quarry** `(540, 440)` — Three stepped exposed-steel cutting benches (0 / +4 / +8 m) dusted with sharp metallic grit; primary quarry for **Cloud-Sea High-Pressure Starsteel** feeding Karen's forge, ambushed from underneath by resin-spitting *Girder Stalkers* with elite *Truss Sentinels* guarding the deeper veins.
  - **F3 NW Wind-Louver Cooling Forest** `(-560, 470)` — Arrays of 14–22 m vertical radiator louvers slice high-altitude gales into humming leeward alleys (-1.5°C offset, frost-rimed edges). Diving *Shear-Falcons* and ambushing *Rime-Plated Girder Stalkers* roam here, rewarding stealth squads that hug leeward cover to cut hypothermia buildup.
  - **F4 SW Retired Truss Ruins** `(-540, -460)` — Tilted retired steel arches and snapped rivet columns whistle through rusted grating where early crews abandoned the old cargo line. Crossing this quiet wreck leads straight to the **F079 Service Shaft** and the cross-floor *Cloudcleaver* marks (Thread 1).
  - **F5 North-Central Turbine Spine Plaza** `(0, 300)` — Pre-raid staging deck flanked by 9 m windbreaks right before the labyrinth's south entrance, vibrating with the turbine hum below. This is where the 48-strong raid force forms up in tense silence for its final pressure check before pushing the gate.
  - **F6 Mid-East Caravan Staging Deck** `(580, 0)` — Flat steel marshaling yard with two curved canvas-and-steel wind shelters flapping above residual charcoal warmth, linking inland cargo carts via ramp directly onto the midpoint of the Outer Truss Walkway.
  - **Town-to-Labyrinth Route Trade-offs**: The **central spine** via F5 is shortest and clearest but absorbs full headwinds and hypothermia; the **western route** through Froststeel Cistern and F3 louvers offers leeward shelter at the risk of ice-slipping and *Girder Stalker* resin ambushes; the **eastern loop** (F1 → F6 → Outer Truss / F2) enables cargo resupply and starsteel gathering but takes longest under 26 m/s crosswinds.
- **Labyrinth — Gearwork Wind-Tunnel Core** (*North 0.68 km, Ø 0.32 km*): Multi-tier cylindrical turbine labyrinth (-6°C baseline) whose massive counterweight baffles reverse airflow every 20 seconds. Progression climbs four vertical stages: **L1 Intake Maintenance Hall** (`z = 0 m`, 10 m corridors), **L2 Dual-Impeller Counterweight Gallery** (`z = 12 m`, 8 m cross-bridges above the 18 m brass impeller shaft with twin 28×20 m shelter rooms), **L3 Four-Way Wind-Gate Mechanism Tier** (`z = 24 m`, 8 m corridors where mistimed manual lever pulls slam reverse gales into heavy armor), and **L4 Gearwork Cylinder Core** (`z = 36 m`, Ø 84 m, 26 m clearance to `top_z = 62 m`—Boss Phases 2–3, below the Ø 96 m *Cloudbreak Outer Deck*). Under *Resonance of the Steel Ribs*, `locked` cuts the hull hum by 60% for crisp lever/vent audio cues (at the cost of corridor vibration), while `tuned_chime` trades 220 Hz acoustic clutter in L1–L3 for 15-second town-wide falcon warnings. Topped by the Boss Arena (*Cloudbreak Outer Deck*). Before the Boss fight, the exterior spiral ramp is sealed by an upper wind-gate; squads ascend from **L3 via a bypass maintenance shaft skirting L4** to reach `z = 68 m`. Once Altair falls, the wind-gate unlocks, letting the raid climb back from `z = 36 m` to `68 m` and ascend the north-rim stairwell to Floor 81.
- **Hidden Area — Hull Rivet Blindspot** (*South 1.06 km, flush against the outer hull wall 15 m below the Catwalk via maintenance ladder*): Calm 3 m/s triangular maintenance chamber holding the wall-engraved weave recipe unlock for the [`Stratosphere-Weave Windcloak`](./items/stratosphere-weave-cloak.md).

---

## 2. Interactive Quests & Cross-Floor Threads

### Six-Beat Story Arc
1. **Arrival & First Broth**: There are two openings. **With a Floor 79 clear on record**: you and your AI raid team emerge from the SW **Cloudbreak Ascent Stair-Tower** `(-750, -480)` and march `743 m` without cold gear (`620/720` hypothermia), and **you** activate the Teleport Gate, allowing Reinhart and Karen to port in and light the depot (full script: [`vignettes/first-arrival.md`](./vignettes/first-arrival.md)). **Entering directly from the URL (no Floor 79 clear)**: you start at the Teleport Gate (the passage at the top of this page), glimpse a sliver of pale clouds through the southern `24 × 18 m` wind-gate slit beneath the frosted-glass dome. After either opening, report to Reinhart inside Ember Pavilion to unlock the south wind gate and learn the 720-pt hypothermia rule. A player who already met Reinhart at the campfire on Floor 21 (`flag_f021_soran_tune_heard`) is recognised the first time they talk: "It's you. Still climbing."
2. **Three Outer Braziers**: Move from the Caravan Dock through **F1** (`D-1`) up the ~760 m / +6 m ramp to the Outer Truss, choosing between a 2-day escort (braziers lit, -12% prices) or skipping ahead (+15% prices).
3. **Unwritten Roster**: On a clear night, the south gate opens to the first unobstructed view of the cloud sea; engrave a fallen comrade, a rear-line supporter, or leave the bronze plate blank, unlocking Shu's lead to the Blindspot wall-engraved weave recipe (personal 5 s trace unlock; first-trace cosmetic clasp & title, once per save).
4. **Resonance & Six Districts**: Choose `locked` or `tuned_chime` in *Resonance of the Steel Ribs*, run dispatches across F1–F6 (returning **D-3** readings earns Shu's wind-tunnel timetable; **D-4** matches F079 *Cloudcleaver* marks), and assemble at **F5** for the 48-strong silent roll call.
5. **Boss Raid (Altair)**: Climb L1–L3 via the bypass maintenance shaft to `z = 68 m`, drop to `z = 36 m` for lever-timed counter-braking (respecting the ≤2 pulls / 10 s overload warning below 35% HP), and finish Phase 3 for *Starsteel Galecleaver*.
6. **Ascent to Floor 81**: With the flywheel stopped, the sealed exterior spiral ramp opens; the raid returns to `z = 68 m` and climbs the north-rim stairwell up through the Floor 81 chassis (underside at `z = 260 m`) to the Floor 81 ground (about `z = 285 m`, provisional).

> Three-floor mainline (the caravan hauling song), three scenes: [`vignettes/caravan-song.md`](./vignettes/caravan-song.md).

- **Main Arc — *First Glance Above the Clouds & The Unwritten Roster: Page 80*** ([`quests/quest-f080-first-glance.md`](./quests/quest-f080-first-glance.md)): Ties into Cross-Floor Thread 3; sets `flag_f080_unwritten_roster_engraved` (boolean), `flag_f080_roster_name` (string), and `flag_f080_roster_tag` (`"fallen"` / `"living_rear"`) for callbacks on Floor 90.
- **Side Quest — *Lighting the Three Outer Braziers*** ([`quests/quest-f080-three-braziers.md`](./quests/quest-f080-three-braziers.md)): Ties into Cross-Floor Thread 2 (Cloud-Sail Caravan); sets `flag_f080_brazier_network_lit` (cuts Outer Truss hypothermia accumulation to +0.5 pts/s and lowers depot prices by 12%, vs. saving 2 days of raid prep time).
- **Side Quest — *Resonance of the Steel Ribs*** ([`quests/quest-f080-acoustic-damper.md`](./quests/quest-f080-acoustic-damper.md)): Dilemma between frontline scouts (`value: "locked"` for quieter labyrinth acoustics at the cost of walkway vibration and losing caravan warnings) and the caravan (`value: "tuned_chime"` for a 220 Hz 15-second falcon early-warning pitch shift).
- **Short Field Dispatches — *F1–F6 Wind-Zone Contracts*** ([`quests/quest-f080-field-dispatches.md`](./quests/quest-f080-field-dispatches.md)): Six 6–10 minute repeatable/daily contracts (D-1 to D-6) anchored to the six outer field districts, using only existing monsters and world flags with life-skill and frontline choices.

---

## 3. Resident Characters (Players)

- **Reinhart, Hearth-Warden of Ember Pavilion** (Floor Keeper original character): [`npcs/reinhart.md`](./npcs/reinhart.md)
- **Karen, Pressurized-Forge Blacksmith**: [`npcs/karen.md`](./npcs/karen.md)
- **Shu, the Stratosphere Cartographer**: [`npcs/shu.md`](./npcs/shu.md)
- **Town-Life Vignettes (Non-Canon)**: [`vignettes/town-life.md`](./vignettes/town-life.md) — three short character-voice scenes (clear night, shear gale, first lit-brazier evening).
- **The Caravan Hauling Song (three-floor mainline)**: on the F6 ramp the caravan sings *The Smith Who Went Up* while hauling ([`audio.md`](./audio.md) section 6); Karen and Reinhart each react to the song (see their character files).

---

## 4. Floor Boss & Signature Gear

- **Floor Boss — Altair, the Stratos Truss Warden** ([`boss.md`](./boss.md)): 9 HP bars, 48-strong raid (you plus AI raiders), pure clockwork/counterweight mechanical colossus (zero magic). Three-phase arena transition from Outer Deck → Gearwork Core (-6°C) → Shattered Sky-Truss Apex (-12°C), with an explicit overload trigger below 35% HP (>2 lever pulls within 10 s); includes the L1–L3 labyrinth push script and live raid callouts with the post-victory climb back to `z = 68 m` for Floor 81 in [`boss.md`](./boss.md) (*§6–7*).
- **Last Attack Bonus**: [`Starsteel Galecleaver`](./items/starsteel-galecleaver.md) — One-handed sword with pure physical counterweight traits (no exclusive unique sword skill). The Last Attack is always credited to you, even if an AI teammate lands the final blow.

---

## Field Leveling Guide

> Strictly aligned with Act VIII (`Lv.94–108`); recommended levels assume a party of 4–6 (you plus AI teammates), accounting for wind shear, ice friction, and cold accumulation.

| Order & Zone | Rec. Level | Monster Mix (`monsters.md`) | Density (`100×100 m`) | Respawn | Key Materials |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **1. F6 Caravan Loading Deck** | **Lv.96–98** | Starsteel Shear-Falcon | `2.0–3.0` | `180s` | High-Altitude Steel Feather, Wind-Crystal Shard |
| **2. F1 Wind-Counterweight Rigging Yard** | **Lv.97–99** | Falcon 70%, Piston Automaton 30% | `2.5–3.5` | `210s` | Steel Feather, Precision Gear Core, High-Pressure Starsteel |
| **3. F4 Retired Truss Scrapyard** | **Lv.98–100** | Girder Stalker 65%, Piston Automaton 35% | `3.0–4.0` | `240s` | High-Pressure Resin, Rime Carapace (crampon boots) |
| **4. Froststeel Cistern** | **Lv.99–101** | Rime-Plated Girder Stalker | `3.5–4.5` | `210s` | Sky-Vault Wind-Crystal, Rime Carapace, Resin |
| **5. F5 North-Central Spine Plaza** | **Lv.100–101** | Rim Falcons + North-Gate Automatons | `1.5–2.0` | `300s` | Precision Gear Core, High-Pressure Starsteel |
| **6. Outer Truss Walkway** | Unlit **101–103**<br>Lit **99–101** | Falcons (air) + Stalkers (under-beam) | `4.0–5.0` | `180s` | High-Pressure Starsteel, Steel Feather, Resin |
| **7. F3 Windbreak Louver Forest** | **Lv.101–102** | Falcon 50% + Stalker 50% | `4.5–5.5` | `180s` | Wind-Crystal, Steel Feather, Resin |
| **8. F2 Slanted Starsteel Quarry** | Outer **101–102**<br>+8m **103–104** | Outer: Stalkers; +8m: **Truss Sentinel (Elite)** | Outer `4.0–5.0`<br>Elite `1/tier` | `210s` / `600s` | High-Pressure Starsteel, Sky-Vault Starsteel Ingot, Gear Core ×2 |

### 4-Stage Progression (`Lv.96` → `Lv.103–104`, ~18–22 hrs)
1. **Stage 1 (`Lv.96 → 98`, ~4h)**: Grab hot broth + standard windproof cloak (`×0.5`), grind **F6 ↔ F1** Falcons and **F4 East** Stalkers to craft **crampon boots** (`6,500 Col`).
2. **Stage 2 (`Lv.98 → 100`, ~5h)**: Complete ***Three Braziers on the Outer Shell*** (halving east-side cold + 12% supply discount) and ***First Glance Above the Clouds***; farm **Cistern** & **Walkway** to craft ***Stratosphere Weave Cloak*** (`×0.25`).
3. **Stage 3 (`Lv.100 → 102`, ~5.5h)**: Complete ***Low Hum of the Steel Ribs***; farm **F3 Louver Forest** for rapid EXP/Col and bring AI teammates (5–9 recommended) against the weekly regional bosses **RB-01 / RB-02**.
4. **Stage 4 (`Lv.102 → 103–104`, ~5.5h)**: Practice leeward turbine-stalling vs **Truss Sentinels** on **F2 +8 m** tiers, clear **RB-03** (bring 9–11 AI teammates), rehearse 20 s wind-reversal Switches in **L1–L2**, and muster the 48-strong AI raid for Altair.

- Weekly regional bosses (**RB-01**–**RB-03**) and their unique drops are detailed in [`monsters.md`](./monsters.md).
