import { StudioKernel as _SK } from './studio-kernel.js';
import * as THREE from '../../floor-041/three.module.min.js';

function _hexToRgb01(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}
function _sminPoly(a, b, k) {
  if (k <= 1e-6) return a <= b ? [a, 0] : [b, 1];
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  const d = Math.min(a, b) - h * h * k * 0.25;
  const w = Math.max(0, Math.min(1, 0.5 + 0.5 * (a - b) / k));
  return [d, w];
}
function _smaxPoly(a, b, k) {
  const s = _sminPoly(-a, -b, k);
  return [-s[0], s[1]];
}
function _evalPrim(p, x, y, z) {
  let lx = x - p.c[0], ly = y - p.c[1], lz = z - p.c[2];
  if (p.invRot) {
    const m = p.invRot;
    const rx = m[0]*lx + m[3]*ly + m[6]*lz;
    const ry = m[1]*lx + m[4]*ly + m[7]*lz;
    const rz = m[2]*lx + m[5]*ly + m[8]*lz;
    lx = rx; ly = ry; lz = rz;
  }
  if (p.op === 'sphere') return Math.hypot(lx, ly, lz) - p.r;
  if (p.op === 'ellipsoid') {
    const [rx2, ry2, rz2] = p.r;
    const k0 = Math.hypot(lx / rx2, ly / ry2, lz / rz2);
    if (k0 < 1e-7) return -Math.min(rx2, ry2, rz2);
    const k1 = Math.hypot(lx / (rx2 * rx2), ly / (ry2 * ry2), lz / (rz2 * rz2));
    return k0 * (k0 - 1.0) / k1;
  }
  if (p.op === 'capsule') {
    const [ax, ay, az] = p.a, [bx, by, bz] = p.b;
    const pax = x - ax, pay = y - ay, paz = z - az;
    const bax = bx - ax, bay = by - ay, baz = bz - az;
    const h = Math.max(0, Math.min(1, (pax*bax + pay*bay + paz*baz) / (bax*bax + bay*bay + baz*baz + 1e-9)));
    const r = p.r1 !== undefined ? (p.r0 + (p.r1 - p.r0) * h) : p.r;
    return Math.hypot(pax - bax*h, pay - bay*h, paz - baz*h) - r;
  }
  if (p.op === 'torus') { const qx = Math.hypot(lx, lz) - p.R; return Math.hypot(qx, ly) - p.r; }
  return 1e6;
}

function _fallbackBuildOrganicSDFMesh(spec) {
  const res = spec.res || 44;
  const [nx, ny, nz] = Array.isArray(res) ? res : [res, res, res];
  const [bMin, bMax] = spec.bounds;
  const dx = (bMax[0] - bMin[0]) / (nx - 1);
  const dy = (bMax[1] - bMin[1]) / (ny - 1);
  const dz = (bMax[2] - bMin[2]) / (nz - 1);
  const prims = (spec.primitives || []).map((p) => {
    const copy = Object.assign({}, p, {
      c: p.c || [0, 0, 0],
      rgb: _hexToRgb01(p.color !== undefined ? p.color : 0xc96e25),
      k: p.k !== undefined ? p.k : 0.025,
      mode: p.mode || 'union'
    });
    if (p.rot && (p.rot[0] || p.rot[1] || p.rot[2])) {
      const cx = Math.cos(-p.rot[0]), sx = Math.sin(-p.rot[0]);
      const cy = Math.cos(-p.rot[1]), sy = Math.sin(-p.rot[1]);
      const cz = Math.cos(-p.rot[2]), sz = Math.sin(-p.rot[2]);
      copy.invRot = [
        cy*cz, cx*sz + sx*sy*cz, sx*sz - cx*sy*cz,
        -cy*sz, cx*cz - sx*sy*sz, sx*cz + cx*sy*sz,
        sy, -sx*cy, cx*cy
      ];
    }
    return copy;
  });
  function evalField(x, y, z, wantColor) {
    let d = 1e6, cr = 0.79, cg = 0.43, cb = 0.15;
    for (let i = 0; i < prims.length; i++) {
      const p = prims[i], pd = _evalPrim(p, x, y, z);
      if (p.mode === 'sub') {
        d = _smaxPoly(d, -pd, p.k)[0];
        if (wantColor && p.paintOnSub) {
          const w = Math.max(0, Math.min(1, 1.0 - Math.abs(pd) / Math.max(0.01, p.k)));
          cr = cr*(1-w) + p.rgb[0]*w; cg = cg*(1-w) + p.rgb[1]*w; cb = cb*(1-w) + p.rgb[2]*w;
        }
      } else if (p.mode === 'paint') {
        if (wantColor) {
          const f = p.k > 0 ? p.k : 0.02;
          const t = Math.max(0, Math.min(1, 0.5 - pd / (2 * f)));
          const w = t * t * (3 - 2 * t);
          cr = cr*(1-w) + p.rgb[0]*w; cg = cg*(1-w) + p.rgb[1]*w; cb = cb*(1-w) + p.rgb[2]*w;
        }
      } else if (i === 0) {
        d = pd; if (wantColor) { cr = p.rgb[0]; cg = p.rgb[1]; cb = p.rgb[2]; }
      } else {
        const su = _sminPoly(d, pd, p.k); d = su[0];
        if (wantColor) { const w = su[1]; cr = cr*(1-w) + p.rgb[0]*w; cg = cg*(1-w) + p.rgb[1]*w; cb = cb*(1-w) + p.rgb[2]*w; }
      }
    }
    return wantColor ? [d, cr, cg, cb] : d;
  }
  const grid = new Float32Array(nx * ny * nz);
  const sY = nx, sZ = nx * ny;
  for (let iz = 0; iz < nz; iz++) for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
    grid[iz*sZ + iy*sY + ix] = evalField(bMin[0]+ix*dx, bMin[1]+iy*dy, bMin[2]+iz*dz, false);
  }
  const c2v = new Int32Array(nx * ny * nz).fill(-1);
  const edges = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  const corners = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
  const verts = [];
  for (let iz = 0; iz < nz-1; iz++) for (let iy = 0; iy < ny-1; iy++) for (let ix = 0; ix < nx-1; ix++) {
    let mask = 0; const vals = new Float32Array(8);
    for (let c = 0; c < 8; c++) {
      const v = grid[(iz+corners[c][2])*sZ + (iy+corners[c][1])*sY + (ix+corners[c][0])];
      vals[c] = v; if (v < 0) mask |= (1 << c);
    }
    if (mask === 0 || mask === 255) continue;
    let px = 0, py = 0, pz = 0, cnt = 0;
    for (let e = 0; e < 12; e++) {
      const a = edges[e][0], b = edges[e][1];
      if ((vals[a] < 0) !== (vals[b] < 0)) {
        const t = vals[a] / (vals[a] - vals[b]);
        px += corners[a][0] + t * (corners[b][0] - corners[a][0]);
        py += corners[a][1] + t * (corners[b][1] - corners[a][1]);
        pz += corners[a][2] + t * (corners[b][2] - corners[a][2]);
        cnt++;
      }
    }
    c2v[iz*sZ + iy*sY + ix] = verts.length / 3;
    const wy = bMin[1] + (iy + py / cnt) * dy;
    verts.push(bMin[0] + (ix + px / cnt) * dx, spec.floorY !== undefined ? Math.max(spec.floorY, wy) : wy, bMin[2] + (iz + pz / cnt) * dz);
  }
  const idx = [];
  function q(a, b, c, d, flip) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  }
  for (let iz = 1; iz < nz-1; iz++) for (let iy = 1; iy < ny-1; iy++) for (let ix = 1; ix < nx-1; ix++) {
    const v0 = grid[iz*sZ + iy*sY + ix] < 0;
    if (v0 !== (grid[iz*sZ + iy*sY + ix + 1] < 0)) q(c2v[(iz-1)*sZ+(iy-1)*sY+ix], c2v[iz*sZ+(iy-1)*sY+ix], c2v[iz*sZ+iy*sY+ix], c2v[(iz-1)*sZ+iy*sY+ix], !v0);
    if (v0 !== (grid[iz*sZ + (iy+1)*sY + ix] < 0)) q(c2v[(iz-1)*sZ+iy*sY+(ix-1)], c2v[(iz-1)*sZ+iy*sY+ix], c2v[iz*sZ+iy*sY+ix], c2v[iz*sZ+iy*sY+(ix-1)], !v0);
    if (v0 !== (grid[(iz+1)*sZ + iy*sY + ix] < 0)) q(c2v[iz*sZ+(iy-1)*sY+(ix-1)], c2v[iz*sZ+iy*sY+(ix-1)], c2v[iz*sZ+iy*sY+ix], c2v[iz*sZ+(iy-1)*sY+ix], !v0);
  }
  const vCount = verts.length / 3;
  const pos = new Float32Array(verts);
  const col = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  for (let i = 0; i < vCount; i++) {
    const x = pos[i*3], y = pos[i*3+1], z = pos[i*3+2];
    const r = evalField(x, y, z, true);
    col[i*3] = r[1]; col[i*3+1] = r[2]; col[i*3+2] = r[3];
    uv[i*2] = (x - bMin[0]) / (bMax[0] - bMin[0]);
    uv[i*2+1] = (y - bMin[1]) / (bMax[1] - bMin[1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = spec.material || new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, vertexColors: true });
  mat.vertexColors = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = spec.name || 'sdf_organic_mesh';
  return mesh;
}

function getKernel() {
  if (typeof window !== 'undefined' && window.StudioKernel) return window.StudioKernel;
  return {
    createFastWeatheredPBR: (spec) => ({
      material: new THREE.MeshStandardMaterial({
        color: spec.baseHex,
        metalness: spec.metalness || 0.0,
        roughness: Array.isArray(spec.roughRange) ? (spec.roughRange[0] + spec.roughRange[1]) * 0.5 : 0.65
      })
    }),
    buildOrganicSDFMesh: _fallbackBuildOrganicSDFMesh,
    compileAndHealAsset: (root) => {
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      if (isFinite(box.min.y) && Math.abs(box.min.y) > 1e-5) {
        root.position.y -= box.min.y;
        root.updateMatrixWorld(true);
      }
      return { root };
    }
  };
}

// SAO Floor 43 — Friendly Stylized-Realistic Shiba-Mix Town Dog (v3 Hero Sculpt)
// Symmetrical quadruped bind pose facing straight +Z, resting flat on y = 0.
// Features: Sub-8mm Smooth-Min SDF anatomical sculpting (4-toed paws, brow ridge, cheek/chest/tail
// fur tufts, muscular shoulder/thigh/hock planes), 5-tone Shiba urajiro coat painting,
// directional combed-fur DataTexture PBR maps, multi-layer amber-brown eyes, sculpted leather
// nose with nostrils, and flat-beveled chestnut leather collar with detailed brass bell.

// SAO Floor 43 — Friendly Stylized-Realistic Shiba-Mix Town Dog (v3 Hero Sculpt)
// Symmetrical quadruped bind pose facing straight +Z, resting flat on y = 0.
// Features: Sub-8mm Smooth-Min SDF anatomical sculpting (4-toed paws, brow ridge, cheek/chest/tail
// fur tufts, muscular shoulder/thigh/hock planes), 5-tone Shiba urajiro coat painting,
// directional combed-fur DataTexture PBR maps, multi-layer amber-brown eyes, sculpted leather
// nose with nostrils, and flat-beveled chestnut leather collar with detailed brass bell.

// SAO Floor 43 — Friendly Stylized-Realistic Shiba-Mix Town Dog (v3 Hero Sculpt)
// Symmetrical quadruped bind pose facing straight +Z, resting flat on y = 0.
// Features: Sub-8mm Smooth-Min SDF anatomical sculpting (4-toed paws, brow ridge, cheek/chest/tail
// fur tufts, muscular shoulder/thigh/hock planes), 5-tone Shiba urajiro coat painting,
// directional combed-fur DataTexture PBR maps, multi-layer amber-brown eyes, sculpted leather
// nose with nostrils, and flat-beveled chestnut leather collar with detailed brass bell.

// SAO Floor 43 — Friendly Stylized-Realistic Shiba-Mix Town Dog (v3 Hero Sculpt)
// Symmetrical quadruped bind pose facing straight +Z, resting flat on y = 0.
// Features: Sub-8mm Smooth-Min SDF anatomical sculpting (4-toed paws, brow ridge, cheek/chest/tail
// fur tufts, muscular shoulder/thigh/hock planes), 5-tone Shiba urajiro coat painting,
// directional combed-fur DataTexture PBR maps, multi-layer amber-brown eyes, sculpted leather
// nose with nostrils, and flat-beveled chestnut leather collar with detailed brass bell.

// SAO Floor 43 — Friendly Stylized-Realistic Shiba-Mix Town Dog (v3 Hero Sculpt)
// Symmetrical quadruped bind pose facing straight +Z, resting flat on y = 0.
// Features: Sub-8mm Smooth-Min SDF anatomical sculpting (4-toed paws, brow ridge, cheek/chest/tail
// fur tufts, muscular shoulder/thigh/hock planes), 5-tone Shiba urajiro coat painting,
// directional combed-fur DataTexture PBR maps, multi-layer amber-brown eyes, sculpted leather
// nose with nostrils, and flat-beveled chestnut leather collar with detailed brass bell.

// SAO Floor 43 — Cute Stylized-Realistic Ginger-and-Cream Tabby House Cat (Symmetrical Quadruped Bind Pose)
// Facing straight forward (+Z), perfectly symmetrical along X = 0, resting flat on y = 0.
// Features: Smooth-Min SDF feline anatomy (short delicate muzzle, petite 4-toed cat paws, lithe spine & hocks,
// striped fluffy tail), mackerel-tabby & forehead "M" markings, directional combed-fur PBR DataTextures,
// emerald-green feline eyes with vertical-oval pupils, pink cat nose, and slim dark-teal ribbon collar + brass bell.

// SAO Floor 43 — Cute Stylized-Realistic Ginger-and-Cream Tabby House Cat (Symmetrical Quadruped Bind Pose)
// Facing straight forward (+Z), perfectly symmetrical along X = 0, resting flat on y = 0.
// Features: Smooth-Min SDF feline anatomy (short delicate muzzle, petite 4-toed cat paws, lithe spine & hocks,
// striped fluffy tail), mackerel-tabby & forehead "M" markings, directional combed-fur PBR DataTextures,
// emerald-green feline eyes with vertical-oval pupils, pink cat nose, and slim dark-teal ribbon collar + brass bell.

// SAO Floor 43 — Cute Stylized-Realistic Ginger-and-Cream Tabby House Cat (Symmetrical Quadruped Bind Pose)
// Facing straight forward (+Z), perfectly symmetrical along X = 0, resting flat on y = 0.
// Features: Smooth-Min SDF feline anatomy (short delicate muzzle, petite 4-toed cat paws, lithe spine & hocks,
// striped fluffy tail), mackerel-tabby & forehead "M" markings, directional combed-fur PBR DataTextures,
// emerald-green feline eyes with vertical-oval pupils, pink cat nose, and slim dark-teal ribbon collar + brass bell.

// SAO Floor 43 — Cute Stylized-Realistic Ginger-and-Cream Tabby House Cat (Symmetrical Quadruped Bind Pose)
// Facing straight forward (+Z), perfectly symmetrical along X = 0, resting flat on y = 0.
// Features: Smooth-Min SDF feline anatomy (short delicate muzzle, petite 4-toed cat paws, lithe spine & hocks,
// striped fluffy tail), mackerel-tabby & forehead "M" markings, directional combed-fur PBR DataTextures,
// emerald-green feline eyes with vertical-oval pupils, pink cat nose, and slim dark-teal ribbon collar + brass bell.

// SAO Floor 43 — Cute Stylized-Realistic Ginger-and-Cream Tabby House Cat (Symmetrical Quadruped Bind Pose)
// Facing straight forward (+Z), perfectly symmetrical along X = 0, resting flat on y = 0.
// Features: Smooth-Min SDF feline anatomy (short delicate muzzle, petite 4-toed cat paws, lithe spine & hocks,
// striped fluffy tail), mackerel-tabby & forehead "M" markings, directional combed-fur PBR DataTextures,
// emerald-green feline eyes with vertical-oval pupils, pink cat nose, and slim dark-teal ribbon collar + brass bell.

// SAO Floor 43 — Cute Stylized-Realistic Ginger-and-Cream Tabby House Cat (Symmetrical Quadruped Bind Pose)
// Facing straight forward (+Z), perfectly symmetrical along X = 0, resting flat on y = 0.
// Features: Smooth-Min SDF feline anatomy (short delicate muzzle, petite 4-toed cat paws, lithe spine & hocks,
// striped fluffy tail), mackerel-tabby & forehead "M" markings, directional combed-fur PBR DataTextures,
// emerald-green feline eyes with vertical-oval pupils, pink cat nose, and slim dark-teal ribbon collar + brass bell.

// SAO Floor 43 — Cute Stylized-Realistic Ginger-and-Cream Tabby House Cat (Symmetrical Quadruped Bind Pose)
// Facing straight forward (+Z), perfectly symmetrical along X = 0, resting flat on y = 0.
// Features: Smooth-Min SDF feline anatomy (short delicate muzzle, petite 4-toed cat paws, lithe spine & hocks,
// striped fluffy tail), mackerel-tabby & forehead "M" markings, directional combed-fur PBR DataTextures,
// emerald-green feline eyes with vertical-oval pupils, pink cat nose, and slim dark-teal ribbon collar + brass bell.

export function createTabbyCatAsset(options = {}) {
  options = options || {};
  var K = options.kernel || getKernel();
  var finish = options.finish || 'weathered';
  var detail = options.detail || 'medium';
  var seed = options.seed !== undefined ? options.seed : 4311;
  var scale = options.scale !== undefined ? options.scale : 1.0;

  var root = new THREE.Group();
  root.name = 'SAO_Floor43_Ginger_Tabby_Cat';

  var texSize = detail === 'low' ? 256 : 512;
  var wLevel = finish === 'pristine' ? 0.10 : (finish === 'aged' ? 0.42 : 0.20);

  // =========================================================================
  // 1. PROCEDURAL DIRECTIONAL COMBED-FUR PBR MAPS (Zero-Canvas Uint8Array DataTextures)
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
        var warp = (valueNoise(u, v, 8, 8) - 0.5) * 0.04;
        var s1 = valueNoise(u + warp, v, 80, 12);
        var s2 = valueNoise(u + warp * 0.7, v, 152, 20);
        var s3 = valueNoise(u, v, 20, 7);
        var h = s1 * 0.46 + s2 * 0.34 + s3 * 0.20;
        hField[y * size + x] = h;

        var lum = 0.90 + h * 0.15;
        var r = Math.min(255, Math.max(0, Math.round(lum * 255)));
        var g = Math.min(255, Math.max(0, Math.round((lum - 0.010 * (1 - h)) * 255)));
        var b = Math.min(255, Math.max(0, Math.round((lum - 0.022 * (1 - h)) * 255)));
        var idx4 = (y * size + x) * 4;
        colData[idx4]     = r;
        colData[idx4 + 1] = g;
        colData[idx4 + 2] = b;
        colData[idx4 + 3] = 255;

        var roughByte = Math.round((0.82 - h * 0.20) * 255);
        rghData[idx4]     = roughByte;
        rghData[idx4 + 1] = roughByte;
        rghData[idx4 + 2] = roughByte;
        rghData[idx4 + 3] = 255;
      }
    }

    var strength = 1.9;
    for (var y = 0; y < size; y++) {
      var ym = (y - 1 + size) % size, yp = (y + 1) % size;
      for (var x = 0; x < size; x++) {
        var xm = (x - 1 + size) % size, xp = (x + 1) % size;
        var dx = (hField[y * size + xp] - hField[y * size + xm]) * strength;
        var dy = (hField[yp * size + x] - hField[ym * size + x]) * strength;
        var invL = 1.0 / Math.hypot(dx, dy, 1.0);
        var idx4 = (y * size + x) * 4;
        nrmData[idx4]     = Math.round(((-dx * invL) * 0.5 + 0.5) * 255);
        nrmData[idx4 + 1] = Math.round(((-dy * invL) * 0.5 + 0.5) * 255);
        nrmData[idx4 + 2] = Math.round(((1.0 * invL) * 0.5 + 0.5) * 255);
        nrmData[idx4 + 3] = 255;
      }
    }

    function makeTex(arr, isColor) {
      var t = new THREE.DataTexture(arr, size, size, THREE.RGBAFormat);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 3);
      if (isColor && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    }

    return new THREE.MeshStandardMaterial({
      name: 'cat_combed_fur_pbr',
      color: 0xffffff,
      map: makeTex(colData, true),
      normalMap: makeTex(nrmData, false),
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughnessMap: makeTex(rghData, false),
      roughness: 1.0,
      metalness: 0.0,
      vertexColors: true
    });
  }

  function makePBR(name, spec, wearMul, seedOff, rep, normalStr, sz) {
    var m = K.createFastWeatheredPBR(spec, {
      size: sz || texSize,
      wearAmount: wLevel * (wearMul !== undefined ? wearMul : 1.0),
      seed: seed + seedOff,
      repeat: rep || 2,
      cacheKey: 'cat_' + name + '_' + finish + '_' + (sz || texSize)
    }).material;
    m.name = name;
    if (m.normalScale && normalStr !== undefined) m.normalScale.set(normalStr, normalStr);
    return m;
  }

  var furMat = createDirectionalFurMaterial(detail === 'low' ? 256 : 512, seed);

  // Procedural 512x512 Pixar/Ghibli optical feline iris texture:
  // Zero visible sclera, large gentle dilated almond pupil, dark limbal ring, 50% upper-eyelid shadow,
  // luminous lower-diagonal amber-gold caustic glow, fine inner gold collarette, and soft crescent window glint.
  function createRealisticCatEyeMaterial(sz) {
    var col = new Uint8Array(sz * sz * 4);
    var rgh = new Uint8Array(sz * sz * 4);
    var nrm = new Uint8Array(sz * sz * 4);
    for (var y = 0; y < sz; y++) {
      var v = y / (sz - 1);
      for (var x = 0; x < sz; x++) {
        var u = x / (sz - 1);
        var dx = (u - 0.5) * 2.0;
        var dy = (v - 0.5) * 2.0;
        var rad = Math.hypot(dx, dy);
        var ang = Math.atan2(dy, dx);

        // Rich multi-frequency radial iris fibers (stroma)
        var f1 = Math.sin(ang * 32.0 + Math.sin(ang * 9.0) * 1.4);
        var f2 = Math.cos(ang * 68.0 + rad * 12.0);
        var f3 = Math.sin(ang * 14.0 - rad * 6.0);
        var fiber = 0.5 + 0.30 * f1 + 0.14 * f2 + 0.08 * f3;

        // Large gentle relaxed feline almond pupil (~48% width, ~70% height of iris, softly feathered)
        var pDist = Math.hypot(dx / 0.255, dy / 0.365);
        var pupilMask = Math.max(0, Math.min(1, (pDist - 0.90) / 0.13));

        // Fine warm golden collarette ring hugging the pupil edge
        var goldRing = Math.exp(-Math.pow((pDist - 1.12) / 0.16, 2.0));

        // Zero visible white sclera: iris extends generously to rad = 0.88, fading softly into dark shadow rim
        var tRad = Math.min(1.0, rad / 0.78);
        var limbal = Math.max(0, Math.min(1, (tRad - 0.70) / 0.28));
        limbal = limbal * limbal;

        // Lower-diagonal concave iris caustic highlight (light enters upper-left, focuses on lower-right/bottom!)
        var cDist = Math.hypot((dx + 0.10) * 1.15, (dy + 0.28) * 1.25);
        var caustic = Math.max(0, 1.0 - cDist / 0.62);
        caustic = caustic * caustic;

        // Base warm honey-amber & subtle olive-hazel iris palette harmonizing with ginger tabby coat
        var baseR = 148 + caustic * 102 + goldRing * 48 + fiber * 30;
        var baseG = 112 + caustic * 78  + goldRing * 34 + fiber * 24;
        var baseB = 38  + caustic * 24  + goldRing * 8  + fiber * 10;

        // Dark charcoal-olive outer limbal ring
        var limbalKeep = 1.0 - limbal * 0.80;
        baseR *= limbalKeep;
        baseG *= limbalKeep;
        baseB *= limbalKeep;

        // Strong natural upper-eyelid & brow shadow across top 40% of iris (cool-shaded depth)
        var topShade = 1.0 - Math.max(0, Math.min(0.62, (dy - 0.04) * 1.15));
        baseR *= topShade;
        baseG *= (topShade * 0.98 + 0.02);
        baseB *= (topShade * 0.92 + 0.08);

        // Seamless glossy deep-black feline pupil
        var rC = 14 * (1 - pupilMask) + baseR * pupilMask;
        var gC = 11 * (1 - pupilMask) + baseG * pupilMask;
        var bC = 10 * (1 - pupilMask) + baseB * pupilMask;

        // Soft curved studio-window crescent reflection (subtle, organic, NOT a hard white plastic dot!)
        var gx1 = (dx - 0.20) * 1.15, gy1 = (dy - 0.24) * 1.35;
        var gDist1 = Math.hypot(gx1, gy1);
        var glint1 = Math.max(0, Math.min(1, (0.145 - gDist1) / 0.055));
        glint1 = glint1 * glint1 * 0.78;
        // Tiny soft secondary bounce light in lower-opposite quadrant
        var gDist2 = Math.hypot((dx + 0.24) * 1.4, (dy + 0.22) * 1.4);
        var glint2 = Math.max(0, Math.min(1, (0.075 - gDist2) / 0.045));
        glint2 = glint2 * glint2 * 0.32;
        var glint = Math.min(0.85, glint1 + glint2);

        rC = rC * (1 - glint) + 255 * glint;
        gC = gC * (1 - glint) + 250 * glint;
        bC = bC * (1 - glint) + 240 * glint;

        var idx4 = (y * sz + x) * 4;
        col[idx4]     = Math.max(0, Math.min(255, Math.round(rC)));
        col[idx4 + 1] = Math.max(0, Math.min(255, Math.round(gC)));
        col[idx4 + 2] = Math.max(0, Math.min(255, Math.round(bC)));
        col[idx4 + 3] = 255;

        var rb = 28;
        rgh[idx4] = rb; rgh[idx4 + 1] = rb; rgh[idx4 + 2] = rb; rgh[idx4 + 3] = 255;
        nrm[idx4] = 128; nrm[idx4 + 1] = 128; nrm[idx4 + 2] = 255; nrm[idx4 + 3] = 255;
      }
    }
    function mkT(arr, isColor) {
      var t = new THREE.DataTexture(arr, sz, sz, THREE.RGBAFormat);
      if (isColor && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    }
    return new THREE.MeshStandardMaterial({
      name: 'cat_concave_amber_iris',
      color: 0xffffff,
      map: mkT(col, true),
      roughnessMap: mkT(rgh, false),
      normalMap: mkT(nrm, false),
      roughness: 1.0,
      metalness: 0.02
    });
  }
  var irisMat = createRealisticCatEyeMaterial(detail === 'low' ? 256 : 512);

  // Outer convex transparent refractive cornea dome (MeshPhysicalMaterial clearcoat in browser, clean fallback in Node)
  var corneaMat = (typeof THREE.MeshPhysicalMaterial === 'function')
    ? new THREE.MeshPhysicalMaterial({
        name: 'cat_cornea_dome_glass',
        color: 0xffffff,
        roughness: 0.03,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        ior: 1.42,
        transparent: true,
        opacity: 0.14,
        depthWrite: false
      })
    : new THREE.MeshStandardMaterial({
        name: 'cat_cornea_dome_glass',
        color: 0xffffff,
        roughness: 0.04,
        metalness: 0.0,
        transparent: true,
        opacity: 0.12,
        depthWrite: false
      });

  // Ultra-glossy wet lower tear-line meniscus (roughness 0.04)
  var tearMeniscusMat = makePBR('cat_wet_tear_meniscus', {
    baseHex: 0xd8c6be, darkHex: 0x9c867d, edgeHex: 0xfff6f2, grimeHex: 0x8a756c,
    metalness: 0.05, roughRange: [0.03, 0.07], grainType: 'cast'
  }, 0.05, 8, 1, 0.02, 128);

  // Glossy vertical-oval pupil, feline eyeliner, closed smile & bell slit
  var darkDetailMat = makePBR('cat_pupil_and_liner', {
    baseHex: 0x1e1510, darkHex: 0x0e0907, edgeHex: 0x382820, grimeHex: 0x150e0b,
    metalness: 0.04, roughRange: [0.08, 0.18], grainType: 'cast'
  }, 0.08, 3, 1, 0.02, 128);


  // Soft terracotta-pink feline leather nose (#D47D72)
  var pinkNoseMat = makePBR('cat_pink_nose', {
    baseHex: 0xd47d72, darkHex: 0xa65349, edgeHex: 0xf0ada4, grimeHex: 0x994c43,
    metalness: 0.02, roughRange: [0.34, 0.48], grainType: 'stone'
  }, 0.15, 5, 1, 0.12, 128);

  // Dark teal woven ribbon collar (#2B6D65 — SAO Floor 43 verdigris/teal harmony!)
  var tealRibbonMat = makePBR('dark_teal_ribbon_collar', {
    baseHex: 0x2b6d65, darkHex: 0x194741, edgeHex: 0x4ca398, grimeHex: 0x1b3d38,
    metalness: 0.0, roughRange: [0.58, 0.78], grainType: 'fabric'
  }, 0.30, 6, 3, 0.28, 256);

  // Warm brushed brass tiny throat bell (#ECAF62)
  var brassMat = makePBR('cat_brushed_brass_bell', {
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfbe2b2, grimeHex: 0x6e4e26,
    metalness: 0.88, roughRange: [0.18, 0.34], grainType: 'brushed'
  }, 0.35, 7, 2, 0.16, 256);

  // =========================================================================
  // 2. LITHE FELINE ORGANIC SDF SCULPT (Exact Single-Source Coordinates)
  // =========================================================================
  var STRIPE  = 0x983e0c; // Deep cinnamon-russet mackerel tabby stripes
  var GINGER  = 0xdc8234; // Warm marmalade-ginger primary tabby coat
  var APRICOT = 0xe8a862; // Soft apricot transition glow
  var CREAM   = 0xf6ebd6; // Clean warm cream muzzle, chest, belly & paws
  var EARPINK = 0xe3a59b; // Delicate peach-pink inner ear hollow

  // Single-source anatomical landmarks (meters, y = 0 ground, +Z forward)
  var FL_X = 0.049;  // Front leg X spread (clear space between legs & torso)
  var HL_X = 0.052;  // Hind leg X spread
  var COL_Y = 0.258, COL_Z = 0.126, COL_PITCH = 0.42;

  var prims = [
    // --- LITHE FELINE TORSO (Supple ribcage, slight shoulder blades, tucked waist, rounded croup) ---
    { op: 'ellipsoid', c: [0, 0.228,  0.075], r: [0.052, 0.050, 0.068], color: GINGER, k: 0.024 },
    { op: 'ellipsoid', c: [0, 0.204,  0.068], r: [0.058, 0.060, 0.078], color: GINGER, k: 0.026 },
    { op: 'capsule',   a: [0, 0.214,  0.065], b: [0, 0.216, -0.078], r0: 0.056, r1: 0.052, color: GINGER, k: 0.026 },
    // Gentle feline abdominal tuck
    { op: 'ellipsoid', mode: 'sub', c: [0, 0.132, -0.025], r: [0.060, 0.028, 0.052], k: 0.024 },
    // Rounded feline pelvis / hindquarters
    { op: 'ellipsoid', c: [0, 0.214, -0.104], r: [0.056, 0.056, 0.068], color: GINGER, k: 0.024 },
    // Soft cream chest bib
    { op: 'ellipsoid', c: [0, 0.206,  0.114], r: [0.048, 0.048, 0.044], color: CREAM, k: 0.020 },

    // --- SLENDER GRACEFUL FELINE NECK + SUBTLE RIBBON COLLAR GROOVE ---
    { op: 'capsule', a: [0, 0.232, 0.098], b: [0, 0.296, 0.148], r0: 0.047, r1: 0.040, color: GINGER, k: 0.020 },
    { op: 'torus', mode: 'sub', c: [0, COL_Y, COL_Z], R: 0.044, r: 0.0085, rot: [COL_PITCH, 0, 0], k: 0.007 },

    // --- ADORABLE ROUNDED FELINE HEAD (Level, Zero Tilt, Short Delicate Muzzle!) ---
    { op: 'ellipsoid', c: [0, 0.312, 0.162], r: [0.058, 0.051, 0.054], color: GINGER, k: 0.016 },
    // Soft broad feline cheeks (±X)
    { op: 'ellipsoid', c: [ 0.036, 0.296, 0.172], r: [0.032, 0.028, 0.032], color: CREAM, k: 0.016 },
    { op: 'ellipsoid', c: [-0.036, 0.296, 0.172], r: [0.032, 0.028, 0.032], color: CREAM, k: 0.016 },
    // Short delicate feline nose bridge & twin whisker-pad cushions (±X)
    { op: 'capsule',   a: [0, 0.300, 0.188], b: [0, 0.295, 0.218], r0: 0.022, r1: 0.014, color: CREAM, k: 0.012 },
    { op: 'ellipsoid', c: [ 0.014, 0.289, 0.210], r: [0.017, 0.014, 0.017], color: CREAM, k: 0.010 },
    { op: 'ellipsoid', c: [-0.014, 0.289, 0.210], r: [0.017, 0.014, 0.017], color: CREAM, k: 0.010 },
    // Petite rounded closed feline chin
    { op: 'ellipsoid', c: [0, 0.276, 0.204], r: [0.018, 0.012, 0.017], color: CREAM, k: 0.010 },

    // Carved feline eye sockets so large emerald eyes sit naturally framed under the brow
    { op: 'ellipsoid', mode: 'sub', c: [ 0.025, 0.313, 0.200], r: [0.016, 0.014, 0.015], rot: [0,  0.24, -0.06], k: 0.009 },
    { op: 'ellipsoid', mode: 'sub', c: [-0.025, 0.313, 0.200], r: [0.016, 0.014, 0.015], rot: [0, -0.24,  0.06], k: 0.009 },

    // --- UPRIGHT SYMMETRICAL TRIANGULAR CAT EARS (±X) ---
    { op: 'capsule', a: [ 0.030, 0.344, 0.154], b: [ 0.050, 0.402, 0.165], r0: 0.024, r1: 0.007, color: GINGER, k: 0.011 },
    { op: 'capsule', a: [-0.030, 0.344, 0.154], b: [-0.050, 0.402, 0.165], r0: 0.024, r1: 0.007, color: GINGER, k: 0.011 },
    { op: 'ellipsoid', c: [ 0.039, 0.362, 0.157], r: [0.022, 0.027, 0.012], rot: [0.08, -0.22, -0.22], color: GINGER, k: 0.010 },
    { op: 'ellipsoid', c: [-0.039, 0.362, 0.157], r: [0.022, 0.027, 0.012], rot: [0.08,  0.22,  0.22], color: GINGER, k: 0.010 },
    // Delicate pink inner ear hollows
    { op: 'capsule', mode: 'sub', paintOnSub: true, a: [ 0.036, 0.354, 0.170], b: [ 0.049, 0.394, 0.174], r0: 0.016, r1: 0.005, color: EARPINK, k: 0.006 },
    { op: 'capsule', mode: 'sub', paintOnSub: true, a: [-0.036, 0.354, 0.170], b: [-0.049, 0.394, 0.174], r0: 0.016, r1: 0.005, color: EARPINK, k: 0.006 },

    // --- FRONT LEGS (±X: Sleek Shoulder -> Elbow -> Forearm -> Wrist -> Petite 4-Toed Cat Paw) ---
    // Left (+X) front leg
    { op: 'ellipsoid', c: [ FL_X - 0.006, 0.214, 0.082], r: [0.024, 0.036, 0.034], rot: [-0.24, 0, 0], color: GINGER, k: 0.016 },
    { op: 'capsule',   a: [ FL_X - 0.004, 0.206, 0.092], b: [ FL_X, 0.146, 0.074], r0: 0.026, r1: 0.020, color: GINGER, k: 0.014 },
    { op: 'sphere',    c: [ FL_X, 0.146, 0.068], r: 0.017, color: APRICOT, k: 0.010 }, // subtle elbow
    { op: 'capsule',   a: [ FL_X, 0.146, 0.074], b: [ FL_X, 0.048, 0.084], r0: 0.020, r1: 0.015, color: GINGER, k: 0.011 },
    { op: 'capsule',   a: [ FL_X, 0.048, 0.084], b: [ FL_X, 0.016, 0.095], r0: 0.014, r1: 0.016, color: CREAM, k: 0.008 },
    { op: 'ellipsoid', c: [ FL_X, 0.013, 0.100], r: [0.019, 0.014, 0.021], color: CREAM, k: 0.007 },
    // 4 petite rounded feline toes on Left front paw
    { op: 'capsule', a: [ FL_X - 0.013, 0.010, 0.103], b: [ FL_X - 0.014, 0.009, 0.115], r0: 0.0075, r1: 0.0065, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ FL_X - 0.004, 0.011, 0.106], b: [ FL_X - 0.004, 0.009, 0.120], r0: 0.0080, r1: 0.0070, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ FL_X + 0.005, 0.011, 0.106], b: [ FL_X + 0.005, 0.009, 0.120], r0: 0.0080, r1: 0.0070, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ FL_X + 0.014, 0.010, 0.103], b: [ FL_X + 0.015, 0.009, 0.115], r0: 0.0075, r1: 0.0065, color: CREAM, k: 0.004 },

    // Right (-X) front leg (exact X mirror)
    { op: 'ellipsoid', c: [-(FL_X - 0.006), 0.214, 0.082], r: [0.024, 0.036, 0.034], rot: [-0.24, 0, 0], color: GINGER, k: 0.016 },
    { op: 'capsule',   a: [-(FL_X - 0.004), 0.206, 0.092], b: [-FL_X, 0.146, 0.074], r0: 0.026, r1: 0.020, color: GINGER, k: 0.014 },
    { op: 'sphere',    c: [-FL_X, 0.146, 0.068], r: 0.017, color: APRICOT, k: 0.010 },
    { op: 'capsule',   a: [-FL_X, 0.146, 0.074], b: [-FL_X, 0.048, 0.084], r0: 0.020, r1: 0.015, color: GINGER, k: 0.011 },
    { op: 'capsule',   a: [-FL_X, 0.048, 0.084], b: [-FL_X, 0.016, 0.095], r0: 0.014, r1: 0.016, color: CREAM, k: 0.008 },
    { op: 'ellipsoid', c: [-FL_X, 0.013, 0.100], r: [0.019, 0.014, 0.021], color: CREAM, k: 0.007 },
    { op: 'capsule', a: [-(FL_X - 0.013), 0.010, 0.103], b: [-(FL_X - 0.014), 0.009, 0.115], r0: 0.0075, r1: 0.0065, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-(FL_X - 0.004), 0.011, 0.106], b: [-(FL_X - 0.004), 0.009, 0.120], r0: 0.0080, r1: 0.0070, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-(FL_X + 0.005), 0.011, 0.106], b: [-(FL_X + 0.005), 0.009, 0.120], r0: 0.0080, r1: 0.0070, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-(FL_X + 0.014), 0.010, 0.103], b: [-(FL_X + 0.015), 0.009, 0.115], r0: 0.0075, r1: 0.0065, color: CREAM, k: 0.004 },

    // --- HIND LEGS (±X: Sculpted Thigh -> Stifle -> Crisp Rear Hock -> Slender Metatarsus -> 4-Toed Cat Paw) ---
    // Left (+X) hind leg
    { op: 'ellipsoid', c: [ HL_X - 0.008, 0.194, -0.102], r: [0.029, 0.044, 0.042], rot: [0.22, 0, 0], color: GINGER, k: 0.018 },
    { op: 'capsule',   a: [ HL_X - 0.006, 0.198, -0.096], b: [ HL_X, 0.138, -0.074], r0: 0.032, r1: 0.023, color: GINGER, k: 0.015 },
    { op: 'capsule',   a: [ HL_X, 0.138, -0.074], b: [ HL_X, 0.082, -0.128], r0: 0.021, r1: 0.014, color: GINGER, k: 0.011 },
    { op: 'sphere',    c: [ HL_X, 0.082, -0.132], r: 0.013, color: APRICOT, k: 0.008 }, // crisp rear feline hock
    { op: 'capsule',   a: [ HL_X, 0.082, -0.128], b: [ HL_X, 0.016, -0.118], r0: 0.013, r1: 0.015, color: CREAM, k: 0.008 },
    { op: 'ellipsoid', c: [ HL_X, 0.013, -0.112], r: [0.018, 0.014, 0.020], color: CREAM, k: 0.007 },
    // 4 petite rounded feline toes on Left hind paw
    { op: 'capsule', a: [ HL_X - 0.012, 0.010, -0.108], b: [ HL_X - 0.013, 0.009, -0.096], r0: 0.0072, r1: 0.0062, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ HL_X - 0.004, 0.011, -0.105], b: [ HL_X - 0.004, 0.009, -0.092], r0: 0.0076, r1: 0.0066, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ HL_X + 0.005, 0.011, -0.105], b: [ HL_X + 0.005, 0.009, -0.092], r0: 0.0076, r1: 0.0066, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [ HL_X + 0.013, 0.010, -0.108], b: [ HL_X + 0.014, 0.009, -0.096], r0: 0.0072, r1: 0.0062, color: CREAM, k: 0.004 },

    // Right (-X) hind leg (exact X mirror)
    { op: 'ellipsoid', c: [-(HL_X - 0.008), 0.194, -0.102], r: [0.029, 0.044, 0.042], rot: [0.22, 0, 0], color: GINGER, k: 0.018 },
    { op: 'capsule',   a: [-(HL_X - 0.006), 0.198, -0.096], b: [-HL_X, 0.138, -0.074], r0: 0.032, r1: 0.023, color: GINGER, k: 0.015 },
    { op: 'capsule',   a: [-HL_X, 0.138, -0.074], b: [-HL_X, 0.082, -0.128], r0: 0.021, r1: 0.014, color: GINGER, k: 0.011 },
    { op: 'sphere',    c: [-HL_X, 0.082, -0.132], r: 0.013, color: APRICOT, k: 0.008 },
    { op: 'capsule',   a: [-HL_X, 0.082, -0.128], b: [-HL_X, 0.016, -0.118], r0: 0.013, r1: 0.015, color: CREAM, k: 0.008 },
    { op: 'ellipsoid', c: [-HL_X, 0.013, -0.112], r: [0.018, 0.014, 0.020], color: CREAM, k: 0.007 },
    { op: 'capsule', a: [-(HL_X - 0.012), 0.010, -0.108], b: [-(HL_X - 0.013), 0.009, -0.096], r0: 0.0072, r1: 0.0062, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-(HL_X - 0.004), 0.011, -0.105], b: [-(HL_X - 0.004), 0.009, -0.092], r0: 0.0076, r1: 0.0066, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-(HL_X + 0.005), 0.011, -0.105], b: [-(HL_X + 0.005), 0.009, -0.092], r0: 0.0076, r1: 0.0066, color: CREAM, k: 0.004 },
    { op: 'capsule', a: [-(HL_X + 0.013), 0.010, -0.108], b: [-(HL_X + 0.014), 0.009, -0.096], r0: 0.0072, r1: 0.0062, color: CREAM, k: 0.004 },

    // --- SILKY-SMOOTH 8-SEGMENT CONTINUOUS FLUFFY FELINE TAIL (Graceful natural sweep, zero kinks!) ---
    { op: 'capsule', a: [0, 0.228, -0.148], b: [0, 0.229, -0.186], r0: 0.022, r1: 0.021, color: GINGER, k: 0.022 },
    { op: 'capsule', a: [0, 0.229, -0.186], b: [0, 0.236, -0.226], r0: 0.021, r1: 0.022, color: GINGER, k: 0.020 },
    { op: 'capsule', a: [0, 0.236, -0.226], b: [0, 0.249, -0.266], r0: 0.022, r1: 0.0225, color: GINGER, k: 0.020 },
    { op: 'capsule', a: [0, 0.249, -0.266], b: [0, 0.267, -0.304], r0: 0.0225, r1: 0.022, color: GINGER, k: 0.020 },
    { op: 'capsule', a: [0, 0.267, -0.304], b: [0, 0.288, -0.339], r0: 0.022, r1: 0.021, color: GINGER, k: 0.019 },
    { op: 'capsule', a: [0, 0.288, -0.339], b: [0, 0.310, -0.370], r0: 0.021, r1: 0.019, color: GINGER, k: 0.018 },
    { op: 'capsule', a: [0, 0.310, -0.370], b: [0, 0.331, -0.396], r0: 0.019, r1: 0.015, color: CREAM,  k: 0.016 },
    { op: 'capsule', a: [0, 0.331, -0.396], b: [0, 0.346, -0.413], r0: 0.015, r1: 0.010, color: CREAM,  k: 0.014 },

    // =======================================================================
    // GINGER-AND-CREAM TABBY COAT MARKINGS (Mackerel Stripes, Forehead "M", Striped Tail!)
    // =======================================================================
    // Soft apricot lower-flank glow
    { op: 'capsule', mode: 'paint', a: [0, 0.174, 0.095], b: [0, 0.178, -0.105], r0: 0.048, r1: 0.044, color: APRICOT, k: 0.032 },
    // Dorsal spine tabby stripe along back & crown
    { op: 'capsule', mode: 'paint', a: [0, 0.278, 0.095], b: [0, 0.276, -0.135], r0: 0.026, r1: 0.024, color: STRIPE, k: 0.026 },
    // 4 symmetrical vertical mackerel-tabby stripes across both flanks
    { op: 'capsule', mode: 'paint', a: [0, 0.268,  0.045], b: [0, 0.188,  0.040], r0: 0.068, r1: 0.058, color: STRIPE, k: 0.012 },
    { op: 'capsule', mode: 'paint', a: [0, 0.268, -0.005], b: [0, 0.188, -0.010], r0: 0.066, r1: 0.056, color: STRIPE, k: 0.012 },
    { op: 'capsule', mode: 'paint', a: [0, 0.266, -0.055], b: [0, 0.188, -0.060], r0: 0.064, r1: 0.054, color: STRIPE, k: 0.012 },
    { op: 'capsule', mode: 'paint', a: [0, 0.260, -0.105], b: [0, 0.188, -0.110], r0: 0.066, r1: 0.056, color: STRIPE, k: 0.012 },
    // Classic forehead "M" tabby markings (center stripe + 2 angled brow lines) & outer ear tips
    { op: 'capsule', mode: 'paint', a: [ 0.000, 0.354, 0.194], b: [ 0.000, 0.330, 0.214], r0: 0.007, r1: 0.005, color: STRIPE, k: 0.008 },
    { op: 'capsule', mode: 'paint', a: [ 0.016, 0.352, 0.192], b: [ 0.022, 0.330, 0.210], r0: 0.006, r1: 0.005, color: STRIPE, k: 0.008 },
    { op: 'capsule', mode: 'paint', a: [-0.016, 0.352, 0.192], b: [-0.022, 0.330, 0.210], r0: 0.006, r1: 0.005, color: STRIPE, k: 0.008 },
    { op: 'sphere',  mode: 'paint', c: [ 0.050, 0.398, 0.164], r: 0.014, color: STRIPE, k: 0.012 },
    { op: 'sphere',  mode: 'paint', c: [-0.050, 0.398, 0.164], r: 0.014, color: STRIPE, k: 0.012 },
    // Soft feathered perpendicular tabby rings along the graceful feline tail
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.232, -0.204], r: [0.032, 0.032, 0.011], rot: [-0.20, 0, 0], color: STRIPE, k: 0.013 },
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.246, -0.256], r: [0.032, 0.032, 0.011], rot: [-0.36, 0, 0], color: STRIPE, k: 0.013 },
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.268, -0.306], r: [0.031, 0.031, 0.011], rot: [-0.50, 0, 0], color: STRIPE, k: 0.013 },
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.295, -0.350], r: [0.029, 0.029, 0.011], rot: [-0.60, 0, 0], color: STRIPE, k: 0.013 },
    // Clean ivory-cream chest bib, underbelly, muzzle, chin & 4 adorable cream socks!
    { op: 'capsule',   mode: 'paint', a: [0, 0.156,  0.105], b: [0, 0.162, -0.095], r0: 0.048, r1: 0.036, color: CREAM, k: 0.026 },
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.212,  0.132], r: [0.048, 0.054, 0.044], color: CREAM, k: 0.024 },
    { op: 'ellipsoid', mode: 'paint', c: [0, 0.284,  0.198], r: [0.044, 0.028, 0.038], color: CREAM, k: 0.016 },
    // 4 neat cream paws ("socks")
    { op: 'capsule', mode: 'paint', a: [ FL_X, 0.062,  0.088], b: [ FL_X, 0.008,  0.108], r0: 0.024, r1: 0.028, color: CREAM, k: 0.014 },
    { op: 'capsule', mode: 'paint', a: [-FL_X, 0.062,  0.088], b: [-FL_X, 0.008,  0.108], r0: 0.024, r1: 0.028, color: CREAM, k: 0.014 },
    { op: 'capsule', mode: 'paint', a: [ HL_X, 0.062, -0.118], b: [ HL_X, 0.008, -0.106], r0: 0.024, r1: 0.028, color: CREAM, k: 0.014 },
    { op: 'capsule', mode: 'paint', a: [-HL_X, 0.062, -0.118], b: [-HL_X, 0.008, -0.106], r0: 0.024, r1: 0.028, color: CREAM, k: 0.014 },
    // Cream tail tip
    { op: 'sphere',  mode: 'paint', c: [0, 0.344, -0.410], r: 0.022, color: CREAM, k: 0.014 }
  ];

  var sdfRes = detail === 'low' ? [26, 36, 48] : (detail === 'high' ? [54, 72, 104] : [48, 64, 92]);
  var targetTris = detail === 'low' ? 3800 : (detail === 'high' ? 20000 : 15500);

  var catBodyMesh = K.buildOrganicSDFMesh({
    name: 'tabby_cat_sculpted_body',
    bounds: [[-0.115, -0.010, -0.44], [0.115, 0.425, 0.245]],
    res: sdfRes,
    smoothPasses: 2,
    aoStrength: 0.30,
    floorY: 0.0,
    targetTris: targetTris,
    reproject: true,
    primitives: prims,
    material: furMat
  });
  catBodyMesh.userData.isFoot = true;
  root.add(catBodyMesh);

  // =========================================================================
  // 3. GEOMETRY HELPERS
  // =========================================================================
  function mergeGeos(geos) {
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
    for (var i = 0; i < geos.length; i++) {
      var g = geos[i];
      var gp = g.attributes.position, gn = g.attributes.normal, gu = g.attributes.uv;
      pos.set(gp.array, vOff * 3);
      if (gn) nrm.set(gn.array, vOff * 3);
      if (gu) uv.set(gu.array, vOff * 2);
      if (g.index) {
        var gi = g.index.array;
        for (var k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
        iOff += gi.length;
      } else {
        for (var k = 0; k < gp.count; k++) idx[iOff + k] = vOff + k;
        iOff += gp.count;
      }
      vOff += gp.count;
      g.dispose();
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
      var len = Math.hypot(dx, dy, dz) + radius * 0.8;
      var seg = new THREE.CylinderGeometry(radius, radius, len, 6);
      var horiz = Math.hypot(dx, dz) || 1e-6;
      var yaw = Math.atan2(dx, dz);
      var tilt = Math.atan2(horiz, dy);
      xformGeo(seg, 0, 0, 0, tilt, 0, 0);
      xformGeo(seg, (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5, 0, yaw, 0);
      targetGeos.push(seg);
    }
  }

  // =========================================================================
  // 4. EXPRESSIVE FELINE FACE (Emerald Eyes, Vertical-Oval Pupils, Pink Nose, ":3" Mouth)
  // =========================================================================
  var irisGeos = [];
  var corneaGeos = [];
  var tearGeos = [];
  var darkDetailGeos = [];
  var noseGeos = [];

  for (var es = -1; es <= 1; es += 2) {
    var ex = es * 0.0252, ey = 0.3135, ez = 0.2015;
    // 1) INNER LAYER: Concave-dish feline iris eyeball (UV center 0.5,0.5 aimed along +Z)
    var eyeGeo = new THREE.SphereGeometry(0.0114, 28, 22);
    xformGeo(eyeGeo, 0, 0, 0, 0, -Math.PI / 2, 0);
    // Sculpt real concave iris bowl across the front hemisphere (+Z) for authentic optical depth!
    var ePos = eyeGeo.attributes.position;
    var eArr = ePos.array;
    for (var vi = 0; vi < ePos.count; vi++) {
      var vx = eArr[vi * 3], vy = eArr[vi * 3 + 1], vz = eArr[vi * 3 + 2];
      if (vz > 0.0045) {
        var r2d = Math.hypot(vx, vy) / 0.0114;
        if (r2d < 0.86) {
          var dish = Math.cos((r2d / 0.86) * (Math.PI * 0.5));
          eArr[vi * 3 + 2] = vz - 0.0026 * dish * dish;
        }
      }
    }
    ePos.needsUpdate = true;
    eyeGeo.computeVertexNormals();
    xformGeo(eyeGeo, ex, ey, ez, 0, es * 0.22, 0, 1.04, 0.96, 0.88);
    irisGeos.push(eyeGeo);

    // 2) OUTER LAYER: Convex transparent refractive cornea dome hovering in front of the concave iris
    var corneaGeo = new THREE.SphereGeometry(0.0117, 22, 16);
    xformGeo(corneaGeo, ex, ey, ez + 0.0004, 0, es * 0.22, 0, 1.04, 0.96, 0.94);
    corneaGeos.push(corneaGeo);

    // 3) THICK SCULPTED WRAPPING EYELIDS: Upper lid gently hoods top ~16% of iris (calm, gentle expression!)
    var upperLid = [
      [0.0138, 0.3102, 0.2078],
      [0.0196, 0.3198, 0.2098],
      [0.0268, 0.3216, 0.2082],
      [0.0338, 0.3182, 0.2036],
      [0.0372, 0.3125, 0.1986]
    ];
    var lowerLid = [
      [0.0145, 0.3095, 0.2076],
      [0.0230, 0.3040, 0.2092],
      [0.0312, 0.3058, 0.2062],
      [0.0366, 0.3118, 0.1992]
    ];
    addPolylineTube(darkDetailGeos, upperLid, 0.0021, es);
    addPolylineTube(darkDetailGeos, lowerLid, 0.0012, es);

    // 4) WET LOWER TEAR-LINE MENISCUS nestled along the lower lid-to-eyeball seam (roughness 0.04)
    var tearPts = [
      [0.0160, 0.3098, 0.2076],
      [0.0234, 0.3054, 0.2094],
      [0.0308, 0.3070, 0.2064],
      [0.0352, 0.3114, 0.2006]
    ];
    addPolylineTube(tearGeos, tearPts, 0.0008, es);

    // 5) SUBTLE INNER-CORNER LACRIMAL CARUNCLE (fleshy pink-terracotta tear duct tucked at nasal corner)
    noseGeos.push(xformGeo(new THREE.SphereGeometry(0.0022, 8, 6), es * 0.0144, 0.3096, 0.2070, 0, 0, 0, 1.1, 0.85, 0.8));
  }

  // Petite triangular soft terracotta-pink cat nose seated cleanly on the short muzzle
  noseGeos.push(xformGeo(new THREE.SphereGeometry(0.0078, 16, 12), 0, 0.2965, 0.2285, 0, 0, 0, 1.24, 0.78, 0.82));
  noseGeos.push(xformGeo(new THREE.SphereGeometry(0.0046, 10, 8),  0, 0.2922, 0.2282, 0, 0, 0, 0.84, 0.84, 0.78));

  // Gentle closed feline ":3" mouth line seated cleanly proud of whisker pads (clean facial rigging)
  darkDetailGeos.push(xformGeo(new THREE.CylinderGeometry(0.0010, 0.0010, 0.008, 6), 0, 0.2875, 0.2262, 0.18, 0, 0));
  var catLipPts = [
    [0.000, 0.2835, 0.2262],
    [0.006, 0.2814, 0.2262],
    [0.012, 0.2820, 0.2246],
    [0.017, 0.2845, 0.2202]
  ];
  addPolylineTube(darkDetailGeos, catLipPts, 0.0012,  1);
  addPolylineTube(darkDetailGeos, catLipPts, 0.0012, -1);

  // =========================================================================
  // 5. SLIM DARK TEAL RIBBON COLLAR & TINY CENTERED BRUSHED BRASS BELL
  // =========================================================================
  var ribbonGeos = [];
  var brassGeos = [];

  // Slim, snug 360-deg dark teal woven ribbon collar seated cleanly in the neck groove
  ribbonGeos.push(xformGeo(
    new THREE.TorusGeometry(0.045, 0.0056, 12, 36),
    0, COL_Y, COL_Z, Math.PI / 2 + COL_PITCH, 0, 0, 1.02, 1.04, 1.12
  ));
  // Cute small woven teal ribbon knot & twin side bow loops neatly tucked at throat
  ribbonGeos.push(xformGeo(new THREE.SphereGeometry(0.0068, 10, 8), 0, COL_Y - 0.018, COL_Z + 0.047, 0, 0, 0, 1.2, 0.9, 0.8));
  for (var bs = -1; bs <= 1; bs += 2) {
    ribbonGeos.push(xformGeo(
      new THREE.TorusGeometry(0.0085, 0.0028, 8, 14),
      bs * 0.011, COL_Y - 0.017, COL_Z + 0.046, 0.20, bs * -0.35, bs * 0.18, 1.25, 0.80, 0.65
    ));
  }

  // Tiny centered brass jump ring & dainty round brass bell at throat (x = 0)
  brassGeos.push(xformGeo(
    new THREE.TorusGeometry(0.0062, 0.0016, 8, 14),
    0, COL_Y - 0.025, COL_Z + 0.050, 0.14, 0, 0
  ));
  var bellY = COL_Y - 0.036;
  var bellZ = COL_Z + 0.052;
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.0098, 18, 14), 0, bellY, bellZ));
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.0101, 0.0014, 8, 20), 0, bellY, bellZ, Math.PI / 2, 0, 0));
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.0032, 0.0011, 6, 12), 0, bellY + 0.0095, bellZ, 0, Math.PI / 2, 0));
  // Subtle dark bottom resonator slit on the brass bell
  darkDetailGeos.push(xformGeo(new THREE.CylinderGeometry(0.0012, 0.0012, 0.008, 6), 0, bellY - 0.0088, bellZ + 0.002, 0, 0, Math.PI / 2));

  var irisMesh = new THREE.Mesh(mergeGeos(irisGeos), irisMat);
  irisMesh.name = 'cat_emerald_eyes';
  root.add(irisMesh);

  var darkMesh = new THREE.Mesh(mergeGeos(darkDetailGeos), darkDetailMat);
  darkMesh.name = 'cat_pupils_eyeliner_mouth_and_bell_slit';
  root.add(darkMesh);

  var corneaMesh = new THREE.Mesh(mergeGeos(corneaGeos), corneaMat);
  corneaMesh.name = 'cat_cornea_dome';
  corneaMesh.userData.nonStructural = true;
  root.add(corneaMesh);

  var tearMesh = new THREE.Mesh(mergeGeos(tearGeos), tearMeniscusMat);
  tearMesh.name = 'cat_wet_tear_meniscus';
  root.add(tearMesh);

  var noseMesh = new THREE.Mesh(mergeGeos(noseGeos), pinkNoseMat);
  noseMesh.name = 'cat_pink_nose';
  root.add(noseMesh);

  var ribbonMesh = new THREE.Mesh(mergeGeos(ribbonGeos), tealRibbonMat);
  ribbonMesh.name = 'cat_dark_teal_ribbon_collar';
  root.add(ribbonMesh);

  var brassMesh = new THREE.Mesh(mergeGeos(brassGeos), brassMat);
  brassMesh.name = 'cat_brushed_brass_bell';
  root.add(brassMesh);

  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  // =========================================================================
  // 6. COMPILE, SELF-HEAL & RETURN
  // =========================================================================
  root.userData.spec = {
    assetName: 'SAO_Floor43_Ginger_Tabby_Cat',
    dimensionsMeters: { width: 0.16, height: 0.41, depth: 0.66 },
    finish: finish,
    detail: detail,
    seed: seed
  };

  var compiled = K.compileAndHealAsset(root);
  return compiled.root;
};

export default createTabbyCatAsset;