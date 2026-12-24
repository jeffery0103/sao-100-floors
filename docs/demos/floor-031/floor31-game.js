/**
 * A player on foot on Floor 31. LINK START puts them in front of the teleport gate; from there they can walk through the
 * town gates, the slum, the forest, the mine and up to the citadel, and enter every door they can reach.
 * The ground comes from walk-ground.bin outdoors and is measured on the spot indoors.
 */
import * as THREE from 'three';
import { loadSmartGlb } from '../floor-001/glb-rig-loader.js';
import { createGround, loadGround } from './walk-ground.js';
import { LIN_MO } from './world-engine.js';
import { createDrainQuest } from './quests/drain-quest.js';
import { createIronQuest, MENTORED } from './quests/iron-quest.js';
import { RUIN_STEPS } from './assets/architecture/slum-ruin.js';
import { bellAnswered, bridgeLabel } from './assets/architecture/drawbridge-lift.js';

function disposeObjectResources(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  root.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    object.skeleton?.dispose();   // its bone texture
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) {
      if (!material || materials.has(material)) continue;
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
    }
  });
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

// Floor 001's enabled player model.
const PLAYER_ASSET = { filename: 'player_swordsman.glb', targetHeight: 1.74, role: 'player' };
const GROUND_URL = new URL('./walk-ground.bin', import.meta.url);
const WALK_SPEED = 4;
const RUN_SPEED = 7.5;
const EYE = 1.5;                 // the camera looks at this height of the player
const CAMERA = { outdoors: 4.8, room: 2.9, near: 0.95, pitch: [-0.35, 1.15] };
const PERSON_RADIUS = 0.3;
const DOOR_REACH = 1.7;          // metres from the spot in front of a door
const TALK_REACH = 2.4;
const INDOORS = new Set(['black-market', 'boss-sanctum', 'trap-corridor']);   // markers of places one is not in while standing outside
const PLACE_REACH = 30;          // the name of the nearest landmark is shown within this distance

function createTrainingSword() {
  const sword = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({
    color: 0x8b5a2b,
    roughness: 0.62,
    metalness: 0.05,
  });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.82, 0.035), wood);
  blade.position.y = 0.54;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.055), wood);
  guard.position.y = 0.12;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 10), wood);
  grip.position.y = -0.08;
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 10), wood);
  pommel.position.y = -0.27;
  sword.add(blade, guard, grip, pommel);
  sword.userData.woodMaterial = wood;
  return sword;
}

// Soft round shadow under the player. The shadow map of the town is not redrawn while they walk.
function createFootShadow() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'); const fade = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  fade.addColorStop(0, 'rgba(0,0,0,.62)'); fade.addColorStop(0.55, 'rgba(0,0,0,.34)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fade; ctx.fillRect(0, 0, 64, 64);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.name = 'player_shadow'; mesh.renderOrder = 1; mesh.position.y = 0.035;
  return mesh;
}

/**
 * Callbacks: onStateChange(state), onDialogue(text), onAction(label), onMenu(page), onPrompt({ kind, zh, en } | null),
 * onPlace(landmark | null, room | null). `isMenuOpen()` stops the controls; `behindFade(change)` runs `change` while the screen
 * is dark; `mayEnter(door, from)` returns false (and says why) when a door stays shut; `doorLocks()`: do
 * the conditions of the floor's doors hold? `start`: landmark id, only for tests.
 */
export async function startFloor31Game(viewer, {
  onStateChange, onDialogue, onAction, onMenu, onPrompt, onPlace, isMenuOpen, behindFade, mayEnter, doorLocks, hasFlag,
} = {}) {
  const { contract } = await viewer.ready;
  const camera = viewer.getCamera();
  const controls = viewer.getControls();
  const canvas = viewer.getRenderer().domElement;
  const [playerResult, town] = await Promise.all([loadSmartGlb(PLAYER_ASSET.filename, PLAYER_ASSET), loadGround(GROUND_URL)]);
  if (!playerResult?.group || !playerResult.rightHandBone) {
    throw new Error('Floor 001 player_swordsman.glb did not load with a rightHandBone.');
  }
  const doors = viewer.getDoors().map((door) => ({ ...door, spot: town.near(door.x + door.out[0] * 0.9, door.z + door.out[1] * 0.9, door.y, 1.2) })).filter((door) => door.spot);
  // The old drain has no door outdoors: one comes and goes through the black market or the sanctum.
  const market = doors.find((door) => door.room === 'black-market');
  if (market) doors.push({ ...market, room: 'sluice-tunnel', variant: 0, name_zh: '舊排水道：泄洪鐵閘', name_en: 'Old Drain: Sluice Gate', inner: true });
  // While the drawbridge is not down, nobody walks on it.
  const bridge = viewer.getDrawbridge();
  bridge.onChange = () => town.setGap(bridge.lift.passable ? null : bridge.zone);
  bridge.onChange();
  const places = contract.map.markers.filter((mark) => mark.world && !INDOORS.has(mark.id));
  const plaza = contract.map.markers.find((mark) => mark.id === 'teleport-plaza').world;

  const state = { morality: 0, faction: 'Neutral', outcome: null, linmoSeen: false, lastAction: 'Arrived', quest: 'available', ironworks: 'available' };
  const drain = createDrainQuest({ locked: () => !!doorLocks?.(), mayTake: () => state.morality <= -20 || state.outcome === 'dirty' });

  const iron = createIronQuest({ locked: () => !!doorLocks?.(), mentored: () => !!hasFlag?.(MENTORED), karma: () => state.morality });
  const questOf = (step) => (iron.has(step) ? iron : drain);
  // Zhou Yi is where his quest needs him; nobody walks through those who are there.
  function placeZhou() {
    for (const at of ['arena', 'ruin']) viewer.showPeople(`zhou-${at}`, iron.zhou === at);
    town.setPeople(viewer.getPeople().map(({ x, y, z }) => ({ x, y, z, radius: PERSON_RADIUS })));
  }
  placeZhou();

  const player = playerResult.group;
  player.name = 'floor31_player';
  player.traverse((object) => { if (object.isMesh) object.castShadow = false; });
  const sword = createTrainingSword();
  sword.position.set(0.02, -0.10, 0.08);
  sword.rotation.set(Math.PI * 0.5, 0, 0);
  playerResult.rightHandBone.add(sword);
  const footShadow = createFootShadow();
  player.add(footShadow);

  const at = town.near(plaza[0], plaza[2] + 6.6, 0.1, 3);   // in front of the steps, facing the gate and the town behind it
  const position = { x: at.x, y: at.y, z: at.z };
  let ground = town;
  let room = null;               // { interior, door } while indoors
  let busy = false;              // walking through a door
  const look = { yaw: 0, pitch: 0.16, distance: CAMERA.outdoors };
  let heading = Math.PI;         // the way the player faces: 0 = +Z (south), PI = north; the camera at yaw 0 stands south of them
  viewer.getScene().add(player);

  const movement = new Set();
  const held = { run: false };
  const timer = new THREE.Timer();
  const step = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  const dodgeWay = new THREE.Vector3();
  let disposed = false;
  let rafId = 0;
  let attackUntil = 0;
  let parryUntil = 0;
  let dodgeUntil = 0;
  let walkPhase = 0;
  let pace = 0;
  let target = null;             // what F does here
  let place = null;
  let nextLook = 0;

  const emitState = () => onStateChange?.({ ...state });
  function setAction(label) {
    state.lastAction = label;
    onAction?.(label);
    emitState();
  }

  function attack() {
    if (disposed || busy) return;
    attackUntil = performance.now() + 360;
    setAction('Trial strike');
  }
  function parry() {
    if (disposed || busy) return;
    parryUntil = performance.now() + 520;
    setAction('Parry ready');
  }
  // Where the held keys point, seen from the camera; false = standing still.
  function readKeys(out) {
    const ahead = (movement.has('move.forward') ? 1 : 0) - (movement.has('move.back') ? 1 : 0);
    const aside = (movement.has('move.right') ? 1 : 0) - (movement.has('move.left') ? 1 : 0);
    if (!ahead && !aside) return false;
    const sin = Math.sin(look.yaw); const cos = Math.cos(look.yaw);
    out.set(-sin * ahead + cos * aside, 0, -cos * ahead - sin * aside).normalize();
    return true;
  }
  function dodge() {
    if (disposed || busy || performance.now() < dodgeUntil) return;
    dodgeUntil = performance.now() + 300;
    if (!readKeys(dodgeWay)) dodgeWay.set(Math.sin(heading), 0, Math.cos(heading));
    setAction('Dodge');
  }

  function talkToLinMo() {
    const more = state.linmoSeen && iron.linMo();
    state.linmoSeen = true;
    setAction('Lin Mo dialogue');
    onDialogue?.(more || '林默：「你用什麼手段取勝，會決定今晚誰敲你的房門。想清楚了，就在日誌裡登記。」 Lin Mo: “How you win decides who knocks at your door tonight. Put your choice in the journal.”');
  }
  function chooseOutcome(outcome) {
    const choices = {
      honorable: { morality: 20, faction: 'Order' },
      tactical: { morality: 0, faction: 'Neutral' },
      dirty: { morality: -25, faction: 'Black Market' },
    };
    if (disposed || state.outcome || !Object.hasOwn(choices, outcome)) return false;
    if (!state.linmoSeen) { onDialogue?.('先到中央演武場找林默報名。 Sign up with Lin Mo in the central arena first.'); return false; }
    Object.assign(state, choices[outcome], { outcome });
    setAction(`${outcome} trial outcome`);
    return true;
  }

  // ---------- doors ----------

  function goThrough(change) {
    busy = true;
    movement.clear();
    setTarget(null);
    const done = () => (disposed ? undefined : change());
    Promise.resolve(behindFade ? behindFade(done) : done()).catch((error) => {
      console.error('Floor 31 door failed.', error);
      if (disposed) return;
      goOutside(room?.door);
    }).finally(() => { busy = false; });
  }
  // `door`: the outdoor door of that room; `from`: the room one comes from when two rooms join.
  function goInside(door, from = null) {
    const interior = viewer.openRoom(door.room, door.room === 'iron-store' && iron.stage === 'avenged' ? 1 : door.variant);
    if (!interior) return;
    room = { interior, door };
    ground = interior.measure();
    const entry = interior.ways.find((way) => way.to === from) ?? { ...interior.door, yaw: Math.PI };
    const spot = ground.near(entry.x, entry.z, entry.y ?? 0, 1.5);
    if (!spot) throw new Error(`No floor behind the door of ${door.room}.`);
    Object.assign(position, spot);
    heading = entry.yaw; look.yaw = heading + Math.PI; look.pitch = 0.2; look.distance = CAMERA.room;
    interior.machine?.setIntel(state.faction === 'Order');
    if (interior.machine?.setSluice) {
      interior.machine.setSluice(drain.open, true); interior.machine.setStage(drain.stage);
      interior.machine.onClear = () => { if (room?.interior === interior) ground.setPeople(interior.obstacles()); };
      ground.setPeople(interior.obstacles());
    }
    if (interior.machine?.setQuest) { interior.machine.setQuest(iron); ground.setPeople(interior.obstacles()); }
    interior.scene.add(player);
    place = null;
    onPlace?.(null, door);
    return viewer.roomReady();
  }
  function goOutside(door) {
    viewer.closeRoom(); placeZhou();
    viewer.getScene().add(player);
    room = null; ground = town;
    if (door) {
      Object.assign(position, { x: door.spot.x, y: door.spot.y, z: door.spot.z });
      heading = Math.atan2(door.out[0], door.out[1]); look.yaw = heading + Math.PI;
    }
    look.pitch = 0.16; look.distance = 1.5;
    place = undefined; nextLook = 0;   // not null: the name of the room must go even where no landmark is near
  }

  function interact() {
    if (disposed || busy || !target) return false;
    const { kind, door } = target;
    if (kind === 'use') { target.thing.use(); setTarget(null); nextLook = 0; return true; }
    if (kind === 'step') { doStep(target.step); return true; }
    if (kind === 'bridge') { workBridge(target.end); return true; }
    if (kind === 'talk') talkToLinMo();
    else if (kind === 'exit') goThrough(() => goOutside(room.door));
    else if (!mayEnter || mayEnter(door, room?.door.room)) { const from = room?.door.room; goThrough(() => goInside(door, from)); }
    return true;
  }
  function workBridge(end) {
    const { state: now } = bridge.lift; const { zone } = bridge; const up = now === 'down';
    if (end === 'town' && !bellAnswered({ locked: !!doorLocks?.(), karma: state.morality, state: now })) {
      onDialogue?.('城樓上的衛兵：「橘名罪犯？吊橋不為你放下。」 Guard on the gatehouse: “An outlaw? The bridge stays up.”');
    } else if (position.z > zone.z0 - 0.3 && position.z < zone.z1 + 0.3 && Math.abs(position.x) < zone.x1 && !room) {
      onDialogue?.('請先離開吊橋。 Step off the bridge first.');
    } else if (bridge.send(up)) {
      setAction(up ? 'Drawbridge raised' : 'Drawbridge lowered');
      onDialogue?.(up ? '鐵鏈絞緊，吊橋緩緩升起。 The chains tighten and the bridge goes up.' : '鐵鏈鬆開，吊橋緩緩放下。等它落定再走。 The chains run out and the bridge comes down. Wait until it is down.');
    }
    setTarget(null); nextLook = performance.now() + 500;
  }
  // A step of the tunnel quest, see drain-quest.js.
  function doStep(step) {
    const { text, karma, action, passing, fire } = questOf(step).use(step);
    state.morality += karma; state.quest = drain.stage;
    if (state.ironworks !== iron.stage) { state.ironworks = iron.stage; if (!room) placeZhou(); }
    onDialogue?.(text);
    if (action) setAction(action); else emitState();
    const machine = room?.interior.machine;
    machine?.setStage?.(drain.stage);
    if (drain.open || passing) machine?.setSluice?.(true);
    if (machine?.setQuest) { machine.setQuest(iron); ground.setPeople(room.interior.obstacles()); }
    if (fire) {   // watch it catch, then out by the shaft
      busy = true; movement.clear(); machine.burn();
      setTimeout(() => { if (!disposed) goThrough(() => goOutside(room.door)); }, 2600);
    }
    setTarget(null); nextLook = performance.now() + 700;   // no second step with the same key press
  }
  function setTarget(next) {
    if (next?.key === target?.key) return;
    target = next;
    onPrompt?.(next && { kind: next.kind, zh: next.zh, en: next.en });
  }
  function findTarget() {
    if (room) {
      const { door, ways, steps, closed, machine } = room.interior; const close = (spot) => Math.hypot(position.x - spot.x, position.z - spot.z) < DOOR_REACH;
      const thing = machine?.things.find(close);
      if (thing) { const label = thing.label(); return { key: label.en, kind: 'use', thing, ...label }; }
      const far = (spot) => Math.hypot(position.x - spot.x, position.z - spot.z);
      for (const { step } of steps.filter((spot) => close(spot) && (closed || far(spot) < far(door)))) { const label = questOf(step).label(step); if (label) return { key: label.en, kind: 'step', step, ...label }; }
      if (!closed && close(door)) return { key: 'exit', kind: 'exit', zh: '離開', en: 'Leave' };
      const next = ways.find(close); const to = next && doors.find((one) => one.room === next.to);
      return to ? { key: to, kind: 'door', door: to, zh: `進入${to.name_zh}`, en: `Enter ${to.name_en}` } : null;
    }
    if (Math.hypot(position.x - LIN_MO.x, position.z - LIN_MO.z) < TALK_REACH && Math.abs(position.y - LIN_MO.y) < 1.5) return { key: 'linmo', kind: 'talk', zh: '與林默交談', en: 'Talk to Lin Mo' };
    let task = null; let gap = DOOR_REACH;
    for (const spot of RUIN_STEPS) { const far = Math.hypot(position.x - spot.x, position.z - spot.z); const label = far < gap && Math.abs(position.y - spot.y) < 1.5 && iron.label(spot.step); if (label) { gap = far; task = { key: label.en, kind: 'step', step: spot.step, ...label }; } }
    if (task) return task;
    const post = bridge.spots.find((spot) => Math.hypot(position.x - spot.x, position.z - spot.z) < DOOR_REACH && Math.abs(position.y - spot.y) < 1.2);
    const words = post && bridgeLabel(post.end, bridge.lift.state);
    if (words) return { key: words.en, kind: 'bridge', end: post.end, ...words };
    let best = null; let least = DOOR_REACH;
    for (const door of doors) {
      if (door.inner) continue;
      if (Math.abs(door.spot.y - position.y) > 1.2) continue;
      const gap = Math.hypot(position.x - door.spot.x, position.z - door.spot.z);
      if (gap < least) { least = gap; best = door; }
    }
    return best && { key: best, kind: 'door', door: best, zh: best.enter_zh ?? `進入${best.name_zh}`, en: best.enter_en ?? `Enter ${best.name_en}` };
  }
  function findPlace() {
    let best = null; let least = PLACE_REACH;
    for (const mark of places) { const gap = Math.hypot(position.x - mark.world[0], position.z - mark.world[2]); if (gap < least) { least = gap; best = mark; } }
    return best;
  }

  const TRAP_WORDS = {
    bolts: '暗弩命中！看牆上箭孔亮起紅光，就先停步。 Hit by a bolt. Wait when the slits in the wall glow red.',
    gas: '吸入毒煙！等煙散去，或從另一側繞過。 Poison smoke. Let it clear, or pass on the other side.',
    gate: '閘門落下！鐵柵抖動時別站在拱門底下。 The grille came down. Keep out from under the arch while it rattles.',
    spikes: '地刺彈出！別踩走廊中央的鐵板。 Spikes. Walk round the iron plates in the middle.',
  };
  // A trap got the player: back to the last safe bay they stood in. A dodge gets them through.
  function meetTraps(now) {
    const hit = room?.interior.machine?.track(position);
    if (!hit || now < dodgeUntil || isMenuOpen?.()) return;
    if (hit.kind === 'seen') {
      setAction('Seen by a guard');
      onDialogue?.('看守發現你了！兩人退回格柵外，再試一次。 A guard has seen you. Back out through the grate, and try again.');
      goThrough(() => goOutside(room.door));
      return;
    }
    setAction('Caught in a trap');
    onDialogue?.(`${TRAP_WORDS[hit.kind]} 退回上一處安全區。 Back to the last safe bay.`);
    goThrough(() => { Object.assign(position, ground.near(hit.spot.x, hit.spot.z, hit.spot.y, 1.5) ?? hit.spot); });
  }

  // ---------- input ----------

  const KEYS = { KeyW: 'move.forward', KeyA: 'move.left', KeyS: 'move.back', KeyD: 'move.right', ArrowUp: 'move.forward', ArrowLeft: 'move.left', ArrowDown: 'move.back', ArrowRight: 'move.right' };
  const TYPING = 'input, textarea, select, [contenteditable="true"]';
  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.target.closest?.(TYPING)) return;
    if (isMenuOpen?.()) {
      if (event.code === 'KeyM') { event.preventDefault(); onMenu?.('profile'); }
      return;   // the dialog handles Escape itself
    }
    const onButton = event.target.closest?.('button, a[href]');
    if (KEYS[event.code]) {
      if (onButton && event.code.startsWith('Arrow')) return;
      event.preventDefault();
      movement.add(KEYS[event.code]);
      return;
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') { held.run = true; return; }
    if (event.code === 'Space' && onButton) return;
    const action = { Space: dodge, KeyF: interact, Digit1: attack, Digit2: parry, Digit3: dodge, KeyM: () => onMenu?.('profile'), KeyK: () => onMenu?.('skills'), KeyJ: () => onMenu?.('journal') }[event.code];
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) action();
  }
  function onKeyUp(event) {
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.run = false;
    movement.delete(KEYS[event.code]);
  }
  function turnCamera(dx, dy) {
    look.yaw -= dx * 0.0042;
    look.pitch = THREE.MathUtils.clamp(look.pitch + dy * 0.0036, ...CAMERA.pitch);
  }
  let drag = null;
  function onPointerDown(event) {
    if (isMenuOpen?.()) return;
    if (event.button === 2) { event.preventDefault(); parry(); return; }
    if (event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    canvas.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x; const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true; drag.x = event.clientX; drag.y = event.clientY;
    turnCamera(dx, dy);
  }
  function onPointerUp(event) {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.moved && event.type === 'pointerup') attack();
    drag = null;
  }
  // Keys released while the window or a menu has focus never reach onKeyUp.
  function releaseInput() {
    movement.clear();
    held.run = false;
    drag = null;
  }
  const onContextMenu = (event) => event.preventDefault();
  const listeners = [[window, 'keydown', onKeyDown], [window, 'keyup', onKeyUp], [window, 'blur', releaseInput], [canvas, 'pointerdown', onPointerDown],
    [canvas, 'pointermove', onPointerMove], [canvas, 'pointerup', onPointerUp], [canvas, 'pointercancel', onPointerUp], [canvas, 'contextmenu', onContextMenu]];
  for (const [element, name, listener] of listeners) element.addEventListener(name, listener);

  viewer.setWalking(true);

  // ---------- every frame ----------

  function placeCamera(dt) {
    focus.set(position.x, player.position.y + EYE, position.z);
    const reach = room ? CAMERA.room : CAMERA.outdoors;
    const flat = Math.cos(look.pitch);
    wanted.set(focus.x + Math.sin(look.yaw) * flat * reach, focus.y + Math.sin(look.pitch) * reach, focus.z + Math.cos(look.yaw) * flat * reach);
    const free = Math.max(0.35, ground.sight(focus, wanted) * reach - 0.12);
    // in at once, so that no wall gets between; out again slowly
    look.distance = free < look.distance ? free : Math.min(free, look.distance + dt * 5);
    camera.position.lerpVectors(focus, wanted, look.distance / reach);
    camera.lookAt(focus);
    controls.target.copy(focus);   // the viewer's fog reads this distance
    player.visible = look.distance > CAMERA.near;
  }

  function animate(timestamp) {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    timer.update(timestamp);
    const dt = Math.min(timer.getDelta(), 0.05);
    const now = performance.now();
    if (isMenuOpen?.()) releaseInput();

    let moving = false;
    if (!busy) {
      const before = { x: position.x, z: position.z };
      if (now < dodgeUntil) {
        ground.move(position, dodgeWay.x * 8.5 * dt, dodgeWay.z * 8.5 * dt);
        heading = Math.atan2(dodgeWay.x, dodgeWay.z);
      } else if (readKeys(step)) {
        const speed = held.run ? RUN_SPEED : WALK_SPEED;
        ground.move(position, step.x * speed * dt, step.z * speed * dt);
        const turn = Math.atan2(step.x, step.z) - heading;
        heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 14);
      }
      const made = Math.hypot(position.x - before.x, position.z - before.z) / Math.max(dt, 1e-3);
      pace += (made - pace) * Math.min(1, dt * 12);
      moving = pace > 0.25;
      walkPhase += dt * pace * 2.2;
    }
    // steps and slopes: the body follows the ground softly
    const climb = position.y - player.position.y;
    const y = Math.abs(climb) > 1.2 ? position.y : player.position.y + climb * Math.min(1, dt * 16);
    player.position.set(position.x, y, position.z);
    player.rotation.y = heading;
    playerResult.updatePose?.({ speed: moving ? Math.min(1, pace / RUN_SPEED) : 0, walkPhase, time: timer.getElapsed(), combatReady: now < attackUntil || now < parryUntil });
    const swing = now < attackUntil ? Math.sin((attackUntil - now) / 360 * Math.PI) * 1.35 : 0;
    sword.rotation.z = swing;
    sword.rotation.x = now < parryUntil ? Math.PI * 0.3 : Math.PI * 0.5;

    if (!busy && now >= nextLook) {
      nextLook = now + 120;
      setTarget(findTarget());
      if (!room) { const next = findPlace(); if (next !== place || nextLook === 0) { place = next; onPlace?.(place, null); } }
    }
    if (!busy) meetTraps(now);
    placeCamera(dt);
  }
  rafId = requestAnimationFrame(animate);

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(rafId);
    for (const [element, name, listener] of listeners) element.removeEventListener(name, listener);
    bridge.onChange = null;
    player.removeFromParent();
    disposeObjectResources(player);
    timer.dispose();
    onPrompt?.(null);
    viewer.setWalking(false);
  }

  emitState();
  onPlace?.(findPlace(), null);
  return {
    chooseOutcome,
    interact,
    activateSkill(slot) { [attack, parry, dodge][slot - 1]?.(); },
    /** For touch controls: hold or release a direction, run, turn the camera. */
    hold(direction, on) { if (on && !isMenuOpen?.()) movement.add(direction); else movement.delete(direction); },
    run(on) { held.run = on; },
    turnCamera,
    releaseInput,
    getState: () => ({ ...state }),
    getPosition: () => ({ ...position, heading, room: room ? room.door.room : null }),
    /** Where the player is on the map of the floor: inside a room that is its outdoor door. */
    getMapSpot() {
      if (!room) return { x: position.x, z: position.z, heading, room: null };
      const { spot, room: id, name_zh } = room.door;
      return { x: spot.x, z: spot.z, heading: null, room: name_zh || id };
    },
    getPlace: () => place ?? findPlace(),
    /** Test helpers: the ground and the doors as the player meets them, and a jump to any free spot. */
    debug: { town, doors, ground: () => ground, camera: look, jump(x, z, y = 0) { const spot = ground.near(x, z, y, 3); if (spot) Object.assign(position, spot); return spot; } },
    dispose,
  };
}
