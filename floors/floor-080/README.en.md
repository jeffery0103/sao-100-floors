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

> The instant the Teleport Gate light fades, thin -4°C air hits your lungs—sharp with high-altitude ozone and cold iron. Beneath your boots are riveted steel plates humming with a steady 52 Hz structural vibration. Above, there is no painted blue sky dome—only deep indigo stratospheric space and the naked diagonal steel trusses of Floor 81's underside. Ten meters past the southern railing, an endless white sea of clouds churns below. This is where Aincrad finally punches above the clouds.

Floor 80 is a **Hero Floor** of **Act VIII (*Above the Clouds*)**, with a disc diameter of **2.1 km (radius 1.05 km)** and **80% steel visibility**. Its core survival loop centers on **low atmospheric pressure (72.4 kPa, simulated for playability), sub-zero cold (-4°C day / -14°C night), and 18–26 m/s crosswinds**:

- **Hypothermia Gauge (max 720 pts)**: Leaving heated wind-shelters accumulates **+1 pt/s** (reaching 720 pts in 12 minutes triggers the *Hypothermia & Low Pressure* debuff: -35% stamina recovery, +0.15 s sword-skill recovery delay). Inside heated wind-shelters (Helios Outpost dome `R = 300 m`, and within `10 m` of each lit outer brazier; defined in [`map.yaml`](./map.yaml) `warm_zones`), the gauge drops by **-3 pts/s**.
- **Protections (multiplicative stacking; potion overrides to ×0)**:
  - **Low-Pressure Buffer Potion**: Halts hypothermia accumulation completely (**×0**) for **20 minutes**.
  - **Standard Windproof Cloak** (Ember Pavilion shop): **×0.5** accumulation rate (+0.5 pts/s alone).
  - **Rare Cloak — [`Stratosphere-Weave Windcloak`](./items/stratosphere-weave-cloak.md)**: **×0.25** accumulation rate (+0.25 pts/s alone).
  - **Hot Spiced Broth** (Ember Pavilion): **×0.5** for 20 minutes; **Three Outer Braziers lit**: **×0.5** along the Outer Truss Walkway (e.g., Rare Cloak × Broth = +0.125 pts/s; with Braziers lit = +0.0625 pts/s).

---

## 1. Spatial Layout (All Interior Zones Within 1.05 km Radius)

Full 3D meter-scale coordinates are defined in [`map.yaml`](./map.yaml) and bound to the 8 `sub_zones` in [`environment.yaml`](./environment.yaml):

- **Main Town — Helios Cloudbreak Outpost** (*South 0.74 km, Ø 0.60 km*): Anchored against the southern rim (Teleport Gate at `y = -1040 m`, 10 m from the cloud-sea railing), linked northward via a ~0.36 km wind-shielded cable walkway to the central three load-bearing steel pillars. Houses the Cloud-Sail Caravan's first high-altitude heated supply depot **Ember Pavilion** (standard inn night: **7,200 Col**) and Karen's pressurized forge.
- **Starvault Catwalk** (*Cantilevered 180 m south from `y = -1040 m` to `-1220 m`*): Unroofed steel-grating bridge suspended over the cloud deck, ending at the riveted bronze plate of *The Unwritten Roster*.
- **Outer Truss Walkway** (*East rim arc `R = 1.035 km`, 0.70 km arc, 15 m wide*): Half-open girder catwalk (18–26 m/s crosswinds) lined with 3 unlit coal-oil brazier stations at 220 / 440 / 660 m; primary gathering route for **Cloud-Sea High-Pressure Starsteel**.
- **Froststeel Cistern** (*West 0.55 km, 0.45 × 0.30 km*): Stepped iced-over steel basins (`μ ≈ 0.12`, 3–6 m slide on hard stops without crampons); primary source of **Sky-Vault Wind Crystals**.
- **F079 Service Shaft** (*Southwest rim 0.92 km*): Locked vertical maintenance shaft bearing forged calibration marks tied to Cross-Floor Thread 1 (Floor 79's fourth unnamed prototype blade, *Cloudcleaver*).
- **Six Outer Field Districts (v0.3, see [`map.yaml`](./map.yaml))**: **F1 SE Counterweight Rigging Yard** `(520, -480)`, **F2 NE Starsteel Girder Quarry** `(540, 440)`, **F3 NW Wind-Louver Cooling Forest** `(-560, 470)`, **F4 SW Retired Truss Ruins** `(-540, -460)`, **F5 North-Central Turbine Spine Plaza** `(0, 300)`, and **F6 Mid-East Caravan Staging Deck** `(580, 0)`.
- **Labyrinth — Gearwork Wind-Tunnel Core** (*North 0.68 km, Ø 0.32 km*): Multi-tier cylindrical turbine labyrinth (-6°C baseline) whose massive counterweight baffles reverse airflow every 20 seconds; topped by the Boss Arena (*Cloudbreak Outer Deck*).
- **Hidden Area — Hull Rivet Blindspot** (*South 1.06 km, flush against the outer hull wall 15 m below the Catwalk via maintenance ladder*): Calm 3 m/s triangular maintenance chamber holding the blueprint for the [`Stratosphere-Weave Windcloak`](./items/stratosphere-weave-cloak.md).

---

## 2. Interactive Quests & Cross-Floor Threads

- **Main Arc — *First Glance Above the Clouds & The Unwritten Roster: Page 80*** ([`quests/quest-f080-first-glance.md`](./quests/quest-f080-first-glance.md)): Ties into Cross-Floor Thread 3; sets `flag_f080_unwritten_roster_engraved` (boolean), `flag_f080_roster_name` (string), and `flag_f080_roster_tag` (`"fallen"` / `"living_rear"`) for callbacks on Floors 90 and 99.
- **Side Quest — *Lighting the Three Outer Braziers*** ([`quests/quest-f080-three-braziers.md`](./quests/quest-f080-three-braziers.md)): Ties into Cross-Floor Thread 2 (Cloud-Sail Caravan); sets `flag_f080_brazier_network_lit` (cuts Outer Truss hypothermia accumulation to +0.5 pts/s and lowers depot prices by 12%, vs. saving 2 days of raid prep time).
- **Side Quest — *Resonance of the Steel Ribs*** ([`quests/quest-f080-acoustic-damper.md`](./quests/quest-f080-acoustic-damper.md)): Dilemma between frontline scouts (`value: "locked"` for quieter labyrinth acoustics at the cost of walkway vibration and losing caravan warnings) and the caravan (`value: "tuned_chime"` for a 220 Hz 15-second falcon early-warning pitch shift).

---

## 3. Resident Characters (Players)

- **Reinhart, Hearth-Warden of Ember Pavilion** (Floor Keeper original character): [`npcs/reinhart.md`](./npcs/reinhart.md)
- **Karen, Pressurized-Forge Blacksmith**: [`npcs/karen.md`](./npcs/karen.md)
- **Shu, the Stratosphere Cartographer**: [`npcs/shu.md`](./npcs/shu.md)

---

## 4. Floor Boss & Signature Gear

- **Floor Boss — Altair, the Stratos Truss Warden** ([`boss.md`](./boss.md)): 9 HP bars, 48-player raid, pure clockwork/counterweight mechanical colossus (zero magic). Three-phase arena transition from Outer Deck → Gearwork Core (-6°C) → Shattered Sky-Truss Apex (-12°C), with an explicit overload trigger below 35% HP (>2 lever pulls within 10 s).
- **Last Attack Bonus**: [`Starsteel Galecleaver`](./items/starsteel-galecleaver.md) — One-handed sword with pure physical counterweight traits (no exclusive unique sword skill).
