// SAO 100 Floors — Floor 005 Shared SAO Teleport Transition (Outgoing + Arrival)
// Outgoing: blue light pillar + rising light particles + full-screen bloom fade-out (~1.45s) -> navigate.
// Arrival: holds full-screen opaque cover until window 'load' + 3D scene ready -> reverse falling particles fade-in (~1.25s).

import { writeSpawnFlag } from './floor005-state.js';

const PARTICLE_COUNT = 112;

let overlayEl = null;
let canvasEl = null;
let labelEl = null;
let ctx = null;
let rafId = 0;
let activeMode = 'idle'; // 'idle' | 'outgoing' | 'holding' | 'incoming' | 'preview'
let particles = null;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function ensureOverlay() {
  if (typeof document === 'undefined') return false;
  const currentOverlay = document.getElementById('sao-tp-overlay');
  if (overlayEl && overlayEl === currentOverlay && canvasEl && labelEl && ctx) return true;

  overlayEl = currentOverlay;
  if (!overlayEl) {
    overlayEl = document.createElement('div');
    overlayEl.id = 'sao-tp-overlay';
    overlayEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(overlayEl);
  }

  canvasEl = document.getElementById('sao-tp-canvas');
  if (!canvasEl) {
    canvasEl = document.createElement('canvas');
    canvasEl.id = 'sao-tp-canvas';
    overlayEl.appendChild(canvasEl);
  }

  labelEl = document.getElementById('sao-tp-label');
  if (!labelEl) {
    labelEl = document.createElement('div');
    labelEl.id = 'sao-tp-label';
    overlayEl.appendChild(labelEl);
  }

  ctx = canvasEl.getContext('2d');
  return Boolean(ctx);
}

function resizeCanvas() {
  if (!canvasEl || typeof window === 'undefined') return { w: 1, h: 1 };
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, window.innerWidth || 1280);
  const h = Math.max(1, window.innerHeight || 720);
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvasEl.width !== pw || canvasEl.height !== ph) {
    canvasEl.width = pw;
    canvasEl.height = ph;
  }
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h };
}

function initParticles(direction = 'up') {
  let s = 50059;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const list = [];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const inPillar = i < PARTICLE_COUNT * 0.68;
    const xNorm = inPillar
      ? 0.5 + (rnd() - 0.5) * (0.14 + rnd() * 0.24)
      : rnd();
    const yNorm = rnd();
    const speed = inPillar ? 0.55 + rnd() * 0.95 : 0.26 + rnd() * 0.58;
    const size = inPillar ? 2.2 + rnd() * 4.4 : 1.6 + rnd() * 3.0;
    const streak = inPillar ? 18 + rnd() * 54 : 8 + rnd() * 24;
    const hueShift = rnd();
    list.push({
      xNorm,
      yNorm,
      speed,
      size,
      streak,
      phase: rnd() * Math.PI * 2,
      sway: 0.008 + rnd() * 0.018,
      inPillar,
      hueShift,
      dir: direction === 'down' ? 1 : -1,
    });
  }
  particles = list;
}

function drawFrame(mode, progress, timeSec) {
  if (!ctx) return;
  const { w, h } = resizeCanvas();
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.48;
  const maxR = Math.hypot(w, h) * 0.72;

  // Compute envelope curves for outgoing (0->1), holding (steady opaque), incoming (0->1 fade-out)
  let backdropAlpha = 0;
  let pillarAlpha = 0;
  let pillarWidthFrac = 0.24;
  let bloomAlpha = 0;
  let particleAlpha = 0;
  let ringAlpha = 0;
  let ringRadiusScale = 1.0;

  if (mode === 'outgoing') {
    const p = clamp(progress, 0, 1);
    backdropAlpha = smooth(0.0, 0.45, p) * 0.88;
    pillarAlpha = smooth(0.02, 0.36, p) * (1.0 - smooth(0.84, 1.0, p) * 0.15);
    pillarWidthFrac = 0.16 + smooth(0.0, 0.78, p) * 0.28 + Math.sin(timeSec * 14) * 0.01;
    particleAlpha = smooth(0.0, 0.22, p);
    ringAlpha = smooth(0.05, 0.35, p) * (1.0 - smooth(0.76, 1.0, p));
    ringRadiusScale = 0.78 + smooth(0.0, 0.85, p) * 0.42;
    bloomAlpha = smooth(0.56, 0.96, p);
  } else if (mode === 'holding') {
    backdropAlpha = 1.0;
    pillarAlpha = 0.85 + Math.sin(timeSec * 4.2) * 0.10;
    pillarWidthFrac = 0.36 + Math.sin(timeSec * 3.0) * 0.02;
    particleAlpha = 0.88;
    ringAlpha = 0.42;
    ringRadiusScale = 1.05;
    bloomAlpha = 0.96;
  } else if (mode === 'incoming') {
    const p = clamp(progress, 0, 1);
    bloomAlpha = 1.0 - smooth(0.0, 0.54, p);
    backdropAlpha = (1.0 - smooth(0.10, 0.72, p)) * 0.86;
    pillarAlpha = (1.0 - smooth(0.22, 0.88, p)) * 0.92;
    pillarWidthFrac = 0.34 * (1.0 - smooth(0.05, 0.92, p) * 0.65);
    particleAlpha = 1.0 - smooth(0.45, 1.0, p);
    ringAlpha = (1.0 - smooth(0.12, 0.75, p)) * 0.52;
    ringRadiusScale = 1.15 - smooth(0.0, 0.8, p) * 0.30;
  }

  // 1) Deep midnight-cyan backdrop
  if (backdropAlpha > 0.002) {
    const bgGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, maxR);
    bgGrad.addColorStop(0, `rgba(18, 74, 108, ${backdropAlpha})`);
    bgGrad.addColorStop(0.55, `rgba(9, 36, 56, ${backdropAlpha})`);
    bgGrad.addColorStop(1, `rgba(5, 18, 28, ${backdropAlpha})`);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  // 2) Central SAO Blue Light Pillar (multi-layer additive beams)
  if (pillarAlpha > 0.002) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halfW = Math.max(48, w * pillarWidthFrac * 0.5);

    // Outer cyan aura column
    const outerGrad = ctx.createLinearGradient(cx - halfW * 1.9, 0, cx + halfW * 1.9, 0);
    outerGrad.addColorStop(0, 'rgba(20, 140, 225, 0)');
    outerGrad.addColorStop(0.28, `rgba(48, 184, 255, ${pillarAlpha * 0.32})`);
    outerGrad.addColorStop(0.5, `rgba(140, 234, 255, ${pillarAlpha * 0.62})`);
    outerGrad.addColorStop(0.72, `rgba(48, 184, 255, ${pillarAlpha * 0.32})`);
    outerGrad.addColorStop(1, 'rgba(20, 140, 225, 0)');
    ctx.fillStyle = outerGrad;
    ctx.fillRect(cx - halfW * 1.9, 0, halfW * 3.8, h);

    // Inner bright core pillar
    const coreGrad = ctx.createLinearGradient(cx - halfW * 0.75, 0, cx + halfW * 0.75, 0);
    coreGrad.addColorStop(0, 'rgba(110, 225, 255, 0)');
    coreGrad.addColorStop(0.32, `rgba(175, 244, 255, ${pillarAlpha * 0.45})`);
    coreGrad.addColorStop(0.5, `rgba(242, 253, 255, ${pillarAlpha * 0.78})`);
    coreGrad.addColorStop(0.68, `rgba(175, 244, 255, ${pillarAlpha * 0.45})`);
    coreGrad.addColorStop(1, 'rgba(110, 225, 255, 0)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(cx - halfW * 0.75, 0, halfW * 1.5, h);

    // Vertical energy ribbons inside pillar
    for (let i = -3; i <= 3; i++) {
      const rx = cx + (i / 3.4) * halfW * 0.92 + Math.sin(timeSec * 2.8 + i * 1.4) * 6;
      const rw = Math.max(2, halfW * 0.08);
      const rAlpha = pillarAlpha * (0.26 - Math.abs(i) * 0.04);
      if (rAlpha <= 0.01) continue;
      ctx.fillStyle = `rgba(195, 248, 255, ${rAlpha})`;
      ctx.fillRect(rx - rw * 0.5, 0, rw, h);
    }

    // Subtle geometric SAO rune ring projected in perspective around lower center
    if (ringAlpha > 0.01) {
      const rBase = Math.min(w, h) * 0.24 * ringRadiusScale;
      ctx.save();
      ctx.translate(cx, h * 0.64);
      ctx.scale(1.0, 0.34);
      ctx.rotate(timeSec * 0.65);
      ctx.strokeStyle = `rgba(136, 234, 255, ${ringAlpha * 0.82})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, rBase, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(205, 248, 255, ${ringAlpha * 0.65})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, rBase * 0.76, 0, Math.PI * 2);
      ctx.stroke();

      for (let t = 0; t < 12; t++) {
        const a = (t / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rBase * 0.78, Math.sin(a) * rBase * 0.78);
        ctx.lineTo(Math.cos(a) * rBase * 0.98, Math.sin(a) * rBase * 0.98);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // 3) Glowing SAO Blue/Cyan Particles (rising on outgoing, falling on incoming)
  if (particleAlpha > 0.002 && particles) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      const px = (pt.xNorm + Math.sin(timeSec * 2.1 + pt.phase) * pt.sway) * w;
      const py = pt.yNorm * h;
      const flicker = 0.68 + 0.32 * Math.sin(timeSec * 7.5 + pt.phase);
      const a = particleAlpha * flicker * (pt.inPillar ? 0.92 : 0.56);
      if (a <= 0.01) continue;

      const tailLen = pt.streak * (mode === 'holding' ? 0.55 : 1.0);
      const tailEndY = py - pt.dir * tailLen;
      const lineGrad = ctx.createLinearGradient(px, py, px, tailEndY);
      const coreCol = pt.hueShift > 0.5
        ? `rgba(210, 250, 255, ${a})`
        : `rgba(116, 224, 255, ${a})`;
      lineGrad.addColorStop(0, coreCol);
      lineGrad.addColorStop(1, 'rgba(42, 168, 255, 0)');

      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = Math.max(1.2, pt.size * 0.52);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, tailEndY);
      ctx.stroke();

      // SAO diamond/shard head
      const r = pt.size;
      ctx.fillStyle = `rgba(224, 252, 255, ${Math.min(1, a * 1.1)})`;
      ctx.beginPath();
      ctx.moveTo(px, py - r * 1.35);
      ctx.lineTo(px + r * 0.85, py);
      ctx.lineTo(px, py + r * 1.35);
      ctx.lineTo(px - r * 0.85, py);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 4) Full-screen SAO Luminous Bloom Wash (matches html.sao-tp-arriving::before seamlessly)
  if (bloomAlpha > 0.002) {
    const bloomGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, maxR);
    bloomGrad.addColorStop(0, `rgba(230, 251, 255, ${bloomAlpha})`);
    bloomGrad.addColorStop(0.32, `rgba(116, 216, 255, ${bloomAlpha})`);
    bloomGrad.addColorStop(0.68, `rgba(27, 92, 130, ${bloomAlpha})`);
    bloomGrad.addColorStop(1, `rgba(7, 24, 36, ${bloomAlpha})`);
    ctx.fillStyle = bloomGrad;
    ctx.fillRect(0, 0, w, h);
  }
}

function stepParticles(dt, speedMult = 1.0, dirOverride = null) {
  if (!particles) return;
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    const dir = dirOverride !== null ? dirOverride : pt.dir;
    pt.dir = dir;
    pt.yNorm += dir * pt.speed * speedMult * dt;
    if (pt.yNorm < -0.08) pt.yNorm += 1.16;
    if (pt.yNorm > 1.08) pt.yNorm -= 1.16;
  }
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function waitForWindowLoad() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve();
  }
  if (document.readyState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    window.addEventListener('load', () => resolve(), { once: true });
  });
}

export function playTeleportSfx(ac, sfxMaster, soundOn, audioActivated, direction = 'out') {
  if (!audioActivated || !soundOn || !ac || !sfxMaster) return;
  try {
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const notes = direction === 'out'
      ? [[440, 0.0, 0.06, 0.55], [587.33, 0.14, 0.065, 0.62], [880, 0.28, 0.07, 0.82], [1174.66, 0.44, 0.055, 0.95]]
      : [[1046.5, 0.0, 0.055, 0.65], [783.99, 0.14, 0.06, 0.72], [523.25, 0.28, 0.065, 0.85]];
    for (const [freq, delay, amp, dur] of notes) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t + delay);
      o.frequency.exponentialRampToValueAtTime(
        direction === 'out' ? freq * 1.12 : freq * 0.94,
        t + delay + dur
      );
      g.gain.setValueAtTime(0.0001, t + delay);
      g.gain.exponentialRampToValueAtTime(amp, t + delay + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(g).connect(sfxMaster);
      o.start(t + delay);
      o.stop(t + delay + dur + 0.05);
    }
  } catch {
    // Optional audio feedback
  }
}

export function isTeleportTransitionActive() {
  return activeMode !== 'idle';
}

export function startOutgoingTeleport({
  targetUrl,
  dest,
  from,
  label = '傳送陣啟動中…',
  durationMs = 1450,
  onWriteState = null,
}) {
  if (activeMode !== 'idle') return false;
  if (typeof onWriteState === 'function') {
    try { onWriteState(); } catch {}
  }
  writeSpawnFlag(dest, from, true);

  if (!ensureOverlay()) {
    if (typeof window !== 'undefined') window.location.href = targetUrl;
    return true;
  }

  stopLoop();
  activeMode = 'outgoing';
  initParticles('up');
  labelEl.textContent = label;
  overlayEl.classList.add('active', 'show-label');
  overlayEl.setAttribute('aria-hidden', 'false');

  const startMs = performance.now();
  let lastMs = startMs;

  const frame = (nowMs) => {
    const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
    lastMs = nowMs;
    const elapsedMs = nowMs - startMs;
    const p = clamp(elapsedMs / durationMs, 0, 1);

    stepParticles(dt, 0.85 + p * 1.25, -1);
    drawFrame('outgoing', p, elapsedMs / 1000);

    if (p < 1) {
      rafId = requestAnimationFrame(frame);
    } else {
      // Refresh timestamp right before navigation so slow redirects stay fresh
      writeSpawnFlag(dest, from, true);
      if (typeof window !== 'undefined') {
        window.location.href = targetUrl;
      }
    }
  };
  rafId = requestAnimationFrame(frame);
  return true;
}

export function runArrivalTeleport({
  readyPromise = Promise.resolve(),
  label = '空間展開中…',
  durationMs = 1250,
} = {}) {
  const clearPrePaintGuard = () => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('sao-tp-arriving');
    }
  };

  if (!ensureOverlay()) {
    clearPrePaintGuard();
    return Promise.resolve();
  }

  stopLoop();
  activeMode = 'holding';
  initParticles('down');
  labelEl.textContent = label;
  overlayEl.classList.add('active', 'show-label');
  overlayEl.setAttribute('aria-hidden', 'false');

  let holdStartMs = performance.now();
  let lastMs = holdStartMs;
  let fadeStartMs = 0;

  return new Promise((resolve) => {
    let released = false;

    const releaseIntoFade = () => {
      if (released) return;
      released = true;
      activeMode = 'incoming';
      fadeStartMs = performance.now();
      // Remove pre-paint ::before guard now that canvas holds 100% opaque bloom underneath
      clearPrePaintGuard();
    };

    // Wait for BOTH full page 'load' and 3D scene first-frame readiness
    Promise.all([waitForWindowLoad(), Promise.resolve(readyPromise)]).then(() => {
      // Hold one extra frame so the newly rendered WebGL frame is guaranteed composited behind the veil
      requestAnimationFrame(() => releaseIntoFade());
    });

    const frame = (nowMs) => {
      const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
      lastMs = nowMs;

      if (activeMode === 'holding') {
        stepParticles(dt, 0.38, 1);
        drawFrame('holding', 0, (nowMs - holdStartMs) / 1000);
        rafId = requestAnimationFrame(frame);
        return;
      }

      if (activeMode === 'incoming') {
        const elapsedMs = nowMs - fadeStartMs;
        const p = clamp(elapsedMs / durationMs, 0, 1);
        if (p > 0.35) overlayEl.classList.remove('show-label');
        stepParticles(dt, 1.35 - p * 0.55, 1);
        drawFrame('incoming', p, elapsedMs / 1000);

        if (p < 1) {
          rafId = requestAnimationFrame(frame);
        } else {
          activeMode = 'idle';
          overlayEl.classList.remove('active', 'show-label');
          overlayEl.setAttribute('aria-hidden', 'true');
          ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
          resolve();
        }
      }
    };

    rafId = requestAnimationFrame(frame);
  });
}

export function clearArrivalGuardIfIdle() {
  if (activeMode === 'idle' && typeof document !== 'undefined') {
    document.documentElement.classList.remove('sao-tp-arriving');
  }
}

// Lightweight preview helper for deterministic mid-transition visual verification
export function previewTeleportFx(mode = 'outgoing', progress = 0.5, label = '傳送陣啟動中…') {
  if (!ensureOverlay()) return false;
  stopLoop();
  if (mode === 'off' || mode === 'idle') {
    activeMode = 'idle';
    overlayEl.classList.remove('active', 'show-label');
    overlayEl.setAttribute('aria-hidden', 'true');
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('sao-tp-arriving');
    }
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    return true;
  }
  activeMode = 'preview';
  initParticles(mode === 'incoming' ? 'down' : 'up');
  labelEl.textContent = label;
  overlayEl.classList.add('active', 'show-label');
  overlayEl.setAttribute('aria-hidden', 'false');
  drawFrame(mode, clamp(progress, 0, 1), 0.75);
  return true;
}
