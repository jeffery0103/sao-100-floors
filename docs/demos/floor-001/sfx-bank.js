/**
 * Floor 001 Behavioral Detail SFX Bank (`./audio/sfx/*.ogg`)
 * Local to Floor 001 (not registered in public shared library).
 *
 * Preloads compressed SoundForge Ogg Vorbis assets into Web Audio AudioBuffers
 * for sub-millisecond Round-Robin playback with subtle pitch micro-variation,
 * stereo footstep alternation panning, cooldown gating, and safe fallback.
 */

export const F001_SFX_PATHS = {
  // UI & Menu Interactions
  ui_open: './audio/sfx/ui_open.ogg',
  ui_close: './audio/sfx/ui_close.ogg',
  ui_hover: './audio/sfx/ui_hover.ogg',
  ui_select: './audio/sfx/ui_select.ogg',
  ui_confirm: './audio/sfx/ui_confirm.ogg',
  ui_discover: './audio/sfx/ui_discover.ogg',
  ui_alert: './audio/sfx/ui_alert.ogg',
  npc_chime: './audio/sfx/npc_chime.ogg',
  equip_weapon: './audio/sfx/equip_weapon.ogg',
  teleport_seal: './audio/sfx/teleport_seal.ogg',
  boss_gate_open: './audio/sfx/boss_gate_open.ogg',

  // Surface-Specific Footsteps (Round-Robin Variants)
  step_cobble_01: './audio/sfx/step_cobble_01.ogg',
  step_cobble_02: './audio/sfx/step_cobble_02.ogg',
  step_cobble_03: './audio/sfx/step_cobble_03.ogg',
  step_marble_01: './audio/sfx/step_marble_01.ogg',
  step_marble_02: './audio/sfx/step_marble_02.ogg',
  step_marble_03: './audio/sfx/step_marble_03.ogg',
  step_bridge_01: './audio/sfx/step_bridge_01.ogg',
  step_bridge_02: './audio/sfx/step_bridge_02.ogg',
  step_bridge_03: './audio/sfx/step_bridge_03.ogg',
  step_grass_01: './audio/sfx/step_grass_01.ogg',
  step_grass_02: './audio/sfx/step_grass_02.ogg',
  step_grass_03: './audio/sfx/step_grass_03.ogg',
  step_water_01: './audio/sfx/step_water_01.ogg',
  step_water_02: './audio/sfx/step_water_02.ogg',
  step_snow_01: './audio/sfx/global/footstep-snow-ice-01.ogg',
  step_snow_02: './audio/sfx/global/footstep-snow-ice-02.ogg',
  step_snow_03: './audio/sfx/global/footstep-snow-ice-03.ogg',

  // Jump, Landing & Combat Actions
  jump_whoosh: './audio/sfx/jump_whoosh.ogg',
  land_stone: './audio/sfx/land_stone.ogg',
  land_grass: './audio/sfx/land_grass.ogg',
  skill_slash_1: './audio/sfx/skill_slash_1.ogg',
  skill_slash_2: './audio/sfx/skill_slash_2.ogg',
  skill_slash_3: './audio/sfx/skill_slash_3.ogg',
  dodge_dash: './audio/sfx/dodge_dash.ogg',
  parry_guard: './audio/sfx/parry_guard.ogg',
  boss_step: './audio/sfx/boss_step.ogg',
  boss_slam: './audio/sfx/boss_slam.ogg',
};

export const F001_SFX_GROUPS = {
  ui: [
    'ui_open', 'ui_close', 'ui_hover', 'ui_select', 'ui_confirm',
    'ui_discover', 'ui_alert', 'npc_chime', 'equip_weapon',
    'teleport_seal', 'boss_gate_open',
  ],
  world: [
    'step_cobble_01', 'step_cobble_02', 'step_cobble_03',
    'step_marble_01', 'step_marble_02', 'step_marble_03',
    'step_bridge_01', 'step_bridge_02', 'step_bridge_03',
    'step_grass_01', 'step_grass_02', 'step_grass_03',
    'step_water_01', 'step_water_02',
    'jump_whoosh', 'land_stone', 'land_grass',
    'skill_slash_1', 'skill_slash_2', 'skill_slash_3',
  ],
  boss: [
    'ui_select', 'equip_weapon', 'boss_gate_open',
    'step_marble_01', 'step_marble_02', 'step_marble_03',
    'skill_slash_1', 'skill_slash_2', 'skill_slash_3',
    'dodge_dash', 'parry_guard', 'boss_step', 'boss_slam',
  ],
  christmas: [
    'step_snow_01', 'step_snow_02', 'step_snow_03',
  ],
};

export class Floor001SfxBank {
  constructor() {
    this.ctx = null;
    this.bus = null;
    this.buffers = new Map();
    this.loading = new Map();
    this.failed = new Set();
    this.rrIndex = new Map();
    this.lastPlayedAt = new Map();
  }

  attach(ctx, bus) {
    if (!ctx) return;
    this.ctx = ctx;
    this.bus = bus || ctx.destination;
  }

  preloadKeys(keys) {
    if (!this.ctx) return;
    for (const key of keys) {
      this._loadOne(key);
    }
  }

  preloadGroup(groupName) {
    const keys = F001_SFX_GROUPS[groupName];
    if (keys) this.preloadKeys(keys);
  }

  _loadOne(key) {
    const url = F001_SFX_PATHS[key];
    if (!url || !this.ctx || this.buffers.has(key) || this.failed.has(key)) return;
    if (this.loading.has(key)) return this.loading.get(key);

    const p = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => this.ctx.decodeAudioData(ab))
      .then((decoded) => {
        this.buffers.set(key, decoded);
        this.loading.delete(key);
        return decoded;
      })
      .catch(() => {
        this.failed.add(key);
        this.loading.delete(key);
        return null;
      });
    this.loading.set(key, p);
    return p;
  }

  _pickKey(keyOrList, groupTag) {
    if (!Array.isArray(keyOrList)) return keyOrList;
    if (keyOrList.length === 0) return null;
    if (keyOrList.length === 1) return keyOrList[0];

    const tag = groupTag || keyOrList.join('|');
    const prev = this.rrIndex.get(tag) ?? -1;
    // Advance cleanly through Round-Robin cycle without repeating same index twice in a row.
    const next = (prev + 1 + Math.floor(Math.random() * Math.max(1, keyOrList.length - 1))) % keyOrList.length;
    this.rrIndex.set(tag, next);
    return keyOrList[next];
  }

  /**
   * Play a loaded SFX immediately. Returns true if buffer was played, false if still loading/unavailable.
   */
  play(keyOrList, {
    gain = 0.7,
    rate = 1.0,
    rateJitter = 0.04,
    pan = 0.0,
    minIntervalMs = 0,
    groupTag = null,
  } = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return false;

    const chosen = this._pickKey(keyOrList, groupTag);
    if (!chosen) return false;

    const gateKey = groupTag || chosen;
    if (minIntervalMs > 0) {
      const nowMs = performance.now();
      const prevMs = this.lastPlayedAt.get(gateKey);
      if (prevMs !== undefined && nowMs - prevMs < minIntervalMs) return true; // Intentionally rate-limited (no fallback beep)
      this.lastPlayedAt.set(gateKey, nowMs);
    }

    const buf = this.buffers.get(chosen);
    if (!buf) {
      this._loadOne(chosen);
      return false;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const jitter = rateJitter > 0 ? (1.0 + (Math.random() * 2 - 1) * rateJitter) : 1.0;
    src.playbackRate.value = Math.max(0.5, Math.min(2.0, rate * jitter));

    const g = this.ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1.5, gain));

    if (Math.abs(pan) > 0.01 && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      src.connect(g).connect(p).connect(this.bus || this.ctx.destination);
    } else {
      src.connect(g).connect(this.bus || this.ctx.destination);
    }
    src.start();
    return true;
  }
}
