import * as _THREE_REF from './lite-three.js';
import { StudioKernel as _SharedKernel } from './studio-kernel.js';
/**
 * SAO Floor 43 — Vintage European Brass Lookout Tower Telescope (~0.62m W x 1.45m H)
 * Standalone Three.js 3D Procedural Asset Factory (zero external asset dependencies).
 *
 * Usage (ES Module):
 *   import * as THREE from 'three';
 *   import { createLookoutTelescopeAsset } from './sao_lookout_telescope_floor43.js';
 *   const telescope = createLookoutTelescopeAsset({ THREE, finish: 'weathered', detail: 'medium', scale: 1 });
 *   scene.add(telescope);
 */

function _createFallbackBeveledBox(THREE, w, h, d, bevel) {
  var b = Math.min(bevel !== undefined ? bevel : 0.008, Math.min(w, h, d) * 0.22);
  if (typeof THREE.Shape === 'function' && typeof THREE.ExtrudeGeometry === 'function') {
    var shape = new THREE.Shape();
    var hw = Math.max(0.0005, w * 0.5 - b);
    var hh = Math.max(0.0005, h * 0.5 - b);
    shape.moveTo(-hw, -hh); shape.lineTo(hw, -hh); shape.lineTo(hw, hh); shape.lineTo(-hw, hh); shape.closePath();
    var geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 4 });
    geo.center();
    return geo;
  }
  return new THREE.BoxGeometry(w, h, d);
}

function _createFallbackPBR(THREE, spec) {
  var rough = Array.isArray(spec.roughRange) ? (spec.roughRange[0] + spec.roughRange[1]) * 0.5 : (spec.roughness !== undefined ? spec.roughness : 0.5);
  return { material: new THREE.MeshStandardMaterial({ color: spec.baseHex !== undefined ? spec.baseHex : 0xffffff, roughness: rough, metalness: spec.metalness !== undefined ? spec.metalness : 0.0 }) };
}

export function createLookoutTelescopeAsset(options) {
  options = options || {};
  var THREE = options.THREE || _THREE_REF;
  if (!THREE) throw new Error('createLookoutTelescopeAsset: pass { THREE } or load THREE globally.');
  var K = options.StudioKernel || _SharedKernel;

  var finish = options.finish || 'weathered';
  var detail = options.detail || 'medium';
  var seed = options.seed !== undefined ? options.seed : 4306;
  var scale = options.scale !== undefined ? options.scale : 1.0;

  var root = new THREE.Group();
  root.name = 'SAO_Floor43_Lookout_Telescope';

  var texSize = detail === 'low' ? 256 : 512;
  var wLevel = finish === 'pristine' ? 0.14 : (finish === 'aged' ? 0.68 : 0.34);

  // =========================================================================
  // 1. CALIBRATED SAO FLOOR 43 PBR MATERIALS
  // =========================================================================
  function makePBR(name, spec, wearMul, seedOff, rep, normalStr, sz) {
    var m = K.createFastWeatheredPBR(spec, {
      size: sz || texSize,
      wearAmount: wLevel * (wearMul !== undefined ? wearMul : 1.0),
      seed: seed + seedOff,
      repeat: rep || 2,
      cacheKey: 'telescope_' + name + '_' + finish + '_' + (sz || texSize)
    }).material;
    m.name = name;
    if (m.normalScale && normalStr !== undefined) m.normalScale.set(normalStr, normalStr);
    return m;
  }

  // Round cream limestone step plate (#EAD1AD)
  var limestoneMat = makePBR('cream_limestone_step', {
    baseHex: 0xead1ad, darkHex: 0xc2a57e, edgeHex: 0xf7e7ce, grimeHex: 0x9e8b70,
    metalness: 0.0, roughRange: [0.64, 0.86], grainType: 'stone'
  }, 0.85, 1, 2, 0.42);

  // Heavy fluted dark iron column (#34302F)
  var ironMat = makePBR('fluted_dark_iron', {
    baseHex: 0x353130, darkHex: 0x1d1a19, edgeHex: 0x5e5856, grimeHex: 0x252322,
    metalness: 0.84, roughRange: [0.36, 0.56], grainType: 'cast'
  }, 0.80, 2, 2, 0.32);

  // Dark bronze flared base & gimbal fork (#4E3826)
  var bronzeMat = makePBR('dark_bronze_cast', {
    baseHex: 0x523b28, darkHex: 0x2e1f14, edgeHex: 0x8c6846, grimeHex: 0x323d37,
    metalness: 0.86, roughRange: [0.30, 0.50], grainType: 'brushed'
  }, 0.80, 3, 2, 0.28);

  // Polished warm brushed brass barrels & knurled knobs (#ECAF62)
  var brassMat = makePBR('polished_brushed_brass', {
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfce4b3, grimeHex: 0x6e4e26,
    metalness: 0.92, roughRange: [0.16, 0.32], grainType: 'brushed'
  }, 0.45, 4, 2, 0.18);

  // Aged verdigris oxidized copper barrel sleeves (#51AFA1)
  var verdigrisMat = makePBR('aged_verdigris_copper', {
    baseHex: 0x51afa1, darkHex: 0x2f6e64, edgeHex: 0x88d4c8, grimeHex: 0x3d4d48,
    metalness: 0.48, roughRange: [0.38, 0.62], grainType: 'patina'
  }, 0.90, 5, 2, 0.30);

  // Dark chestnut timber ergonomic pan handle & eye-guard trim (#5E3522)
  var chestnutMat = makePBR('dark_chestnut_grip', {
    baseHex: 0x5e3522, darkHex: 0x3b1e12, edgeHex: 0x8a563b, grimeHex: 0x321c12,
    metalness: 0.0, roughRange: [0.46, 0.68], grainType: 'wood'
  }, 0.60, 6, 2, 0.34, 256);

  // Coated optical glass objective lenses (deep reflective teal-navy)
  var lensMat = makePBR('optical_glass_lens', {
    baseHex: 0x235e66, darkHex: 0x0e2c33, edgeHex: 0x6fc2cc, grimeHex: 0x163d45,
    metalness: 0.18, roughRange: [0.06, 0.14], grainType: 'stone'
  }, 0.10, 7, 1, 0.05, 256);

  // =========================================================================
  // GEOMETRY HELPERS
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

  function makeTube(pts, radius, tubularSegs, radialSegs) {
    var vpts = [];
    for (var i = 0; i < pts.length; i++) {
      vpts.push(new THREE.Vector3(pts[i][0], pts[i][1], pts[i][2]));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vpts), tubularSegs || 18, radius, radialSegs || 10, false);
  }

  var rivetMatrices = [];
  var rDummy = new THREE.Object3D();
  function pushRivet(x, y, z, sc) {
    rDummy.position.set(x, y, z);
    rDummy.rotation.set(0, 0, 0);
    rDummy.scale.setScalar(sc || 1.0);
    rDummy.updateMatrix();
    rivetMatrices.push(rDummy.matrix.clone());
  }

  var segCirc = detail === 'low' ? 20 : (detail === 'high' ? 36 : 28);

  // =========================================================================
  // 2. ROUND CREAM LIMESTONE STEP PLATE (~0.62m dia, resting flat on y = 0)
  // =========================================================================
  var stoneGeos = [];
  // Lower round limestone step plate (dia 0.62m -> fits ~0.65m target footprint)
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.304, 0.312, 0.068, segCirc), 0, 0.034, 0));
  // Upper chamfered limestone step ring
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.244, 0.268, 0.042, segCirc), 0, 0.088, 0));

  var stoneMesh = new THREE.Mesh(mergeGeos(stoneGeos), limestoneMat);
  stoneMesh.name = 'round_limestone_step_plate';
  stoneMesh.userData.isFoot = true;
  root.add(stoneMesh);

  // =========================================================================
  // 3. HEAVY FLUTED DARK IRON & BRONZE FLARED COLUMN (y = 0.105 -> 1.08m)
  // =========================================================================
  var ironGeos = [];
  var bronzeGeos = [];
  var brassGeos = [];
  var verdigrisGeos = [];

  // Heavy flared cast bronze pedestal bell bolted to the limestone step plate
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.188, 0.228, 0.046, segCirc), 0, 0.130, 0));
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.128, 0.184, 0.115, segCirc), 0, 0.208, 0));
  bronzeGeos.push(xformGeo(new THREE.TorusGeometry(0.126, 0.018, 10, segCirc), 0, 0.272, 0, Math.PI / 2, 0, 0));

  // 8 anchor bolts/rivets around the bronze base flange
  for (var ab = 0; ab < 8; ab++) {
    var aang = (ab / 8) * Math.PI * 2;
    pushRivet(Math.cos(aang) * 0.192, 0.146, Math.sin(aang) * 0.192, 1.0);
  }

  // 4 cast bronze decorative buttress ribs sweeping up the flared base
  for (var rb = 0; rb < 4; rb++) {
    var rang = (rb / 4) * Math.PI * 2 + Math.PI / 4;
    var rca = Math.cos(rang), rsa = Math.sin(rang);
    var ribPts = [
      [rca * 0.205, 0.145, rsa * 0.205],
      [rca * 0.175, 0.215, rsa * 0.175],
      [rca * 0.112, 0.305, rsa * 0.112],
      [rca * 0.095, 0.345, rsa * 0.095]
    ];
    bronzeGeos.push(makeTube(ribPts, 0.015, 14, 8));
  }

  // Heavy Fluted Dark Iron Column Shaft (y = 0.27 -> 0.94m)
  ironGeos.push(xformGeo(new THREE.CylinderGeometry(0.072, 0.104, 0.670, segCirc), 0, 0.605, 0));
  // 10 crisp raised cast-iron architectural flute ribs along the tapered shaft
  var shaftTilt = Math.atan2(0.104 - 0.072, 0.670);
  var midR = 0.088;
  for (var fl = 0; fl < 10; fl++) {
    var fang = (fl / 10) * Math.PI * 2;
    var fca = Math.cos(fang), fsa = Math.sin(fang);
    var fRib = new THREE.CylinderGeometry(0.010, 0.013, 0.560, 8);
    xformGeo(fRib, 0, 0, 0, -shaftTilt, 0, 0, 1.0, 1.0, 0.72);
    xformGeo(fRib, fca * midR, 0.605, fsa * midR, 0, -fang + Math.PI / 2, 0);
    ironGeos.push(fRib);
  }

  // Molded bronze & verdigris waist collar + upper capital crown (y = 0.93 -> 1.08m)
  bronzeGeos.push(xformGeo(new THREE.TorusGeometry(0.096, 0.014, 10, segCirc), 0, 0.445, 0, Math.PI / 2, 0, 0));
  verdigrisGeos.push(xformGeo(new THREE.CylinderGeometry(0.088, 0.080, 0.048, segCirc), 0, 0.945, 0));
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.116, 0.086, 0.048, segCirc), 0, 0.988, 0));
  // Azimuth swivel turret ring (polished brass dial band)
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.098, 0.108, 0.036, segCirc), 0, 1.028, 0));
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.078, 0.094, 0.042, segCirc), 0, 1.064, 0));

  // Simple knurled brass azimuth lock knob protruding from front-right of swivel turret
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.055, 10), 0.092, 1.032, 0.052, 0, -0.52, Math.PI / 2));
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.024, 14), 0.116, 1.032, 0.066, 0, -0.52, Math.PI / 2));

  // =========================================================================
  // 4. SWIVEL GIMBAL FORK + KNURLED ELEVATION ADJUSTMENT KNOBS
  // =========================================================================
  var PIVOT_Y = 1.245;
  var FORK_X = 0.156;

  // Heavy U-shaped dark bronze gimbal fork cradling both sides of the dual-barrel spyglass
  var forkPts = [
    [-FORK_X, PIVOT_Y, 0],
    [-FORK_X, 1.135,   0],
    [-0.088,  1.080,   0],
    [ 0.000,  1.072,   0],
    [ 0.088,  1.080,   0],
    [ FORK_X, 1.135,   0],
    [ FORK_X, PIVOT_Y, 0]
  ];
  bronzeGeos.push(makeTube(forkPts, 0.022, 24, 10));

  // Trunnion pivot housings & knurled brass elevation knobs on left & right gimbal arms
  for (var gs = -1; gs <= 1; gs += 2) {
    bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.036, 16), gs * FORK_X, PIVOT_Y, 0, 0, 0, Math.PI / 2));
    // Horizontal trunnion axle pin entering telescope saddle
    brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.078, 12), gs * (FORK_X - 0.012), PIVOT_Y, 0, 0, 0, Math.PI / 2));
    // Knurled brass elevation adjustment wheel on outer gimbal arm
    var knobX = gs * (FORK_X + 0.036);
    brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 16), knobX, PIVOT_Y, 0, 0, 0, Math.PI / 2));
    brassGeos.push(xformGeo(new THREE.SphereGeometry(0.014, 10, 8), gs * (FORK_X + 0.050), PIVOT_Y, 0));
    // 8 knurl teeth around each elevation knob rim
    for (var kn = 0; kn < 8; kn++) {
      var kang = (kn / 8) * Math.PI * 2;
      brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 6),
        knobX, PIVOT_Y + Math.cos(kang) * 0.034, Math.sin(kang) * 0.034, 0, 0, Math.PI / 2));
    }
  }

  // =========================================================================
  // 5. POLISHED BRASS & VERDIGRIS-COPPER DUAL-BARREL SPYGLASS (ANGLED +15 DEG)
  // =========================================================================
  var scopeGroup = new THREE.Group();
  scopeGroup.name = 'dual_barrel_spyglass_assembly';
  scopeGroup.position.set(0, PIVOT_Y, 0);
  scopeGroup.rotation.x = -0.26; // Angled ~15 deg upward toward the horizon (+Z front points up!)
  root.add(scopeGroup);

  var sBrassGeos = [];
  var sCopperGeos = [];
  var sBronzeGeos = [];
  var sWoodGeos = [];
  var sLensGeos = [];

  var BARREL_X = 0.068; // Dual-barrel center-to-center spacing = 0.136m

  // Central bronze & brass saddle bridge clamping both barrels to the gimbal trunnions
  sBronzeGeos.push(xformGeo(K.createBeveledBoxGeometry(FORK_X * 1.92, 0.056, 0.145, 0.006, 1), 0, 0, -0.01));
  // Front & rear brass cross-brace yokes keeping dual barrels rigidly parallel
  sBrassGeos.push(xformGeo(K.createBeveledBoxGeometry(BARREL_X * 2.0, 0.032, 0.036, 0.004, 1), 0, 0,  0.22));
  sBrassGeos.push(xformGeo(K.createBeveledBoxGeometry(BARREL_X * 2.0, 0.028, 0.032, 0.004, 1), 0, 0, -0.18));

  // Small brass horizon sighting vane & brass finial bead on top of the central bridge
  sBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.008, 0.014, 0.052, 12), 0, 0.052, 0.02));
  sBrassGeos.push(xformGeo(new THREE.TorusGeometry(0.024, 0.0055, 8, 18), 0, 0.095, 0.02));

  // Ergonomic dark chestnut wood & brass pan handle beneath the rear bridge
  sBronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.10, 10), 0, -0.062, -0.095, 0.55, 0, 0));
  sWoodGeos.push(xformGeo(new THREE.CylinderGeometry(0.017, 0.014, 0.125, 12), 0, -0.118, -0.145, 0.55, 0, 0));
  sBrassGeos.push(xformGeo(new THREE.SphereGeometry(0.016, 10, 8), 0, -0.168, -0.188));

  // Build Left & Right Parallel Spyglass Barrels (total length ~0.64m along Z, +Z = objective front)
  for (var bs = -1; bs <= 1; bs += 2) {
    var bx = bs * BARREL_X;

    // 1) Rear eyepiece cup (dark chestnut eye-guard + brass eyepiece tube + knurled focus collar)
    sWoodGeos.push(xformGeo(new THREE.TorusGeometry(0.028, 0.008, 10, 20), bx, 0, -0.298));
    sBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.028, 0.026, 0.068, 20), bx, 0, -0.262, Math.PI / 2, 0, 0));
    // Knurled brass focusing ring
    sBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.026, 18), bx, 0, -0.215, Math.PI / 2, 0, 0));

    // 2) Rear polished brass main tube section
    sBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.044, 0.035, 0.125, 22), bx, 0, -0.140, Math.PI / 2, 0, 0));

    // 3) Mid-barrel Aged Verdigris Oxidized Copper Sleeve (#51AFA1)
    sCopperGeos.push(xformGeo(new THREE.CylinderGeometry(0.050, 0.046, 0.195, 24), bx, 0, 0.018, Math.PI / 2, 0, 0));
    // Brass reinforcement bands flanking the verdigris copper sleeve
    sBrassGeos.push(xformGeo(new THREE.TorusGeometry(0.048, 0.008, 10, 24), bx, 0, -0.075));
    sBrassGeos.push(xformGeo(new THREE.TorusGeometry(0.052, 0.0085, 10, 24), bx, 0,  0.115));

    // 4) Front flared Polished Brass Objective Barrel & Sun Hood (+Z)
    sBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.059, 0.051, 0.145, 24), bx, 0, 0.188, Math.PI / 2, 0, 0));
    sBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.064, 0.060, 0.088, 24), bx, 0, 0.295, Math.PI / 2, 0, 0));
    // Thick rolled brass front bezel lip
    sBrassGeos.push(xformGeo(new THREE.TorusGeometry(0.062, 0.0085, 10, 24), bx, 0, 0.338));

    // 5) Coated Optical Glass Objective Lens recessed cleanly inside front hood
    sLensGeos.push(xformGeo(new THREE.SphereGeometry(0.055, 18, 12), bx, 0, 0.336, 0, 0, 0, 1.0, 1.0, 0.24));
  }

  // Finalize scope sub-meshes (inside tilted scopeGroup)
  var scopeBrassMesh = new THREE.Mesh(mergeGeos(sBrassGeos), brassMat);
  scopeBrassMesh.name = 'spyglass_polished_brass_barrels';
  scopeGroup.add(scopeBrassMesh);

  var scopeCopperMesh = new THREE.Mesh(mergeGeos(sCopperGeos), verdigrisMat);
  scopeCopperMesh.name = 'spyglass_verdigris_sleeves';
  scopeGroup.add(scopeCopperMesh);

  var scopeBronzeMesh = new THREE.Mesh(mergeGeos(sBronzeGeos), bronzeMat);
  scopeBronzeMesh.name = 'spyglass_bronze_saddle_bridge';
  scopeGroup.add(scopeBronzeMesh);

  var scopeWoodMesh = new THREE.Mesh(mergeGeos(sWoodGeos), chestnutMat);
  scopeWoodMesh.name = 'spyglass_chestnut_handle_and_eyecups';
  scopeGroup.add(scopeWoodMesh);

  var scopeLensMesh = new THREE.Mesh(mergeGeos(sLensGeos), lensMat);
  scopeLensMesh.name = 'spyglass_optical_glass_lenses';
  scopeGroup.add(scopeLensMesh);

  // Add tiny rivets around the front/rear brass barrel collars (world-space transform)
  scopeGroup.updateMatrixWorld(true);
  for (var bs2 = -1; bs2 <= 1; bs2 += 2) {
    var bx2 = bs2 * BARREL_X;
    for (var rv = 0; rv < 6; rv++) {
      var rva = (rv / 6) * Math.PI * 2;
      var lp = new THREE.Vector3(bx2 + Math.cos(rva) * 0.054, Math.sin(rva) * 0.054, 0.115);
      lp.applyMatrix4(scopeGroup.matrixWorld);
      pushRivet(lp.x, lp.y, lp.z, 0.62);
    }
  }

  // Finalize pedestal metal meshes
  var ironMesh = new THREE.Mesh(mergeGeos(ironGeos), ironMat);
  ironMesh.name = 'pedestal_fluted_dark_iron_column';
  root.add(ironMesh);

  var bronzeMesh = new THREE.Mesh(mergeGeos(bronzeGeos), bronzeMat);
  bronzeMesh.name = 'pedestal_bronze_base_and_gimbal_fork';
  root.add(bronzeMesh);

  var brassMesh = new THREE.Mesh(mergeGeos(brassGeos), brassMat);
  brassMesh.name = 'pedestal_brass_turret_and_knurled_knobs';
  root.add(brassMesh);

  var verdigrisMesh = new THREE.Mesh(mergeGeos(verdigrisGeos), verdigrisMat);
  verdigrisMesh.name = 'pedestal_verdigris_collar';
  root.add(verdigrisMesh);

  // Instanced warm brushed brass rivets
  if (rivetMatrices.length > 0) {
    var rivetInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.007, 8, 6), brassMat, rivetMatrices.length);
    rivetInst.name = 'telescope_brass_rivets_instanced';
    for (var ri = 0; ri < rivetMatrices.length; ri++) {
      rivetInst.setMatrixAt(ri, rivetMatrices[ri]);
    }
    rivetInst.instanceMatrix.needsUpdate = true;
    root.add(rivetInst);
  }

  // Apply requested uniform scale
  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  // =========================================================================
  // 6. COMPILE, SELF-HEAL & RETURN
  // =========================================================================
  root.userData.spec = {
    assetName: 'SAO_Floor43_Lookout_Telescope',
    dimensionsMeters: { width: 0.63, height: 1.44, depth: 0.65 },
    finish: finish,
    detail: detail,
    seed: seed
  };

  var compiled = K.compileAndHealAsset(root);
  return compiled.root;
}

export default createLookoutTelescopeAsset;
