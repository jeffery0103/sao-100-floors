---
floor: 90
name_zh: "第 90 層：蒼穹迴廊"
name_en: "Floor 90: Celestial Corridor"
status: "beta3d"
floor_keeper: "@tommykm"
canon_anchor: false
diameter_km: 1.55
recommended_level: "111-116"
biome: "Stratospheric starlight & v2.0 Celestial Astrolabe Megaclock × dark charcoal-slate & walnut 3D stained-glass mountain sanctuary above the solid 89-floor starlight abyss (90% steel visibility)"
ai_assisted: true
ai_role: "Synchronized with live 3D world & DEVLOG v5.8 curated by floor keeper @tommykm: upgraded status to beta3d, dark charcoal-slate & walnut 3D stained-glass architecture, r=626m/Y=322m Celestial Astrolabe Megaclock v2.0, v3.1 solid 89-floor abyss (4,600 roofs & 30,000 lights), Google Lyria 3 3-track D-minor BGM suite + 224-file spatial SFX engine, and Boss Kronos 3D redesign & Issue #623 open co-creation roadmap"
---

# Floor 90: Celestial Corridor (`蒼穹迴廊`)

> 🎮 **[Play the Live Floor 90 3D World](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-090/)** · 🛠️ **[3D Architecture & Engineering DEVLOG (v5.8)](../../docs/demos/floor-090/DEVLOG.md)**
>
> **Live 3D Beta Status (`🟣 3D Beta / beta3d`)**: Now live with `178` Draco-free 2K WebP `.glb` assets (+ `46` zero-copy shared winter props), custom pure-geometry `*_col.glb` Trimesh colliders with dual `MeshBVH` (`cameraBvh` 4×4 Bayer Dither), sculpted **3D wrought-iron & walnut stained-glass windows** paired with a `12`-light dynamic physical `PointLight` pool, the `Y = 322 m` **Celestial Astrolabe Megaclock v2.0**, the **v3.1 Solid Lower-89 Tower Abyss** (`4,600` snow roofs & `30,000` starlight points), a **3-track Google Lyria 3 D-minor chamber BGM suite**, a **224-file/60-pool standalone local spatial SFX engine**, plus **6 patrolling town residents (`[P]` toggle) and 20 de-formulaized 5-mode field inspection traces (`[E]` interact)** (`114 FPS` at spawn / `165 FPS` at South Overlook).
>
> **Co-Creation & Phase 2–3 Roadmap (Issue `#623` / `#448`)**: While the 3D mountain sanctuary, megaclock, lower-89 abyss, and audio engines are 100% live, the **Floor Boss, high-altitude monsters, NPC scripts, and quests in this directory remain early v1 drafts** open to iterative redesign and community co-creation (`#623`). The Floor Boss is actively being redesigned around Floor 90's **`Gears × Winter × Imposing × Time`** pillars into ***Kronos, Sovereign of the Winter Chronoprison (`凜冬時獄王・克羅諾斯巨像`)*** (`5.80 m` cold-steel colossus with a `3.40 m` counter-rotating double-layer astrolabe back gear halo and `4.35 m` calibrated pendulum greataxe), and low-floor wild beasts are excluded in favor of high-altitude clockwork constructs such as the ***Gear-Impaled Frost-Spine Ogre***.

![Floor 90 Celestial Corridor Hero Aerial](./assets/aerial.jpg)

> Stepping off the 80-segment four-step chiseled stone plinth and forged brass octagram compass of the Teleport Gate, thin `68.2 kPa` stratospheric air presses on your lungs while 22 Gothic Y-spoke etched astrolabe gears and a `125 m` star-dial pendulum (`Ø37 m` bob at `Y = 80.50 m`) suspended beneath Floor 91 (`r = 626 m`, `Y = 322 m`) send a deep `38 Hz` mechanical pulse through the stone every twelve seconds. Behind you climbs the last thousand-player high-fantasy mountain town before the summit—hand-chiseled dark charcoal-slate (`#2b3446`) and deep walnut half-timber houses glowing with 3D wrought-iron amber stained glass, laced with fourteen lantern skybridges and fed by a `250°` cliffside three-crane hoist viaduct. Seventy paces south through the Gothic-columned Keepers' Vestibule lies a frost-rimmed stone parapet lined with bronze campaign nameplates: overhead opens an indigo starfield; below through parted night clouds, seven coaxial conical tiers of `4,600` snow-dusted roofs and `30,000` lights twinkle across Floors 89–1.

- **Strata Act**: Act IX — *Celestial Trials* (F086–F095)
- **Tier**: 🏛️ **Hero Floor** · 🟣 **3D Live Beta (`beta3d`)** · 🧵 **Cross-Floor Thread III (*The Unwritten Roster*) Core Milestone** · **"The Last Hearth of Humanity"**
- **Historical Role**: Beyond Floor 90, Floors 91–98 narrow drastically into austere frontline camps and Floor 99 is a commercial-free gatehouse. Floor 90 is the **final full-scale high-fantasy sanctuary capable of housing over a thousand players**.
- **繁體中文版**：[`README.md`](./README.md)
- **Engine & Design Package Files (v5.8 Live Sync)**:
  - **3D Engineering DEVLOG**: [`../../docs/demos/floor-090/DEVLOG.md`](../../docs/demos/floor-090/DEVLOG.md)
  - **Dual Aerial Masters & 8-View Concept Gallery**: [`views.md`](./views.md)
  - Sightlines, 3D Stained-Glass Pipeline & Benchmarks: [`art.md`](./art.md) · Unified PBR Prompts: [`art-prompts.md`](./art-prompts.md)
  - 1-Meter 3D Topology: [`map.yaml`](./map.yaml) · Sensory & Microclimate: [`environment.yaml`](./environment.yaml) · Master Engine Spec: [`design-spec.yaml`](./design-spec.yaml)
  - Lyria 3 3-Track Suite & 224-File Spatial Audio Spec: [`audio.md`](./audio.md)
  - Economy & Items: [`economy.md`](./economy.md) · [`items/README.md`](./items/README.md) · [`rumors/README.md`](./rumors/README.md)
  - Boss & Monster Drafts (+ 3D Redesign Roadmap): [`boss.md`](./boss.md) · [`monsters.md`](./monsters.md)

---

## 1. Spatial Architecture & Live 3D Systems (`1.55 km` Diameter ≈ `1.89 km²`, Solid 35 m Base Slab)

- **Celestial Astrolabe Megaclock v2.0 (`world/ceiling-megaclock.js`)**: Suspended under Floor 91's complete circular bearing disc (`r = 626.0 m`, offset south `Z = +118 m` so the northern Boss Cairn opens directly to the aurora sky; ceiling `Y = 322.0 m`, truss bottom `314.0 m`). Features `22` instanced Gothic Y-spoke etched master gears (`~980 m` span), a `125 m` four-column truss pendulum with an `Ø37 m` octagram star-dial bob (lowest point `Y = 80.50 m`), 8 clustered perimeter rib pillars with 16 vault ribs, and 4 dual-gear `Ø15.6 m` tension winches anchored via `60 m` forged iron chains and 6-strand cold-steel cables.
- **Lampwatch Bastion (`守燈廊`, South Rim 25%, `safe_zone`)**: Strictly low 2–3 story dark charcoal-slate (`#2b3446` Domain-Warped Rounded Stone SDF) and deep walnut oak dwellings across `0 m → +22 m` (7 rotating alpine house models `a, b, c, d, f, g, h` with spire variant `e` retired, custom `BVHTree`-fitted 3D wrought-iron/walnut stained-glass windows, zero-intrusion 3D wrought-iron streetlamp cages, a `12`-light dynamic `PointLight` pool, 80-segment 4-step teleport plinth with brass octagram compass, and the West Gate curved split fortress ramp `R_in = 37.30 m / R_out = 43.90 m`).
- **Sky-Winch Supply Depot (`250°` Outer Cliff)** & **Lantern Rim Overlook + v3.1 Solid Lower-89 Abyss**: Three heavy cliffside winch cranes feeding the West Gate viaduct; southern `45 m` cantilevered Gothic overlook featuring `TOMMYKM`'s octagonal monument plinth, the Campaign Pledge Nameplate parapet, 12 optical prisms, and a 7-tier coaxial solid tower abyss (`Y = -195 m .. -2,240 m`) with `Under-Slab Umbrella Shadow`, `4,600` night-blue snow roofs, `30,000` 3D starlight points, and `setQuestLightsEnabled(boolean)`.
- **Austere Outskirts & 20 De-Formulaized Field Traces (`[E]`)**: Western **Frost-Arch Barrens** (*Windbreak Arch Camp*), eastern `-10 m` **Counterweight Cable Gorge** (*Gorge Cable Waystation* + single-line ore cableway), northern **Nameless Crucible** (4 mechanical Resonance Gates + *Last Camp Before the Blade*), hidden `-18 m` **Zero-Degree Tuning Vault**, and the roofless `Ø96 m` **Starlight Blade Cairn**.

---

## 2. Quests, Characters & Boss Evolution Roadmap (v1 Drafts · Open Co-Creation `#623`)

- **Field Traces & Living Town Live Now**: `gameplay/town-ambient-life.js` runs 6 zero-bloat patrolling residents (`[P]`), and `gameplay/landmark-inspect.js` provides 20 de-formulaized 5-mode inspection points (`[E]`) across artifact close-ups, physical traces, human marks, sensory atmosphere, and real noticeboards.
- **Quests & NPCs (v1 Drafts)**: *Silent Eve Before Ten*, *Nameplates in the Wind*, *Cloudsail's Last Hearth*, and *38 Hz Etchings of the Tuning Vault* alongside Floor Keeper **`TOMMYKM`** (entering 3D production via dual-route `coat_front/coat_back` wool greatcoat + right-leg cold-steel brace & pure-Python broken-greatsword storm-lantern cane), Helene, Chloe, Sebas, and Noah remain open to co-creation refinement in Issue `#623`.
- **High-Floor Clockwork Constructs & Boss Redesign (`ADR-07`)**: Generic low-floor beasts are excluded; the northern Crucible introduces the ***Gear-Impaled Frost-Spine Ogre*** (`3.60 m` iron-muzzled Frost-Spine Ogre Giant impaled on the spine by a `2.05 m` broken cold-steel clockwork gear & twin pendulum spikes), while the Floor Boss evolves from the v1 *Hundred-Blade Pilgrim* draft ([`boss.md`](./boss.md)) into ***Kronos, Sovereign of the Winter Chronoprison*** (`5.80 m` Route B armored colossus + socketed Route A `Ø3.40 m` counter-rotating double-layer astrolabe back gear halo + Route A `4.35 m` calibrated pendulum greataxe).

---

## 3. Google Lyria 3 Chamber Suite & 224-File Standalone Spatial Audio

- **3-Track D-Minor Chamber Suite (`engine/bgm-player.js`)**: *Hearthside Vigil*, *Before the First Snow*, and *Before the Deep Snow* (~9 minutes of Nordic acoustic guitar, nyckelharpa/warm strings, solo cello, and stratospheric wind pads, `<1.90 MB` `.ogg` each, Fisher–Yates shuffle + `2.5s` equal-power `sin/cos` crossfade). See [`audio.md`](./audio.md).
- **224-File Local Spatial SFX Engine (`engine/winter-audio.js`)**: `60` sound pools / `224` `.ogg` files (`10.59 MB`, zero dependency on `floor-001`) implementing `1A + 2A + 3C + 4C` realistic mix convergence (`step_marble` on slate, `1650 Hz` LPF `step_snow_deep` on snow, 16 physical facility emitters, `triggerPendulumBeat()` `38 Hz` heartbeat, and `0.40x` ambient bed ducked cleanly beneath the BGM).
