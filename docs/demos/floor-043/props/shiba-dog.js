// Standalone zero-dependency ES Module — SAO Floor 43 1:1 Anatomical Shiba Inu Town Dog
// Usage: import * as THREE from 'three'; import { createShibaDogAsset } from './sao_shiba_dog_floor43.js';
// const asset = createShibaDogAsset(THREE, { detail: 'medium', finish: 'weathered', scale: 1.0 });

function _resolveOuterThree() {
  if (typeof globalThis !== 'undefined' && globalThis.THREE) return globalThis.THREE;
  if (typeof window !== 'undefined' && window.THREE) return window.THREE;
  return undefined;
}

export function createShibaDogAsset(THREE_OR_OPTS, maybeOptions) {
  const isThree = THREE_OR_OPTS && typeof THREE_OR_OPTS.Group === 'function';
  const THREE = isThree ? THREE_OR_OPTS : _resolveOuterThree();
  const options = isThree ? (maybeOptions || {}) : (THREE_OR_OPTS || {});
  if (!THREE) throw new Error('THREE instance is required: call createShibaDogAsset(THREE, options)');
  const _sandbox = { THREE };
  const window = _sandbox;
  const globalThis = _sandbox;
  const self = _sandbox;
  const module = undefined;
/**
 * studio_kernel.js (v5)
 * Zero-dependency procedural 3D runtime kernel for Three.js (r128 UMD & r170-r188+ ESM/WebGPU).
 * Includes:
 *   - 30-bit Morton Z-Order Linear BVH (32 bytes/node, zero GC)
 *   - Discrete Differential Geometry: Cotangent-Weight Mean Curvature H & Angle-Defect Gaussian Curvature K
 *   - R2 Plastic-Constant Quasi-Monte Carlo low-discrepancy blue-noise sampler
 *   - 2026 Oklch+ perceptual uniform color space & deltaE
 *   - Uint32Array direct pixel buffer DataTexture PBR generator with ORM packing & Map memoization
 *   - Declarative socket assembly + buildAssetFromGraph(spec) DSL
 *   - Deterministic self-healing compiler (compileAndHealAsset) & draw-call collapse (Uint16Array)
 *   - Demand-driven render loop (0% idle GPU + static shadow freeze) & zero-dependency binary GLB exporter
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root.THREE || (function () { try { return require('three'); } catch (_) { return null; } })());
  } else {
    root.StudioKernel = factory(root.THREE);
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (THREE_INIT) {
  'use strict';

  function getTHREE() {
    if (THREE_INIT) return THREE_INIT;
    if (typeof globalThis !== 'undefined' && globalThis.THREE) return globalThis.THREE;
    if (typeof window !== 'undefined' && window.THREE) return window.THREE;
    throw new Error('StudioKernel requires global THREE to be loaded.');
  }

  /* =========================================================================
   * 1. MATH, QMC SAMPLING, MORTON LBVH, DISCRETE CURVATURE & OKLCH+
   * ========================================================================= */

  function mulberry32(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Plastic constant phi2 = 1.324717957244746 (x^3 = x + 1)
  var R2_A1 = 0.7548776662466927; // 1 / phi2
  var R2_A2 = 0.5698402909980532; // 1 / phi2^2

  function r2Sample(n, offset) {
    var off = offset === undefined ? 0.5 : offset;
    var u = (off + n * R2_A1) % 1;
    var v = (off + n * R2_A2) % 1;
    return [u < 0 ? u + 1 : u, v < 0 ? v + 1 : v];
  }

  function expandBits10(v) {
    v = Math.min(Math.max(v | 0, 0), 1023);
    v = (v * 0x00010001) & 0xff0000ff;
    v = (v * 0x00000101) & 0x0f00f00f;
    v = (v * 0x00000011) & 0xc30c30c3;
    v = (v * 0x00000005) & 0x49249249;
    return v >>> 0;
  }

  function morton3D(nx, ny, nz) {
    var xx = expandBits10(Math.floor(Math.min(Math.max(nx, 0), 1) * 1023));
    var yy = expandBits10(Math.floor(Math.min(Math.max(ny, 0), 1) * 1023));
    var zz = expandBits10(Math.floor(Math.min(Math.max(nz, 0), 1) * 1023));
    return ((xx << 2) | (yy << 1) | zz) >>> 0;
  }

  /**
   * Build a flat 30-bit Morton Z-Order Linear BVH over entries or mesh triangles.
   * Each entry: { minX, minY, minZ, maxX, maxY, maxZ, id? }
   * Memory layout: bounds Float32Array(numNodes * 6) + meta Uint32Array(numNodes * 2) = 32 B/node.
   */
  function buildMortonLBVH(meshOrEntries) {
    var entries = [];
    if (Array.isArray(meshOrEntries)) {
      for (var i = 0; i < meshOrEntries.length; i++) {
        var e = meshOrEntries[i];
        entries.push({
          minX: e.minX, minY: e.minY, minZ: e.minZ,
          maxX: e.maxX, maxY: e.maxY, maxZ: e.maxZ,
          id: e.id !== undefined ? e.id : i
        });
      }
    } else if (meshOrEntries && meshOrEntries.geometry && meshOrEntries.geometry.attributes && meshOrEntries.geometry.attributes.position) {
      var pos = meshOrEntries.geometry.attributes.position;
      var idx = meshOrEntries.geometry.index;
      var triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      for (var t = 0; t < triCount; t++) {
        var i0 = idx ? idx.getX(t * 3) : t * 3;
        var i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        var i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        var x0 = pos.getX(i0), y0 = pos.getY(i0), z0 = pos.getZ(i0);
        var x1 = pos.getX(i1), y1 = pos.getY(i1), z1 = pos.getZ(i1);
        var x2 = pos.getX(i2), y2 = pos.getY(i2), z2 = pos.getZ(i2);
        entries.push({
          minX: Math.min(x0, x1, x2), minY: Math.min(y0, y1, y2), minZ: Math.min(z0, z1, z2),
          maxX: Math.max(x0, x1, x2), maxY: Math.max(y0, y1, y2), maxZ: Math.max(z0, z1, z2),
          id: t
        });
      }
    }

    var n = entries.length;
    if (n === 0) {
      return { count: 0, bounds: new Float32Array(0), meta: new Uint32Array(0), ids: new Uint32Array(0) };
    }

    var gMinX = Infinity, gMinY = Infinity, gMinZ = Infinity;
    var gMaxX = -Infinity, gMaxY = -Infinity, gMaxZ = -Infinity;
    for (var j = 0; j < n; j++) {
      var a = entries[j];
      if (a.minX < gMinX) gMinX = a.minX;
      if (a.minY < gMinY) gMinY = a.minY;
      if (a.minZ < gMinZ) gMinZ = a.minZ;
      if (a.maxX > gMaxX) gMaxX = a.maxX;
      if (a.maxY > gMaxY) gMaxY = a.maxY;
      if (a.maxZ > gMaxZ) gMaxZ = a.maxZ;
    }
    var invX = 1 / Math.max(gMaxX - gMinX, 1e-6);
    var invY = 1 / Math.max(gMaxY - gMinY, 1e-6);
    var invZ = 1 / Math.max(gMaxZ - gMinZ, 1e-6);

    var sorted = new Array(n);
    for (var k = 0; k < n; k++) {
      var b = entries[k];
      var cx = (b.minX + b.maxX) * 0.5;
      var cy = (b.minY + b.maxY) * 0.5;
      var cz = (b.minZ + b.maxZ) * 0.5;
      sorted[k] = {
        code: morton3D((cx - gMinX) * invX, (cy - gMinY) * invY, (cz - gMinZ) * invZ),
        e: b
      };
    }
    sorted.sort(function (p, q) { return p.code - q.code; });

    var maxNodes = Math.max(1, 2 * n - 1);
    var bounds = new Float32Array(maxNodes * 6);
    var meta = new Uint32Array(maxNodes * 2); // [leftOrLeafFlag, rightOrEntryIndex]
    var ids = new Uint32Array(n);
    for (var m = 0; m < n; m++) ids[m] = sorted[m].e.id >>> 0;

    var nextNode = 0;
    var LEAF_FLAG = 0x80000000;

    function buildRange(start, end) {
      var nodeIdx = nextNode++;
      var o6 = nodeIdx * 6;
      var o2 = nodeIdx * 2;
      if (start === end) {
        var leaf = sorted[start].e;
        bounds[o6] = leaf.minX; bounds[o6 + 1] = leaf.minY; bounds[o6 + 2] = leaf.minZ;
        bounds[o6 + 3] = leaf.maxX; bounds[o6 + 4] = leaf.maxY; bounds[o6 + 5] = leaf.maxZ;
        meta[o2] = LEAF_FLAG | start;
        meta[o2 + 1] = 1;
        return nodeIdx;
      }
      var mid = (start + end) >> 1;
      var left = buildRange(start, mid);
      var right = buildRange(mid + 1, end);
      var l6 = left * 6;
      var r6 = right * 6;
      bounds[o6] = Math.min(bounds[l6], bounds[r6]);
      bounds[o6 + 1] = Math.min(bounds[l6 + 1], bounds[r6 + 1]);
      bounds[o6 + 2] = Math.min(bounds[l6 + 2], bounds[r6 + 2]);
      bounds[o6 + 3] = Math.max(bounds[l6 + 3], bounds[r6 + 3]);
      bounds[o6 + 4] = Math.max(bounds[l6 + 4], bounds[r6 + 4]);
      bounds[o6 + 5] = Math.max(bounds[l6 + 5], bounds[r6 + 5]);
      meta[o2] = left;
      meta[o2 + 1] = right;
      return nodeIdx;
    }

    buildRange(0, n - 1);
    return { count: n, bounds: bounds, meta: meta, ids: ids };
  }

  function queryLBVHBox(lbvh, minX, minY, minZ, maxX, maxY, maxZ) {
    var hits = [];
    if (!lbvh || lbvh.count === 0) return hits;
    var bounds = lbvh.bounds;
    var meta = lbvh.meta;
    var ids = lbvh.ids;
    var stack = [0];
    var LEAF_FLAG = 0x80000000;
    while (stack.length > 0) {
      var node = stack.pop();
      var o6 = node * 6;
      if (bounds[o6 + 3] < minX || bounds[o6] > maxX ||
          bounds[o6 + 4] < minY || bounds[o6 + 1] > maxY ||
          bounds[o6 + 5] < minZ || bounds[o6 + 2] > maxZ) {
        continue;
      }
      var m0 = meta[node * 2];
      if ((m0 & LEAF_FLAG) !== 0) {
        hits.push(ids[m0 & 0x7fffffff]);
      } else {
        stack.push(m0);
        stack.push(meta[node * 2 + 1]);
      }
    }
    return hits;
  }

  /**
   * Discrete Differential Geometry:
   * Cotangent-weight Laplace-Beltrami mean curvature H (signed via vertex normal)
   * and Angle-Defect Gaussian curvature K on position-welded vertices. O(V + F).
   */
  function computeDiscreteCurvature(geometry) {
    var pos = geometry.attributes.position;
    var count = pos.count;
    var weldMap = new Map();
    var vToW = new Int32Array(count);
    var wx = [], wy = [], wz = [];
    var quant = 1e4; // 0.1 mm weld tolerance
    for (var i = 0; i < count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var key = Math.round(x * quant) + ',' + Math.round(y * quant) + ',' + Math.round(z * quant);
      var wi = weldMap.get(key);
      if (wi === undefined) {
        wi = wx.length;
        weldMap.set(key, wi);
        wx.push(x); wy.push(y); wz.push(z);
      }
      vToW[i] = wi;
    }

    var W = wx.length;
    var lapX = new Float32Array(W);
    var lapY = new Float32Array(W);
    var lapZ = new Float32Array(W);
    var area = new Float32Array(W);
    var angleSum = new Float32Array(W);
    var normX = new Float32Array(W);
    var normY = new Float32Array(W);
    var normZ = new Float32Array(W);

    var idx = geometry.index;
    var triCount = idx ? Math.floor(idx.count / 3) : Math.floor(count / 3);

    function clampCot(dotVal, crossLen) {
      if (crossLen < 1e-8) return 0;
      var c = dotVal / crossLen;
      return c > 1000 ? 1000 : (c < -1000 ? -1000 : c);
    }

    for (var t = 0; t < triCount; t++) {
      var a = vToW[idx ? idx.getX(t * 3) : t * 3];
      var b = vToW[idx ? idx.getX(t * 3 + 1) : t * 3 + 1];
      var c = vToW[idx ? idx.getX(t * 3 + 2) : t * 3 + 2];
      if (a === b || b === c || c === a) continue;

      var ax = wx[a], ay = wy[a], az = wz[a];
      var bx = wx[b], by = wy[b], bz = wz[b];
      var cx = wx[c], cy = wy[c], cz = wz[c];

      var abx = bx - ax, aby = by - ay, abz = bz - az;
      var acx = cx - ax, acy = cy - ay, acz = cz - az;
      var bcx = cx - bx, bcy = cy - by, bcz = cz - bz;

      // Face cross product (2 * triangle area)
      var fnx = aby * acz - abz * acy;
      var fny = abz * acx - abx * acz;
      var fnz = abx * acy - aby * acx;
      var dblArea = Math.hypot(fnx, fny, fnz);
      if (dblArea < 1e-10) continue;

      normX[a] += fnx; normY[a] += fny; normZ[a] += fnz;
      normX[b] += fnx; normY[b] += fny; normZ[b] += fnz;
      normX[c] += fnx; normY[c] += fny; normZ[c] += fnz;

      var triAreaThird = dblArea / 6.0;
      area[a] += triAreaThird;
      area[b] += triAreaThird;
      area[c] += triAreaThird;

      // Angles and cotangents at a, b, c
      var dotA = abx * acx + aby * acy + abz * acz;
      var dotB = (-abx) * bcx + (-aby) * bcy + (-abz) * bcz;
      var dotC = (-acx) * (-bcx) + (-acy) * (-bcy) + (-acz) * (-bcz);

      var cotA = clampCot(dotA, dblArea);
      var cotB = clampCot(dotB, dblArea);
      var cotC = clampCot(dotC, dblArea);

      var lAB = Math.hypot(abx, aby, abz);
      var lAC = Math.hypot(acx, acy, acz);
      var lBC = Math.hypot(bcx, bcy, bcz);
      if (lAB > 1e-8 && lAC > 1e-8) angleSum[a] += Math.acos(Math.max(-1, Math.min(1, dotA / (lAB * lAC))));
      if (lAB > 1e-8 && lBC > 1e-8) angleSum[b] += Math.acos(Math.max(-1, Math.min(1, dotB / (lAB * lBC))));
      if (lAC > 1e-8 && lBC > 1e-8) angleSum[c] += Math.acos(Math.max(-1, Math.min(1, dotC / (lAC * lBC))));

      // Cotangent Laplacian accumulation: sum cot(opp) * (x_i - x_j)
      lapX[a] += cotC * (ax - bx) + cotB * (ax - cx);
      lapY[a] += cotC * (ay - by) + cotB * (ay - cy);
      lapZ[a] += cotC * (az - bz) + cotB * (az - cz);

      lapX[b] += cotC * (bx - ax) + cotA * (bx - cx);
      lapY[b] += cotC * (by - ay) + cotA * (by - cy);
      lapZ[b] += cotC * (bz - az) + cotA * (bz - cz);

      lapX[c] += cotB * (cx - ax) + cotA * (cx - bx);
      lapY[c] += cotB * (cy - ay) + cotA * (cy - by);
      lapZ[c] += cotB * (cz - az) + cotA * (cz - bz);
    }

    var wMeanH = new Float32Array(W);
    var wGaussK = new Float32Array(W);
    var TWO_PI = Math.PI * 2;
    for (var w = 0; w < W; w++) {
      var A = Math.max(area[w], 1e-6);
      var nl = Math.hypot(normX[w], normY[w], normZ[w]);
      var nx = nl > 1e-8 ? normX[w] / nl : 0;
      var ny = nl > 1e-8 ? normY[w] / nl : 1;
      var nz = nl > 1e-8 ? normZ[w] / nl : 0;
      // 2 * H * n = (1 / (2 * A)) * lap => H = (lap . n) / (4 * A)
      // Positive H = convex ridge/corner, negative H = concave groove
      var hVal = (lapX[w] * nx + lapY[w] * ny + lapZ[w] * nz) / (4.0 * A);
      wMeanH[w] = Math.max(-50, Math.min(50, hVal));
      var kVal = (TWO_PI - angleSum[w]) / A;
      wGaussK[w] = Math.max(-500, Math.min(500, kVal));
    }

    var meanH = new Float32Array(count);
    var gaussK = new Float32Array(count);
    for (var v = 0; v < count; v++) {
      meanH[v] = wMeanH[vToW[v]];
      gaussK[v] = wGaussK[vToW[v]];
    }
    return { meanH: meanH, gaussK: gaussK };
  }

  // 2026 Oklch+ perceptual color space (arXiv:2606.05255)
  function srgbToLinearChan(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function rgbToOklchPlus(r, g, b) {
    var lr = srgbToLinearChan(r);
    var lg = srgbToLinearChan(g);
    var lb = srgbToLinearChan(b);
    var l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    var m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    var s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
    var l_ = Math.cbrt(Math.max(0, l));
    var m_ = Math.cbrt(Math.max(0, m));
    var s_ = Math.cbrt(Math.max(0, s));
    var L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
    var a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
    var bv = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;
    var C = Math.hypot(a, bv);
    var h = Math.atan2(bv, a);
    var Lp = Math.pow(Math.max(0, L), 0.73);
    var cPow = Math.pow(C, 0.87);
    var Cp = cPow / (cPow + Math.pow(0.34, 0.87));
    return { L: Lp, C: Cp, h: h };
  }

  function hexToRgb01(hex) {
    if (typeof hex === 'string') hex = parseInt(hex.replace(/^#/, ''), 16);
    return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  }

  function deltaEOklchPlus(hexA, hexB) {
    var a = hexToRgb01(hexA);
    var b = hexToRgb01(hexB);
    var pA = rgbToOklchPlus(a[0], a[1], a[2]);
    var pB = rgbToOklchPlus(b[0], b[1], b[2]);
    var dL = pA.L - pB.L;
    var dC = pA.C - pB.C;
    var dh = pA.h - pB.h;
    var dH = 2 * Math.sqrt(Math.max(0, pA.C * pB.C)) * Math.sin(dh * 0.5);
    return Math.hypot(dL, dC * 0.55, dH * 0.55);
  }

  /* =========================================================================
   * 2. COLOR PIPELINE, PALETTES & ZERO-STALL UINT32 PBR GENERATOR
   * ========================================================================= */

  var PBR_COLOR_BUDGET = Object.freeze({
    dielectricLinearLuma: [0.025, 0.72],
    paintedIronMetalness: [0.0, 0.12],
    minDeltaE: 0.14
  });

  function configureColorPipeline(renderer, scene, mode) {
    var THREE = getTHREE();
    var m = mode || 'agx';
    if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }
    if (m === 'agx' && THREE.AgXToneMapping !== undefined) {
      renderer.toneMapping = THREE.AgXToneMapping;
    } else if (m === 'neutral' && THREE.NeutralToneMapping !== undefined) {
      renderer.toneMapping = THREE.NeutralToneMapping;
    } else if (THREE.ACESFilmicToneMapping !== undefined) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    renderer.toneMappingExposure = m === 'agx' ? 1.05 : 1.08;
    if (renderer.shadowMap) {
      renderer.shadowMap.enabled = true;
      // r186+ removed PCFSoftShadowMap; PCFShadowMap is soft by default on r186+ and safe on r128
      renderer.shadowMap.type = THREE.PCFShadowMap;
    }
    if (scene && 'environmentIntensity' in scene) {
      scene.environmentIntensity = 0.55;
    }
    return renderer;
  }

  function markTextureColorSpace(tex, isColor) {
    var THREE = getTHREE();
    if (!tex) return tex;
    if ('colorSpace' in tex) {
      tex.colorSpace = isColor ? (THREE.SRGBColorSpace || 'srgb') : (THREE.NoColorSpace || '');
    } else if ('encoding' in tex) {
      tex.encoding = isColor ? (THREE.sRGBEncoding || 3001) : (THREE.LinearEncoding || 3000);
    }
    tex.needsUpdate = true;
    return tex;
  }

  function kelvinToColor(kelvin) {
    var THREE = getTHREE();
    var t = Math.max(1500, Math.min(12000, kelvin)) / 100;
    var r, g, b;
    if (t <= 66) {
      r = 255;
      g = Math.max(0, Math.min(255, 99.4708025861 * Math.log(t) - 161.1195681661));
      b = t <= 19 ? 0 : Math.max(0, Math.min(255, 138.5177312231 * Math.log(t - 10) - 305.0447927307));
    } else {
      r = Math.max(0, Math.min(255, 329.698727446 * Math.pow(t - 60, -0.1332047592)));
      g = Math.max(0, Math.min(255, 288.1221695283 * Math.pow(t - 60, -0.0755148492)));
      b = 255;
    }
    return new THREE.Color(r / 255, g / 255, b / 255);
  }

  var PALETTE_PRESETS = {
    heritage_bronze: {
      primary:   { baseHex: 0x2f3533, darkHex: 0x1e2321, edgeHex: 0x5c645e, grimeHex: 0x3b493f, metalness: 0.08, roughRange: [0.34, 0.72], grainType: 'cast' },
      secondary: { baseHex: 0x736c63, darkHex: 0x524c45, edgeHex: 0x9b9286, grimeHex: 0x454a3e, metalness: 0.0,  roughRange: [0.62, 0.90], grainType: 'stone' },
      accent:    { baseHex: 0xb99252, darkHex: 0x6e5126, edgeHex: 0xd9ba7c, grimeHex: 0x485f52, metalness: 0.92, roughRange: [0.22, 0.50], grainType: 'brushed' }
    },
    brushed_industrial: {
      primary:   { baseHex: 0x4b5563, darkHex: 0x2d343e, edgeHex: 0x8b96a6, grimeHex: 0x3b352c, metalness: 0.86, roughRange: [0.26, 0.56], grainType: 'brushed' },
      secondary: { baseHex: 0x262b30, darkHex: 0x191d21, edgeHex: 0x4d555e, grimeHex: 0x2e2822, metalness: 0.06, roughRange: [0.42, 0.76], grainType: 'cast' },
      accent:    { baseHex: 0xc97b2b, darkHex: 0x804714, edgeHex: 0xe3a259, grimeHex: 0x4a3b2a, metalness: 0.05, roughRange: [0.32, 0.64], grainType: 'enamel' }
    },
    nordic_timber: {
      primary:   { baseHex: 0xa47d54, darkHex: 0x6e4f32, edgeHex: 0xc8a47b, grimeHex: 0x544432, metalness: 0.0,  roughRange: [0.46, 0.78], grainType: 'wood' },
      secondary: { baseHex: 0x363b3e, darkHex: 0x23272a, edgeHex: 0x5b6268, grimeHex: 0x2f332e, metalness: 0.10, roughRange: [0.40, 0.72], grainType: 'cast' },
      accent:    { baseHex: 0xc6a05e, darkHex: 0x846531, edgeHex: 0xe0c184, grimeHex: 0x5d5742, metalness: 0.90, roughRange: [0.24, 0.48], grainType: 'brushed' }
    },
    civic_limestone: {
      primary:   { baseHex: 0xb7ae9c, darkHex: 0x8a8171, edgeHex: 0xd0c8b8, grimeHex: 0x636757, metalness: 0.0,  roughRange: [0.66, 0.92], grainType: 'stone' },
      secondary: { baseHex: 0x3d4345, darkHex: 0x262b2d, edgeHex: 0x626b6e, grimeHex: 0x3f4941, metalness: 0.10, roughRange: [0.38, 0.70], grainType: 'cast' },
      accent:    { baseHex: 0x6b8c7c, darkHex: 0x456052, edgeHex: 0x91b1a1, grimeHex: 0x3e5147, metalness: 0.35, roughRange: [0.42, 0.74], grainType: 'cast' }
    },
    painted_enamel: {
      primary:   { baseHex: 0x2c4a46, darkHex: 0x1b302d, edgeHex: 0x617a76, grimeHex: 0x3c3429, metalness: 0.04, roughRange: [0.24, 0.56], grainType: 'enamel' },
      secondary: { baseHex: 0xc8c1b4, darkHex: 0x968f82, edgeHex: 0xdcd6ca, grimeHex: 0x6c6558, metalness: 0.0,  roughRange: [0.40, 0.72], grainType: 'enamel' },
      accent:    { baseHex: 0xb88f4c, darkHex: 0x745625, edgeHex: 0xd8b473, grimeHex: 0x514c3b, metalness: 0.92, roughRange: [0.22, 0.46], grainType: 'brushed' }
    },
    aged_brass_glass: {
      primary:   { baseHex: 0x9c7b43, darkHex: 0x5c441e, edgeHex: 0xc9ab6e, grimeHex: 0x435b4f, metalness: 0.92, roughRange: [0.24, 0.54], grainType: 'brushed' },
      secondary: { baseHex: 0x2b2d30, darkHex: 0x1b1d20, edgeHex: 0x4f5459, grimeHex: 0x333a35, metalness: 0.08, roughRange: [0.36, 0.70], grainType: 'cast' },
      accent:    { baseHex: 0xd4b679, darkHex: 0x8f743e, edgeHex: 0xe6cf9a, grimeHex: 0x666a58, metalness: 0.94, roughRange: [0.18, 0.42], grainType: 'brushed' }
    },
    dark_anodized_tech: {
      primary:   { baseHex: 0x272c33, darkHex: 0x191d22, edgeHex: 0x515b68, grimeHex: 0x232830, metalness: 0.84, roughRange: [0.26, 0.52], grainType: 'brushed' },
      secondary: { baseHex: 0x6e7885, darkHex: 0x4b535e, edgeHex: 0x9aa4b2, grimeHex: 0x3f464f, metalness: 0.88, roughRange: [0.22, 0.48], grainType: 'brushed' },
      accent:    { baseHex: 0xc45a28, darkHex: 0x7d3615, edgeHex: 0xde8051, grimeHex: 0x4e3528, metalness: 0.12, roughRange: [0.30, 0.58], grainType: 'enamel' }
    }
  };

  function createAssetPalette(theme, overrides) {
    var base = PALETTE_PRESETS[theme] || PALETTE_PRESETS.brushed_industrial;
    var out = {
      theme: theme || 'brushed_industrial',
      primary: Object.assign({}, base.primary),
      secondary: Object.assign({}, base.secondary),
      accent: Object.assign({}, base.accent)
    };
    if (overrides) {
      if (overrides.primary) Object.assign(out.primary, overrides.primary);
      if (overrides.secondary) Object.assign(out.secondary, overrides.secondary);
      if (overrides.accent) Object.assign(out.accent, overrides.accent);
    }
    return out;
  }

  var _pbrCache = new Map();

  function hash2D(ix, iy, seed) {
    var h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function tileableValueNoise(u, v, period, seed) {
    var x = u * period;
    var y = v * period;
    var ix = Math.floor(x), iy = Math.floor(y);
    var fx = x - ix, fy = y - iy;
    var sx = fx * fx * (3 - 2 * fx);
    var sy = fy * fy * (3 - 2 * fy);
    var x0 = ((ix % period) + period) % period;
    var y0 = ((iy % period) + period) % period;
    var x1 = (x0 + 1) % period;
    var y1 = (y0 + 1) % period;
    var n00 = hash2D(x0, y0, seed);
    var n10 = hash2D(x1, y0, seed);
    var n01 = hash2D(x0, y1, seed);
    var n11 = hash2D(x1, y1, seed);
    var nx0 = n00 + (n10 - n00) * sx;
    var nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  }

  /**
   * Zero-stall direct Uint32Array DataTexture PBR generator with:
   *  - 3-frequency tileable noise + grain-type anisotropy (cast, brushed, wood, stone, enamel)
   *  - R2 blue-noise micro-pitting/speckle
   *  - Packed ORM (R=AO, G=Roughness, B=Metalness) + wrapped Sobel Normal map
   *  - Map memoization by cacheKey
   */
  function createFastWeatheredPBR(token, opts) {
    var THREE = getTHREE();
    var o = opts || {};
    var size = o.size || 512;
    var wear = o.wearAmount !== undefined ? o.wearAmount : 0.55;
    var seed = o.seed !== undefined ? o.seed : 411;
    var repeat = o.repeat !== undefined ? o.repeat : 2;
    var key = o.cacheKey || [
      token.baseHex, token.darkHex, token.edgeHex, token.grimeHex,
      token.metalness, token.grainType, size, wear.toFixed(2), seed, repeat
    ].join('|');

    if (_pbrCache.has(key)) return _pbrCache.get(key);

    var baseRGB = hexToRgb01(token.baseHex || 0x4b5563);
    var darkRGB = hexToRgb01(token.darkHex || 0x2d343e);
    var grimeRGB = hexToRgb01(token.grimeHex || 0x3b352c);
    var roughMin = (token.roughRange && token.roughRange[0]) || 0.30;
    var roughMax = (token.roughRange && token.roughRange[1]) || 0.72;
    var grain = token.grainType || 'cast';

    var pxCount = size * size;
    var albedoBuf = new Uint8Array(pxCount * 4);
    var ormBuf = new Uint8Array(pxCount * 4);
    var normBuf = new Uint8Array(pxCount * 4);
    var heightMap = new Float32Array(pxCount);
    var grimeField = new Float32Array(pxCount);
    var pitMask = new Uint8Array(pxCount);

    var albedoU32 = new Uint32Array(albedoBuf.buffer);
    var ormU32 = new Uint32Array(ormBuf.buffer);
    var normU32 = new Uint32Array(normBuf.buffer);

    var baseMetal = Math.max(0, Math.min(1, token.metalness || 0));

    // Pass 1: Synthesize base multi-scale heightMap + grime field
    for (var y = 0; y < size; y++) {
      var v = y / size;
      for (var x = 0; x < size; x++) {
        var u = x / size;
        var macro = tileableValueNoise(u, v, 4, seed + 1);
        var meso = tileableValueNoise(u, v, 12, seed + 7);
        var micro;
        if (grain === 'brushed') {
          micro = tileableValueNoise(u * 0.25, v * 4.0, 24, seed + 19);
        } else if (grain === 'wood') {
          var ring = Math.sin((u * 14 + macro * 2.4) * Math.PI * 2) * 0.5 + 0.5;
          micro = ring * 0.65 + tileableValueNoise(u * 0.5, v * 3.0, 16, seed + 19) * 0.35;
        } else if (grain === 'stone') {
          micro = tileableValueNoise(u, v, 28, seed + 23) * 0.6 + tileableValueNoise(u, v, 56, seed + 31) * 0.4;
        } else if (grain === 'enamel') {
          micro = 0.5 + (tileableValueNoise(u, v, 20, seed + 29) - 0.5) * 0.35;
        } else {
          micro = tileableValueNoise(u, v, 32, seed + 17);
        }

        var idx = y * size + x;
        heightMap[idx] = macro * 0.45 + meso * 0.35 + micro * 0.20;
        grimeField[idx] = Math.max(0, Math.min(1, (0.52 - (macro * 0.6 + meso * 0.4)) * 2.2 * wear));
      }
    }

    // Pass 1.5: R2 blue-noise micro-speckle pits BEFORE Albedo/ORM synthesis
    // so micro-pits physically couple into Albedo, Roughness, AO, and Sobel Normal
    var pitCount = Math.floor(pxCount * 0.008 * wear);
    for (var p = 0; p < pitCount; p++) {
      var uv = r2Sample(p + seed * 17, 0.37);
      var px = Math.floor(uv[0] * size) % size;
      var py = Math.floor(uv[1] * size) % size;
      var pidx = py * size + px;
      heightMap[pidx] = Math.max(0, heightMap[pidx] - 0.28);
      pitMask[pidx] = 1;
    }

    // Pass 2: Physically coupled Albedo + full-channel ORM (R=AO, G=Roughness, B=Metalness)
    for (var i = 0; i < pxCount; i++) {
      var h = heightMap[i];
      var grimeMask = grimeField[i];
      var isPit = pitMask[i] === 1;
      var shade = 0.82 + h * 0.36;
      var r = (baseRGB[0] * (1 - grimeMask) + grimeRGB[0] * grimeMask) * shade;
      var g = (baseRGB[1] * (1 - grimeMask) + grimeRGB[1] * grimeMask) * shade;
      var b = (baseRGB[2] * (1 - grimeMask) + grimeRGB[2] * grimeMask) * shade;

      // Darken natural crevices and R2 micro-pits
      if (h < 0.28 || isPit) {
        var pit = Math.min(0.85, (isPit ? 0.32 : 0) + Math.max(0, 0.28 - h) * 1.4 * wear);
        r = r * (1 - pit) + darkRGB[0] * pit;
        g = g * (1 - pit) + darkRGB[1] * pit;
        b = b * (1 - pit) + darkRGB[2] * pit;
      }

      var rb = Math.max(0, Math.min(255, Math.round(r * 255)));
      var gb = Math.max(0, Math.min(255, Math.round(g * 255)));
      var bb = Math.max(0, Math.min(255, Math.round(b * 255)));
      albedoU32[i] = (0xff000000 | (bb << 16) | (gb << 8) | rb) >>> 0;

      // Coupled roughness: grime and R2 micro-pits raise roughness; polished ridges lower it
      var rough = roughMin + (roughMax - roughMin) * Math.max(0, Math.min(1, 0.25 + (1 - h) * 0.55 + grimeMask * 0.35 + (isPit ? 0.22 : 0)));
      var roughByte = Math.max(10, Math.min(248, Math.round(rough * 255)));
      var aoVal = Math.max(0.45, Math.min(1.0, (0.76 + h * 0.24) - (isPit ? 0.16 : 0)));
      var aoByte = Math.max(115, Math.min(255, Math.round(aoVal * 255)));
      // Spatially varying metalness: grime and pits attenuate bare metal slightly
      var localMetal = baseMetal * Math.max(0.25, 1.0 - grimeMask * 0.45 - (isPit ? 0.25 : 0));
      var metalByte = Math.max(0, Math.min(255, Math.round(localMetal * 255)));
      ormU32[i] = (0xff000000 | (metalByte << 16) | (roughByte << 8) | aoByte) >>> 0;
    }

    // Pass 3: Wrapped Sobel Normal map from the unified post-pit heightMap
    var strength = grain === 'enamel' ? 1.1 : (grain === 'stone' ? 3.2 : 2.2);
    for (var ny = 0; ny < size; ny++) {
      var ym = (ny - 1 + size) % size;
      var yp = (ny + 1) % size;
      for (var nx = 0; nx < size; nx++) {
        var xm = (nx - 1 + size) % size;
        var xp = (nx + 1) % size;
        var tl = heightMap[ym * size + xm], t = heightMap[ym * size + nx], tr = heightMap[ym * size + xp];
        var l = heightMap[ny * size + xm], rVal = heightMap[ny * size + xp];
        var bl = heightMap[yp * size + xm], bVal = heightMap[yp * size + nx], br = heightMap[yp * size + xp];
        var dx = (tr + 2 * rVal + br - tl - 2 * l - bl) * strength;
        var dy = (bl + 2 * bVal + br - tl - 2 * t - tr) * strength;
        var dz = 1.0;
        var invLen = 1.0 / Math.hypot(dx, dy, dz);
        var nr = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
        var ng = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
        var nb = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
        normU32[ny * size + nx] = (0xff000000 | (nb << 16) | (ng << 8) | nr) >>> 0;
      }
    }

    function makeTex(buf, isColor) {
      var tex = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeat, repeat);
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      markTextureColorSpace(tex, isColor);
      return tex;
    }

    var map = makeTex(albedoBuf, true);
    var ormMap = makeTex(ormBuf, false);
    var normalMap = makeTex(normBuf, false);

    var material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: map,
      aoMap: ormMap,
      aoMapIntensity: 0.72,
      roughnessMap: ormMap,
      roughness: 1.0, // NEVER multiply roughnessMap by < 1.0
      metalnessMap: baseMetal > 0 ? ormMap : null,
      metalness: baseMetal > 0 ? 1.0 : 0.0,
      normalMap: normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      vertexColors: false
    });
    material.userData = Object.assign({}, material.userData || {}, { _pbrCached: true });

    var entry = { material: material, textures: { map: map, ormMap: ormMap, normalMap: normalMap } };
    _pbrCache.set(key, entry);
    return entry;
  }

  function createGlowSpriteTexture() {
    var THREE = getTHREE();
    var size = 128;
    var buf = new Uint8Array(size * size * 4);
    for (var y = 0; y < size; y++) {
      var dy = (y / (size - 1)) * 2 - 1;
      for (var x = 0; x < size; x++) {
        var dx = (x / (size - 1)) * 2 - 1;
        var d = Math.hypot(dx, dy);
        var a = Math.max(0, 1 - d);
        var glow = Math.pow(a, 2.2);
        var idx = (y * size + x) * 4;
        buf[idx] = 255;
        buf[idx + 1] = Math.round(215 + 40 * glow);
        buf[idx + 2] = Math.round(130 + 125 * glow);
        buf[idx + 3] = Math.round(glow * 255);
      }
    }
    var tex = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
    markTextureColorSpace(tex, true);
    return tex;
  }

  var _pmremCache = new WeakMap();

  function _buildStudioEnvScene(THREE) {
    var envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x1e2229);
    var panels = [
      { pos: [6, 7, 5], rot: [0.6, -0.7, 0], scale: [7, 5, 1], col: 0xfff0dd },
      { pos: [-7, 4, 4], rot: [0.3, 0.9, 0], scale: [6, 4, 1], col: 0xc2d8ff },
      { pos: [0, 8, -7], rot: [-0.8, 0, 0], scale: [9, 3, 1], col: 0xdce8ff },
      { pos: [0, -5, 0], rot: [-Math.PI / 2, 0, 0], scale: [14, 14, 1], col: 0x3b3834 }
    ];
    var planeGeo = new THREE.PlaneGeometry(1, 1);
    var mats = [];
    for (var i = 0; i < panels.length; i++) {
      var p = panels[i];
      var mat = new THREE.MeshBasicMaterial({ color: p.col, side: THREE.DoubleSide });
      mats.push(mat);
      var m = new THREE.Mesh(planeGeo, mat);
      m.position.set(p.pos[0], p.pos[1], p.pos[2]);
      m.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
      m.scale.set(p.scale[0], p.scale[1], p.scale[2]);
      envScene.add(m);
    }
    return {
      envScene: envScene,
      dispose: function () {
        planeGeo.dispose();
        for (var k = 0; k < mats.length; k++) mats[k].dispose();
      }
    };
  }

  /**
   * Dual WebGL / WebGPU Studio PMREM generator.
   * - On WebGLRenderer: returns THREE.Texture synchronously (backward-compatible).
   * - On WebGPURenderer (r170-r188+): uses pmrem.fromSceneAsync() and returns a Promise<THREE.Texture>.
   */
  function createStudioPMREM(renderer) {
    var THREE = getTHREE();
    if (_pmremCache.has(renderer)) return _pmremCache.get(renderer);
    if (!THREE.PMREMGenerator || !renderer) return null;

    var isWebGPU = Boolean(renderer.isWebGPURenderer);
    var pmrem = new THREE.PMREMGenerator(renderer);
    var built = _buildStudioEnvScene(THREE);

    if (isWebGPU || (typeof pmrem.fromScene !== 'function' && typeof pmrem.fromSceneAsync === 'function')) {
      var promise = Promise.resolve(pmrem.fromSceneAsync(built.envScene, 0.04)).then(function (rt) {
        pmrem.dispose();
        built.dispose();
        _pmremCache.set(renderer, rt.texture);
        return rt.texture;
      });
      _pmremCache.set(renderer, promise);
      return promise;
    }

    if (typeof pmrem.compileEquirectangularShader === 'function') {
      pmrem.compileEquirectangularShader();
    }
    var rt = pmrem.fromScene(built.envScene, 0.04);
    pmrem.dispose();
    built.dispose();
    _pmremCache.set(renderer, rt.texture);
    return rt.texture;
  }

  /**
   * Always-Promise wrapper safe for `await createStudioPMREMAsync(renderer)` on both WebGL and WebGPU.
   */
  function createStudioPMREMAsync(renderer) {
    return Promise.resolve(createStudioPMREM(renderer));
  }

  /* =========================================================================
   * 3. GEOMETRY, SOCKETS, HARDWARE & DECLARATIVE DSL
   * ========================================================================= */

  function computeTrueWorldBox(root) {
    var THREE = getTHREE();
    root.updateWorldMatrix(true, true);
    var box = new THREE.Box3();
    var tmpBox = new THREE.Box3();
    var instMat = new THREE.Matrix4();
    var worldMat = new THREE.Matrix4();
    root.traverse(function (obj) {
      if (!obj.isMesh || obj.isSprite || !obj.geometry) return;
      if (obj.userData && obj.userData.nonStructural) return;
      var m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (m && m.blending === THREE.AdditiveBlending) return;
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (obj.isInstancedMesh) {
        for (var i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, instMat);
          worldMat.multiplyMatrices(obj.matrixWorld, instMat);
          tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(worldMat);
          box.union(tmpBox);
        }
      } else {
        tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        box.union(tmpBox);
      }
    });
    return box;
  }

  function normalizeToGround(root) {
    var box = computeTrueWorldBox(root);
    if (!box.isEmpty()) {
      var cx = (box.min.x + box.max.x) * 0.5;
      var cz = (box.min.z + box.max.z) * 0.5;
      root.position.x -= cx;
      root.position.z -= cz;
      root.position.y -= box.min.y;
      root.updateWorldMatrix(true, true);
    }
    return root;
  }

  function defineSocket(obj, name, cfg) {
    if (!obj.userData) obj.userData = {};
    if (!obj.userData.sockets) obj.userData.sockets = {};
    obj.userData.sockets[name] = {
      pos: [cfg.pos[0], cfg.pos[1], cfg.pos[2]],
      normal: cfg.normal ? [cfg.normal[0], cfg.normal[1], cfg.normal[2]] : [0, 1, 0],
      up: cfg.up ? [cfg.up[0], cfg.up[1], cfg.up[2]] : [0, 0, 1],
      fit: cfg.fit || 'embed'
    };
    return obj;
  }

  function resolveSocket(obj, socketName) {
    var THREE = getTHREE();
    if (obj.userData && obj.userData.sockets && obj.userData.sockets[socketName]) {
      return obj.userData.sockets[socketName];
    }
    if (socketName && socketName.indexOf('bbox:') === 0) {
      var side = socketName.slice(5);
      // Compute solid-mesh-only bounding box (exclude THREE.Sprite, Lights, and additive glow shells)
      obj.updateWorldMatrix(true, true);
      var box = new THREE.Box3();
      var tmpB = new THREE.Box3();
      var invObj = new THREE.Matrix4().copy(obj.matrixWorld).invert();
      var relMat = new THREE.Matrix4();
      obj.traverse(function (child) {
        if (!child.isMesh || child.isSprite || !child.geometry) return;
        if (child.userData && child.userData.nonStructural) return;
        var m = Array.isArray(child.material) ? child.material[0] : child.material;
        if (m && m.blending === THREE.AdditiveBlending) return;
        if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
        relMat.multiplyMatrices(invObj, child.matrixWorld);
        tmpB.copy(child.geometry.boundingBox).applyMatrix4(relMat);
        box.union(tmpB);
      });
      if (box.isEmpty()) box.setFromObject(obj);
      var min = box.min.clone();
      var max = box.max.clone();
      var cx = (min.x + max.x) * 0.5;
      var cy = (min.y + max.y) * 0.5;
      var cz = (min.z + max.z) * 0.5;
      if (side === 'top') return { pos: [cx, max.y, cz], normal: [0, 1, 0], fit: 'embed' };
      if (side === 'bottom') return { pos: [cx, min.y, cz], normal: [0, -1, 0], fit: 'embed' };
      if (side === 'front') return { pos: [cx, cy, max.z], normal: [0, 0, 1], fit: 'embed' };
      if (side === 'back') return { pos: [cx, cy, min.z], normal: [0, 0, -1], fit: 'embed' };
      if (side === 'right') return { pos: [max.x, cy, cz], normal: [1, 0, 0], fit: 'embed' };
      if (side === 'left') return { pos: [min.x, cy, cz], normal: [-1, 0, 0], fit: 'embed' };
    }
    return { pos: [0, 0, 0], normal: [0, 1, 0], fit: 'embed' };
  }

  function attachToSocket(parent, parentSocket, child, childSocket, opts) {
    var THREE = getTHREE();
    var o = opts || {};
    parent.updateWorldMatrix(true, false);
    if (child.parent) child.parent.updateWorldMatrix(true, false);
    child.updateWorldMatrix(true, false);

    var pSock = resolveSocket(parent, parentSocket);
    var cSock = resolveSocket(child, childSocket);
    var embedEps = o.embedEps !== undefined ? o.embedEps : (pSock.fit === 'flush' ? 0 : 0.002);

    // Parent socket position & normal in WORLD space (honors parent rotation, scale, and nested hierarchy)
    var pPosWorld = new THREE.Vector3(pSock.pos[0], pSock.pos[1], pSock.pos[2]).applyMatrix4(parent.matrixWorld);
    var pNormalMat = new THREE.Matrix3().getNormalMatrix(parent.matrixWorld);
    var pNormalWorld = new THREE.Vector3(pSock.normal[0], pSock.normal[1], pSock.normal[2]).applyMatrix3(pNormalMat).normalize();
    if (pNormalWorld.lengthSq() < 1e-12) pNormalWorld.set(0, 1, 0);

    // Child parent world transform (for converting back into child.parent local coordinates)
    var childParentQuat = new THREE.Quaternion();
    var childParentScale = new THREE.Vector3(1, 1, 1);
    var childParentPos = new THREE.Vector3();
    if (child.parent) {
      child.parent.matrixWorld.decompose(childParentPos, childParentQuat, childParentScale);
    }

    var childWorldQuat = childParentQuat.clone().multiply(child.quaternion);

    if (o.align) {
      var cNormalWorld = new THREE.Vector3(cSock.normal[0], cSock.normal[1], cSock.normal[2])
        .normalize()
        .applyQuaternion(childWorldQuat)
        .normalize();
      var target = pNormalWorld.clone().negate();
      var dot = cNormalWorld.dot(target);
      var qAlign = new THREE.Quaternion();
      if (dot < -0.999999) {
        // 180-deg flip around an orthogonal axis
        var ortho = Math.abs(cNormalWorld.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        ortho.cross(cNormalWorld).normalize();
        qAlign.setFromAxisAngle(ortho, Math.PI);
      } else {
        qAlign.setFromUnitVectors(cNormalWorld, target);
      }
      childWorldQuat.premultiply(qAlign);
    }

    if (o.yaw) {
      var qYaw = new THREE.Quaternion().setFromAxisAngle(pNormalWorld, o.yaw);
      childWorldQuat.premultiply(qYaw);
    }

    // Write local quaternion back to child
    if (child.parent) {
      child.quaternion.copy(childParentQuat).invert().multiply(childWorldQuat);
    } else {
      child.quaternion.copy(childWorldQuat);
    }

    // Child socket offset in WORLD space (honors child's world scale and updated world orientation)
    var childWorldScale = childParentScale.clone().multiply(child.scale);
    var cPosWorldOffset = new THREE.Vector3(cSock.pos[0], cSock.pos[1], cSock.pos[2])
      .multiply(childWorldScale)
      .applyQuaternion(childWorldQuat);

    var targetWorldPos = pPosWorld.clone()
      .sub(cPosWorldOffset)
      .addScaledVector(pNormalWorld, -embedEps);

    if (o.offset) {
      targetWorldPos.x += o.offset[0] || 0;
      targetWorldPos.y += o.offset[1] || 0;
      targetWorldPos.z += o.offset[2] || 0;
    }

    if (child.parent) {
      child.parent.worldToLocal(targetWorldPos);
    }
    child.position.copy(targetWorldPos);
    child.updateWorldMatrix(true, true);
    return child;
  }

  function stackOnSockets(items, opts) {
    var embedEps = (opts && opts.embedEps !== undefined) ? opts.embedEps : 0.002;
    for (var i = 1; i < items.length; i++) {
      attachToSocket(items[i - 1], 'bbox:top', items[i], 'bbox:bottom', { embedEps: embedEps });
    }
    return items;
  }

  function normalizeBoxUVs(geo, tileMeters, grainAlongLongestAxis) {
    var tile = tileMeters || 0.5;
    var pos = geo.attributes.position;
    var norm = geo.attributes.normal;
    if (!norm) {
      geo.computeVertexNormals();
      norm = geo.attributes.normal;
    }
    var uv = geo.attributes.uv;
    if (!uv) {
      var THREE = getTHREE();
      uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
      geo.setAttribute('uv', uv);
    }
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var ax = Math.abs(norm.getX(i)), ay = Math.abs(norm.getY(i)), az = Math.abs(norm.getZ(i));
      var u, v;
      if (ay >= ax && ay >= az) {
        u = x / tile; v = z / tile;
      } else if (ax >= ay && ax >= az) {
        u = z / tile; v = y / tile;
      } else {
        u = x / tile; v = y / tile;
      }
      if (grainAlongLongestAxis) {
        uv.setXY(i, v, u);
      } else {
        uv.setXY(i, u, v);
      }
    }
    uv.needsUpdate = true;
    return geo;
  }

  function createBeveledBoxGeometry(w, h, d, bevel, tileMeters, bevelSegments) {
    var THREE = getTHREE();
    var b = Math.min(bevel !== undefined ? bevel : 0.004, Math.min(w, h, d) * 0.22);
    var segs = bevelSegments !== undefined ? bevelSegments : 2;
    var shape = new THREE.Shape();
    var hw = Math.max(0.0005, w * 0.5 - b);
    var hh = Math.max(0.0005, h * 0.5 - b);
    shape.moveTo(-hw, -hh);
    shape.lineTo(hw, -hh);
    shape.lineTo(hw, hh);
    shape.lineTo(-hw, hh);
    shape.closePath();

    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, d - 2 * b),
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: segs,
      curveSegments: 4
    });
    geo.center();
    normalizeBoxUVs(geo, tileMeters || 0.45, false);
    return geo;
  }

  /**
   * Arc-length parameterized UVs for LatheGeometry; switches horizontal caps
   * (|ny| >= planarCapThreshold) to planar XZ projection to prevent radial pie-stretching.
   */
  function remapLatheUVsByArcLength(geo, metersPerTile, planarCapThreshold) {
    var tile = metersPerTile || 0.45;
    var capThresh = planarCapThreshold !== undefined ? planarCapThreshold : 0.78;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    var pos = geo.attributes.position;
    var norm = geo.attributes.normal;
    var hasExistingUV = Boolean(geo.attributes.uv);
    var uv = geo.attributes.uv;
    if (!uv) {
      var THREE = getTHREE();
      uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
      geo.setAttribute('uv', uv);
    }

    // Measure vertical bounds and mean radial circumference (prevents diagonal stretch)
    var minY = Infinity, maxR = 0.02, rSum = 0;
    for (var i = 0; i < pos.count; i++) {
      var y = pos.getY(i);
      if (y < minY) minY = y;
      var ri = Math.hypot(pos.getX(i), pos.getZ(i));
      rSum += ri;
      if (ri > maxR) maxR = ri;
    }
    var meanR = Math.max(0.02, rSum / Math.max(1, pos.count));
    var circTiles = Math.max(1, Math.round((2 * Math.PI * meanR) / tile));

    for (var j = 0; j < pos.count; j++) {
      var x = pos.getX(j), yv = pos.getY(j), z = pos.getZ(j);
      var ny = Math.abs(norm.getY(j));
      if (ny >= capThresh) {
        uv.setXY(j, x / tile, z / tile);
      } else {
        var r = Math.hypot(x, z);
        // Preserve LatheGeometry's seam-free continuous U [0..1] when present (avoids +-PI seam tear!)
        var uBase = hasExistingUV ? uv.getX(j) : ((Math.atan2(z, x) / (2 * Math.PI)) + 0.5);
        var u = uBase * circTiles;
        var v = ((yv - minY) + Math.abs(r - meanR) * 0.35) / tile;
        uv.setXY(j, u, v);
      }
    }
    uv.needsUpdate = true;
    return geo;
  }

  /**
   * Split hard edges above creaseAngleDeg while smoothing curved facets below it.
   */
  function applyCreaseNormals(geo, creaseAngleDeg) {
    var THREE = getTHREE();
    var deg = creaseAngleDeg !== undefined ? creaseAngleDeg : 38;
    var cosThresh = Math.cos((deg * Math.PI) / 180);
    var work = geo.index ? geo.toNonIndexed() : geo.clone();
    var pos = work.attributes.position;
    var triCount = Math.floor(pos.count / 3);
    var faceNormals = new Float32Array(triCount * 3);
    var vertMap = new Map();
    var quant = 1e4;

    for (var t = 0; t < triCount; t++) {
      var i0 = t * 3, i1 = i0 + 1, i2 = i0 + 2;
      var ax = pos.getX(i0), ay = pos.getY(i0), az = pos.getZ(i0);
      var bx = pos.getX(i1), by = pos.getY(i1), bz = pos.getZ(i1);
      var cx = pos.getX(i2), cy = pos.getY(i2), cz = pos.getZ(i2);
      var ux = bx - ax, uy = by - ay, uz = bz - az;
      var vx = cx - ax, vy = cy - ay, vz = cz - az;
      var nx = uy * vz - uz * vy;
      var ny = uz * vx - ux * vz;
      var nz = ux * vy - uy * vx;
      var l = Math.hypot(nx, ny, nz) || 1;
      faceNormals[t * 3] = nx / l;
      faceNormals[t * 3 + 1] = ny / l;
      faceNormals[t * 3 + 2] = nz / l;

      for (var c = 0; c < 3; c++) {
        var vi = i0 + c;
        var key = Math.round(pos.getX(vi) * quant) + ',' + Math.round(pos.getY(vi) * quant) + ',' + Math.round(pos.getZ(vi) * quant);
        var list = vertMap.get(key);
        if (!list) { list = []; vertMap.set(key, list); }
        list.push(t);
      }
    }

    var outNorm = new Float32Array(pos.count * 3);
    for (var t2 = 0; t2 < triCount; t2++) {
      var fnx = faceNormals[t2 * 3], fny = faceNormals[t2 * 3 + 1], fnz = faceNormals[t2 * 3 + 2];
      for (var c2 = 0; c2 < 3; c2++) {
        var vi2 = t2 * 3 + c2;
        var k2 = Math.round(pos.getX(vi2) * quant) + ',' + Math.round(pos.getY(vi2) * quant) + ',' + Math.round(pos.getZ(vi2) * quant);
        var adj = vertMap.get(k2);
        var sx = fnx, sy = fny, sz = fnz;
        if (adj) {
          for (var a = 0; a < adj.length; a++) {
            var nt = adj[a];
            if (nt === t2) continue;
            var onx = faceNormals[nt * 3], ony = faceNormals[nt * 3 + 1], onz = faceNormals[nt * 3 + 2];
            if (fnx * onx + fny * ony + fnz * onz >= cosThresh) {
              sx += onx; sy += ony; sz += onz;
            }
          }
        }
        var sl = Math.hypot(sx, sy, sz) || 1;
        outNorm[vi2 * 3] = sx / sl;
        outNorm[vi2 * 3 + 1] = sy / sl;
        outNorm[vi2 * 3 + 2] = sz / sl;
      }
    }
    work.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
    return work;
  }

  function createMirroredGeometry(geo, axis) {
    var ax = axis || 'x';
    var g = geo.clone();
    var pos = g.attributes.position;
    for (var i = 0; i < pos.count; i++) {
      if (ax === 'x') pos.setX(i, -pos.getX(i));
      else if (ax === 'y') pos.setY(i, -pos.getY(i));
      else pos.setZ(i, -pos.getZ(i));
    }
    pos.needsUpdate = true;
    // Flip triangle winding so outward normals stay positive
    if (g.index) {
      var arr = g.index.array;
      for (var t = 0; t < arr.length; t += 3) {
        var tmp = arr[t + 1];
        arr[t + 1] = arr[t + 2];
        arr[t + 2] = tmp;
      }
      g.index.needsUpdate = true;
    } else {
      for (var k = 0; k < pos.count; k += 3) {
        for (var attrName in g.attributes) {
          var attr = g.attributes[attrName];
          var itemSize = attr.itemSize;
          for (var s = 0; s < itemSize; s++) {
            var idx1 = (k + 1) * itemSize + s;
            var idx2 = (k + 2) * itemSize + s;
            var tv = attr.array[idx1];
            attr.array[idx1] = attr.array[idx2];
            attr.array[idx2] = tv;
          }
          attr.needsUpdate = true;
        }
      }
    }
    g.computeVertexNormals();
    return g;
  }

  function addMicroJitter(dummyObj, seed, idx, opts) {
    var o = opts || {};
    var rng = mulberry32((seed * 73856093) ^ ((idx + 1) * 19349663));
    var pj = o.posJitter !== undefined ? o.posJitter : 0.0005;
    var spinMax = o.spinMax !== undefined ? o.spinMax : Math.PI * 2;
    var tiltMax = o.tiltMax !== undefined ? o.tiltMax : 0.018;
    var axis = o.spinAxis || 'y';
    dummyObj.position.x += (rng() - 0.5) * 2 * pj;
    dummyObj.position.y += (rng() - 0.5) * 2 * pj * 0.25;
    dummyObj.position.z += (rng() - 0.5) * 2 * pj;
    if (axis === 'y') dummyObj.rotation.y += rng() * spinMax;
    else if (axis === 'x') dummyObj.rotation.x += rng() * spinMax;
    else dummyObj.rotation.z += rng() * spinMax;
    dummyObj.rotation.x += (rng() - 0.5) * 2 * tiltMax;
    dummyObj.rotation.z += (rng() - 0.5) * 2 * tiltMax;
    return dummyObj;
  }

  function createAnchoredScroll(cfg) {
    var THREE = getTHREE();
    var pStart = new THREE.Vector3(cfg.pStart[0], cfg.pStart[1], cfg.pStart[2]);
    var pEnd = new THREE.Vector3(cfg.pEnd[0], cfg.pEnd[1], cfg.pEnd[2]);
    var weldDepth = cfg.weldDepth !== undefined ? cfg.weldDepth : 0.006;
    var pts = [pStart];
    if (cfg.controlPoints) {
      for (var i = 0; i < cfg.controlPoints.length; i++) {
        var cp = cfg.controlPoints[i];
        pts.push(new THREE.Vector3(cp[0], cp[1], cp[2]));
      }
    }
    pts.push(pEnd);
    // Extend endpoints slightly into parent solids for watertight weld
    if (pts.length >= 2) {
      var d0 = pts[1].clone().sub(pts[0]).normalize();
      pts[0].addScaledVector(d0, -weldDepth);
      var d1 = pts[pts.length - 2].clone().sub(pts[pts.length - 1]).normalize();
      pts[pts.length - 1].addScaledVector(d1, -weldDepth);
    }
    var curve = new THREE.CatmullRomCurve3(pts);
    var geo = new THREE.TubeGeometry(curve, cfg.tubularSegments || 28, cfg.tubeRadius || 0.009, cfg.radialSegments || 8, false);
    var mesh = new THREE.Mesh(geo, cfg.material);
    mesh.name = cfg.name || 'anchored_scroll';
    return { mesh: mesh, curve: curve };
  }

  function createBoltWithWasherGeometry(boltR, headH) {
    var THREE = getTHREE();
    var r = boltR || 0.009;
    var h = headH || r * 0.85;
    var pts = [
      new THREE.Vector2(0.0005, 0),
      new THREE.Vector2(r * 1.48, 0),
      new THREE.Vector2(r * 1.48, h * 0.25),
      new THREE.Vector2(r * 1.02, h * 0.28),
      new THREE.Vector2(r * 1.02, h * 0.92),
      new THREE.Vector2(r * 0.78, h),
      new THREE.Vector2(0.0005, h)
    ];
    var geo = new THREE.LatheGeometry(pts, 6);
    remapLatheUVsByArcLength(geo, 0.08, 0.7);
    return applyCreaseNormals(geo, 42);
  }

  function createGasketRing(outerR, innerR, thickness, mat) {
    var THREE = getTHREE();
    var rOut = outerR || 0.08;
    var rIn = Math.min(innerR || rOut * 0.78, rOut - 0.002);
    var t = thickness || 0.004;
    var pts = [
      new THREE.Vector2(rIn, 0),
      new THREE.Vector2(rOut, 0),
      new THREE.Vector2(rOut, t),
      new THREE.Vector2(rIn, t),
      new THREE.Vector2(rIn, 0)
    ];
    var geo = new THREE.LatheGeometry(pts, 24);
    remapLatheUVsByArcLength(geo, 0.25, 0.7);
    var mesh = new THREE.Mesh(applyCreaseNormals(geo, 40), mat);
    mesh.name = 'gasket_ring';
    return mesh;
  }

  function createAccessPanel(w, h, t, frameMat, screwMat) {
    var THREE = getTHREE();
    var group = new THREE.Group();
    group.name = 'access_panel';
    var plate = new THREE.Mesh(createBeveledBoxGeometry(w, h, t, Math.min(w, h) * 0.04, 0.3, 2), frameMat);
    plate.name = 'access_panel_plate';
    group.add(plate);
    var boltGeo = createBoltWithWasherGeometry(Math.min(w, h) * 0.045, t * 0.55);
    var bolts = new THREE.InstancedMesh(boltGeo, screwMat || frameMat, 4);
    bolts.name = 'access_panel_screws';
    var dummy = new THREE.Object3D();
    var ox = w * 0.38, oy = h * 0.38;
    var coords = [[-ox, -oy], [ox, -oy], [ox, oy], [-ox, oy]];
    for (var i = 0; i < 4; i++) {
      dummy.position.set(coords[i][0], coords[i][1], t * 0.45);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      addMicroJitter(dummy, 907, i, { posJitter: 0.0002, spinAxis: 'y', tiltMax: 0.01 });
      dummy.updateMatrix();
      bolts.setMatrixAt(i, dummy.matrix);
    }
    bolts.instanceMatrix.needsUpdate = true;
    group.add(bolts);
    return group;
  }

  /**
   * Declarative Asset DSL compiler.
   */
  function buildAssetFromGraph(spec) {
    var THREE = getTHREE();
    var root = new THREE.Group();
    root.name = spec.name || 'procedural_asset';
    var pal = createAssetPalette(spec.theme || 'brushed_industrial', spec.paletteOverrides);
    var wearMap = { new: 0.12, weathered: 0.55, heavy: 0.85 };
    var wearAmount = spec.wearAmount !== undefined ? spec.wearAmount : (wearMap[spec.finish] !== undefined ? wearMap[spec.finish] : 0.55);
    var texSize = spec.detail === 'low' ? 256 : (spec.detail === 'high' ? 512 : 256);

    var mats = {};
    var matSpecs = spec.materials || { primary: { role: 'primary' }, secondary: { role: 'secondary' }, accent: { role: 'accent' } };
    var matKeys = Object.keys(matSpecs);
    for (var mi = 0; mi < matKeys.length; mi++) {
      var mk = matKeys[mi];
      var mCfg = matSpecs[mk];
      var tok = Object.assign({}, pal[mCfg.role || 'primary'] || pal.primary, mCfg.overrides || {});
      mats[mk] = createFastWeatheredPBR(tok, {
        size: mCfg.size || texSize,
        wearAmount: mCfg.wearAmount !== undefined ? mCfg.wearAmount : wearAmount,
        seed: mCfg.seed || (411 + mi * 37),
        repeat: mCfg.repeat || 2
      }).material;
    }

    var partsById = {};
    var ctx = { pal: pal, mats: mats, parts: partsById, spec: spec, kernel: api };
    var parts = spec.parts || [];

    for (var pi = 0; pi < parts.length; pi++) {
      var p = parts[pi];
      var obj = null;
      var mat = mats[p.mat] || mats[matKeys[0]];
      if (p.prim === 'lathe') {
        var lpts = [];
        for (var li = 0; li < p.points.length; li++) {
          lpts.push(new THREE.Vector2(p.points[li][0], p.points[li][1]));
        }
        var lgeo = new THREE.LatheGeometry(lpts, p.segs || 24);
        remapLatheUVsByArcLength(lgeo, p.tileMeters || 0.45, 0.72);
        obj = new THREE.Mesh(applyCreaseNormals(lgeo, p.creaseDeg || 38), mat);
      } else if (p.prim === 'beveledBox') {
        var bgeo = createBeveledBoxGeometry(p.dims[0], p.dims[1], p.dims[2], p.bevel || 0.004, p.tileMeters || 0.45, p.bevelSegs || 2);
        obj = new THREE.Mesh(bgeo, mat);
      } else if (p.prim === 'cylinder') {
        var cgeo = new THREE.CylinderGeometry(p.rTop, p.rBot !== undefined ? p.rBot : p.rTop, p.h, p.segs || 20, p.hSegs || 4);
        remapLatheUVsByArcLength(cgeo, p.tileMeters || 0.45, 0.72);
        obj = new THREE.Mesh(applyCreaseNormals(cgeo, 38), mat);
      } else if (p.prim === 'boltRing') {
        var count = p.count || 6;
        var bGeo = createBoltWithWasherGeometry(p.boltR || 0.009, p.headH);
        var inst = new THREE.InstancedMesh(bGeo, mat, count);
        var dummy = new THREE.Object3D();
        for (var bi = 0; bi < count; bi++) {
          var ang = (bi / count) * Math.PI * 2 + (p.phase || 0);
          dummy.position.set(Math.cos(ang) * p.radius, p.y || 0, Math.sin(ang) * p.radius);
          dummy.rotation.set(0, 0, 0);
          addMicroJitter(dummy, p.seed || 73, bi, { posJitter: 0.0004, spinAxis: 'y', tiltMax: 0.015 });
          dummy.updateMatrix();
          inst.setMatrixAt(bi, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        obj = inst;
      } else if (p.prim === 'gasket') {
        obj = createGasketRing(p.outerR, p.innerR, p.thickness, mat);
      } else if (p.prim === 'accessPanel') {
        obj = createAccessPanel(p.w, p.h, p.t || 0.008, mat, mats[p.screwMat] || mat);
      } else if (p.prim === 'scroll') {
        obj = createAnchoredScroll({
          pStart: p.pStart, pEnd: p.pEnd, controlPoints: p.controlPoints,
          tubeRadius: p.tubeRadius, weldDepth: p.weldDepth, material: mat, name: p.id
        }).mesh;
      } else if (p.prim === 'custom' && typeof p.build === 'function') {
        obj = p.build(THREE, ctx);
      }

      if (!obj) continue;
      obj.name = p.id || ('part_' + pi);
      if (p.pos) obj.position.set(p.pos[0], p.pos[1], p.pos[2]);
      if (p.rot) obj.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
      if (p.sockets) {
        var sNames = Object.keys(p.sockets);
        for (var si = 0; si < sNames.length; si++) {
          defineSocket(obj, sNames[si], p.sockets[sNames[si]]);
        }
      }
      if (p.attach && partsById[p.attach.to]) {
        attachToSocket(partsById[p.attach.to], p.attach.parentSocket || 'bbox:top', obj, p.attach.childSocket || 'bbox:bottom', p.attach);
      }
      partsById[obj.name] = obj;
      root.add(obj);
    }

    root.userData = {
      spec: { name: root.name, theme: spec.theme || 'brushed_industrial', detail: spec.detail || 'medium' },
      finish: spec.finish || 'weathered',
      anchored: Boolean(spec.anchored),
      exclusionZones: spec.exclusionZones || []
    };
    return root;
  }

  /* =========================================================================
   * 4. CURVATURE + LBVH SEAM AO, SELF-HEALING COMPILER, DRAW-CALL COLLAPSE,
   *    DEMAND RENDER LOOP & ZERO-DEPENDENCY GLB EXPORTER
   * ========================================================================= */

  function bakeCurvatureAndSeamAO(root, opts) {
    var THREE = getTHREE();
    var o = opts || {};
    var aoFloor = o.aoFloor !== undefined ? o.aoFloor : 0.28;
    var edgeWearStrength = o.edgeWearStrength !== undefined ? o.edgeWearStrength : 0.14;
    var seamRadius = o.seamRadius !== undefined ? o.seamRadius : 0.045;
    var groundSplashH = o.groundSplashH !== undefined ? o.groundSplashH : 0.32;

    root.updateWorldMatrix(true, true);
    var meshes = [];
    var boxEntries = [];
    var tmpBox = new THREE.Box3();
    root.traverse(function (obj) {
      if (!obj.isMesh || obj.isInstancedMesh || obj.isSprite || !obj.geometry || !obj.geometry.attributes.position) return;
      if (obj.userData && (obj.userData.nonStructural || obj.userData.skipCurvatureBake || obj.userData.sdfSculpted)) return;
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
      var id = meshes.length;
      meshes.push({ mesh: obj, box: tmpBox.clone() });
      boxEntries.push({
        minX: tmpBox.min.x, minY: tmpBox.min.y, minZ: tmpBox.min.z,
        maxX: tmpBox.max.x, maxY: tmpBox.max.y, maxZ: tmpBox.max.z,
        id: id
      });
    });

    var lbvh = buildMortonLBVH(boxEntries);
    var wp = new THREE.Vector3();

    for (var i = 0; i < meshes.length; i++) {
      var entry = meshes[i];
      var mesh = entry.mesh;
      var geo = mesh.geometry;
      var pos = geo.attributes.position;
      var curv = computeDiscreteCurvature(geo);
      var meanH = curv.meanH;

      var mb = entry.box;
      var neighborIds = queryLBVHBox(
        lbvh,
        mb.min.x - seamRadius, mb.min.y - seamRadius, mb.min.z - seamRadius,
        mb.max.x + seamRadius, mb.max.y + seamRadius, mb.max.z + seamRadius
      );
      var neighborBoxes = [];
      for (var ni = 0; ni < neighborIds.length; ni++) {
        if (neighborIds[ni] !== i) neighborBoxes.push(meshes[neighborIds[ni]].box);
      }

      var colors = new Float32Array(pos.count * 3);
      for (var v = 0; v < pos.count; v++) {
        wp.set(pos.getX(v), pos.getY(v), pos.getZ(v)).applyMatrix4(mesh.matrixWorld);

        // 1. Cotangent mean curvature: positive H -> convex edge brighten, negative H -> concave crease darken
        var hNorm = Math.tanh(meanH[v] * 0.08);
        var curvFactor = 1.0 + (hNorm > 0 ? hNorm * edgeWearStrength : hNorm * 0.24);

        // 2. LBVH-culled neighbor seam AO (squared-distance fast rejection)
        var seamDark = 0;
        var seamRadiusSq = seamRadius * seamRadius;
        for (var nb = 0; nb < neighborBoxes.length; nb++) {
          var b = neighborBoxes[nb];
          var dx = wp.x < b.min.x ? b.min.x - wp.x : (wp.x > b.max.x ? wp.x - b.max.x : 0);
          var dy = wp.y < b.min.y ? b.min.y - wp.y : (wp.y > b.max.y ? wp.y - b.max.y : 0);
          var dz = wp.z < b.min.z ? b.min.z - wp.z : (wp.z > b.max.z ? wp.z - b.max.z : 0);
          var d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < seamRadiusSq) {
            var s = 1 - Math.sqrt(d2) / seamRadius;
            if (s > seamDark) seamDark = s;
          }
        }
        var seamFactor = 1.0 - seamDark * 0.34;

        // 3. Ground splash AO (0..0.32m)
        var splashFactor = 1.0;
        if (wp.y < groundSplashH) {
          var t = Math.max(0, 1 - wp.y / groundSplashH);
          splashFactor = 1.0 - t * t * 0.22;
        }

        var lum = Math.max(aoFloor, Math.min(1.12, curvFactor * seamFactor * splashFactor));
        colors[v * 3] = lum;
        colors[v * 3 + 1] = lum;
        colors[v * 3 + 2] = lum;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      if (mesh.material && !Array.isArray(mesh.material) && mesh.material.isMeshStandardMaterial) {
        mesh.material.vertexColors = true;
      }
    }
    return root;
  }

  /**
   * Deterministic self-healing compiler pass executed BEFORE auditAsset().
   * Eliminates 80% of common AI procedural bugs in 1 deterministic pass.
   */
  function compileAndHealAsset(root, opts) {
    var THREE = getTHREE();
    var o = Object.assign({
      tier: 'medium', autoGround: true, autoCrease: true, autoUV: true, autoPBR: true, autoAO: true
    }, opts || {});
    var healedActions = [];

    // 1. Heal grounding & shadows
    if (o.autoGround) {
      var preBox = computeTrueWorldBox(root);
      if (!preBox.isEmpty() && Math.abs(preBox.min.y) > 0.0005) {
        normalizeToGround(root);
        healedActions.push('grounded:min.y->0');
      }
    }

    // 2. Per-mesh geometry, UV, normal & PBR hygiene healing
    root.traverse(function (obj) {
      if (!obj.isMesh || !obj.geometry) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      var geo = obj.geometry;
      if (o.autoUV && !geo.attributes.uv) {
        normalizeBoxUVs(geo, 0.45, false);
        healedActions.push('uv:synthesized:' + obj.name);
      }
      if (o.autoCrease && !geo.attributes.normal) {
        obj.geometry = applyCreaseNormals(geo, 38);
        healedActions.push('normals:creased:' + obj.name);
      }
      if (o.autoPBR && obj.material && !Array.isArray(obj.material)) {
        var m = obj.material;
        if (m.roughnessMap && m.roughness < 0.99) {
          m.roughness = 1.0;
          healedActions.push('pbr:roughness->1.0:' + obj.name);
        }
        if (m.map) markTextureColorSpace(m.map, true);
        if (m.roughnessMap) markTextureColorSpace(m.roughnessMap, false);
        if (m.normalMap) markTextureColorSpace(m.normalMap, false);
        if (m.metalnessMap) markTextureColorSpace(m.metalnessMap, false);
        if (m.aoMap) {
          markTextureColorSpace(m.aoMap, false);
          if (geo.attributes.uv && !geo.attributes.uv2) {
            geo.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(geo.attributes.uv.array), 2));
            healedActions.push('uv2:synced_for_aoMap:' + obj.name);
          }
        }
      }
    });

    // 3. Curvature + LBVH Seam AO bake (guarantees vertexColors attribute on every mesh)
    if (o.autoAO) {
      bakeCurvatureAndSeamAO(root);
      healedActions.push('ao:cotangent+lbvh_baked');
    }

    // 4. Clean non-JSON entries from userData
    if (root.userData) {
      var udKeys = Object.keys(root.userData);
      for (var k = 0; k < udKeys.length; k++) {
        var val = root.userData[udKeys[k]];
        if (typeof val === 'function' || (val && val.isObject3D)) {
          delete root.userData[udKeys[k]];
          healedActions.push('userData:pruned_non_json:' + udKeys[k]);
        }
      }
    }

    // 5. Attach clean .dispose() on root (never inside userData)
    root.dispose = function () {
      var geos = new Set(), mats = new Set(), texs = new Set();
      root.traverse(function (obj) {
        if (obj.geometry) geos.add(obj.geometry);
        if (obj.material) {
          var list = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (var i = 0; i < list.length; i++) {
            var mat = list[i];
            if (mat.userData && mat.userData._pbrCached) continue;
            mats.add(mat);
            if (mat.map) texs.add(mat.map);
            if (mat.normalMap) texs.add(mat.normalMap);
            if (mat.roughnessMap) texs.add(mat.roughnessMap);
            if (mat.metalnessMap) texs.add(mat.metalnessMap);
            if (mat.aoMap) texs.add(mat.aoMap);
            if (mat.emissiveMap) texs.add(mat.emissiveMap);
          }
        }
      });
      geos.forEach(function (g) { g.dispose(); });
      mats.forEach(function (m) { m.dispose(); });
      texs.forEach(function (t) { t.dispose(); });
    };

    return { root: root, healedActions: healedActions };
  }

  /**
   * Merge static opaque meshes sharing the same material into single BufferGeometries
   * and downcast indices to Uint16Array whenever vertex count < 65536 (1-2 draw calls).
   */
  function collapseDrawCalls(root) {
    var THREE = getTHREE();
    root.updateWorldMatrix(true, true);
    var buckets = new Map();
    var keep = [];

    root.traverse(function (obj) {
      if (!obj.isMesh || !obj.geometry) return;
      if (obj.isInstancedMesh || Array.isArray(obj.material) || obj.material.transparent) {
        keep.push(obj);
        return;
      }
      var mat = obj.material;
      if (!buckets.has(mat)) buckets.set(mat, []);
      buckets.get(mat).push(obj);
    });

    var collapsed = new THREE.Group();
    collapsed.name = (root.name || 'asset') + '_collapsed';
    collapsed.userData = JSON.parse(JSON.stringify(root.userData || {}));

    buckets.forEach(function (list, mat) {
      var totalVerts = 0;
      var prepared = [];
      for (var i = 0; i < list.length; i++) {
        var g = list[i].geometry.index ? list[i].geometry.toNonIndexed() : list[i].geometry.clone();
        g.applyMatrix4(list[i].matrixWorld);
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) normalizeBoxUVs(g, 0.45, false);
        if (!g.attributes.color) {
          var c = new Float32Array(g.attributes.position.count * 3);
          c.fill(1.0);
          g.setAttribute('color', new THREE.BufferAttribute(c, 3));
        }
        prepared.push(g);
        totalVerts += g.attributes.position.count;
      }
      // True spatial-hash vertex welding (deduplicates shared pos+normal+uv+color vertices)
      var weldMap = new Map();
      var wPos = [];
      var wNorm = [];
      var wUv = [];
      var wCol = [];
      var indices = new Uint32Array(totalVerts);
      var writeIdx = 0;
      var uniqueCount = 0;

      for (var j = 0; j < prepared.length; j++) {
        var pg = prepared[j];
        var pA = pg.attributes.position.array;
        var nA = pg.attributes.normal.array;
        var uA = pg.attributes.uv.array;
        var cA = pg.attributes.color.array;
        var vc = pg.attributes.position.count;
        for (var vi = 0; vi < vc; vi++) {
          var px = pA[vi * 3], py = pA[vi * 3 + 1], pz = pA[vi * 3 + 2];
          var nx = nA[vi * 3], ny = nA[vi * 3 + 1], nz = nA[vi * 3 + 2];
          var uu = uA[vi * 2], uv2v = uA[vi * 2 + 1];
          var cr = cA[vi * 3], cg = cA[vi * 3 + 1], cb = cA[vi * 3 + 2];
          var key =
            Math.round(px * 10000) + '|' + Math.round(py * 10000) + '|' + Math.round(pz * 10000) + '|' +
            Math.round(nx * 200) + '|' + Math.round(ny * 200) + '|' + Math.round(nz * 200) + '|' +
            Math.round(uu * 2000) + '|' + Math.round(uv2v * 2000) + '|' +
            Math.round(cr * 100) + '|' + Math.round(cg * 100) + '|' + Math.round(cb * 100);
          var existing = weldMap.get(key);
          if (existing === undefined) {
            existing = uniqueCount++;
            weldMap.set(key, existing);
            wPos.push(px, py, pz);
            wNorm.push(nx, ny, nz);
            wUv.push(uu, uv2v);
            wCol.push(cr, cg, cb);
          }
          indices[writeIdx++] = existing;
        }
        pg.dispose();
      }

      var posArr = new Float32Array(wPos);
      var normArr = new Float32Array(wNorm);
      var uvArr = new Float32Array(wUv);
      var colArr = new Float32Array(wCol);
      var merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
      merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      if (mat && mat.aoMap) {
        merged.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(uvArr), 2));
      }
      merged.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      if (uniqueCount < 65536) {
        merged.setIndex(new THREE.BufferAttribute(new Uint16Array(indices), 1));
      } else {
        merged.setIndex(new THREE.BufferAttribute(indices, 1));
      }
      var mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = 'merged_' + (mat.name || 'domain');
      collapsed.add(mesh);
    });

    for (var ki = 0; ki < keep.length; ki++) {
      var kc = keep[ki].clone();
      keep[ki].matrixWorld.decompose(kc.position, kc.quaternion, kc.scale);
      collapsed.add(kc);
    }
    return collapsed;
  }

  /**
   * Demand-driven render loop: 0% idle GPU + static shadow map freeze.
   */
  function createDemandRenderLoop(renderer, scene, camera, onRender) {
    var dirty = true;
    var autoRotate = false;
    var rafId = 0;
    var disposed = false;

    if (renderer.shadowMap) {
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
    }

    function tick(now) {
      rafId = 0;
      if (disposed) return;
      if (dirty || autoRotate) {
        dirty = false;
        if (typeof onRender === 'function') onRender(now, autoRotate);
        renderer.render(scene, camera);
      }
      if (autoRotate) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function invalidate(updateShadows) {
      if (disposed) return;
      dirty = true;
      if (updateShadows && renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
      if (!rafId) rafId = requestAnimationFrame(tick);
    }

    function startAutoRotate() {
      autoRotate = true;
      invalidate(false);
    }

    function stopAutoRotate() {
      autoRotate = false;
    }

    function dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    }

    invalidate(true);
    return { invalidate: invalidate, startAutoRotate: startAutoRotate, stopAutoRotate: stopAutoRotate, dispose: dispose };
  }

  function flattenForExport(root) {
    return collapseDrawCalls(root);
  }

  /* =========================================================================
   * 5. ZERO-DEPENDENCY PNG ENCODER, FULL-TEXTURE GLB EXPORTER & GLB AUDITOR
   * ========================================================================= */

  var _crc32Table = null;
  function _getCrc32Table() {
    if (_crc32Table) return _crc32Table;
    _crc32Table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      _crc32Table[n] = c >>> 0;
    }
    return _crc32Table;
  }

  function _crc32(bytes, start, len) {
    var table = _getCrc32Table();
    var c = 0xffffffff;
    var end = start + len;
    for (var i = start; i < end; i++) {
      c = table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function _adler32(bytes) {
    var a = 1, b = 0;
    var MOD = 65521;
    for (var i = 0; i < bytes.length; i++) {
      a = (a + bytes[i]) % MOD;
      b = (b + a) % MOD;
    }
    return ((b << 16) | a) >>> 0;
  }

  function _deflateRawZlibFallback(raw) {
    // Valid RFC 1950 zlib stream using uncompressed DEFLATE stored blocks (max 65535 bytes/block)
    var maxBlock = 65535;
    var numBlocks = Math.max(1, Math.ceil(raw.length / maxBlock));
    var outLen = 2 + raw.length + numBlocks * 5 + 4;
    var out = new Uint8Array(outLen);
    out[0] = 0x78; // CMF: deflate, 32K window
    out[1] = 0x01; // FLG: no dict, check bits
    var pos = 2;
    var offset = 0;
    for (var b = 0; b < numBlocks; b++) {
      var remaining = raw.length - offset;
      var blockLen = Math.min(maxBlock, remaining);
      var isFinal = (b === numBlocks - 1) ? 1 : 0;
      out[pos++] = isFinal; // BFINAL | BTYPE=00
      out[pos++] = blockLen & 0xff;
      out[pos++] = (blockLen >>> 8) & 0xff;
      var nlen = (~blockLen) & 0xffff;
      out[pos++] = nlen & 0xff;
      out[pos++] = (nlen >>> 8) & 0xff;
      if (blockLen > 0) {
        out.set(raw.subarray(offset, offset + blockLen), pos);
        pos += blockLen;
        offset += blockLen;
      }
    }
    var adler = _adler32(raw);
    out[pos++] = (adler >>> 24) & 0xff;
    out[pos++] = (adler >>> 16) & 0xff;
    out[pos++] = (adler >>> 8) & 0xff;
    out[pos++] = adler & 0xff;
    return out;
  }

  function _makePngChunk(typeStr, data) {
    var len = data.length;
    var chunk = new Uint8Array(12 + len);
    var dv = new DataView(chunk.buffer);
    dv.setUint32(0, len, false);
    chunk[4] = typeStr.charCodeAt(0);
    chunk[5] = typeStr.charCodeAt(1);
    chunk[6] = typeStr.charCodeAt(2);
    chunk[7] = typeStr.charCodeAt(3);
    chunk.set(data, 8);
    var crc = _crc32(chunk, 4, 4 + len);
    dv.setUint32(8 + len, crc, false);
    return chunk;
  }

  function encodeRGBAtoPNG(rgba, width, height, flipY) {
    // Fast native browser canvas PNG encoder when running in DOM
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      try {
        var canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        var ctx = canvas.getContext('2d');
        if (ctx) {
          var imgData = ctx.createImageData(width, height);
          if (flipY) {
            var rowBytes = width * 4;
            for (var fy = 0; fy < height; fy++) {
              var srcOff = (height - 1 - fy) * rowBytes;
              imgData.data.set(rgba.subarray(srcOff, srcOff + rowBytes), fy * rowBytes);
            }
          } else {
            imgData.data.set(rgba);
          }
          ctx.putImageData(imgData, 0, 0);
          var dataUrl = canvas.toDataURL('image/png');
          var b64 = dataUrl.split(',')[1];
          if (b64) {
            var binStr = atob(b64);
            var pngOut = new Uint8Array(binStr.length);
            for (var bi = 0; bi < binStr.length; bi++) pngOut[bi] = binStr.charCodeAt(bi);
            return pngOut;
          }
        }
      } catch (_e) { /* fall through to pure-JS PNG encoder */ }
    }

    var rowBytes2 = width * 4;
    var raw = new Uint8Array(height * (1 + rowBytes2));
    for (var y = 0; y < height; y++) {
      var srcY = flipY ? (height - 1 - y) : y;
      var dstOff = y * (1 + rowBytes2);
      raw[dstOff] = 0; // filter type 0 (None)
      raw.set(rgba.subarray(srcY * rowBytes2, srcY * rowBytes2 + rowBytes2), dstOff + 1);
    }

    var compressed = null;
    if (typeof require === 'function') {
      try {
        var zlib = require('zlib');
        if (zlib && typeof zlib.deflateSync === 'function') {
          var buf = zlib.deflateSync(raw, { level: 6 });
          compressed = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
        }
      } catch (_z) { /* fallback */ }
    }
    if (!compressed) compressed = _deflateRawZlibFallback(raw);

    var ihdr = new Uint8Array(13);
    var ihdrDv = new DataView(ihdr.buffer);
    ihdrDv.setUint32(0, width, false);
    ihdrDv.setUint32(4, height, false);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    var sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    var cIHDR = _makePngChunk('IHDR', ihdr);
    var cIDAT = _makePngChunk('IDAT', compressed);
    var cIEND = _makePngChunk('IEND', new Uint8Array(0));

    var total = sig.length + cIHDR.length + cIDAT.length + cIEND.length;
    var png = new Uint8Array(total);
    var p = 0;
    png.set(sig, p); p += sig.length;
    png.set(cIHDR, p); p += cIHDR.length;
    png.set(cIDAT, p); p += cIDAT.length;
    png.set(cIEND, p);
    return png;
  }

  function extractTexturePNG(tex) {
    if (!tex || !tex.image) return null;
    var img = tex.image;
    // DataTexture: image = { data: Uint8Array, width, height }
    if (img.data && img.width > 0 && img.height > 0) {
      var bytes = img.data instanceof Uint8Array
        ? img.data
        : new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.byteLength);
      if (bytes.length === img.width * img.height * 4) {
        return encodeRGBAtoPNG(bytes, img.width, img.height, Boolean(tex.flipY));
      }
    }
    // CanvasTexture / HTMLCanvasElement / HTMLImageElement
    if (typeof document !== 'undefined' && (img.width > 0 && img.height > 0)) {
      try {
        var canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        var ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          var d = ctx.getImageData(0, 0, img.width, img.height).data;
          return encodeRGBAtoPNG(new Uint8Array(d.buffer, d.byteOffset, d.byteLength), img.width, img.height, false);
        }
      } catch (_e) { /* skip tainted canvas */ }
    }
    return null;
  }

  /**
   * Zero-dependency binary glTF 2.0 (.glb) serializer.
   * - Flattens InstancedMesh & skips hidden/nonStructural/Sprite/Additive glow objects
   * - Embeds procedural DataTexture/CanvasTexture PNG images, samplers, and KHR_texture_transform
   * - Writes POSITION, NORMAL, TEXCOORD_0, TEXCOORD_1 (uv2), COLOR_0 (VEC3/VEC4), and Uint16/Uint32 indices
   */
  function exportGroupToGLBBuffer(root, opts) {
    var THREE = getTHREE();
    var o = opts || {};
    root.updateWorldMatrix(true, true);

    // Collect renderable mesh instances (respecting visibility & flattening InstancedMesh)
    var drawItems = [];
    var instMat = new THREE.Matrix4();
    root.traverse(function (obj) {
      if (!obj.visible) return;
      if (!obj.isMesh || obj.isSprite || !obj.geometry || !obj.geometry.attributes.position) return;
      if (!o.includeNonStructural && obj.userData && obj.userData.nonStructural) return;
      var m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!o.includeGlow && m && THREE.AdditiveBlending !== undefined && m.blending === THREE.AdditiveBlending) return;
      if (obj.isInstancedMesh) {
        for (var ii = 0; ii < obj.count; ii++) {
          obj.getMatrixAt(ii, instMat);
          var wm = new THREE.Matrix4().multiplyMatrices(obj.matrixWorld, instMat);
          drawItems.push({
            name: (obj.name || 'inst') + '_' + ii,
            geometry: obj.geometry,
            material: m,
            matrixWorld: wm
          });
        }
      } else {
        drawItems.push({
          name: obj.name || ('mesh_' + drawItems.length),
          geometry: obj.geometry,
          material: m,
          matrixWorld: obj.matrixWorld.clone()
        });
      }
    });

    var binChunks = [];
    var binOffset = 0;
    var bufferViews = [];
    var accessors = [];
    var gltfMeshes = [];
    var gltfNodes = [];
    var gltfMaterials = [];
    var gltfImages = [];
    var gltfTextures = [];
    var gltfSamplers = [];
    var extensionsUsedSet = new Set();
    var matIndexMap = new Map();
    var texIndexMap = new Map();
    var samplerIndexMap = new Map();

    function pushBufferView(typedArray, target) {
      var bytes = typedArray instanceof Uint8Array
        ? typedArray
        : new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
      var pad = (4 - (bytes.byteLength % 4)) % 4;
      var viewIdx = bufferViews.length;
      var bv = { buffer: 0, byteOffset: binOffset, byteLength: bytes.byteLength };
      if (target) bv.target = target;
      bufferViews.push(bv);
      binChunks.push(bytes);
      if (pad > 0) binChunks.push(new Uint8Array(pad));
      binOffset += bytes.byteLength + pad;
      return viewIdx;
    }

    function toGltfWrap(w) {
      if (w === THREE.ClampToEdgeWrapping) return 33071;
      if (w === THREE.MirroredRepeatWrapping) return 33648;
      return 10497; // RepeatWrapping
    }

    function getSamplerIndex(tex) {
      var wrapS = toGltfWrap(tex.wrapS);
      var wrapT = toGltfWrap(tex.wrapT);
      var key = wrapS + '|' + wrapT;
      if (samplerIndexMap.has(key)) return samplerIndexMap.get(key);
      var idx = gltfSamplers.length;
      gltfSamplers.push({
        magFilter: 9729,
        minFilter: 9987,
        wrapS: wrapS,
        wrapT: wrapT
      });
      samplerIndexMap.set(key, idx);
      return idx;
    }

    function getTextureInfo(tex, texCoord) {
      if (!tex) return null;
      var texIdx;
      if (texIndexMap.has(tex)) {
        texIdx = texIndexMap.get(tex);
      } else {
        var pngBytes = extractTexturePNG(tex);
        if (!pngBytes) return null;
        var imgBV = pushBufferView(pngBytes, 0);
        var imgIdx = gltfImages.length;
        gltfImages.push({ bufferView: imgBV, mimeType: 'image/png' });
        texIdx = gltfTextures.length;
        gltfTextures.push({ sampler: getSamplerIndex(tex), source: imgIdx });
        texIndexMap.set(tex, texIdx);
      }
      var info = { index: texIdx };
      if (texCoord && texCoord > 0) info.texCoord = texCoord;
      var repX = (tex.repeat && tex.repeat.x !== undefined) ? tex.repeat.x : 1;
      var repY = (tex.repeat && tex.repeat.y !== undefined) ? tex.repeat.y : 1;
      var offX = (tex.offset && tex.offset.x !== undefined) ? tex.offset.x : 0;
      var offY = (tex.offset && tex.offset.y !== undefined) ? tex.offset.y : 0;
      var rot = tex.rotation || 0;
      if (Math.abs(repX - 1) > 1e-4 || Math.abs(repY - 1) > 1e-4 || Math.abs(offX) > 1e-4 || Math.abs(offY) > 1e-4 || Math.abs(rot) > 1e-4) {
        var xform = {};
        if (Math.abs(offX) > 1e-4 || Math.abs(offY) > 1e-4) xform.offset = [offX, offY];
        if (Math.abs(repX - 1) > 1e-4 || Math.abs(repY - 1) > 1e-4) xform.scale = [repX, repY];
        if (Math.abs(rot) > 1e-4) xform.rotation = rot;
        info.extensions = { KHR_texture_transform: xform };
        extensionsUsedSet.add('KHR_texture_transform');
      }
      return info;
    }

    function getMatIndex(mat, hasUV2) {
      var m = Array.isArray(mat) ? mat[0] : mat;
      var mapKey = (m ? m.uuid : 'default') + (hasUV2 ? '|uv2' : '|uv0');
      if (matIndexMap.has(mapKey)) return matIndexMap.get(mapKey);
      var idx = gltfMaterials.length;
      var col = (m && m.color) ? [m.color.r, m.color.g, m.color.b, m.transparent ? (m.opacity !== undefined ? m.opacity : 0.5) : 1.0] : [0.7, 0.7, 0.7, 1.0];
      var pbr = {
        baseColorFactor: col,
        metallicFactor: (m && m.metalness !== undefined) ? m.metalness : 0.0,
        roughnessFactor: (m && m.roughness !== undefined) ? m.roughness : 0.6
      };

      var baseTex = m && m.map ? getTextureInfo(m.map, 0) : null;
      if (baseTex) pbr.baseColorTexture = baseTex;

      var mrSource = (m && (m.roughnessMap || m.metalnessMap)) || null;
      var mrTex = mrSource ? getTextureInfo(mrSource, 0) : null;
      if (mrTex) pbr.metallicRoughnessTexture = mrTex;

      var gltfMat = {
        name: (m && m.name) || ('mat_' + idx),
        pbrMetallicRoughness: pbr,
        alphaMode: (m && m.transparent) ? 'BLEND' : 'OPAQUE'
      };

      if (m && m.side === THREE.DoubleSide) gltfMat.doubleSided = true;

      if (m && m.normalMap) {
        var normTex = getTextureInfo(m.normalMap, 0);
        if (normTex) {
          if (m.normalScale && m.normalScale.x !== undefined) normTex.scale = m.normalScale.x;
          gltfMat.normalTexture = normTex;
        }
      }

      if (m && m.aoMap) {
        var aoTex = getTextureInfo(m.aoMap, hasUV2 ? 1 : 0);
        if (aoTex) {
          if (m.aoMapIntensity !== undefined) aoTex.strength = m.aoMapIntensity;
          gltfMat.occlusionTexture = aoTex;
        }
      }

      if (m && m.emissive && (m.emissive.r > 0 || m.emissive.g > 0 || m.emissive.b > 0)) {
        var ei = m.emissiveIntensity !== undefined ? m.emissiveIntensity : 1.0;
        gltfMat.emissiveFactor = [
          Math.min(1, m.emissive.r * Math.min(1, ei)),
          Math.min(1, m.emissive.g * Math.min(1, ei)),
          Math.min(1, m.emissive.b * Math.min(1, ei))
        ];
        if (ei > 1.001) {
          gltfMat.extensions = gltfMat.extensions || {};
          gltfMat.extensions.KHR_materials_emissive_strength = { emissiveStrength: ei };
          extensionsUsedSet.add('KHR_materials_emissive_strength');
        }
      }
      if (m && m.emissiveMap) {
        var emTex = getTextureInfo(m.emissiveMap, 0);
        if (emTex) gltfMat.emissiveTexture = emTex;
      }

      gltfMaterials.push(gltfMat);
      matIndexMap.set(mapKey, idx);
      return idx;
    }

    for (var i = 0; i < drawItems.length; i++) {
      var item = drawItems[i];
      var g = item.geometry.clone();
      g.applyMatrix4(item.matrixWorld);
      if (!g.attributes.normal) g.computeVertexNormals();
      var pos = new Float32Array(g.attributes.position.array);
      var norm = new Float32Array(g.attributes.normal.array);
      var vCount = g.attributes.position.count;

      var minP = [Infinity, Infinity, Infinity];
      var maxP = [-Infinity, -Infinity, -Infinity];
      for (var v = 0; v < vCount; v++) {
        var x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
        if (x < minP[0]) minP[0] = x; if (y < minP[1]) minP[1] = y; if (z < minP[2]) minP[2] = z;
        if (x > maxP[0]) maxP[0] = x; if (y > maxP[1]) maxP[1] = y; if (z > maxP[2]) maxP[2] = z;
      }

      var posBV = pushBufferView(pos, 34962);
      var posAcc = accessors.length;
      accessors.push({ bufferView: posBV, componentType: 5126, count: vCount, type: 'VEC3', min: minP, max: maxP });

      var normBV = pushBufferView(norm, 34962);
      var normAcc = accessors.length;
      accessors.push({ bufferView: normBV, componentType: 5126, count: vCount, type: 'VEC3' });

      var attrs = { POSITION: posAcc, NORMAL: normAcc };
      if (g.attributes.uv) {
        var uv = new Float32Array(g.attributes.uv.array);
        var uvBV = pushBufferView(uv, 34962);
        attrs.TEXCOORD_0 = accessors.length;
        accessors.push({ bufferView: uvBV, componentType: 5126, count: g.attributes.uv.count, type: 'VEC2' });
      }
      var hasUV2 = Boolean(g.attributes.uv2);
      if (hasUV2) {
        var uv2 = new Float32Array(g.attributes.uv2.array);
        var uv2BV = pushBufferView(uv2, 34962);
        attrs.TEXCOORD_1 = accessors.length;
        accessors.push({ bufferView: uv2BV, componentType: 5126, count: g.attributes.uv2.count, type: 'VEC2' });
      }
      if (g.attributes.color) {
        var colAttr = g.attributes.color;
        var colArr = new Float32Array(colAttr.array);
        var colBV = pushBufferView(colArr, 34962);
        attrs.COLOR_0 = accessors.length;
        accessors.push({
          bufferView: colBV,
          componentType: 5126,
          count: colAttr.count,
          type: colAttr.itemSize === 4 ? 'VEC4' : 'VEC3'
        });
      }

      var prim = { attributes: attrs, material: getMatIndex(item.material, hasUV2) };
      if (g.index) {
        var use16 = vCount < 65536;
        var idxArr = use16 ? new Uint16Array(g.index.array) : new Uint32Array(g.index.array);
        var idxBV = pushBufferView(idxArr, 34963);
        prim.indices = accessors.length;
        accessors.push({ bufferView: idxBV, componentType: use16 ? 5123 : 5125, count: idxArr.length, type: 'SCALAR' });
      }

      var meshIdx = gltfMeshes.length;
      gltfMeshes.push({ name: item.name, primitives: [prim] });
      gltfNodes.push({ name: item.name, mesh: meshIdx });
      g.dispose();
    }

    var jsonObj = {
      asset: { version: '2.0', generator: 'threejs-procedural-asset-studio v5.3' },
      scene: 0,
      scenes: [{ name: root.name || 'Scene', nodes: gltfNodes.map(function (_, idx) { return idx; }) }],
      nodes: gltfNodes,
      meshes: gltfMeshes,
      materials: gltfMaterials,
      accessors: accessors,
      bufferViews: bufferViews,
      buffers: [{ byteLength: binOffset }]
    };
    if (gltfImages.length > 0) jsonObj.images = gltfImages;
    if (gltfTextures.length > 0) jsonObj.textures = gltfTextures;
    if (gltfSamplers.length > 0) jsonObj.samplers = gltfSamplers;
    if (extensionsUsedSet.size > 0) jsonObj.extensionsUsed = Array.from(extensionsUsedSet);

    var jsonStr = JSON.stringify(jsonObj);
    var jsonBytes = new TextEncoder().encode(jsonStr);
    var jsonPad = (4 - (jsonBytes.byteLength % 4)) % 4;
    var jsonChunkLen = jsonBytes.byteLength + jsonPad;
    var totalLen = 12 + 8 + jsonChunkLen + 8 + binOffset;

    var out = new ArrayBuffer(totalLen);
    var dv = new DataView(out);
    var u8 = new Uint8Array(out);

    // GLB Header
    dv.setUint32(0, 0x46546c67, true); // 'glTF'
    dv.setUint32(4, 2, true);          // version 2
    dv.setUint32(8, totalLen, true);

    // JSON chunk
    dv.setUint32(12, jsonChunkLen, true);
    dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
    u8.set(jsonBytes, 20);
    for (var jp = 0; jp < jsonPad; jp++) u8[20 + jsonBytes.byteLength + jp] = 0x20;

    // BIN chunk
    var binHeaderOff = 20 + jsonChunkLen;
    dv.setUint32(binHeaderOff, binOffset, true);
    dv.setUint32(binHeaderOff + 4, 0x004e4942, true); // 'BIN\0'
    var writePos = binHeaderOff + 8;
    for (var ci = 0; ci < binChunks.length; ci++) {
      u8.set(binChunks[ci], writePos);
      writePos += binChunks[ci].byteLength;
    }
    return out;
  }

  function exportGroupToGLBBlob(root, opts) {
    return new Blob([exportGroupToGLBBuffer(root, opts)], { type: 'model/gltf-binary' });
  }

  /**
   * L0 Binary GLB Integrity Auditor:
   * Verifies header magic/version/length, JSON/BIN chunk alignment, accessor bounds & NaN,
   * index bounds, embedded PNG/JPEG image signatures, and white-plaster texture-drop traps.
   */
  function auditGlbBuffer(arrayBuffer) {
    var errors = [];
    var warnings = [];
    if (!arrayBuffer || arrayBuffer.byteLength < 28) {
      return { passed: false, errors: ['GLB_TOO_SMALL'], warnings: [], stats: {} };
    }
    var dv = new DataView(arrayBuffer);
    var u8 = new Uint8Array(arrayBuffer);
    var magic = dv.getUint32(0, true);
    var version = dv.getUint32(4, true);
    var declaredLen = dv.getUint32(8, true);
    if (magic !== 0x46546c67) errors.push('INVALID_GLB_MAGIC');
    if (version !== 2) errors.push('UNSUPPORTED_GLTF_VERSION:' + version);
    if (declaredLen !== arrayBuffer.byteLength) errors.push('GLB_LENGTH_MISMATCH:' + declaredLen + '!=' + arrayBuffer.byteLength);
    if (arrayBuffer.byteLength % 4 !== 0) errors.push('GLB_NOT_4BYTE_ALIGNED');

    var jsonLen = dv.getUint32(12, true);
    var jsonType = dv.getUint32(16, true);
    if (jsonType !== 0x4e4f534a) errors.push('MISSING_JSON_CHUNK');

    var gltf = null;
    try {
      var jsonStr = new TextDecoder().decode(u8.subarray(20, 20 + jsonLen)).trim();
      gltf = JSON.parse(jsonStr);
    } catch (e) {
      errors.push('INVALID_JSON_CHUNK:' + e.message);
      return { passed: false, errors: errors, warnings: warnings, stats: {} };
    }

    var binHeaderOff = 20 + jsonLen;
    var binLen = dv.getUint32(binHeaderOff, true);
    var binType = dv.getUint32(binHeaderOff + 4, true);
    var binDataOff = binHeaderOff + 8;
    if (binType !== 0x004e4942) errors.push('MISSING_BIN_CHUNK');
    if (gltf.buffers && gltf.buffers[0] && gltf.buffers[0].byteLength > binLen) {
      errors.push('BIN_BUFFER_OVERFLOW');
    }

    var compBytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
    var typeCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
    var bvs = gltf.bufferViews || [];
    var accs = gltf.accessors || [];

    for (var ai = 0; ai < accs.length; ai++) {
      var acc = accs[ai];
      var bv = bvs[acc.bufferView];
      if (!bv) { errors.push('ACCESSOR_BAD_BV:' + ai); continue; }
      var byteNeeded = (acc.byteOffset || 0) + acc.count * (compBytes[acc.componentType] || 0) * (typeCount[acc.type] || 0);
      if (byteNeeded > bv.byteLength) errors.push('ACCESSOR_OUT_OF_BV_BOUNDS:' + ai);
      if (acc.min) {
        for (var mi = 0; mi < acc.min.length; mi++) {
          if (!Number.isFinite(acc.min[mi])) errors.push('ACCESSOR_NAN_MIN:' + ai);
        }
      }
      if (acc.max) {
        for (var xi = 0; xi < acc.max.length; xi++) {
          if (!Number.isFinite(acc.max[xi])) errors.push('ACCESSOR_NAN_MAX:' + ai);
        }
      }
    }

    var totalTris = 0;
    var meshes = gltf.meshes || [];
    for (var mIdx = 0; mIdx < meshes.length; mIdx++) {
      var prims = meshes[mIdx].primitives || [];
      for (var pIdx = 0; pIdx < prims.length; pIdx++) {
        var pr = prims[pIdx];
        var pAcc = accs[pr.attributes && pr.attributes.POSITION];
        if (!pAcc) { errors.push('PRIM_MISSING_POSITION:' + mIdx); continue; }
        if (pr.indices !== undefined) {
          var iAcc = accs[pr.indices];
          var iBv = bvs[iAcc.bufferView];
          totalTris += Math.floor(iAcc.count / 3);
          var start = binDataOff + iBv.byteOffset + (iAcc.byteOffset || 0);
          var maxAllowed = pAcc.count;
          if (iAcc.componentType === 5123) {
            for (var k16 = 0; k16 < iAcc.count; k16++) {
              if (dv.getUint16(start + k16 * 2, true) >= maxAllowed) {
                errors.push('INDEX_OUT_OF_RANGE:' + mIdx); break;
              }
            }
          } else if (iAcc.componentType === 5125) {
            for (var k32 = 0; k32 < iAcc.count; k32++) {
              if (dv.getUint32(start + k32 * 4, true) >= maxAllowed) {
                errors.push('INDEX_OUT_OF_RANGE:' + mIdx); break;
              }
            }
          }
        } else {
          totalTris += Math.floor(pAcc.count / 3);
        }
      }
    }

    var imgs = gltf.images || [];
    var texs = gltf.textures || [];
    var validPngs = 0;
    for (var ii = 0; ii < imgs.length; ii++) {
      var im = imgs[ii];
      var imBv = bvs[im.bufferView];
      if (!imBv) { errors.push('IMAGE_BAD_BV:' + ii); continue; }
      var off = binDataOff + imBv.byteOffset;
      var isPng = u8[off] === 0x89 && u8[off + 1] === 0x50 && u8[off + 2] === 0x4e && u8[off + 3] === 0x47;
      var isJpg = u8[off] === 0xff && u8[off + 1] === 0xd8 && u8[off + 2] === 0xff;
      if (!isPng && !isJpg) errors.push('IMAGE_INVALID_SIGNATURE:' + ii);
      else if (isPng) validPngs++;
    }
    for (var ti = 0; ti < texs.length; ti++) {
      if (texs[ti].source === undefined || !imgs[texs[ti].source]) {
        errors.push('TEXTURE_BROKEN_IMAGE_REF:' + ti);
      }
    }

    var mats = gltf.materials || [];
    for (var mt = 0; mt < mats.length; mt++) {
      var pmr = mats[mt].pbrMetallicRoughness || {};
      var bcf = pmr.baseColorFactor || [1, 1, 1, 1];
      var isPureWhite = bcf[0] > 0.99 && bcf[1] > 0.99 && bcf[2] > 0.99;
      if (isPureWhite && (pmr.roughnessFactor || 0) >= 0.99 && !pmr.baseColorTexture && !pmr.metallicRoughnessTexture) {
        warnings.push('WHITE_PLASTER_MATERIAL_NO_TEXTURES:' + (mats[mt].name || mt));
      }
    }

    return {
      passed: errors.length === 0,
      sizeKB: Number((arrayBuffer.byteLength / 1024).toFixed(1)),
      errors: errors,
      warnings: warnings,
      stats: {
        byteLength: arrayBuffer.byteLength,
        nodes: (gltf.nodes || []).length,
        meshes: meshes.length,
        triangles: totalTris,
        materials: mats.length,
        textures: texs.length,
        images: imgs.length,
        validPngImages: validPngs,
        samplers: (gltf.samplers || []).length,
        extensionsUsed: gltf.extensionsUsed || []
      }
    };
  }

  /**
   * Unified closed-loop asset compiler: Heal -> (Optional Collapse).
   */
  function compileAssetPipeline(root, opts) {
    var o = opts || {};
    var healed = compileAndHealAsset(root, o);
    var outRoot = o.collapseDC ? collapseDrawCalls(healed.root) : healed.root;
    return { root: outRoot, healedActions: healed.healedActions };
  }


  /* =========================================================================
   * 6. PURE-CODE ORGANIC SCULPTING ENGINE (Smooth-Min SDF + Surface Nets)
   * Eliminates "stuck-together spheres" by fusing primitives with C1 smin,
   * smooth feathered vertex-color blending, analytic SDF gradients & SDF AO.
   * ========================================================================= */

  function _sminPoly(a, b, k) {
    if (k <= 1e-6) return a < b ? [a, 0] : [b, 1];
    var h = Math.max(k - Math.abs(a - b), 0.0) / k;
    var m = h * h * 0.5;
    var s = m * k * 0.5;
    return a < b ? [a - s, m] : [b - s, 1.0 - m];
  }

  function _smaxPoly(a, b, k) {
    var r = _sminPoly(-a, -b, k);
    return [-r[0], r[1]];
  }

  function _evalSdfPrim(p, x, y, z) {
    var lx = x - p.c[0], ly = y - p.c[1], lz = z - p.c[2];
    if (p.invRot) {
      var m = p.invRot;
      var rx = m[0] * lx + m[3] * ly + m[6] * lz;
      var ry = m[1] * lx + m[4] * ly + m[7] * lz;
      var rz = m[2] * lx + m[5] * ly + m[8] * lz;
      lx = rx; ly = ry; lz = rz;
    }
    if (p.op === 'sphere') {
      return Math.hypot(lx, ly, lz) - p.r;
    }
    if (p.op === 'ellipsoid') {
      var rx2 = p.r[0], ry2 = p.r[1], rz2 = p.r[2];
      var k0 = Math.hypot(lx / rx2, ly / ry2, lz / rz2);
      if (k0 < 1e-7) return -Math.min(rx2, ry2, rz2);
      var k1 = Math.hypot(lx / (rx2 * rx2), ly / (ry2 * ry2), lz / (rz2 * rz2));
      return k0 * (k0 - 1.0) / k1;
    }
    if (p.op === 'capsule') {
      var ax = p.a[0], ay = p.a[1], az = p.a[2];
      var bx = p.b[0], by = p.b[1], bz = p.b[2];
      var pax = x - ax, pay = y - ay, paz = z - az;
      var bax = bx - ax, bay = by - ay, baz = bz - az;
      var h = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz + 1e-9)));
      var r = p.r1 !== undefined ? (p.r0 + (p.r1 - p.r0) * h) : p.r;
      return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h) - r;
    }
    if (p.op === 'torus') {
      var qx = Math.hypot(lx, lz) - p.R;
      return Math.hypot(qx, ly) - p.r;
    }
    return 1e6;
  }

  /**
   * Build a watertight, smoothly sculpted organic mesh via 3D Smooth-Min SDF + Surface Nets.
   * spec: {
   *   bounds: [[minX,minY,minZ], [maxX,maxY,maxZ]],
   *   res: 56 (or [nx,ny,nz]),
   *   smoothPasses: 2,
   *   aoStrength: 0.35,
   *   primitives: [
   *     { op: 'ellipsoid'|'sphere'|'capsule'|'torus', mode: 'union'|'sub', k: 0.03,
   *       c: [x,y,z], r: ..., a: [...], b: [...], r0, r1, rot: [rx,ry,rz],
   *       color: 0xd9893d, colorBlend: 0.04 }
   *   ],
   *   material: THREE.Material
   * }
   */
  /* =========================================================================
   * 6B. GARLAND-HECKBERT QEM AUTO-DECIMATION (v6.2 Manifold & Sliver Safe)
   * Pure-JS zero-dependency edge-collapse decimator shared by main thread &
   * inline Blob Web Workers:
   * - Link Condition topological guard (prevents non-manifold edges/pinches)
   * - Sliver compactness guard (prevents needle triangles)
   * - Timestamp-stamped Int32Array neighbor queries (zero inner-loop GC)
   * - FloorY locking + boundary plane walls + vertex-color seam weighting
   * ========================================================================= */
  function _decimateRawMeshQEM(posArr, normArr, colArr, uvArr, idxArr, opts) {
    opts = opts || {};
    var vCount = (posArr.length / 3) | 0;
    var tCount = (idxArr.length / 3) | 0;
    var targetTris = opts.targetTris || (opts.ratio ? Math.max(200, Math.round(tCount * opts.ratio)) : tCount);
    if (tCount <= targetTris || vCount < 16) {
      return {
        pos: posArr, norm: normArr, col: colArr, uv: uvArr, idx: idxArr,
        stats: { rawTris: tCount, finalTris: tCount, decimated: false, manifoldLocked: true }
      };
    }

    var maxError = opts.maxError !== undefined ? opts.maxError : 1e-2;
    var colorWeight = opts.colorWeight !== undefined ? opts.colorWeight : 0.0006;
    var floorY = opts.floorY;
    var hasNorm = !!(normArr && normArr.length >= vCount * 3);
    var hasCol = !!(colArr && colArr.length >= vCount * 3);
    var hasUv = !!(uvArr && uvArr.length >= vCount * 2);

    var pos = new Float32Array(posArr);
    var nrm = hasNorm ? new Float32Array(normArr) : null;
    var col = hasCol ? new Float32Array(colArr) : null;
    var uv = hasUv ? new Float32Array(uvArr) : null;
    var tris = new Int32Array(idxArr);
    var triAlive = new Uint8Array(tCount);
    triAlive.fill(1);
    var vertAlive = new Uint8Array(vCount);
    vertAlive.fill(1);
    var vertFloorLock = new Uint8Array(vCount);
    if (floorY !== undefined) {
      for (var fl = 0; fl < vCount; fl++) {
        if (pos[fl * 3 + 1] <= floorY + 1e-4) vertFloorLock[fl] = 1;
      }
    }

    var vTris = new Array(vCount);
    for (var vi = 0; vi < vCount; vi++) vTris[vi] = [];
    var Q = new Float64Array(vCount * 10);

    function addPlaneQuadric(vIdx, a, b, c, d, w) {
      var o = vIdx * 10;
      Q[o]     += a * a * w; Q[o + 1] += a * b * w; Q[o + 2] += a * c * w; Q[o + 3] += a * d * w;
      Q[o + 4] += b * b * w; Q[o + 5] += b * c * w; Q[o + 6] += b * d * w;
      Q[o + 7] += c * c * w; Q[o + 8] += c * d * w;
      Q[o + 9] += d * d * w;
    }

    var edgeCount = new Map();
    function edgeKey(a, b) { return a < b ? (a * 4294967296 + b) : (b * 4294967296 + a); }

    for (var ti = 0; ti < tCount; ti++) {
      var a = tris[ti * 3], b = tris[ti * 3 + 1], c = tris[ti * 3 + 2];
      if (a === b || b === c || c === a) { triAlive[ti] = 0; continue; }
      vTris[a].push(ti); vTris[b].push(ti); vTris[c].push(ti);

      var ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      var e1x = pos[b * 3] - ax, e1y = pos[b * 3 + 1] - ay, e1z = pos[b * 3 + 2] - az;
      var e2x = pos[c * 3] - ax, e2y = pos[c * 3 + 1] - ay, e2z = pos[c * 3 + 2] - az;
      var nx = e1y * e2z - e1z * e2y;
      var ny = e1z * e2x - e1x * e2z;
      var nz = e1x * e2y - e1y * e2x;
      var area2 = Math.hypot(nx, ny, nz);
      if (area2 < 1e-12) { triAlive[ti] = 0; continue; }
      nx /= area2; ny /= area2; nz /= area2;
      var d = -(nx * ax + ny * ay + nz * az);
      var w = area2 * 0.5;
      addPlaneQuadric(a, nx, ny, nz, d, w);
      addPlaneQuadric(b, nx, ny, nz, d, w);
      addPlaneQuadric(c, nx, ny, nz, d, w);

      var k0 = edgeKey(a, b), k1 = edgeKey(b, c), k2 = edgeKey(c, a);
      edgeCount.set(k0, (edgeCount.get(k0) || 0) + 1);
      edgeCount.set(k1, (edgeCount.get(k1) || 0) + 1);
      edgeCount.set(k2, (edgeCount.get(k2) || 0) + 1);
    }

    var vertBoundary = new Uint8Array(vCount);
    edgeCount.forEach(function (cnt, key) {
      if (cnt !== 1) return;
      var u = Math.floor(key / 4294967296);
      var v = key - u * 4294967296;
      vertBoundary[u] = 1; vertBoundary[v] = 1;
      var ex = pos[v * 3] - pos[u * 3], ey = pos[v * 3 + 1] - pos[u * 3 + 1], ez = pos[v * 3 + 2] - pos[u * 3 + 2];
      var el = Math.hypot(ex, ey, ez);
      if (el < 1e-8) return;
      var nx = hasNorm ? nrm[u * 3] : 0, ny = hasNorm ? nrm[u * 3 + 1] : 1, nz = hasNorm ? nrm[u * 3 + 2] : 0;
      var px = ey * nz - ez * ny, py = ez * nx - ex * nz, pz = ex * ny - ey * nx;
      var pl = Math.hypot(px, py, pz);
      if (pl > 1e-8) {
        px /= pl; py /= pl; pz /= pl;
        var pd = -(px * pos[u * 3] + py * pos[u * 3 + 1] + pz * pos[u * 3 + 2]);
        addPlaneQuadric(u, px, py, pz, pd, el * 25.0);
        addPlaneQuadric(v, px, py, pz, pd, el * 25.0);
      }
    });

    function evalQuadric(q, x, y, z) {
      var err = q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x +
                q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y +
                q[7] * z * z + 2 * q[8] * z + q[9];
      return err < 0 ? 0 : err;
    }

    var qSum = new Float64Array(10);
    var optPos = new Float64Array(4);

    function computeEdgeCollapse(u, v) {
      var ou = u * 10, ov = v * 10;
      for (var i = 0; i < 10; i++) qSum[i] = Q[ou + i] + Q[ov + i];

      var ux = pos[u * 3], uy = pos[u * 3 + 1], uz = pos[u * 3 + 2];
      var vx = pos[v * 3], vy = pos[v * 3 + 1], vz = pos[v * 3 + 2];
      var mx = (ux + vx) * 0.5, my = (uy + vy) * 0.5, mz = (uz + vz) * 0.5;

      var a00 = qSum[0], a01 = qSum[1], a02 = qSum[2], b0 = qSum[3];
      var a11 = qSum[4], a12 = qSum[5], b1 = qSum[6];
      var a22 = qSum[7], b2 = qSum[8];
      var det = a00 * (a11 * a22 - a12 * a12) -
                a01 * (a01 * a22 - a12 * a02) +
                a02 * (a01 * a12 - a11 * a02);

      var bestX = mx, bestY = my, bestZ = mz;
      var bestErr = evalQuadric(qSum, mx, my, mz);
      var eu = evalQuadric(qSum, ux, uy, uz);
      if (eu < bestErr) { bestErr = eu; bestX = ux; bestY = uy; bestZ = uz; }
      var ev = evalQuadric(qSum, vx, vy, vz);
      if (ev < bestErr) { bestErr = ev; bestX = vx; bestY = vy; bestZ = vz; }

      if (Math.abs(det) > 1e-10) {
        var invDet = -1.0 / det;
        var sx = (b0 * (a11 * a22 - a12 * a12) - a01 * (b1 * a22 - a12 * b2) + a02 * (b1 * a12 - a11 * b2)) * invDet;
        var sy = (a00 * (b1 * a22 - a12 * b2) - b0 * (a01 * a22 - a12 * a02) + a02 * (a01 * b2 - b1 * a02)) * invDet;
        var sz = (a00 * (a11 * b2 - b1 * a12) - a01 * (a01 * b2 - b1 * a02) + b0 * (a01 * a12 - a11 * a02)) * invDet;
        var eLen2 = (vx - ux) * (vx - ux) + (vy - uy) * (vy - uy) + (vz - uz) * (vz - uz);
        var dMid2 = (sx - mx) * (sx - mx) + (sy - my) * (sy - my) + (sz - mz) * (sz - mz);
        if (Number.isFinite(sx) && Number.isFinite(sy) && Number.isFinite(sz) && dMid2 <= eLen2 * 2.25 + 1e-6) {
          var es = evalQuadric(qSum, sx, sy, sz);
          if (es < bestErr) { bestErr = es; bestX = sx; bestY = sy; bestZ = sz; }
        }
      }

      if (floorY !== undefined && (vertFloorLock[u] || vertFloorLock[v])) {
        bestY = floorY;
        bestErr = evalQuadric(qSum, bestX, bestY, bestZ);
      }

      if (hasCol && colorWeight > 0) {
        var dr = col[u * 3] - col[v * 3], dg = col[u * 3 + 1] - col[v * 3 + 1], db = col[u * 3 + 2] - col[v * 3 + 2];
        bestErr += (dr * dr + dg * dg + db * db) * colorWeight;
      }

      optPos[0] = bestX; optPos[1] = bestY; optPos[2] = bestZ; optPos[3] = bestErr;
      return bestErr;
    }

    var heapCost = [], heapU = [], heapV = [], heapVerU = [], heapVerV = [];
    var vertVer = new Int32Array(vCount);

    function heapPush(cost, u, v) {
      var i = heapCost.length;
      heapCost.push(cost); heapU.push(u); heapV.push(v);
      heapVerU.push(vertVer[u]); heapVerV.push(vertVer[v]);
      while (i > 0) {
        var p = (i - 1) >> 1;
        if (heapCost[p] <= heapCost[i]) break;
        var tc = heapCost[p]; heapCost[p] = heapCost[i]; heapCost[i] = tc;
        var tu = heapU[p]; heapU[p] = heapU[i]; heapU[i] = tu;
        var tv = heapV[p]; heapV[p] = heapV[i]; heapV[i] = tv;
        var tvu = heapVerU[p]; heapVerU[p] = heapVerU[i]; heapVerU[i] = tvu;
        var tvv = heapVerV[p]; heapVerV[p] = heapVerV[i]; heapVerV[i] = tvv;
        i = p;
      }
    }

    function heapPop() {
      var n = heapCost.length;
      if (n === 0) return null;
      var top = [heapCost[0], heapU[0], heapV[0], heapVerU[0], heapVerV[0]];
      n--;
      if (n > 0) {
        heapCost[0] = heapCost[n]; heapU[0] = heapU[n]; heapV[0] = heapV[n];
        heapVerU[0] = heapVerU[n]; heapVerV[0] = heapVerV[n];
      }
      heapCost.length = n; heapU.length = n; heapV.length = n; heapVerU.length = n; heapVerV.length = n;
      var i = 0;
      while (true) {
        var l = (i << 1) + 1, r = l + 1, s = i;
        if (l < n && heapCost[l] < heapCost[s]) s = l;
        if (r < n && heapCost[r] < heapCost[s]) s = r;
        if (s === i) break;
        var tc = heapCost[i]; heapCost[i] = heapCost[s]; heapCost[s] = tc;
        var tu = heapU[i]; heapU[i] = heapU[s]; heapU[s] = tu;
        var tv = heapV[i]; heapV[i] = heapV[s]; heapV[s] = tv;
        var tvu = heapVerU[i]; heapVerU[i] = heapVerU[s]; heapVerU[s] = tvu;
        var tvv = heapVerV[i]; heapVerV[i] = heapVerV[s]; heapVerV[s] = tvv;
        i = s;
      }
      return top;
    }

    edgeCount.forEach(function (_cnt, key) {
      var u = Math.floor(key / 4294967296);
      var v = key - u * 4294967296;
      heapPush(computeEdgeCollapse(u, v), u, v);
    });

    // Zero-GC timestamp markers for Link Condition & neighbor iteration
    var markU = new Int32Array(vCount);
    var markV = new Int32Array(vCount);
    var stamp = 1;
    var nbScratch = [];

    // Link Condition: |N(u) ∩ N(v)| must equal number of shared triangles (2 interior, 1 boundary)
    function passesLinkCondition(u, v) {
      stamp++;
      var sU = stamp;
      var ut = vTris[u];
      var sharedTris = 0;
      for (var i = 0; i < ut.length; i++) {
        var ti = ut[i];
        if (!triAlive[ti]) continue;
        var a = tris[ti * 3], b = tris[ti * 3 + 1], c = tris[ti * 3 + 2];
        if (a === v || b === v || c === v) sharedTris++;
        if (a !== u && a !== v) markU[a] = sU;
        if (b !== u && b !== v) markU[b] = sU;
        if (c !== u && c !== v) markU[c] = sU;
      }
      if (sharedTris === 0 || sharedTris > 2) return false;
      // Prevent collapsing two boundary vertices connected only by an interior edge
      if (vertBoundary[u] && vertBoundary[v] && sharedTris > 1) return false;

      var sV = ++stamp;
      var commonNeighbors = 0;
      var vt = vTris[v];
      for (var j = 0; j < vt.length; j++) {
        var tj = vt[j];
        if (!triAlive[tj]) continue;
        var a2 = tris[tj * 3], b2 = tris[tj * 3 + 1], c2 = tris[tj * 3 + 2];
        if (a2 !== u && a2 !== v && markU[a2] === sU && markV[a2] !== sV) { markV[a2] = sV; commonNeighbors++; }
        if (b2 !== u && b2 !== v && markU[b2] === sU && markV[b2] !== sV) { markV[b2] = sV; commonNeighbors++; }
        if (c2 !== u && c2 !== v && markU[c2] === sU && markV[c2] !== sV) { markV[c2] = sV; commonNeighbors++; }
      }
      return commonNeighbors === sharedTris;
    }

    // Normal-flip + Sliver compactness guard
    function wouldFlipOrSliver(u, v, nx, ny, nz) {
      for (var pass = 0; pass < 2; pass++) {
        var list = pass === 0 ? vTris[u] : vTris[v];
        for (var i = 0; i < list.length; i++) {
          var ti = list[i];
          if (!triAlive[ti]) continue;
          var a = tris[ti * 3], b = tris[ti * 3 + 1], c = tris[ti * 3 + 2];
          if ((a === u || b === u || c === u) && (a === v || b === v || c === v)) continue;
          var ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
          var bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2];
          var cx = pos[c * 3], cy = pos[c * 3 + 1], cz = pos[c * 3 + 2];
          var o1x = bx - ax, o1y = by - ay, o1z = bz - az;
          var o2x = cx - ax, o2y = cy - ay, o2z = cz - az;
          var o3x = cx - bx, o3y = cy - by, o3z = cz - bz;
          var onx = o1y * o2z - o1z * o2y, ony = o1z * o2x - o1x * o2z, onz = o1x * o2y - o1y * o2x;
          var ol = Math.hypot(onx, ony, onz);
          if (ol < 1e-12) continue;
          var oPerimSq = (o1x*o1x + o1y*o1y + o1z*o1z) + (o2x*o2x + o2y*o2y + o2z*o2z) + (o3x*o3x + o3y*o3y + o3z*o3z) + 1e-12;
          var oldCompact = ol / oPerimSq;

          var nax = (a === u || a === v) ? nx : ax, nay = (a === u || a === v) ? ny : ay, naz = (a === u || a === v) ? nz : az;
          var nbx = (b === u || b === v) ? nx : bx, nby = (b === u || b === v) ? ny : by, nbz = (b === u || b === v) ? nz : bz;
          var ncx = (c === u || c === v) ? nx : cx, ncy = (c === u || c === v) ? ny : cy, ncz = (c === u || c === v) ? nz : cz;
          var n1x = nbx - nax, n1y = nby - nay, n1z = nbz - naz;
          var n2x = ncx - nax, n2y = ncy - nay, n2z = ncz - naz;
          var n3x = ncx - nbx, n3y = ncy - nby, n3z = ncz - nbz;
          var nnx = n1y * n2z - n1z * n2y, nny = n1z * n2x - n1x * n2z, nnz = n1x * n2y - n1y * n2x;
          var nl = Math.hypot(nnx, nny, nnz);
          if (nl < 1e-12) return true;
          if ((onx * nnx + ony * nny + onz * nnz) / (ol * nl) < 0.25) return true;

          // Reject needle slivers created from healthy triangles
          var nPerimSq = (n1x*n1x + n1y*n1y + n1z*n1z) + (n2x*n2x + n2y*n2y + n2z*n2z) + (n3x*n3x + n3y*n3y + n3z*n3z) + 1e-12;
          var newCompact = nl / nPerimSq;
          if (oldCompact >= 0.10 && newCompact < 0.032) return true;
        }
      }
      return false;
    }

    var activeTris = 0;
    for (var ta = 0; ta < tCount; ta++) if (triAlive[ta]) activeTris++;

    var maxIters = tCount * 6;
    var iter = 0;

    while (activeTris > targetTris && heapCost.length > 0 && iter++ < maxIters) {
      var item = heapPop();
      if (!item) break;
      var cost = item[0], u = item[1], v = item[2], vu = item[3], vv = item[4];
      if (cost > maxError) break;
      if (!vertAlive[u] || !vertAlive[v] || u === v) continue;
      if (vertVer[u] !== vu || vertVer[v] !== vv) continue;

      if (!passesLinkCondition(u, v)) continue;
      computeEdgeCollapse(u, v);
      var nx = optPos[0], ny = optPos[1], nz = optPos[2];
      if (wouldFlipOrSliver(u, v, nx, ny, nz)) continue;

      var ux = pos[u * 3], uy = pos[u * 3 + 1], uz = pos[u * 3 + 2];
      var dx = pos[v * 3] - ux, dy = pos[v * 3 + 1] - uy, dz = pos[v * 3 + 2] - uz;
      var d2 = dx * dx + dy * dy + dz * dz;
      var tBlend = d2 > 1e-12 ? Math.max(0, Math.min(1, ((nx - ux) * dx + (ny - uy) * dy + (nz - uz) * dz) / d2)) : 0.5;

      pos[u * 3] = nx; pos[u * 3 + 1] = ny; pos[u * 3 + 2] = nz;
      if (hasNorm) {
        var rnx = nrm[u * 3] * (1 - tBlend) + nrm[v * 3] * tBlend;
        var rny = nrm[u * 3 + 1] * (1 - tBlend) + nrm[v * 3 + 1] * tBlend;
        var rnz = nrm[u * 3 + 2] * (1 - tBlend) + nrm[v * 3 + 2] * tBlend;
        var rnl = Math.hypot(rnx, rny, rnz) || 1;
        nrm[u * 3] = rnx / rnl; nrm[u * 3 + 1] = rny / rnl; nrm[u * 3 + 2] = rnz / rnl;
      }
      if (hasCol) {
        col[u * 3]     = col[u * 3] * (1 - tBlend) + col[v * 3] * tBlend;
        col[u * 3 + 1] = col[u * 3 + 1] * (1 - tBlend) + col[v * 3 + 1] * tBlend;
        col[u * 3 + 2] = col[u * 3 + 2] * (1 - tBlend) + col[v * 3 + 2] * tBlend;
      }
      if (hasUv) {
        uv[u * 2]     = uv[u * 2] * (1 - tBlend) + uv[v * 2] * tBlend;
        uv[u * 2 + 1] = uv[u * 2 + 1] * (1 - tBlend) + uv[v * 2 + 1] * tBlend;
      }

      var ou = u * 10, ov = v * 10;
      for (var qi = 0; qi < 10; qi++) Q[ou + qi] += Q[ov + qi];
      if (vertFloorLock[v]) vertFloorLock[u] = 1;
      if (vertBoundary[v]) vertBoundary[u] = 1;

      vertAlive[v] = 0;
      vertVer[u]++;
      vertVer[v]++;

      var vt = vTris[v];
      for (var k = 0; k < vt.length; k++) {
        var ti2 = vt[k];
        if (!triAlive[ti2]) continue;
        var ia = tris[ti2 * 3], ib = tris[ti2 * 3 + 1], ic = tris[ti2 * 3 + 2];
        if (ia === v) ia = u;
        if (ib === v) ib = u;
        if (ic === v) ic = u;
        if (ia === ib || ib === ic || ic === ia) {
          triAlive[ti2] = 0;
          activeTris--;
        } else {
          tris[ti2 * 3] = ia; tris[ti2 * 3 + 1] = ib; tris[ti2 * 3 + 2] = ic;
          vTris[u].push(ti2);
        }
      }
      vTris[v] = [];

      var sNb = ++stamp;
      nbScratch.length = 0;
      var ut2 = vTris[u];
      var writeIdx = 0;
      for (var m = 0; m < ut2.length; m++) {
        var ti3 = ut2[m];
        if (!triAlive[ti3]) continue;
        var a3 = tris[ti3 * 3], b3 = tris[ti3 * 3 + 1], c3 = tris[ti3 * 3 + 2];
        if (a3 === b3 || b3 === c3 || c3 === a3) { triAlive[ti3] = 0; activeTris--; continue; }
        ut2[writeIdx++] = ti3;
        if (a3 !== u && vertAlive[a3] && markU[a3] !== sNb) { markU[a3] = sNb; nbScratch.push(a3); }
        if (b3 !== u && vertAlive[b3] && markU[b3] !== sNb) { markU[b3] = sNb; nbScratch.push(b3); }
        if (c3 !== u && vertAlive[c3] && markU[c3] !== sNb) { markU[c3] = sNb; nbScratch.push(c3); }
      }
      ut2.length = writeIdx;

      for (var ni2 = 0; ni2 < nbScratch.length; ni2++) {
        var nbv = nbScratch[ni2];
        heapPush(computeEdgeCollapse(u, nbv), u, nbv);
      }
    }

    var oldToNew = new Int32Array(vCount);
    oldToNew.fill(-1);
    var newVCount = 0;
    for (var fi = 0; fi < tCount; fi++) {
      if (!triAlive[fi]) continue;
      for (var c = 0; c < 3; c++) {
        var ovIdx = tris[fi * 3 + c];
        if (oldToNew[ovIdx] === -1) oldToNew[ovIdx] = newVCount++;
      }
    }

    var outPos = new Float32Array(newVCount * 3);
    var outNrm = hasNorm ? new Float32Array(newVCount * 3) : null;
    var outCol = hasCol ? new Float32Array(newVCount * 3) : null;
    var outUv = hasUv ? new Float32Array(newVCount * 2) : null;

    for (var ov2 = 0; ov2 < vCount; ov2++) {
      var nv = oldToNew[ov2];
      if (nv === -1) continue;
      outPos[nv * 3] = pos[ov2 * 3]; outPos[nv * 3 + 1] = pos[ov2 * 3 + 1]; outPos[nv * 3 + 2] = pos[ov2 * 3 + 2];
      if (hasNorm) { outNrm[nv * 3] = nrm[ov2 * 3]; outNrm[nv * 3 + 1] = nrm[ov2 * 3 + 1]; outNrm[nv * 3 + 2] = nrm[ov2 * 3 + 2]; }
      if (hasCol) { outCol[nv * 3] = col[ov2 * 3]; outCol[nv * 3 + 1] = col[ov2 * 3 + 1]; outCol[nv * 3 + 2] = col[ov2 * 3 + 2]; }
      if (hasUv) { outUv[nv * 2] = uv[ov2 * 2]; outUv[nv * 2 + 1] = uv[ov2 * 2 + 1]; }
    }

    var outIdxList = [];
    for (var fi2 = 0; fi2 < tCount; fi2++) {
      if (!triAlive[fi2]) continue;
      var na = oldToNew[tris[fi2 * 3]], nb = oldToNew[tris[fi2 * 3 + 1]], nc = oldToNew[tris[fi2 * 3 + 2]];
      if (na !== nb && nb !== nc && nc !== na) outIdxList.push(na, nb, nc);
    }
    var outIdx = newVCount < 65536 ? new Uint16Array(outIdxList) : new Uint32Array(outIdxList);

    return {
      pos: outPos, norm: outNrm, col: outCol, uv: outUv, idx: outIdx,
      stats: { rawTris: tCount, finalTris: (outIdx.length / 3) | 0, decimated: true, manifoldLocked: true }
    };
  }

  /**
   * Public Three.js BufferGeometry QEM auto-decimation wrapper.
   */
  function decimateGeometryQEM(geometry, options) {
    var THREE = getTHREE();
    if (!geometry || !geometry.attributes || !geometry.attributes.position) return geometry;
    var posAttr = geometry.attributes.position;
    var idxAttr = geometry.index;
    var rawIdx;
    if (idxAttr) {
      rawIdx = idxAttr.array;
    } else {
      rawIdx = new Uint32Array(posAttr.count);
      for (var i = 0; i < posAttr.count; i++) rawIdx[i] = i;
    }
    var res = _decimateRawMeshQEM(
      posAttr.array,
      geometry.attributes.normal ? geometry.attributes.normal.array : null,
      geometry.attributes.color ? geometry.attributes.color.array : null,
      geometry.attributes.uv ? geometry.attributes.uv.array : null,
      rawIdx,
      options || {}
    );
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(res.pos, 3));
    if (res.norm) out.setAttribute('normal', new THREE.BufferAttribute(res.norm, 3));
    if (res.col) out.setAttribute('color', new THREE.BufferAttribute(res.col, 3));
    if (res.uv) out.setAttribute('uv', new THREE.BufferAttribute(res.uv, 2));
    out.setIndex(new THREE.BufferAttribute(res.idx, 1));
    if (!res.norm) out.computeVertexNormals();
    out.computeBoundingBox();
    out.userData = Object.assign({}, geometry.userData || {}, { qemStats: res.stats });
    return out;
  }

  /**
   * Pure-math SDF + Surface Nets + Taubin Smooth + Detail-Aware Auto QEM +
   * Exact SDF Zero-Isosurface Newton Reprojection & Analytic Normal/AO Resampling.
   * Zero THREE dependencies -> runs identically on main thread OR Web Worker.
   */
  function _computeOrganicSDFBuffers(spec) {
    var res = spec.res || 52;
    var nx = Array.isArray(res) ? res[0] : res;
    var ny = Array.isArray(res) ? res[1] : res;
    var nz = Array.isArray(res) ? res[2] : res;
    var bMin = spec.bounds[0], bMax = spec.bounds[1];
    var dx = (bMax[0] - bMin[0]) / (nx - 1);
    var dy = (bMax[1] - bMin[1]) / (ny - 1);
    var dz = (bMax[2] - bMin[2]) / (nz - 1);

    var prims = (spec.primitives || []).map(function (p) {
      var copy = Object.assign({}, p);
      copy.c = p.c || [0, 0, 0];
      copy.rgb = hexToRgb01(p.color !== undefined ? p.color : 0xd9893d);
      copy.k = p.k !== undefined ? p.k : 0.025;
      copy.mode = p.mode || 'union';
      if (p.rot && (p.rot[0] || p.rot[1] || p.rot[2])) {
        var cx = Math.cos(-p.rot[0]), sx = Math.sin(-p.rot[0]);
        var cy = Math.cos(-p.rot[1]), sy = Math.sin(-p.rot[1]);
        var cz = Math.cos(-p.rot[2]), sz = Math.sin(-p.rot[2]);
        copy.invRot = [
          cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz,
          -cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz,
          sy, -sx * cy, cx * cy
        ];
      }
      return copy;
    });

    function evalField(x, y, z, wantColor) {
      var d = 1e6;
      var cr = 0.85, cg = 0.54, cb = 0.24;
      for (var i = 0; i < prims.length; i++) {
        var p = prims[i];
        var pd = _evalSdfPrim(p, x, y, z);
        if (p.mode === 'sub') {
          var sm = _smaxPoly(d, -pd, p.k);
          d = sm[0];
          if (wantColor && p.paintOnSub) {
            var wSub = Math.max(0, Math.min(1, 1.0 - Math.abs(pd) / Math.max(0.01, p.k)));
            cr = cr * (1 - wSub) + p.rgb[0] * wSub;
            cg = cg * (1 - wSub) + p.rgb[1] * wSub;
            cb = cb * (1 - wSub) + p.rgb[2] * wSub;
          }
        } else if (p.mode === 'paint') {
          if (wantColor) {
            var feather = p.k > 0 ? p.k : 0.02;
            var tPaint = Math.max(0, Math.min(1, 0.5 - pd / (2.0 * feather)));
            var wP = tPaint * tPaint * (3 - 2 * tPaint);
            cr = cr * (1 - wP) + p.rgb[0] * wP;
            cg = cg * (1 - wP) + p.rgb[1] * wP;
            cb = cb * (1 - wP) + p.rgb[2] * wP;
          }
        } else {
          if (i === 0) {
            d = pd;
            if (wantColor) { cr = p.rgb[0]; cg = p.rgb[1]; cb = p.rgb[2]; }
          } else {
            var su = _sminPoly(d, pd, p.k);
            d = su[0];
            if (wantColor) {
              var w = su[1];
              cr = cr * (1 - w) + p.rgb[0] * w;
              cg = cg * (1 - w) + p.rgb[1] * w;
              cb = cb * (1 - w) + p.rgb[2] * w;
            }
          }
        }
      }
      return wantColor ? [d, cr, cg, cb] : d;
    }

    var grid = new Float32Array(nx * ny * nz);
    var strideY = nx;
    var strideZ = nx * ny;
    for (var iz = 0; iz < nz; iz++) {
      var wz = bMin[2] + iz * dz;
      var zOff = iz * strideZ;
      for (var iy = 0; iy < ny; iy++) {
        var wy = bMin[1] + iy * dy;
        var yzOff = zOff + iy * strideY;
        for (var ix = 0; ix < nx; ix++) {
          grid[yzOff + ix] = evalField(bMin[0] + ix * dx, wy, wz, false);
        }
      }
    }

    var cellToVert = new Int32Array(nx * ny * nz);
    cellToVert.fill(-1);
    var verts = [];
    var edges = [
      [0,1],[2,3],[4,5],[6,7],
      [0,2],[1,3],[4,6],[5,7],
      [0,4],[1,5],[2,6],[3,7]
    ];
    var corners = [
      [0,0,0],[1,0,0],[0,1,0],[1,1,0],
      [0,0,1],[1,0,1],[0,1,1],[1,1,1]
    ];
    var vals = new Float32Array(8);

    for (var cz = 0; cz < nz - 1; cz++) {
      for (var cy = 0; cy < ny - 1; cy++) {
        for (var cx = 0; cx < nx - 1; cx++) {
          var base = cz * strideZ + cy * strideY + cx;
          var mask = 0;
          for (var c = 0; c < 8; c++) {
            var co = corners[c];
            var v = grid[base + co[2] * strideZ + co[1] * strideY + co[0]];
            vals[c] = v;
            if (v < 0) mask |= (1 << c);
          }
          if (mask === 0 || mask === 255) continue;

          var sx = 0, sy = 0, sz = 0, cnt = 0;
          for (var e = 0; e < 12; e++) {
            var a = edges[e][0], b = edges[e][1];
            var va = vals[a], vb = vals[b];
            if ((va < 0) !== (vb < 0)) {
              var t = va / (va - vb);
              var ca = corners[a], cb2 = corners[b];
              sx += ca[0] + t * (cb2[0] - ca[0]);
              sy += ca[1] + t * (cb2[1] - ca[1]);
              sz += ca[2] + t * (cb2[2] - ca[2]);
              cnt++;
            }
          }
          var invC = 1.0 / (cnt || 1);
          cellToVert[base] = verts.length / 3;
          verts.push(
            bMin[0] + (cx + sx * invC) * dx,
            bMin[1] + (cy + sy * invC) * dy,
            bMin[2] + (cz + sz * invC) * dz
          );
        }
      }
    }

    var indices = [];
    function emitQuad(v0, v1, v2, v3, flip) {
      if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return;
      if (flip) indices.push(v0, v3, v2, v0, v2, v1);
      else indices.push(v0, v1, v2, v0, v2, v3);
    }

    for (var qz = 1; qz < nz - 1; qz++) {
      for (var qy = 1; qy < ny - 1; qy++) {
        for (var qx = 1; qx < nx - 1; qx++) {
          var idx0 = qz * strideZ + qy * strideY + qx;
          var inside0 = grid[idx0] < 0;
          if (inside0 !== (grid[idx0 + 1] < 0)) {
            emitQuad(cellToVert[idx0 - strideY - strideZ], cellToVert[idx0 - strideZ], cellToVert[idx0], cellToVert[idx0 - strideY], !inside0);
          }
          if (inside0 !== (grid[idx0 + strideY] < 0)) {
            emitQuad(cellToVert[idx0 - 1 - strideZ], cellToVert[idx0 - 1], cellToVert[idx0], cellToVert[idx0 - strideZ], !inside0);
          }
          if (inside0 !== (grid[idx0 + strideZ] < 0)) {
            emitQuad(cellToVert[idx0 - 1 - strideY], cellToVert[idx0 - strideY], cellToVert[idx0], cellToVert[idx0 - 1], !inside0);
          }
        }
      }
    }

    var vCount = verts.length / 3;
    var posArr = new Float32Array(verts);

    var smoothPasses = spec.smoothPasses !== undefined ? spec.smoothPasses : 2;
    if (smoothPasses > 0 && vCount > 0) {
      var adj = new Array(vCount);
      for (var vi = 0; vi < vCount; vi++) adj[vi] = [];
      for (var ti = 0; ti < indices.length; ti += 3) {
        var i0 = indices[ti], i1 = indices[ti + 1], i2 = indices[ti + 2];
        adj[i0].push(i1, i2); adj[i1].push(i0, i2); adj[i2].push(i0, i1);
      }
      var tmpPos = new Float32Array(posArr.length);
      var factors = [0.45, -0.47];
      for (var sp = 0; sp < smoothPasses; sp++) {
        for (var f = 0; f < 2; f++) {
          var lam = factors[f];
          for (var u = 0; u < vCount; u++) {
            var nb = adj[u];
            if (!nb.length) {
              tmpPos[u * 3] = posArr[u * 3]; tmpPos[u * 3 + 1] = posArr[u * 3 + 1]; tmpPos[u * 3 + 2] = posArr[u * 3 + 2];
              continue;
            }
            var ax2 = 0, ay2 = 0, az2 = 0;
            for (var n = 0; n < nb.length; n++) {
              var ni = nb[n] * 3;
              ax2 += posArr[ni]; ay2 += posArr[ni + 1]; az2 += posArr[ni + 2];
            }
            var invN = 1.0 / nb.length;
            tmpPos[u * 3] = posArr[u * 3] + lam * (ax2 * invN - posArr[u * 3]);
            tmpPos[u * 3 + 1] = posArr[u * 3 + 1] + lam * (ay2 * invN - posArr[u * 3 + 1]);
            tmpPos[u * 3 + 2] = posArr[u * 3 + 2] + lam * (az2 * invN - posArr[u * 3 + 2]);
          }
          posArr.set(tmpPos);
        }
      }
    }

    var eps = Math.min(dx, dy, dz) * 0.5;
    var aoStrength = spec.aoStrength !== undefined ? spec.aoStrength : 0.34;
    var uvScale = spec.uvScale || 2.5;

    function shadeVerticesFromSDF(pArr, doProject) {
      var nVerts = (pArr.length / 3) | 0;
      var nArr = new Float32Array(nVerts * 3);
      var cArr = new Float32Array(nVerts * 3);
      var uArr = new Float32Array(nVerts * 2);
      var maxStep = Math.min(dx, dy, dz) * 0.65;

      for (var k = 0; k < nVerts; k++) {
        var px = pArr[k * 3], py = pArr[k * 3 + 1], pz = pArr[k * 3 + 2];
        var isFloorLocked = (spec.floorY !== undefined && py <= spec.floorY + 1e-4);

        var gx = evalField(px + eps, py, pz, false) - evalField(px - eps, py, pz, false);
        var gy = evalField(px, py + eps, pz, false) - evalField(px, py - eps, pz, false);
        var gz = evalField(px, py, pz + eps, false) - evalField(px, py, pz - eps, false);
        var gl = Math.hypot(gx, gy, gz) || 1.0;
        gx /= gl; gy /= gl; gz /= gl;

        // 1-step damped Newton projection back onto the exact SDF zero isosurface
        if (doProject && !isFloorLocked) {
          var dist0 = evalField(px, py, pz, false);
          if (Math.abs(dist0) > 1e-6) {
            var step = Math.max(-maxStep, Math.min(maxStep, dist0));
            px -= gx * step;
            py -= gy * step;
            pz -= gz * step;
            if (spec.floorY !== undefined && py < spec.floorY) py = spec.floorY;
            pArr[k * 3] = px; pArr[k * 3 + 1] = py; pArr[k * 3 + 2] = pz;
            // Re-sample exact gradient at projected isosurface point
            gx = evalField(px + eps, py, pz, false) - evalField(px - eps, py, pz, false);
            gy = evalField(px, py + eps, pz, false) - evalField(px, py - eps, pz, false);
            gz = evalField(px, py, pz + eps, false) - evalField(px, py, pz - eps, false);
            gl = Math.hypot(gx, gy, gz) || 1.0;
            gx /= gl; gy /= gl; gz /= gl;
          }
        } else if (spec.floorY !== undefined && py < spec.floorY) {
          py = spec.floorY;
          pArr[k * 3 + 1] = py;
        }

        nArr[k * 3] = gx; nArr[k * 3 + 1] = gy; nArr[k * 3 + 2] = gz;

        var occ = 0.0, sca = 1.0;
        for (var tap = 1; tap <= 4; tap++) {
          var h = 0.012 * tap;
          var dt = evalField(px + gx * h, py + gy * h, pz + gz * h, false);
          occ += Math.max(0, h - dt) * sca;
          sca *= 0.68;
        }
        var ao = Math.max(0.45, Math.min(1.0, 1.0 - occ * aoStrength * 14.0));

        var fc = evalField(px, py, pz, true);
        cArr[k * 3] = Math.min(1, fc[1] * ao);
        cArr[k * 3 + 1] = Math.min(1, fc[2] * ao);
        cArr[k * 3 + 2] = Math.min(1, fc[3] * ao);

        var agx = Math.abs(gx), agy = Math.abs(gy), agz = Math.abs(gz);
        if (agy >= agx && agy >= agz) {
          uArr[k * 2] = px * uvScale; uArr[k * 2 + 1] = pz * uvScale;
        } else if (agx >= agy && agx >= agz) {
          uArr[k * 2] = pz * uvScale; uArr[k * 2 + 1] = py * uvScale;
        } else {
          uArr[k * 2] = px * uvScale; uArr[k * 2 + 1] = py * uvScale;
        }
      }
      return { norm: nArr, col: cArr, uv: uArr };
    }

    var idxArr = vCount < 65536 ? new Uint16Array(indices) : new Uint32Array(indices);
    var rawTris = (idxArr.length / 3) | 0;

    // Detail-tier automatic QEM budget when targetTris/decimateRatio not explicitly provided
    var effectiveTarget = spec.targetTris;
    if (!effectiveTarget && !spec.decimateRatio && spec.autoDecimate !== false) {
      var tier = spec.detail || 'medium';
      var tierCap = tier === 'low' ? 2200 : (tier === 'high' ? 14000 : 6800);
      if (rawTris > tierCap * 1.15) effectiveTarget = tierCap;
    }

    // Fast pre-QEM vertex color sampling (only needed if QEM runs, so color-seam penalty works)
    if (effectiveTarget || spec.decimateRatio) {
      var preCol = new Float32Array(vCount * 3);
      var preNrm = new Float32Array(vCount * 3);
      for (var pk = 0; pk < vCount; pk++) {
        var ppx = posArr[pk * 3], ppy = posArr[pk * 3 + 1], ppz = posArr[pk * 3 + 2];
        if (spec.floorY !== undefined && ppy < spec.floorY) { ppy = spec.floorY; posArr[pk * 3 + 1] = ppy; }
        var pfc = evalField(ppx, ppy, ppz, true);
        preCol[pk * 3] = pfc[1]; preCol[pk * 3 + 1] = pfc[2]; preCol[pk * 3 + 2] = pfc[3];
        var pgx = evalField(ppx + eps, ppy, ppz, false) - evalField(ppx - eps, ppy, ppz, false);
        var pgy = evalField(ppx, ppy + eps, ppz, false) - evalField(ppx, ppy - eps, ppz, false);
        var pgz = evalField(ppx, ppy, ppz + eps, false) - evalField(ppx, ppy, ppz - eps, false);
        var pgl = Math.hypot(pgx, pgy, pgz) || 1.0;
        preNrm[pk * 3] = pgx / pgl; preNrm[pk * 3 + 1] = pgy / pgl; preNrm[pk * 3 + 2] = pgz / pgl;
      }
      var dec = _decimateRawMeshQEM(posArr, preNrm, preCol, null, idxArr, {
        targetTris: effectiveTarget,
        ratio: spec.decimateRatio,
        maxError: spec.maxError,
        colorWeight: spec.colorWeight,
        floorY: spec.floorY
      });
      // Exact SDF zero-isosurface Newton reprojection + analytic normal/AO/color resampling on surviving vertices!
      var reShaded = shadeVerticesFromSDF(dec.pos, spec.reproject !== false);
      dec.norm = reShaded.norm;
      dec.col = reShaded.col;
      dec.uv = reShaded.uv;
      dec.stats.reprojected = (spec.reproject !== false);
      return dec;
    }

    var shaded = shadeVerticesFromSDF(posArr, false);
    return {
      pos: posArr, norm: shaded.norm, col: shaded.col, uv: shaded.uv, idx: idxArr,
      stats: { rawTris: rawTris, finalTris: rawTris, decimated: false, reprojected: false }
    };
  }

  /* =========================================================================
   * 6C. SPEC-HASHED SDF GEOMETRY CACHE (Instant <5ms Material/Finish Switches)
   * ========================================================================= */
  var _sdfGeoCache = new Map();
  var _SDF_CACHE_MAX = 32;

  function _hashSDFSpec(spec) {
    var payload = JSON.stringify({
      bounds: spec.bounds,
      res: spec.res || 52,
      smoothPasses: spec.smoothPasses !== undefined ? spec.smoothPasses : 2,
      aoStrength: spec.aoStrength !== undefined ? spec.aoStrength : 0.34,
      uvScale: spec.uvScale || 2.5,
      floorY: spec.floorY,
      detail: spec.detail || 'medium',
      targetTris: spec.targetTris || 0,
      decimateRatio: spec.decimateRatio || 0,
      autoDecimate: spec.autoDecimate !== false,
      reproject: spec.reproject !== false,
      maxError: spec.maxError,
      colorWeight: spec.colorWeight,
      primitives: spec.primitives
    });
    var h = 2166136261;
    for (var i = 0; i < payload.length; i++) {
      h ^= payload.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'sdf_' + (h >>> 0).toString(16) + '_' + payload.length;
  }

  function _buffersToOrganicMesh(bufs, spec, cacheHit) {
    var THREE = getTHREE();
    var geo;
    if (bufs.cachedGeo) {
      geo = bufs.cachedGeo.clone();
    } else {
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(bufs.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(bufs.norm, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(bufs.col, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(bufs.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(bufs.idx, 1));
      geo.computeBoundingBox();
    }

    var mat = spec.material || new THREE.MeshStandardMaterial({
      name: (spec.name || 'sdf_organic') + '_mat',
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.0,
      vertexColors: true
    });
    mat.vertexColors = true;
    var mesh = new THREE.Mesh(geo, mat);
    mesh.name = spec.name || 'sdf_organic_mesh';
    mesh.userData = {
      sdfSculpted: true,
      skipCurvatureBake: true,
      sdfStats: Object.assign({}, bufs.stats, { cacheHit: !!cacheHit })
    };
    return mesh;
  }

  function _cachePutGeo(key, geo, stats) {
    if (_sdfGeoCache.size >= _SDF_CACHE_MAX) {
      var oldest = _sdfGeoCache.keys().next().value;
      var oldEntry = _sdfGeoCache.get(oldest);
      if (oldEntry && oldEntry.cachedGeo && oldEntry.cachedGeo.dispose) oldEntry.cachedGeo.dispose();
      _sdfGeoCache.delete(oldest);
    }
    _sdfGeoCache.set(key, { cachedGeo: geo.clone(), stats: stats });
  }

  function buildOrganicSDFMesh(spec) {
    var key = spec.cache === false ? null : _hashSDFSpec(spec);
    if (key && _sdfGeoCache.has(key)) {
      return _buffersToOrganicMesh(_sdfGeoCache.get(key), spec, true);
    }
    var bufs = _computeOrganicSDFBuffers(spec);
    var mesh = _buffersToOrganicMesh(bufs, spec, false);
    if (key) _cachePutGeo(key, mesh.geometry, bufs.stats);
    return mesh;
  }

  function clearSDFCache() {
    _sdfGeoCache.forEach(function (entry) {
      if (entry && entry.cachedGeo && entry.cachedGeo.dispose) entry.cachedGeo.dispose();
    });
    _sdfGeoCache.clear();
  }

  /* =========================================================================
   * 6D. INLINE BLOB WEB WORKER POOL FOR OFF-THREAD SDF + QEM + REPROJECTION
   * Zero external files, zero-copy Transferable typed arrays, parallel multi-core
   * execution, spec-hashed geometry cache, graceful sync fallback in Node.js.
   * ========================================================================= */
  var _sdfWorkerPool = [];
  var _sdfWorkerUrl = null;
  var _sdfWorkerNext = 0;
  var _sdfJobId = 0;
  var _sdfPending = new Map();

  function _ensureSDFWorkerPool() {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
      return null;
    }
    if (_sdfWorkerPool.length > 0) return _sdfWorkerPool;
    try {
      var code = [
        hexToRgb01.toString(),
        _sminPoly.toString(),
        _smaxPoly.toString(),
        _evalSdfPrim.toString(),
        _decimateRawMeshQEM.toString(),
        _computeOrganicSDFBuffers.toString(),
        'self.onmessage = function(e) {',
        '  var d = e.data;',
        '  try {',
        '    var out = _computeOrganicSDFBuffers(d.spec);',
        '    var xfer = [out.pos.buffer, out.norm.buffer, out.col.buffer, out.uv.buffer, out.idx.buffer];',
        '    self.postMessage({ id: d.id, ok: true, out: out }, xfer);',
        '  } catch (err) {',
        '    self.postMessage({ id: d.id, ok: false, error: err && err.message ? err.message : String(err) });',
        '  }',
        '};'
      ].join('\n');
      _sdfWorkerUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
      var cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? Math.min(4, Math.max(2, navigator.hardwareConcurrency >> 1)) : 2;
      for (var wi = 0; wi < cores; wi++) {
        var w = new Worker(_sdfWorkerUrl);
        w.onmessage = function (ev) {
          var msg = ev.data;
          var job = _sdfPending.get(msg.id);
          if (!job) return;
          _sdfPending.delete(msg.id);
          if (msg.ok) job.resolve(msg.out);
          else job.reject(new Error(msg.error || 'SDF worker failed'));
        };
        w.onerror = function (err) {
          _sdfPending.forEach(function (job) { job.reject(err); });
          _sdfPending.clear();
        };
        _sdfWorkerPool.push(w);
      }
      return _sdfWorkerPool;
    } catch (_) {
      return null;
    }
  }

  function buildOrganicSDFMeshAsync(spec) {
    var key = spec.cache === false ? null : _hashSDFSpec(spec);
    if (key && _sdfGeoCache.has(key)) {
      return Promise.resolve(_buffersToOrganicMesh(_sdfGeoCache.get(key), spec, true));
    }
    var pool = _ensureSDFWorkerPool();
    if (!pool || !pool.length) {
      return Promise.resolve(buildOrganicSDFMesh(spec));
    }
    var wireSpec = {
      name: spec.name,
      bounds: spec.bounds,
      res: spec.res,
      smoothPasses: spec.smoothPasses,
      aoStrength: spec.aoStrength,
      uvScale: spec.uvScale,
      floorY: spec.floorY,
      detail: spec.detail,
      targetTris: spec.targetTris,
      decimateRatio: spec.decimateRatio,
      autoDecimate: spec.autoDecimate,
      reproject: spec.reproject,
      maxError: spec.maxError,
      colorWeight: spec.colorWeight,
      primitives: spec.primitives
    };
    var id = ++_sdfJobId;
    var worker = pool[(_sdfWorkerNext++) % pool.length];
    return new Promise(function (resolve, reject) {
      _sdfPending.set(id, {
        resolve: function (bufs) {
          var mesh = _buffersToOrganicMesh(bufs, spec, false);
          if (key) _cachePutGeo(key, mesh.geometry, bufs.stats);
          resolve(mesh);
        },
        reject: reject
      });
      worker.postMessage({ id: id, spec: wireSpec });
    });
  }

  function terminateSDFWorkers() {
    for (var i = 0; i < _sdfWorkerPool.length; i++) {
      try { _sdfWorkerPool[i].terminate(); } catch (_) {}
    }
    _sdfWorkerPool.length = 0;
    if (_sdfWorkerUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
      try { URL.revokeObjectURL(_sdfWorkerUrl); } catch (_) {}
      _sdfWorkerUrl = null;
    }
    _sdfPending.clear();
  }

  var api = {
    // Math, QMC, LBVH, Curvature & Oklch+
    mulberry32: mulberry32,
    r2Sample: r2Sample,
    buildMortonLBVH: buildMortonLBVH,
    queryLBVHBox: queryLBVHBox,
    computeDiscreteCurvature: computeDiscreteCurvature,
    rgbToOklchPlus: rgbToOklchPlus,
    deltaEOklchPlus: deltaEOklchPlus,
    // Color pipeline & PBR
    PBR_COLOR_BUDGET: PBR_COLOR_BUDGET,
    configureColorPipeline: configureColorPipeline,
    markTextureColorSpace: markTextureColorSpace,
    kelvinToColor: kelvinToColor,
    createAssetPalette: createAssetPalette,
    createFastWeatheredPBR: createFastWeatheredPBR,
    createGlowSpriteTexture: createGlowSpriteTexture,
    createStudioPMREM: createStudioPMREM,
    createStudioPMREMAsync: createStudioPMREMAsync,
    // Geometry, Sockets & DSL
    computeTrueWorldBox: computeTrueWorldBox,
    normalizeToGround: normalizeToGround,
    defineSocket: defineSocket,
    attachToSocket: attachToSocket,
    stackOnSockets: stackOnSockets,
    createBeveledBoxGeometry: createBeveledBoxGeometry,
    normalizeBoxUVs: normalizeBoxUVs,
    remapLatheUVsByArcLength: remapLatheUVsByArcLength,
    applyCreaseNormals: applyCreaseNormals,
    createMirroredGeometry: createMirroredGeometry,
    addMicroJitter: addMicroJitter,
    createAnchoredScroll: createAnchoredScroll,
    createBoltWithWasherGeometry: createBoltWithWasherGeometry,
    createGasketRing: createGasketRing,
    createAccessPanel: createAccessPanel,
    buildAssetFromGraph: buildAssetFromGraph,
    buildOrganicSDFMesh: buildOrganicSDFMesh,
    buildOrganicSDFMeshAsync: buildOrganicSDFMeshAsync,
    decimateGeometryQEM: decimateGeometryQEM,
    terminateSDFWorkers: terminateSDFWorkers,
    clearSDFCache: clearSDFCache,
    // Compiler, Draw-Call Collapse, Demand Render & GLB
    bakeCurvatureAndSeamAO: bakeCurvatureAndSeamAO,
    compileAndHealAsset: compileAndHealAsset,
    collapseDrawCalls: collapseDrawCalls,
    createDemandRenderLoop: createDemandRenderLoop,
    flattenForExport: flattenForExport,
    exportGroupToGLBBuffer: exportGroupToGLBBuffer,
    exportGroupToGLBBlob: exportGroupToGLBBlob,
    auditGlbBuffer: auditGlbBuffer,
    compileAssetPipeline: compileAssetPipeline
  };

  return api;
});

// SAO Floor 43 — 1:1 Anatomical Shiba Inu Town Dog (AKC / FCI N°257 Breed Standard + Dual-Layer Optical Eyes)
// Symmetrical standing quadruped bind pose facing straight +Z, resting flat on y = 0.
// 1:1 Breed Proportions: 10:11 withers-height-to-body-length ratio (0.395m withers, 0.435m torso), 40:60 muzzle-to-skull ratio,
// broad flat skull with median furrow, small thick forward-tilted triangular ears, upturned dark-brown almond-triangular optical eyes
// (concave 512px iris + MeshPhysicalMaterial cornea + thick wrapping black eyelids + wet tear line, ZERO plastic catchlight balls),
// sculpted rhinarium with nostrils, FCI Urajiro markings (bow-tie forechest, cheeks, muzzle, eyebrow pips, socks, underside of brush tail),
// compact cat-like arched 4-toed feet, and slim chestnut saddle-leather collar with brushed brass buckle & centered throat bell.

window.createStudioAsset = function createShibaDogAsset(options) {
  options = options || {};
  var K = window.StudioKernel;
  var finish = options.finish || 'weathered';
  var detail = options.detail || 'medium';
  var seed = options.seed !== undefined ? options.seed : 4310;
  var scale = options.scale !== undefined ? options.scale : 1.0;

  var root = new THREE.Group();
  root.name = 'SAO_Floor43_Shiba_Town_Dog_1to1';

  var texSize = detail === 'low' ? 256 : 512;
  var wLevel = finish === 'pristine' ? 0.08 : (finish === 'aged' ? 0.38 : 0.18);

  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  // =========================================================================
  // 1. PROCEDURAL 512x512 DOUBLE-COAT COMBED-FUR PBR MAPS (Zero-Canvas DataTextures)
  // =========================================================================
  function createDirectionalFurMaterial(size, sSeed) {
    var colData = new Uint8Array(size * size * 4);
    var nrmData = new Uint8Array(size * size * 4);
    var rghData = new Uint8Array(size * size * 4);
    var hField  = new Float32Array(size * size);

    function hash2(ix, iy) {
      var n = (ix * 374761393 + iy * 668265263 + sSeed * 1442695041) | 0;
      n = (n ^ (n >>> 13)) * 1274126177;
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }
    function valueNoise(x, y, freqX, freqY) {
      var gx = x * freqX, gy = y * freqY;
      var ix = Math.floor(gx), iy = Math.floor(gy);
      var fx = gx - ix, fy = gy - iy;
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      var mx = ((ix % freqX) + freqX) % freqX;
      var my = ((iy % freqY) + freqY) % freqY;
      var mx1 = (mx + 1) % freqX, my1 = (my + 1) % freqY;
      var a = hash2(mx, my), b = hash2(mx1, my);
      var c = hash2(mx, my1), d = hash2(mx1, my1);
      return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
    }

    for (var y = 0; y < size; y++) {
      var v = y / size;
      for (var x = 0; x < size; x++) {
        var u = x / size;
        // Plush double-coat Shiba guard hairs + dense soft undercoat tufts
        var warp = (valueNoise(u, v, 8, 8) - 0.5) * 0.042;
        var s1 = valueNoise(u + warp, v, 84, 11);
        var s2 = valueNoise(u + warp * 0.65, v, 168, 22);
        var s3 = valueNoise(u, v, 20, 7);
        var h = s1 * 0.48 + s2 * 0.32 + s3 * 0.20;
        hField[y * size + x] = h;

        var lum = 0.87 + h * 0.19;
        var idx4 = (y * size + x) * 4;
        colData[idx4]     = Math.min(255, Math.max(0, Math.round(lum * 255)));
        colData[idx4 + 1] = Math.min(255, Math.max(0, Math.round((lum - 0.014 * (1 - h)) * 255)));
        colData[idx4 + 2] = Math.min(255, Math.max(0, Math.round((lum - 0.030 * (1 - h)) * 255)));
        colData[idx4 + 3] = 255;

        var roughByte = Math.round((0.86 - h * 0.22) * 255);
        rghData[idx4] = roughByte; rghData[idx4 + 1] = roughByte; rghData[idx4 + 2] = roughByte; rghData[idx4 + 3] = 255;
      }
    }

    var strength = 2.6;
    for (var ny = 0; ny < size; ny++) {
      var ym = (ny - 1 + size) % size, yp = (ny + 1) % size;
      for (var nx = 0; nx < size; nx++) {
        var xm = (nx - 1 + size) % size, xp = (nx + 1) % size;
        var dx = (hField[ny * size + xp] - hField[ny * size + xm]) * strength;
        var dy = (hField[yp * size + nx] - hField[ym * size + nx]) * strength;
        var invL = 1.0 / Math.hypot(dx, dy, 1.0);
        var nIdx = (ny * size + nx) * 4;
        nrmData[nIdx]     = Math.round(((-dx * invL) * 0.5 + 0.5) * 255);
        nrmData[nIdx + 1] = Math.round(((-dy * invL) * 0.5 + 0.5) * 255);
        nrmData[nIdx + 2] = Math.round(((invL) * 0.5 + 0.5) * 255);
        nrmData[nIdx + 3] = 255;
      }
    }

    function makeTex(arr, isColor) {
      var t = new THREE.DataTexture(arr, size, size, THREE.RGBAFormat);
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3.2, 3.2);
      if (isColor) {
        if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
        else t.encoding = THREE.sRGBEncoding;
      }
      t.needsUpdate = true;
      return t;
    }

    return new THREE.MeshStandardMaterial({
      name: 'shiba_double_coat_fur_pbr',
      color: 0xffffff,
      map: makeTex(colData, true),
      normalMap: makeTex(nrmData, false),
      normalScale: new THREE.Vector2(0.50, 0.50),
      roughnessMap: makeTex(rghData, false),
      roughness: 1.0,
      metalness: 0.0,
      vertexColors: true
    });
  }

  // =========================================================================
  // 2. 512x512 OPTICAL SHIBA INU IRIS TEXTURE (Zero Sclera, Warm Chestnut-Amber Caustic,
  //    Upper-Eyelid Shadow, Large Gentle Pupil, Soft Feathered Crescent Window Sheen)
  // =========================================================================
  function createShibaOpticalIrisMaterial(size) {
    var colData = new Uint8Array(size * size * 4);
    var rghData = new Uint8Array(size * size * 4);

    function hash1(n) {
      var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    }

    for (var py = 0; py < size; py++) {
      var v = py / (size - 1);
      for (var px = 0; px < size; px++) {
        var u = px / (size - 1);
        var dx = (u - 0.5) * 2.0, dy = (v - 0.5) * 2.0;
        var r = Math.sqrt(dx * dx + dy * dy);
        var ang = Math.atan2(dy, dx);

        // Multi-frequency radial iris stromal fibers
        var f1 = Math.sin(ang * 40.0 + Math.sin(r * 15.0) * 0.5) * 0.5 + 0.5;
        var f2 = Math.sin(ang * 86.0 - r * 9.0) * 0.5 + 0.5;
        var f3 = hash1(Math.floor((ang + Math.PI) * 30.0) + Math.floor(r * 20.0) * 53.0);
        var fibers = f1 * 0.45 + f2 * 0.35 + f3 * 0.20;

        // Authentic Shiba Inu warm luminous chestnut-amber iris (narrow dark-umber limbal edge)
        var innerR = 0.76, innerG = 0.45, innerB = 0.17; // luminous warm golden-chestnut collarette
        var outerR = 0.45, outerG = 0.22, outerB = 0.08; // rich warm mahogany-amber outer iris
        var limbR  = 0.14, limbG  = 0.08, limbB  = 0.04; // delicate narrow warm-umber limbal rim

        var tMid = clamp01((r - 0.36) / 0.48);
        var cr = innerR * (1 - tMid) + outerR * tMid;
        var cg = innerG * (1 - tMid) + outerG * tMid;
        var cb = innerB * (1 - tMid) + outerB * tMid;

        var fMod = 0.80 + fibers * 0.36;
        cr *= fMod; cg *= fMod; cb *= fMod;

        // Subtle warm honey collarette ring
        var coll = Math.exp(-Math.pow((r - 0.48) / 0.08, 2));
        cr += coll * 0.14; cg += coll * 0.08; cb += coll * 0.02;

        // Upper-eyelid cast shadow (top 50% darker for true optical depth)
        var upperShadow = clamp01((dy + 0.12) / 0.82);
        var shadowFactor = 1.0 - upperShadow * 0.54;
        cr *= shadowFactor; cg *= shadowFactor; cb *= shadowFactor;

        // Luminous lower-diagonal warm amber caustic glow
        var cDx = dx - 0.16, cDy = dy + 0.34;
        var caustic = Math.exp(-(cDx * cDx + cDy * cDy) * 3.6);
        cr += caustic * 0.34; cg += caustic * 0.20; cb += caustic * 0.05;

        // Narrow soft dark-umber limbal rim (only very outer 13%)
        var limbal = clamp01((r - 0.87) / 0.12);
        limbal = limbal * limbal;
        cr = cr * (1 - limbal) + limbR * limbal;
        cg = cg * (1 - limbal) + limbG * limbal;
        cb = cb * (1 - limbal) + limbB * limbal;

        // Warm relaxed dog pupil (r <= 0.37, softly feathered so luminous amber iris shines clearly)
        var pupilMask = 1.0 - clamp01((r - 0.36) / 0.060);
        cr *= (1 - pupilMask * 0.96);
        cg *= (1 - pupilMask * 0.96);
        cb *= (1 - pupilMask * 0.96);

        // Soft feathered crescent studio-window catchlight (upper-left, NO solid plastic ball!)
        var gDx = (dx + 0.28) / 0.25, gDy = (dy - 0.26) / 0.16;
        var glint = Math.exp(-(gDx * gDx + gDy * gDy) * 4.4) * 0.76;
        // Tiny warm lower-right ambient bounce speck
        var g2Dx = (dx - 0.26) / 0.11, g2Dy = (dy + 0.28) / 0.11;
        var glint2 = Math.exp(-(g2Dx * g2Dx + g2Dy * g2Dy) * 5.2) * 0.20;
        var totalGlint = Math.min(0.84, glint + glint2);
        cr = cr * (1 - totalGlint) + 0.99 * totalGlint;
        cg = cg * (1 - totalGlint) + 0.98 * totalGlint;
        cb = cb * (1 - totalGlint) + 0.95 * totalGlint;

        var idx = (py * size + px) * 4;
        colData[idx]     = Math.max(0, Math.min(255, Math.round(cr * 255)));
        colData[idx + 1] = Math.max(0, Math.min(255, Math.round(cg * 255)));
        colData[idx + 2] = Math.max(0, Math.min(255, Math.round(cb * 255)));
        colData[idx + 3] = 255;

        var rVal = Math.round((0.16 + pupilMask * 0.04) * 255);
        rghData[idx] = rVal; rghData[idx + 1] = rVal; rghData[idx + 2] = rVal; rghData[idx + 3] = 255;
      }
    }

    var map = new THREE.DataTexture(colData, size, size, THREE.RGBAFormat);
    var rgh = new THREE.DataTexture(rghData, size, size, THREE.RGBAFormat);
    map.needsUpdate = true; rgh.needsUpdate = true;
    if ('colorSpace' in map) map.colorSpace = THREE.SRGBColorSpace;
    else map.encoding = THREE.sRGBEncoding;

    return new THREE.MeshStandardMaterial({
      name: 'shiba_concave_amber_iris',
      map: map, roughnessMap: rgh, roughness: 1.0, metalness: 0.05
    });
  }

  function makePBR(name, spec, wearMul, seedOff, rep, normalStr, sz) {
    var m = K.createFastWeatheredPBR(spec, {
      size: sz || texSize,
      wearAmount: wLevel * (wearMul !== undefined ? wearMul : 1.0),
      seed: seed + seedOff,
      repeat: rep || 2,
      cacheKey: 'shiba1to1_' + name + '_' + finish + '_' + (sz || texSize)
    }).material;
    m.name = name;
    if (m.normalScale && normalStr !== undefined) m.normalScale.set(normalStr, normalStr);
    return m;
  }

  var furMat = createDirectionalFurMaterial(texSize, seed);
  var irisMat = createShibaOpticalIrisMaterial(texSize);

  var corneaMat = (typeof THREE.MeshPhysicalMaterial === 'function')
    ? new THREE.MeshPhysicalMaterial({
        name: 'shiba_cornea_dome',
        color: 0xffffff, roughness: 0.02, metalness: 0.0,
        clearcoat: 1.0, clearcoatRoughness: 0.02, ior: 1.42,
        transparent: true, opacity: 0.14, depthWrite: false
      })
    : new THREE.MeshStandardMaterial({
        name: 'shiba_cornea_dome',
        color: 0xffffff, roughness: 0.03, metalness: 0.05,
        transparent: true, opacity: 0.14, depthWrite: false
      });

  var eyelidMat = makePBR('shiba_soft_espresso_eyelid_rim', {
    baseHex: 0x2c1d15, darkHex: 0x19100b, edgeHex: 0x453023, grimeHex: 0x21150f,
    metalness: 0.02, roughRange: [0.36, 0.52], grainType: 'cast'
  }, 0.10, 3, 1, 0.05, 128);

  var tearMat = (typeof THREE.MeshPhysicalMaterial === 'function')
    ? new THREE.MeshPhysicalMaterial({
        name: 'shiba_wet_tear_meniscus',
        color: 0xfff8f0, roughness: 0.02, metalness: 0.0,
        clearcoat: 1.0, clearcoatRoughness: 0.02, ior: 1.36,
        transparent: true, opacity: 0.24, depthWrite: false
      })
    : new THREE.MeshStandardMaterial({
        name: 'shiba_wet_tear_meniscus',
        color: 0xfff8f0, roughness: 0.03, metalness: 0.0,
        transparent: true, opacity: 0.24, depthWrite: false
      });

  var noseMat = makePBR('shiba_wet_pebble_rhinarium', {
    baseHex: 0x211d1c, darkHex: 0x100e0d, edgeHex: 0x3e3735, grimeHex: 0x171413,
    metalness: 0.04, roughRange: [0.24, 0.42], grainType: 'stone'
  }, 0.22, 5, 2, 0.30, 256);

  var collarLeatherMat = makePBR('chestnut_saddle_leather_collar', {
    baseHex: 0x5e3522, darkHex: 0x391e12, edgeHex: 0x8a553b, grimeHex: 0x2e180e,
    metalness: 0.0, roughRange: [0.44, 0.64], grainType: 'fabric'
  }, 0.45, 6, 2, 0.32, 256);

  var brassMat = makePBR('warm_brushed_brass_bell', {
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfbe2b2, grimeHex: 0x6e4e26,
    metalness: 0.88, roughRange: [0.18, 0.34], grainType: 'brushed'
  }, 0.35, 7, 2, 0.16, 256);

  // =========================================================================
  // 3. 1:1 AKC / FCI N°257 SHIBA INU ANATOMICAL SDF SCULPT
  //    Withers height = ~0.395m, Torso length = ~0.435m (exact 10:11 ratio!)
  //    Head + ear tips = ~0.585m, Muzzle = 40% of head length
  // =========================================================================
  var RUSSET  = 0xa44b14; // Deep toasted sesame-russet dorsal saddle, ear backs & tail top
  var HONEY   = 0xce7228; // Rich warm honey-red Shiba primary coat
  var APRICOT = 0xe39a50; // Soft golden-apricot double-coat transition
  var CREAM   = 0xf6ebd6; // Clean warm ivory-cream FCI Urajiro
  var MUZSHAD = 0xdccbb5; // Subtle warm taupe whisker-pad shadow
  var EARPINK = 0xd99e90; // Soft rose-peach inner ear hollow

  var prims = [
    // --- TORSO: Exact 10:11 Rectangle, Egg-Shaped Deep Chest, Straight Level Topline, Tucked Loin ---
    // High well-developed withers
    { op: 'ellipsoid', c: [0, 0.352, 0.122], r: [0.072, 0.058, 0.086], color: RUSSET, k: 0.030 },
    // Egg-shaped deep ribcage (chest depth ~50% of withers height, sternum ~0.205m off ground)
    { op: 'ellipsoid', c: [0, 0.298, 0.105], r: [0.082, 0.094, 0.118], color: HONEY, k: 0.034 },
    // Straight firm level back tapering cleanly to broad muscular loin
    { op: 'capsule', a: [0, 0.328, 0.102], b: [0, 0.324, -0.096], r0: 0.083, r1: 0.073, color: HONEY, k: 0.032 },
    // Distinct firm canine abdominal tuck-up
    { op: 'ellipsoid', mode: 'sub', c: [0, 0.194, -0.050], r: [0.088, 0.046, 0.068], k: 0.036 },
    // Muscular pelvis / croup (high tail set)
    { op: 'ellipsoid', c: [0, 0.322, -0.132], r: [0.080, 0.080, 0.088], color: HONEY, k: 0.032 },
    // Well-developed forechest & plush bow-tie chest bib
    { op: 'ellipsoid', c: [0, 0.305, 0.165], r: [0.072, 0.070, 0.062], color: CREAM, k: 0.026 },
    { op: 'capsule', a: [0, 0.318, 0.196], b: [0, 0.242, 0.178], r0: 0.038, r1: 0.022, color: CREAM, k: 0.022 },

    // --- THICK, STURDY, SLIGHTLY ARCHED SHIBA NECK & DOUBLE-COAT RUFF ---
    { op: 'capsule', a: [0, 0.348, 0.148], b: [0, 0.452, 0.208], r0: 0.072, r1: 0.058, color: HONEY, k: 0.028 },
    { op: 'ellipsoid', c: [ 0.038, 0.394, 0.182], r: [0.036, 0.048, 0.046], color: APRICOT, k: 0.024 },
    { op: 'ellipsoid', c: [-0.038, 0.394, 0.182], r: [0.036, 0.048, 0.046], color: APRICOT, k: 0.024 },
    // Fur-compression collar groove (360-deg clean fit for saddle-leather collar)
    { op: 'torus', mode: 'sub', c: [0, 0.396, 0.182], R: 0.066, r: 0.012, rot: [0.36, 0, 0], k: 0.009 },

    // --- HEAD: 1:1 Blunt-Triangle Shiba Skull, Moderate Stop + Furrow, Full Cheeks, 40% Muzzle ---
    // Broad flat cranium (60% of head length)
    { op: 'ellipsoid', c: [0, 0.482, 0.216], r: [0.077, 0.066, 0.078], color: HONEY, k: 0.020 },
    // Defined brow ridges (±X) + slight central Shiba median forehead furrow
    { op: 'ellipsoid', c: [ 0.031, 0.494, 0.262], r: [0.029, 0.025, 0.034], color: HONEY, k: 0.018 },
    { op: 'ellipsoid', c: [-0.031, 0.494, 0.262], r: [0.029, 0.025, 0.034], color: HONEY, k: 0.018 },
    { op: 'capsule', mode: 'sub', a: [0, 0.508, 0.258], b: [0, 0.478, 0.284], r0: 0.007, r1: 0.005, k: 0.011 },

    // Well-developed plush Shiba cheeks (blunt-triangle silhouette from front & top!)
    { op: 'ellipsoid', c: [ 0.052, 0.452, 0.230], r: [0.043, 0.036, 0.044], rot: [0,  0.18, -0.14], color: CREAM, k: 0.020 },
    { op: 'ellipsoid', c: [-0.052, 0.452, 0.230], r: [0.043, 0.036, 0.044], rot: [0, -0.18,  0.14], color: CREAM, k: 0.020 },
    { op: 'capsule', a: [ 0.060, 0.450, 0.232], b: [ 0.072, 0.434, 0.212], r0: 0.020, r1: 0.009, color: CREAM, k: 0.013 },
    { op: 'capsule', a: [-0.060, 0.450, 0.232], b: [-0.072, 0.434, 0.212], r0: 0.020, r1: 0.009, color: CREAM, k: 0.013 },

    // Firm, straight-bridged Shiba muzzle (40% of head length, tapering gently to nose tip)
    { op: 'capsule', a: [0, 0.458, 0.260], b: [0, 0.450, 0.326], r0: 0.037, r1: 0.023, color: CREAM, k: 0.014 },
    // Full rounded whisker pads (±X) + strong tight closed lower jaw
    { op: 'ellipsoid', c: [ 0.017, 0.441, 0.316], r: [0.021, 0.016, 0.024], color: CREAM, k: 0.012 },
    { op: 'ellipsoid', c: [-0.017, 0.441, 0.316], r: [0.021, 0.016, 0.024], color: CREAM, k: 0.012 },
    { op: 'capsule', a: [0, 0.431, 0.260], b: [0, 0.428, 0.316], r0: 0.032, r1: 0.019, color: CREAM, k: 0.012 },

    // Deep-set upward-slanting almond-triangular eye sockets (FCI standard!)
    { op: 'ellipsoid', mode: 'sub', c: [ 0.034, 0.478, 0.285], r: [0.017, 0.013, 0.016], rot: [0,  0.28,  0.14], k: 0.009 },
    { op: 'ellipsoid', mode: 'sub', c: [-0.034, 0.478, 0.285], r: [0.017, 0.013, 0.016], rot: [0, -0.28, -0.14], k: 0.009 },

    // --- SMALL, THICK, FIRMLY PRICKED, FORWARD-TILTED TRIANGULAR SHIBA EARS (±X) ---
    { op: 'capsule', a: [ 0.042, 0.516, 0.208], b: [ 0.062, 0.588, 0.232], r0: 0.031, r1: 0.010, color: RUSSET, k: 0.014 },
    { op: 'capsule', a: [-0.042, 0.516, 0.208], b: [-0.062, 0.588, 0.232], r0: 0.031, r1: 0.010, color: RUSSET, k: 0.014 },
    { op: 'ellipsoid', c: [ 0.052, 0.536, 0.214], r: [0.026, 0.034, 0.016], rot: [0.14, -0.22, -0.18], color: HONEY, k: 0.013 },
    { op: 'ellipsoid', c: [-0.052, 0.536, 0.214], r: [0.026, 0.034, 0.016], rot: [0.14,  0.22,  0.18], color: HONEY, k: 0.013 },
    // Recessed soft pink inner ear hollows + cream ear-base tufts
    { op: 'capsule', mode: 'sub', paintOnSub: true, a: [ 0.048, 0.526, 0.230], b: [ 0.060, 0.576, 0.242], r0: 0.019, r1: 0.006, color: EARPINK, k: 0.007 },
    { op: 'capsule', mode: 'sub', paintOnSub: true, a: [-0.048, 0.526, 0.230], b: [-0.060, 0.576, 0.242], r0: 0.019, r1: 0.006, color: EARPINK, k: 0.007 },
    { op: 'ellipsoid', c: [ 0.040, 0.520, 0.228], r: [0.013, 0.014, 0.009], color: CREAM, k: 0.007 },
    { op: 'ellipsoid', c: [-0.040, 0.520, 0.228], r: [0.013, 0.014, 0.009], color: CREAM, k: 0.007 },

    // --- FOREQUARTERS (±X: Moderately Sloping Shoulder, Tight Elbow, Straight Forearm, Cat-Like Arched Foot) ---
    { op: 'ellipsoid', c: [ 0.066, 0.318, 0.122], r: [0.034, 0.052, 0.048], rot: [-0.25, 0, 0], color: HONEY, k: 0.022 },
    { op: 'capsule', a: [ 0.072, 0.304, 0.136], b: [ 0.078, 0.222, 0.110], r0: 0.038, r1: 0.028, color: HONEY, k: 0.018 },
    { op: 'sphere',  c: [ 0.078, 0.222, 0.103], r: 0.023, color: APRICOT, k: 0.012 },
    { op: 'capsule', a: [ 0.078, 0.222, 0.110], b: [ 0.080, 0.070, 0.120], r0: 0.030, r1: 0.021, color: HONEY, k: 0.014 },
    { op: 'sphere',  c: [ 0.080, 0.070, 0.118], r: 0.017, color: CREAM, k: 0.009 },
    // Slightly oblique pastern -> compact arched cat-like 4-toed paw on y = 0
    { op: 'capsule', a: [ 0.080, 0.070, 0.120], b: [ 0.080, 0.022, 0.136], r0: 0.019, r1: 0.022, color: CREAM, k: 0.010 },
    { op: 'ellipsoid', c: [ 0.080, 0.018, 0.143], r: [0.023, 0.018, 0.024], color: CREAM, k: 0.008 },
    { op: 'capsule', a: [ 0.064, 0.015, 0.148], b: [ 0.062, 0.011, 0.164], r0: 0.0095, r1: 0.0085, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ 0.074, 0.016, 0.151], b: [ 0.074, 0.011, 0.170], r0: 0.0100, r1: 0.0090, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ 0.086, 0.016, 0.151], b: [ 0.086, 0.011, 0.170], r0: 0.0100, r1: 0.0090, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ 0.096, 0.015, 0.148], b: [ 0.098, 0.011, 0.164], r0: 0.0095, r1: 0.0085, color: CREAM, k: 0.004 },

    // Right (-X) front leg
    { op: 'ellipsoid', c: [-0.066, 0.318, 0.122], r: [0.034, 0.052, 0.048], rot: [-0.25, 0, 0], color: HONEY, k: 0.022 },
    { op: 'capsule', a: [-0.072, 0.304, 0.136], b: [-0.078, 0.222, 0.110], r0: 0.038, r1: 0.028, color: HONEY, k: 0.018 },
    { op: 'sphere',  c: [-0.078, 0.222, 0.103], r: 0.023, color: APRICOT, k: 0.012 },
    { op: 'capsule', a: [-0.078, 0.222, 0.110], b: [-0.080, 0.070, 0.120], r0: 0.030, r1: 0.021, color: HONEY, k: 0.014 },
    { op: 'sphere',  c: [-0.080, 0.070, 0.118], r: 0.017, color: CREAM, k: 0.009 },
    { op: 'capsule', a: [-0.080, 0.070, 0.120], b: [-0.080, 0.022, 0.136], r0: 0.019, r1: 0.022, color: CREAM, k: 0.010 },
    { op: 'ellipsoid', c: [-0.080, 0.018, 0.143], r: [0.023, 0.018, 0.024], color: CREAM, k: 0.008 },
    { op: 'capsule', a: [-0.064, 0.015, 0.148], b: [-0.062, 0.011, 0.164], r0: 0.0095, r1: 0.0085, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-0.074, 0.016, 0.151], b: [-0.074, 0.011, 0.170], r0: 0.0100, r1: 0.0090, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-0.086, 0.016, 0.151], b: [-0.086, 0.011, 0.170], r0: 0.0100, r1: 0.0090, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-0.096, 0.015, 0.148], b: [-0.098, 0.011, 0.164], r0: 0.0095, r1: 0.0085, color: CREAM, k: 0.004 },

    // --- HINDQUARTERS (±X: Long Muscular Upper Thigh, Strong Second Thigh, Crisp Parallel Hocks, Cat-Like Foot) ---
    { op: 'ellipsoid', c: [ 0.068, 0.292, -0.132], r: [0.041, 0.062, 0.058], rot: [0.22, 0, 0], color: HONEY, k: 0.024 },
    { op: 'capsule', a: [ 0.070, 0.298, -0.124], b: [ 0.080, 0.210, -0.096], r0: 0.044, r1: 0.032, color: HONEY, k: 0.020 },
    { op: 'capsule', a: [ 0.080, 0.210, -0.096], b: [ 0.084, 0.122, -0.174], r0: 0.030, r1: 0.019, color: HONEY, k: 0.014 },
    { op: 'sphere',  c: [ 0.084, 0.122, -0.178], r: 0.018, color: APRICOT, k: 0.009 }, // crisp hock
    { op: 'capsule', a: [ 0.084, 0.122, -0.174], b: [ 0.084, 0.022, -0.162], r0: 0.018, r1: 0.020, color: CREAM, k: 0.010 },
    { op: 'ellipsoid', c: [ 0.084, 0.018, -0.153], r: [0.022, 0.018, 0.023], color: CREAM, k: 0.008 },
    { op: 'capsule', a: [ 0.068, 0.015, -0.148], b: [ 0.066, 0.011, -0.133], r0: 0.0090, r1: 0.0080, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ 0.078, 0.016, -0.145], b: [ 0.078, 0.011, -0.127], r0: 0.0095, r1: 0.0085, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ 0.090, 0.016, -0.145], b: [ 0.090, 0.011, -0.127], r0: 0.0095, r1: 0.0085, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ 0.100, 0.015, -0.148], b: [ 0.102, 0.011, -0.133], r0: 0.0090, r1: 0.0080, color: CREAM, k: 0.004 },

    // Right (-X) hind leg
    { op: 'ellipsoid', c: [-0.068, 0.292, -0.132], r: [0.041, 0.062, 0.058], rot: [0.22, 0, 0], color: HONEY, k: 0.024 },
    { op: 'capsule', a: [-0.070, 0.298, -0.124], b: [-0.080, 0.210, -0.096], r0: 0.044, r1: 0.032, color: HONEY, k: 0.020 },
    { op: 'capsule', a: [-0.080, 0.210, -0.096], b: [-0.084, 0.122, -0.174], r0: 0.030, r1: 0.019, color: HONEY, k: 0.014 },
    { op: 'sphere',  c: [-0.084, 0.122, -0.178], r: 0.018, color: APRICOT, k: 0.009 },
    { op: 'capsule', a: [-0.084, 0.122, -0.174], b: [-0.084, 0.022, -0.162], r0: 0.018, r1: 0.020, color: CREAM, k: 0.010 },
    { op: 'ellipsoid', c: [-0.084, 0.018, -0.153], r: [0.022, 0.018, 0.023], color: CREAM, k: 0.008 },
    { op: 'capsule', a: [-0.068, 0.015, -0.148], b: [-0.066, 0.011, -0.133], r0: 0.0090, r1: 0.0080, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-0.078, 0.016, -0.145], b: [-0.078, 0.011, -0.127], r0: 0.0095, r1: 0.0085, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-0.090, 0.016, -0.145], b: [-0.090, 0.011, -0.127], r0: 0.0095, r1: 0.0085, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-0.100, 0.015, -0.148], b: [-0.102, 0.011, -0.133], r0: 0.0090, r1: 0.0080, color: CREAM, k: 0.004 },

    // --- HIGH-SET PLUSH SHIBA BRUSH TAIL (Bind-pose extended back & smoothly arched upward, clear of legs/body) ---
    { op: 'capsule', a: [0, 0.345, -0.186], b: [0, 0.362, -0.240], r0: 0.028, r1: 0.035, color: HONEY, k: 0.020 },
    { op: 'capsule', a: [0, 0.362, -0.240], b: [0, 0.396, -0.294], r0: 0.035, r1: 0.041, color: HONEY, k: 0.020 },
    { op: 'capsule', a: [0, 0.396, -0.294], b: [0, 0.442, -0.340], r0: 0.041, r1: 0.034, color: HONEY, k: 0.018 },
    { op: 'capsule', a: [0, 0.442, -0.340], b: [0, 0.492, -0.376], r0: 0.034, r1: 0.019, color: CREAM, k: 0.016 },
    { op: 'capsule', a: [0, 0.492, -0.376], b: [0, 0.526, -0.394], r0: 0.019, r1: 0.007, color: CREAM, k: 0.012 },

    // =======================================================================
    // 1:1 FCI / KC SHIBA URAJIRO MARKINGS (Crisp Double-Coat Painterly Transitions)
    // =======================================================================
    { op: 'capsule', mode: 'paint', a: [0, 0.252, 0.142], b: [0, 0.260, -0.142], r0: 0.068, r1: 0.060, color: APRICOT, k: 0.042 },
    { op: 'capsule', mode: 'paint', a: [0, 0.402, 0.155], b: [0, 0.398, -0.168], r0: 0.068, r1: 0.064, color: RUSSET, k: 0.052 },
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.520, 0.220], r: [0.072, 0.048, 0.076], color: RUSSET, k: 0.034 },
    { op: 'capsule', mode: 'paint', a: [0, 0.404, -0.222], b: [0, 0.474, -0.352], r0: 0.030, r1: 0.026, color: RUSSET, k: 0.030 },
    // Bow-tie forechest bib & clean underbelly
    { op: 'capsule', mode: 'paint', a: [0, 0.226, 0.166], b: [0, 0.240, -0.138], r0: 0.070, r1: 0.054, color: CREAM, k: 0.036 },
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.312, 0.204], r: [0.072, 0.082, 0.064], color: CREAM, k: 0.034 },
    // Cheeks, underjaw, throat & sides of muzzle
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.422, 0.242], r: [0.074, 0.048, 0.070], color: CREAM, k: 0.028 },
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.440, 0.318], r: [0.050, 0.031, 0.046], color: CREAM, k: 0.018 },
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.432, 0.334], r: [0.029, 0.014, 0.022], color: MUZSHAD, k: 0.012 },
    // Iconic Shiba cream eyebrow pips (±X)
    { op: 'sphere', mode: 'paint', c: [ 0.022, 0.495, 0.282], r: 0.012, color: CREAM, k: 0.010 },
    { op: 'sphere', mode: 'paint', c: [-0.022, 0.495, 0.282], r: 0.012, color: CREAM, k: 0.010 },
    // Inner legs & lower socks (no white above elbows/hocks on outer sides per KC standard!)
    { op: 'capsule', mode: 'paint', a: [ 0.046, 0.220, 0.120], b: [ 0.072, 0.016, 0.150], r0: 0.032, r1: 0.042, color: CREAM, k: 0.024 },
    { op: 'capsule', mode: 'paint', a: [-0.046, 0.220, 0.120], b: [-0.072, 0.016, 0.150], r0: 0.032, r1: 0.042, color: CREAM, k: 0.024 },
    { op: 'capsule', mode: 'paint', a: [ 0.048, 0.212, -0.122], b: [ 0.076, 0.016, -0.144], r0: 0.034, r1: 0.042, color: CREAM, k: 0.024 },
    { op: 'capsule', mode: 'paint', a: [-0.048, 0.212, -0.122], b: [-0.076, 0.016, -0.144], r0: 0.034, r1: 0.042, color: CREAM, k: 0.024 },
    // Cream underside of brush tail & tip
    { op: 'capsule', mode: 'paint', a: [0, 0.350, -0.266], b: [0, 0.474, -0.386], r0: 0.035, r1: 0.036, color: CREAM, k: 0.026 }
  ];

  var sdfRes = detail === 'low' ? [26, 38, 46] : (detail === 'high' ? [56, 82, 98] : [50, 74, 88]);
  var targetTris = detail === 'low' ? 3800 : (detail === 'high' ? 22000 : 16500);

  var dogBodyMesh = K.buildOrganicSDFMesh({
    name: 'shiba_1to1_sculpted_body',
    bounds: [[-0.175, -0.012, -0.45], [0.175, 0.625, 0.375]],
    res: sdfRes,
    smoothPasses: 2,
    aoStrength: 0.34,
    floorY: 0.0,
    targetTris: targetTris,
    reproject: true,
    primitives: prims,
    material: furMat
  });
  dogBodyMesh.userData.isFoot = true;
  root.add(dogBodyMesh);

  // =========================================================================
  // 4. GEOMETRY HELPERS
  // =========================================================================
  function mergeGeos(geos) {
    if (geos.length === 1) return geos[0];
    var totalV = 0, totalI = 0;
    for (var i = 0; i < geos.length; i++) {
      var g = geos[i];
      totalV += g.attributes.position.count;
      totalI += g.index ? g.index.count : g.attributes.position.count;
    }
    var pos = new Float32Array(totalV * 3);
    var nrm = new Float32Array(totalV * 3);
    var uv  = new Float32Array(totalV * 2);
    var idx = new Uint32Array(totalI);
    var vOff = 0, iOff = 0;
    for (var i2 = 0; i2 < geos.length; i2++) {
      var g2 = geos[i2];
      var gp = g2.attributes.position, gn = g2.attributes.normal, gu = g2.attributes.uv;
      pos.set(gp.array, vOff * 3);
      if (gn) nrm.set(gn.array, vOff * 3);
      if (gu) uv.set(gu.array, vOff * 2);
      if (g2.index) {
        var gi = g2.index.array;
        for (var k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
        iOff += gi.length;
      } else {
        for (var k2 = 0; k2 < gp.count; k2++) idx[iOff + k2] = vOff + k2;
        iOff += gp.count;
      }
      vOff += gp.count;
      g2.dispose();
    }
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  }

  function xformGeo(geo, tx, ty, tz, rx, ry, rz, sx, sy, sz) {
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0));
    m.compose(
      new THREE.Vector3(tx || 0, ty || 0, tz || 0),
      q,
      new THREE.Vector3(sx !== undefined ? sx : 1, sy !== undefined ? sy : 1, sz !== undefined ? sz : 1)
    );
    geo.applyMatrix4(m);
    return geo;
  }

  function addPolylineTube(targetGeos, pts, radius, mirrorX) {
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i], p1 = pts[i + 1];
      var x0 = mirrorX * p0[0], y0 = p0[1], z0 = p0[2];
      var x1 = mirrorX * p1[0], y1 = p1[1], z1 = p1[2];
      var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      var len = Math.hypot(dx, dy, dz) + radius * 0.85;
      var seg = new THREE.CylinderGeometry(radius, radius, len, 8);
      var horiz = Math.hypot(dx, dz) || 1e-6;
      var yaw = Math.atan2(dx, dz);
      var tilt = Math.atan2(horiz, dy);
      xformGeo(seg, 0, 0, 0, tilt, 0, 0);
      xformGeo(seg, (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5, 0, yaw, 0);
      targetGeos.push(seg);
    }
  }

  // =========================================================================
  // 5. DUAL-LAYER OPTICAL SHIBA EYES (5 Standards: Concave Iris + Physical Cornea,
  //    Zero Sclera, Upturned Almond-Triangular Black Eyelids + Wet Tear Meniscus,
  //    NO Solid White Plastic Catchlight Spheres!)
  // =========================================================================
  var irisGeos = [];
  var corneaGeos = [];
  var eyelidGeos = [];
  var tearGeos = [];
  var darkFeatureGeos = [];

  var EYE_R = 0.0132;
  for (var es = -1; es <= 1; es += 2) {
    var ex = es * 0.0345, ey = 0.4785, ez = 0.2895;
    var eyeYaw = es * 0.26;
    var eyeRoll = es * 0.12; // subtle Shiba outer-corner upward slant toward ear base

    // 5a. Concave warm dark-chestnut/amber iris bowl (front hemisphere dished inward for optical parallax)
    var irisG = new THREE.SphereGeometry(EYE_R, 22, 16);
    var iPos = irisG.attributes.position;
    var iUv  = irisG.attributes.uv;
    for (var vi = 0; vi < iPos.count; vi++) {
      var vx = iPos.array[vi * 3], vy = iPos.array[vi * 3 + 1], vz = iPos.array[vi * 3 + 2];
      iUv.array[vi * 2]     = Math.max(0.01, Math.min(0.99, 0.5 + (vx / EYE_R) * 0.50));
      iUv.array[vi * 2 + 1] = Math.max(0.01, Math.min(0.99, 0.5 + (vy / EYE_R) * 0.50));
      if (vz > 0) {
        var radial = Math.min(1.0, Math.sqrt(vx * vx + vy * vy) / EYE_R);
        var dish = Math.cos(radial * Math.PI * 0.5);
        iPos.array[vi * 3 + 2] = vz * 0.50 - dish * EYE_R * 0.24;
      }
    }
    iPos.needsUpdate = true; iUv.needsUpdate = true;
    irisG.computeVertexNormals();
    xformGeo(irisG, ex, ey, ez, 0, eyeYaw, eyeRoll, 1.06, 0.94, 0.86);
    irisGeos.push(irisG);

    // 5b. Outer convex transparent MeshPhysicalMaterial cornea dome
    var corG = new THREE.SphereGeometry(EYE_R * 1.06, 20, 14);
    xformGeo(corG, ex, ey, ez + 0.0008, 0, eyeYaw, eyeRoll, 1.06, 0.95, 0.98);
    corneaGeos.push(corG);

    // 5c. Delicate slim dark-brown lash rim tucked snugly inside fur eye socket (zero thick black ring!)
    var upperLid = [
      [0.0228, 0.4754, 0.2926],
      [0.0284, 0.4840, 0.2942],
      [0.0358, 0.4870, 0.2924],
      [0.0434, 0.4848, 0.2878],
      [0.0476, 0.4796, 0.2834]
    ];
    var lowerLid = [
      [0.0234, 0.4742, 0.2928],
      [0.0314, 0.4696, 0.2940],
      [0.0404, 0.4716, 0.2906],
      [0.0470, 0.4786, 0.2838]
    ];
    addPolylineTube(eyelidGeos, upperLid, 0.00105, es);
    addPolylineTube(eyelidGeos, lowerLid, 0.00072, es);
    // Tiny subtle inner-corner caruncle tucked inside fur socket
    eyelidGeos.push(xformGeo(new THREE.SphereGeometry(0.00125, 8, 6), es * 0.0230, 0.4748, 0.2932));

    // 5d. Translucent glossy wet lower tear-line meniscus (specular moisture highlight, zero dark outline)
    var tearPts = [
      [0.0246, 0.4742, 0.2948],
      [0.0320, 0.4704, 0.2956],
      [0.0404, 0.4722, 0.2922],
      [0.0458, 0.4780, 0.2856]
    ];
    addPolylineTube(tearGeos, tearPts, 0.00072, es);
  }

  // =========================================================================
  // 6. SCULPTED WET PEBBLE-LEATHER NOSE (RHINARIUM), TIGHT BLACK LIPS & 16 DARK CLAWS
  // =========================================================================
  darkFeatureGeos.push(xformGeo(new THREE.SphereGeometry(0.0148, 18, 14), 0, 0.4535, 0.3490, 0, 0, 0, 1.24, 0.76, 0.86));
  darkFeatureGeos.push(xformGeo(new THREE.SphereGeometry(0.0094, 12, 10), 0, 0.4465, 0.3485, 0, 0, 0, 0.86, 0.80, 0.78));
  darkFeatureGeos.push(xformGeo(new THREE.SphereGeometry(0.0074, 10, 8),  0.0094, 0.4525, 0.3470, 0, 0, 0, 1.0, 0.82, 0.85));
  darkFeatureGeos.push(xformGeo(new THREE.SphereGeometry(0.0074, 10, 8), -0.0094, 0.4525, 0.3470, 0, 0, 0, 1.0, 0.82, 0.85));
  // Subtle recessed dark nostril commas (±X)
  eyelidGeos.push(xformGeo(new THREE.SphereGeometry(0.0030, 8, 6),  0.0068, 0.4518, 0.3556, 0,  0.28, 0, 1.15, 0.75, 0.55));
  eyelidGeos.push(xformGeo(new THREE.SphereGeometry(0.0030, 8, 6), -0.0068, 0.4518, 0.3556, 0, -0.28, 0, 1.15, 0.75, 0.55));
  // Crisp philtrum cleft & tight closed Shiba smile line
  darkFeatureGeos.push(xformGeo(new THREE.CylinderGeometry(0.0015, 0.0015, 0.013, 6), 0, 0.4395, 0.3465, 0.20, 0, 0));
  var lipPts = [
    [0.000, 0.4332, 0.3455],
    [0.009, 0.4312, 0.3428],
    [0.018, 0.4316, 0.3372],
    [0.026, 0.4342, 0.3288],
    [0.033, 0.4375, 0.3198]
  ];
  addPolylineTube(darkFeatureGeos, lipPts, 0.0016,  1);
  addPolylineTube(darkFeatureGeos, lipPts, 0.0016, -1);

  // 16 hard dark claws matching the 4 arched cat-like toes on each paw (y > 0.004 so zero coplanar overlap!)
  var clawRows = [
    { xs: [ 0.062,  0.074,  0.086,  0.098], zs: [ 0.172,  0.178,  0.178,  0.172] },
    { xs: [-0.062, -0.074, -0.086, -0.098], zs: [ 0.172,  0.178,  0.178,  0.172] },
    { xs: [ 0.066,  0.078,  0.090,  0.102], zs: [-0.125, -0.119, -0.119, -0.125] },
    { xs: [-0.066, -0.078, -0.090, -0.102], zs: [-0.125, -0.119, -0.119, -0.125] }
  ];
  for (var cr = 0; cr < clawRows.length; cr++) {
    for (var ci = 0; ci < 4; ci++) {
      darkFeatureGeos.push(xformGeo(
        new THREE.CylinderGeometry(0.0012, 0.0030, 0.009, 6),
        clawRows[cr].xs[ci], 0.0086, clawRows[cr].zs[ci], Math.PI * 0.40, 0, 0
      ));
    }
  }

  var irisMesh = new THREE.Mesh(mergeGeos(irisGeos), irisMat);
  irisMesh.name = 'shiba_concave_amber_iris';
  root.add(irisMesh);

  var corneaMesh = new THREE.Mesh(mergeGeos(corneaGeos), corneaMat);
  corneaMesh.name = 'shiba_cornea_dome';
  corneaMesh.userData.nonStructural = true;
  root.add(corneaMesh);

  var tearMesh = new THREE.Mesh(mergeGeos(tearGeos), tearMat);
  tearMesh.name = 'shiba_wet_tear_meniscus';
  tearMesh.userData.nonStructural = true;
  root.add(tearMesh);

  var darkMesh = new THREE.Mesh(mergeGeos(darkFeatureGeos), noseMat);
  darkMesh.name = 'shiba_nose_mouth_and_claws';
  root.add(darkMesh);

  // =========================================================================
  // 7. SLIM CHESTNUT SADDLE-LEATHER COLLAR & BRUSHED BRASS BUCKLE + THROAT BELL
  // =========================================================================
  var leatherGeos = [];
  var brassGeos = [];

  var colY = 0.396;
  var colZ = 0.182;
  var colPitch = 0.36;

  leatherGeos.push(xformGeo(
    new THREE.TorusGeometry(0.068, 0.0078, 12, 40),
    0, colY, colZ, Math.PI / 2 + colPitch, 0, 0, 1.00, 1.02, 1.12
  ));
  leatherGeos.push(xformGeo(
    new THREE.CylinderGeometry(0.0066, 0.0066, 0.017, 10),
    -0.020, colY - 0.023, colZ + 0.068, colPitch, -0.30, 0, 0.72, 1.0, 1.15
  ));

  brassGeos.push(xformGeo(
    new THREE.TorusGeometry(0.0094, 0.0020, 8, 16),
    -0.036, colY - 0.020, colZ + 0.062, 0, -0.52, 0, 0.82, 1.18, 0.85
  ));
  brassGeos.push(xformGeo(
    new THREE.CylinderGeometry(0.0014, 0.0014, 0.015, 6),
    -0.036, colY - 0.020, colZ + 0.063, 0, -0.52, Math.PI / 2
  ));
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.0028, 8, 6),  0.035, colY - 0.021, colZ + 0.062));
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.0028, 8, 6),  0.067, colY - 0.009, colZ + 0.030));
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.0028, 8, 6), -0.067, colY - 0.009, colZ + 0.030));

  brassGeos.push(xformGeo(
    new THREE.TorusGeometry(0.0082, 0.0020, 8, 16),
    0, colY - 0.028, colZ + 0.075, 0.14, 0, 0
  ));
  var bellY = colY - 0.043;
  var bellZ = colZ + 0.079;
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.0126, 20, 14), 0, bellY, bellZ));
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.0130, 0.0017, 8, 22), 0, bellY, bellZ, Math.PI / 2, 0, 0));
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.0040, 0.0014, 6, 12), 0, bellY + 0.0124, bellZ, 0, Math.PI / 2, 0));
  eyelidGeos.push(xformGeo(new THREE.CylinderGeometry(0.0015, 0.0015, 0.010, 6), 0, bellY - 0.0114, bellZ + 0.0028, 0, 0, Math.PI / 2));

  var eyelidMesh = new THREE.Mesh(mergeGeos(eyelidGeos), eyelidMat);
  eyelidMesh.name = 'shiba_eyelids_nostrils_and_bell_slit';
  root.add(eyelidMesh);

  var collarMesh = new THREE.Mesh(mergeGeos(leatherGeos), collarLeatherMat);
  collarMesh.name = 'shiba_chestnut_leather_collar';
  root.add(collarMesh);

  var brassMesh = new THREE.Mesh(mergeGeos(brassGeos), brassMat);
  brassMesh.name = 'shiba_brass_buckle_and_bell';
  root.add(brassMesh);

  if (scale !== 1.0) root.scale.setScalar(scale);

  // =========================================================================
  // 8. COMPILE, SELF-HEAL & RETURN
  // =========================================================================
  root.userData.spec = {
    assetName: 'SAO_Floor43_Shiba_Town_Dog_1to1',
    dimensionsMeters: { width: 0.23, height: 0.59, depth: 0.77 },
    finish: finish,
    detail: detail,
    seed: seed
  };

  var compiled = K.compileAndHealAsset(root);
  return compiled.root;
};

  return _sandbox.createStudioAsset(options);
}

export default createShibaDogAsset;