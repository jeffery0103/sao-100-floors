/**
 * 第 90 層《蒼穹迴廊》— 本地空間音場、寫實踏步與四時段動態氣候音效引擎（寫實收斂混音版）
 *
 * 混音與架構特性：
 * 1. 本地 Manifest 路由（../audio/sfx/manifest.json），內建完整 60 池零延遲索引並自動同步，零跨層依賴 floor-001。
 * 2. 全圖石板／街道／廣場統一採用觀景台溫潤大理石踏步（step_marble）；雪地全面停用碎冰池（step_ice），
 *    統一改用深雪池（step_snow_deep）並施加 1650Hz 無共振低通濾波與微降音高，消除碎冰刺耳高頻。
 * 3. 眼見為憑純物理 3D HRTF 空間源（15–25m 近距平滑衰減）：全面關閉隨機幽靈微事件（狗叫等）及無人作業音效（打鐵、空酒館人聲、挖礦等）。
 * 4. 動作 Foley 精準防誤判與 30% 輕量化疊層：保留極輕量裝備摩擦與真實跳躍／高處落地音（壓低至 30%），嚴格限制擦雪僅於城外真雪地觸發，根治斜路誤觸刮樓梯與假跳躍落地，並關閉 UI 懸停連響與雙重傳送音。
 * 5. 四時段動態氣候床與巨鐘低鳴（整體壓低 60%，襯托 D 小調 BGM 主旋律）。
 */

import {
  HERO_LANDMARK_SLOTS,
  OUTSKIRTS_AND_BOSS_SLOTS,
  TOWN_PLAZAS
} from '../config/world-data.js';

const LOCAL_SFX_BASE = new URL('../audio/sfx/', import.meta.url);
const MANIFEST_URL = new URL('../audio/sfx/manifest.json', import.meta.url).href;

const MAX_CACHED_BUFFERS = 96;
const MAX_BG_CONCURRENT_FETCHES = 4;
const MAX_FAST_CONCURRENT_FETCHES = 14;
const DECODE_TIMEOUT_MS = 3500;
const LAZY_PREFETCH_MARGIN_M = 12.0;
const WEATHER_CROSSFADE_TC = 2.5 / 3.0;

/** 進場核心預載池（全圖石板統一用 step_marble，全圖雪地統一用 step_snow_deep） */
const INITIAL_PRELOAD_POOLS = [
  'step_marble',
  'step_snow_deep',
  'foley_gear_rustle'
];
const INITIAL_PRELOAD_SINGLES = [
  'ambient/wind_town_calm_01.ogg',
  'ui/ui_click_01.ogg'
];

/** 完整 60 池預設索引（與 manifest.json 1:1 對齊，確保 manifest 非同步解析前零漏拍） */
const DEFAULT_POOL_SPECS = [
  ['step_snow_packed', 'foley', 8], ['step_snow_deep', 'foley', 6], ['step_ice', 'foley', 6],
  ['step_stone', 'foley', 8], ['step_marble', 'foley', 5], ['step_wood', 'foley', 5],
  ['step_metal', 'foley', 4], ['step_snow_scuff', 'foley', 4], ['jump_cloth_whoosh', 'foley', 3],
  ['land_snow', 'foley', 2], ['land_stone', 'foley', 2], ['land_wood', 'foley', 2],
  ['foley_gear_rustle', 'foley', 6], ['step_stair_scrape', 'foley', 3],

  ['foundry_anvil', 'town', 6], ['foundry_anvil_far', 'town', 3], ['foundry_bellows', 'town', 4],
  ['foundry_quench', 'town', 4], ['bathhouse_steam', 'town', 4], ['bakery_oven', 'town', 3],
  ['brazier_fire', 'town', 6], ['transfer_gate_hum', 'town', 3], ['clocktower_chime', 'town', 3],
  ['greenhouse_warm', 'town', 3], ['tavern_muffled', 'town', 4], ['conclave_hall_hearth', 'town', 2],
  ['outfitter_shop_cue', 'town', 3], ['warehouse_crate_pulley', 'town', 3], ['notice_board_paper', 'town', 3],

  ['winch_ratchet', 'outskirts', 4], ['rope_strain_creak', 'outskirts', 3], ['quarry_pickaxe', 'outskirts', 5],
  ['waystation_pulley_stew', 'outskirts', 4], ['pulley_shaft_chains', 'outskirts', 3], ['camp_tent_flap', 'outskirts', 4],
  ['camp_dying_embers', 'outskirts', 2], ['astrolabe_ring_wind', 'outskirts', 3], ['gear_relic_thermal', 'outskirts', 3],
  ['crystal_seam_pulse', 'outskirts', 4], ['resonance_gate_hum', 'outskirts', 4], ['cairn_sword_wind', 'outskirts', 3],

  ['mega_pendulum_beat', 'ambient', 4], ['mega_pendulum_whoosh', 'ambient', 4], ['mega_gear_grind', 'ambient', 4],
  ['mega_cable_hum', 'ambient', 4], ['wind_town_calm', 'ambient', 6], ['wind_high_gale', 'ambient', 6],
  ['wind_chasm', 'ambient', 3], ['aurora_night_drone', 'ambient', 3], ['micro_icicle_drip', 'ambient', 2],
  ['micro_snow_pine_drop', 'ambient', 2], ['micro_sign_creak', 'ambient', 2], ['micro_snow_dog', 'ambient', 1],
  ['micro_ice_calve', 'ambient', 1],

  ['ui_click', 'ui', 4], ['ui_hover', 'ui', 2], ['sys_teleport', 'ui', 4],
  ['prop_banner_flap', 'ui', 4], ['prop_lantern_clink', 'ui', 4], ['sys_mode_toggle', 'ui', 4]
];

function buildDefaultPools() {
  const map = {};
  for (let i = 0; i < DEFAULT_POOL_SPECS.length; i++) {
    const [name, grp, count] = DEFAULT_POOL_SPECS[i];
    const files = [];
    for (let k = 1; k <= count; k++) {
      files.push(`${grp}/${name}_${String(k).padStart(2, '0')}.ogg`);
    }
    map[name] = files;
  }
  return map;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 從 world-data.js 查詢槽位世界座標（Three.js X = map.x, Y = floorZ + yOffset, Z = -map.y） */
function buildSlotLookup() {
  const map = new Map();
  for (const s of HERO_LANDMARK_SLOTS) {
    if (s?.id && s?.mapPos) {
      map.set(s.id, { x: s.mapPos.x, y: s.mapPos.floorZ ?? 0, z: -s.mapPos.y });
    }
  }
  for (const s of OUTSKIRTS_AND_BOSS_SLOTS) {
    if (s?.id && s?.mapPos) {
      map.set(s.id, { x: s.mapPos.x, y: s.mapPos.floorZ ?? 0, z: -s.mapPos.y });
    }
  }
  for (const p of TOWN_PLAZAS) {
    if (p?.id) {
      map.set(p.id, { x: p.mapX, y: p.floorZ ?? 0, z: -p.mapY });
    }
  }
  return map;
}

/**
 * 眼見為憑純物理 3D HRTF 空間源定義表（全面移除無人打鐵、空酒館人聲、挖礦、商舖翻紙等幽靈聲，半徑嚴格收斂至 15–25m）
 */
function createSpatialEmitterSpecs() {
  const slots = buildSlotLookup();
  const slotPos = (id, fallbackX, fallbackY, fallbackZ, yOffset = 1.5) => {
    const s = slots.get(id);
    if (!s) return { x: fallbackX, y: fallbackY, z: fallbackZ };
    return { x: s.x, y: s.y + yOffset, z: s.z };
  };

  const bathhouse = slotPos('cloudmist-bathhouse', -94.0, 12.8, 536.4, 1.5);
  const conclave = slotPos('vanguard-conclave-hall', -17.1, 20.0, 443.8, 1.6);
  const archCamp = slotPos('windbreak-arch-camp', -390.0, 19.0, 110.0, 1.5);
  const lastCamp = slotPos('last-camp-before-blade', -16.0, 23.2, -380.0, 1.2);
  const astrolabe = slotPos('shattered-astrolabe-west', -425.0, 29.5, -125.0, 2.0);
  const crystalSeam = slotPos('crystal-seam-west', -565.0, 19.0, -65.0, 1.5);
  const gate1 = slotPos('resonance-gate-1', 0.0, 21.0, 15.0, 3.0);
  const gate2 = slotPos('resonance-gate-2', 0.0, 21.0, -85.0, 3.0);
  const gate3 = slotPos('resonance-gate-3', 0.0, 21.5, -185.0, 3.0);
  const gate4 = slotPos('resonance-gate-4', 0.0, 23.5, -330.0, 3.0);
  const cairn = slotPos('starlight-blade-cairn', 0.0, 25.8, -505.0, 1.8);

  return [
    // ── 城內可見純物理環境設施（15–23m 近距漸入） ──
    {
      id: 'teleport-gate-plaza-hum',
      pool: 'transfer_gate_hum',
      mode: 'loop',
      x: 0.0, y: 3.6, z: 686.0,
      refDist: 4.0, maxDist: 18.0,
      gain: 0.13, rolloff: 1.6
    },
    {
      id: 'cloudmist-bathhouse-steam',
      pool: 'bathhouse_steam',
      mode: 'loop',
      x: bathhouse.x, y: bathhouse.y, z: bathhouse.z,
      refDist: 5.0, maxDist: 23.0,
      gain: 0.16, rolloff: 1.5
    },
    {
      id: 'vanguard-conclave-hall-hearth',
      pool: 'conclave_hall_hearth',
      mode: 'loop',
      x: conclave.x, y: conclave.y, z: conclave.z,
      refDist: 4.0, maxDist: 17.0,
      gain: 0.14, rolloff: 1.6
    },
    {
      id: 'brazier-starfire-courtyard',
      pool: 'brazier_fire',
      mode: 'loop',
      x: 56.0, y: 7.2, z: 632.0,
      refDist: 3.5, maxDist: 15.0,
      gain: 0.13, rolloff: 1.6
    },
    {
      id: 'brazier-west-market',
      pool: 'brazier_fire',
      mode: 'loop',
      x: -192.0, y: 7.8, z: 582.0,
      refDist: 3.5, maxDist: 15.0,
      gain: 0.13, rolloff: 1.6
    },
    {
      id: 'brazier-north-oath-plaza',
      pool: 'brazier_fire',
      mode: 'loop',
      x: 0.0, y: 23.2, z: 355.0,
      refDist: 4.0, maxDist: 16.0,
      gain: 0.14, rolloff: 1.6
    },
    {
      id: 'brazier-south-overlook',
      pool: 'brazier_fire',
      mode: 'loop',
      x: 0.0, y: 3.8, z: 796.0,
      refDist: 3.2, maxDist: 15.0,
      gain: 0.11, rolloff: 1.6
    },

    // ── 城外可見純自然／物理設施（16–25m 近距漸入） ──
    {
      id: 'windbreak-arch-camp-tent',
      pool: 'camp_tent_flap',
      mode: 'loop',
      x: archCamp.x, y: archCamp.y, z: archCamp.z,
      refDist: 4.5, maxDist: 20.0,
      gain: 0.15, rolloff: 1.5
    },
    {
      id: 'last-camp-before-blade-embers',
      pool: 'camp_dying_embers',
      mode: 'loop',
      x: lastCamp.x, y: lastCamp.y, z: lastCamp.z,
      refDist: 3.5, maxDist: 16.0,
      gain: 0.14, rolloff: 1.6
    },
    {
      id: 'shattered-astrolabe-wind',
      pool: 'astrolabe_ring_wind',
      mode: 'loop',
      x: astrolabe.x, y: astrolabe.y, z: astrolabe.z,
      refDist: 5.0, maxDist: 22.0,
      gain: 0.15, rolloff: 1.5
    },
    {
      id: 'crystal-seam-west-pulse',
      pool: 'crystal_seam_pulse',
      mode: 'loop',
      x: crystalSeam.x, y: crystalSeam.y, z: crystalSeam.z,
      refDist: 4.5, maxDist: 19.0,
      gain: 0.14, rolloff: 1.5
    },
    {
      id: 'resonance-gate-1-hum',
      pool: 'resonance_gate_hum',
      mode: 'loop',
      x: gate1.x, y: gate1.y, z: gate1.z,
      refDist: 4.5, maxDist: 20.0,
      gain: 0.13, rolloff: 1.5
    },
    {
      id: 'resonance-gate-2-hum',
      pool: 'resonance_gate_hum',
      mode: 'loop',
      x: gate2.x, y: gate2.y, z: gate2.z,
      refDist: 4.5, maxDist: 20.0,
      gain: 0.13, rolloff: 1.5
    },
    {
      id: 'resonance-gate-3-hum',
      pool: 'resonance_gate_hum',
      mode: 'loop',
      x: gate3.x, y: gate3.y, z: gate3.z,
      refDist: 4.5, maxDist: 20.0,
      gain: 0.13, rolloff: 1.5
    },
    {
      id: 'resonance-gate-4-hum',
      pool: 'resonance_gate_hum',
      mode: 'loop',
      x: gate4.x, y: gate4.y, z: gate4.z,
      refDist: 4.5, maxDist: 20.0,
      gain: 0.13, rolloff: 1.5
    },
    {
      id: 'starlight-blade-cairn-wind',
      pool: 'cairn_sword_wind',
      mode: 'loop',
      x: cairn.x, y: cairn.y, z: cairn.z,
      refDist: 5.5, maxDist: 25.0,
      gain: 0.16, rolloff: 1.4
    }
  ];
}

/** 嚴格貼合實體木棧台／鋼格柵範圍（大幅收緊半徑，避免外溢到周邊石板路） */
const WOOD_DECK_ZONES = [
  { x: 58.6, z: 571.1, r: 15.0 },   // 星火大酒館室內木地板
  { x: 382.0, z: 460.0, r: 10.0 },  // 東崖深谷礦索中途驛木棧台
  { x: -718.0, z: 260.0, r: 19.0 }  // 西南 250° 外懸物資站木棧橋台面
];
const METAL_GRATE_ZONES = [
  { x: 168.0, z: 540.0, r: 6.5 },   // 白鋼鑄鐘坊中央校準鋼台
  { x: 438.0, z: 95.0, r: 9.0 },    // 東側主滑輪配重井鋼格柵
  { x: 245.0, z: -195.0, r: 11.0 }, // 上古墜落巨齒輪本體
  { x: -565.0, z: -65.0, r: 8.5 }   // 星海共振晶簇鋼格柵地縫
];

export function createFloor090WinterAudio(audioState) {
  let ctx = null;
  let decodeCtx = null;
  let masterGain = null;
  let unlocked = false;
  let disposed = false;
  let preloadStarted = false;
  let bulkPreloadTimer = null;
  let manifestLoaded = false;
  let manifestPromise = null;

  const pools = buildDefaultPools();
  const pinnedFiles = new Set(INITIAL_PRELOAD_SINGLES);
  for (const pName of INITIAL_PRELOAD_POOLS) {
    for (const f of pools[pName] || []) pinnedFiles.add(f);
  }

  // LRU AudioBuffer 快取
  const bufferCache = new Map();
  const activeBufferRefs = new Map();
  const pendingLoads = new Map();
  const fastQueue = [];
  const bgQueue = [];
  const queuedSet = new Set();
  let activeFastFetches = 0;
  let activeBgFetches = 0;
  let accessClock = 0;

  // Shuffle Bag 狀態
  const shuffleStates = new Map();

  // 狀態追蹤
  let currentTimePreset = 'evening';
  let lastZone = null;
  const lastPlayerPos = { x: 0, y: 2, z: 686, valid: false };
  const lastFootstepPos = { x: 0, y: 2, z: 686, valid: false };
  const prevVel = { x: 0, y: 0, z: 0, hSpeed: 0 };
  const prevMoveDir = { x: 0, z: -1, valid: false };
  let airTime = 0;
  let downwardFallTime = 0;
  let peakDownSpeed = 0;
  let airApexY = 0;
  let jumpedInCurrentAir = false;
  let jumpIntentTimer = 0;
  let lastFootstepSurface = 'step_marble';
  let footstepCount = 0;
  let scuffCooldown = 0;
  let jumpCooldown = 0;
  let landCooldown = 0;
  let stairCooldown = 0;
  let uiHoverCooldown = 0;
  let teleportSfxCooldown = 0;
  let pendulumWhooshCooldown = 0;
  let prevPendulumAngle = null;
  let sawPendulumAngle = false;
  let pendingWhooshTimer = -1;

  // 動態氣候床與巨輪機械床（5 條立體聲平滑交叉淡入淡出軌，整體音量壓低 60%）
  const BED_NAMES = [
    'wind_town_calm',
    'wind_high_gale',
    'wind_chasm',
    'aurora_night_drone',
    'mega_gear_grind'
  ];
  const beds = new Map();
  for (const name of BED_NAMES) {
    beds.set(name, {
      pool: name,
      currentFile: null,
      source: null,
      gainNode: null,
      targetGain: 0,
      loading: false,
      rotateRequested: false,
      zeroDur: 0
    });
  }

  // 3D HRTF 空間源實例表
  const spatialSpecs = createSpatialEmitterSpecs();
  const spatialStates = spatialSpecs.map((spec, idx) => ({
    spec,
    timer: 1.5 + (idx % 5) * 0.9 + Math.random() * 1.5,
    source: null,
    panner: null,
    gainNode: null,
    currentFile: null,
    loading: false,
    stopping: false
  }));

  function addBufferRef(relPath) {
    if (!relPath) return;
    activeBufferRefs.set(relPath, (activeBufferRefs.get(relPath) || 0) + 1);
  }

  function releaseBufferRef(relPath) {
    if (!relPath) return;
    const next = (activeBufferRefs.get(relPath) || 0) - 1;
    if (next <= 0) activeBufferRefs.delete(relPath);
    else activeBufferRefs.set(relPath, next);
  }

  function touchCachedBuffer(relPath) {
    const entry = bufferCache.get(relPath);
    if (!entry) return null;
    entry.lastUsed = ++accessClock;
    return entry.buffer;
  }

  function enforceLruCap() {
    if (bufferCache.size <= MAX_CACHED_BUFFERS) return;
    const evictable = [];
    for (const [key, entry] of bufferCache.entries()) {
      if (entry.pinned) continue;
      if ((activeBufferRefs.get(key) || 0) > 0) continue;
      evictable.push([key, entry.lastUsed]);
    }
    evictable.sort((a, b) => a[1] - b[1]);
    let idx = 0;
    while (bufferCache.size > MAX_CACHED_BUFFERS && idx < evictable.length) {
      bufferCache.delete(evictable[idx][0]);
      idx++;
    }
  }

  function ensureManifestLoaded() {
    if (manifestLoaded || disposed) return manifestPromise || Promise.resolve();
    if (manifestPromise) return manifestPromise;
    manifestPromise = fetch(MANIFEST_URL)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json && json.pools && typeof json.pools === 'object') {
          for (const [k, arr] of Object.entries(json.pools)) {
            if (Array.isArray(arr) && arr.length > 0) {
              pools[k] = arr;
            }
          }
          for (const pName of INITIAL_PRELOAD_POOLS) {
            for (const f of pools[pName] || []) pinnedFiles.add(f);
          }
          manifestLoaded = true;
        }
      })
      .catch(() => {});
    return manifestPromise;
  }

  ensureManifestLoaded();

  function getDecoderContext() {
    if (decodeCtx) return decodeCtx;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (OAC) {
      try {
        decodeCtx = new OAC(2, 1, ctx?.sampleRate || 48000);
        return decodeCtx;
      } catch {}
    }
    return ctx;
  }

  function safeDecodeAudio(arrayBuf) {
    if (!arrayBuf || disposed) return Promise.resolve(null);
    const targetCtx = getDecoderContext();
    if (!targetCtx) return Promise.resolve(null);

    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, DECODE_TIMEOUT_MS);

      try {
        const p = targetCtx.decodeAudioData(
          arrayBuf,
          (decoded) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(decoded || null);
            }
          },
          () => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(null);
            }
          }
        );
        if (p && typeof p.then === 'function') {
          p.then((decoded) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(decoded || null);
            }
          }).catch(() => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(null);
            }
          });
        }
      } catch {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      }
    });
  }

  function startFetchJob(job, isFast) {
    queuedSet.delete(job.relPath);
    if (bufferCache.has(job.relPath)) {
      job.resolve(touchCachedBuffer(job.relPath));
      return;
    }
    if (isFast) activeFastFetches++;
    else activeBgFetches++;

    const url = new URL(job.relPath, LOCAL_SFX_BASE).href;
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null)
      .then((arr) => {
        if (isFast) activeFastFetches = Math.max(0, activeFastFetches - 1);
        else activeBgFetches = Math.max(0, activeBgFetches - 1);
        pumpFetchQueue();
        return arr && !disposed ? safeDecodeAudio(arr) : null;
      })
      .then((buf) => {
        if (buf && !disposed) {
          bufferCache.set(job.relPath, {
            buffer: buf,
            lastUsed: ++accessClock,
            pinned: pinnedFiles.has(job.relPath)
          });
          enforceLruCap();
        }
        pendingLoads.delete(job.relPath);
        job.resolve(buf || null);
      })
      .catch(() => {
        pendingLoads.delete(job.relPath);
        job.resolve(null);
      });
  }

  function pumpFetchQueue() {
    if (!ctx || disposed) return;
    while (activeFastFetches < MAX_FAST_CONCURRENT_FETCHES && fastQueue.length > 0) {
      startFetchJob(fastQueue.shift(), true);
    }
    while (activeBgFetches < MAX_BG_CONCURRENT_FETCHES && bgQueue.length > 0) {
      startFetchJob(bgQueue.shift(), false);
    }
  }

  function loadBuffer(relPath, highPriority = false) {
    if (!relPath || !ctx || disposed) return Promise.resolve(null);
    const cached = touchCachedBuffer(relPath);
    if (cached) return Promise.resolve(cached);
    if (pendingLoads.has(relPath)) {
      if (highPriority && queuedSet.has(relPath)) {
        const bgIdx = bgQueue.findIndex((j) => j.relPath === relPath);
        if (bgIdx >= 0) {
          const [job] = bgQueue.splice(bgIdx, 1);
          fastQueue.unshift(job);
        }
      }
      pumpFetchQueue();
      return pendingLoads.get(relPath);
    }

    let resolveFn;
    const p = new Promise((resolve) => {
      resolveFn = resolve;
    });
    pendingLoads.set(relPath, p);
    queuedSet.add(relPath);
    const job = { relPath, resolve: resolveFn };
    if (highPriority) fastQueue.push(job);
    else bgQueue.push(job);
    pumpFetchQueue();
    return p;
  }

  /** Shuffle Bag：保證同一池連續兩次絕不抽中同一音檔 */
  function drawFromShuffleBag(poolName) {
    const list = pools[poolName];
    if (!Array.isArray(list) || list.length === 0) return null;
    if (list.length === 1) return list[0];

    let st = shuffleStates.get(poolName);
    if (!st || st.len !== list.length) {
      st = { bag: [], lastIdx: -1, len: list.length };
      shuffleStates.set(poolName, st);
    }
    if (st.bag.length === 0) {
      const nextBag = [];
      for (let i = 0; i < list.length; i++) nextBag.push(i);
      for (let i = nextBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = nextBag[i];
        nextBag[i] = nextBag[j];
        nextBag[j] = tmp;
      }
      if (nextBag[nextBag.length - 1] === st.lastIdx) {
        const swapIdx = Math.floor(Math.random() * (nextBag.length - 1));
        const tmp = nextBag[nextBag.length - 1];
        nextBag[nextBag.length - 1] = nextBag[swapIdx];
        nextBag[swapIdx] = tmp;
      }
      st.bag = nextBag;
    }
    const idx = st.bag.pop();
    st.lastIdx = idx;
    return list[idx];
  }

  function prefetchPool(poolName, count = 2, highPriority = false) {
    const list = pools[poolName];
    if (!Array.isArray(list) || list.length === 0 || !ctx || disposed) return;
    let readyOrPending = 0;
    for (const f of list) {
      if (bufferCache.has(f) || pendingLoads.has(f)) readyOrPending++;
    }
    if (readyOrPending >= Math.min(count, list.length)) {
      if (highPriority) {
        for (let i = 0; i < list.length; i++) {
          if (queuedSet.has(list[i])) {
            loadBuffer(list[i], true);
            break;
          }
        }
      }
      return;
    }
    const need = Math.min(count, list.length) - readyOrPending;
    for (let k = 0; k < need; k++) {
      const pick = drawFromShuffleBag(poolName);
      if (pick) loadBuffer(pick, highPriority);
    }
  }

  function pickReadyOrFetchFromPool(poolName, highPriority = false) {
    const primary = drawFromShuffleBag(poolName);
    if (!primary) return null;
    const buf = touchCachedBuffer(primary);
    if (buf) return { relPath: primary, buffer: buf };

    loadBuffer(primary, highPriority);
    const list = pools[poolName] || [];
    const st = shuffleStates.get(poolName);
    for (let i = 0; i < list.length; i++) {
      const cand = list[i];
      if (cand !== primary && bufferCache.has(cand)) {
        if (list.length <= 2 || i !== st?.lastIdx) {
          return { relPath: cand, buffer: touchCachedBuffer(cand) };
        }
      }
    }
    return null;
  }

  /** Round-Robin 分波預載：首波先載入核心池首檔，其餘變體延後 120ms 背景補齊 */
  function queueInitialPreloads() {
    if (!ctx || disposed) return;
    for (const single of INITIAL_PRELOAD_SINGLES) {
      loadBuffer(single, true);
    }
    for (const pName of INITIAL_PRELOAD_POOLS) {
      const first = pools[pName]?.[0];
      if (first) loadBuffer(first, true);
    }
    if (!bulkPreloadTimer) {
      bulkPreloadTimer = setTimeout(() => {
        bulkPreloadTimer = null;
        if (!ctx || disposed) return;
        let maxLen = 0;
        for (const pName of INITIAL_PRELOAD_POOLS) {
          maxLen = Math.max(maxLen, (pools[pName] || []).length);
        }
        for (let idx = 1; idx < maxLen; idx++) {
          for (const pName of INITIAL_PRELOAD_POOLS) {
            const f = pools[pName]?.[idx];
            if (f) loadBuffer(f, false);
          }
        }
      }, 120);
    }
  }

  function playOneShot2D(poolName, options = {}) {
    if (disposed || audioState.muted || !ctx || !masterGain) return false;
    if (ctx.state === 'suspended' && unlocked) {
      ctx.resume().catch(() => {});
    }
    const picked = pickReadyOrFetchFromPool(poolName, options.highPriority ?? true);
    if (!picked) {
      if (options.playWhenLoaded) {
        const targetFile = drawFromShuffleBag(poolName);
        if (targetFile) {
          loadBuffer(targetFile, true).then((buf) => {
            if (!buf || disposed || audioState.muted || !ctx || ctx.state !== 'running') return;
            start2DNode(targetFile, buf, options);
          });
        }
      }
      return false;
    }
    if (ctx.state !== 'running') return false;
    start2DNode(picked.relPath, picked.buffer, options);
    return true;
  }

  function start2DNode(relPath, buffer, options = {}) {
    const now = ctx.currentTime + (options.delayS || 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const baseRate = options.baseRate ?? 1.0;
    const pitchJitter = options.pitchJitter ?? 0.04;
    src.playbackRate.value = baseRate * (1.0 + (Math.random() * 2 - 1) * pitchJitter);

    const filter = ctx.createBiquadFilter();
    filter.type = options.filterType || 'lowpass';
    const baseFreq = options.filterFreq || 7600;
    const freqSpread = options.filterSpread ?? 0.16;
    filter.frequency.value = baseFreq * (1.0 - freqSpread * 0.5 + Math.random() * freqSpread);
    filter.Q.value = options.filterQ ?? 0.6;

    const gain = ctx.createGain();
    gain.gain.value = options.gain ?? 0.3;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    addBufferRef(relPath);
    src.onended = () => {
      releaseBufferRef(relPath);
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {}
    };
    src.start(now);
  }

  function setPannerPosition(panner, x, y, z) {
    if ('positionX' in panner) {
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
    } else if (panner.setPosition) {
      panner.setPosition(x, y, z);
    }
  }

  function inZoneList(x, z, zones) {
    for (let i = 0; i < zones.length; i++) {
      const zn = zones[i];
      const dx = x - zn.x;
      const dz = z - zn.z;
      if (dx * dx + dz * dz <= zn.r * zn.r) return true;
    }
    return false;
  }

  function isSnowSurfacePool(poolName) {
    return poolName === 'step_snow_deep' || poolName === 'step_snow_packed';
  }

  /**
   * 地表材質映射：
   * - 全圖石板路／廣場／橋樑（stone）統一映射至觀景台最順耳之 step_marble
   * - 全圖雪地（snow）停用碎冰 step_ice，統一映射至厚軟深雪 step_snow_deep
   */
  function resolveFootstepPool(rawSurface) {
    const s = String(rawSurface || 'stone').toLowerCase();
    if (s === 'step_marble' || s === 'step_snow_deep' || s === 'step_wood' || s === 'step_metal') {
      return s;
    }
    if (s === 'wood') return 'step_wood';
    if (s === 'metal') return 'step_metal';

    if (lastPlayerPos.valid) {
      const px = lastPlayerPos.x;
      const pz = lastPlayerPos.z;
      if (inZoneList(px, pz, METAL_GRATE_ZONES)) return 'step_metal';
      if (inZoneList(px, pz, WOOD_DECK_ZONES)) return 'step_wood';
    }

    if (s === 'snow' || s === 'ice' || s === 'step_snow_packed' || s === 'step_ice') {
      return 'step_snow_deep';
    }
    return 'step_marble';
  }

  /** 雙層腳步聲：溫潤主材質踏步 + 30% 極輕量裝備摩擦疊層 + 真實陡階微刮擦 */
  function triggerFootstep(surface = 'stone', isSprint = false) {
    const poolName = resolveFootstepPool(surface);
    lastFootstepSurface = poolName;
    footstepCount++;

    if (disposed || audioState.muted || !ctx) return;
    prefetchPool(poolName, 2, true);

    const isSnow = isSnowSurfacePool(poolName);
    const profileMap = {
      step_marble: { gain: 0.30, walkRate: 0.98, sprintRate: 1.04, freq: 8000, q: 0.65 },
      step_snow_deep: { gain: 0.29, walkRate: 0.84, sprintRate: 0.90, freq: 1650, q: 0.52 },
      step_snow_packed: { gain: 0.26, walkRate: 0.82, sprintRate: 0.88, freq: 1500, q: 0.52 },
      step_wood: { gain: 0.26, walkRate: 0.96, sprintRate: 1.02, freq: 4200, q: 0.60 },
      step_metal: { gain: 0.24, walkRate: 0.96, sprintRate: 1.02, freq: 3800, q: 0.60 }
    };
    const prof = profileMap[poolName] || profileMap.step_marble;
    const baseGain = prof.gain * (isSprint ? 1.12 : 0.94);
    const targetRate = isSprint ? prof.sprintRate : prof.walkRate;

    const playedPrimary = playOneShot2D(poolName, {
      gain: baseGain,
      baseRate: targetRate,
      pitchJitter: isSnow ? 0.035 : 0.045,
      filterFreq: prof.freq,
      filterQ: prof.q,
      highPriority: true
    });
    if (!playedPrimary && ctx.state === 'running') {
      const fallbackPool = isSnow ? 'step_snow_deep' : 'step_marble';
      const fbProf = profileMap[fallbackPool];
      playOneShot2D(fallbackPool, {
        gain: baseGain * 0.88,
        baseRate: targetRate,
        pitchJitter: 0.04,
        filterFreq: fbProf.freq,
        filterQ: fbProf.q,
        highPriority: true
      });
    }

    // 裝備摩擦疊層壓低至原音量 30%（約 0.030–0.048）並柔化高頻
    const gearGain = (0.030 + Math.random() * 0.018) * (isSprint ? 1.10 : 0.92);
    playOneShot2D('foley_gear_rustle', {
      gain: gearGain,
      delayS: 0.020 + Math.random() * 0.015,
      baseRate: isSprint ? 1.02 : 0.97,
      pitchJitter: 0.04,
      filterFreq: 3600,
      filterQ: 0.55,
      highPriority: true
    });

    // 僅在真實陡峭石階（垂直／水平坡比 >= 0.52，排除一般山城斜路）偶發極輕微 30% 踏階聲
    if (lastPlayerPos.valid) {
      const curX = lastPlayerPos.x;
      const curY = lastPlayerPos.y;
      const curZ = lastPlayerPos.z;
      if (lastFootstepPos.valid && !isSnow) {
        const dy = Math.abs(curY - lastFootstepPos.y);
        const dh = Math.hypot(curX - lastFootstepPos.x, curZ - lastFootstepPos.z);
        if (dh > 0.18 && dy >= 0.24 && dy <= 0.62 && dy / dh >= 0.52 && stairCooldown <= 0) {
          prefetchPool('step_stair_scrape', 1, false);
          if (Math.random() < 0.18) {
            stairCooldown = 2.5;
            playOneShot2D('step_stair_scrape', {
              gain: (0.18 + Math.random() * 0.05) * 0.30,
              delayS: 0.014,
              pitchJitter: 0.04,
              filterFreq: 3800,
              filterQ: 0.55,
              highPriority: false
            });
          }
        }
      }
      lastFootstepPos.x = curX;
      lastFootstepPos.y = curY;
      lastFootstepPos.z = curZ;
      lastFootstepPos.valid = true;
    }
  }

  /** 急停／急轉擦雪：嚴格限制僅於非安全區之真雪地觸發（石板／大理石絕不誤播），音量壓低至 30% 並加低通濾波 */
  function triggerScuff() {
    if (scuffCooldown > 0) return;
    if (!isSnowSurfacePool(lastFootstepSurface)) return;
    if (lastZone?.safeZone) return;
    scuffCooldown = 2.2;
    prefetchPool('step_snow_scuff', 2, false);
    playOneShot2D('step_snow_scuff', {
      gain: 0.24 * 0.30,
      baseRate: 0.86,
      pitchJitter: 0.04,
      filterFreq: 1950,
      filterQ: 0.55,
      highPriority: false,
      playWhenLoaded: false
    });
  }

  /** 跳躍衣擺破風（壓低至 30% 音量） */
  function triggerJump() {
    if (jumpCooldown > 0) return;
    jumpCooldown = 0.55;
    prefetchPool('jump_cloth_whoosh', 2, true);
    playOneShot2D('jump_cloth_whoosh', {
      gain: 0.28 * 0.30,
      pitchJitter: 0.04,
      filterFreq: 4600,
      filterQ: 0.55,
      playWhenLoaded: true
    });
  }

  /** 真實跳躍／高處落下著地音（壓低至 30% 音量，並柔化高頻避免清脆瓷磚感） */
  function triggerLanding(impactSpeed = 3.5) {
    if (landCooldown > 0) return;
    landCooldown = 0.48;
    const onSnow = isSnowSurfacePool(lastFootstepSurface);
    let landPool = 'land_stone';
    let landFilter = 2600;
    if (lastFootstepSurface === 'step_wood') {
      landPool = 'land_wood';
      landFilter = 3400;
    } else if (onSnow) {
      landPool = 'land_snow';
      landFilter = 1750;
    }
    prefetchPool(landPool, 2, true);
    const strength = clamp(impactSpeed / 7.5, 0.55, 1.20);
    const ok = playOneShot2D(landPool, {
      gain: 0.34 * 0.30 * strength,
      baseRate: onSnow ? 0.86 : 0.94,
      pitchJitter: 0.04,
      filterFreq: landFilter,
      filterQ: 0.55,
      playWhenLoaded: true
    });
    if (!ok) {
      const fb = onSnow ? 'step_snow_deep' : 'step_marble';
      playOneShot2D(fb, {
        gain: 0.32 * 0.30 * strength,
        baseRate: onSnow ? 0.82 : 0.88,
        pitchJitter: 0.04,
        filterFreq: landFilter
      });
    }
    playOneShot2D('foley_gear_rustle', {
      gain: 0.14 * 0.30 * strength,
      delayS: 0.024,
      pitchJitter: 0.04,
      filterFreq: 3500
    });
  }

  /** 天幕巨構 38Hz 結構心跳（音量壓低 60% => 0.40x） */
  function triggerPendulumBeat() {
    if (disposed) return;
    prefetchPool('mega_pendulum_beat', 2, true);
    prefetchPool('mega_pendulum_whoosh', 1, false);
    if (audioState.muted || !ctx) return;

    let distScale = 0.72;
    if (lastPlayerPos.valid) {
      const d = Math.hypot(lastPlayerPos.x, lastPlayerPos.z - 180.0);
      distScale = clamp(1.04 - d / 1100.0, 0.36, 1.0);
    }
    playOneShot2D('mega_pendulum_beat', {
      gain: 0.34 * 0.40 * distScale,
      pitchJitter: 0.03,
      filterFreq: 2200,
      filterQ: 0.55,
      highPriority: true,
      playWhenLoaded: true
    });

    if (!sawPendulumAngle && pendingWhooshTimer < 0) {
      pendingWhooshTimer = 2.85;
    }
  }

  /** 巨擺通過最低點破風呼嘯（音量壓低 60% => 0.40x） */
  function triggerPendulumWhoosh() {
    if (disposed || pendulumWhooshCooldown > 0) return;
    pendulumWhooshCooldown = 2.4;
    prefetchPool('mega_pendulum_whoosh', 2, true);
    if (audioState.muted || !ctx) return;

    let distScale = 0.65;
    if (lastPlayerPos.valid) {
      const d = Math.hypot(lastPlayerPos.x, lastPlayerPos.y - 80.5, lastPlayerPos.z - 210.0);
      distScale = clamp(1.08 - d / 720.0, 0.18, 1.0);
    }
    playOneShot2D('mega_pendulum_whoosh', {
      gain: 0.28 * 0.40 * distScale,
      pitchJitter: 0.04,
      filterFreq: 3800,
      filterQ: 0.55,
      highPriority: true,
      playWhenLoaded: true
    });
  }

  /** UI 互動音效（關閉滑鼠掃過自動懸停噪音與雙重傳送觸發） */
  function playUi(kind = 'click') {
    if (disposed) return;
    if (!unlocked) unlock();
    let pool = 'ui_click';
    let gain = 0.15;
    if (kind === 'hover') {
      if (uiHoverCooldown > 0) return;
      uiHoverCooldown = 0.15;
      pool = 'ui_hover';
      gain = 0.045;
    } else if (kind === 'teleport') {
      if (teleportSfxCooldown > 0) return;
      teleportSfxCooldown = 0.65;
      pool = 'sys_teleport';
      gain = 0.20;
    } else if (kind === 'mode') {
      pool = 'sys_mode_toggle';
      gain = 0.15;
    }
    prefetchPool(pool, 2, true);
    playOneShot2D(pool, {
      gain,
      pitchJitter: 0.03,
      filterFreq: 7800,
      highPriority: true,
      playWhenLoaded: kind !== 'hover'
    });
  }

  /** 切換時段（morning / noon / evening / night），驅動氣候床 2.5s 平滑切換 */
  function setTimePreset(phaseId) {
    const next = String(phaseId || 'evening').toLowerCase();
    if (next === currentTimePreset) return;
    currentTimePreset = next;
    if (!ctx || disposed) return;

    prefetchPool('wind_town_calm', 2, false);
    if (next === 'night') {
      prefetchPool('aurora_night_drone', 2, true);
    }
    const calmBed = beds.get('wind_town_calm');
    if (calmBed && calmBed.source) {
      calmBed.rotateRequested = true;
    }
  }

  function updateWeatherBedStem(dt, bed, desiredGain) {
    if (!ctx || !masterGain || disposed) return;
    bed.targetGain = desiredGain;

    if (desiredGain > 0.0015) {
      bed.zeroDur = 0;
      if (!bed.source && !bed.loading) {
        const nextFile = drawFromShuffleBag(bed.pool);
        if (!nextFile) return;
        bed.loading = true;
        loadBuffer(nextFile, bed.pool === 'wind_town_calm' || bed.pool === 'aurora_night_drone').then((buf) => {
          bed.loading = false;
          if (!buf || disposed || !ctx || bed.targetGain <= 0.0008 || bed.source) return;
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          const gainNode = ctx.createGain();
          gainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
          src.connect(gainNode);
          gainNode.connect(masterGain);
          const offset = buf.duration > 1.0 ? Math.random() * (buf.duration * 0.7) : 0;
          src.start(0, offset);
          addBufferRef(nextFile);
          bed.source = src;
          bed.gainNode = gainNode;
          bed.currentFile = nextFile;
          bed.zeroDur = 0;
          gainNode.gain.setTargetAtTime(bed.targetGain, ctx.currentTime, WEATHER_CROSSFADE_TC);
        });
      } else if (bed.source && bed.rotateRequested && !bed.loading) {
        bed.rotateRequested = false;
        const nextFile = drawFromShuffleBag(bed.pool);
        if (nextFile && nextFile !== bed.currentFile) {
          bed.loading = true;
          loadBuffer(nextFile, false).then((buf) => {
            bed.loading = false;
            if (!buf || disposed || !ctx || !bed.source) return;
            const oldSrc = bed.source;
            const oldGain = bed.gainNode;
            const oldFile = bed.currentFile;
            const now = ctx.currentTime;
            try {
              oldGain.gain.setTargetAtTime(0.0001, now, WEATHER_CROSSFADE_TC);
            } catch {}
            setTimeout(() => {
              releaseBufferRef(oldFile);
              try {
                oldSrc.stop();
                oldSrc.disconnect();
                oldGain.disconnect();
              } catch {}
            }, 2700);

            const newSrc = ctx.createBufferSource();
            newSrc.buffer = buf;
            newSrc.loop = true;
            const newGain = ctx.createGain();
            newGain.gain.setValueAtTime(0.0001, now);
            newSrc.connect(newGain);
            newGain.connect(masterGain);
            const offset = buf.duration > 1.0 ? Math.random() * (buf.duration * 0.7) : 0;
            newSrc.start(0, offset);
            addBufferRef(nextFile);
            bed.source = newSrc;
            bed.gainNode = newGain;
            bed.currentFile = nextFile;
            bed.zeroDur = 0;
            newGain.gain.setTargetAtTime(bed.targetGain, now, WEATHER_CROSSFADE_TC);
          });
        }
      }
    } else {
      bed.zeroDur += dt;
    }

    if (bed.gainNode && bed.source) {
      bed.gainNode.gain.setTargetAtTime(desiredGain, ctx.currentTime, WEATHER_CROSSFADE_TC);
      if (desiredGain <= 0.0006 && bed.zeroDur >= 3.0) {
        const oldSrc = bed.source;
        const oldGain = bed.gainNode;
        const oldFile = bed.currentFile;
        bed.source = null;
        bed.gainNode = null;
        bed.currentFile = null;
        bed.zeroDur = 0;
        releaseBufferRef(oldFile);
        try {
          oldSrc.stop();
          oldSrc.disconnect();
          oldGain.disconnect();
        } catch {}
      }
    }
  }

  /** 所有環境床與巨輪機械床統一壓低 60%（* 0.40），退居 BGM 背後作清透空間襯底 */
  function updateAllAmbientBeds(dt, zone, playerPos) {
    const BED_MIX_SCALE = 0.40;
    const wf = clamp(zone?.windFactor ?? 0.35, 0.1, 1.4);
    const zId = zone?.id || '';
    const px = playerPos.x;
    const py = playerPos.y;
    const pz = playerPos.z;

    const timeWindScale =
      currentTimePreset === 'night' ? 1.08
        : currentTimePreset === 'evening' ? 1.02
          : currentTimePreset === 'morning' ? 0.94
            : 0.86;

    const calmWeight = clamp(1.16 - wf * 0.95, 0.12, 1.0);
    const calmTarget = 0.16 * BED_MIX_SCALE * calmWeight * timeWindScale;

    const galeWeight = clamp(smoothstep(0.38, 0.92, wf) + smoothstep(24.0, 58.0, py) * 0.22, 0.0, 1.10);
    const galeTarget = 0.20 * BED_MIX_SCALE * galeWeight * timeWindScale;

    const radialR = Math.hypot(px, pz);
    const inEastGorge = px > 275.0 && pz > -40.0 && pz < 500.0;
    const chasmZoneBoost =
      zId === 'counterweight-cable-gorge' ? 1.0
        : zId === 'lantern-rim-overlook' || zId === 'sky-winch-supply-depot' || zId === 'starlight-blade-cairn' ? 0.65
          : 0.0;
    const chasmWeight = clamp(
      Math.max(chasmZoneBoost, inEastGorge ? 0.75 : 0.0, smoothstep(670.0, 765.0, radialR) * 0.72),
      0.0,
      1.0
    );
    const chasmTarget = 0.18 * BED_MIX_SCALE * chasmWeight;

    const openSkyBoost = zone?.safeZone && zId !== 'lantern-rim-overlook' ? 0.75 : 1.0;
    const auroraTarget = currentTimePreset === 'night' ? 0.14 * BED_MIX_SCALE * openSkyBoost : 0.0;

    // 巨輪低鳴僅於北向開闊高台（Y >= 23m 或 Z <= 310m）極輕微滲入，避免城內街道長響
    const gearWeight = clamp(
      Math.max(smoothstep(23.0, 44.0, py) * 0.65, smoothstep(310.0, 120.0, pz) * 0.80),
      0.0,
      1.0
    );
    const gearTarget = 0.15 * BED_MIX_SCALE * gearWeight;

    if (galeTarget > 0.004) prefetchPool('wind_high_gale', 2);
    if (chasmTarget > 0.004) prefetchPool('wind_chasm', 1);
    if (auroraTarget > 0.004) prefetchPool('aurora_night_drone', 1, true);
    if (gearTarget > 0.004) prefetchPool('mega_gear_grind', 1);

    updateWeatherBedStem(dt, beds.get('wind_town_calm'), calmTarget);
    updateWeatherBedStem(dt, beds.get('wind_high_gale'), galeTarget);
    updateWeatherBedStem(dt, beds.get('wind_chasm'), chasmTarget);
    updateWeatherBedStem(dt, beds.get('aurora_night_drone'), auroraTarget);
    updateWeatherBedStem(dt, beds.get('mega_gear_grind'), gearTarget);
  }

  function effectiveLandmarkDist(spec, playerPos, camPos) {
    const dp = Math.hypot(playerPos.x - spec.x, playerPos.y - spec.y, playerPos.z - spec.z);
    if (!camPos) return dp;
    const dc = Math.hypot(camPos.x - spec.x, camPos.y - spec.y, camPos.z - spec.z);
    return Math.max(dp, dc);
  }

  function updateSpatialLandmarks(playerPos, camPos) {
    const now = ctx.currentTime;

    for (let i = 0; i < spatialStates.length; i++) {
      const st = spatialStates[i];
      const spec = st.spec;
      const dist = effectiveLandmarkDist(spec, playerPos, camPos);

      if (dist <= spec.maxDist + LAZY_PREFETCH_MARGIN_M) {
        prefetchPool(spec.pool, 1);
      }

      if (spec.mode === 'loop') {
        if (dist <= spec.maxDist) {
          // 外圈 100% 歸零平滑包絡：由 maxDist (0.0) 漸入至 0.35 * maxDist (1.0)，杜絕邊界突兀穿牆感
          const edgeFade = smoothstep(spec.maxDist, spec.maxDist * 0.35, dist);
          const desiredGain = spec.gain * edgeFade;

          if (!st.source && !st.loading && desiredGain > 0.001) {
            const nextFile = drawFromShuffleBag(spec.pool);
            if (nextFile) {
              st.loading = true;
              loadBuffer(nextFile, false).then((buf) => {
                st.loading = false;
                if (!buf || disposed || !ctx || st.source) return;
                const curDist = Math.hypot(
                  lastPlayerPos.x - spec.x,
                  lastPlayerPos.y - spec.y,
                  lastPlayerPos.z - spec.z
                );
                if (curDist > spec.maxDist + 2.0) return;

                const src = ctx.createBufferSource();
                src.buffer = buf;
                src.loop = true;

                const panner = ctx.createPanner();
                panner.panningModel = 'HRTF';
                panner.distanceModel = 'inverse';
                panner.refDistance = spec.refDist;
                panner.maxDistance = spec.maxDist;
                panner.rolloffFactor = spec.rolloff ?? 1.5;
                setPannerPosition(panner, spec.x, spec.y, spec.z);

                const gainNode = ctx.createGain();
                gainNode.gain.setValueAtTime(0.0001, ctx.currentTime);

                src.connect(panner);
                panner.connect(gainNode);
                gainNode.connect(masterGain);

                const offset = buf.duration > 0.5 ? Math.random() * (buf.duration * 0.85) : 0;
                src.start(0, offset);
                addBufferRef(nextFile);

                st.source = src;
                st.panner = panner;
                st.gainNode = gainNode;
                st.currentFile = nextFile;
                st.stopping = false;
                gainNode.gain.setTargetAtTime(desiredGain, ctx.currentTime, 0.22);
              });
            }
          } else if (st.gainNode && !st.stopping) {
            st.gainNode.gain.setTargetAtTime(desiredGain, now, 0.16);
          }
        } else if (st.source && !st.stopping) {
          st.stopping = true;
          const oldSrc = st.source;
          const oldPanner = st.panner;
          const oldGain = st.gainNode;
          const oldFile = st.currentFile;
          try {
            oldGain.gain.setTargetAtTime(0.0001, now, 0.14);
          } catch {}
          setTimeout(() => {
            if (st.source === oldSrc) {
              st.source = null;
              st.panner = null;
              st.gainNode = null;
              st.currentFile = null;
              st.stopping = false;
            }
            releaseBufferRef(oldFile);
            try {
              oldSrc.stop();
              oldSrc.disconnect();
              oldPanner.disconnect();
              oldGain.disconnect();
            } catch {}
          }, 450);
        }
      }
    }
  }

  /**
   * 玩家動作 Foley 偵測（根治斜路／落樓梯／BVH 貼地微調誤判跳躍與落地，並限制擦雪僅於真雪地生效）
   */
  function updatePlayerMotionFoley(dt, focusPos) {
    if (!focusPos || typeof focusPos.x !== 'number') return;
    if (!lastPlayerPos.valid) {
      lastPlayerPos.x = focusPos.x;
      lastPlayerPos.y = focusPos.y;
      lastPlayerPos.z = focusPos.z;
      lastPlayerPos.valid = true;
      airApexY = focusPos.y;
      return;
    }

    const dx = focusPos.x - lastPlayerPos.x;
    const dy = focusPos.y - lastPlayerPos.y;
    const dz = focusPos.z - lastPlayerPos.z;
    const frameHorizontalDist = Math.hypot(dx, dz);

    lastPlayerPos.x = focusPos.x;
    lastPlayerPos.y = focusPos.y;
    lastPlayerPos.z = focusPos.z;

    if (frameHorizontalDist > 32.0) {
      prevVel.x = 0;
      prevVel.y = 0;
      prevVel.z = 0;
      prevVel.hSpeed = 0;
      airTime = 0;
      downwardFallTime = 0;
      peakDownSpeed = 0;
      jumpedInCurrentAir = false;
      airApexY = focusPos.y;
      lastFootstepPos.x = focusPos.x;
      lastFootstepPos.y = focusPos.y;
      lastFootstepPos.z = focusPos.z;
      lastFootstepPos.valid = true;
      playUi('teleport');
      return;
    }

    if (dt <= 0.0005) return;
    const vx = dx / dt;
    const vy = dy / dt;
    const vz = dz / dt;
    const hSpeed = Math.hypot(vx, vz);
    const slopeRatio = hSpeed > 0.35 ? Math.abs(vy) / hSpeed : Math.abs(vy);

    // 跳躍觸發：必須有真實跳躍按鍵意圖（Space），徹底杜絕跑上斜坡或碰撞貼地誤觸跳躍破風聲
    if (jumpIntentTimer > 0 && !jumpedInCurrentAir && vy > 2.4) {
      triggerJump();
      jumpedInCurrentAir = true;
      jumpIntentTimer = 0;
      airTime = dt;
      downwardFallTime = 0;
      peakDownSpeed = 0;
      airApexY = focusPos.y;
    } else if (jumpedInCurrentAir) {
      // 主動跳躍滯空中（平滑跨越最高點 vy ≈ 0，直至真正向下落回地面 vy >= -0.45 且曾向下墜落）
      airTime += dt;
      if (focusPos.y > airApexY) airApexY = focusPos.y;
      if (vy < -1.2) {
        downwardFallTime += dt;
        if (-vy > peakDownSpeed) peakDownSpeed = -vy;
      }
      const dropFromApex = airApexY - focusPos.y;
      if ((downwardFallTime >= 0.06 && vy >= -0.45 && dropFromApex >= 0.28) || airTime > 3.5) {
        if (airTime <= 3.5 && dropFromApex >= 0.28) {
          triggerLanding(Math.max(3.2, peakDownSpeed));
        }
        airTime = 0;
        downwardFallTime = 0;
        peakDownSpeed = 0;
        jumpedInCurrentAir = false;
        airApexY = focusPos.y;
      }
    } else {
      // 非跳躍之高處跨崖自由落體判定：排除沿斜坡／樓梯奔跑之合理坡度（slopeRatio <= 0.72）
      const steepFreefall = vy < -2.4 && (hSpeed < 0.5 || slopeRatio > 0.72);
      if (steepFreefall) {
        if (downwardFallTime === 0) airApexY = Math.max(airApexY, focusPos.y - dy);
        airTime += dt;
        downwardFallTime += dt;
        if (-vy > peakDownSpeed) peakDownSpeed = -vy;
      } else {
        const dropFromLedge = airApexY - focusPos.y;
        if (downwardFallTime >= 0.22 && dropFromLedge >= 1.05 && vy >= -0.6) {
          triggerLanding(Math.max(3.5, peakDownSpeed));
        }
        airTime = 0;
        downwardFallTime = 0;
        peakDownSpeed = 0;
        airApexY = focusPos.y;
      }
    }

    // 急停／大幅折返擦雪（triggerScuff 內部已嚴格限制僅城外真雪地生效）
    if (airTime === 0 && isSnowSurfacePool(lastFootstepSurface) && !lastZone?.safeZone) {
      if (prevVel.hSpeed > 4.6 && hSpeed < 0.65) {
        triggerScuff();
      } else if (hSpeed > 4.0) {
        const nx = vx / hSpeed;
        const nz = vz / hSpeed;
        if (prevMoveDir.valid) {
          const dot = nx * prevMoveDir.x + nz * prevMoveDir.z;
          if (dot < -0.15) {
            triggerScuff();
          }
        }
      }
    }

    if (hSpeed > 2.2) {
      const nx = vx / hSpeed;
      const nz = vz / hSpeed;
      const blend = clamp(dt * 8.5, 0.05, 0.45);
      prevMoveDir.x = prevMoveDir.valid ? prevMoveDir.x * (1 - blend) + nx * blend : nx;
      prevMoveDir.z = prevMoveDir.valid ? prevMoveDir.z * (1 - blend) + nz * blend : nz;
      const len = Math.hypot(prevMoveDir.x, prevMoveDir.z) || 1;
      prevMoveDir.x /= len;
      prevMoveDir.z /= len;
      prevMoveDir.valid = true;
    } else if (hSpeed < 0.4) {
      prevMoveDir.valid = false;
    }

    prevVel.x = vx;
    prevVel.y = vy;
    prevVel.z = vz;
    prevVel.hSpeed = hSpeed;
  }

  function unlock() {
    if (disposed) return;
    ensureManifestLoaded();
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = audioState.muted ? 0 : clamp(audioState.ambientVol ?? 0.8, 0, 1);
      masterGain.connect(ctx.destination);
    }
    if (!preloadStarted && ctx) {
      preloadStarted = true;
      queueInitialPreloads();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    unlocked = true;
  }

  function onKeyDown(ev) {
    unlock();
    if (ev && (ev.code === 'Space' || ev.key === ' ')) {
      jumpIntentTimer = 0.42;
    }
  }

  function onVisibilityChange() {
    if (!ctx || disposed) return;
    if (document.hidden) {
      if (ctx.state === 'running') ctx.suspend().catch(() => {});
    } else if (unlocked && !audioState.muted) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
  }

  function onDocumentClick(ev) {
    if (disposed) return;
    const el = ev.target && ev.target.closest
      ? ev.target.closest('button, [role="button"], select, summary, .hud-btn, .sao-btn')
      : null;
    if (!el) return;
    const text = `${el.id || ''} ${el.className || ''} ${el.dataset?.tp || ''} ${el.dataset?.phase || ''} ${el.textContent || ''}`.toLowerCase();
    if (text.includes('tp-') || text.includes('傳送') || text.includes('teleport')) {
      playUi('teleport');
    } else if (
      text.includes('phase') || text.includes('morning') || text.includes('noon') ||
      text.includes('evening') || text.includes('night') || text.includes('晨') ||
      text.includes('午') || text.includes('暮') || text.includes('夜') ||
      text.includes('畫質') || text.includes('quality') || text.includes('視角') || text.includes('mode')
    ) {
      playUi('mode');
    } else {
      playUi('click');
    }
  }

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', onKeyDown, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  document.addEventListener('click', onDocumentClick, { passive: true });

  const _camFwd = { x: 0, y: 0, z: -1 };
  const _camUp = { x: 0, y: 1, z: 0 };

  function update(dt, camera, zone, extra = null) {
    lastZone = zone || lastZone;
    if (scuffCooldown > 0) scuffCooldown = Math.max(0, scuffCooldown - dt);
    if (jumpCooldown > 0) jumpCooldown = Math.max(0, jumpCooldown - dt);
    if (landCooldown > 0) landCooldown = Math.max(0, landCooldown - dt);
    if (stairCooldown > 0) stairCooldown = Math.max(0, stairCooldown - dt);
    if (uiHoverCooldown > 0) uiHoverCooldown = Math.max(0, uiHoverCooldown - dt);
    if (teleportSfxCooldown > 0) teleportSfxCooldown = Math.max(0, teleportSfxCooldown - dt);
    if (jumpIntentTimer > 0) jumpIntentTimer = Math.max(0, jumpIntentTimer - dt);
    if (pendulumWhooshCooldown > 0) pendulumWhooshCooldown = Math.max(0, pendulumWhooshCooldown - dt);

    if (extra?.timePreset && extra.timePreset !== currentTimePreset) {
      setTimePreset(extra.timePreset);
    }

    const cs = extra?.clockState;
    if (cs && typeof cs === 'object') {
      const ang =
        typeof cs.pendulumAngle === 'number' ? cs.pendulumAngle
          : typeof cs.angle === 'number' ? cs.angle
            : typeof cs.swingAngle === 'number' ? cs.swingAngle
              : typeof cs.theta === 'number' ? cs.theta
                : null;
      if (ang !== null) {
        sawPendulumAngle = true;
        pendingWhooshTimer = -1;
        if (
          prevPendulumAngle !== null &&
          ((prevPendulumAngle < 0 && ang >= 0) || (prevPendulumAngle > 0 && ang <= 0)) &&
          Math.abs(ang - prevPendulumAngle) < 0.65
        ) {
          triggerPendulumWhoosh();
        }
        prevPendulumAngle = ang;
      }
    }

    if (pendingWhooshTimer > 0) {
      pendingWhooshTimer -= dt;
      if (pendingWhooshTimer <= 0) {
        pendingWhooshTimer = -1;
        triggerPendulumWhoosh();
      }
    }

    if (extra?.focusPos) {
      updatePlayerMotionFoley(dt, extra.focusPos);
    } else if (camera?.position) {
      lastPlayerPos.x = camera.position.x;
      lastPlayerPos.y = camera.position.y;
      lastPlayerPos.z = camera.position.z;
      lastPlayerPos.valid = true;
    }

    if (disposed || !ctx || !masterGain) return;

    const targetMaster = audioState.muted ? 0 : clamp(audioState.ambientVol ?? 0.8, 0, 1);
    masterGain.gain.setTargetAtTime(targetMaster, ctx.currentTime, 0.08);
    if (targetMaster <= 0.002) return;

    const refPos = extra?.focusPos || camera?.position || lastPlayerPos;
    const camPos = camera?.position || refPos;

    if (ctx.state !== 'running') {
      for (let i = 0; i < spatialStates.length; i++) {
        const spec = spatialStates[i].spec;
        const dist = effectiveLandmarkDist(spec, refPos, camPos);
        if (dist <= spec.maxDist + LAZY_PREFETCH_MARGIN_M) {
          prefetchPool(spec.pool, 1);
        }
      }
      return;
    }

    const listener = ctx.listener;
    if (camera && listener) {
      const p = camera.position;
      const e = camera.matrixWorld.elements;
      _camFwd.x = -e[8];
      _camFwd.y = -e[9];
      _camFwd.z = -e[10];
      _camUp.x = e[4];
      _camUp.y = e[5];
      _camUp.z = e[6];
      if ('positionX' in listener) {
        const now = ctx.currentTime;
        listener.positionX.setTargetAtTime(p.x, now, 0.035);
        listener.positionY.setTargetAtTime(p.y, now, 0.035);
        listener.positionZ.setTargetAtTime(p.z, now, 0.035);
        listener.forwardX.setTargetAtTime(_camFwd.x, now, 0.035);
        listener.forwardY.setTargetAtTime(_camFwd.y, now, 0.035);
        listener.forwardZ.setTargetAtTime(_camFwd.z, now, 0.035);
        listener.upX.setTargetAtTime(_camUp.x, now, 0.035);
        listener.upY.setTargetAtTime(_camUp.y, now, 0.035);
        listener.upZ.setTargetAtTime(_camUp.z, now, 0.035);
      } else if (listener.setPosition && listener.setOrientation) {
        listener.setPosition(p.x, p.y, p.z);
        listener.setOrientation(_camFwd.x, _camFwd.y, _camFwd.z, _camUp.x, _camUp.y, _camUp.z);
      }
    }

    updateAllAmbientBeds(dt, zone, refPos);
    updateSpatialLandmarks(refPos, camPos);
  }

  /** 供自動化無頭驗收等待 manifest 與首波音檔解碼完成 */
  async function waitForReady(timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    await Promise.race([
      ensureManifestLoaded(),
      new Promise((r) => setTimeout(r, timeoutMs))
    ]);
    while (Date.now() < deadline) {
      if (manifestLoaded && bufferCache.size >= 5 && fastQueue.length === 0 && activeFastFetches === 0) {
        break;
      }
      await new Promise((r) => setTimeout(r, 80));
    }
    return getStats();
  }

  function getStats() {
    return {
      manifestLoaded,
      timePreset: currentTimePreset,
      lastFootstepSurface,
      footstepCount,
      cachedBuffers: bufferCache.size,
      pendingLoads: pendingLoads.size,
      activeSpatialLoops: spatialStates.filter((s) => Boolean(s.source)).length,
      activeBeds: [...beds.entries()].filter(([, b]) => Boolean(b.source)).map(([k]) => k)
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (bulkPreloadTimer) {
      clearTimeout(bulkPreloadTimer);
      bulkPreloadTimer = null;
    }
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    document.removeEventListener('click', onDocumentClick);

    for (const bed of beds.values()) {
      try {
        if (bed.source) bed.source.stop();
        if (bed.source) bed.source.disconnect();
        if (bed.gainNode) bed.gainNode.disconnect();
      } catch {}
      bed.source = null;
      bed.gainNode = null;
      bed.currentFile = null;
    }

    for (const st of spatialStates) {
      try {
        if (st.source) st.source.stop();
        if (st.source) st.source.disconnect();
        if (st.panner) st.panner.disconnect();
        if (st.gainNode) st.gainNode.disconnect();
      } catch {}
      st.source = null;
      st.panner = null;
      st.gainNode = null;
      st.currentFile = null;
    }

    fastQueue.length = 0;
    bgQueue.length = 0;
    queuedSet.clear();
    bufferCache.clear();
    activeBufferRefs.clear();
    pendingLoads.clear();
    shuffleStates.clear();
    decodeCtx = null;

    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
  }

  return {
    unlock,
    update,
    triggerFootstep,
    triggerPendulumBeat,
    triggerPendulumWhoosh,
    triggerJump,
    triggerLanding,
    triggerScuff,
    playUi,
    setTimePreset,
    waitForReady,
    dispose,
    getStats
  };
}
