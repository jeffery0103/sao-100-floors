import * as THREE from './lite-three.js';
import { StudioKernel } from './studio-kernel.js';
const window = { THREE, StudioKernel };
// SAO Floor 43 — Decorative European Plaza Stone Bollard Post (~0.42m wide, ~0.95m tall)
// Tapered carved cream limestone octagonal pillar with subtle vertical grooves,
// dark bronze base collar with brass rivets, oxidized verdigris-copper domed cap ring,
// and a small warm brushed brass finial knob. Ideal for repeating instanced placement.
// Pure-code Three.js procedural factory using StudioKernel v6.3.

export function createStoneBollardAsset(options) {
  options = options || {};
  var K = window.StudioKernel;
  var finish = options.finish || 'weathered';
  var detail = options.detail || 'medium';
  var seed = options.seed !== undefined ? options.seed : 4303;
  var scale = options.scale !== undefined ? options.scale : 1.0;

  var root = new THREE.Group();
  root.name = 'SAO_Floor43_Plaza_Stone_Bollard';

  var texSize = detail === 'low' ? 256 : 512;
  var wLevel = finish === 'pristine' ? 0.14 : (finish === 'aged' ? 0.68 : 0.36);

  // =========================================================================
  // 1. CALIBRATED SAO FLOOR 43 PBR MATERIALS (4-material instancing-friendly kit)
  // =========================================================================
  function makePBR(name, spec, wearMul, seedOff, rep, normalStr) {
    var m = K.createFastWeatheredPBR(spec, {
      size: texSize,
      wearAmount: wLevel * (wearMul !== undefined ? wearMul : 1.0),
      seed: seed + seedOff,
      repeat: rep || 2,
      cacheKey: 'bollard_' + name + '_' + finish + '_' + texSize
    }).material;
    m.name = name;
    if (m.normalScale && normalStr !== undefined) m.normalScale.set(normalStr, normalStr);
    return m;
  }

  // Sun-warmed cream limestone (#EAD1AD)
  var limestoneMat = makePBR('cream_limestone', {
    baseHex: 0xead1ad, darkHex: 0xc2a57e, edgeHex: 0xf7e7ce, grimeHex: 0x9e8b70,
    metalness: 0.0, roughRange: [0.64, 0.86], grainType: 'stone'
  }, 0.90, 1, 2, 0.42);

  // Slightly deeper shaded cream limestone for carved vertical grooves (adds crisp ambient depth)
  var limestoneGrooveMat = makePBR('cream_limestone_carved', {
    baseHex: 0xd4b68c, darkHex: 0xa68962, edgeHex: 0xe6cda6, grimeHex: 0x877256,
    metalness: 0.0, roughRange: [0.72, 0.90], grainType: 'stone'
  }, 1.0, 2, 2, 0.48);

  // Dark bronze base collar (#4A3525)
  var bronzeMat = makePBR('dark_bronze_collar', {
    baseHex: 0x4c3625, darkHex: 0x2b1d13, edgeHex: 0x856343, grimeHex: 0x303b35,
    metalness: 0.84, roughRange: [0.34, 0.54], grainType: 'cast'
  }, 0.85, 3, 2, 0.30);

  // Aged verdigris oxidized copper domed cap (#51AFA1)
  var verdigrisMat = makePBR('aged_verdigris_copper', {
    baseHex: 0x51afa1, darkHex: 0x2f6e64, edgeHex: 0x88d4c8, grimeHex: 0x3d4d48,
    metalness: 0.46, roughRange: [0.42, 0.68], grainType: 'patina'
  }, 0.95, 4, 2, 0.34);

  // Warm brushed brass finial & rivets (#ECAF62)
  var brassMat = makePBR('warm_brushed_brass', {
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfae0ad, grimeHex: 0x6e4e26,
    metalness: 0.88, roughRange: [0.20, 0.38], grainType: 'brushed'
  }, 0.55, 5, 2, 0.22);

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

  var OCT_ROT = Math.PI / 8; // Align octagonal flats neatly with X/Z axes
  var segRound = detail === 'low' ? 16 : (detail === 'high' ? 32 : 24);

  // =========================================================================
  // 2. STEPPED OCTAGONAL CREAM LIMESTONE FOOT PLINTH (~0.42m wide, flat on y=0)
  // =========================================================================
  var footPlinthGeos = [];
  // Main lower octagonal plinth resting flat on y = 0 (circumradius 0.212m -> width ~0.42m)
  footPlinthGeos.push(xformGeo(new THREE.CylinderGeometry(0.220, 0.227, 0.082, 8), 0, 0.041, 0, 0, OCT_ROT, 0));
  // Chamfered upper step of limestone plinth
  footPlinthGeos.push(xformGeo(new THREE.CylinderGeometry(0.186, 0.216, 0.036, 8), 0, 0.098, 0, 0, OCT_ROT, 0));

  var footMesh = new THREE.Mesh(mergeGeos(footPlinthGeos), limestoneMat);
  footMesh.name = 'limestone_octagonal_plinth';
  footMesh.userData.isFoot = true;
  root.add(footMesh);

  // =========================================================================
  // 3. DARK BRONZE BASE COLLAR WITH RIVETS (y = 0.112 -> 0.228)
  // =========================================================================
  var bronzeGeos = [];
  // Lower flared bronze skirt sitting cleanly on the stepped limestone plinth
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.172, 0.188, 0.034, 8), 0, 0.130, 0, 0, OCT_ROT, 0));
  // Main riveted bronze octagonal band
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.168, 0.172, 0.072, 8), 0, 0.180, 0, 0, OCT_ROT, 0));
  // Upper bronze lip bevel
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.156, 0.168, 0.020, 8), 0, 0.224, 0, 0, OCT_ROT, 0));

  var bronzeCollarMesh = new THREE.Mesh(mergeGeos(bronzeGeos), bronzeMat);
  bronzeCollarMesh.name = 'dark_bronze_base_collar';
  root.add(bronzeCollarMesh);

  // =========================================================================
  // 4. TAPERED CARVED CREAM LIMESTONE OCTAGONAL PILLAR + VERTICAL GROOVES
  // =========================================================================
  var shaftGeos = [];
  // Main tapered 8-sided limestone shaft (y = 0.228 -> 0.690)
  shaftGeos.push(xformGeo(new THREE.CylinderGeometry(0.128, 0.158, 0.464, 8), 0, 0.458, 0, 0, OCT_ROT, 0));
  // Carved octagonal neck astragal & cornice flare below the copper dome (y = 0.686 -> 0.742)
  shaftGeos.push(xformGeo(new THREE.CylinderGeometry(0.146, 0.128, 0.032, 8), 0, 0.702, 0, 0, OCT_ROT, 0));
  shaftGeos.push(xformGeo(new THREE.CylinderGeometry(0.152, 0.146, 0.026, 8), 0, 0.729, 0, 0, OCT_ROT, 0));

  var shaftMesh = new THREE.Mesh(mergeGeos(shaftGeos), limestoneMat);
  shaftMesh.name = 'limestone_tapered_octagonal_pillar';
  root.add(shaftMesh);

  // Subtle carved vertical grooves centered on each of the 8 octagonal shaft faces
  // Modeled as recessed/chamfered vertical flutes following the exact taper angle of the pillar
  var grooveGeos = [];
  var shaftTilt = Math.atan2((0.158 - 0.128) * Math.cos(Math.PI / 8), 0.464); // exact face taper angle
  var midFlatR = ((0.158 + 0.128) * 0.5) * Math.cos(Math.PI / 8); // apothem at mid-shaft
  for (var gi = 0; gi < 8; gi++) {
    var gang = (gi / 8) * Math.PI * 2;
    var ca = Math.cos(gang), sa = Math.sin(gang);
    // Subtle raised-lip carved channel framing a vertical shadow groove on each face
    var gBar = new THREE.CylinderGeometry(0.0085, 0.0095, 0.365, 8);
    // Position flush into the tapered octagonal face so it reads as a crisp architectural vertical flute
    xformGeo(gBar, 0, 0, 0, -shaftTilt, 0, 0, 1.15, 1.0, 0.45);
    xformGeo(gBar, ca * (midFlatR - 0.001), 0.456, sa * (midFlatR - 0.001), 0, -gang + Math.PI / 2, 0);
    grooveGeos.push(gBar);

    // Small carved diamond stop at top & bottom of each vertical groove
    var capTop = new THREE.SphereGeometry(0.0085, 8, 6);
    var capBot = new THREE.SphereGeometry(0.0095, 8, 6);
    var rTop = 0.132 * Math.cos(Math.PI / 8);
    var rBot = 0.154 * Math.cos(Math.PI / 8);
    grooveGeos.push(xformGeo(capTop, ca * rTop, 0.638, sa * rTop, 0, 0, 0, 1.0, 0.7, 1.0));
    grooveGeos.push(xformGeo(capBot, ca * rBot, 0.274, sa * rBot, 0, 0, 0, 1.0, 0.7, 1.0));
  }
  var grooveMesh = new THREE.Mesh(mergeGeos(grooveGeos), limestoneGrooveMat);
  grooveMesh.name = 'limestone_vertical_flute_grooves';
  root.add(grooveMesh);

  // =========================================================================
  // 5. OXIDIZED VERDIGRIS-COPPER DOMED CAP RING (y = 0.738 -> 0.878)
  // =========================================================================
  var copperGeos = [];
  // Overhanging verdigris-copper collar ring skirt
  copperGeos.push(xformGeo(new THREE.TorusGeometry(0.146, 0.017, 12, segRound), 0, 0.752, 0, Math.PI / 2, 0, 0));
  // Stepped verdigris-copper base ring of the dome
  copperGeos.push(xformGeo(new THREE.CylinderGeometry(0.138, 0.148, 0.024, segRound), 0, 0.770, 0));
  // Smooth oxidized copper dome cap
  copperGeos.push(xformGeo(new THREE.SphereGeometry(0.138, segRound, 14), 0, 0.778, 0, 0, 0, 0, 1.0, 0.72, 1.0));
  // 8 subtle standing-seam copper ribs running up the dome
  for (var cr = 0; cr < 8; cr++) {
    var cang = (cr / 8) * Math.PI * 2 + OCT_ROT;
    var rib = new THREE.TorusGeometry(0.136, 0.0048, 6, 16, Math.PI * 0.46);
    // Align rib from rim up to apex
    copperGeos.push(xformGeo(rib, 0, 0.778, 0, 0, cang, 0, 1.0, 0.73, 1.0));
  }

  var copperDomeMesh = new THREE.Mesh(mergeGeos(copperGeos), verdigrisMat);
  copperDomeMesh.name = 'verdigris_copper_domed_cap';
  root.add(copperDomeMesh);

  // =========================================================================
  // 6. WARM BRUSHED BRASS TRIM RINGS, FINIAL KNOB & INSTANCED RIVETS
  // =========================================================================
  var brassGeos = [];
  // Thin brass accent ring at top of bronze base collar
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.151, 0.0065, 8, segRound), 0, 0.236, 0, Math.PI / 2, 0, 0));
  // Thin brass neck ring under the verdigris dome cap
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.146, 0.0060, 8, segRound), 0, 0.735, 0, Math.PI / 2, 0, 0));
  // Brass finial base collar + turned neck + plump finial orb + acorn tip (crowns at y = 0.950m)
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.044, 0.056, 0.016, 20), 0, 0.876, 0));
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.020, 0.032, 0.020, 18), 0, 0.892, 0));
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.030, 18, 14), 0, 0.916, 0, 0, 0, 0, 1.0, 0.96, 1.0));
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.011, 12, 10), 0, 0.944, 0, 0, 0, 0, 1.0, 0.72, 1.0));

  var brassMesh = new THREE.Mesh(mergeGeos(brassGeos), brassMat);
  brassMesh.name = 'brass_finial_and_rings';
  root.add(brassMesh);

  // Instanced brass rivets: 8 larger rivets on dark bronze base collar + 8 tiny rivets on verdigris cap skirt
  var rivetMatrices = [];
  var rDummy = new THREE.Object3D();
  var bronzeFlatR = 0.170 * Math.cos(Math.PI / 8);
  for (var rv = 0; rv < 8; rv++) {
    var rang = (rv / 8) * Math.PI * 2;
    // Lower bronze collar rivet (centered on each octagonal face)
    rDummy.position.set(Math.cos(rang) * (bronzeFlatR + 0.003), 0.180, Math.sin(rang) * (bronzeFlatR + 0.003));
    rDummy.scale.setScalar(1.0);
    rDummy.updateMatrix();
    rivetMatrices.push(rDummy.matrix.clone());

    // Upper verdigris cap skirt rivet
    rDummy.position.set(Math.cos(rang) * 0.160, 0.752, Math.sin(rang) * 0.160);
    rDummy.scale.setScalar(0.75);
    rDummy.updateMatrix();
    rivetMatrices.push(rDummy.matrix.clone());
  }

  var rivetInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0075, 10, 8), brassMat, rivetMatrices.length);
  rivetInst.name = 'bollard_brass_rivets_instanced';
  for (var ri = 0; ri < rivetMatrices.length; ri++) {
    rivetInst.setMatrixAt(ri, rivetMatrices[ri]);
  }
  rivetInst.instanceMatrix.needsUpdate = true;
  root.add(rivetInst);

  // Apply requested uniform scale
  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  // =========================================================================
  // 7. COMPILE, SELF-HEAL & RETURN
  // =========================================================================
  root.userData.spec = {
    assetName: 'SAO_Floor43_Plaza_Stone_Bollard',
    dimensionsMeters: { width: 0.42, height: 0.95, depth: 0.42 },
    instancingReady: true,
    finish: finish,
    detail: detail,
    seed: seed
  };

  var compiled = K.compileAndHealAsset(root);
  return compiled.root;
};
