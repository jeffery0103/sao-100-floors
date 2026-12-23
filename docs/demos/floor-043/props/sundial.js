import * as _THREE_REF from './lite-three.js';
import { StudioKernel as _SharedKernel } from './studio-kernel.js';
/**
 * SAO Floor 43 — Ornate Plaza Brass Armillary Sphere Sundial Monument (~1.09m W x 1.71m H)
 * Standalone Three.js 3D Procedural Asset Factory (zero external asset dependencies).
 *
 * Usage (ES Module):
 *   import * as THREE from 'three';
 *   import { createArmillarySundialAsset } from './sao_armillary_sundial_floor43.js';
 *   const sundial = createArmillarySundialAsset({ THREE, finish: 'weathered', detail: 'medium', scale: 1 });
 *   scene.add(sundial);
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

export function createArmillarySundialAsset(options) {
  options = options || {};
  var THREE = options.THREE || _THREE_REF;
  if (!THREE) throw new Error('createArmillarySundialAsset: pass { THREE } or load THREE globally.');
  var K = options.StudioKernel || _SharedKernel;

  var finish = options.finish || 'weathered';
  var detail = options.detail || 'medium';
  var seed = options.seed !== undefined ? options.seed : 4305;
  var scale = options.scale !== undefined ? options.scale : 1.0;

  var root = new THREE.Group();
  root.name = 'SAO_Floor43_Armillary_Sundial_Monument';

  var texSize = detail === 'low' ? 256 : 512;
  var wLevel = finish === 'pristine' ? 0.14 : (finish === 'aged' ? 0.68 : 0.36);

  // =========================================================================
  // 1. CALIBRATED SAO FLOOR 43 PBR MATERIALS
  // =========================================================================
  function makePBR(name, spec, wearMul, seedOff, rep, normalStr) {
    var m = K.createFastWeatheredPBR(spec, {
      size: texSize,
      wearAmount: wLevel * (wearMul !== undefined ? wearMul : 1.0),
      seed: seed + seedOff,
      repeat: rep || 2,
      cacheKey: 'armillary_' + name + '_' + finish + '_' + texSize
    }).material;
    m.name = name;
    if (m.normalScale && normalStr !== undefined) m.normalScale.set(normalStr, normalStr);
    return m;
  }

  // Sun-warmed cream limestone plinth & fluted pedestal (#EAD1AD)
  var limestoneMat = makePBR('cream_limestone', {
    baseHex: 0xead1ad, darkHex: 0xc2a57e, edgeHex: 0xf7e7ce, grimeHex: 0x9e8b70,
    metalness: 0.0, roughRange: [0.64, 0.86], grainType: 'stone'
  }, 0.85, 1, 2, 0.42);

  // Shaded recessed cream limestone for architectural flutes
  var limestoneFluteMat = makePBR('cream_limestone_flutes', {
    baseHex: 0xd3b58b, darkHex: 0xa3865f, edgeHex: 0xe6cda6, grimeHex: 0x857054,
    metalness: 0.0, roughRange: [0.72, 0.90], grainType: 'stone'
  }, 1.0, 2, 2, 0.48);

  // Dark bronze base trim & cradle brackets (#4A3525)
  var bronzeMat = makePBR('dark_bronze_trim', {
    baseHex: 0x4c3625, darkHex: 0x2b1d13, edgeHex: 0x856343, grimeHex: 0x303b35,
    metalness: 0.84, roughRange: [0.34, 0.54], grainType: 'cast'
  }, 0.85, 3, 2, 0.30);

  // Warm brushed brass armillary rings, gnomon star arrow & rivets (#ECAF62)
  var brassMat = makePBR('warm_brushed_brass', {
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfae0ad, grimeHex: 0x6e4e26,
    metalness: 0.90, roughRange: [0.18, 0.36], grainType: 'brushed'
  }, 0.50, 4, 2, 0.20);

  // Aged verdigris oxidized copper accent bands (#51AFA1)
  var verdigrisMat = makePBR('aged_verdigris_copper', {
    baseHex: 0x51afa1, darkHex: 0x2f6e64, edgeHex: 0x88d4c8, grimeHex: 0x3d4d48,
    metalness: 0.48, roughRange: [0.40, 0.64], grainType: 'patina'
  }, 0.90, 5, 2, 0.32);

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

  var OCT_ROT = Math.PI / 8;
  var segRing = detail === 'low' ? 24 : (detail === 'high' ? 48 : 36);

  // =========================================================================
  // 2. STEPPED OCTAGONAL LIMESTONE PLINTH (~1.08m wide) & FLUTED PEDESTAL
  // =========================================================================
  var stoneGeos = [];
  var fluteGeos = [];
  var bronzeGeos = [];
  var brassGeos = [];
  var verdigrisGeos = [];

  // Bottom stepped octagonal limestone plinth resting flat on y = 0 (across-flats ~1.08m)
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.575, 0.590, 0.095, 8), 0, 0.0475, 0, 0, OCT_ROT, 0));
  // Second stepped octagonal plinth tier
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.455, 0.485, 0.090, 8), 0, 0.138, 0, 0, OCT_ROT, 0));
  // Chamfered plinth cap transition
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.320, 0.435, 0.055, 8), 0, 0.208, 0, 0, OCT_ROT, 0));

  // Dark bronze octagonal base trim collar wrapping lower pedestal base (y = 0.228 -> 0.315)
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.285, 0.312, 0.088, 8), 0, 0.272, 0, 0, OCT_ROT, 0));
  // Rivets on each of the 8 faces of the dark bronze base trim collar
  var bTrimApothem = 0.298 * Math.cos(Math.PI / 8);
  for (var br = 0; br < 8; br++) {
    var bang = (br / 8) * Math.PI * 2;
    pushRivet(Math.cos(bang) * (bTrimApothem + 0.004), 0.272, Math.sin(bang) * (bTrimApothem + 0.004), 1.1);
  }
  // Thin brushed brass molding ring above bronze trim
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.266, 0.011, 10, segRing), 0, 0.320, 0, Math.PI / 2, 0, 0));

  // Fluted Stone Pedestal Shaft (y = 0.315 -> 0.775)
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.222, 0.252, 0.460, 24), 0, 0.545, 0));
  // 12 crisp vertical recessed flutes around the tapered pedestal column
  var fluteTilt = Math.atan2(0.252 - 0.222, 0.460);
  var fluteMidR = 0.237;
  for (var fi = 0; fi < 12; fi++) {
    var fang = (fi / 12) * Math.PI * 2;
    var ca = Math.cos(fang), sa = Math.sin(fang);
    var flBar = new THREE.CylinderGeometry(0.015, 0.017, 0.370, 8);
    xformGeo(flBar, 0, 0, 0, -fluteTilt, 0, 0, 1.0, 1.0, 0.48);
    xformGeo(flBar, ca * (fluteMidR - 0.001), 0.545, sa * (fluteMidR - 0.001), 0, -fang + Math.PI / 2, 0);
    fluteGeos.push(flBar);
    // Rounded flute ends
    fluteGeos.push(xformGeo(new THREE.SphereGeometry(0.015, 8, 6), ca * 0.225, 0.730, sa * 0.225, 0, 0, 0, 1.0, 0.65, 1.0));
    fluteGeos.push(xformGeo(new THREE.SphereGeometry(0.017, 8, 6), ca * 0.249, 0.360, sa * 0.249, 0, 0, 0, 1.0, 0.65, 1.0));
  }

  // Carved Octagonal Limestone Capital & Cornice Cap (y = 0.770 -> 0.875)
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.275, 0.225, 0.045, 8), 0, 0.792, 0, 0, OCT_ROT, 0));
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.320, 0.285, 0.060, 8), 0, 0.842, 0, 0, OCT_ROT, 0));

  var stoneMesh = new THREE.Mesh(mergeGeos(stoneGeos), limestoneMat);
  stoneMesh.name = 'limestone_plinth_and_pedestal';
  stoneMesh.userData.isFoot = true;
  root.add(stoneMesh);

  var fluteMesh = new THREE.Mesh(mergeGeos(fluteGeos), limestoneFluteMat);
  fluteMesh.name = 'pedestal_vertical_flutes';
  root.add(fluteMesh);

  // =========================================================================
  // 3. ORNATE BRONZE & VERDIGRIS CRADLE SUPPORTING THE ARMILLARY SPHERE
  // =========================================================================
  var SPHERE_Y = 1.255;
  var HORIZ_R = 0.365;
  var MERID_R = 0.335;

  // Stepped dark bronze & oxidized verdigris pedestal crown cup (y = 0.870 -> 0.945)
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.185, 0.255, 0.046, 20), 0, 0.892, 0));
  verdigrisGeos.push(xformGeo(new THREE.TorusGeometry(0.205, 0.016, 10, segRing), 0, 0.895, 0, Math.PI / 2, 0, 0));
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.088, 0.135, 0.055, 18), 0, 0.935, 0));

  // 4 Sturdy Curved Dark-Bronze Cradle Arms sweeping from pedestal crown up to Horizon Ring
  for (var caIdx = 0; caIdx < 4; caIdx++) {
    var ang = (caIdx / 4) * Math.PI * 2 + Math.PI / 4;
    var cx = Math.cos(ang), cz = Math.sin(ang);
    var armPts = [
      [cx * 0.125, 0.905, cz * 0.125],
      [cx * 0.255, 0.945, cz * 0.255],
      [cx * 0.355, 1.075, cz * 0.355],
      [cx * HORIZ_R, SPHERE_Y - 0.012, cz * HORIZ_R]
    ];
    bronzeGeos.push(makeTube(armPts, 0.019, 18, 10));
    // Decorative brass cuff where cradle arm meets horizon ring
    brassGeos.push(xformGeo(new THREE.SphereGeometry(0.025, 12, 10), cx * HORIZ_R, SPHERE_Y - 0.012, cz * HORIZ_R));
  }

  // Central bronze vertical stem tying pedestal cup straight to bottom of outer meridian ring
  bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.026, 0.036, 0.065, 14), 0, 0.945, 0));

  // =========================================================================
  // 4. INTERLOCKING THICK SOLID BRUSHED BRASS ARMILLARY RINGS + VERDIGRIS BANDS
  // =========================================================================
  // 4A. Thick Solid Horizontal Horizon Ring (y = SPHERE_Y) with oxidized verdigris inlay
  brassGeos.push(xformGeo(new THREE.TorusGeometry(HORIZ_R, 0.022, 12, segRing), 0, SPHERE_Y, 0, Math.PI / 2, 0, 0, 1.0, 1.0, 0.72));
  verdigrisGeos.push(xformGeo(new THREE.TorusGeometry(HORIZ_R + 0.019, 0.0085, 8, segRing), 0, SPHERE_Y, 0, Math.PI / 2, 0, 0));
  // 12 brass rivets around the horizon ring outer rim
  for (var hr = 0; hr < 12; hr++) {
    var hang = (hr / 12) * Math.PI * 2;
    pushRivet(Math.cos(hang) * (HORIZ_R + 0.021), SPHERE_Y, Math.sin(hang) * (HORIZ_R + 0.021), 0.72);
  }

  // 4B. Thick Outer Meridian Ring (vertical in XY plane, R = 0.335)
  brassGeos.push(xformGeo(new THREE.TorusGeometry(MERID_R, 0.021, 12, segRing), 0, SPHERE_Y, 0, 0, 0, 0, 1.0, 1.0, 0.85));

  // 4C. Perpendicular Colure Ring (vertical in YZ plane, R = 0.292)
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.292, 0.018, 12, segRing), 0, SPHERE_Y, 0, 0, Math.PI / 2, 0, 1.0, 1.0, 0.85));

  // 4D. Tilted Equatorial Band (angled 42 deg perpendicular to polar gnomon axis, R = 0.305)
  var TILT = 0.73; // ~42 deg astronomical latitude tilt (pointing diagonally up-right in XY plane)
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.305, 0.020, 12, segRing), 0, SPHERE_Y, 0, Math.PI / 2, 0, TILT, 1.0, 1.0, 0.75));
  verdigrisGeos.push(xformGeo(new THREE.TorusGeometry(0.305, 0.011, 8, segRing), 0, SPHERE_Y, 0, Math.PI / 2, 0, TILT, 1.0, 1.0, 1.55));

  // 4E. Wide Ecliptic / Zodiac Band (angled ~24 deg off equator, R = 0.270) with verdigris twin trim
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.270, 0.022, 12, segRing), 0, SPHERE_Y, 0, Math.PI / 2 + 0.42, 0.20, TILT - 0.38, 1.0, 1.0, 0.65));
  verdigrisGeos.push(xformGeo(new THREE.TorusGeometry(0.270, 0.009, 8, segRing), 0, SPHERE_Y, 0, Math.PI / 2 + 0.42, 0.20, TILT - 0.38, 1.0, 1.0, 1.65));

  // 4F. Central Celestial Core Orb (Sun/Earth hub at sphere center)
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.056, 20, 14), 0, SPHERE_Y, 0));
  verdigrisGeos.push(xformGeo(new THREE.TorusGeometry(0.057, 0.010, 10, 24), 0, SPHERE_Y, 0, Math.PI / 2, 0, TILT));

  // Polar pivot bosses where gnomon shaft passes through Outer Meridian Ring
  var axX = Math.sin(TILT), axY = Math.cos(TILT);
  for (var ps = -1; ps <= 1; ps += 2) {
    verdigrisGeos.push(xformGeo(new THREE.SphereGeometry(0.028, 12, 10), ps * axX * MERID_R, SPHERE_Y + ps * axY * MERID_R, 0));
  }

  // =========================================================================
  // 5. POINTED STAR-SHAPED GNOMON ARROW ANGLED DIAGONALLY UPWARD (to ~1.70m)
  // =========================================================================
  // Build gnomon assembly in local Y-up space, then tilt by -TILT around Z so it points diagonally up-right (+X, +Y)!
  var gnomonBrassGeos = [];
  var gnomonVerdigrisGeos = [];

  // Thick solid brushed brass polar gnomon shaft (extends from y = -0.44 to +0.52 in local axis)
  gnomonBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.94, 14), 0, 0.04, 0));

  // Lower tail fletching vane (ornate sculpted arrow tail at local y = -0.40)
  gnomonBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.022, 0.014, 0.045, 12), 0, -0.36, 0));
  gnomonBrassGeos.push(xformGeo(K.createBeveledBoxGeometry(0.115, 0.095, 0.018, 0.004, 1), 0, -0.415, 0, 0, 0, Math.PI / 4));
  gnomonVerdigrisGeos.push(xformGeo(new THREE.SphereGeometry(0.018, 10, 8), 0, -0.415, 0));

  // Upper Pointed Star-Shaped Gnomon Arrowhead (local y = +0.40 -> +0.60, reaches world y ~ 1.70m!)
  var STAR_Y = 0.455;
  // Turned collar beneath star
  gnomonBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.026, 0.018, 0.036, 14), 0, STAR_Y - 0.048, 0));
  // 4-pointed sculpted compass star cross-blades + diagonal rays
  gnomonBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.004, 0.026, 0.165, 4), 0, STAR_Y + 0.068, 0)); // sharp main upper spear point
  gnomonBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.005, 0.022, 0.115, 4),  0.056, STAR_Y, 0, 0, 0, -Math.PI / 2)); // right star point
  gnomonBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.005, 0.022, 0.115, 4), -0.056, STAR_Y, 0, 0, 0,  Math.PI / 2)); // left star point
  gnomonBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.005, 0.020, 0.095, 4), 0, STAR_Y,  0.048,  Math.PI / 2, 0, 0)); // front star point
  gnomonBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.005, 0.020, 0.095, 4), 0, STAR_Y, -0.048, -Math.PI / 2, 0, 0)); // back star point
  // Central verdigris star hub gem
  gnomonVerdigrisGeos.push(xformGeo(new THREE.SphereGeometry(0.026, 14, 10), 0, STAR_Y, 0));

  // Transform gnomon geometries to sphere center tilted diagonally upward (-TILT around Z => points +X, +Y)
  for (var gi = 0; gi < gnomonBrassGeos.length; gi++) {
    brassGeos.push(xformGeo(gnomonBrassGeos[gi], 0, SPHERE_Y, 0, 0, 0, -TILT));
  }
  for (var gj = 0; gj < gnomonVerdigrisGeos.length; gj++) {
    verdigrisGeos.push(xformGeo(gnomonVerdigrisGeos[gj], 0, SPHERE_Y, 0, 0, 0, -TILT));
  }

  // Finalize merged metal meshes
  var bronzeMesh = new THREE.Mesh(mergeGeos(bronzeGeos), bronzeMat);
  bronzeMesh.name = 'armillary_dark_bronze_trim_and_cradle';
  root.add(bronzeMesh);

  var brassMesh = new THREE.Mesh(mergeGeos(brassGeos), brassMat);
  brassMesh.name = 'armillary_brushed_brass_rings_and_gnomon';
  root.add(brassMesh);

  var verdigrisMesh = new THREE.Mesh(mergeGeos(verdigrisGeos), verdigrisMat);
  verdigrisMesh.name = 'armillary_verdigris_accent_bands';
  root.add(verdigrisMesh);

  // Instanced warm brushed brass rivets
  if (rivetMatrices.length > 0) {
    var rivetInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.008, 8, 6), brassMat, rivetMatrices.length);
    rivetInst.name = 'armillary_brass_rivets_instanced';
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
    assetName: 'SAO_Floor43_Armillary_Sundial_Monument',
    dimensionsMeters: { width: 1.09, height: 1.70, depth: 1.09 },
    finish: finish,
    detail: detail,
    seed: seed
  };

  var compiled = K.compileAndHealAsset(root);
  return compiled.root;
}

export default createArmillarySundialAsset;
