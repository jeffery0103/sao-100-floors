// 第 34 層 3D 哨站鎮 — 主程式（第一期：鎮核心）
// ai_assisted: true | ai_role: 人類層主定世界觀與機制，AI 協助實作，待層主逐字審校 | human_curator: @jacky013579
import * as THREE from "three";
import { launchLinkStartLogin } from "../../shared/link-start-login.js";
import { createAincradCinemaPipeline } from "../floor-001/aincrad-lighting.js";
import { ZONE_DEFS, bandOf, settleDay, bossRoute, describeSettle, createEcologyState } from "./ecology.js";
import { buildTown, LANDMARKS, FENCE_R, CITY_GATES, CITY_SHOPS } from "./town.js";
import { NPC_DEFS, createNpcFigure } from "./npc.js";
import { createTownAudio } from "./audio.js";
import { createSfxBank } from "./sfx.js";
import { buildField, FIELD_ZONES } from "./field.js";
import { groundHeightAt } from "./ground.js";
const sfxBank = createSfxBank(); // SoundForge 全塔共用音效（相對路徑引用，零二進位）

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const statusEl = $("status-line");
let statusTimer = 0;
function notice(msg, sticky = false) {
  statusEl.textContent = msg;
  clearTimeout(statusTimer);
  if (!sticky) statusTimer = setTimeout(() => { statusEl.textContent = ""; }, 7000);
}
function toast(msg, ms = 4200) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  clearTimeout(el._t); el._t = setTimeout(() => { el.classList.remove("show"); }, ms);
}

/* ---------- Renderer / Scene / Camera ---------- */
const canvas = $("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // 靜態場景陰影只渲染一次，NPC/玩家用貼地假陰影
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 1600);

// 共用電影光影管線：實際簽名 (renderer, camera) + render(scene)（文件三參數寫法是錯的）
let pipeline = null;
try {
  pipeline = createAincradCinemaPipeline(renderer, camera);
  if (pipeline) pipeline.setMood("dawn");
  else notice("光影管線不可用（非 WebGL2），以標準渲染運行", true);
} catch (e) {
  notice("光影管線啟用失敗，以標準渲染運行：" + e.message, true);
}

const town = buildTown(THREE, scene, notice);
let field = null; // 第二期獵區（field.js，背包/浮字定義後初始化）
/* 共用模組狀態（Shared Sky v0.3 / 鍛造 S20，皆動態 import、失敗保留本地版） */
let sharedSky = null, skyClock = null, skyState = "pending", forge = null, forgeState = "pending";
let reduceFlicker = false;
const ecology = createEcologyState();
town.drawBoard(ecology);
town.setZoneBands(ecology);

/* ---------- 玩家（程序代理先行，共用 town-player 熱替換） ---------- */
const player = {
  pos: new THREE.Vector3(0, 0, 14),
  yaw: Math.PI,           // 面向北（告示板方向）
  speed: 0, walkPhase: 0, vy: 0, grounded: true,
  avatar: null, glb: null
};
{
  const { createNpcFigure: mk } = await import("./npc.js").catch(() => ({}));
  if (mk) {
    player.avatar = mk(THREE, { id: "player", name: "", role: "", color: 0x2e3a4a, accent: 0xc9cdd4, skin: 0xd9a37e, hair: 0x2a2018 });
    player.avatar.group.children = player.avatar.group.children.filter(c => !c.isSprite);
    scene.add(player.avatar.group);
  }
}
async function loadPlayerGlb() {
  try {
    const { loadTownPlayer } = await import("../floor-001/town-player.js");
    const loaded = await loadTownPlayer();
    if (!loaded) { notice("共用玩家模型不可用，保留程序化身"); return "null"; }
    if (player.avatar) scene.remove(player.avatar.group);
    player.glb = loaded;
    scene.add(loaded.group);
    return "ok";
  } catch (e) {
    notice("共用玩家模型載入失敗，保留程序化身：" + e.message);
    return "error: " + e.message;
  }
}

/* ---------- NPC：時程移動 ---------- */
const npcs = NPC_DEFS.map(def => {
  const fig = createNpcFigure(THREE, def);
  const start = LANDMARKS[def.route[0][0]];
  fig.group.position.set(start.x + 2.5, 0, start.z + 2.5);
  scene.add(fig.group);
  return {
    def, fig, pos: fig.group.position.clone(),
    routeIdx: 0, dwell: def.route[0][1] * 0.4, speed: 0, talking: false,
    glb: null, glbState: "pending", glbVisible: false, phase: Math.random() * 6
  };
});
/* NPC 共用 GLB 的距離 LOD：模型每隻 15–22 萬三角形（manifest 實測），
   36m 內且為最近 2 名才顯示 GLB（同屏 NPC 三角形上限約 42 萬），
   其餘/遠處/低畫質回程序版。GLB 無骨骼無動畫（skins:0 / animations:0 已查證），
   移動以輕微起伏＋側傾補步態感；GLB 不投射即時陰影（保留貼地假陰影）。 */
const NPC_GLB_LOD_DIST = 36;
const NPC_GLB_MAX_VISIBLE = 2;
function updateNpcLod(npc, dt) {
  const d = Math.hypot(npc.pos.x - player.pos.x, npc.pos.z - player.pos.z);
  let nearer = 0;
  for (const other of npcs)
    if (other !== npc && other.glb &&
        Math.hypot(other.pos.x - player.pos.x, other.pos.z - player.pos.z) < d) nearer++;
  const useGlb = !!npc.glb && qualityLevel !== "low" &&
    d < NPC_GLB_LOD_DIST && nearer < NPC_GLB_MAX_VISIBLE;
  if (useGlb !== npc.glbVisible) {
    npc.glbVisible = useGlb;
    if (npc.glb) npc.glb.group.visible = useGlb;
    for (const part of npc.fig.bodyParts) part.visible = !useGlb;
    // 身分道具：米拉長槍/哈洛鑰匙圈保留；塞西帳本/圖克圍裙/凜筆記本
    // 在 GLB 模式隱藏（模型自帶商人包/工匠圍裙/游俠裝備，程序扁盒反而穿模）
    npc.fig.props.visible = !useGlb || npc.def.id === "mira" || npc.def.id === "harrow";
  }
  if (useGlb) {
    npc.phase += dt * (npc.speed > 0.05 ? npc.speed * 3.6 : 1.1);
    const moving = npc.speed > 0.05;
    npc.glb.group.position.y = groundHeightAt(npc.pos.x, npc.pos.z)
      + (moving ? Math.abs(Math.sin(npc.phase)) * 0.05 : 0);
    npc.glb.group.rotation.z = moving ? Math.sin(npc.phase) * 0.035 : Math.sin(npc.phase) * 0.008;
  }
}
function updateNpcs(dt) {
  for (const npc of npcs) {
    if (npc.talking) { npc.speed = 0; npc.fig.update(dt, 0); updateNpcLod(npc, dt); continue; }
    if (npc.dwell > 0) {
      npc.dwell -= dt; npc.speed = 0;
    } else {
      const nextIdx = (npc.routeIdx + 1) % npc.def.route.length;
      const target = LANDMARKS[npc.def.route[nextIdx][0]];
      const tx = target.x + 2.5, tz = target.z + 2.5;
      const dx = tx - npc.pos.x, dz = tz - npc.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.6 || (npc.stuckT || 0) > 2.5) {
        npc.routeIdx = nextIdx;
        npc.dwell = npc.def.route[nextIdx][1];
        npc.speed = 0; npc.stuckT = 0;
      } else {
        npc.speed = 1.45;
        const prevX = npc.pos.x, prevZ = npc.pos.z;
        npc.pos.x += dx / dist * npc.speed * dt;
        npc.pos.z += dz / dist * npc.speed * dt;
        // NPC 與玩家共用碰撞（原直線移動會穿建築/攤位）；目標在碰撞體內時
        // 被擋在邊緣，卡住逾時視同抵達（stuckT），不無限推牆
        resolveCollisions(npc.pos, { x: prevX, z: prevZ });
        const moved = Math.hypot(npc.pos.x - prevX, npc.pos.z - prevZ);
        npc.stuckT = moved < npc.speed * dt * 0.3 ? (npc.stuckT || 0) + dt : 0;
        npc.fig.group.rotation.y = Math.atan2(dx, dz);
      }
    }
    npc.pos.y = groundHeightAt(npc.pos.x, npc.pos.z); // 鎮內恆 0，公式與玩家一致
    npc.fig.group.position.copy(npc.pos);
    npc.fig.update(dt, npc.speed);
    updateNpcLod(npc, dt);
  }
}

/* ---------- NPC 共用模型熱替換（全服擴充模型庫，延遲逐隻載入） ----------
   路徑依 docs/shared/models/manifest.json：../../shared/models/<分類>/<檔名>，
   以 ../floor-001/glb-rig-loader.js 的 getSmartGltfLoader()（Meshopt 已接好）載入。
   注意 loadSmartGlb 只載 floor-001/models/ 內建模並受其 manifest 開關控管，
   不適用 shared/models，故直接用 loader＋自行尺度校正/貼地。
   五隻合計約 12.7MB：進鎮後逐隻循序載入（不平行搶頻寬），
   明確選「流暢」低畫質時整批跳過、保留程序版；失敗保留程序版並明示。 */
const npcModelStatus = {};
let _sharedLoaderPromise = null;
function sharedModelLoader() {
  if (!_sharedLoaderPromise)
    _sharedLoaderPromise = import("../floor-001/glb-rig-loader.js")
      .then(m => m.getSmartGltfLoader());
  return _sharedLoaderPromise;
}
async function loadSharedModel(relPath, targetHeight, castShadow = true) {
  const loader = await sharedModelLoader();
  const gltf = await loader.loadAsync("../../shared/models/" + relPath);
  const model = gltf.scene;
  let tris = 0;
  model.traverse(n => {
    if (n.isMesh) {
      n.castShadow = castShadow; n.receiveShadow = true;
      const geo = n.geometry;
      tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      for (const m of mats) if (m && m.map) m.map.colorSpace = THREE.SRGBColorSpace;
    }
  });
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3(), center = new THREE.Vector3();
  box.getSize(size); box.getCenter(center);
  const s = targetHeight / Math.max(0.001, size.y);
  model.scale.setScalar(s);
  model.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  const group = new THREE.Group();
  group.add(model);
  return { group, tris: Math.round(tris), size: { x: size.x * s, y: size.y * s, z: size.z * s } };
}
async function loadNpcGlbs() {
  // 只有使用者明確選「流暢」才跳過下載；auto 自動降檔不跳過（LOD 會隱藏，升回即顯示）
  if (qualityMode === "low") {
    for (const npc of npcs) { npc.glbState = "skipped-low"; npcModelStatus[npc.def.id] = "skipped（流暢畫質保留程序版）"; }
    notice("流暢畫質：跳過 NPC 共用模型（約 10.1MB），保留程序版 NPC");
    return npcModelStatus;
  }
  for (const npc of npcs) {
    if (!npc.def.model) { npc.glbState = "procedural"; npcModelStatus[npc.def.id] = "程序版（無合適共用模型）"; continue; }
    const { file, height, label } = npc.def.model;
    try {
      const loaded = await loadSharedModel(file, height, false); // 貼地假陰影已足夠，省陰影 pass 三角形
      loaded.group.visible = false; // LOD 下一幀決定顯示
      npc.fig.group.add(loaded.group);
      npc.glb = loaded;
      npc.glbState = "ok";
      npcModelStatus[npc.def.id] = `ok ${file}（${label}，${loaded.tris} tris）`;
    } catch (e) {
      npc.glbState = "error";
      npcModelStatus[npc.def.id] = "失敗（保留程序版）：" + e.message;
    }
  }
  const ok = npcs.filter(n => n.glbState === "ok").length;
  const want = npcs.filter(n => n.def.model).length;
  notice(`NPC 共用模型載入 ${ok}/${want} 名` + (ok < want ? "，其餘保留程序版" : ""));
  renderer.shadowMap.needsUpdate = true;
  return npcModelStatus;
}

/* ---------- 輸入：鍵盤 / 拖曳視角 / 觸控搖桿 ---------- */
const keys = {};
let camYaw = Math.PI, camPitch = 0.34, camDist = 9.5;
let dragging = false, lastPX = 0, lastPY = 0;
// 多點觸控分流：視角拖曳只認 canvas 上按下的那根 pointerId，
// 搖桿/按鈕的觸點事件冒泡到 window 時一律忽略（真機「邊走邊滑視角亂跳」根因）
let camPointerId = null;
let camDownX = 0, camDownY = 0, camDownT = 0, camDownMouse = false;
addEventListener("keydown", e => {
  keys[e.code] = true;
  if (e.code === "KeyE") interact();
  if ((e.code === "KeyF" || e.code === "KeyJ") && started && !e.repeat) attack();
  if (e.code === "Space" && started) { e.preventDefault(); if (!e.repeat) jump(); }
  if (e.code === "KeyQ" && started && !e.repeat) equipWeapon(weaponIdx + 1);
  if (e.code === "KeyM" && started) toggleMap();
  if (e.code === "Escape" && started) {
    if (document.querySelector(".panel.open, .overlay-panel.open")) closePanels();
    else openMenu();
  }
  if ($("menu-panel").classList.contains("open") &&
      (e.code === "ArrowDown" || e.code === "ArrowUp")) {
    e.preventDefault();
    const i = MENU_TABS.indexOf(menuTab);
    const d = e.code === "ArrowDown" ? 1 : -1;
    showMenuTab(MENU_TABS[(i + d + MENU_TABS.length) % MENU_TABS.length]);
  }
});
addEventListener("keyup", e => { keys[e.code] = false; });
canvas.addEventListener("pointerdown", e => {
  if (camPointerId !== null) return; // 已有視角觸點，後按的指頭不搶
  camPointerId = e.pointerId; dragging = true;
  lastPX = e.clientX; lastPY = e.clientY;
  camDownX = e.clientX; camDownY = e.clientY; camDownT = performance.now();
  camDownMouse = e.pointerType === "mouse" && e.button === 0;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
});
function endCamDrag(e) {
  if (e.pointerId !== camPointerId) return;
  camPointerId = null; dragging = false;
  // 桌機滑鼠左鍵：點擊（位移<6px、<400ms）揮劍，拖曳轉視角不誤觸；
  // attack() 內含 started/面板開啟檢查，觸控不走此路（有攻擊按鈕）
  if (camDownMouse && e.type === "pointerup" &&
      Math.hypot(e.clientX - camDownX, e.clientY - camDownY) < 6 &&
      performance.now() - camDownT < 400) attack();
  camDownMouse = false;
}
addEventListener("pointerup", endCamDrag);
addEventListener("pointercancel", endCamDrag);
addEventListener("pointermove", e => {
  if (!dragging || e.pointerId !== camPointerId) return;
  // 增量限幅：單幀位移異常（觸點跳變）不讓視角瞬移
  const dx = Math.max(-60, Math.min(60, e.clientX - lastPX));
  const dy = Math.max(-60, Math.min(60, e.clientY - lastPY));
  camYaw -= dx * 0.0052;
  // pitch 下限 -0.55：可仰望天空/上層樓板（鏡頭高度另有地板夾擠，不穿地不翻轉）
  camPitch = Math.max(-0.55, Math.min(1.15, camPitch + dy * 0.004));
  lastPX = e.clientX; lastPY = e.clientY;
});
canvas.addEventListener("wheel", e => {
  camDist = Math.max(4.5, Math.min(17, camDist + Math.sign(e.deltaY) * 1.1));
}, { passive: true });
const joy = { x: 0, y: 0, active: false };
{
  const el = $("joystick"), knob = $("joystick-knob");
  const setKnob = (dx, dy) => { knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; };
  let joyPointerId = null;
  el.addEventListener("pointerdown", e => {
    if (joyPointerId !== null) return;
    joyPointerId = e.pointerId; joy.active = true;
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    move(e);
  });
  el.addEventListener("pointermove", e => { if (joy.active && e.pointerId === joyPointerId) move(e); });
  const endJoy = e => {
    if (e.pointerId !== joyPointerId) return;
    joyPointerId = null; joy.active = false; joy.x = joy.y = 0; setKnob(0, 0);
  };
  el.addEventListener("pointerup", endJoy);
  el.addEventListener("pointercancel", endJoy);
  function move(e) {
    const r = el.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy), max = r.width / 2 - 8;
    if (len > max) { dx *= max / len; dy *= max / len; }
    joy.x = dx / max; joy.y = dy / max;
    setKnob(dx, dy);
  }
}

/* ---------- 碰撞（圓形＋建築矩形＋城牆環） ---------- */
function resolveCollisions(pos, prev) {
  for (const c of town.colliders) {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const d = Math.hypot(dx, dz), min = c.r + 0.45;
    if (d > 0.001 && d < min) {
      pos.x = c.x + dx / d * min;
      pos.z = c.z + dz / d * min;
    }
  }
  // 建築矩形：距離粗分（>18m 跳過）→ 轉 local 夾擠推出（玩家半徑 0.45）
  for (const b of town.boxColliders) {
    const dx = pos.x - b.x, dz = pos.z - b.z;
    if (dx * dx + dz * dz > 324) continue;
    const cos = Math.cos(b.ry), sin = Math.sin(b.ry);
    const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    const px = b.hw + 0.45 - Math.abs(lx), pz = b.hd + 0.45 - Math.abs(lz);
    if (px > 0 && pz > 0) {
      let nlx = lx, nlz = lz;
      if (px < pz) nlx = Math.sign(lx || 1) * (b.hw + 0.45);
      else nlz = Math.sign(lz || 1) * (b.hd + 0.45);
      pos.x = b.x + nlx * cos + nlz * sin;
      pos.z = b.z - nlx * sin + nlz * cos;
    }
  }
  // 城牆環：牆帶 r∈[168.6,173.4] 不可穿越，僅三城門洞（角寬 ±0.046 rad≈±7.9m，淨寬 9.5m）可出入；
  // 依前一幀位置判定在牆內/外，推回原側（不會卡死在牆帶內）
  {
    const r = Math.hypot(pos.x, pos.z);
    if (r > FENCE_R - 2.4 && r < FENCE_R + 2.4 && r > 0.001) {
      const ang = Math.atan2(pos.z, pos.x);
      const inGate = CITY_GATES.some(g => {
        let d = Math.abs(ang - g.ang); if (d > Math.PI) d = Math.PI * 2 - d;
        return d < 0.046; // 門洞淨寬 9.5m 對應角寬
      });
      if (!inGate) {
        const prevR = prev ? Math.hypot(prev.x, prev.z) : r;
        const target = prevR < FENCE_R ? FENCE_R - 2.45 : FENCE_R + 2.45;
        pos.x *= target / r; pos.z *= target / r;
      }
    }
  }
  // 活動範圍 clamp（鎮＋五獵區 r185–340，第二期）
  const r = Math.hypot(pos.x, pos.z);
  const maxR = 348;
  if (r > maxR) { pos.x *= maxR / r; pos.z *= maxR / r; }
}

/* ---------- 遊戲狀態 / 主線第一幕 ---------- */
const flags = {};
let objectiveStage = 0;
const PLAYER_MAX_HP = 18450;
let playerHp = PLAYER_MAX_HP;
function setPlayerHp(v) {
  playerHp = Math.max(0, Math.min(PLAYER_MAX_HP, v));
  $("hp-bar").style.width = (playerHp / PLAYER_MAX_HP * 100) + "%";
  const num = $("hp-num-text");
  if (num) num.textContent = `HP ${Math.ceil(playerHp)} / ${PLAYER_MAX_HP}`;
  return playerHp;
}
function setObjective(text) { $("objective-text").textContent = text; }

/* ---------- 對話 ---------- */
let talkingNpc = null;
function openDialog(npc) {
  talkingNpc = npc; npc.talking = true;
  npc.fig.group.rotation.y = Math.atan2(player.pos.x - npc.pos.x, player.pos.z - npc.pos.z);
  $("dialog-name").textContent = npc.def.name;
  $("dialog-role").textContent = npc.def.role + "・第 34 層";
  $("dialog-line").textContent = npc.def.greet;
  renderChoices(npc);
  $("dialog-panel").classList.add("open");
}
function renderChoices(npc) {
  const wrap = $("dialog-choices");
  wrap.innerHTML = "";
  if (npc.def.id === "rin" && (flags.flag_f034_cub_saved || flags.flag_f034_cub_left)) {
    const b = document.createElement("button");
    b.type = "button";
    if (flags.flag_f034_cub_saved && !flags.flag_f034_cub_reported) {
      b.textContent = "支線《幼獸》：把救下的幼獸交給凜";
      b.onclick = () => {
        flags.flag_f034_cub_reported = true;
        if (field) field.setCubState("shelter");
        $("dialog-line").textContent =
          "（凜蹲下檢查傷腿，動作很輕）固定得不錯，止血也對。……你沒有抱著牠跑，也沒有把牠當獵獲登記。\n" +
          "收容棚裡養好就野放，不建立夥伴關係——這是規矩。但你的名字，我記在紀錄的第一頁了。遷徙情報，以後你問，我答。";
        toast("支線《幼獸》完成：幼獸交由凜收容（flag_f034_cub_saved）");
        if (!sfxBank.play("quest", { gain: 0.55 })) sfx(784, 1175, 0.22, 0.04);
        setObjective("幼獸已交由凜收容。繼續調查 C 區帳目異常，或到獵區狩獵累積獵照聲望。");
        renderChoices(npc);
      };
    } else if (flags.flag_f034_cub_reported) {
      b.textContent = "支線《幼獸》：幼獸的傷勢";
      b.onclick = () => { $("dialog-line").textContent =
        "傷腿在癒合，胃口很好。再過些日子就野放回 C 區溪谷——牠屬於獸道，不屬於任何人。你做得對。"; };
    } else {
      b.textContent = "支線《幼獸》：溪谷那隻幼獸";
      b.onclick = () => { $("dialog-line").textContent =
        "（凜停下筆）你遇見牠了，然後走開。……獸道自己決定，說得輕巧。\n" +
        "我不怪你——獵場的規矩本來就殘酷。但情報這種東西，我只給證明過自己的人。這次，你還沒證明。"; };
    }
    wrap.appendChild(b);
  }
  for (const topic of npc.def.topics) {
    if (topic.needFlag && !flags[topic.needFlag]) continue;
    const b = document.createElement("button");
    b.type = "button"; b.textContent = topic.label;
    b.onclick = () => {
      if (topic.quest) questLicense(npc);
      else $("dialog-line").textContent = topic.lines;
    };
    wrap.appendChild(b);
  }
  const close = document.createElement("button");
  close.type = "button"; close.className = "ghost"; close.textContent = "離開";
  close.onclick = closePanels;
  wrap.appendChild(close);
}
function questLicense(npc) {
  if (flags.flag_f034_hunting_license_issued) {
    $("dialog-line").textContent = "獵照印記在你身上，驅獸哨也發了。記住：獵照寫的是你在哪一區、用什么獵權獵的——系統在擊殺當下就寫死，秤重所改得了類別，改不了痕跡。\nC 區那個箭頭……有空去聽聽米拉怎麼說。";
    return;
  }
  $("dialog-line").textContent =
    "好。規則三條：一，獵照印記在擊殺當下由系統寫入獵區與獵權類別，走私品全塔標記，NPC 拒收；二，A 到 D 區獵權每週競標，散人 20% 配額抽籤，試獵照每日 300 Col 上下；三，E 區禁獵，自衛擊殺無經驗無掉落。\n這是驅獸哨，每人一支、不可交易。吹哨引怪有冷卻，獸群會適應哨音——省著用。\n最後選你的路：加入公會獵團、買試獵照，還是走散人聲望路線？";
  const wrap = $("dialog-choices");
  wrap.innerHTML = "";
  for (const [label, reply] of [
    ["加入公會獵團", "攻略團和守望會都在招人。記住防壟斷條款——單一公會最多兩區，誰想全包，競標所第一個不答應。"],
    ["買試獵照", "300 Col，今日 C 區指數低，試獵照限售。合法狩獵的憑證，別拿去洗白——秤重所的帳，我遲早會查。"],
    ["走散人聲望路線", "散人配額抽籤在競標所登記。聲望靠守鎮、休獵提案與合法獵獲累積，急不得。"]
  ]) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.onclick = () => {
      flags.flag_f034_hunting_license_issued = true;
      objectiveStage = 1;
      setObjective("已領獵照與驅獸哨。到告示板結算一次生態，或去聽聽米拉、塞西、圖克、凜的說法（C 區帳目異常）。");
      $("dialog-line").textContent = reply + "\n\n獵照核發完成。數字不會說謊——但你替我留意，寫數字的人。";
      toast("取得：獵照（flag_f034_hunting_license_issued）＋驅獸哨");
      renderChoices(npc);
    };
    wrap.appendChild(b);
  }
}
function openCubDialog() {
  $("dialog-name").textContent = "幼獸・荒原巨狼幼崽";
  $("dialog-role").textContent = "支線《幼獸》・C 區溪谷";
  const wrap = $("dialog-choices");
  wrap.innerHTML = "";
  const mkBtn = (label, fn, ghost = false) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    if (ghost) b.className = "ghost";
    b.onclick = fn; wrap.appendChild(b); return b;
  };
  if (flags.flag_f034_cub_saved) {
    $("dialog-line").textContent = "幼獸的傷腿已固定，正跛著腳跟在你身邊，偶爾抬頭看你。把牠帶回鎮上交給生態紀錄員凜・錄。";
    mkBtn("離開", closePanels, true);
  } else if (flags.flag_f034_cub_left) {
    $("dialog-line").textContent = "幼獸還蜷在溪邊的蘆葦下，傷腿腫著，眼睛半閉。你已經做過選擇了——獸道自己決定。";
    mkBtn("離開", closePanels, true);
  } else {
    $("dialog-line").textContent =
      "溪邊蘆葦下蜷著一隻荒原巨狼幼崽，後腿被獸夾夾傷，血跡未乾。母獸的足跡往上游去了，沒有回來。\n" +
      "凜說過：先固定、止血，不要抱著跑。處置抉擇會決定她信不信你。";
    mkBtn("固定傷腿、餵水，帶牠回鎮（救）", () => {
      flags.flag_f034_cub_saved = true;
      delete flags.flag_f034_cub_left;
      if (field) field.setCubState("follow");
      $("dialog-line").textContent =
        "你用布條固定傷腿、餵了溪水。幼獸掙扎了一下，隨即安靜下來，跛著腳跟上你的步伐。\n" +
        "把牠帶回哨站鎮，交給生態紀錄員凜・錄（紀錄所/告示板附近）。";
      wrap.innerHTML = ""; mkBtn("出發回鎮", closePanels, true);
      toast("支線《幼獸》：救下幼獸（flag_f034_cub_saved），帶回給凜");
      if (!sfxBank.play("quest", { gain: 0.55 })) sfx(659, 988, 0.2, 0.04);
      setObjective("支線《幼獸》：把救下的幼獸帶回哨站鎮，交給凜・錄。");
    });
    mkBtn("留下，讓獸道自己決定（不救）", () => {
      flags.flag_f034_cub_left = true;
      if (field) field.setCubState("left");
      $("dialog-line").textContent =
        "你退開一步。幼獸望著你，發出一聲很輕的嗚咽，然後把頭埋回蘆葦裡。\n" +
        "獵場的規矩本來就殘酷——但凜若知道，會怎麼想？";
      wrap.innerHTML = ""; mkBtn("離開溪谷", closePanels, true);
      toast("支線《幼獸》：留下幼獸（flag_f034_cub_left）");
      setObjective("你把幼獸留在了 C 區溪谷。凜・錄或許會想知道這件事。");
    });
    mkBtn("先離開", closePanels, true);
  }
  $("dialog-panel").classList.add("open");
}
function closePanels() {
  $("dialog-panel").classList.remove("open");
  $("board-panel").classList.remove("open");
  $("map-panel").classList.remove("open");
  $("menu-panel").classList.remove("open");
  $("teleport-panel").classList.remove("open");
  $("forge-panel").classList.remove("open");
  clearInterval(mapTimer);
  if (talkingNpc) { talkingNpc.talking = false; talkingNpc = null; }
}
document.querySelectorAll("[data-close]").forEach(b => b.onclick = closePanels);

/* ---------- 告示板面板（與 3D 板面、遠景色帶連動） ---------- */
const boardCards = {};
function buildBoardPanel() {
  const wrap = $("board-zones");
  for (const z of ZONE_DEFS) {
    const card = document.createElement("section");
    card.className = "zone";
    card.innerHTML =
      `<h3>${z.name}</h3><div class="meta">${z.compass}・${z.level}・${z.holder}</div>` +
      `<div><span class="popnum"></span><span class="band"></span></div>` +
      `<div class="bar"><i></i></div>` +
      (z.noHunting
        ? `<div class="note">禁獵緩衝帶：獵壓鎖定 0。指數繁盛是獸王的屏障。</div>`
        : `<label><span>獵壓（加權隻／日）</span><b class="killval"></b></label>
           <input type="range" min="0" max="400" step="5" aria-label="${z.name} 獵壓">
           <label class="restrow"><input type="checkbox">休獵（回復 ×2、獵壓歸零、不遷徙流出）</label>`);
    wrap.appendChild(card);
    const slider = card.querySelector("input[type=range]");
    const restBox = card.querySelector("input[type=checkbox]");
    boardCards[z.id] = { popnum: card.querySelector(".popnum"), band: card.querySelector(".band"),
      fill: card.querySelector(".bar i"), killval: card.querySelector(".killval"), slider, restBox };
    if (slider) slider.addEventListener("input", () => { ecology.kills[z.id] = Number(slider.value); syncEcologyUI(); });
    if (restBox) restBox.addEventListener("change", () => { ecology.rest[z.id] = restBox.checked; syncEcologyUI(); });
  }
}
function syncEcologyUI() {
  $("board-day").textContent = ecology.day;
  for (const z of ZONE_DEFS) {
    const c = boardCards[z.id], pop = ecology.pop[z.id], band = bandOf(pop);
    c.popnum.textContent = pop.toFixed(1);
    c.band.textContent = band.label;
    c.band.style.color = band.color;
    c.fill.style.width = pop + "%";
    c.fill.style.background = band.color;
    if (c.slider) {
      c.slider.value = ecology.kills[z.id];
      c.slider.disabled = ecology.rest[z.id];
      c.killval.textContent = ecology.rest[z.id] ? "休獵中" : ecology.kills[z.id] + " 加權隻";
    }
    if (c.restBox) {
      c.restBox.checked = ecology.rest[z.id];
      const eligible = pop < 40 && !ZONE_DEFS.some(o => o.id !== z.id && ecology.rest[o.id]);
      c.restBox.disabled = !ecology.rest[z.id] && !eligible;
    }
  }
  const route = bossRoute(ecology.pop, ecology.rest);
  const routeEl = $("route");
  routeEl.textContent = route.label;
  routeEl.className = route.key;
  town.drawBoard(ecology);
  town.setZoneBands(ecology);
  if (field) field.syncEcology(); // 魔物數量/區色調隨生態指數
}
function settle(days) {
  const lines = [];
  for (let i = 0; i < days; i++) {
    const prev = { ...ecology.pop };
    const result = settleDay(ecology.pop, ecology.kills, ecology.rest);
    ecology.pop = result.pop;
    ecology.day += 1;
    const notes = describeSettle(result, prev, ecology.pop);
    lines.push(`第 ${ecology.day} 天：` + ZONE_DEFS.map(z => `${z.id} ${ecology.pop[z.id].toFixed(1)}`).join("・") +
      (notes.length ? "<br>" + notes.join("<br>") : ""));
    if (field) field.onSettle(result); // 遷徙粒子沿獸道＋崩落獸群衝牆
    if (result.collapsed.length) toast("⚠ 崩落警示：" + result.collapsed.join("、") + " 區跌破 20", 5200);
  }
  $("board-log").innerHTML = lines.join("<br>");
  syncEcologyUI();
}
$("settle1").onclick = () => settle(1);
$("settle7").onclick = () => settle(7);
$("board-reset").onclick = () => {
  Object.assign(ecology, createEcologyState());
  if (field) field.reset();
  $("board-log").textContent = "告示板已擦掉重寫，回到初始指數（A62・B68・C44・D55・E71）。把 C 區獵壓拉到 300，約第 6 天崩落。";
  syncEcologyUI();
};
$("board-btn").onclick = () => { closePanels(); $("board-panel").classList.add("open"); };
buildBoardPanel();
syncEcologyUI();

/* ---------- 互動偵測 ---------- */
function nearestInteract() {
  let best = null, bestD = 4.2;
  for (const npc of npcs) {
    const d = Math.hypot(npc.pos.x - player.pos.x, npc.pos.z - player.pos.z);
    if (d < bestD) { bestD = d; best = { kind: "npc", npc, label: `與 ${npc.def.name} 對話` }; }
  }
  const bd = Math.hypot(LANDMARKS.board.x - player.pos.x, LANDMARKS.board.z - player.pos.z);
  if (bd < 5.2 && bd < bestD + 1) best = { kind: "board", label: "查看獵場告示板" };
  const gd = Math.hypot(player.pos.x, player.pos.z);
  if (gd < 8.5 && gd < bestD + 2) best = { kind: "teleport", label: "開啟傳送選單" };
  const wd = Math.hypot(LANDMARKS.workshop.x - player.pos.x, LANDMARKS.workshop.z - player.pos.z);
  if (wd < 9 && wd < bestD + 2) best = { kind: "forge", label: "圖克工坊・皮革防具訂製" };
  if (field && field.cub.state !== "shelter") {
    const cd = Math.hypot(field.cub.pos.x - player.pos.x, field.cub.pos.z - player.pos.z);
    if (cd < 4.6 && cd < bestD + 1.5) best = { kind: "cub", label: "查看受傷幼獸（支線《幼獸》）" };
  }
  return best;
}
const isTouch = matchMedia("(pointer: coarse)").matches;
$("interact-btn").addEventListener("click", () => interact());
function interact() {
  if (!started || document.querySelector(".overlay-panel.open")) return;
  const hit = nearestInteract();
  if (!hit) return;
  closePanels();
  if (hit.kind === "npc") openDialog(hit.npc);
  else if (hit.kind === "teleport") openTeleport();
  else if (hit.kind === "forge") openForge();
  else if (hit.kind === "cub") openCubDialog();
  else $("board-panel").classList.add("open");
}

/* ---------- 配樂 ---------- */
const audio = createTownAudio(msg => notice(msg));
$("music-btn").onclick = async () => {
  if (!audio.started) { await audio.start(); $("music-btn").textContent = "♪ 配樂：開"; return; }
  $("music-btn").textContent = audio.toggleMute() ? "♪ 配樂：關" : "♪ 配樂：開";
};

/* ---------- 畫質三檔＋FPS 動態像素比 ---------- */
const QUALITY = {
  high:   { pr: 1.5, shadow: 2048, veg: true,  pipe: true },
  medium: { pr: 1.25, shadow: 1024, veg: true, pipe: true },
  low:    { pr: 0.85, shadow: 0, veg: false, pipe: false }
};
let qualityMode = params.get("quality") || "auto";
let qualityLevel = "high";
function applyQuality(level) {
  qualityLevel = level;
  const q = QUALITY[level];
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pr));
  renderer.shadowMap.enabled = q.shadow > 0;
  renderer.shadowMap.needsUpdate = true;
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  town.setVegetationVisible(q.veg);
  town.setCityQuality(level); // 人流/裝飾密度（流暢檔減量）
  if (field) field.setQuality(level); // 獵區草叢/蘆葦密度＋魔物 GLB LOD
  if (sharedSky) sharedSky.setQuality({ high: "high", medium: "low", low: "minimal" }[level]);
  resize();
  notice("畫質：" + { high: "精細", medium: "均衡", low: "流暢" }[level] +
    (q.pipe ? "（光影管線開）" : "（光影管線關，標準渲染）"));
}
$("quality").value = qualityMode;
$("quality").onchange = e => {
  qualityMode = e.target.value;
  if (qualityMode !== "auto") applyQuality(qualityMode);
};
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();
applyQuality(qualityMode === "auto" ? "high" : qualityMode);

/* ---------- 安全區狀態 / 區域橫幅（與出護欄判定共用 r > FENCE_R + 4） ---------- */
let zoneState = null; // "town" | "field"；null = 尚未判定（begin 先行設定，第一次判定不跳橫幅）
let zoneBannerTimer = 0;
function showZoneBanner(title, sub) {
  const el = $("zone-banner");
  $("zb-title").textContent = title;
  $("zb-sub").textContent = sub;
  el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  clearTimeout(zoneBannerTimer);
  zoneBannerTimer = setTimeout(() => { el.classList.remove("show"); }, 2400);
}
function updateZoneState(zone, announce) {
  const el = $("zone-state");
  el.textContent = zone === "field" ? "野外・圈外" : "安全區・圈內";
  el.className = "chip " + zone;
  if (!announce) return;
  if (zone === "field") showZoneBanner("獸道野外", "OUTER AREA ／ 已離開安全區");
  else showZoneBanner("哨站鎮・安全區", "INNER AREA ／ 圈內");
}

/* ---------- 小地圖（雷達：深底圓盤／安全圈／五區色帶／地標光點） ---------- */
const minimap = $("minimap").getContext("2d");
const ZONE_DIR = { A: [-0.72, -0.69], B: [0, -1], C: [0.72, -0.69], D: [-0.72, 0.72], E: [0.28, 0.96] };
function drawMinimap() {
  const g = minimap, s = 264, c = s / 2, k = c / 355; // 含五獵區（r≤348）
  const X = x => c + x * k, Y = z => c + z * k;
  g.clearRect(0, 0, s, s);
  // 深底圓盤
  const bg = g.createRadialGradient(c, c, 10, c, c, c);
  bg.addColorStop(0, "rgba(16,26,40,.62)");
  bg.addColorStop(1, "rgba(10,16,26,.78)");
  g.fillStyle = bg;
  g.beginPath(); g.arc(c, c, c - 1, 0, Math.PI * 2); g.fill();
  g.save();
  g.beginPath(); g.arc(c, c, c - 2, 0, Math.PI * 2); g.clip();
  // 五區色帶扇形（護欄外環帶，依 band 顏色）
  for (const z of ZONE_DEFS) {
    const [dx, dz] = ZONE_DIR[z.id];
    const ang = Math.atan2(dz, dx), spread = 0.40;
    g.globalAlpha = 0.34;
    g.fillStyle = bandOf(ecology.pop[z.id]).color;
    g.beginPath();
    g.arc(c, c, c - 2, ang - spread, ang + spread);
    g.arc(c, c, FENCE_R * k, ang + spread, ang - spread, true);
    g.closePath(); g.fill();
    g.globalAlpha = 1;
  }
  // 安全區範圍圈（青色光暈邊＋淡填）
  g.beginPath(); g.arc(c, c, FENCE_R * k, 0, Math.PI * 2);
  g.fillStyle = "rgba(56,189,248,.07)"; g.fill();
  g.strokeStyle = "rgba(125,211,252,.9)"; g.lineWidth = 2;
  g.shadowColor = "rgba(56,189,248,.8)"; g.shadowBlur = 7; g.stroke(); g.shadowBlur = 0;
  // 城牆環（灰色粗環＋三城門缺口/琥珀門標）
  g.strokeStyle = "rgba(203,213,225,.95)"; g.lineWidth = 3.6;
  for (const [a0, a1] of [[-Math.PI / 2 + 0.05, -Math.PI * 3 / 4 - 0.05 + Math.PI * 2],
      [-Math.PI * 3 / 4 + 0.05, Math.PI * 3 / 4 - 0.05],
      [Math.PI * 3 / 4 + 0.05, Math.PI * 3 / 2 - 0.05]]) {
    g.beginPath(); g.arc(c, c, FENCE_R * k, a0, a1); g.stroke();
  }
  // 商店標記（橘方點）
  g.fillStyle = "rgba(251,146,60,.95)";
  for (const shop of CITY_SHOPS) g.fillRect(X(shop.x) - 2.2, Y(shop.z) - 2.2, 4.4, 4.4);
  // 虛線距離圈
  g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 1; g.setLineDash([4, 5]);
  for (const rr of [57, 114]) { g.beginPath(); g.arc(c, c, rr * k, 0, Math.PI * 2); g.stroke(); }
  g.setLineDash([]);
  // 三獸道出口標記（琥珀圈）
  for (const key of ["gateN", "gateNW", "gateSW"]) {
    const gp = LANDMARKS[key];
    g.strokeStyle = "rgba(239,166,51,.95)"; g.lineWidth = 2.4;
    g.beginPath(); g.arc(X(gp.x), Y(gp.z), 6, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "rgba(255,228,179,.95)";
    g.beginPath(); g.arc(X(gp.x), Y(gp.z), 2.2, 0, Math.PI * 2); g.fill();
  }
  // 五區光點＋區字母
  g.textAlign = "center"; g.textBaseline = "middle";
  for (const z of ZONE_DEFS) {
    const [dx, dz] = ZONE_DIR[z.id];
    const px = c + dx * 268 * k, py = c + dz * 268 * k;
    const color = bandOf(ecology.pop[z.id]).color;
    g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 9;
    g.beginPath(); g.arc(px, py, 10, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1.4; g.stroke();
    g.fillStyle = "#10201a"; g.font = "700 13px sans-serif";
    g.fillText(z.id, px, py + 0.5);
  }
  // 轉移門（青色光點，廣場中心）
  g.fillStyle = "#7dd3fc"; g.shadowColor = "#38bdf8"; g.shadowBlur = 10;
  g.beginPath(); g.arc(X(LANDMARKS.plaza.x), Y(LANDMARKS.plaza.z), 4.6, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0;
  g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 1.2; g.stroke();
  // 告示板（琥珀菱形）
  {
    const bx = X(LANDMARKS.board.x), by = Y(LANDMARKS.board.z);
    g.save(); g.translate(bx, by); g.rotate(Math.PI / 4);
    g.fillStyle = "#efa633"; g.shadowColor = "rgba(239,166,51,.9)"; g.shadowBlur = 8;
    g.fillRect(-4.6, -4.6, 9.2, 9.2); g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 1.2;
    g.strokeRect(-4.6, -4.6, 9.2, 9.2);
    g.restore();
  }
  // NPC 金色小光點
  g.fillStyle = "#ffd98a"; g.shadowColor = "rgba(255,217,138,.9)"; g.shadowBlur = 6;
  for (const npc of npcs) {
    g.beginPath(); g.arc(X(npc.pos.x), Y(npc.pos.z), 3.4, 0, Math.PI * 2); g.fill();
  }
  g.shadowBlur = 0;
  // 玩家朝向箭頭（綠三角＋光暈；yaw=π 面向北 → 箭頭朝上）
  g.save();
  g.translate(X(player.pos.x), Y(player.pos.z));
  g.rotate(Math.PI - player.yaw);
  g.fillStyle = "#34d399"; g.shadowColor = "rgba(52,211,153,.95)"; g.shadowBlur = 9;
  g.beginPath();
  g.moveTo(0, -10); g.lineTo(6.5, 7); g.lineTo(0, 3.4); g.lineTo(-6.5, 7);
  g.closePath(); g.fill(); g.shadowBlur = 0;
  g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = 1.4; g.stroke();
  g.restore();
  g.restore(); // 解除圓形裁切
  // 頂部 N
  g.fillStyle = "#efa633"; g.font = "800 15px sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 4;
  g.fillText("N", c, 17); g.shadowBlur = 0;
}

/* ---------- 跳躍（空白鍵/觸控按鈕；重力落地，空中可移動與攻擊） ---------- */
const JUMP_V = 5.6, GRAVITY = 15; // 最高約 1.05m、滯空約 0.75s
function jump() {
  if (!started || !player.grounded ||
      document.querySelector(".panel.open, .overlay-panel.open")) return false;
  player.vy = JUMP_V; player.grounded = false;
  if (!sfxBank.play("jump", { gain: 0.4 })) sfx(500, 900, 0.12, 0.03);
  return true;
}

/* ---------- 主迴圈 ---------- */
let started = false;
let gameMinutes = 8 * 60;
let fpsFrames = 0, fpsTime = 0, fps = 0, autoCooldown = 0;
const clockEl = $("clock");
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000;
  const dt = Math.min(0.05, rawDt);
  last = now;
  fpsFrames++; fpsTime += rawDt;
  if (fpsTime >= 1) {
    fps = Math.round(fpsFrames / fpsTime);
    fpsFrames = 0; fpsTime = 0;
    if (qualityMode === "auto" && started && now > autoCooldown) {
      if (fps < 34 && qualityLevel === "high") { applyQuality("medium"); autoCooldown = now + 6000; }
      else if (fps < 28 && qualityLevel === "medium") { applyQuality("low"); autoCooldown = now + 6000; }
      else if (fps > 57 && qualityLevel === "low") { applyQuality("medium"); autoCooldown = now + 9000; }
      else if (fps > 57 && qualityLevel === "medium") { applyQuality("high"); autoCooldown = now + 9000; }
    }
  }
  if (started) {
    gameMinutes += dt * 1; // 生態/作息加速時鐘（與塔鐘 JST 分開，不合併）
    if (skyClock) { // HUD 顯示塔鐘 JST（Shared Sky 同步）
      const jt = new Date(skyClock.ms + 9 * 3600e3);
      clockEl.textContent = `JST ${String(jt.getUTCHours()).padStart(2, "0")}:${String(jt.getUTCMinutes()).padStart(2, "0")}`;
    } else {
      const hh = Math.floor(gameMinutes / 60) % 24, mm = Math.floor(gameMinutes % 60);
      clockEl.textContent = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }

    // 移動（鏡頭相對）
    let ix = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x;
    let iz = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0) + joy.y;
    const len = Math.hypot(ix, iz);
    const panelOpen = document.querySelector(".panel.open, .overlay-panel.open");
    const prevPos = { x: player.pos.x, z: player.pos.z };
    if (len > 0.12 && !panelOpen) {
      ix /= Math.max(1, len); iz /= Math.max(1, len);
      const sprint = keys.ShiftLeft || keys.ShiftRight;
      player.speed = sprint ? 7.4 : 4.1;
      const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
      // 鏡頭相對：前進方向 = 鏡頭面向 (sin, cos)，右移 = (-cos, sin)；
      // 輸入 iz<0 為前進（W／搖桿上撥）、ix>0 為右移（D／搖桿右撥）
      const mx = -iz * sin - ix * cos;
      const mz = -iz * cos + ix * sin;
      player.pos.x += mx * player.speed * dt;
      player.pos.z += mz * player.speed * dt;
      const targetYaw = Math.atan2(mx, mz);
      let dy = targetYaw - player.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      player.yaw += dy * Math.min(1, dt * 12);
      player.walkPhase += dt * player.speed * 2.1;
      const stepIdx = Math.floor(player.walkPhase / Math.PI);
      if (player.grounded && stepIdx !== frame._stepIdx) {
        frame._stepIdx = stepIdx;
        sfxBank.footstep(surfaceAt(player.pos.x, player.pos.z),
          { sprint, pan: stepIdx % 2 ? 0.09 : -0.09 });
      }
    } else {
      player.speed = 0;
    }
    resolveCollisions(player.pos, prevPos);
    if (player.grounded) player.pos.y = groundHeightAt(player.pos.x, player.pos.z);
    if (!player.grounded) { // 跳躍物理：水平碰撞照常（不穿牆），落地貼合微地形＋落地音
      player.pos.y += player.vy * dt;
      player.vy -= GRAVITY * dt;
      const gh = groundHeightAt(player.pos.x, player.pos.z);
      if (player.pos.y <= gh) {
        player.pos.y = gh; player.vy = 0; player.grounded = true;
        const surf = surfaceAt(player.pos.x, player.pos.z);
        if (!sfxBank.play(surf === "grass" || surf === "mud-leaf" ? "landGrass" : "landStone",
            { gain: 0.55 })) sfx(180, 70, 0.1, 0.05);
      }
    }
    // 出護欄切野外曲＋安全區進出（共用同一判定）
    const r = Math.hypot(player.pos.x, player.pos.z);
    const zone = r > FENCE_R + 4 ? "field" : "town";
    if (zone !== zoneState) {
      const first = zoneState === null;
      zoneState = zone;
      updateZoneState(zone, !first);
    }
    if (audio.started && zone !== frame._zone) { frame._zone = zone; audio.play(zone); }

    // 獵區判定橫幅＋進獵區延遲載入魔物 GLB＋配樂緊張層＋HP 回復
    if (field) {
      const zn = zone === "field" ? field.zoneAt(player.pos.x, player.pos.z) : null;
      if (zn && zn.id !== frame._fieldZone) {
        frame._fieldZone = zn.id;
        const band = bandOf(ecology.pop[zn.id]);
        showZoneBanner(zn.def.name,
          `${zn.def.level}・族群指數 ${ecology.pop[zn.id].toFixed(1)}（${band.label}）` +
          (zn.noHunting ? "・禁獵緩衝帶" : `・${zn.def.holder}`));
        field.maybeLoadGlbs();
      } else if (!zn) frame._fieldZone = null;
      if (audio.started) audio.setTension(field.tension());
    }
    if (playerHp < PLAYER_MAX_HP)
      setPlayerHp(playerHp + dt * (zone === "town" ? 280 : 16));
    const hit = panelOpen ? null : nearestInteract();
    const prompt = $("prompt");
    const ibtn = $("interact-btn");
    if (hit) {
      prompt.innerHTML = isTouch ? hit.label : `<b>E</b>　${hit.label}`;
      prompt.classList.add("show");
      ibtn.textContent = hit.kind === "npc" ? "對話" : hit.kind === "teleport" ? "傳送" : hit.kind === "forge" ? "訂製" : hit.kind === "cub" ? "幼獸" : "查看";
      ibtn.hidden = false;
    } else { prompt.classList.remove("show"); ibtn.hidden = true; }
    drawMinimap();
  }
  updateNpcs(dt);
  town.update(dt);
  if (field) field.update(dt, now);
  updateWeapons(now);
  // 玩家化身
  const avatarGroup = player.glb ? player.glb.group : player.avatar?.group;
  if (avatarGroup) {
    avatarGroup.position.copy(player.pos);
    avatarGroup.rotation.y = player.yaw;
  }
  if (player.glb?.updatePose)
    player.glb.updatePose({ speed: player.speed, time: now / 1000, walkPhase: player.walkPhase, turnBank: 0 });
  else if (player.avatar) player.avatar.update(dt, player.speed);
  // 第三人稱鏡頭
  const cx = player.pos.x - Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const cz = player.pos.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist;
  const cy = 1.7 + player.pos.y + Math.sin(camPitch) * camDist;
  camera.position.set(cx, Math.max(0.55, cy), cz);
  camera.lookAt(player.pos.x, 1.65 + player.pos.y - Math.min(0, camPitch) * 2.2, player.pos.z);
  updateSharedSky(dt);
  if (pipeline && QUALITY[qualityLevel].pipe) pipeline.render(scene);
  else renderer.render(scene, camera);
}
requestAnimationFrame(frame);

/* ---------- 全螢幕地圖（Canvas 程序繪製，連生態即時狀態） ---------- */
let playerId = "PLAYER";
const MAP_BUILDINGS = [ // [key, 寬, 深, 標籤dx, 標籤dy]
  ["auction", 26, 18, 34, 26], ["scale", 22, 15, 6, -24], ["workshop", 24, 16, 0, 28],
  ["inn", 28, 18, -16, 30], ["record", 24, 16, 0, 28], ["office", 20, 14, -30, -20],
  ["tower", 13, 13, 0, 24], ["market", 20, 13, 30, -6]
];
function drawWorldMap() {
  const cv = $("world-map"), g = cv.getContext("2d");
  const s = cv.width, c = s / 2, k = c / 362; // 世界 ±362m（護欄 171＋五獵區場景 r185–340）
  const X = x => c + x * k, Y = z => c + z * k;
  g.clearRect(0, 0, s, s);
  // 紙面底＋經緯格線
  const bg = g.createRadialGradient(c, c, 60, c, c, c);
  bg.addColorStop(0, "#fdfbf4"); bg.addColorStop(0.75, "#f3ecd9"); bg.addColorStop(1, "#e7dec6");
  g.fillStyle = bg; g.fillRect(0, 0, s, s);
  g.strokeStyle = "rgba(140,120,80,.16)"; g.lineWidth = 1;
  for (let m = -240; m <= 240; m += 40) {
    g.beginPath(); g.moveTo(X(m), 0); g.lineTo(X(m), s); g.stroke();
    g.beginPath(); g.moveTo(0, Y(m)); g.lineTo(s, Y(m)); g.stroke();
  }
  g.save();
  g.beginPath(); g.arc(c, c, 352 * k, 0, Math.PI * 2); g.clip();
  // 五區扇形環帶（護欄外，band 色）＋區名與指數
  for (const z of ZONE_DEFS) {
    const [dx, dz] = ZONE_DIR[z.id];
    const ang = Math.atan2(dz, dx), spread = 0.46;
    const band = bandOf(ecology.pop[z.id]);
    g.globalAlpha = 0.5; g.fillStyle = band.color;
    g.beginPath();
    g.arc(c, c, 348 * k, ang - spread, ang + spread);
    g.arc(c, c, FENCE_R * k, ang + spread, ang - spread, true);
    g.closePath(); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = "rgba(90,75,50,.35)"; g.lineWidth = 1.4; g.stroke();
    const lx = c + dx * 270 * k, ly = c + dz * 270 * k;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "rgba(253,251,244,.88)";
    g.beginPath(); g.arc(lx, ly, 37, 0, Math.PI * 2); g.fill();
    g.strokeStyle = band.color; g.lineWidth = 3; g.stroke();
    g.fillStyle = "#253241"; g.font = "800 21px Georgia,'Noto Serif TC',serif";
    g.fillText(z.id + " 區", lx, ly - 17);
    g.font = "700 15px 'Noto Sans TC',sans-serif"; g.fillStyle = "#526477";
    g.fillText(z.name.split("・")[1], lx, ly + 4);
    g.font = "800 19px ui-monospace,Consolas,monospace"; g.fillStyle = "#253241";
    g.fillText(ecology.pop[z.id].toFixed(1), lx, ly + 25);
  }
  // 安全區底色＋範圍圈
  g.beginPath(); g.arc(c, c, FENCE_R * k, 0, Math.PI * 2);
  g.fillStyle = "rgba(214,226,196,.55)"; g.fill();
  g.strokeStyle = "#0284c7"; g.lineWidth = 3.4;
  g.shadowColor = "rgba(56,189,248,.75)"; g.shadowBlur = 10; g.stroke(); g.shadowBlur = 0;
  g.strokeStyle = "rgba(2,132,199,.45)"; g.lineWidth = 1.4; g.setLineDash([7, 6]);
  g.beginPath(); g.arc(c, c, (FENCE_R - 9) * k, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  // 分區色塊＋環形街道
  for (const [a0, a1, tone] of [[-0.75, 0.85, "rgba(214,150,80,.30)"], [0.85, 1.95, "rgba(200,120,90,.26)"],
      [-1.55, -0.75, "rgba(170,130,90,.26)"], [-2.75, -1.55, "rgba(150,160,170,.26)"],
      [1.95, 3.15, "rgba(190,175,130,.24)"], [-3.15, -2.75, "rgba(190,175,130,.24)"]]) {
    g.fillStyle = tone;
    g.beginPath(); g.moveTo(c, c);
    g.arc(c, c, FENCE_R * k, a0, a1); g.closePath(); g.fill();
  }
  g.strokeStyle = "rgba(122,96,64,.55)"; g.lineWidth = 5.5 * k;
  for (const rr of [57, 87, 117, 144]) { g.beginPath(); g.arc(c, c, rr * k, 0, Math.PI * 2); g.stroke(); }
  // 城牆環（灰粗環＋角樓點＋城門缺口）
  g.strokeStyle = "#5b6068"; g.lineWidth = 7;
  for (const [a0, a1] of [[-Math.PI / 2 + 0.045, -Math.PI * 3 / 4 - 0.045 + Math.PI * 2],
      [-Math.PI * 3 / 4 + 0.045, Math.PI * 3 / 4 - 0.045],
      [Math.PI * 3 / 4 + 0.045, Math.PI * 3 / 2 - 0.045]]) {
    g.beginPath(); g.arc(c, c, FENCE_R * k, a0, a1); g.stroke();
  }
  g.fillStyle = "#43484f";
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 + 15) * Math.PI / 180;
    g.beginPath(); g.arc(c + Math.cos(a) * FENCE_R * k, c + Math.sin(a) * FENCE_R * k, 5.5, 0, Math.PI * 2); g.fill();
  }
  // 道路（廣場→地標、廣場→三出口、競標→秤重→工坊）
  g.lineCap = "round";
  const road = (a, b, w) => {
    g.strokeStyle = "rgba(122,96,64,.85)"; g.lineWidth = w * k + 2.4;
    g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.stroke();
    g.strokeStyle = "#d9c49a"; g.lineWidth = w * k;
    g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.stroke();
  };
  for (const key of ["auction", "inn", "office", "market", "record", "board", "gateN", "gateNW", "gateSW"])
    road(LANDMARKS.plaza, LANDMARKS[key], key.startsWith("gate") ? 8 : 5);
  road(LANDMARKS.auction, LANDMARKS.scale, 4);
  road(LANDMARKS.scale, LANDMARKS.workshop, 4);
  // 廣場石板圓
  g.beginPath(); g.arc(c, c, 21.5 * k, 0, Math.PI * 2);
  g.fillStyle = "#cfd2cc"; g.fill();
  g.strokeStyle = "rgba(90,95,90,.7)"; g.lineWidth = 2; g.stroke();
  g.strokeStyle = "rgba(180,154,94,.9)"; g.lineWidth = 2.6;
  g.beginPath(); g.arc(c, c, 17 * k, 0, Math.PI * 2); g.stroke();
  // 地標建築輪廓＋名
  g.textAlign = "center"; g.textBaseline = "middle";
  for (const [key, bw, bd, lox, loy] of MAP_BUILDINGS) {
    const lm = LANDMARKS[key];
    g.fillStyle = "#a4713f"; g.strokeStyle = "#6e4a26"; g.lineWidth = 1.8;
    g.fillRect(X(lm.x) - bw * k / 2, Y(lm.z) - bd * k / 2, bw * k, bd * k);
    g.strokeRect(X(lm.x) - bw * k / 2, Y(lm.z) - bd * k / 2, bw * k, bd * k);
    g.strokeStyle = "rgba(110,74,38,.75)"; g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(X(lm.x) - bw * k / 2, Y(lm.z)); g.lineTo(X(lm.x) + bw * k / 2, Y(lm.z));
    g.stroke();
    g.font = "700 16.5px 'Noto Sans TC',sans-serif";
    g.lineWidth = 4; g.strokeStyle = "rgba(253,251,244,.92)";
    g.strokeText(lm.name, X(lm.x) + lox, Y(lm.z) + loy);
    g.fillStyle = "#3d2c17"; g.fillText(lm.name, X(lm.x) + lox, Y(lm.z) + loy);
  }
  // 三獸道出口
  for (const key of ["gateN", "gateNW", "gateSW"]) {
    const gp = LANDMARKS[key];
    g.strokeStyle = "#b45309"; g.lineWidth = 3.4;
    g.beginPath(); g.arc(X(gp.x), Y(gp.z), 10, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#f59e0b";
    g.beginPath(); g.arc(X(gp.x), Y(gp.z), 4, 0, Math.PI * 2); g.fill();
  }
  // 城門名＋商店標記
  g.textAlign = "center"; g.textBaseline = "middle";
  for (const gateDef of CITY_GATES) {
    const gx = c + Math.cos(gateDef.ang) * (FENCE_R - 14) * k;
    const gy = c + Math.sin(gateDef.ang) * (FENCE_R - 14) * k;
    g.font = "800 16px 'Noto Sans TC',sans-serif";
    g.lineWidth = 4; g.strokeStyle = "rgba(253,251,244,.94)";
    g.strokeText(gateDef.name, gx, gy);
    g.fillStyle = "#7c2d12"; g.fillText(gateDef.name, gx, gy);
  }
  for (const shop of CITY_SHOPS) {
    const sx = X(shop.x), sy = Y(shop.z);
    g.fillStyle = "#ea580c"; g.strokeStyle = "#fff"; g.lineWidth = 1.8;
    g.fillRect(sx - 5, sy - 5, 10, 10); g.strokeRect(sx - 5, sy - 5, 10, 10);
    g.font = "700 14px 'Noto Sans TC',sans-serif";
    g.lineWidth = 4; g.strokeStyle = "rgba(253,251,244,.94)";
    g.strokeText(shop.name, sx, sy + 17);
    g.fillStyle = "#7c2d12"; g.fillText(shop.name, sx, sy + 17);
  }
  // 分區名
  g.font = "800 17px 'Noto Serif TC',serif";
  for (const [label, deg, rr] of [["商業街", 8, 122], ["酒吧・民宿區", 78, 126],
      ["獵人產業區", -62, 132], ["行政・紀錄區", -128, 112], ["民居街區", 142, 128]]) {
    const a = deg * Math.PI / 180;
    const lx = c + Math.cos(a) * rr * k, ly = c + Math.sin(a) * rr * k;
    g.lineWidth = 4; g.strokeStyle = "rgba(253,251,244,.85)";
    g.strokeText(label, lx, ly);
    g.fillStyle = "rgba(90,60,30,.92)"; g.fillText(label, lx, ly);
  }
  // 轉移門
  g.fillStyle = "#0284c7"; g.shadowColor = "rgba(56,189,248,.9)"; g.shadowBlur = 12;
  g.beginPath(); g.arc(c, c, 9, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
  g.strokeStyle = "#fff"; g.lineWidth = 2.4; g.stroke();
  g.font = "700 16px 'Noto Sans TC',sans-serif";
  g.lineWidth = 4; g.strokeStyle = "rgba(253,251,244,.92)";
  g.strokeText("轉移門", c, c + 24); g.fillStyle = "#075985"; g.fillText("轉移門", c, c + 24);
  // 告示板菱形
  {
    const bx = X(LANDMARKS.board.x), by = Y(LANDMARKS.board.z);
    g.save(); g.translate(bx, by); g.rotate(Math.PI / 4);
    g.fillStyle = "#efa633"; g.shadowColor = "rgba(239,166,51,.9)"; g.shadowBlur = 9;
    g.fillRect(-8, -8, 16, 16); g.shadowBlur = 0;
    g.strokeStyle = "#fff"; g.lineWidth = 2.2; g.strokeRect(-8, -8, 16, 16);
    g.restore();
    g.font = "700 15px 'Noto Sans TC',sans-serif";
    g.lineWidth = 4; g.strokeStyle = "rgba(253,251,244,.92)";
    g.strokeText("告示板", bx, by + 24); g.fillStyle = "#8c5816"; g.fillText("告示板", bx, by + 24);
  }
  // NPC 即時位置點＋名
  const NPC_LABEL_OFF = [[0, -18], [-34, -14], [36, -16], [30, 20], [-36, 18]];
  npcs.forEach((npc, ni) => {
    const nx = X(npc.pos.x), ny = Y(npc.pos.z);
    const [lox, loy] = NPC_LABEL_OFF[ni % NPC_LABEL_OFF.length];
    g.fillStyle = "#d97706"; g.shadowColor = "rgba(217,119,6,.85)"; g.shadowBlur = 8;
    g.beginPath(); g.arc(nx, ny, 6.4, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = "#fff"; g.lineWidth = 2; g.stroke();
    g.font = "700 14.5px 'Noto Sans TC',sans-serif";
    g.lineWidth = 4; g.strokeStyle = "rgba(253,251,244,.94)";
    g.strokeText(npc.def.name, nx + lox, ny + loy);
    g.fillStyle = "#7c4a03"; g.fillText(npc.def.name, nx + lox, ny + loy);
  });
  // 玩家位置＋朝向箭頭
  g.save();
  g.translate(X(player.pos.x), Y(player.pos.z));
  g.rotate(Math.PI - player.yaw);
  g.fillStyle = "#16a34a"; g.shadowColor = "rgba(22,163,74,.9)"; g.shadowBlur = 12;
  g.beginPath();
  g.moveTo(0, -19); g.lineTo(12, 13); g.lineTo(0, 6); g.lineTo(-12, 13);
  g.closePath(); g.fill(); g.shadowBlur = 0;
  g.strokeStyle = "#fff"; g.lineWidth = 2.6; g.stroke();
  g.restore();
  g.restore(); // 解除裁切
  // 外框＋指北
  g.strokeStyle = "rgba(90,75,50,.55)"; g.lineWidth = 2.6;
  g.beginPath(); g.arc(c, c, 352 * k, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#b45309"; g.font = "800 26px Georgia,serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("N", 42, 34);
  g.beginPath(); g.moveTo(42, 48); g.lineTo(35, 64); g.lineTo(49, 64); g.closePath(); g.fill();
  // 側欄五區指數（DOM，與 canvas 同步）
  $("map-zones").innerHTML = ZONE_DEFS.map(z => {
    const band = bandOf(ecology.pop[z.id]);
    return `<div class="map-zone"><span class="dot" style="background:${band.color}"></span>` +
      `<span class="zname">${z.name}</span><span class="zpop">${ecology.pop[z.id].toFixed(1)}</span>` +
      `<span class="zband" style="background:${band.color}">${band.label}</span></div>`;
  }).join("");
}
let mapTimer = 0;
function openMap() {
  if (!started) return;
  closePanels();
  $("map-panel").classList.add("open");
  drawWorldMap();
  clearInterval(mapTimer);
  mapTimer = setInterval(() => { if ($("map-panel").classList.contains("open")) drawWorldMap(); }, 600);
}
function toggleMap() {
  if ($("map-panel").classList.contains("open")) closePanels();
  else openMap();
}

/* ---------- 系統選單（角色／任務／道具／設定，接真實狀態） ---------- */
const MENU_TABS = ["char", "quest", "items", "settings"];
let menuTab = "char";
function renderMenu() {
  const hasLicense = !!flags.flag_f034_hunting_license_issued;
  $("page-char").innerHTML =
    `<div class="char-head"><div class="crest" aria-hidden="true"><span>34</span></div>` +
    `<div><div class="char-name">${playerId}</div>` +
    `<div class="char-sub">第 34 層・競獵之森與獸道哨站（Act IV 適正 Lv.46–50）</div></div></div>` +
    `<div class="side-label">狀態</div>` +
    `<div class="kv"><b>等級</b><span class="val">Lv.48</span></div>` +
    `<div class="kv"><b>HP</b><span class="val">${Math.ceil(playerHp)} / ${PLAYER_MAX_HP}</span></div>` +
    `<div class="menu-hp"><i style="width:${playerHp / PLAYER_MAX_HP * 100}%"></i></div>` +
    `<div class="kv"><b>所在區域</b><span class="val">${zoneState === "field" ? "獸道野外・圈外" : "哨站鎮安全區・圈內"}</span></div>` +
    `<div class="kv"><b>獵照</b>${hasLicense ? '<span class="pill on">已核發</span>' : '<span class="pill off">未領取</span>'}</div>` +
    `<div class="kv"><b>驅獸哨</b>${hasLicense ? '<span class="pill on">持有</span>' : '<span class="pill off">未持有</span>'}</div>` +
    (hasLicense ? "" : `<p class="map-note">找獵場監哈洛・芬恩（告示板附近）領取第一張獵照與驅獸哨。</p>`);
  $("page-quest").innerHTML =
    `<div class="side-label">主線</div>` +
    `<div class="quest-row"><div class="q-head"><b>《獵權與獸道》第一幕</b>` +
    (hasLicense ? '<span class="pill amber">進行中</span>' : '<span class="pill on">可接取</span>') + `</div>` +
    `<p>${hasLicense
      ? "已領獵照與驅獸哨。到告示板結算一次生態，或去聽聽米拉、塞西、圖克、凜的說法（C 區帳目異常）。"
      : "前往獵場告示板，找哈洛・芬恩領取獵照與驅獸哨，選定你的狩獵路線。"}</p></div>` +
    `<div class="side-label">支線</div>` +
    (() => {
      const cubState = flags.flag_f034_cub_reported ? ["已完成", "on",
          "救下的幼獸已交由凜・錄收容，養好後野放回 C 區溪谷。凜記下了你的名字。"]
        : flags.flag_f034_cub_saved ? ["進行中", "amber",
          "已在 C 區溪谷救下幼獸（flag_f034_cub_saved）。把牠帶回哨站鎮，交給凜・錄。"]
        : flags.flag_f034_cub_left ? ["已抉擇", "off",
          "你把受傷幼獸留在了 C 區溪谷（flag_f034_cub_left），讓獸道自己決定。"]
        : ["可探索", "on", "C 區溪谷溪邊有受傷幼獸的嗚咽。救或不救，處置抉擇會決定凜信不信你。"];
      return `<div class="quest-row side"><div class="q-head"><b>《幼獸》</b>` +
        `<span class="pill ${cubState[1]}">${cubState[0]}</span></div><p>${cubState[2]}</p></div>`;
    })() +
    [["《秤上的手》", "秤重所的帳目與走私洗白——證據鏈的起點。"],
     ["《夜哨》", "聽聲辨位的夜間守哨，命令與判斷的拉扯。"],
     ["《情報的價格》", "競標情報能買，但競標所的信用買不到。"]]
      .map(([t, d]) => `<div class="quest-row side"><div class="q-head"><b>${t}</b>` +
        `<span class="pill off">未接取</span></div><p>${d}</p></div>`).join("");
  $("page-items").innerHTML =
    `<div class="side-label">持有道具</div>` +
    `<div class="item-row${hasLicense ? "" : " locked"}"><div class="item-ico">照</div><div>` +
    `<div class="q-head"><b>獵照</b>${hasLicense ? '<span class="pill on">持有</span>' : '<span class="pill off">未持有</span>'}</div>` +
    `<p>系統印記：擊殺當下寫入獵區與獵權類別，走私品全塔標記、NPC 拒收。由哈洛核發。</p></div></div>` +
    `<div class="item-row${hasLicense ? "" : " locked"}"><div class="item-ico">哨</div><div>` +
    `<div class="q-head"><b>驅獸哨</b>${hasLicense ? '<span class="pill on">持有</span>' : '<span class="pill off">未持有</span>'}</div>` +
    `<p>吹哨引怪有冷卻，獸群會適應哨音的音高與節奏——省著用。每人一支、不可交易。</p></div></div>` +
    `<div class="side-label">武器（非使用時斜背後背，攻擊自動拔劍，約 3 秒無攻擊收回）</div>` +
    WEAPONS.map((w, i) =>
      `<div class="item-row"><div class="item-ico">劍</div><div>` +
      `<div class="q-head"><b>${w.name}</b>` +
      (i === weaponIdx ? '<span class="pill on">裝備中</span>' : `<button type="button" class="equip-btn" data-weapon="${i}">裝備</button>`) +
      `</div><p>劍技《${w.skill}》・傷害 ${w.dmg[0]}–${w.dmg[1]}・冷卻 ${w.cd}s・射程 ${w.reach}m</p></div></div>`).join("") +
    `<div class="side-label">背包（圖克工坊訂製用）</div>` +
    `<div class="kv"><b>Col</b><span class="val">${invCount("col").toLocaleString()}</span></div>` +
    Object.entries(MATERIALS).map(([id, m]) =>
      `<div class="kv"><b>${m.name}</b><span class="val">× ${invCount(id)}</span></div>`).join("") +
    (forgeGear().length
      ? `<div class="side-label">訂製防具（圖克・皮）</div>` + forgeGear().map(g =>
          `<div class="item-row"><div class="item-ico">甲</div><div><div class="q-head"><b>${ARMOR_DEFS[g.base].name}${g.level ? " +" + g.level : ""}</b>` +
          `<span class="pill ${g.broken ? "off" : "on"}">${g.broken ? "損壞" : "耐久 " + Math.ceil(g.durability) + "/" + g.maxDurability}</span></div>` +
          `<p>防禦 ${ARMOR_DEFS[g.base].def + g.level * 6}・${g.uid}・工坊可強化/修理</p></div></div>`).join("")
      : `<p class="map-note">尚無訂製防具——去皮革工坊找圖克（地圖西南側工坊地標旁按 E）。</p>`) +
    `<div class="side-label">素材圖鑑（Act IV）</div>` +
    [["高地秘銀", "銀", "D 區岩脊礦脈與獵獲皆可得，鍛造高階武器的基底。"],
     ["地龍鱗片", "鱗", "岩脊地龍的鱗，防具與投擲刃的韌性來源。"],
     ["古森琥珀樹脂", "珀", "E 區邊緣古森的樹脂，採集計入獵壓，須有許可。"]]
      .map(([t, ico, d]) => `<div class="item-row"><div class="item-ico">${ico}</div><div>` +
        `<div class="q-head"><b>${t}</b><span class="pill amber">圖鑑</span></div><p>${d}</p></div></div>`).join("");
  document.querySelectorAll(".equip-btn").forEach(b =>
    b.onclick = () => equipWeapon(Number(b.dataset.weapon)));
  document.querySelectorAll("#quality-seg button").forEach(b =>
    b.classList.toggle("active", b.dataset.quality === qualityMode));
  $("menu-music-btn").textContent = $("music-btn").textContent;
}
function showMenuTab(tab) {
  menuTab = tab;
  document.querySelectorAll(".menu-tabs button").forEach(b =>
    b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".menu-page").forEach(p =>
    p.classList.toggle("active", p.id === "page-" + tab));
  renderMenu();
}
function openMenu(tab = menuTab) {
  if (!started) return;
  closePanels();
  $("menu-panel").classList.add("open");
  showMenuTab(tab);
}
function toggleMenu() {
  if ($("menu-panel").classList.contains("open")) closePanels();
  else openMenu();
}
document.querySelectorAll(".menu-tabs button").forEach(b =>
  b.onclick = () => showMenuTab(b.dataset.tab));
document.querySelectorAll("#quality-seg button").forEach(b => b.onclick = () => {
  qualityMode = b.dataset.quality;
  $("quality").value = qualityMode;
  if (qualityMode !== "auto") applyQuality(qualityMode);
  else applyQuality("high");
  renderMenu();
});
$("menu-music-btn").onclick = async () => { await $("music-btn").onclick(); renderMenu(); };
$("menu-sfx-btn").onclick = () => {
  const m = sfxBank.setMuted(!sfxBank.muted);
  $("menu-sfx-btn").textContent = m ? "🔇 音效：關" : "🔊 音效：開";
  if (!m) sfxBank.play("confirm", { gain: 0.5 });
};
$("menu-flicker-btn").onclick = () => {
  reduceFlicker = !reduceFlicker;
  $("menu-flicker-btn").textContent = "減少閃爍：" + (reduceFlicker ? "開" : "自動");
  if (sharedSky) sharedSky.setReduceFlicker(reduceFlicker ? true : "auto");
};
$("map-btn").onclick = toggleMap;
$("menu-btn").onclick = toggleMenu;
document.querySelector(".minimap-wrap").addEventListener("click", toggleMap);


/* ---------- 武器系統＋傳送系統（參考第一層：attackProg 揮砍節奏、skillLight 光軌意象、
   teleportTo 落點表；本層以程序武器＋自製光弧落地，不複製第一層程式） ---------- */
const WEAPONS = [
  { id: "sword", name: "獵手單手劍", skill: "水平斬", color: 0x7dd3fc, dmg: [820, 1180], cd: 0.46, reach: 3.4 },
  { id: "rapier", name: "溪谷細劍", skill: "直線突刺", color: 0xf0abfc, dmg: [640, 940], cd: 0.34, reach: 3.7 },
  { id: "katana", name: "岩脊打刀", skill: "袈裟斬", color: 0xfbbf24, dmg: [980, 1420], cd: 0.58, reach: 3.5 }
];
let weaponIdx = 0, attackCdUntil = 0, swingStart = -9;
/* 武器背負狀態機（層主要求）：非使用狀態常駐斜背後背（劍柄朝右肩上、刀身貼背斜放），
   攻擊自動拔到右手，揮完約 3 秒無攻擊平滑收回後背；切換武器先背後、攻擊才拔。
   weaponBlend 0=後背、1=右手，拔劍 0.22s / 收劍 0.45s smoothstep 過渡，不瞬移。 */
let weaponMode = "back"; // back|draw|hand|sheath
let weaponBlend = 0, weaponTransFrom = 0, weaponTransStart = 0, weaponTransDur = 1;
let lastAttackAt = -99999;
function setWeaponMode(mode, now, dur) {
  weaponMode = mode;
  weaponTransFrom = weaponBlend;
  weaponTransStart = now;
  weaponTransDur = Math.max(1, dur);
}
const weaponGroup = new THREE.Group(); scene.add(weaponGroup);
const weaponMeshes = WEAPONS.map(w => {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xd7dde6, roughness: 0.28, metalness: 0.85 });
  const gripM = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 });
  const guardM = new THREE.MeshStandardMaterial({ color: w.color, roughness: 0.4, metalness: 0.5,
    emissive: w.color, emissiveIntensity: 0.25 });
  const bladeLen = w.id === "rapier" ? 1.05 : 0.92;
  const blade = new THREE.Mesh(
    w.id === "rapier" ? new THREE.CylinderGeometry(0.008, 0.02, bladeLen, 8)
                      : new THREE.BoxGeometry(w.id === "katana" ? 0.035 : 0.055, bladeLen, 0.012), steel);
  blade.position.y = bladeLen / 2 + 0.16;
  if (w.id === "katana") blade.rotation.z = 0.06;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(w.id === "rapier" ? 0.012 : 0.03, 0.14, 6), steel);
  tip.position.y = bladeLen + 0.23;
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 14), guardM);
  guard.position.y = 0.15;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.24, 10), gripM);
  grip.position.y = 0.02;
  g.add(blade, tip, guard, grip);
  g.visible = false;
  weaponGroup.add(g);
  return g;
});
weaponMeshes[0].visible = true;
// 劍技光弧（自製：環形扇面 additive，揮砍時亮起衰減）
const slashArc = new THREE.Mesh(
  new THREE.RingGeometry(1.1, 2.9, 28, 1, -0.5, 1.9),
  new THREE.MeshBasicMaterial({ color: WEAPONS[0].color, transparent: true, opacity: 0,
    side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
slashArc.rotation.order = "YXZ"; slashArc.renderOrder = 6;
scene.add(slashArc);
// 練習木樁（廣場東側訓練角＋北門外各一；命中浮字、HP 歸零重生）
const dummies = [];
function makeDummy(x, z, label) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.95 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.9, 10), wood);
  post.position.y = 0.95; post.castShadow = true;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.13, 0.13), wood);
  cross.position.y = 1.45;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xd9c49a, roughness: 1 }));
  head.position.y = 1.95;
  const target = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.06, 18),
    new THREE.MeshStandardMaterial({ color: 0xb03a2e, roughness: 0.8 }));
  target.rotation.x = Math.PI / 2; target.position.set(0, 1.35, 0.22);
  g.add(post, cross, head, target);
  scene.add(g);
  const d = { group: g, x, z, label, hp: 6000, maxHp: 6000, shake: 0 };
  dummies.push(d); return d;
}
makeDummy(20, 30, "訓練木樁"); makeDummy(24.5, 33, "訓練木樁"); makeDummy(9, -188, "北門外木樁") // 走廊淨通道外;
const floaters = [];
function damageFloater(x, y, z, text, color = "#ffd166") {
  const c = document.createElement("canvas"); c.width = 256; c.height = 96;
  const g = c.getContext("2d");
  g.font = "800 52px 'Noto Sans TC',sans-serif"; g.textAlign = "center";
  g.shadowColor = "rgba(0,0,0,.85)"; g.shadowBlur = 8;
  g.fillStyle = color; g.fillText(text, 128, 62);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.4, 0.9, 1); sp.position.set(x, y, z); sp.renderOrder = 8;
  scene.add(sp);
  floaters.push({ sp, born: performance.now() });
}
let _sfxCtx = null;
function sfx(freqA, freqB, dur = 0.16, gain = 0.05) {
  try {
    _sfxCtx = _sfxCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = _sfxCtx.createOscillator(), gn = _sfxCtx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freqA, _sfxCtx.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freqB), _sfxCtx.currentTime + dur);
    gn.gain.setValueAtTime(gain, _sfxCtx.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.0001, _sfxCtx.currentTime + dur);
    o.connect(gn).connect(_sfxCtx.destination);
    o.start(); o.stop(_sfxCtx.currentTime + dur);
  } catch (_) {}
}
function equipWeapon(idx, announce = true) {
  weaponIdx = ((idx % WEAPONS.length) + WEAPONS.length) % WEAPONS.length;
  weaponMeshes.forEach((m, i) => m.visible = i === weaponIdx);
  weaponMode = "back"; weaponBlend = 0; // 切換後先斜背後背，攻擊才拔
  slashArc.material.color.set(WEAPONS[weaponIdx].color);
  if (announce) { toast(`裝備：${WEAPONS[weaponIdx].name}（劍技《${WEAPONS[weaponIdx].skill}》）`);
    if (!sfxBank.play("confirm", { gain: 0.5 })) sfx(660, 990, 0.12, 0.04); }
  if ($("menu-panel").classList.contains("open")) renderMenu();
  return WEAPONS[weaponIdx];
}
function attack() {
  if (!started || document.querySelector(".panel.open, .overlay-panel.open")) return null;
  const now = performance.now();
  const w = WEAPONS[weaponIdx];
  if (now < attackCdUntil) return null;
  attackCdUntil = now + w.cd * 1000;
  swingStart = now;
  lastAttackAt = now;
  if (weaponBlend < 1) setWeaponMode("draw", now, 220); // 攻擊自動拔劍到右手
  if (!sfxBank.play(w.id === "rapier" ? "thrust" : "slash", { gain: 0.55 })) sfx(1400, 300, 0.14, 0.035);
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  let hit = null, hitDist = 1e9;
  for (const d of dummies) {
    const dx = d.x - player.pos.x, dz = d.z - player.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < w.reach && dist < hitDist &&
        (dx * fx + dz * fz) / Math.max(0.001, dist) > 0.3) { hit = d; hitDist = dist; }
  }
  const monster = field ? field.nearestMonster(player.pos.x, player.pos.z, w.reach, fx, fz) : null;
  const monsterDist = monster
    ? Math.hypot(monster.pos.x - player.pos.x, monster.pos.z - player.pos.z) : 1e9;
  let dmg = 0;
  if (monster && monsterDist <= hitDist) {
    dmg = Math.round(w.dmg[0] + Math.random() * (w.dmg[1] - w.dmg[0]));
    const res = field.hitMonster(monster, dmg, player.pos.x, player.pos.z);
    if (!sfxBank.play("hit", { gain: 0.6 })) sfx(220, 90, 0.12, 0.06);
    return { weapon: w.id, hit: monster.spec.name, dmg, dummyHp: null,
      monster: monster.kind, monsterZone: monster.zone, monsterHp: res.hp, killed: res.killed };
  }
  if (hit) {
    dmg = Math.round(w.dmg[0] + Math.random() * (w.dmg[1] - w.dmg[0]));
    hit.hp -= dmg; hit.shake = 1;
    damageFloater(hit.x, 2.6, hit.z, String(dmg));
    if (!sfxBank.play("hit", { gain: 0.6 })) sfx(220, 90, 0.12, 0.06);
    if (hit.hp <= 0) {
      damageFloater(hit.x, 3.3, hit.z, "擊破！", "#7fd95e");
      toast(`${hit.label}被擊破，木樁重新立起（HP ${hit.maxHp}）`);
      hit.hp = hit.maxHp;
    }
  }
  return { weapon: w.id, hit: hit ? hit.label : null, dmg, dummyHp: hit ? hit.hp : null };
}
function updateWeapons(now) {
  const w = WEAPONS[weaponIdx];
  const p = Math.min(1, (now - swingStart) / 320); // 第一層 attackProg 0.32s 揮砍節奏
  const swinging = now - swingStart < 340;
  // 背負狀態機過渡（smoothstep 平滑，不瞬移跳變）
  const smooth = t => t * t * (3 - 2 * t);
  if (weaponMode === "draw") {
    const t = Math.min(1, (now - weaponTransStart) / weaponTransDur);
    weaponBlend = weaponTransFrom + (1 - weaponTransFrom) * smooth(t);
    if (t >= 1) { weaponBlend = 1; weaponMode = "hand"; }
  } else if (weaponMode === "hand" && now - lastAttackAt > 3000) {
    setWeaponMode("sheath", now, 450); // 揮完約 3 秒無攻擊自動收回後背
  } else if (weaponMode === "sheath") {
    const t = Math.min(1, (now - weaponTransStart) / weaponTransDur);
    weaponBlend = weaponTransFrom * (1 - smooth(t));
    if (t >= 1) { weaponBlend = 0; weaponMode = "back"; }
  }
  const k = weaponBlend;
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  const rx = -fz, rz = fx; // 右手側（面向北時為東）
  const moving = player.speed > 0.05;
  const wp = player.walkPhase;
  const swayLat = moving ? Math.sin(wp) * 0.045 : Math.sin(now / 1100) * 0.008;
  const swayFwd = moving ? Math.cos(wp) * 0.055 : 0;
  const bobY = moving ? Math.abs(Math.sin(wp)) * 0.055 : Math.sin(now / 900) * 0.012;
  // 右手姿勢：握柄錨定右手（側 0.30m、高 0.88m、微前 0.06m）＋步態晃動（照舊）
  const handLat = 0.30 + swayLat, handFwd = 0.06 + swayFwd, handH = 0.88 + bobY;
  // 後背姿勢：握柄在右肩上（側 +0.20m、高 1.48m、背後 -0.27m），隨身體步態微 bob
  const backLat = 0.23 + (moving ? Math.sin(wp) * 0.012 : 0);
  const backFwd = -0.33, backH = 1.48 + bobY * 0.7;
  const lat = backLat + (handLat - backLat) * k;
  const fwd = backFwd + (handFwd - backFwd) * k;
  const hgt = backH + (handH - backH) * k;
  weaponGroup.position.set(player.pos.x + rx * lat + fx * fwd, hgt + player.pos.y,
    player.pos.z + rz * lat + fz * fwd);
  weaponGroup.rotation.set(0, player.yaw, 0, "YXZ");
  const m = weaponMeshes[weaponIdx];
  let handRot;
  if (swinging) { // 繞握柄旋轉揮砍，行走/跳躍中亦可（不鎖移動）
    const e = 1 - Math.pow(1 - p, 2);
    handRot = [-2.1 + e * 2.9, 0, 0.9 - e * 1.7];
  } else {
    handRot = [0.5 + (moving ? Math.cos(wp) * 0.16 : Math.sin(now / 1100) * 0.03), 0,
      0.35 + (moving ? Math.sin(wp) * 0.10 : 0)]; // 垂手持劍＋步態擺動
  }
  // 後背斜背：刀身貼背由右肩斜向左髖（group yaw 使 local x 與世界右向相反，
  // rotation.z≈-2.52 使 +y 刀身在世界座標指向左下；截圖實測校正）
  const backRot = [-0.14 + (moving ? Math.cos(wp) * 0.03 : 0), -0.18, -2.52];
  m.rotation.set(
    backRot[0] + (handRot[0] - backRot[0]) * k,
    backRot[1] + (handRot[1] - backRot[1]) * k,
    backRot[2] + (handRot[2] - backRot[2]) * k);
  slashArc.position.set(player.pos.x + fx * 0.6, 1.25 + player.pos.y, player.pos.z + fz * 0.6);
  slashArc.rotation.set(-1.05, player.yaw, swinging ? (1 - p) * 1.7 - 0.85 : 0);
  slashArc.material.opacity = swinging ? Math.sin(p * Math.PI) * 0.75 : 0;
  for (const d of dummies) {
    if (d.shake > 0) {
      d.shake = Math.max(0, d.shake - 0.06);
      d.group.rotation.z = Math.sin(now / 28) * 0.09 * d.shake;
    } else d.group.rotation.z = 0;
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i], age = (now - f.born) / 1100;
    if (age >= 1) { scene.remove(f.sp); f.sp.material.map.dispose(); f.sp.material.dispose(); floaters.splice(i, 1); }
    else { f.sp.position.y += 0.016; f.sp.material.opacity = 1 - age * age; }
  }
}
// pointerdown 即觸發（不用 click）：搖桿按住行走時另一指點攻擊立即揮砍，邊走邊砍
for (const [id, fn] of [["attack-btn", () => attack()], ["weapon-btn", () => equipWeapon(weaponIdx + 1)],
    ["jump-btn", () => jump()]]) {
  $(id).addEventListener("pointerdown", e => { e.preventDefault(); fn(); });
}

/* 傳送系統：落點表（第一層 teleportTo 做法）；第二期獵區落點移入各區場景內，
   獸王巢穴保留第三期標示 */
const TELEPORT_SPOTS = [
  { id: "plaza", name: "哨站鎮・轉移門廣場", sub: "安全區中心", x: 0, z: 14, yaw: Math.PI },
  { id: "gateN", name: "北門（B 區・獸道草原）", sub: "城牆內側", x: 0, z: -160, yaw: Math.PI },
  { id: "gateNW", name: "西北門（A 區・疏林）", sub: "城牆內側", x: -113, z: -113, yaw: Math.PI * 0.75 },
  { id: "gateSW", name: "西南門（D 區・岩脊）", sub: "城牆內側", x: -113, z: 113, yaw: Math.PI * 0.25 },
  { id: "zoneA", name: "A 區・疏林（松林）", sub: "獵區內落點・Lv.46–47・獸道守望會", zone: "A", x: -165, z: -158, yaw: -2.332 },
  { id: "zoneB", name: "B 區・獸道草原", sub: "獵區內落點・Lv.46–48・獸道攻略團", zone: "B", x: 0, z: -228, yaw: Math.PI },
  { id: "zoneC", name: "C 區・溪谷", sub: "獵區內落點・Lv.47–49・銀背水鹿棲地", zone: "C", x: 165, z: -158, yaw: 2.332 },
  { id: "zoneD", name: "D 區・岩脊", sub: "獵區內落點・Lv.48–50・秘銀礦脈", zone: "D", x: -161, z: 161, yaw: -0.785 },
  { id: "zoneE", name: "E 區・古森邊緣（禁獵）", sub: "獵區內落點・Lv.49–50・禁獵緩衝帶", zone: "E", x: 64, z: 219, yaw: 0.284 },
  { id: "lair", name: "獸王巢穴前", sub: "城外落點（巢穴場景第三期）", x: 0, z: 190, yaw: 0 }
];
function openTeleport() {
  const wrap = $("teleport-choices");
  wrap.innerHTML = "";
  for (const spot of TELEPORT_SPOTS) {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `${spot.name}<small>${spot.sub}</small>`;
    b.onclick = () => teleportToSpot(spot.id);
    wrap.appendChild(b);
  }
  const close = document.createElement("button");
  close.type = "button"; close.className = "ghost"; close.textContent = "離開";
  close.onclick = closePanels;
  wrap.appendChild(close);
  closePanels();
  $("teleport-panel").classList.add("open");
}
function teleportToSpot(id) {
  const spot = TELEPORT_SPOTS.find(s => s.id === id);
  if (!spot) return null;
  closePanels();
  const flash = $("teleport-flash");
  flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go");
  if (!sfxBank.play("teleport", { gain: 0.7 })) {
    sfx(523, 1568, 0.5, 0.05);
    setTimeout(() => sfx(784, 2093, 0.45, 0.04), 140);
  }
  player.pos.set(spot.x, groundHeightAt(spot.x, spot.z), spot.z); player.vy = 0; player.grounded = true;
  player.yaw = spot.yaw;
  camYaw = spot.yaw + Math.PI;
  if (spot.zone && field) field.maybeLoadGlbs(); // 進獵區延遲載入魔物 GLB
  if (!spot.zone) showZoneBanner(spot.name, "TELEPORT ／ 第 34 層");
  // 獵區落點由主迴圈獵區判定顯示區名/指數橫幅
  return { id: spot.id, x: spot.x, z: spot.z };
}

/* ---------- 共用模組接入：鍛造 S20（圖克工坊）＋ Shared Sky v0.3 ＋ SoundForge ----------
   鍛造：docs/shared/forge/forge.js createForge（純邏輯無 UI，UI 本層自建）
   天空：docs/shared/sky/sky-render.js AincradSky + sky-core AincradClock（JST 同步）
   音效：sfx.js 薄 bank 引用 floor-001 global SoundForge ogg（CC BY-SA 4.0）
   reduce_glb（S23）為 Blender 離線工具、非 runtime，本層零二進位不適用（見 PR 說明）。 */

/* 背包（鍛造 inventory 轉接層；Col 為可堆疊物品 col） */
const MATERIALS = {
  leather: { name: "獸皮革", price: 180 },
  "earth-dragon-scale": { name: "地龍鱗片", price: 1150 },   // economy.md 收購帶 900–1,400 中值
  "highland-mithril": { name: "高地秘銀", price: 2200 },      // 1,800–2,600 中值
  "ancient-amber-resin": { name: "古森琥珀樹脂", price: 1500 } // 1,200–1,800 中值
};
const inventory = { col: 5000, leather: 6, "earth-dragon-scale": 2, "highland-mithril": 1, "ancient-amber-resin": 1 };
function invCount(id) { return inventory[id] || 0; }
const invAdapter = {
  count: id => invCount(id),
  add(id, n) { inventory[id] = invCount(id) + n; return true; },
  remove(id, n) { if (invCount(id) < n) return false; inventory[id] -= n; return true; }
};
const ARMOR_DEFS = {
  "f34-hunter-leather": { name: "獵手皮甲", def: 42 },
  "f34-scale-weave": { name: "鱗紋獵甲", def: 68 },
  "f34-mithril-scale": { name: "秘銀鑲鱗甲", def: 96 }
};
const FORGE_RECIPES = [
  { id: "tuke-hunter-leather", name: "獵手皮甲", fee: 600, def: 42,
    inputs: { leather: 3, "earth-dragon-scale": 1 },
    output: { equipment: { base: "f34-hunter-leather", maxDurability: 120 } },
    desc: "獸皮革鞣製＋鱗片護心，散人入門甲。" },
  { id: "tuke-scale-weave", name: "鱗紋獵甲", fee: 1200, def: 68,
    inputs: { leather: 3, "earth-dragon-scale": 2, "ancient-amber-resin": 1 },
    output: { equipment: { base: "f34-scale-weave", maxDurability: 180 } },
    desc: "鱗片交織、樹脂封邊，獸道獵團制式。" },
  { id: "tuke-mithril-scale", name: "秘銀鑲鱗甲", fee: 2400, def: 96,
    inputs: { leather: 2, "earth-dragon-scale": 2, "highland-mithril": 1, "ancient-amber-resin": 1 },
    output: { equipment: { base: "f34-mithril-scale", maxDurability: 260 } },
    desc: "秘銀絲鑲邊的鱗甲，圖克壓箱手藝。" }
];
async function initForge() {
  if (forge) return forgeState;
  try {
    const { createForge } = await import("../../shared/forge/forge.js");
    forge = createForge({
      recipes: FORGE_RECIPES.map(({ id, inputs, fee, output }) => ({ id, inputs, fee, output })),
      inventory: invAdapter,
      rng: Math.random,
      workshopId: "f34-tuke",
      currency: "col",
      enhance: { rates: [0.9, 0.75, 0.6], cost: lv => ({ inputs: {}, fee: 400 * lv }), onFail: "keep", failWear: 4 },
      repair: { costPerPoint: 6, brokenMultiplier: 1.5 }
    });
    forgeState = "ok";
  } catch (e) {
    forgeState = "error: " + e.message;
    notice("鍛造共用模組載入失敗，工坊訂製暫停：" + e.message, true);
  }
  return forgeState;
}
function forgeGear() { return forge ? forge.list() : []; }
function craftArmor(recipeId) {
  if (!forge) return { ok: false, reason: "forge-unavailable" };
  const r = forge.craft(recipeId, { maker: "圖克・皮" });
  if (r.ok) {
    sfxBank.play("anvil", { gain: 0.7 });
    setTimeout(() => sfxBank.play("quench", { gain: 0.55 }), 450);
    setTimeout(() => sfxBank.play("pickup", { gain: 0.5 }), 900);
    toast(`訂製完成：${ARMOR_DEFS[r.equipment.base].name}（${r.uid}）`);
  } else {
    sfxBank.play("denied", { gain: 0.5 });
    toast(r.reason === "missing" ? "素材或 Col 不足——先向圖克買素材" : "訂製失敗：" + r.reason);
  }
  renderForge(); if ($("menu-panel").classList.contains("open")) renderMenu();
  return r;
}
function buyMaterial(id) {
  const m = MATERIALS[id]; if (!m) return { ok: false };
  if (invCount("col") < m.price) { sfxBank.play("denied", { gain: 0.5 }); toast("Col 不足"); return { ok: false, reason: "missing-col" }; }
  inventory.col -= m.price; inventory[id] = invCount(id) + 1;
  sfxBank.play("pickup", { gain: 0.5 });
  toast(`購入 ${m.name} ×1（${m.price.toLocaleString()} Col）`);
  renderForge();
  return { ok: true, id, count: inventory[id], col: inventory.col };
}
function enhanceArmor(uid) {
  if (!forge) return { ok: false, reason: "forge-unavailable" };
  const r = forge.enhance(uid, {});
  sfxBank.play(r.ok && r.success ? "anvil" : "denied", { gain: 0.65 });
  toast(r.ok ? (r.success ? `強化成功 +${r.level}` : "強化失敗（不降級，耐久磨損）") : "強化失敗：" + r.reason);
  renderForge(); return r;
}
function repairArmor(uid) {
  if (!forge) return { ok: false, reason: "forge-unavailable" };
  const cost = forge.repairCost(uid);
  const r = forge.repair(uid, {});
  sfxBank.play(r.ok ? "anvil" : "denied", { gain: 0.6 });
  toast(r.ok ? `修理完成（${cost} Col）` : "修理失敗：" + r.reason);
  renderForge(); return r;
}
function renderForge() {
  const wrap = $("forge-body"); if (!wrap) return;
  const invLine = `<div class="kv"><b>Col</b><span class="val">${invCount("col").toLocaleString()}</span></div>` +
    Object.entries(MATERIALS).map(([id, m]) =>
      `<div class="kv"><b>${m.name} ×${invCount(id)}</b><button type="button" class="equip-btn" data-buy="${id}">買 1（${m.price.toLocaleString()} Col）</button></div>`).join("");
  const recipes = FORGE_RECIPES.map(r => {
    const need = Object.entries(r.inputs).map(([id, n]) =>
      `${MATERIALS[id].name}×${n}${invCount(id) >= n ? "" : "（缺）"}`).join("＋");
    const can = forge && Object.entries(r.inputs).every(([id, n]) => invCount(id) >= n) && invCount("col") >= r.fee;
    return `<div class="item-row"><div class="item-ico">甲</div><div>
      <div class="q-head"><b>${r.name}</b><span class="pill amber">防禦 ${r.def}</span>
      <button type="button" class="equip-btn" data-craft="${r.id}" ${can ? "" : "disabled"}>訂製（工錢 ${r.fee.toLocaleString()} Col）</button></div>
      <p>${r.desc}<br>素材：${need}</p></div></div>`;
  }).join("");
  const gear = forgeGear().map(g =>
    `<div class="item-row"><div class="item-ico">甲</div><div>
      <div class="q-head"><b>${ARMOR_DEFS[g.base].name}${g.level ? " +" + g.level : ""}</b>
      <span class="pill ${g.broken ? "off" : "on"}">耐久 ${Math.ceil(g.durability)}/${g.maxDurability}</span>
      <button type="button" class="equip-btn" data-enhance="${g.uid}">強化</button>
      <button type="button" class="equip-btn" data-repair="${g.uid}">修理</button></div>
      <p>${g.uid}・防禦 ${ARMOR_DEFS[g.base].def + g.level * 6}</p></div></div>`).join("");
  wrap.innerHTML =
    `<p class="map-note">「皮不會說謊，秤會。素材帶獵照印記我才收——磨邊鱗別拿來。」初始背包為 demo 訂製體驗素材；素材售價依 economy.md 收購帶中值。</p>` +
    `<div class="side-label">背包／向圖克買素材</div>${invLine}` +
    `<div class="side-label">訂製防具</div>${recipes}` +
    (gear ? `<div class="side-label">已訂製（強化成功率 90/75/60%，失敗不降級）</div>${gear}` : "");
  wrap.querySelectorAll("[data-buy]").forEach(b => b.onclick = () => buyMaterial(b.dataset.buy));
  wrap.querySelectorAll("[data-craft]").forEach(b => b.onclick = () => craftArmor(b.dataset.craft));
  wrap.querySelectorAll("[data-enhance]").forEach(b => b.onclick = () => enhanceArmor(b.dataset.enhance));
  wrap.querySelectorAll("[data-repair]").forEach(b => b.onclick = () => repairArmor(b.dataset.repair));
}
async function openForge() {
  await initForge();
  closePanels(); renderForge();
  $("forge-panel").classList.add("open");
  sfxBank.play("swipe", { gain: 0.45 });
}

/* ---------- 第二期獵區初始化（field.js） ----------
   擊殺→獵壓累積進 ecology.kills（告示板結算反映）＋掉落素材進背包；
   E 禁獵區擊殺警告、無掉落、聲望懲罰提示；魔物反擊扣玩家 HP（安全區不追入）。 */
function onMonsterKilled(m) {
  if (m.zone === "E") {
    flags.flag_f034_e_nohunt_violations = (flags.flag_f034_e_nohunt_violations || 0) + 1;
    toast(`⚠ E 區禁獵：擊殺${m.spec.name}無經驗、無掉落——獵照印記已記錄，聲望受損（違規 ${flags.flag_f034_e_nohunt_violations} 次）`, 5600);
    if (!sfxBank.play("denied", { gain: 0.55 })) sfx(220, 110, 0.25, 0.05);
    return;
  }
  ecology.kills[m.zone] += m.spec.weight;
  let dropId = "leather", dropN = 1;
  const roll = Math.random();
  if (m.zone === "D" && roll < 0.2) dropId = "highland-mithril";
  else if (m.zone === "D" && roll < 0.62) dropId = "earth-dragon-scale";
  else if (m.kind === "wolf" && roll < 0.32) dropId = "earth-dragon-scale";
  else if (m.kind === "flytrap" && roll < 0.38) dropId = "ancient-amber-resin";
  else if (m.kind === "boar" && roll < 0.3) dropN = 2;
  inventory[dropId] = invCount(dropId) + dropN;
  toast(`擊破${m.spec.name}：${MATERIALS[dropId].name} ×${dropN} 入背包・${m.zone} 區獵壓 +${m.spec.weight}（告示板結算反映）`, 4600);
  if (!sfxBank.play("pickup", { gain: 0.5 })) sfx(880, 1320, 0.14, 0.04);
  syncEcologyUI();
}
function onPlayerHit(dmg, m) {
  if (!started || document.querySelector(".panel.open, .overlay-panel.open")) return;
  setPlayerHp(playerHp - dmg);
  damageFloater(player.pos.x, 2.5, player.pos.z, "-" + dmg, "#ff8a7a");
  if (!sfxBank.play("hit", { gain: 0.5 })) sfx(160, 70, 0.16, 0.06);
  if (playerHp <= 0) {
    toast("HP 歸零——轉移門緊急回收回哨站鎮廣場（demo 不設死亡懲罰）", 5600);
    player.pos.set(0, 0, 14); player.vy = 0; player.grounded = true;
    setPlayerHp(PLAYER_MAX_HP / 2);
    if (field) for (const mon of field.monsters) mon.aggro = false;
    showZoneBanner("哨站鎮・安全區", "INNER AREA ／ 緊急回收");
  }
}
field = buildField(THREE, scene, {
  ecology, player, flags,
  colliders: town.colliders, gates: CITY_GATES, fenceR: FENCE_R,
  shelterPos: { x: LANDMARKS.record.x + 7, z: LANDMARKS.record.z + 5 },
  toast, notice,
  floater: damageFloater,
  onKill: onMonsterKilled,
  onPlayerHit,
  loadSharedModel,
  getQualityMode: () => qualityMode,
  getQualityLevel: () => qualityLevel
});
field.setQuality(qualityLevel);

/* 地面材質判定（腳步聲）：與地板分區同步——石板（廣場/環街/放射路/城門路至
   城外銜接段 r200）/木板（市場・工坊・秤重所棧道）/土路落葉（巷弄・獸道・
   A 松針落葉土・C 溪谷濕泥・E 古森苔蘚落葉）/草地（B 草原）/碎石（D 岩脊）。
   音檔只引用 sfx.js 既有 SoundForge 四材質（stone/wood/grass/mud-leaf）。 */
function surfaceAt(x, z) {
  const r = Math.hypot(x, z);
  for (const k of ["market", "workshop", "scale"]) {
    const lm = LANDMARKS[k];
    if (Math.hypot(x - lm.x, z - lm.z) < 13) return "wood";
  }
  const gateLat = Math.min(...CITY_GATES.map(g =>
    Math.abs(-x * Math.sin(g.ang) + z * Math.cos(g.ang))));
  const onGateRoad = CITY_GATES.some(g =>
    Math.abs(-x * Math.sin(g.ang) + z * Math.cos(g.ang)) < 4.8 &&
    x * Math.cos(g.ang) + z * Math.sin(g.ang) > 19);
  if (onGateRoad && r < 200) return "stone"; // 城門大道＋門外石板銜接段
  if (r > FENCE_R + 4) { // 城外獵區：獸道踏實面土路，其餘依區地面材質
    if (gateLat < 5.6) return "mud-leaf"; // 三門主獸道（泥土車轍）
    const zn = field ? field.zoneAt(x, z) : null;
    if (zn && (zn.id === "C" || zn.id === "E")) {
      const a = Math.atan2(z, x);
      let d = Math.abs(a - zn.ang); if (d > Math.PI) d = Math.PI * 2 - d;
      if (d * r < 3.6 && r < 302) return "mud-leaf"; // C/E 支道
    }
    if (zn && zn.id === "D") return "stone";    // 岩脊碎石
    if (zn && zn.id === "A") return "mud-leaf"; // 疏林松針落葉土
    if (zn && zn.id === "C") return "mud-leaf"; // 溪谷濕泥礁石灘
    if (zn && zn.id === "E") return "mud-leaf"; // 古森苔蘚落葉
    return "grass"; // B 草原花草斑
  }
  if (r < 23) return "stone"; // 廣場石板圓盤
  if ([57, 87, 117, 144].some(rr => Math.abs(r - rr) < 3.9)) return "stone"; // 環形街道
  const segDist = (ax, az, bx, bz) => {
    const vx = bx - ax, vz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
    return Math.hypot(x - (ax + vx * t), z - (az + vz * t));
  };
  for (const k of ["auction", "inn", "office", "market", "record", "board"]) {
    const lm = LANDMARKS[k];
    if (segDist(0, 0, lm.x, lm.z) < 3.4) return "stone"; // 放射主路石板
  }
  return "mud-leaf"; // 巷弄土路/街區夯土
}

/* Shared Sky v0.3：JST 同步天空＋上層天幕投影＋夜間補光下限（保證可玩）
   preset inline（floor 34，天幕高由 dome-heights 表自動取 340m）；
   實體上層底盤（town disc y=150）保留為第 35 層底面，天幕投影在其外圈。 */
const SKY_PRESET_034 = {
  id: "floor-034", floor: 34, name: { zh: "競獵之森與獸道哨站", en: "Hunting Grounds of the Beast Roads" },
  dome: { edgeFeatherM: 300, seams: 0 },
  atmosphere: { turbidity: 1.05, rayleigh: 1.0, exposure: 1.03 },
  fog: { density: 0.0011, horizonHaze: 0.34 },
  clouds: { coverage: 0.32, density: 0.8, speed: 1.0, altitudeM: 1700, windDeg: 70 },
  stars: { brightness: 1.3, milkyWay: 1.35 },
  moon: { glow: 1.1 }
};
/* 警戒六角穹頂（本地 overlay，仿 floor-001：生態崩落 assault 時開啟） */
let warningDome = null;
function buildWarningDome() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0.16 } },
    vertexShader: `varying vec3 vP; void main(){ vP = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vP; uniform float uTime; uniform float uAlpha;
      float hexEdge(vec2 p){ p = abs(p);
        return max(dot(p, vec2(0.8660254, 0.5)), p.y); }
      void main(){
        vec3 d = normalize(vP);
        vec2 uv = vec2(atan(d.z, d.x) * 14.0, d.y * 22.0);
        vec2 g = vec2(uv.x + uv.y * 0.5, uv.y);
        vec2 id = floor(g); vec2 f = fract(g) - 0.5;
        float e = hexEdge(f);
        float line = smoothstep(0.46, 0.5, e);
        float pulse = 0.75 + 0.25 * sin(uTime * 2.4);
        gl_FragColor = vec4(vec3(1.0, 0.16, 0.2), line * uAlpha * pulse);
      }`
  });
  warningDome = new THREE.Mesh(new THREE.SphereGeometry(760, 40, 24), mat);
  warningDome.renderOrder = -5; warningDome.visible = false;
  scene.add(warningDome);
}
async function initSharedSky() {
  if (sharedSky || skyState === "loading") return skyState;
  skyState = "loading";
  try {
    const [{ AincradClock }, { AincradSky, loadSkyData }] = await Promise.all([
      import("../../shared/sky/sky-core.js"),
      import("../../shared/sky/sky-render.js")
    ]);
    skyClock = new AincradClock();
    const hourParam = params.get("skyHour");
    if (hourParam !== null) { skyClock.setHours(Number(hourParam)); skyClock.setSpeed(0); }
    loadSkyData().catch(() => {}); // 星表/蝕表/層高非同步補齊，不擋建天空
    sharedSky = new AincradSky({
      renderer, scene, camera, preset: SKY_PRESET_034,
      quality: { high: "high", medium: "low", low: "minimal" }[qualityLevel],
      starMode: "aincrad", reduceFlicker: reduceFlicker ? true : "auto"
    });
    scene.fog = new THREE.FogExp2(0xb4cdd6, SKY_PRESET_034.fog.density); // applyLighting 只支援 FogExp2 密度
    if (town.legacySky) town.legacySky.visible = false;
    scene.background = null;
    buildWarningDome();
    skyState = "ok";
    updateSharedSky(0.016, true);
    notice("Shared Sky 已接入（JST 同步天空）");
  } catch (e) {
    skyState = "error: " + e.message;
    notice("Shared Sky 載入失敗，保留本地晨光天空：" + e.message, true);
  }
  return skyState;
}
let _lastKeyDir = null;
function updateSharedSky(dt, force = false) {
  if (!sharedSky || !skyClock) return;
  const ms = skyClock.tick(dt);
  sharedSky.update(ms, dt, { previewSpeed: skyClock.following ? 1 : Math.max(1, skyClock.speed) });
  if (force) sharedSky.refreshLighting();
  sharedSky.applyLighting({ sun: town.sun, hemi: town.hemi, fog: scene.fog, scene, distance: 260 });
  const L = sharedSky.lighting || {};
  const night = L.night ?? 0;
  // 夜間能見度下限（仿 floor-001 補光）：燈火強化＋hemi 下限＋曝光微升，保證可玩
  town.hemi.intensity = Math.max(town.hemi.intensity, 0.42);
  town.setNightFactor(night);
  renderer.toneMappingExposure = 1.05 + night * 0.22;
  // 太陽/月亮方向變動才重渲靜態陰影
  if (L.keyDir && (!_lastKeyDir || _lastKeyDir.distanceToSquared(L.keyDir) > 0.0008)) {
    _lastKeyDir = L.keyDir.clone();
    renderer.shadowMap.needsUpdate = true;
  }
  // 生態崩落（獸王強攻）→ 警戒六角穹頂
  if (warningDome) {
    const assault = bossRoute(ecology.pop, ecology.rest).key === "assault";
    warningDome.visible = assault;
    if (assault) warningDome.material.uniforms.uTime.value = performance.now() / 1000;
  }
}

/* UI 音效：按鈕點擊/確認/取消/選單滑入（SoundForge global） */
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b || b.disabled) return;
  if (b.classList.contains("close-x")) sfxBank.play("cancel", { gain: 0.45 });
  else if (b.id === "menu-btn" || b.id === "map-btn") sfxBank.play("swipe", { gain: 0.45 });
  else if (!b.dataset.craft && !b.dataset.buy) sfxBank.play("click", { gain: 0.4 });
}, true);

/* ---------- LINK START ---------- */
async function begin(pid) {
  started = true;
  playerId = (pid || "PLAYER").toUpperCase();
  $("start-overlay").style.display = "none";
  for (const id of ["hud-topleft", "hud-topright", "objective", "toolbar", "controls-help"])
    $(id).hidden = false;
  $("player-id").textContent = playerId;
  $("attack-btn").hidden = false; $("weapon-btn").hidden = false; $("jump-btn").hidden = false;
  // 進場先設安全區狀態（避免第一次判定誤觸），再跳一次區域橫幅
  zoneState = Math.hypot(player.pos.x, player.pos.z) > FENCE_R + 4 ? "field" : "town";
  updateZoneState(zoneState, false);
  const entryZone = zoneState;
  setTimeout(() => { if (zoneState === entryZone) updateZoneState(entryZone, true); }, 350);
  sfxBank.unlock(); sfxBank.preload();
  initSharedSky(); initForge();
  await audio.start();
  toast("歡迎來到哨站鎮。告示板在廣場東北側，哈洛通常在那附近。", 5200);
  // 首幀後延遲載入共用資產
  // 循序延遲載入：建築＋轉移門石拱先行，NPC 共用模型逐隻跟上，不平行搶頻寬
  town.loadGlbs({ skipGateArch: qualityMode === "low" })
    .then(() => { renderer.shadowMap.needsUpdate = true; return loadNpcGlbs(); })
    .catch(e => notice("共用模型延遲載入中斷，保留程序版：" + e.message));
  loadPlayerGlb().then(s => { window.__f034.playerGlb = s; });
}
$("link-start-btn").onclick = async () => {
  $("link-start-btn").disabled = true;
  try {
    const { playerId } = await launchLinkStartLogin({
      floorNumber: 34,
      floorTitle: "競獵之森與獸道哨站",
      floorSubtitle: "FLOOR 034 // HUNTING GROUNDS OF THE BEAST ROADS",
      allowCustomId: true
    });
    await begin(playerId);
  } catch (e) {
    notice("LINK START 序列失敗，直接進入：" + e.message, true);
    await begin("PLAYER");
  }
};
if (params.get("skipLogin") === "1") begin(params.get("playerId") || "TESTER");

/* 驗證用狀態出口（不影響遊玩） */
window.__f034 = {
  get started() { return started; },
  get fps() { return fps; },
  get quality() { return qualityLevel; },
  get pipeline() { return !!pipeline; },
  get zone() { return zoneState ?? (Math.hypot(player.pos.x, player.pos.z) > FENCE_R + 4 ? "field" : "town"); },
  player, ecology, flags, npcs, audio, town, npcModelStatus, loadNpcGlbs,
  settle, interact, openDialog, begin, renderer, scene, camera, resolveCollisions,
  openMap, toggleMap, openMenu, toggleMenu, showMenuTab, drawWorldMap,
  attack, equipWeapon, openTeleport, teleportToSpot, WEAPONS, TELEPORT_SPOTS, dummies, jump,
  get weapon() { return WEAPONS[weaponIdx].id; },
  get weaponPos() { return { x: weaponGroup.position.x, y: weaponGroup.position.y, z: weaponGroup.position.z }; },
  get cam() { return { yaw: camYaw, pitch: camPitch, dist: camDist, camPointerId }; },
  teleport(x, z, yaw) { player.pos.set(x, groundHeightAt(x, z), z); player.vy = 0; player.grounded = true; if (yaw !== undefined) { player.yaw = yaw; camYaw = yaw + Math.PI; } },
  setCamera(yaw, pitch, dist) { camYaw = yaw; camPitch = pitch; camDist = dist; },
  sfxBank, openForge, craftArmor, buyMaterial, enhanceArmor, repairArmor,
  get sky() { return skyState; }, get forgeState() { return forgeState; },
  get skyNight() { return sharedSky?.lighting?.night ?? null; },
  setSkyHour(h) { if (skyClock) { skyClock.setHours(h); skyClock.setSpeed(0); updateSharedSky(0.016, true); } },
  inventory, forgeGear, surfaceAt,
  get field() { return field; },
  get playerHp() { return playerHp; },
  setPlayerHp,
  get weaponState() { return { mode: weaponMode, blend: +weaponBlend.toFixed(3) }; },
  openCubDialog, groundHeightAt
};
