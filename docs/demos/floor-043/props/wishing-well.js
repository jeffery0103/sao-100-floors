import * as _THREE_REF from './lite-three.js';
import { StudioKernel as _SharedKernel } from './studio-kernel.js';
/**
 * SAO Floor 43 — European Town Square Stone Wishing Well (~1.96m W x 2.81m H x 1.59m D)
 * Standalone Three.js 3D Procedural Asset Factory (zero external asset dependencies).
 *
 * Usage (ES Module):
 *   import * as THREE from 'three';
 *   import { createWishingWellAsset } from './sao_wishing_well_floor43.js';
 *   const well = createWishingWellAsset({ THREE, finish: 'weathered', detail: 'medium', scale: 1 });
 *   scene.add(well);
 *
 * Usage (Global THREE / StudioKernel):
 *   const well = createWishingWellAsset({ finish: 'weathered', detail: 'medium' });
 */

function _createFallbackBeveledBox(THREE, w, h, d, bevel) {
  var b = Math.min(bevel !== undefined ? bevel : 0.008, Math.min(w, h, d) * 0.22);
  if (typeof THREE.Shape === 'function' && typeof THREE.ExtrudeGeometry === 'function') {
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
      bevelSegments: 2,
      curveSegments: 4
    });
    geo.center();
    return geo;
  }
  return new THREE.BoxGeometry(w, h, d);
}

function _createFallbackPBR(THREE, spec) {
  var rough = Array.isArray(spec.roughRange)
    ? (spec.roughRange[0] + spec.roughRange[1]) * 0.5
    : (spec.roughness !== undefined ? spec.roughness : 0.65);
  return {
    material: new THREE.MeshStandardMaterial({
      color: spec.baseHex !== undefined ? spec.baseHex : 0xffffff,
      roughness: rough,
      metalness: spec.metalness !== undefined ? spec.metalness : 0.0
    })
  };
}

export function createWishingWellAsset(options) {
  options = options || {};
  var THREE = options.THREE || _THREE_REF;
  if (!THREE) {
    throw new Error('createWishingWellAsset: pass { THREE } or load THREE globally.');
  }
  var K = options.StudioKernel || _SharedKernel;

  var finish = options.finish || 'weathered';
  var detail = options.detail || 'medium';
  var seed = options.seed !== undefined ? options.seed : 4304;
  var scale = options.scale !== undefined ? options.scale : 1.0;

  var root = new THREE.Group();
  root.name = 'SAO_Floor43_Stone_Wishing_Well';

  var texSize = detail === 'low' ? 256 : 512;
  var wLevel = finish === 'pristine' ? 0.14 : (finish === 'aged' ? 0.68 : 0.36);

  // =========================================================================
  // 1. CALIBRATED SAO FLOOR 43 PBR MATERIALS
  // =========================================================================
  function makePBR(name, spec, wearMul, seedOff, rep, normalStr, sz) {
    var m = K.createFastWeatheredPBR(spec, {
      size: sz || texSize,
      wearAmount: wLevel * (wearMul !== undefined ? wearMul : 1.0),
      seed: seed + seedOff,
      repeat: rep || 2,
      cacheKey: 'well_' + name + '_' + finish + '_' + (sz || texSize)
    }).material;
    m.name = name;
    if (m.normalScale && normalStr !== undefined) m.normalScale.set(normalStr, normalStr);
    return m;
  }

  // Sun-warmed cream limestone masonry (#EAD1AD)
  var limestoneMat = makePBR('warm_cream_limestone', {
    baseHex: 0xead1ad, darkHex: 0xc2a57e, edgeHex: 0xf7e7ce, grimeHex: 0x99876d,
    metalness: 0.0, roughRange: [0.66, 0.88], grainType: 'stone'
  }, 0.90, 1, 2, 0.44);

  // Recessed warm stone mortar & shaded inner well wall
  var mortarMat = makePBR('limestone_mortar_core', {
    baseHex: 0xc8ae89, darkHex: 0x9c8463, edgeHex: 0xdec7a4, grimeHex: 0x7c6e5b,
    metalness: 0.0, roughRange: [0.76, 0.92], grainType: 'stone'
  }, 1.0, 2, 3, 0.40);

  // Calm dark teal well water disk (#1F6662)
  var waterMat = makePBR('calm_dark_teal_water', {
    baseHex: 0x1e635f, darkHex: 0x0f3b3a, edgeHex: 0x459e96, grimeHex: 0x164a47,
    metalness: 0.08, roughRange: [0.08, 0.18], grainType: 'stone'
  }, 0.15, 3, 2, 0.10, 256);

  // Dark chestnut carved timber posts & roof framing (#5E3522)
  var chestnutMat = makePBR('dark_chestnut_timber', {
    baseHex: 0x5e3522, darkHex: 0x3b1e12, edgeHex: 0x8a563b, grimeHex: 0x321c12,
    metalness: 0.0, roughRange: [0.54, 0.78], grainType: 'wood'
  }, 0.75, 4, 2, 0.38);

  // Slightly lighter warm oak/chestnut for windlass drum & bucket staves
  var bucketWoodMat = makePBR('warm_bucket_timber', {
    baseHex: 0x7a482c, darkHex: 0x4d2a17, edgeHex: 0xa66e49, grimeHex: 0x3d2214,
    metalness: 0.0, roughRange: [0.52, 0.74], grainType: 'wood'
  }, 0.65, 5, 2, 0.34);

  // Aged verdigris oxidized copper roof shingles (#51AFA1)
  var verdigrisMat = makePBR('aged_verdigris_shingles', {
    baseHex: 0x51afa1, darkHex: 0x2f6e64, edgeHex: 0x88d4c8, grimeHex: 0x3d4d48,
    metalness: 0.44, roughRange: [0.42, 0.66], grainType: 'patina'
  }, 0.95, 6, 2, 0.34);

  // Warm brushed brass bands, ridge cap & finial (#ECAF62)
  var brassMat = makePBR('warm_brushed_brass', {
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfae0ad, grimeHex: 0x6e4e26,
    metalness: 0.88, roughRange: [0.22, 0.40], grainType: 'brushed'
  }, 0.60, 7, 2, 0.22);

  // Dark wrought iron bucket hoops & crank shaft (#34302E)
  var ironMat = makePBR('wrought_iron_hardware', {
    baseHex: 0x363230, darkHex: 0x1e1b1a, edgeHex: 0x615a57, grimeHex: 0x262423,
    metalness: 0.84, roughRange: [0.38, 0.58], grainType: 'cast'
  }, 0.80, 8, 2, 0.30);

  // Thick woven hemp rope (#C7A879)
  var ropeMat = makePBR('woven_hemp_rope', {
    baseHex: 0xc9aa7a, darkHex: 0x917349, edgeHex: 0xe6cfa8, grimeHex: 0x735c3d,
    metalness: 0.0, roughRange: [0.78, 0.94], grainType: 'fabric'
  }, 0.50, 9, 4, 0.45, 256);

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

  // Deterministic pseudo-random for organic handcrafted stone block variation
  var rngState = seed * 1664525 + 1013904223;
  function rand() {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  }

  var segCirc = detail === 'low' ? 20 : (detail === 'high' ? 36 : 28);

  // =========================================================================
  // 2. CIRCULAR STACKED WARM LIMESTONE MASONRY WALL (~0.85m high) + WATER DISK
  // =========================================================================
  var wellBaseGeos = [];
  var stoneBlockGeos = [];

  // Grounded circular limestone base apron resting flat on y = 0 (isFoot: true)
  wellBaseGeos.push(xformGeo(new THREE.CylinderGeometry(0.76, 0.79, 0.085, segCirc), 0, 0.0425, 0));
  // Subtle recessed inner floor + continuous mortar core cylinder so masonry is 100% watertight
  wellBaseGeos.push(xformGeo(new THREE.CylinderGeometry(0.625, 0.645, 0.64, segCirc), 0, 0.395, 0));
  var mortarCoreMesh = new THREE.Mesh(mergeGeos(wellBaseGeos), mortarMat);
  mortarCoreMesh.name = 'well_limestone_plinth_and_mortar';
  mortarCoreMesh.userData.isFoot = true;
  root.add(mortarCoreMesh);

  // 4 Staggered Courses of Hand-Carved Warm Limestone Masonry Blocks (y = 0.08 -> 0.78m)
  var courses = 4;
  var courseH = 0.172;
  var blocksPerCourse = 14;
  for (var c = 0; c < courses; c++) {
    var cy = 0.082 + (c + 0.5) * courseH;
    var angOff = (c % 2) * (Math.PI / blocksPerCourse);
    for (var b = 0; b < blocksPerCourse; b++) {
      var ang = (b / blocksPerCourse) * Math.PI * 2 + angOff;
      var jitterR = (rand() - 0.5) * 0.016;
      var jitterH = (rand() - 0.5) * 0.008;
      var rMid = 0.605 + jitterR;
      var blkW = 0.258 + (rand() - 0.5) * 0.012;
      var blkD = 0.185 + (rand() - 0.5) * 0.014;
      var blk = K.createBeveledBoxGeometry(blkW, courseH - 0.006 + jitterH, blkD, 0.014, 1);
      stoneBlockGeos.push(xformGeo(blk, Math.cos(ang) * rMid, cy, Math.sin(ang) * rMid, 0, -ang + Math.PI / 2, 0));
    }
  }

  // Carved Overhanging Circular Limestone Coping Rim Cap (top at y = 0.855m)
  var copingCount = 14;
  for (var cp = 0; cp < copingCount; cp++) {
    var cang = (cp / copingCount) * Math.PI * 2;
    var capBlk = K.createBeveledBoxGeometry(0.302, 0.082, 0.245, 0.012, 1);
    stoneBlockGeos.push(xformGeo(capBlk, Math.cos(cang) * 0.610, 0.814, Math.sin(cang) * 0.610, 0, -cang + Math.PI / 2, 0));
  }
  // Smooth continuous inner coping torus lip so inner rim reads crisp
  stoneBlockGeos.push(xformGeo(new THREE.TorusGeometry(0.495, 0.036, 10, segCirc), 0, 0.816, 0, Math.PI / 2, 0, 0));

  // Two integral carved stone pier pedestals flanking the well wall at x = ±0.66m to seat the timber posts
  for (var sp = -1; sp <= 1; sp += 2) {
    var pier = K.createBeveledBoxGeometry(0.24, 0.84, 0.26, 0.012, 1);
    stoneBlockGeos.push(xformGeo(pier, sp * 0.665, 0.422, 0, 0, 0, 0));
  }

  var masonryMesh = new THREE.Mesh(mergeGeos(stoneBlockGeos), limestoneMat);
  masonryMesh.name = 'well_stacked_limestone_masonry';
  root.add(masonryMesh);

  // Calm Dark Teal Water Disk Inside the Well (y = 0.72m, clearly visible from 25-deg 3/4 view)
  var waterGeos = [];
  waterGeos.push(xformGeo(new THREE.CylinderGeometry(0.515, 0.515, 0.044, segCirc), 0, 0.733, 0));
  // Subtle calm ripple rings
  waterGeos.push(xformGeo(new THREE.TorusGeometry(0.18, 0.005, 8, 24), -0.06, 0.757, 0.05, Math.PI / 2, 0, 0));
  waterGeos.push(xformGeo(new THREE.TorusGeometry(0.31, 0.004, 8, 28), -0.06, 0.756, 0.05, Math.PI / 2, 0, 0));
  var waterMesh = new THREE.Mesh(mergeGeos(waterGeos), waterMat);
  waterMesh.name = 'well_calm_dark_teal_water';
  root.add(waterMesh);

  // =========================================================================
  // 3. TWO STURDY CHESTNUT TIMBER POSTS & PITCHED ROOF STRUCTURE
  // =========================================================================
  var timberGeos = [];
  var brassGeos = [];
  var ironGeos = [];

  var POST_X = 0.665;
  var POST_BASE_Y = 0.835;
  var POST_TOP_Y = 1.98;
  var POST_H = POST_TOP_Y - POST_BASE_Y;

  for (var side = -1; side <= 1; side += 2) {
    var px = side * POST_X;

    // Sturdy carved square chestnut timber post (0.145m x 0.145m)
    timberGeos.push(xformGeo(
      K.createBeveledBoxGeometry(0.145, POST_H, 0.145, 0.010, 1),
      px, POST_BASE_Y + POST_H * 0.5, 0
    ));

    // Carved decorative waist collar block near top of post
    timberGeos.push(xformGeo(
      K.createBeveledBoxGeometry(0.175, 0.065, 0.175, 0.008, 1),
      px, POST_TOP_Y - 0.06, 0
    ));

    // Angled chestnut knee braces supporting the horizontal roof tie-beam
    timberGeos.push(xformGeo(
      K.createBeveledBoxGeometry(0.085, 0.42, 0.085, 0.008, 1),
      px - side * 0.16, POST_TOP_Y - 0.16, 0, 0, 0, side * 0.78
    ));

    // Front/back eaves corbel brackets supporting the pitched roof rafters
    for (var ez = -1; ez <= 1; ez += 2) {
      timberGeos.push(xformGeo(
        K.createBeveledBoxGeometry(0.095, 0.28, 0.095, 0.008, 1),
        px, POST_TOP_Y - 0.14, ez * 0.14, ez * 0.65, 0, 0
      ));
    }

    // Riveted warm brushed brass base collar anchoring each timber post to the stone pier
    brassGeos.push(xformGeo(
      K.createBeveledBoxGeometry(0.172, 0.072, 0.172, 0.006, 1),
      px, POST_BASE_Y + 0.041, 0
    ));
    // Rivets on front, back, and outer faces of post base collar
    pushRivet(px - 0.042, POST_BASE_Y + 0.036,  0.089, 1.0);
    pushRivet(px + 0.042, POST_BASE_Y + 0.036,  0.089, 1.0);
    pushRivet(px - 0.042, POST_BASE_Y + 0.036, -0.089, 1.0);
    pushRivet(px + 0.042, POST_BASE_Y + 0.036, -0.089, 1.0);
    pushRivet(px + side * 0.089, POST_BASE_Y + 0.036, -0.042, 1.0);
    pushRivet(px + side * 0.089, POST_BASE_Y + 0.036,  0.042, 1.0);

    // Upper brass reinforcement strap at roof beam junction
    brassGeos.push(xformGeo(
      K.createBeveledBoxGeometry(0.166, 0.052, 0.166, 0.005, 1),
      px, POST_TOP_Y - 0.14, 0
    ));
    pushRivet(px, POST_TOP_Y - 0.14,  0.086, 0.9);
    pushRivet(px, POST_TOP_Y - 0.14, -0.086, 0.9);
  }

  // Horizontal chestnut tie-beam + front & back eaves purlins + central ridge beam
  var ROOF_W = 1.82; // ~1.9m total width
  var EAVE_Y = 1.98;
  var RIDGE_Y = 2.62;
  var HALF_SPAN_Z = 0.72; // Roof spans z = -0.72 to +0.72 (depth ~1.44m)
  var ROOF_PITCH = Math.atan2(RIDGE_Y - EAVE_Y, HALF_SPAN_Z); // ~43 deg steep charming European pitch
  var SLOPE_LEN = Math.hypot(RIDGE_Y - EAVE_Y, HALF_SPAN_Z) + 0.08;

  timberGeos.push(xformGeo(K.createBeveledBoxGeometry(1.56, 0.115, 0.135, 0.008, 1), 0, EAVE_Y + 0.03, 0));
  timberGeos.push(xformGeo(K.createBeveledBoxGeometry(ROOF_W - 0.06, 0.085, 0.085, 0.007, 1), 0, EAVE_Y - 0.02,  HALF_SPAN_Z - 0.08));
  timberGeos.push(xformGeo(K.createBeveledBoxGeometry(ROOF_W - 0.06, 0.085, 0.085, 0.007, 1), 0, EAVE_Y - 0.02, -HALF_SPAN_Z + 0.08));
  timberGeos.push(xformGeo(K.createBeveledBoxGeometry(ROOF_W - 0.02, 0.100, 0.100, 0.008, 1), 0, RIDGE_Y - 0.02, 0));

  // Gable triangle king-posts & pitched rafters on left & right ends
  for (var gx = -1; gx <= 1; gx += 2) {
    var xGable = gx * POST_X;
    // Vertical king-post rising from tie-beam to ridge
    timberGeos.push(xformGeo(
      K.createBeveledBoxGeometry(0.095, RIDGE_Y - EAVE_Y, 0.095, 0.007, 1),
      xGable, (EAVE_Y + RIDGE_Y) * 0.5, 0
    ));
    // Pitched gable rafters + overhanging fascia bargeboards at x = ±0.88m
    for (var rSide = -1; rSide <= 1; rSide += 2) {
      var midZ = rSide * (HALF_SPAN_Z * 0.5);
      var midY = (EAVE_Y + RIDGE_Y) * 0.5;
      // Structural rafter at post plane
      timberGeos.push(xformGeo(
        K.createBeveledBoxGeometry(0.085, 0.095, SLOPE_LEN, 0.007, 1),
        xGable, midY - 0.02, midZ, rSide * ROOF_PITCH, 0, 0
      ));
      // Outer gable bargeboard trim
      timberGeos.push(xformGeo(
        K.createBeveledBoxGeometry(0.048, 0.115, SLOPE_LEN + 0.02, 0.006, 1),
        gx * (ROOF_W * 0.5 - 0.03), midY, midZ, rSide * ROOF_PITCH, 0, 0
      ));
    }
  }

  // Timber roof deck backing panels under the verdigris-copper shingles (watertight underside)
  for (var rs = -1; rs <= 1; rs += 2) {
    var midZ = rs * (HALF_SPAN_Z * 0.5);
    var midY = (EAVE_Y + RIDGE_Y) * 0.5 + 0.025;
    timberGeos.push(xformGeo(
      K.createBeveledBoxGeometry(ROOF_W - 0.04, 0.042, SLOPE_LEN, 0.005, 1),
      0, midY, midZ, rs * ROOF_PITCH, 0, 0
    ));
  }

  var timberMesh = new THREE.Mesh(mergeGeos(timberGeos), chestnutMat);
  timberMesh.name = 'well_chestnut_timber_frame';
  root.add(timberMesh);

  // =========================================================================
  // 4. PITCHED VERDIGRIS-COPPER SHINGLE ROOF (#51AFA1) + BRASS RIDGE FINIAL
  // =========================================================================
  var shingleGeos = [];
  var shingleRows = 5;
  var shingleCols = 8;
  var shW = (ROOF_W - 0.02) / shingleCols;
  var rowStep = (SLOPE_LEN - 0.04) / shingleRows;

  for (var rs = -1; rs <= 1; rs += 2) {
    var nx = 0, ny = Math.cos(ROOF_PITCH), nz = rs * Math.sin(ROOF_PITCH);
    for (var row = 0; row < shingleRows; row++) {
      // Distance down from ridge (0 = ridge, 1 = eave)
      var t = (row + 0.5) / shingleRows;
      var distFromRidge = t * (SLOPE_LEN - 0.04);
      var sy = RIDGE_Y + 0.042 - distFromRidge * Math.sin(ROOF_PITCH) + ny * 0.018;
      var sz = rs * (distFromRidge * Math.cos(ROOF_PITCH)) + nz * 0.018;
      // Slight upward lift on lower lip of each overlapping shingle row
      var rowPitch = rs * (ROOF_PITCH - 0.045);

      var roofSpan = ROOF_W - 0.02;
      if (row % 2 === 0) {
        for (var col = 0; col < shingleCols; col++) {
          var sx = -roofSpan * 0.5 + (col + 0.5) * shW;
          var sh = K.createBeveledBoxGeometry(shW - 0.006, 0.024, rowStep + 0.028, 0.004, 1);
          shingleGeos.push(xformGeo(sh, sx, sy, sz, rowPitch, 0, 0));
        }
      } else {
        // Half shingles at left & right edges + full staggered shingles in middle
        var halfW = shW * 0.5;
        shingleGeos.push(xformGeo(K.createBeveledBoxGeometry(halfW - 0.005, 0.024, rowStep + 0.028, 0.004, 1), -roofSpan * 0.5 + halfW * 0.5, sy, sz, rowPitch, 0, 0));
        shingleGeos.push(xformGeo(K.createBeveledBoxGeometry(halfW - 0.005, 0.024, rowStep + 0.028, 0.004, 1),  roofSpan * 0.5 - halfW * 0.5, sy, sz, rowPitch, 0, 0));
        for (var col = 0; col < shingleCols - 1; col++) {
          var sx = -roofSpan * 0.5 + (col + 1.0) * shW;
          var sh = K.createBeveledBoxGeometry(shW - 0.006, 0.024, rowStep + 0.028, 0.004, 1);
          shingleGeos.push(xformGeo(sh, sx, sy, sz, rowPitch, 0, 0));
        }
      }
    }
  }

  var roofShinglesMesh = new THREE.Mesh(mergeGeos(shingleGeos), verdigrisMat);
  roofShinglesMesh.name = 'well_verdigris_copper_shingle_roof';
  root.add(roofShinglesMesh);

  // Warm Brushed Brass Ridge Cap Beam & Decorative Central Finial (crowns at ~2.80m)
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.042, 0.042, ROOF_W + 0.02, 14), 0, RIDGE_Y + 0.056, 0, 0, 0, Math.PI / 2));
  // Brass ridge end caps
  for (var rc = -1; rc <= 1; rc += 2) {
    brassGeos.push(xformGeo(new THREE.SphereGeometry(0.044, 12, 10), rc * (ROOF_W * 0.5 + 0.01), RIDGE_Y + 0.056, 0));
  }
  // Ornate central brass finial rising cleanly to y = 2.81m
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.036, 0.052, 0.028, 16), 0, RIDGE_Y + 0.095, 0));
  brassGeos.push(xformGeo(new THREE.SphereGeometry(0.034, 16, 12), 0, RIDGE_Y + 0.130, 0));
  brassGeos.push(xformGeo(new THREE.CylinderGeometry(0.006, 0.016, 0.042, 12), 0, RIDGE_Y + 0.172, 0));

  // =========================================================================
  // 5. BRASS-BANDED WOODEN HAND-CRANK ROLLER WINDLASS + THICK CLEAN ROPE
  // =========================================================================
  var WINDLASS_Y = 1.54;
  var drumW = 1.10;
  var drumR = 0.082;

  var windlassWoodGeos = [];
  // Wooden windlass roller drum
  windlassWoodGeos.push(xformGeo(new THREE.CylinderGeometry(drumR, drumR, drumW, 20), 0, WINDLASS_Y, 0, 0, 0, Math.PI / 2));
  // Wooden crank handle grip on the right (+X)
  windlassWoodGeos.push(xformGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 12), POST_X + 0.255, WINDLASS_Y + 0.18, 0.08, 0, 0, Math.PI / 2));

  var windlassWoodMesh = new THREE.Mesh(mergeGeos(windlassWoodGeos), bucketWoodMat);
  windlassWoodMesh.name = 'windlass_wooden_roller_and_grip';
  root.add(windlassWoodMesh);

  // Brass end bands & journal bearings on the windlass roller
  for (var bs = -1; bs <= 1; bs += 2) {
    brassGeos.push(xformGeo(new THREE.CylinderGeometry(drumR + 0.007, drumR + 0.007, 0.068, 22), bs * (drumW * 0.5 - 0.045), WINDLASS_Y, 0, 0, 0, Math.PI / 2));
    // Brass bearing plate mounted on inner face of each timber post
    brassGeos.push(xformGeo(K.createBeveledBoxGeometry(0.026, 0.12, 0.12, 0.004, 1), bs * (POST_X - 0.072), WINDLASS_Y, 0));
    // Rivets around brass windlass bands
    for (var br = 0; br < 6; br++) {
      var bang = (br / 6) * Math.PI * 2;
      pushRivet(bs * (drumW * 0.5 - 0.045), WINDLASS_Y + Math.cos(bang) * (drumR + 0.008), Math.sin(bang) * (drumR + 0.008), 0.72);
    }
  }

  // Thick wrought-iron axle shaft + S-shaped hand-crank arm on the right side (+X)
  ironGeos.push(xformGeo(new THREE.CylinderGeometry(0.022, 0.022, POST_X * 2 + 0.28, 14), 0.06, WINDLASS_Y, 0, 0, 0, Math.PI / 2));
  var crankArmPts = [
    [POST_X + 0.17, WINDLASS_Y,        0.00],
    [POST_X + 0.17, WINDLASS_Y + 0.10, 0.04],
    [POST_X + 0.18, WINDLASS_Y + 0.18, 0.08],
    [POST_X + 0.22, WINDLASS_Y + 0.18, 0.08]
  ];
  ironGeos.push(makeTube(crankArmPts, 0.016, 14, 8));
  // Left axle cap nut
  ironGeos.push(xformGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.028, 8), -(POST_X + 0.09), WINDLASS_Y, 0, 0, 0, Math.PI / 2));

  // Thick Clean Rope: 8 coiled wraps around the windlass + taut vertical drop to the bucket handle
  var ropeGeos = [];
  for (var rw = -3; rw <= 4; rw++) {
    ropeGeos.push(xformGeo(
      new THREE.TorusGeometry(drumR + 0.011, 0.014, 10, 24),
      rw * 0.026, WINDLASS_Y, 0, 0, Math.PI / 2, 0
    ));
  }
  // Bucket location on front-right stone rim: x = 0.16, y_base = 0.850, z = 0.57
  var BUCKET_X = 0.16, BUCKET_Z = 0.57, BUCKET_Y = 0.848;
  var ropeDropPts = [
    [0.095, WINDLASS_Y - 0.01, drumR + 0.012],
    [0.115, 1.40,              0.24],
    [0.145, 1.32,              0.44],
    [BUCKET_X, BUCKET_Y + 0.37, BUCKET_Z]
  ];
  ropeGeos.push(makeTube(ropeDropPts, 0.0135, 18, 10));
  // Thick rope knot collar around the bucket bail apex
  ropeGeos.push(xformGeo(new THREE.SphereGeometry(0.022, 10, 8), BUCKET_X, BUCKET_Y + 0.37, BUCKET_Z));

  var ropeMesh = new THREE.Mesh(mergeGeos(ropeGeos), ropeMat);
  ropeMesh.name = 'well_thick_hemp_rope';
  root.add(ropeMesh);

  // =========================================================================
  // 6. WOODEN WATER BUCKET BOUND WITH IRON HOOPS RESTING UPRIGHT ON STONE RIM
  // =========================================================================
  var bucketGroup = new THREE.Group();
  bucketGroup.name = 'wooden_water_bucket';
  bucketGroup.position.set(BUCKET_X, BUCKET_Y, BUCKET_Z);
  root.add(bucketGroup);

  // Tapered wooden bucket body (0.26m tall, seated 4mm into coping rim at y = 0.855)
  var bWoodMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.105, 0.255, 16), bucketWoodMat);
  bWoodMesh.name = 'bucket_wooden_staves';
  bWoodMesh.position.y = 0.1275;
  bucketGroup.add(bWoodMesh);

  // Water surface inside bucket
  var bWaterMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.130, 0.126, 0.022, 16), waterMat);
  bWaterMesh.name = 'bucket_water_surface';
  bWaterMesh.position.y = 0.228;
  bucketGroup.add(bWaterMesh);

  // Two dark wrought-iron hoops + arched iron bail handle + ear lugs
  var bIronGeos = [];
  bIronGeos.push(xformGeo(new THREE.TorusGeometry(0.113, 0.0085, 8, 22), 0, 0.068, 0, Math.PI / 2, 0, 0));
  bIronGeos.push(xformGeo(new THREE.TorusGeometry(0.131, 0.0085, 8, 22), 0, 0.205, 0, Math.PI / 2, 0, 0));
  // Top wooden-rim iron lip band
  bIronGeos.push(xformGeo(new THREE.TorusGeometry(0.135, 0.006, 8, 22), 0, 0.252, 0, Math.PI / 2, 0, 0));
  // Side ear lugs
  bIronGeos.push(xformGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 10), -0.138, 0.242, 0, 0, 0, Math.PI / 2));
  bIronGeos.push(xformGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 10),  0.138, 0.242, 0, 0, 0, Math.PI / 2));
  // Upright arched iron bail handle reaching y = 0.37 to meet the rope knot
  var bailPts = [
    [-0.138, 0.242, 0],
    [-0.122, 0.330, 0],
    [ 0.000, 0.372, 0],
    [ 0.122, 0.330, 0],
    [ 0.138, 0.242, 0]
  ];
  bIronGeos.push(makeTube(bailPts, 0.0085, 16, 8));

  var bIronMesh = new THREE.Mesh(mergeGeos(bIronGeos), ironMat);
  bIronMesh.name = 'bucket_iron_hoops_and_bail';
  bucketGroup.add(bIronMesh);

  // Merge shared brass & iron structural parts
  var brassMesh = new THREE.Mesh(mergeGeos(brassGeos), brassMat);
  brassMesh.name = 'well_brass_bands_and_ridge_finial';
  root.add(brassMesh);

  var ironMesh = new THREE.Mesh(mergeGeos(ironGeos), ironMat);
  ironMesh.name = 'well_iron_windlass_crank';
  root.add(ironMesh);

  // Instanced warm brushed brass rivets
  if (rivetMatrices.length > 0) {
    var rivetInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0075, 8, 6), brassMat, rivetMatrices.length);
    rivetInst.name = 'well_brass_rivets_instanced';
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
  // 7. COMPILE, SELF-HEAL & RETURN
  // =========================================================================
  root.userData.spec = {
    assetName: 'SAO_Floor43_Stone_Wishing_Well',
    dimensionsMeters: { width: 1.92, height: 2.81, depth: 1.54 },
    wallHeightMeters: 0.85,
    finish: finish,
    detail: detail,
    seed: seed
  };

  var compiled = K.compileAndHealAsset(root);
  return compiled.root;
}

export default createWishingWellAsset;

