---
ai_assisted: true
ai_role: "人類層主定下視角、版面與互動的取捨（第三人稱、照第 1 層排 HUD、只顯示真的存在的動作）；AI 協助實作並撰寫本份模組契約，由層主在瀏覽器逐項實測後審校"
human_curator: "@dimon-kee"
---

# Floor 049 demo: module contract

Zero build, zero npm. Native ES modules (three.js from a CDN importmap), so serve over HTTP (`python -m http.server`); opening `index.html` as `file://` is blocked by the browser for module imports. Maintainer: @dimon-kee.

Each builder touches **only their own files** (table below). Shared files change only for a bug fix, in their own PR.

## Files

| File | Owner | Job |
|---|---|---|
| `index.html` | core | Shell: three.js importmap (jsdelivr, 0.170.0), CSS, WebGL canvas, valley panels, `#side` column, `#overlay-root`. Do not edit to add a feature. |
| `game.js` | core | State, scene registry, loop, core HUD, panels/overlays API. |
| `world-data.js` / `world-engine.js` | core | FALLBACK + live YAML loader / pure rules. **The whole demo is driven by the live `environment.yaml` (and boss.md); never copy its numbers into JS constants.** |
| `app3d.js` | core | 3D shell: renderer, 3D scene switching, day-cycle lighting, main loop. |
| `daycycle.js` | core | Pure `lookAt(spec, tMin)`: yaml phases -> continuous sky/fog/sun/hemi values. |
| `walk3d.js` | core | Free walking: WASD, collision, walking speed; writes `player.metres` / `player.z`. |
| `touch3d.js` | core | Touch controls (stick, look, lamp / sword / interact / Go-Stop buttons); markup `#touch` in `index.html`. |
| `minimap.js` | core | Always-on corner minimap (road, stones 1-8, the Hollow's spur, a facing arrow); graphics only, no words. Drawn from `render/terrain.js` data; `mapLayout` is pure. |
| `camera3d.js` | core | The only place that knows the camera mode (third person now; the body is avatar3d.js, the shared Kirito rig). |
| `deps3d.js` | core | Builds `deps` (batcher, noiseTex, material, terrain) from `render/`. |
| `render/primitives.js`, `render/terrain.js` | render builder | Batcher, noise texture, valley material; terrain + height functions. Core only calls them from `deps3d.js`. |
| `i18n.js`, `strings/core.js` | core | zh/en lookup, language toggle. |
| `features/valley.js` | core | Scene `valley`. |
| `features/manifest.js` | core | List of features. Already lists all below; do not edit. |
| `features/dialogue.js`, `strings/dialogue.js` | dialogue builder | NPC dialogue. |
| `features/quest.js`, `strings/quest.js` | quest builder | 《試片》 quest flow. |
| `features/hollow.js`, `strings/hollow.js` | quest builder | Scene `white-lamp-hollow`. |
| `features/boss.js`, `strings/boss.js` | boss builder | Scene `boss`, defeat overlay. |
| `synthplayer.js` | audio | WebAudio interpreter for the `docs/shared/audio/synth` score format (looping tracks, crossfade, effects, silence cut, master volume). Follows `synth.mjs`; selftest checks its scheduling maths. |
| `features/audio.js`, `strings/audio.js` | audio | Sound switch + volume slider (off until clicked), music per scene / boss phase / lantern, footsteps, sword slash, the half-second silence. |
| `scenes/lockcue.js` | boss builder | Pure lock-on cue functions (`lockedOn`, `tintOpacity`, `vignetteOpacity`). Accessibility: the tint is a 1 Hz breath and flat under `prefers-reduced-motion`, the vignette carries the cue when glare whites the screen out, and both stop the moment the move fires. Guarded by selftest; keep them pure so it can import them. |
| `selftest.js` | everyone, append only | Add your own assertions at the end of the relevant block. |

## Feature module

```js
export default { id: 'quest', flags: { flag_f049_x: false }, install(G) { /* register scene, bind events, mount panels */ } };
```
Features never import `game.js`; they receive `G` in `install(G)`. `install` runs after `environment.yaml` is loaded, so `G.spec` is ready. `G.state` also exists during `install` (scene `null`, flags at their defaults, `ext` empty), so `G.panel(id, sceneId)`, `G.mountOverlay`, `G.getFlag`, `G.setFlag`, `G.setMsg`, `G.setLamp`, `G.setClock` are all safe there. Two limits: (1) `G.reset()` runs once more right after all installs and wipes `G.state`, so anything you *set* during `install` is discarded: create your `ext.<id>` slice in `G.on('reset', ...)`, and change flags later from events or scene hooks; (2) `G.setScene` throws during `install` (scenes are still registering); call it from `enter`/events. Feature code may import `world-engine.js` / `world-data.js` (read only).

## Shared state: `G.state`

| Field | Meaning | Who may write |
|---|---|---|
| `scene` | active scene id | only `G.setScene(id, params)` |
| `clock.tMin` | minutes into the 180-min cycle | game loop; `G.setClock()` |
| `clock.speed` | sim seconds per real second (1/60/300) | valley UI |
| `player.lamp` | `coloured` / `white` / `dark` | `G.setLamp()` (any scene) |
| `player.metres, z, moving, glare, lost` | valley walk (`walk3d.js` writes metres/z/moving; valley logic writes glare/lost and may teleport metres, after which z snaps to the road) | other scenes read only |
| `flags` | world flags | `G.setFlag(name, v)` only, by the feature that owns the flag |
| `msg` | the one message line `{key, params}` | `G.setMsg(key, params)`; `null` clears |
| `ext[featureId]` | private slice, e.g. `ext.quest` | that feature only; (re)create it in `G.on('reset')` |

Everything resets with `G.reset()` (emits `reset`). Persistence belongs to the core: language is `f049_lang`, progress is the single key `f049_save` (see **Save**). Features never touch `localStorage`; put what must survive a reload in `flags` or in your `ext` slice.

## Save

Core-owned (`game.js`), one key `f049_save`, JSON `{v:1, scene, lamp, metres, z, tMin, flags, ext}`. Loaded at boot after `reset` and before the first `setScene`; flags are written straight into `G.state` (no `flag:set` events).

- **Saved**: all `flags`, `ext` slices (fields that exist in the fresh slice, same type), scene, lamp, `player.metres`, `player.z` (absent in old saves = on the road), `clock.tMin`.
- **Not saved**: `ext.boss` (a fight always starts from the top; saving while in `boss` stores the last non-boss scene), `ext.dialogue` (open conversation), `ext.hollow` (place; entering the scene resets it), `player.moving/glare/lost`, clock speed. A slice listed in `TRANSIENT_EXT` in `game.js` is skipped; a new feature with throwaway state must be added there.
- **When**: after `flag:set`, `scene:change`, `lamp:change`, `quest:accept|verify|turnin` (coalesced, written right after the handlers ran), and on `pagehide` / tab hidden. Never per frame.
- **Clear**: the toolbar Restart button calls `G.reset()`, which after boot also deletes `f049_save`. Restart = new game, language kept (`f049_lang` is untouched).
- **Bad saves**: unparsable, wrong `v`, or wrong-typed fields are ignored (unknown flags, wrong types, unknown quest stage, bad lamp; metres clamped). An unreadable save is deleted and a new game starts, no console error. Bump `SAVE_VERSION` for an incompatible change; old saves then count as no save.
- **Selftest** never reads or writes the real key: it tests the pure `snapshot()` / `restore()` exports of `game.js`, and `game.js` does not boot when `?selftest=1`.

## World flags

- Name: `flag_f049_<snake_case>`, same as floor-015's `flag_f015_*`.
- Declared in the owning feature's `flags` with a default. Globally unique (game and selftest both reject duplicates). `G.setFlag` on an unregistered name throws.
- Read with `G.getFlag(name)`; react with `G.on('flag:set', ({name, value}) => ...)`.
- Existing: `flag_f049_valley_crossed` (valley, set on arrival; also emits `valley:arrived {lamp, lost}`).

## Scenes

A scene has two halves with the same id. The **logic half** (2D-era, unchanged) holds state and rules; the **3D half** draws.

```js
G.registerScene({            // logic half. `draw` is no longer called: do not write one
  id: 'boss',                // reserved ids: valley, white-lamp-hollow, boss
  pauseClock: false,         // true freezes the light cycle while in this scene
  enter(G, params){}, leave(G){},
  update(G, {dtReal, dtSim, phase}){},
  hud(G, frame){},           // update your own panel DOM
  key(G, e){}                // keydown while active
});
G.registerScene3D({          // 3D half, call it in install(G) right after registerScene
  id: 'boss',
  build(ctx){},              // once, the first time the scene is shown: create meshes, add to ctx.group
  enter(ctx, params){},      // every time the scene becomes active (after the logic enter)
  update(ctx, dt){},         // every frame, after the logic update. dt in real seconds, clamped to 0.09
  exit(ctx){}
});
G.setScene('boss', {from: 'valley'});   // logic leave() -> logic enter() -> 3D exit/enter, emits 'scene:change'
```
`ctx = {THREE, scene, group, batcher, noiseTex, material, terrain, G, spec, camera, cam}`. `group` is yours alone: the core adds it when the scene is active and removes it on exit, so never add to `ctx.scene` directly. A scene id with no registered 3D half logs a warning and the current scene stays. `frame.phase.phase` is `long_dusk_first | direct_noon | long_dusk_second | full_night`.

## 3D layering

```
game.js (state, flags, events, save, HUD)  --G.tick(dt)-->  app3d.js (loop, renderer, lighting, scene switch)
                                                                |-- daycycle.js   (pure: spec + tMin -> look)
                                                                |-- camera3d.js   (view control)
                                                                |-- deps3d.js --> render/primitives.js, render/terrain.js
                                                                '-- your 3D scene (features/<id>.js or a file you own)
```
- Units: 1 unit = 1 m, y up. World x = `player.metres` (stone n at `(n-1) * stoneGapM`), road wanders around `roadZ(x)` (see `render/terrain.js`).
- **Light cycle**: `app3d` recomputes sky, `FogExp2` (density from the phase's `valley_visibility_m`), the sun, the hemisphere light and `deps.phase.value` (the `noon` uniform of the valley material, 0..1) every frame from `G.state.clock.tMin`, crossfading 10 min either side of each phase boundary. Do not set fog, sun, hemisphere or background yourself; add your own lights (lanterns) to `ctx.group`.
- **Shadows**: `shadowMap.autoUpdate = false`, so a shadow only changes when someone sets `needsUpdate`. The shell does it when the sun moves (at most ~5 times a second), every 8 m the camera travels, and on every scene switch. If your scene animates a shadow-casting mesh (a boss, a swinging lamp), set `G.app3d.renderer.shadowMap.needsUpdate = true` in your `update`, at most a few times a second; each call re-renders the whole shadow map.
- **Camera and walking**: third person: the shared follow camera (`camera3d.js`) sits 3.6 m behind the avatar and 0.55 m to its right, and the shared Kirito rig (`avatar3d.js`) stands at `cam.pos` facing `heading`. Never touch `camera.position/rotation`. The player is `player.metres` (world x, name and meaning unchanged) and `player.z` (north is -z; `null` = on the road, which is what old saves load as; a position that is blocked on the first tick, e.g. a save from before a collision box grew, is moved to the nearest free z within 8 m at the same x, and only falls back to the road if none is found). `walk3d.js` moves them: WASD/arrows relative to the view, mouse drag turns `ctx.cam.heading`, speed is `walkSpeed(lamp)` on **real time** (Shift = 8x; the Go/Stop toggle is the one exception and walks on the world clock to hurry along), collision is `blocked(x, z, spec)` from `render/terrain.js`, tested in sub-steps of at most 0.16 m with x and z separately (when both axes are blocked the step is turned up to 90 degrees either way until a free direction is found, and the turned step is shortened by cos(angle): a shallow approach runs along the wall at nearly full speed (the along-wall progress equals the cos of the approach angle), while pushing straight into a wall stops you instead of running you sideways; a steep push into the cliff still stops, because the cliff face sits right at `walkSlope` and `blocked()` flips on noise there). It only runs while the active 3D scene has `freeWalk(ctx) === true`; a scene with its own movement (boss arena) leaves it off and writes its own position. Each frame your scene writes `ctx.cam.pos` (feet position: x, `surfaceY(x, z, spec)`, z). `heading` belongs to the camera/mouse; set it only in `enter`. A scene needing full control sets `ctx.cam.manual = true` (reset on each scene change) and places `ctx.camera` itself. Another view mode later = change `camera3d.js` only.
- **Two clocks**: the world clock (`clock.speed` 1/60/300: light cycle, glare, spider timer) and the player's legs are separate. Walking never scales with `clock.speed`; do not multiply player movement by `dtSim`.
- **Teleporting the player**: `import {place} from '../walk3d.js'` and call `place(G, x, z)`. It sets `player.metres` and `player.z` together and the walker keeps them exactly as given until the player moves. Never write `metres` and `z` yourself for a teleport: a `metres` change the walker did not make is treated as the logic moving the player (truss spider, restart) and `z` snaps back to `roadZ(x)`; that snap stays for those cases on purpose.
- **Low frame rate**: the loop clamps `dt` to 0.09 s so nothing tunnels through thin obstacles; below about 10 fps the player's legs (and everything else timed by `dt`) therefore run slower than real time. That is intended, not a bug.
- **Touch**: on touch screens (`pointer: coarse`, or `?touch=1` to try it on a desktop) `#touch` shows a stick bottom-left (feeds `pad` in `walk3d.js`; pushed to the rim = run), one-finger drag on the view looks around, and three buttons: lamp (cycles coloured / white / dark through `G.setLamp`), Interact (sends the keyboard's `e` keydown, so anything listening with `G.on('key')` works unchanged) and Go/Stop (clicks the toolbar button). A new scene needs nothing for touch unless it reads keys other than E / 1-3 / Space; then add a button in `index.html` `#tbtns` and send the same key event. In the boss scene a narrow screen collapses the whole info column into a drawer (the `i` button, `#sidetoggle`) so the 3D view keeps the height; panels and HUD fields are unchanged, only shown on demand. While the drawer is closed a thin top strip shows the boss panel's own `#bb-phase`, `#bb-bars`, `#bb-bartxt`, `#bb-glrow`, `#bb-glbar` in place (CSS in `index.html`, selected by id): do not rename or remove those ids. On a wide screen the boss panel is ordered first in `#side` and uncapped (CSS in `features/boss.js`, `#panel-boss`), so its call / hit / signal / lamp rows need no scrolling; in the boss scene `#overlay-root` sits above everything (`z-index:100`), so the defeat and victory overlays cover the info card and the panel. Narrow (<= 700 px wide) and short (<= 520 px high) screens get a compact layout in `index.html` (side column below or narrower, info bar hidden).
- **No WebGL**: if three.js or the WebGL context cannot start, `#nogl` (text `core.msg.noWebgl`, zh/en) is shown and the game does not boot.
- **No assets**: no .glb, texture or audio files. Geometry and textures are procedural; sound is synth JSON from `floors/floor-049/music` and `sfx` played by `synthplayer.js`, plus floor-001's shared samples referenced by relative URL (credited in `floors/floor-049/audio.md`).
- **Dead 2D code**: a `draw(G, ctx, W, H)` in a feature file is never called. Delete it when you migrate your scene. `G.size` still holds the view size in CSS pixels.
- **How to add your scene**: in `features/<id>.js` `install(G)`: `G.registerScene({...logic})` then `G.registerScene3D({...})`. Build static props with `ctx.batcher` (call `batcher.flush()` at the end of `build`, add the returned meshes to `ctx.group`) and use `ctx.material` for the valley look; the terrain is `ctx.terrain.buildTerrain(THREE, spec, material)` (valley scene only). Read all numbers from `G.spec`; anything the yaml does not give goes into `world-data.js` as a named constant.
- **`render/` API the core relies on**: `makeNoiseTexture(THREE)`, `createBatcher(THREE)`, `makeValleyMaterial(THREE, noiseTex, {noon})`, `buildTerrain(THREE, spec, material)`, `surfaceY(x, z, spec)`, `roadZ(x)`, `stoneSites(spec)`, `pillarSites(spec)`. `deps.terrain` is the whole `terrain.js` module.
- `G.app3d` exposes `{renderer, camera, scene, cam, phase}`. It is a debugging / inspection handle (console checks, `shadowMap.needsUpdate`), not a stable API: don't build features on it.

## UI mount points

- `G.panel(id, sceneId?)` : new HUD panel in the right column (returns the div). **Layout of that column:**
  - Page = toolbar (title, valley controls, language toggle, message line) / stage / docked info bar. The stage is canvas on the left, `#side` column on the right (`clamp(380px, 28vw, 480px)` wide), so the canvas is never drawn under the column.
  - `#side` is a vertical **stack, scrolling** when full. The core `#hud` panel is first and **sticky** at the top, so time, lantern and position stay visible. Panels from `G.panel()` stack below it in install order (manifest order), 8 px apart, full column width.
  - Each extra panel is capped at 40vh and scrolls inside itself; one long panel cannot push the others out. Keep content to ~370 px of width: long lines wrap, but fixed-width rows (tables, bars) must fit. Use `white-space:normal` if you inherit nothing from `#hud` (only `#hud` is `nowrap`).
  - Scene-scoped panels (`sceneId` given) are hidden outside that scene, so normally only the HUD plus one or two panels show. No collapsing; if you need a collapsible section, do it inside your own panel.
  - Style with the existing `.panel` class (dark card, 13 px). Don't set `position`, `width` or `margin` on your panel; the column owns them.
  - The WebGL view size is `G.size` (the stage's canvas box, not the window). Never read `innerWidth/innerHeight`.
- `G.mountOverlay(id, el)` : full-screen overlay, starts hidden; `G.showOverlay(id)` / `G.hideOverlay(id)`.
    **Boss overlays**: `features/boss.js` mounts `defeat-overlay` and `victory-overlay`, following `docs/demos/floor-001/boss.html`.
- Events: `G.on(name, fn)`, `G.emit(name, data)`. Built in: `reset`, `tick`, `key`, `scene:change`, `flag:set`, `lamp:change`, `lang:change`, `valley:arrived`, `sword:swing` (the valley sword starts a cut). `lantern:knocked` is listened for by the audio feature (a lamp-snuffing weasel knocked the player's lantern over: everything cuts to silence for half a second); nothing emits it yet. Namespace your own events (`quest:accepted`).

## Text (zh / en)

- Every visible word is a key in your `strings/<id>.js` (`export default {zh:{}, en:{}}`), key prefix `<id>.` (`quest.accept.btn`). Selftest fails if zh and en keys differ, `{param}` sets differ, a value is empty, or the prefix is wrong.
- Static markup: `data-i18n="key"` (text) or `data-i18n-html="key"` (trusted markup). After building DOM, call `G.i18n.applyDom(el)`; `G.mountOverlay` does it for you. The language switch re-applies all of it.
- Dynamic text: call `G.t(key, {param})` every time you render (the loop runs every frame), or listen to `lang:change`. Never cache translated strings. Messages go through `G.setMsg(key, params)`.
- Setting files (`environment.yaml`, `boss.md`, ...) are not translated. Names read from them show as-is.

## Where do I put...

| Adding | Touch only |
|---|---|
| a new scene | `features/<id>.js` (`registerScene`), `strings/<id>.js`. Reuse an existing feature file if it is yours; a brand-new file needs one line in `features/manifest.js` and one in `i18n.js` `STRINGS` (the only shared-file edit allowed). |
| a dialogue | `features/dialogue.js` + `strings/dialogue.js` (dialogue lines as keys, speaker data in your module). |
| a quest | `features/quest.js` + `strings/quest.js`; flags in its `flags`. |
| a boss mechanic | `features/boss.js` + `strings/boss.js`. |
| a pure rule | export it from `world-engine.js` only if several features need it; otherwise keep it in your module. Add a selftest line either way. |
