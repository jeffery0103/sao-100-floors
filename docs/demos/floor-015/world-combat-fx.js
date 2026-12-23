/**
 * SAO 100 Floors — Floor 015 Sword Skill Blade VFX, Impact Glyphs & Training Dummies
 * Pure ES module (three via importmap), zero per-frame allocations, <= 6 draw calls total:
 * - Dynamic Catmull-Rom 6-substep glowing Blade Trail Ribbon (1 Draw Call, BLOOM_LAYER)
 * - Instanced SDF SAO Impact Glyphs: Slash Lens, Thrust Beam, Shockwave, 4-Edge Square Rune,
 *   5-Point Star Burst, Guard/Parry Hex Ripple (1 Draw Call, BLOOM_LAYER)
 * - 3 Golden Armored Training Dummies on Brinehold Training Grounds terrace with damped spring recoil
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { BLOOM_LAYER } from './world-assets.js';
export { SWORD_SKILLS, SWORD_SKILL_MAP, DEFAULT_EQUIPPED_SKILLS } from './world-data.js';

const GLYPH_KIND = Object.freeze({
  lens: 0,
  beam: 1,
  wave: 2,
  square: 3,
  star: 4,
  hex: 5
});

export function createSwordSkillFx(scene) {
  const capacity = 320;
  const maxVerts = capacity * 2;
  const maxTris = (capacity - 1) * 2;
  const trailPos = new Float32Array(maxVerts * 3);
  const trailCol = new Float32Array(maxVerts * 3);
  const trailUv = new Float32Array(maxVerts * 3); // x: age/life (0..1), y: across (0 hilt..1 tip), z: alpha
  const trailIdx = new Uint16Array(maxTris * 3);
  for (let i = 0; i < capacity - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    const o = i * 6;
    trailIdx[o] = a; trailIdx[o + 1] = c; trailIdx[o + 2] = b;
    trailIdx[o + 3] = b; trailIdx[o + 4] = c; trailIdx[o + 5] = d;
  }

  const trailGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(trailPos, 3);
  const colAttr = new THREE.BufferAttribute(trailCol, 3);
  const uvAttr = new THREE.BufferAttribute(trailUv, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  uvAttr.setUsage(THREE.DynamicDrawUsage);
  trailGeo.setAttribute('position', posAttr);
  trailGeo.setAttribute('aColor', colAttr);
  trailGeo.setAttribute('aParam', uvAttr);
  trailGeo.setIndex(new THREE.BufferAttribute(trailIdx, 1));
  trailGeo.setDrawRange(0, 0);

  const trailMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute vec3 aParam;
      varying vec3 vColor;
      varying vec3 vParam;
      void main() {
        vColor = aColor;
        vParam = aParam;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying vec3 vParam;
      void main() {
        float life = vParam.x; // 1 = fresh, 0 = expired
        float across = vParam.y; // 0 inner/hilt, 1 outer tip
        float mask = vParam.z;
        float core = smoothstep(0.76, 0.96, across);
        float streak = 0.72 + 0.28 * fract(sin(floor(across * 22.0) * 78.23) * 4375.5);
        float fade = smoothstep(0.0, 0.35, life) * smoothstep(0.0, 0.28, across) * mask;
        float a = clamp(mix(0.32, 0.98, core) * fade, 0.0, 1.0);
        vec3 col = mix(vColor * streak, vec3(1.0, 1.0, 1.0), core * 0.88) * (1.0 + core * 0.85);
        gl_FragColor = vec4(col * a, a);
      }
    `
  });

  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.frustumCulled = false;
  trailMesh.renderOrder = 14;
  trailMesh.layers.enable(BLOOM_LAYER);
  scene.add(trailMesh);

  // Pre-allocated ring buffer of blade samples (zero GC!)
  const samples = Array.from({ length: capacity }, () => ({
    hilt: new THREE.Vector3(),
    tip: new THREE.Vector3(),
    color: new THREE.Color(0x5ab8ff),
    time: -10,
    breakFlag: 1
  }));
  let head = 0;
  let count = 0;
  let trailActive = false;
  let time = 0;
  const LIFE = 0.26;

  const _prevHilt = new THREE.Vector3();
  const _olderHilt = new THREE.Vector3();
  const _prevDir = new THREE.Vector3();
  const _curDir = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _axis = new THREE.Vector3();
  const _tmpP = new THREE.Vector3();
  const _tmpTip = new THREE.Vector3();
  const _tmpD = new THREE.Vector3();
  const _qRot = new THREE.Quaternion();
  const _qPart = new THREE.Quaternion();
  const _colTmp = new THREE.Color();
  let _prevLen = 1.1;

  function _pushSample(hilt, tip, color, breakFlag) {
    const s = samples[head];
    s.hilt.copy(hilt);
    s.tip.copy(tip);
    s.color.copy(color);
    s.time = time;
    s.breakFlag = breakFlag;
    head = (head + 1) % capacity;
    if (count < capacity) count++;
  }

  function sampleBlade(hiltVec, tipVec, colorHex = 0x5ab8ff) {
    _colTmp.setHex(colorHex);
    _curDir.subVectors(tipVec, hiltVec);
    const len = _curDir.length();
    if (len < 0.05) return;
    _curDir.multiplyScalar(1 / len);

    if (!trailActive || hiltVec.distanceToSquared(_prevHilt) > 25.0) {
      _prevHilt.copy(hiltVec);
      _olderHilt.copy(hiltVec);
      _prevDir.copy(_curDir);
      _prevLen = len;
      _pushSample(hiltVec, tipVec, _colTmp, 0);
      trailActive = true;
      return;
    }

    const steps = 6;
    _qRot.setFromUnitVectors(_prevDir, _curDir);
    _tan.subVectors(hiltVec, _olderHilt).multiplyScalar(0.5);
    _axis.subVectors(hiltVec, _prevHilt);
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const bend = u * (1 - u) * (1 - u);
      _tmpP.copy(_prevHilt).addScaledVector(_axis, u - bend).addScaledVector(_tan, bend);
      _qPart.identity().slerp(_qRot, u);
      _tmpD.copy(_prevDir).applyQuaternion(_qPart).multiplyScalar(_prevLen + (len - _prevLen) * u);
      // Sample inner 14% to 100% of blade for rich glowing arc
      _tmpP.addScaledVector(_tmpD, 0.14);
      _tmpTip.copy(_tmpP).addScaledVector(_tmpD, 0.96);
      _pushSample(_tmpP, _tmpTip, _colTmp, 1);
    }
    _olderHilt.copy(_prevHilt);
    _prevHilt.copy(hiltVec);
    _prevDir.copy(_curDir);
    _prevLen = len;
  }

  function endTrail() {
    trailActive = false;
  }

  // --- Instanced SDF SAO Impact Glyphs (1 Draw Call, 28 slots, BLOOM_LAYER) ---
  const glyphMax = 28;
  const glyphGeo = new THREE.PlaneGeometry(1, 1);
  const glyphInfo = new Float32Array(glyphMax * 3); // x: progress (0..1), y: param (sides/rot), z: kind
  const glyphInfoAttr = new THREE.InstancedBufferAttribute(glyphInfo, 3);
  glyphInfoAttr.setUsage(THREE.DynamicDrawUsage);
  glyphGeo.setAttribute('aInfo', glyphInfoAttr);

  const glyphMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    toneMapped: false,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec3 aInfo;
      varying vec2 vQ;
      varying vec3 vState;
      varying vec3 vTint;
      void main() {
        vQ = uv * 2.0 - 1.0;
        vState = aInfo;
        vTint = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        // Slightly bias thrust/rune glyphs forward so they read crisply over armor
        if (vState.z > 0.5 && vState.z < 4.5) gl_Position.z -= 0.025 * gl_Position.w;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vQ;
      varying vec3 vState;
      varying vec3 vTint;

      float slashLens(vec2 p, float t) {
        float reach = 0.08 + 0.92 * smoothstep(0.0, 0.16, t);
        float back = mix(-reach, reach, smoothstep(0.62, 1.0, t));
        float x = (2.0 * p.x - back - reach) / max(0.002, reach - back);
        float w = 0.095 * max(0.0, 1.0 - x * x) * (1.0 - smoothstep(0.22, 1.0, t));
        float edge = 1.0 - smoothstep(0.0, max(0.015, fwidth(p.y) * 1.4), abs(p.y) - w);
        float core = 1.0 - smoothstep(0.0, max(0.01, w * 0.55), abs(p.y));
        return clamp(edge * (0.9 + 0.9 * core), 0.0, 2.0);
      }

      void main() {
        float t = vState.x;
        float param = vState.y;
        float kind = vState.z;
        float r = length(vQ);
        float light = 0.0;

        if (kind < 0.5) {
          // 0: Slash Lens + crisp expanding impact ring
          float cs = cos(param), sn = sin(param);
          vec2 rp = mat2(cs, -sn, sn, cs) * vQ;
          float lens = slashLens(rp, t);
          float crossLens = 0.55 * slashLens(mat2(0.34, -0.94, 0.94, 0.34) * rp / 0.65, t);
          float ring = (1.0 - smoothstep(0.016, 0.055, abs(r - (0.10 + 0.85 * t)))) * (1.0 - t) * 0.95;
          light = max(max(lens, crossLens), ring);
        } else if (kind < 1.5) {
          // 1: Piercing Thrust Beam + muzzle shock ring
          float headX = mix(-0.92, 1.0, smoothstep(0.0, 0.28, t));
          float width = 0.26 * (1.0 - smoothstep(0.35, 1.0, t));
          float beam = (1.0 - smoothstep(width * 0.3, width, abs(vQ.y))) *
                       smoothstep(-1.0, -0.65, vQ.x - 1.6 * smoothstep(0.35, 1.0, t)) *
                       step(vQ.x, headX);
          float burst = (1.0 - smoothstep(0.02, 0.26, r)) * (1.0 - t) * 1.4;
          light = max(beam * 1.55, burst);
        } else if (kind < 2.5) {
          // 2: Expanding Shockwave / Wake Ring (flat on ground)
          float front = 0.14 + 0.82 * (1.0 - (1.0 - t) * (1.0 - t));
          float ring = (1.0 - smoothstep(0.012, 0.075, abs(r - front))) * 1.55;
          float innerGlow = (1.0 - smoothstep(0.0, front, r)) * 0.22;
          light = max(ring, innerGlow) * (1.0 - smoothstep(0.45, 1.0, t));
        } else if (kind < 3.5) {
          // 3: SAO Horizontal Square 4-Edge Rune (param = 1..4 lit edges)
          float sides = max(1.0, floor(param + 0.5));
          float wide = 0.62 + 0.26 * step(3.5, sides) * smoothstep(0.1, 1.0, t);
          float far = max(abs(vQ.x), abs(vQ.y));
          float sideId = abs(vQ.y) > abs(vQ.x) ? (vQ.y < 0.0 ? 0.0 : 2.0) : (vQ.x > 0.0 ? 1.0 : 3.0);
          float along = (sideId < 0.5 ? vQ.x : sideId < 1.5 ? vQ.y : sideId < 2.5 ? -vQ.x : -vQ.y) / wide * 0.5 + 0.5;
          float drawn = step(sideId + 0.5, sides) * (sideId + 1.5 > sides ? step(along, smoothstep(0.0, 0.25, t) * 1.04) : 1.0);
          float off = abs(far - wide);
          float lineGlow = 1.65 * (1.0 - smoothstep(0.0, 0.042, off)) + 0.58 * (1.0 - smoothstep(0.0, 0.16, off));
          float cornerFlash = step(3.5, sides) * (1.0 - smoothstep(0.0, 0.72, r)) * (1.0 - t) * 0.42;
          light = (drawn * lineGlow + cornerFlash) * (1.0 - smoothstep(0.55, 1.0, t));
        } else if (kind < 4.5) {
          // 4: 5-Point Star Burst (Starburst Stream finisher)
          float a = (0.5 - abs(fract(atan(vQ.x, vQ.y) * 5.0 / 6.2832) - 0.5)) * 1.2566;
          float edge = 0.24 / (0.2234 * cos(a) + 0.6426 * sin(a)) * smoothstep(-0.12, 0.28, t);
          float outline = (1.0 - smoothstep(0.0, 0.075, abs(r - edge))) * 1.7 * (1.0 - smoothstep(0.35, 1.0, t));
          float core = (1.0 - smoothstep(0.0, edge, r)) * 0.85 * (1.0 - smoothstep(0.0, 0.55, t));
          light = max(outline, core);
        } else {
          // 5: Golden Guard / Just Parry Hex Ripple
          vec2 hp = vQ * 3.8;
          vec2 s = vec2(1.0, 1.73205);
          vec2 h = s * 0.5;
          vec2 ga = mod(hp, s) - h;
          vec2 gb = mod(hp - h, s) - h;
          vec2 gv = dot(ga, ga) < dot(gb, gb) ? ga : gb;
          float hex = 1.0 - smoothstep(0.38, 0.46, max(abs(gv.x), dot(abs(gv), vec2(0.5, 0.866))));
          float mask = (1.0 - smoothstep(0.58, 0.96, r)) * (1.0 - t);
          float rim = (1.0 - smoothstep(0.0, 0.08, abs(r - (0.35 + 0.52 * t)))) * (1.0 - t) * 1.4;
          light = max(hex * mask * 1.25, rim);
        }

        float a = clamp(light, 0.0, 1.0);
        if (a < 0.01) discard;
        vec3 col = mix(vTint, vec3(1.0), smoothstep(0.95, 1.6, light));
        gl_FragColor = vec4(col * a * 1.25, a);
      }
    `
  });

  const glyphMesh = new THREE.InstancedMesh(glyphGeo, glyphMat, glyphMax);
  glyphMesh.frustumCulled = false;
  glyphMesh.count = 0;
  glyphMesh.renderOrder = 15;
  glyphMesh.layers.enable(BLOOM_LAYER);
  const glyphs = Array.from({ length: glyphMax }, () => ({
    active: false,
    pos: new THREE.Vector3(),
    dir: new THREE.Vector3(0, 0, 1),
    color: new THREE.Color(0xffffff),
    age: 0,
    life: 0.36,
    scale: 2.5,
    kind: 0,
    param: 0
  }));
  // Initialize instanceColor buffer
  glyphMesh.setColorAt(0, glyphs[0].color);
  scene.add(glyphMesh);
  let glyphCursor = 0;

  function spawnGlyph(kindName, posVec, dirVec, colorHex = 0x5ab8ff, scale = 2.6, param = 0, life = null) {
    const kind = typeof kindName === 'number' ? kindName : (GLYPH_KIND[kindName] ?? 0);
    const g = glyphs[glyphCursor];
    glyphCursor = (glyphCursor + 1) % glyphMax;
    g.active = true;
    g.pos.copy(posVec);
    if (dirVec) g.dir.copy(dirVec).normalize();
    else g.dir.set(0, 0, 1);
    g.color.setHex(colorHex);
    g.age = 0;
    g.life = life ?? (kind === 3 ? 0.62 : (kind === 4 ? 0.56 : (kind === 2 ? 0.42 : (kind === 5 ? 0.44 : 0.32))));
    g.scale = scale;
    g.kind = kind;
    g.param = param;
  }

  const _dummyObj = new THREE.Object3D();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _fwd = new THREE.Vector3(0, 0, 1);

  function update(dt, camera) {
    time += dt;

    // 1. Rebuild visible blade ribbon geometry from ring buffer (zero allocations!)
    let vCount = 0;
    let prevAlive = false;
    const startIdx = (head - count + capacity) % capacity;
    for (let i = 0; i < count; i++) {
      const s = samples[(startIdx + i) % capacity];
      const age = time - s.time;
      if (age > LIFE || age < 0) {
        prevAlive = false;
        continue;
      }
      const lifeRatio = 1.0 - age / LIFE;
      const mask = (prevAlive && s.breakFlag > 0) ? 1.0 : 0.0;
      prevAlive = true;

      const vi = vCount * 2;
      const p0 = vi * 3;
      trailPos[p0] = s.hilt.x; trailPos[p0 + 1] = s.hilt.y; trailPos[p0 + 2] = s.hilt.z;
      trailPos[p0 + 3] = s.tip.x; trailPos[p0 + 4] = s.tip.y; trailPos[p0 + 5] = s.tip.z;

      trailCol[p0] = s.color.r; trailCol[p0 + 1] = s.color.g; trailCol[p0 + 2] = s.color.b;
      trailCol[p0 + 3] = s.color.r; trailCol[p0 + 4] = s.color.g; trailCol[p0 + 5] = s.color.b;

      trailUv[p0] = lifeRatio; trailUv[p0 + 1] = 0.0; trailUv[p0 + 2] = mask;
      trailUv[p0 + 3] = lifeRatio; trailUv[p0 + 4] = 1.0; trailUv[p0 + 5] = mask;
      vCount++;
    }
    if (vCount >= 2) {
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      uvAttr.needsUpdate = true;
      trailGeo.setDrawRange(0, (vCount - 1) * 6);
      trailMesh.visible = true;
    } else {
      trailGeo.setDrawRange(0, 0);
      trailMesh.visible = false;
    }

    // 2. Update instanced SDF SAO glyphs
    let gCount = 0;
    for (let i = 0; i < glyphMax; i++) {
      const g = glyphs[i];
      if (!g.active) continue;
      g.age += dt;
      if (g.age >= g.life) {
        g.active = false;
        continue;
      }
      const t = g.age / g.life;
      _dummyObj.position.copy(g.pos);
      if (g.kind === 2) {
        // Horizontal ground shockwave / dash wake ring
        _dummyObj.rotation.set(-Math.PI / 2, 0, 0);
      } else if (g.kind === 1) {
        // Thrust beam oriented along forward attack vector + pitched toward camera view roll
        _right.copy(g.dir).setY(0);
        if (_right.lengthSq() < 1e-4) _right.set(1, 0, 0);
        _right.normalize();
        const yaw = Math.atan2(-_right.z, _right.x);
        _dummyObj.rotation.set(0, yaw, 0);
      } else if (g.kind === 3) {
        // Square Rune facing camera or player attack plane
        if (camera) _dummyObj.quaternion.copy(camera.quaternion);
        else _dummyObj.rotation.set(0, 0, 0);
      } else {
        if (camera) _dummyObj.quaternion.copy(camera.quaternion);
        else _dummyObj.quaternion.setFromUnitVectors(_fwd, _up.set(0, 0, 1));
      }
      const sc = g.scale * (g.kind === 2 ? (0.85 + t * 0.65) : 1.0);
      _dummyObj.scale.set(g.kind === 1 ? sc * 1.45 : sc, sc, 1);
      _dummyObj.updateMatrix();
      glyphMesh.setMatrixAt(gCount, _dummyObj.matrix);
      glyphMesh.setColorAt(gCount, g.color);
      const gi = gCount * 3;
      glyphInfo[gi] = t;
      glyphInfo[gi + 1] = g.param;
      glyphInfo[gi + 2] = g.kind;
      gCount++;
    }
    glyphMesh.count = gCount;
    glyphMesh.visible = gCount > 0;
    if (gCount > 0) {
      glyphMesh.instanceMatrix.needsUpdate = true;
      if (glyphMesh.instanceColor) glyphMesh.instanceColor.needsUpdate = true;
      glyphInfoAttr.needsUpdate = true;
    }
  }

  return {
    trailMesh,
    glyphMesh,
    sampleBlade,
    endTrail,
    spawnGlyph,
    update
  };
}

/* ============================================================================
 * 3 GOLDEN ARMORED TRAINING DUMMIES (Brinehold Training Grounds Terrace)
 * ============================================================================ */
export function createTrainingDummies(scene, mats, getWalkableHeight) {
  const root = new THREE.Group();
  root.name = 'floor015_training_grounds';
  scene.add(root);

  const goldArmorMat = new THREE.MeshStandardMaterial({
    color: 0xe6be54,
    roughness: 0.34,
    metalness: 0.68,
    emissive: 0x000000,
    emissiveIntensity: 0
  });
  const ironStandMat = new THREE.MeshStandardMaterial({
    color: 0x2f3842,
    roughness: 0.56,
    metalness: 0.72
  });
  const woodPostMat = mats?.wood || new THREE.MeshStandardMaterial({ color: 0x6b4f38, roughness: 0.85 });

  // Ground training pad border posts batched into 1 InstancedMesh (5 DC -> 1 DC!)
  const fencePositions = [
    [-133.5, -6.5], [-133.5, 0], [-133.5, 6.5], [-126.2, -6.8], [-126.2, 6.8]
  ];
  const postGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.35, 8);
  const postIm = new THREE.InstancedMesh(postGeo, woodPostMat, fencePositions.length);
  const _dm = new THREE.Matrix4();
  fencePositions.forEach(([fx, fz], idx) => {
    _dm.makeTranslation(fx, getWalkableHeight(fx, fz) + 0.65, fz);
    postIm.setMatrixAt(idx, _dm);
  });
  postIm.instanceMatrix.needsUpdate = true;
  postIm.receiveShadow = true;
  root.add(postIm);

  const dummySpecs = [
    { id: 'dummy_0', name: '訓練木人・甲', x: -128.5, z: -4.2, armored: false, rotY: Math.PI * 0.42 },
    { id: 'dummy_1', name: '訓練木人・乙（重裝）', x: -131.0, z: 0.0, armored: true, rotY: Math.PI * 0.5 },
    { id: 'dummy_2', name: '訓練木人・丙', x: -128.5, z: 4.2, armored: false, rotY: Math.PI * 0.58 }
  ];

  const baseGeo = new THREE.CylinderGeometry(0.42, 0.52, 0.24, 10);
  const baseIm = new THREE.InstancedMesh(baseGeo, ironStandMat, dummySpecs.length);
  dummySpecs.forEach((sp, idx) => {
    _dm.makeTranslation(sp.x, getWalkableHeight(sp.x, sp.z) + 0.12, sp.z);
    baseIm.setMatrixAt(idx, _dm);
  });
  baseIm.instanceMatrix.needsUpdate = true;
  baseIm.castShadow = true;
  baseIm.receiveShadow = true;
  root.add(baseIm);

  // Merge each dummy's 6 pivot parts into 1 vertex-colored mesh (18 DC -> 3 DC, preserves emissive hit flash!)
  const bakePart = (geo, mat4, hex) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (mat4) g.applyMatrix4(mat4);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const c = new THREE.Color(hex);
    const arr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) {
      arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    for (const a of Object.keys(g.attributes)) {
      if (a !== 'position' && a !== 'normal' && a !== 'uv' && a !== 'color') g.deleteAttribute(a);
    }
    geo.dispose();
    return g;
  };
  const sharedDummyGeo = BufferGeometryUtils.mergeGeometries([
    bakePart(new THREE.CylinderGeometry(0.08, 0.10, 1.68, 8), new THREE.Matrix4().makeTranslation(0, 0.84, 0), 0x6b4f38),
    bakePart(new THREE.CylinderGeometry(0.28, 0.23, 0.78, 10), new THREE.Matrix4().makeTranslation(0, 1.02, 0), 0xe6be54),
    bakePart(new THREE.BoxGeometry(0.76, 0.18, 0.24), new THREE.Matrix4().makeTranslation(0, 1.32, 0), 0xe6be54),
    bakePart(new THREE.CylinderGeometry(0.17, 0.16, 0.34, 10), new THREE.Matrix4().makeTranslation(0, 1.62, 0), 0xe6be54),
    bakePart(new THREE.BoxGeometry(0.44, 0.52, 0.09), new THREE.Matrix4().makeTranslation(0, 1.04, 0.24), 0xe6be54),
    bakePart(new THREE.TorusGeometry(0.29, 0.04, 6, 12), new THREE.Matrix4().compose(new THREE.Vector3(0, 0.72, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)), 0x2f3842)
  ], false);

  const dummies = dummySpecs.map((sp) => {
    const y = getWalkableHeight(sp.x, sp.z);
    const holder = new THREE.Group();
    holder.position.set(sp.x, y, sp.z);
    holder.rotation.y = sp.rotY;

    const pivot = new THREE.Group();
    pivot.position.y = 0.22;
    const matCopy = goldArmorMat.clone();
    matCopy.color.setHex(0xffffff);
    matCopy.vertexColors = true;

    const bodyMesh = new THREE.Mesh(sharedDummyGeo, matCopy);
    bodyMesh.castShadow = true;
    pivot.add(bodyMesh);
    holder.add(pivot);
    root.add(holder);

    return {
      ...sp,
      y,
      holder,
      pivot,
      mat: matCopy,
      tiltX: 0,
      tiltZ: 0,
      velX: 0,
      velZ: 0,
      flash: 0
    };
  });

  function hitDummy(dummy, dirX, dirZ, heavy = false) {
    if (!dummy) return;
    // Transform world hit direction into dummy local frame so it tilts accurately away from blade
    const ca = Math.cos(-dummy.holder.rotation.y);
    const sa = Math.sin(-dummy.holder.rotation.y);
    const lx = dirX * ca - dirZ * sa;
    const lz = dirX * sa + dirZ * ca;
    const impulse = heavy ? 6.2 : 3.6;
    dummy.velX += lz * impulse;
    dummy.velZ -= lx * impulse;
    dummy.flash = 0.24;
  }

  function update(dt) {
    const k = 95.0;
    const damp = 8.5;
    for (let i = 0; i < dummies.length; i++) {
      const d = dummies[i];
      if (Math.abs(d.tiltX) > 0.0005 || Math.abs(d.tiltZ) > 0.0005 || Math.abs(d.velX) > 0.0005 || Math.abs(d.velZ) > 0.0005) {
        d.velX += (-k * d.tiltX - damp * d.velX) * dt;
        d.velZ += (-k * d.tiltZ - damp * d.velZ) * dt;
        d.tiltX = THREE.MathUtils.clamp(d.tiltX + d.velX * dt, -0.52, 0.52);
        d.tiltZ = THREE.MathUtils.clamp(d.tiltZ + d.velZ * dt, -0.52, 0.52);
        d.pivot.rotation.set(d.tiltX, 0, d.tiltZ);
      }
      if (d.flash > 0) {
        d.flash = Math.max(0, d.flash - dt);
        const f = d.flash / 0.24;
        d.mat.emissive.setRGB(1.0 * f, 0.72 * f, 0.20 * f);
        d.mat.emissiveIntensity = 1.45 * f;
      } else if (d.mat.emissiveIntensity > 0) {
        d.mat.emissiveIntensity = 0;
      }
    }
  }

  return { root, dummies, hitDummy, update };
}
