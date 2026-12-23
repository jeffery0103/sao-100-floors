import * as THREE from './lite-three.js';
import { StudioKernel } from './studio-kernel.js';
const window = { THREE, StudioKernel };
// SAO Floor 43 — European Sidewalk Cafe Bistro Set (~1.8m footprint)
// Round cream-marble-top table (~0.8m dia) on ornate dark bronze pedestal,
// flanked by two curved iron-and-brass café chairs with chestnut wood seats,
// topped with a glazed teal ceramic teapot, two cream teacups, and a brass plate with 3 golden honey cakes.
// Pure-code Three.js procedural factory using StudioKernel v6.3.

export function createBistroSetAsset(options) {
  options = options || {};
  var K = window.StudioKernel;
  var finish = options.finish || 'weathered';
  var detail = options.detail || 'medium';
  var seed = options.seed !== undefined ? options.seed : 4302;
  var scale = options.scale !== undefined ? options.scale : 1.0;

  var root = new THREE.Group();
  root.name = 'SAO_Floor43_Cafe_Bistro_Set';

  var texSize = detail === 'low' ? 256 : (detail === 'high' ? 512 : 512);
  var wLevel = finish === 'pristine' ? 0.12 : (finish === 'aged' ? 0.65 : 0.34);

  // =========================================================================
  // 1. CALIBRATED SAO FLOOR 43 PBR MATERIALS
  // =========================================================================
  function makePBR(name, spec, wearMul, seedOff, rep, normalStr, sz) {
    var m = K.createFastWeatheredPBR(spec, {
      size: sz || texSize,
      wearAmount: wLevel * (wearMul !== undefined ? wearMul : 1.0),
      seed: seed + seedOff,
      repeat: rep || 2,
      cacheKey: 'bistro_' + name + '_' + finish + '_' + (sz || texSize)
    }).material;
    m.name = name;
    if (m.normalScale && normalStr !== undefined) m.normalScale.set(normalStr, normalStr);
    return m;
  }

  // Sun-warmed cream marble tabletop (#EFE2C9 / #EAD1AD)
  var marbleMat = makePBR('cream_marble_top', {
    baseHex: 0xefe2c9, darkHex: 0xd4be9b, edgeHex: 0xfaf2e3, grimeHex: 0xbda682,
    metalness: 0.0, roughRange: [0.22, 0.42], grainType: 'stone'
  }, 0.45, 1, 2, 0.22);

  // Ornate dark bronze pedestal (#4A3525)
  var bronzeMat = makePBR('ornate_dark_bronze', {
    baseHex: 0x4c3726, darkHex: 0x2b1d13, edgeHex: 0x826040, grimeHex: 0x2f3a34,
    metalness: 0.84, roughRange: [0.32, 0.54], grainType: 'brushed'
  }, 0.85, 2, 2, 0.28);

  // Curved wrought iron chair frames (#34302F)
  var ironMat = makePBR('wrought_iron_frame', {
    baseHex: 0x363231, darkHex: 0x1e1b1a, edgeHex: 0x625c5a, grimeHex: 0x262423,
    metalness: 0.82, roughRange: [0.38, 0.58], grainType: 'cast'
  }, 0.75, 3, 2, 0.30);

  // Warm brushed brass with tiny rivets (#ECAF62)
  var brassMat = makePBR('warm_brushed_brass', {
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfae0ad, grimeHex: 0x6e4e26,
    metalness: 0.88, roughRange: [0.20, 0.38], grainType: 'brushed'
  }, 0.55, 4, 2, 0.22);

  // Dark chestnut carved timber chair seats (#5E3522)
  var chestnutMat = makePBR('chestnut_wood_seat', {
    baseHex: 0x5e3522, darkHex: 0x3b1e12, edgeHex: 0x8a563b, grimeHex: 0x321c12,
    metalness: 0.0, roughRange: [0.46, 0.70], grainType: 'wood'
  }, 0.65, 5, 2, 0.36);

  // Glazed teal ceramic teapot & verdigris accents (#51AFA1)
  var tealGlazeMat = makePBR('glazed_teal_ceramic', {
    baseHex: 0x49a99b, darkHex: 0x2b756a, edgeHex: 0x86d9cd, grimeHex: 0x2a544d,
    metalness: 0.06, roughRange: [0.16, 0.30], grainType: 'stone'
  }, 0.25, 6, 2, 0.14);

  // Cream porcelain teacups & saucers (#F3E7D3)
  var porcelainMat = makePBR('cream_porcelain', {
    baseHex: 0xf4e8d4, darkHex: 0xdfd0b7, edgeHex: 0xfffaf0, grimeHex: 0xcab99e,
    metalness: 0.0, roughRange: [0.16, 0.28], grainType: 'stone'
  }, 0.15, 7, 1, 0.10, 256);

  // Warm amber tea liquid
  var teaMat = makePBR('amber_tea', {
    baseHex: 0x8f461a, darkHex: 0x5c280b, edgeHex: 0xb8652e, grimeHex: 0x4a1f08,
    metalness: 0.0, roughRange: [0.10, 0.18], grainType: 'stone'
  }, 0.05, 8, 1, 0.05, 256);

  // Golden honey cake sponge (#D89232)
  var honeyCakeMat = makePBR('golden_honey_cake', {
    baseHex: 0xd99432, darkHex: 0xa66519, edgeHex: 0xf2bf66, grimeHex: 0x8c5112,
    metalness: 0.0, roughRange: [0.54, 0.74], grainType: 'stone'
  }, 0.25, 9, 2, 0.32, 256);

  // Buttercream honey glaze (#F4DFB0)
  var glazeMat = makePBR('buttercream_glaze', {
    baseHex: 0xf5e2b5, darkHex: 0xdcc289, edgeHex: 0xfff5db, grimeHex: 0xc7aa6f,
    metalness: 0.0, roughRange: [0.22, 0.36], grainType: 'stone'
  }, 0.10, 10, 1, 0.12, 256);

  // Pastel peach-pink candied petal garnish (#E8A598)
  var peachMat = makePBR('pastel_peach_petal', {
    baseHex: 0xe8a598, darkHex: 0xc27a6d, edgeHex: 0xfad0c8, grimeHex: 0xa66357,
    metalness: 0.0, roughRange: [0.45, 0.62], grainType: 'stone'
  }, 0.10, 11, 1, 0.12, 256);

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

  function makeTube(pts, radius, tubularSegs, radialSegs) {
    var vpts = [];
    for (var i = 0; i < pts.length; i++) {
      vpts.push(new THREE.Vector3(pts[i][0], pts[i][1], pts[i][2]));
    }
    var curve = new THREE.CatmullRomCurve3(vpts);
    return new THREE.TubeGeometry(curve, tubularSegs || 20, radius, radialSegs || 10, false);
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

  // Instanced brass rivets across table rim & chair rims
  var rivetMatrices = [];
  var rDummy = new THREE.Object3D();
  function pushRivet(parentMatWorld, lx, ly, lz, sc) {
    rDummy.position.set(lx, ly, lz);
    rDummy.rotation.set(0, 0, 0);
    rDummy.scale.setScalar(sc || 1.0);
    rDummy.updateMatrix();
    var wm = new THREE.Matrix4().multiplyMatrices(parentMatWorld, rDummy.matrix);
    rivetMatrices.push(wm);
  }

  var segRadial = detail === 'low' ? 16 : (detail === 'high' ? 36 : 28);
  var segTube = detail === 'low' ? 14 : (detail === 'high' ? 28 : 20);

  // =========================================================================
  // 2. ROUND CREAM-MARBLE-TOP BISTRO TABLE (~0.80m diameter, 0.75m tall)
  // =========================================================================
  var tableGroup = new THREE.Group();
  tableGroup.name = 'bistro_marble_table';
  root.add(tableGroup);

  var TABLE_H = 0.750;
  var TABLE_R = 0.400; // 0.80m diameter

  // --- 2A. Ornate Dark Bronze Pedestal Base (resting flat on y = 0) ---
  var pedBronzeGeos = [];
  var pedBrassGeos = [];

  // Central plinth hub & turned baluster pedestal column
  pedBronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.095, 0.118, 0.055, segRadial), 0, 0.095, 0));
  pedBronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.062, 0.090, 0.085, segRadial), 0, 0.160, 0));
  pedBronzeGeos.push(xformGeo(new THREE.SphereGeometry(0.068, 18, 12), 0, 0.225, 0, 0, 0, 0, 1.0, 0.82, 1.0));
  pedBronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.036, 0.050, 0.310, segRadial), 0, 0.410, 0));
  pedBronzeGeos.push(xformGeo(new THREE.SphereGeometry(0.056, 18, 12), 0, 0.565, 0, 0, 0, 0, 1.0, 0.75, 1.0));
  pedBronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.068, 0.042, 0.095, segRadial), 0, 0.640, 0));
  // Under-table spider mounting disc
  pedBronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.185, 0.115, 0.036, segRadial), 0, 0.702, 0));

  // Brass & verdigris decorative collar rings on the turned pedestal
  pedBrassGeos.push(xformGeo(new THREE.TorusGeometry(0.052, 0.009, 10, segRadial), 0, 0.270, 0, Math.PI / 2, 0, 0));
  pedBrassGeos.push(xformGeo(new THREE.TorusGeometry(0.046, 0.008, 10, segRadial), 0, 0.525, 0, Math.PI / 2, 0, 0));
  pedBrassGeos.push(xformGeo(new THREE.TorusGeometry(0.070, 0.008, 10, segRadial), 0, 0.684, 0, Math.PI / 2, 0, 0));

  var pedVerdigris = new THREE.Mesh(
    xformGeo(new THREE.TorusGeometry(0.066, 0.011, 10, segRadial), 0, 0.225, 0, Math.PI / 2, 0, 0),
    tealGlazeMat
  );
  pedVerdigris.name = 'table_pedestal_verdigris_band';
  tableGroup.add(pedVerdigris);

  // 4 Ornate Cabriole Cast-Bronze Legs + Scroll Under-Brackets
  for (var li = 0; li < 4; li++) {
    var ang = (li / 4) * Math.PI * 2 + Math.PI / 4;
    var ca = Math.cos(ang), sa = Math.sin(ang);

    // Graceful S-curved cabriole foot leg reaching y = 0.016 (sits on brass paw foot at y = 0)
    var legPts = [
      [ca * 0.075, 0.140, sa * 0.075],
      [ca * 0.165, 0.135, sa * 0.165],
      [ca * 0.235, 0.078, sa * 0.235],
      [ca * 0.275, 0.024, sa * 0.275],
      [ca * 0.295, 0.016, sa * 0.295]
    ];
    pedBronzeGeos.push(makeTube(legPts, 0.022, segTube, 10));

    // Inner decorative scroll volute bridging leg to lower shaft
    var volutePts = [
      [ca * 0.060, 0.240, sa * 0.060],
      [ca * 0.135, 0.225, sa * 0.135],
      [ca * 0.180, 0.165, sa * 0.180],
      [ca * 0.165, 0.115, sa * 0.165]
    ];
    pedBronzeGeos.push(makeTube(volutePts, 0.011, 16, 8));

    // Upper support scroll bracket under tabletop
    var upperBrkPts = [
      [ca * 0.052, 0.585, sa * 0.052],
      [ca * 0.145, 0.625, sa * 0.145],
      [ca * 0.240, 0.680, sa * 0.240],
      [ca * 0.280, 0.716, sa * 0.280]
    ];
    pedBronzeGeos.push(makeTube(upperBrkPts, 0.012, 16, 8));

    // Grounded warm brass bun foot pad resting flat on y = 0
    var footMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.022, 14), brassMat);
    footMesh.name = 'table_brass_foot_' + li;
    footMesh.position.set(ca * 0.295, 0.011, sa * 0.295);
    footMesh.userData.isFoot = true;
    tableGroup.add(footMesh);
  }

  var pedBronzeMesh = new THREE.Mesh(mergeGeos(pedBronzeGeos), bronzeMat);
  pedBronzeMesh.name = 'table_bronze_pedestal';
  tableGroup.add(pedBronzeMesh);

  var pedBrassMesh = new THREE.Mesh(mergeGeos(pedBrassGeos), brassMat);
  pedBrassMesh.name = 'table_pedestal_brass_rings';
  tableGroup.add(pedBrassMesh);

  // --- 2B. Round Cream-Marble Tabletop + Warm Brushed Brass Gallery Rim ---
  var slabH = 0.034;
  var slabMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(TABLE_R - 0.008, TABLE_R - 0.008, slabH, segRadial + 12),
    marbleMat
  );
  slabMesh.name = 'table_cream_marble_top';
  slabMesh.position.y = TABLE_H - slabH * 0.5;
  tableGroup.add(slabMesh);

  // Brass apron ring wrapping the marble edge + raised thin gallery lip
  var brassApronGeos = [];
  brassApronGeos.push(xformGeo(new THREE.TorusGeometry(TABLE_R - 0.003, 0.022, 12, segRadial + 16), 0, TABLE_H - slabH * 0.5, 0, Math.PI / 2, 0, 0));
  brassApronGeos.push(xformGeo(new THREE.TorusGeometry(TABLE_R - 0.006, 0.007, 10, segRadial + 16), 0, TABLE_H + 0.002, 0, Math.PI / 2, 0, 0));
  var brassApronMesh = new THREE.Mesh(mergeGeos(brassApronGeos), brassMat);
  brassApronMesh.name = 'table_brass_edge_rim';
  tableGroup.add(brassApronMesh);

  // 16 tiny brass rivets around the brass table bezel
  tableGroup.updateMatrixWorld(true);
  for (var tr = 0; tr < 16; tr++) {
    var tang = (tr / 16) * Math.PI * 2;
    pushRivet(tableGroup.matrixWorld, Math.cos(tang) * (TABLE_R + 0.015), TABLE_H - slabH * 0.5, Math.sin(tang) * (TABLE_R + 0.015), 0.72);
  }

  // =========================================================================
  // 3. TWO CURVED IRON-AND-BRASS CAFE CHAIRS WITH CHESTNUT WOOD SEATS
  // =========================================================================
  function createBistroChair(sideTag, posX, posZ, rotY) {
    var cg = new THREE.Group();
    cg.name = 'bistro_cafe_chair_' + sideTag;
    cg.position.set(posX, 0, posZ);
    cg.rotation.y = rotY;
    root.add(cg);

    var SEAT_H = 0.455;
    var SEAT_R = 0.205;
    var ironGeos = [];
    var chairBrassGeos = [];

    // 4 gracefully splayed curved wrought-iron legs resting on brass foot ferrules at y = 0
    var legAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (var i = 0; i < 4; i++) {
      var a = legAngles[i];
      var ca = Math.cos(a), sa = Math.sin(a);
      var legPts = [
        [ca * (SEAT_R - 0.018), SEAT_H - 0.015, sa * (SEAT_R - 0.018)],
        [ca * (SEAT_R - 0.004), SEAT_H * 0.62,  sa * (SEAT_R - 0.004)],
        [ca * (SEAT_R + 0.018), SEAT_H * 0.28,  sa * (SEAT_R + 0.018)],
        [ca * (SEAT_R + 0.036), 0.014,          sa * (SEAT_R + 0.036)]
      ];
      ironGeos.push(makeTube(legPts, 0.0115, 16, 8));

      // Brass foot cap resting flat on y = 0
      var cf = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.018, 12), brassMat);
      cf.name = 'chair_foot_' + sideTag + '_' + i;
      cf.position.set(ca * (SEAT_R + 0.036), 0.009, sa * (SEAT_R + 0.036));
      cf.userData.isFoot = true;
      cg.add(cf);
    }

    // Circular wrought-iron stretcher ring tying all 4 legs together at y = 0.165
    ironGeos.push(xformGeo(new THREE.TorusGeometry(SEAT_R + 0.013, 0.0085, 8, segRadial), 0, 0.165, 0, Math.PI / 2, 0, 0));
    // Under-seat support iron ring + cross bars
    ironGeos.push(xformGeo(new THREE.TorusGeometry(SEAT_R - 0.014, 0.009, 8, segRadial), 0, SEAT_H - 0.020, 0, Math.PI / 2, 0, 0));
    ironGeos.push(xformGeo(new THREE.CylinderGeometry(0.007, 0.007, (SEAT_R - 0.016) * 2, 8), 0, SEAT_H - 0.020, 0, 0, 0, Math.PI / 2));
    ironGeos.push(xformGeo(new THREE.CylinderGeometry(0.007, 0.007, (SEAT_R - 0.016) * 2, 8), 0, SEAT_H - 0.020, 0, Math.PI / 2, 0, 0));

    // Curved Parisian Bistro Hoop Backrest (rising from seat back -Z up to y = 0.885)
    var BACK_H = 0.885;
    var outerHoopPts = [
      [-0.178, SEAT_H - 0.012, -0.095],
      [-0.190, SEAT_H + 0.145, -0.175],
      [-0.170, SEAT_H + 0.305, -0.228],
      [-0.095, BACK_H - 0.018, -0.258],
      [ 0.000, BACK_H,         -0.266],
      [ 0.095, BACK_H - 0.018, -0.258],
      [ 0.170, SEAT_H + 0.305, -0.228],
      [ 0.190, SEAT_H + 0.145, -0.175],
      [ 0.178, SEAT_H - 0.012, -0.095]
    ];
    ironGeos.push(makeTube(outerHoopPts, 0.012, segTube + 10, 10));

    // Inner heart-arch decorative iron scroll loop inside the backrest
    var innerArchPts = [
      [-0.125, SEAT_H - 0.010, -0.145],
      [-0.120, SEAT_H + 0.165, -0.205],
      [-0.072, SEAT_H + 0.315, -0.245],
      [ 0.000, SEAT_H + 0.255, -0.236],
      [ 0.072, SEAT_H + 0.315, -0.245],
      [ 0.120, SEAT_H + 0.165, -0.205],
      [ 0.125, SEAT_H - 0.010, -0.145]
    ];
    ironGeos.push(makeTube(innerArchPts, 0.0085, segTube + 6, 8));

    // Central vertical spine connecting seat rim to heart-arch dip and top crest
    var spinePts = [
      [0, SEAT_H - 0.012, -SEAT_R + 0.015],
      [0, SEAT_H + 0.120, -0.212],
      [0, SEAT_H + 0.255, -0.236],
      [0, BACK_H - 0.004, -0.265]
    ];
    ironGeos.push(makeTube(spinePts, 0.008, 14, 8));

    // Curved side arm-scroll braces sweeping from seat side up into backrest
    for (var bs = -1; bs <= 1; bs += 2) {
      var bracePts = [
        [bs * 0.192, SEAT_H - 0.010,  0.035],
        [bs * 0.202, SEAT_H + 0.075, -0.055],
        [bs * 0.188, SEAT_H + 0.165, -0.175]
      ];
      ironGeos.push(makeTube(bracePts, 0.0085, 14, 8));

      // Small warm brass collar rings on upper backrest shoulders
      chairBrassGeos.push(xformGeo(new THREE.SphereGeometry(0.015, 12, 10), bs * 0.170, SEAT_H + 0.305, -0.228));
    }

    // Warm brushed brass backrest crest medallion + verdigris center cabochon
    chairBrassGeos.push(xformGeo(new THREE.TorusGeometry(0.032, 0.0075, 10, 20), 0, SEAT_H + 0.255, -0.236, 0.15, 0, 0));
    chairBrassGeos.push(xformGeo(new THREE.SphereGeometry(0.018, 14, 10), 0, BACK_H + 0.010, -0.266));

    // Warm brass trim band wrapping the chestnut wood seat rim
    chairBrassGeos.push(xformGeo(new THREE.TorusGeometry(SEAT_R - 0.002, 0.009, 10, segRadial), 0, SEAT_H, 0, Math.PI / 2, 0, 0));

    var ironMesh = new THREE.Mesh(mergeGeos(ironGeos), ironMat);
    ironMesh.name = 'chair_iron_frame_' + sideTag;
    cg.add(ironMesh);

    var cBrassMesh = new THREE.Mesh(mergeGeos(chairBrassGeos), brassMat);
    cBrassMesh.name = 'chair_brass_accents_' + sideTag;
    cg.add(cBrassMesh);

    var cVerdigris = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), tealGlazeMat);
    cVerdigris.name = 'chair_back_verdigris_gem_' + sideTag;
    cVerdigris.position.set(0, SEAT_H + 0.255, -0.236);
    cg.add(cVerdigris);

    // Contoured Dark Chestnut Wood Seat (#5E3522)
    var seatMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(SEAT_R - 0.005, SEAT_R - 0.009, 0.028, segRadial),
      chestnutMat
    );
    seatMesh.name = 'chair_chestnut_seat_' + sideTag;
    seatMesh.position.y = SEAT_H + 0.002;
    cg.add(seatMesh);

    // 8 tiny brass rivets around each chair seat bezel
    cg.updateMatrixWorld(true);
    for (var cr = 0; cr < 8; cr++) {
      var cang = (cr / 8) * Math.PI * 2;
      pushRivet(cg.matrixWorld, Math.cos(cang) * (SEAT_R + 0.006), SEAT_H, Math.sin(cang) * (SEAT_R + 0.006), 0.55);
    }
  }

  // Position the two café chairs flanking the table (~1.80m total footprint width)
  // Left chair faces inward toward +X / slightly +Z; Right chair faces inward toward -X / slightly +Z
  createBistroChair('left',  -0.59, -0.04,  Math.PI * 0.44);
  createBistroChair('right',  0.59, -0.04, -Math.PI * 0.44);

  // =========================================================================
  // 4. TABLETOP TEA SERVICE: TEAPOT, TWO CREAM TEACUPS & BRASS PLATE WITH 3 HONEY CAKES
  // =========================================================================
  var propsGroup = new THREE.Group();
  propsGroup.name = 'tabletop_tea_service';
  propsGroup.position.set(0, TABLE_H, 0);
  root.add(propsGroup);

  // --- 4A. Compact Glazed Teal Ceramic Teapot (#48A89A) ---
  var tpGroup = new THREE.Group();
  tpGroup.name = 'glazed_teal_teapot';
  tpGroup.position.set(-0.132, -0.002, -0.098); // 2mm seated on marble top
  tpGroup.rotation.y = 0.52;
  propsGroup.add(tpGroup);

  var tpCeramicGeos = [];
  // Foot ring + plump teapot body + shoulder collar + domed lid
  tpCeramicGeos.push(xformGeo(new THREE.CylinderGeometry(0.056, 0.060, 0.014, 22), 0, 0.007, 0));
  tpCeramicGeos.push(xformGeo(new THREE.SphereGeometry(0.082, 24, 16), 0, 0.072, 0, 0, 0, 0, 1.0, 0.84, 1.0));
  tpCeramicGeos.push(xformGeo(new THREE.CylinderGeometry(0.046, 0.054, 0.018, 22), 0, 0.136, 0));
  tpCeramicGeos.push(xformGeo(new THREE.SphereGeometry(0.045, 20, 12), 0, 0.144, 0, 0, 0, 0, 1.0, 0.48, 1.0));
  // Curved graceful pouring spout (+X)
  var spoutPts = [
    [0.064, 0.058, 0],
    [0.104, 0.074, 0],
    [0.126, 0.114, 0],
    [0.138, 0.138, 0]
  ];
  tpCeramicGeos.push(makeTube(spoutPts, 0.013, 14, 10));
  // Curved C-handle (-X)
  var handlePts = [
    [-0.064, 0.116, 0],
    [-0.114, 0.118, 0],
    [-0.124, 0.076, 0],
    [-0.106, 0.042, 0],
    [-0.066, 0.046, 0]
  ];
  tpCeramicGeos.push(makeTube(handlePts, 0.0095, 16, 8));

  var tpBodyMesh = new THREE.Mesh(mergeGeos(tpCeramicGeos), tealGlazeMat);
  tpBodyMesh.name = 'teapot_ceramic_body';
  tpGroup.add(tpBodyMesh);

  // Brass lid finial knob + brass shoulder accent band
  var tpBrassGeos = [];
  tpBrassGeos.push(xformGeo(new THREE.TorusGeometry(0.048, 0.0045, 8, 24), 0, 0.144, 0, Math.PI / 2, 0, 0));
  tpBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.006, 0.009, 0.012, 12), 0, 0.168, 0));
  tpBrassGeos.push(xformGeo(new THREE.SphereGeometry(0.013, 14, 10), 0, 0.178, 0));
  var tpBrassMesh = new THREE.Mesh(mergeGeos(tpBrassGeos), brassMat);
  tpBrassMesh.name = 'teapot_brass_finial';
  tpGroup.add(tpBrassMesh);

  // --- 4B. Two Tiny Cream Teacups on Saucers ---
  function createTeacup(tag, cx, cz, rotY) {
    var tcGroup = new THREE.Group();
    tcGroup.name = 'cream_teacup_' + tag;
    tcGroup.position.set(cx, -0.002, cz);
    tcGroup.rotation.y = rotY;
    propsGroup.add(tcGroup);

    var cupPorcGeos = [];
    // Matching saucer
    cupPorcGeos.push(xformGeo(new THREE.CylinderGeometry(0.066, 0.044, 0.011, 22), 0, 0.0055, 0));
    cupPorcGeos.push(xformGeo(new THREE.TorusGeometry(0.064, 0.0045, 8, 24), 0, 0.011, 0, Math.PI / 2, 0, 0));
    // Cup foot + rounded tapered teacup bowl
    cupPorcGeos.push(xformGeo(new THREE.CylinderGeometry(0.025, 0.024, 0.009, 18), 0, 0.012, 0));
    cupPorcGeos.push(xformGeo(new THREE.CylinderGeometry(0.042, 0.026, 0.048, 22), 0, 0.039, 0));
    // Dainty ear handle
    var cupHandlePts = [
      [0.036, 0.054, 0],
      [0.056, 0.052, 0],
      [0.057, 0.034, 0],
      [0.046, 0.023, 0],
      [0.031, 0.025, 0]
    ];
    cupPorcGeos.push(makeTube(cupHandlePts, 0.0042, 12, 8));

    var cupMesh = new THREE.Mesh(mergeGeos(cupPorcGeos), porcelainMat);
    cupMesh.name = 'teacup_porcelain_' + tag;
    tcGroup.add(cupMesh);

    // Subtle brass lip trim
    var lipMesh = new THREE.Mesh(
      xformGeo(new THREE.TorusGeometry(0.042, 0.0032, 8, 22), 0, 0.062, 0, Math.PI / 2, 0, 0),
      brassMat
    );
    lipMesh.name = 'teacup_brass_rim_' + tag;
    tcGroup.add(lipMesh);

    // Warm amber tea fill inside cup
    var teaFill = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.035, 0.006, 18), teaMat);
    teaFill.name = 'teacup_amber_tea_' + tag;
    teaFill.position.y = 0.055;
    tcGroup.add(teaFill);
  }

  createTeacup('left',  -0.165,  0.145, -0.65);
  createTeacup('right',  0.155, -0.140,  2.35);

  // --- 4C. Small Brass Plate Holding Three Golden Round Honey Cakes ---
  var plateGroup = new THREE.Group();
  plateGroup.name = 'brass_honey_cake_plate';
  plateGroup.position.set(0.128, -0.002, 0.118);
  propsGroup.add(plateGroup);

  // Shallow rimmed warm brushed brass dessert plate
  var pGeos = [];
  pGeos.push(xformGeo(new THREE.CylinderGeometry(0.116, 0.088, 0.012, 28), 0, 0.006, 0));
  pGeos.push(xformGeo(new THREE.TorusGeometry(0.115, 0.0065, 10, 28), 0, 0.013, 0, Math.PI / 2, 0, 0));
  var plateMesh = new THREE.Mesh(mergeGeos(pGeos), brassMat);
  plateMesh.name = 'dessert_brass_plate';
  plateGroup.add(plateMesh);

  // Three golden round honey cakes arranged in a cozy trefoil cluster
  var cakeCoords = [
    [-0.040,  0.024],
    [ 0.042,  0.020],
    [ 0.000, -0.042]
  ];
  var cakeBodyGeos = [];
  var cakeGlazeGeos = [];
  var cakeGarnishGeos = [];
  for (var ki = 0; ki < 3; ki++) {
    var kx = cakeCoords[ki][0], kz = cakeCoords[ki][1];
    // Plump golden honey sponge base (embedded 2mm into plate top y = 0.012)
    cakeBodyGeos.push(xformGeo(new THREE.CylinderGeometry(0.035, 0.037, 0.028, 20), kx, 0.024, kz));
    cakeBodyGeos.push(xformGeo(new THREE.SphereGeometry(0.035, 18, 10), kx, 0.037, kz, 0, 0, 0, 1.0, 0.42, 1.0));
    // Warm buttercream honey glaze drizzle cap
    cakeGlazeGeos.push(xformGeo(new THREE.SphereGeometry(0.028, 16, 10), kx, 0.048, kz, 0, 0, 0, 1.0, 0.34, 1.0));
    // Tiny pastel peach-pink candied petal garnish on top
    cakeGarnishGeos.push(xformGeo(new THREE.SphereGeometry(0.0075, 10, 8), kx, 0.056, kz, 0, 0, 0, 1.1, 0.65, 1.1));
  }
  var cakesMesh = new THREE.Mesh(mergeGeos(cakeBodyGeos), honeyCakeMat);
  cakesMesh.name = 'three_golden_honey_cakes';
  plateGroup.add(cakesMesh);

  var glazeMesh = new THREE.Mesh(mergeGeos(cakeGlazeGeos), glazeMat);
  glazeMesh.name = 'honey_cake_glaze_caps';
  plateGroup.add(glazeMesh);

  var garnishMesh = new THREE.Mesh(mergeGeos(cakeGarnishGeos), peachMat);
  garnishMesh.name = 'honey_cake_peach_garnish';
  plateGroup.add(garnishMesh);

  // =========================================================================
  // 5. INSTANCED BRASS RIVETS (Table Rim & Chair Bezels)
  // =========================================================================
  if (rivetMatrices.length > 0) {
    var rivetGeo = new THREE.SphereGeometry(0.0055, 8, 6);
    var rivetInst = new THREE.InstancedMesh(rivetGeo, brassMat, rivetMatrices.length);
    rivetInst.name = 'bistro_brass_rivets_instanced';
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
    assetName: 'SAO_Floor43_Cafe_Bistro_Set',
    footprintMeters: { width: 1.80, height: 0.90, depth: 0.86 },
    tableDiameterMeters: 0.80,
    finish: finish,
    detail: detail,
    seed: seed
  };

  var compiled = K.compileAndHealAsset(root);
  return compiled.root;
};
