import * as _THREE_REF from './lite-three.js';
import { StudioKernel as _SharedKernel } from './studio-kernel.js';
/**
 * SAO Floor 43 — Classic European Artisan Pillar Mailbox (~0.54m W x 1.35m H)
 * Standalone Three.js 3D Procedural Asset Factory (zero external asset dependencies).
 *
 * Usage (ES Module):
 *   import * as THREE from 'three';
 *   import { createPillarMailboxAsset } from './sao_pillar_mailbox_floor43.js';
 *   const mailbox = createPillarMailboxAsset({ THREE, finish: 'weathered', detail: 'medium', scale: 1 });
 *   scene.add(mailbox);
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

export function createPillarMailboxAsset(options) {
  options = options || {};
  var THREE = options.THREE || _THREE_REF;
  if (!THREE) throw new Error('createPillarMailboxAsset: pass { THREE } or load THREE globally.');
  var K = options.StudioKernel || _SharedKernel;

  var finish = options.finish || 'weathered';
  var detail = options.detail || 'medium';
  var seed = options.seed !== undefined ? options.seed : 4307;
  var scale = options.scale !== undefined ? options.scale : 1.0;

  var root = new THREE.Group();
  root.name = 'SAO_Floor43_Artisan_Pillar_Mailbox';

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
      cacheKey: 'mailbox_' + name + '_' + finish + '_' + (sz || texSize)
    }).material;
    m.name = name;
    if (m.normalScale && normalStr !== undefined) m.normalScale.set(normalStr, normalStr);
    return m;
  }

  // Aged verdigris oxidized copper cast body & dome (#51AFA1)
  var verdigrisMat = makePBR('aged_verdigris_copper', {
    baseHex: 0x51afa1, darkHex: 0x2f6e64, edgeHex: 0x88d4c8, grimeHex: 0x3b4d48,
    metalness: 0.46, roughRange: [0.38, 0.62], grainType: 'patina'
  }, 0.90, 1, 2, 0.32);

  // Slightly deeper verdigris tone for cast body relief panels
  var verdigrisDarkMat = makePBR('verdigris_cast_recess', {
    baseHex: 0x3e8c80, darkHex: 0x22544c, edgeHex: 0x6cb5aa, grimeHex: 0x2a3b37,
    metalness: 0.44, roughRange: [0.46, 0.68], grainType: 'cast'
  }, 0.95, 2, 2, 0.36);

  // Stout dark bronze ring base & rain-visor backing (#4C3625)
  var bronzeMat = makePBR('stout_dark_bronze', {
    baseHex: 0x4c3625, darkHex: 0x2b1d13, edgeHex: 0x856343, grimeHex: 0x303b35,
    metalness: 0.85, roughRange: [0.32, 0.52], grainType: 'cast'
  }, 0.85, 3, 2, 0.30);

  // Warm brushed brass trim, blank frame, star crest & rivets (#ECAF62)
  var brassMat = makePBR('warm_brushed_brass', {
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfae0ad, grimeHex: 0x6e4e26,
    metalness: 0.90, roughRange: [0.18, 0.36], grainType: 'brushed'
  }, 0.50, 4, 2, 0.20);

  // Deep matte dark slot interior shadow (#1D1A19)
  var slotInteriorMat = makePBR('mail_slot_recess', {
    baseHex: 0x1d1a19, darkHex: 0x0d0b0a, edgeHex: 0x363130, grimeHex: 0x12100f,
    metalness: 0.20, roughRange: [0.80, 0.95], grainType: 'cast'
  }, 0.20, 5, 1, 0.10, 256);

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

  var rivetMatrices = [];
  var rDummy = new THREE.Object3D();
  function pushRivet(x, y, z, sc) {
    rDummy.position.set(x, y, z);
    rDummy.rotation.set(0, 0, 0);
    rDummy.scale.setScalar(sc || 1.0);
    rDummy.updateMatrix();
    rivetMatrices.push(rDummy.matrix.clone());
  }

  var segCirc = detail === 'low' ? 22 : (detail === 'high' ? 40 : 32);

  // =========================================================================
  // 2. STOUT DARK BRONZE RING BASE (~0.54m dia, resting flat on y = 0)
  // =========================================================================
  var bronzeGeos = [];
  var copperGeos = [];
  var copperDarkGeos = [];
  var brassGeos = [];

  // Grounded stout circular dark bronze plinth ring (dia 0.54m -> ~0.55m footprint)
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.262, 0.272, 0.068, segCirc), 0, 0.034, 0));
  // Flared cast-bronze middle skirt collar
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.228, 0.256, 0.064, segCirc), 0, 0.098, 0));
  // Rounded bronze torus molding ring at top of base
  bronzeGeos.push(xformGeo(new THREE.TorusGeometry(0.224, 0.018, 12, segCirc), 0, 0.138, 0, Math.PI / 2, 0, 0));

  // 8 warm brushed brass anchor rivets around the stout bronze base skirt
  for (var br = 0; br < 8; br++) {
    var bang = (br / 8) * Math.PI * 2 + Math.PI / 8;
    pushRivet(Math.cos(bang) * 0.244, 0.098, Math.sin(bang) * 0.244, 1.05);
  }

  // Thin warm brushed brass trim collar transitioning from bronze base to copper cylinder
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.214, 0.0085, 10, segCirc), 0, 0.168, 0, Math.PI / 2, 0, 0));

  // =========================================================================
  // 3. CYLINDRICAL OXIDIZED VERDIGRIS-COPPER CAST BODY (y = 0.155 -> 1.02m)
  // =========================================================================
  var BODY_R = 0.208;
  // Main stout cylindrical cast verdigris-copper body
  copperGeos.push(xformGeo(new THREE.CylinderGeometry(BODY_R, BODY_R + 0.004, 0.870, segCirc), 0, 0.590, 0));

  // Decorative cast-metal horizontal beading bands around the pillar body
  copperDarkGeos.push(xformGeo(new THREE.TorusGeometry(BODY_R + 0.004, 0.010, 10, segCirc), 0, 0.305, 0, Math.PI / 2, 0, 0));
  copperDarkGeos.push(xformGeo(new THREE.TorusGeometry(BODY_R + 0.004, 0.010, 10, segCirc), 0, 0.725, 0, Math.PI / 2, 0, 0));
  brassGeos.push(xformGeo(new THREE.TorusGeometry(BODY_R + 0.009, 0.0055, 8, segCirc), 0, 0.725, 0, Math.PI / 2, 0, 0));

  // Subtle vertical cast flutes around the side & back of the lower pillar (leaving front +Z clean for door/plaque)
  for (var fl = 0; fl < 10; fl++) {
    var fang = (fl / 10) * Math.PI * 2;
    // Skip front-facing angles near +Z (ang around PI/2 in sin/cos? Here Z = cos, X = sin or X = cos, Z = sin)
    // Using x = cos(a), z = sin(a): front +Z is a = PI/2. Skip [PI/2 - 0.65, PI/2 + 0.65]
    if (Math.abs(fang - Math.PI / 2) < 0.65) continue;
    var fca = Math.cos(fang), fsa = Math.sin(fang);
    copperDarkGeos.push(xformGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.375, 8), fca * (BODY_R + 0.002), 0.515, fsa * (BODY_R + 0.002)));
  }

  // Front collection door recessed panel frame (below waist, facing +Z, zero text)
  copperDarkGeos.push(xformGeo(K.createBeveledBoxGeometry(0.185, 0.340, 0.022, 0.006, 1), 0, 0.515, BODY_R - 0.005));
  // Subtle brass keyhole escutcheon & tiny brass latch knob on right side of collection door
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.014, 0.016, 0.012, 12), 0.058, 0.535, BODY_R + 0.009, Math.PI / 2, 0, 0));
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.010, 10, 8), 0.058, 0.535, BODY_R + 0.018));

  // =========================================================================
  // 4. RECESSED MAIL SLOT VISOR FRAME FACING FORWARD (+Z) + BLANK BRASS TRIM
  // =========================================================================
  var SLOT_Y = 0.875;
  var SLOT_Z = BODY_R - 0.002;

  // Outer warm brushed brass rectangular frame framing the recessed mail slot (NO text/numbers)
  var frameW = 0.235, frameH = 0.095, barT = 0.020;
  // Top, bottom, left, right solid brass trim bars
  brassGeos.push(xformGeo(K.createBeveledBoxGeometry(frameW, barT, 0.036, 0.004, 1), 0, SLOT_Y + frameH * 0.5 - barT * 0.5, SLOT_Z + 0.012));
  brassGeos.push(xformGeo(K.createBeveledBoxGeometry(frameW, barT, 0.042, 0.004, 1), 0, SLOT_Y - frameH * 0.5 + barT * 0.5, SLOT_Z + 0.015));
  brassGeos.push(xformGeo(K.createBeveledBoxGeometry(barT, frameH, 0.036, 0.004, 1), -frameW * 0.5 + barT * 0.5, SLOT_Y, SLOT_Z + 0.012));
  brassGeos.push(xformGeo(K.createBeveledBoxGeometry(barT, frameH, 0.036, 0.004, 1),  frameW * 0.5 - barT * 0.5, SLOT_Y, SLOT_Z + 0.012));

  // 4 tiny brass corner rivets on the mail slot frame
  pushRivet(-frameW * 0.5 + 0.012, SLOT_Y + frameH * 0.5 - 0.012, SLOT_Z + 0.031, 0.65);
  pushRivet( frameW * 0.5 - 0.012, SLOT_Y + frameH * 0.5 - 0.012, SLOT_Z + 0.031, 0.65);
  pushRivet(-frameW * 0.5 + 0.012, SLOT_Y - frameH * 0.5 + 0.012, SLOT_Z + 0.036, 0.65);
  pushRivet( frameW * 0.5 - 0.012, SLOT_Y - frameH * 0.5 + 0.012, SLOT_Z + 0.036, 0.65);

  // Sloped overhanging rain visor hood above the mail slot (verdigris copper top + brass front lip)
  copperGeos.push(xformGeo(K.createBeveledBoxGeometry(frameW + 0.022, 0.018, 0.074, 0.004, 1), 0, SLOT_Y + frameH * 0.5 + 0.004, SLOT_Z + 0.036, 0.34, 0, 0));
  brassGeos.push(xformGeo(K.createBeveledBoxGeometry(frameW + 0.024, 0.010, 0.016, 0.003, 1), 0, SLOT_Y + frameH * 0.5 - 0.008, SLOT_Z + 0.070, 0.34, 0, 0));

  // Dark recessed mail slot opening inside the brass frame
  var slotRecessMesh = new THREE.Mesh(
    K.createBeveledBoxGeometry(frameW - barT * 1.8, frameH - barT * 1.8, 0.026, 0.003, 1),
    slotInteriorMat
  );
  slotRecessMesh.name = 'mail_slot_recessed_opening';
  slotRecessMesh.position.set(0, SLOT_Y, SLOT_Z + 0.005);
  root.add(slotRecessMesh);

  // Small hinged brass mail-flap lip recessed slightly inside the slot
  brassGeos.push(xformGeo(K.createBeveledBoxGeometry(frameW - barT * 2.1, 0.024, 0.010, 0.002, 1), 0, SLOT_Y + 0.012, SLOT_Z + 0.016, 0.16, 0, 0));

  // Blank brushed brass decorative plaque directly beneath the mail slot (completely blank, NO text/numbers)
  brassGeos.push(xformGeo(K.createBeveledBoxGeometry(0.155, 0.064, 0.018, 0.004, 1), 0, 0.778, SLOT_Z + 0.008));
  pushRivet(-0.064, 0.798, SLOT_Z + 0.018, 0.55);
  pushRivet( 0.064, 0.798, SLOT_Z + 0.018, 0.55);
  pushRivet(-0.064, 0.758, SLOT_Z + 0.018, 0.55);
  pushRivet( 0.064, 0.758, SLOT_Z + 0.018, 0.55);

  // =========================================================================
  // 5. DOMED BRASS-RIVETED CAP WITH TINY STAR CREST KNOB (y = 1.01 -> 1.35m)
  // =========================================================================
  // Molded cornice collar & overhanging verdigris-copper cap brim (dia ~0.52m)
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.242, 0.214, 0.036, segCirc), 0, 1.018, 0));
  copperGeos.push(xformGeo(new THREE.CylinderGeometry(0.252, 0.260, 0.034, segCirc), 0, 1.050, 0));
  // Rolled warm brushed brass brim band around the cap eaves
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.256, 0.012, 10, segCirc), 0, 1.046, 0, Math.PI / 2, 0, 0));

  // 12 warm brushed brass rivets encircling the domed cap skirt
  for (var cr = 0; cr < 12; cr++) {
    var cang = (cr / 12) * Math.PI * 2;
    pushRivet(Math.cos(cang) * 0.254, 1.066, Math.sin(cang) * 0.254, 0.82);
  }

  // Plump Oxidized Verdigris-Copper Dome Cap (y = 1.06 -> 1.24m)
  copperGeos.push(xformGeo(new THREE.SphereGeometry(0.238, segCirc, 16), 0, 1.068, 0, 0, 0, 0, 1.0, 0.74, 1.0));
  // 8 subtle standing-seam dome ribs
  for (var sr = 0; sr < 8; sr++) {
    var sang = (sr / 8) * Math.PI * 2;
    copperDarkGeos.push(xformGeo(new THREE.TorusGeometry(0.236, 0.0055, 6, 16, Math.PI * 0.45), 0, 1.068, 0, 0, sang, 0, 1.0, 0.75, 1.0));
  }

  // Tiny Star Crest Knob crowning the dome cleanly at y = 1.35m
  var STAR_Y = 1.298;
  // Turned brass finial collar & pedestal stem
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.056, 0.072, 0.020, 20), 0, 1.242, 0));
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.018, 0.028, 0.034, 16), 0, 1.264, 0));
  // Sculpted 5-pointed star crest facing forward (+Z) with thick crisp star rays (peaks at y = 1.352m)
  for (var st = 0; st < 5; st++) {
    var stAng = (st / 5) * Math.PI * 2; // st=0 points straight up (+Y)
    var ray = new THREE.CylinderGeometry(0.003, 0.017, 0.056, 4);
    xformGeo(ray, 0, 0.026, 0);
    xformGeo(ray, 0, STAR_Y, 0, 0, 0, stAng);
    brassGeos.push(ray);
  }
  // Central star hub medallion (brass ring + tiny verdigris center cabochon)
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.022, 14, 10), 0, STAR_Y, 0, 0, 0, 0, 1.0, 1.0, 0.72));
  copperGeos.push(xformGeo(new THREE.SphereGeometry(0.012, 12, 8), 0, STAR_Y, 0.013, 0, 0, 0, 1.0, 1.0, 0.55));
  copperGeos.push(xformGeo(new THREE.SphereGeometry(0.012, 12, 8), 0, STAR_Y, -0.013, 0, 0, 0, 1.0, 1.0, 0.55));

  // Finalize merged meshes
  var bronzeMesh = new THREE.Mesh(mergeGeos(bronzeGeos), bronzeMat);
  bronzeMesh.name = 'mailbox_dark_bronze_ring_base';
  bronzeMesh.userData.isFoot = true;
  root.add(bronzeMesh);

  var copperMesh = new THREE.Mesh(mergeGeos(copperGeos), verdigrisMat);
  copperMesh.name = 'mailbox_verdigris_copper_body_and_dome';
  root.add(copperMesh);

  var copperDarkMesh = new THREE.Mesh(mergeGeos(copperDarkGeos), verdigrisDarkMat);
  copperDarkMesh.name = 'mailbox_cast_relief_flutes_and_door';
  root.add(copperDarkMesh);

  var brassMesh = new THREE.Mesh(mergeGeos(brassGeos), brassMat);
  brassMesh.name = 'mailbox_brass_trim_plaque_and_star_crest';
  root.add(brassMesh);

  // Instanced warm brushed brass rivets
  if (rivetMatrices.length > 0) {
    var rivetInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0072, 8, 6), brassMat, rivetMatrices.length);
    rivetInst.name = 'mailbox_brass_rivets_instanced';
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
    assetName: 'SAO_Floor43_Artisan_Pillar_Mailbox',
    dimensionsMeters: { width: 0.54, height: 1.35, depth: 0.56 },
    finish: finish,
    detail: detail,
    seed: seed
  };

  var compiled = K.compileAndHealAsset(root);
  return compiled.root;
}

export default createPillarMailboxAsset;
