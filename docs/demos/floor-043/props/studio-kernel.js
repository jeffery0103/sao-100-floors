import * as THREE from '../../floor-041/three.module.min.js';
import { RoundedBoxGeometry } from './rounded-box.js';

// Shared lightweight PBR + geometry helper for Gemini-generated Floor 43 props
// (zero external assets, deterministic seeded canvas textures, memoized material cache).
const _matCache = new Map();

function _rng(seed) {
  let s = (seed >>> 0) || 4301;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _rgb(hex) {
  const c = new THREE.Color(hex !== undefined ? hex : 0xffffff);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function _mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function _makeCanvasTex(size, drawFn, isColor = true, repeat = 1) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (repeat && repeat !== 1) tex.repeat.set(repeat, repeat);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createFastWeatheredPBR(spec = {}, opts = {}) {
  const key = opts.cacheKey || JSON.stringify([spec, opts.size, opts.wearAmount, opts.repeat]);
  if (_matCache.has(key)) return _matCache.get(key);

  const size = Math.min(256, Math.max(64, opts.size || 256));
  const wear = opts.wearAmount !== undefined ? opts.wearAmount : 0.3;
  const repeat = opts.repeat || 1;
  const seed = opts.seed !== undefined ? opts.seed : 4301;
  const grain = spec.grainType || 'stone';
  const base = _rgb(spec.baseHex ?? 0xead1ad);
  const dark = _rgb(spec.darkHex ?? 0xaa8c68);
  const edge = _rgb(spec.edgeHex ?? 0xf7e7ce);
  const grime = _rgb(spec.grimeHex ?? 0x6b5842);
  const roughRange = Array.isArray(spec.roughRange) ? spec.roughRange : [0.55, 0.85];
  const midRough = (roughRange[0] + roughRange[1]) * 0.5;

  const map = _makeCanvasTex(
    size,
    (ctx, n) => {
      const r = _rng(seed);
      ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
      ctx.fillRect(0, 0, n, n);

      if (grain === 'wood') {
        const lines = Math.round(n * 0.6);
        for (let i = 0; i < lines; i++) {
          const y = r() * n;
          const col = r() < 0.72 ? _mix(base, dark, 0.25 + r() * 0.55) : _mix(base, edge, 0.3);
          ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${0.18 + r() * 0.28})`;
          ctx.lineWidth = 0.8 + r() * 2.2;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(
            n * 0.33,
            y + (r() - 0.5) * 8,
            n * 0.66,
            y + (r() - 0.5) * 8,
            n,
            y + (r() - 0.5) * 4,
          );
          ctx.stroke();
        }
      } else if (grain === 'brushed') {
        for (let i = 0; i < n; i += 2) {
          const col = r() < 0.5 ? dark : edge;
          ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${0.06 + r() * 0.1})`;
          ctx.fillRect(0, i, n, 1);
        }
      } else {
        // stone / cast / patina mottling
        const blobs = grain === 'patina' ? 180 : 120;
        for (let i = 0; i < blobs; i++) {
          const x = r() * n;
          const y = r() * n;
          const rad = (0.04 + r() * 0.18) * n;
          const col =
            r() < 0.45 ? _mix(base, dark, 0.35) : r() < 0.75 ? _mix(base, grime, 0.35) : edge;
          const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
          g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${(0.16 + wear * 0.22).toFixed(3)})`);
          g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
          ctx.fillStyle = g;
          ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
      }

      // Subtle pores & speckles
      const specks = Math.round(n * 1.4);
      for (let i = 0; i < specks; i++) {
        const x = r() * n;
        const y = r() * n;
        const s = 1 + r() * 2;
        const col = r() < 0.6 ? grime : edge;
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${(0.08 + wear * 0.12).toFixed(3)})`;
        ctx.fillRect(x, y, s, s);
      }
    },
    true,
    repeat,
  );

  const bumpMap = _makeCanvasTex(
    size,
    (ctx, n) => {
      const r = _rng(seed + 77);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, n, n);
      const count = grain === 'wood' ? Math.round(n * 0.7) : Math.round(n * 1.1);
      for (let i = 0; i < count; i++) {
        const v = Math.round(92 + r() * 72);
        ctx.fillStyle = `rgba(${v},${v},${v},0.28)`;
        if (grain === 'wood') {
          ctx.fillRect(0, r() * n, n, 1 + r() * 2);
        } else if (grain === 'brushed') {
          ctx.fillRect(0, r() * n, n, 1);
        } else {
          ctx.fillRect(r() * n, r() * n, 2 + r() * 8, 2 + r() * 8);
        }
      }
    },
    false,
    repeat,
  );

  const material = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : spec.baseHex ?? 0xffffff,
    map: map || null,
    bumpMap: bumpMap || null,
    bumpScale: grain === 'brushed' ? 0.008 : 0.022,
    metalness: spec.metalness ?? 0.0,
    roughness: midRough,
  });

  // Compatibility stub so callers doing material.normalScale.set(...) never crash
  material.normalScale = new THREE.Vector2(0.3, 0.3);

  const result = { material };
  _matCache.set(key, result);
  return result;
}

export function createBeveledBoxGeometry(w, h, d, bevel = 0.008, segs = 2) {
  return new RoundedBoxGeometry(w, h, d, Math.min(2, Math.max(1, segs || 1)), bevel);
}

export function compileAndHealAsset(root) {
  if (!root) return { root };
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (isFinite(box.min.y) && Math.abs(box.min.y) > 1e-5) {
    root.position.y -= box.min.y;
    root.updateMatrixWorld(true);
  }
  return { root, box };
}

export const StudioKernel = {
  createFastWeatheredPBR,
  createBeveledBoxGeometry,
  compileAndHealAsset,
};

export default StudioKernel;
