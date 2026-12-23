import * as THREE from './lite-three.js';
import { StudioKernel } from './studio-kernel.js';
const window = { THREE, StudioKernel };
// SAO Floor 43 Outdoor Fantasy City Map Reading Lectern Stand (~1.50m wide, ~1.15m tall)
// Built with StudioKernel v6.3 (Beveled Architectural Timber + Limestone + Riveted Brass + Verdigris Copper)
export function createMapLecternAsset(options) {
  var K = window.StudioKernel;
  var opts = options || {};
  var finish = opts.finish || 'weathered';
  var seed = opts.seed !== undefined ? opts.seed : 4301;
  var wear = finish === 'new' ? 0.14 : (finish === 'heavy' ? 0.52 : 0.28);

  var root = new THREE.Group();
  root.name = 'sao_floor43_city_map_lectern';
  root.userData = {
    spec: {
      style: 'sao_floor43_ghibli_pbr',
      archetype: 'outdoor_map_reading_lectern',
      dimensions: { width: 1.50, height: 1.15, depth: 0.80 }
    },
    finish: finish,
    anchored: true
  };

  // =========================================================================
  // 1. CALIBRATED SAO FLOOR 43 PBR MATERIALS
  // =========================================================================
  var woodMat = K.createFastWeatheredPBR({
    baseHex: 0x5e3522, darkHex: 0x3b1e12, edgeHex: 0x8a563b, grimeHex: 0x321c12,
    metalness: 0.0, roughRange: [0.54, 0.78], grainType: 'wood'
  }, { size: 512, wearAmount: wear, seed: seed + 1, repeat: 2, cacheKey: 'lectern_chestnut_' + finish }).material;
  woodMat.name = 'dark_chestnut_timber';
  woodMat.normalScale.set(0.38, 0.38);

  var woodDarkMat = K.createFastWeatheredPBR({
    baseHex: 0x492718, darkHex: 0x2b150c, edgeHex: 0x73452e, grimeHex: 0x26130b,
    metalness: 0.0, roughRange: [0.58, 0.82], grainType: 'wood'
  }, { size: 512, wearAmount: wear * 1.1, seed: seed + 2, repeat: 2, cacheKey: 'lectern_chestnut_dark_' + finish }).material;
  woodDarkMat.name = 'dark_chestnut_recess';
  woodDarkMat.normalScale.set(0.32, 0.32);

  var stoneMat = K.createFastWeatheredPBR({
    baseHex: 0xead1ad, darkHex: 0xc2a57e, edgeHex: 0xf7e7ce, grimeHex: 0x9e8b70,
    metalness: 0.0, roughRange: [0.68, 0.90], grainType: 'stone'
  }, { size: 512, wearAmount: wear * 0.9, seed: seed + 3, repeat: 2, cacheKey: 'lectern_limestone_' + finish }).material;
  stoneMat.name = 'cream_limestone';
  stoneMat.normalScale.set(0.42, 0.42);

  var brassMat = K.createFastWeatheredPBR({
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfae0ad, grimeHex: 0x6e4e26,
    metalness: 0.86, roughRange: [0.22, 0.42], grainType: 'brushed'
  }, { size: 512, wearAmount: wear * 0.75, seed: seed + 4, repeat: 2, cacheKey: 'lectern_brass_' + finish }).material;
  brassMat.name = 'warm_brushed_brass';
  brassMat.normalScale.set(0.24, 0.24);

  var bronzeMat = K.createFastWeatheredPBR({
    baseHex: 0xa6743c, darkHex: 0x5c3e1e, edgeHex: 0xd9a668, grimeHex: 0x453422,
    metalness: 0.82, roughRange: [0.30, 0.52], grainType: 'cast'
  }, { size: 512, wearAmount: wear, seed: seed + 5, repeat: 2, cacheKey: 'lectern_bronze_' + finish }).material;
  bronzeMat.name = 'riveted_bronze';
  bronzeMat.normalScale.set(0.30, 0.30);

  var verdigrisMat = K.createFastWeatheredPBR({
    baseHex: 0x51afa1, darkHex: 0x33786d, edgeHex: 0x82cfc3, grimeHex: 0x2c5e56,
    metalness: 0.42, roughRange: [0.46, 0.74], grainType: 'cast'
  }, { size: 512, wearAmount: wear * 0.85, seed: seed + 6, repeat: 2, cacheKey: 'lectern_verdigris_' + finish }).material;
  verdigrisMat.name = 'aged_verdigris_copper';
  verdigrisMat.normalScale.set(0.32, 0.32);

  var parchmentMat = K.createFastWeatheredPBR({
    baseHex: 0xf4e8d1, darkHex: 0xd4c19f, edgeHex: 0xfcf5e6, grimeHex: 0xb8a382,
    metalness: 0.0, roughRange: [0.76, 0.92], grainType: 'stone'
  }, { size: 256, wearAmount: wear * 0.5, seed: seed + 7, repeat: 1, cacheKey: 'lectern_parchment_' + finish }).material;
  parchmentMat.name = 'cream_parchment';
  parchmentMat.normalScale.set(0.18, 0.18);

  var mapReliefMat = K.createFastWeatheredPBR({
    baseHex: 0xead6b3, darkHex: 0xc2ab85, edgeHex: 0xf7ead2, grimeHex: 0xa8926d,
    metalness: 0.06, roughRange: [0.62, 0.82], grainType: 'stone'
  }, { size: 512, wearAmount: wear * 0.6, seed: seed + 8, repeat: 2, cacheKey: 'lectern_map_plate_' + finish }).material;
  mapReliefMat.name = 'relief_map_plate';
  mapReliefMat.normalScale.set(0.28, 0.28);

  var ribbonMat = K.createFastWeatheredPBR({
    baseHex: 0x459e91, darkHex: 0x2b6e64, edgeHex: 0x76c7bb, grimeHex: 0x24544c,
    metalness: 0.0, roughRange: [0.64, 0.84], grainType: 'cast'
  }, { size: 256, wearAmount: wear * 0.4, seed: seed + 9, repeat: 2, cacheKey: 'lectern_teal_ribbon_' + finish }).material;
  ribbonMat.name = 'teal_scroll_ribbon';
  ribbonMat.normalScale.set(0.18, 0.18);

  function addBox(parent, name, w, h, d, x, y, z, mat, bevel, extraUD) {
    var geo = K.createBeveledBoxGeometry(w, h, d, bevel !== undefined ? bevel : 0.008, 2);
    var m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.position.set(x, y, z);
    if (extraUD) m.userData = Object.assign({}, extraUD);
    parent.add(m);
    return m;
  }

  // Collect rivet transforms globally for 1-DC InstancedMesh
  var rivetMatrices = [];
  var rDummy = new THREE.Object3D();
  function pushRivet(parentMatrix, lx, ly, lz, scaleVal) {
    rDummy.position.set(lx, ly, lz);
    rDummy.rotation.set(0, 0, 0);
    rDummy.scale.setScalar(scaleVal || 1.0);
    rDummy.updateMatrix();
    var wm = new THREE.Matrix4().multiplyMatrices(parentMatrix, rDummy.matrix);
    rivetMatrices.push(wm);
  }

  // =========================================================================
  // 2. LIMESTONE FEET & CARVED CHESTNUT PEDESTAL BASE (y = 0.00 .. 0.94)
  // =========================================================================
  var baseGroup = new THREE.Group();
  baseGroup.name = 'pedestal_base_assembly';
  root.add(baseGroup);

  var LEG_X = 0.48;
  for (var s = -1; s <= 1; s += 2) {
    var sideTag = s < 0 ? 'left' : 'right';
    var lx = s * LEG_X;

    // Stepped sun-warmed cream limestone foot resting flat on y = 0
    addBox(baseGroup, 'limestone_foot_lower_' + sideTag, 0.30, 0.064, 0.68, lx, 0.032, 0.0, stoneMat, 0.010, { isFoot: true });
    addBox(baseGroup, 'limestone_foot_upper_' + sideTag, 0.24, 0.078, 0.56, lx, 0.100, 0.0, stoneMat, 0.010);

    // Carved chestnut pedestal base block + main tapered-look stepped pillar + decorative trim
    addBox(baseGroup, 'pedestal_plinth_wood_' + sideTag, 0.21, 0.11, 0.44, lx, 0.190, 0.0, woodMat, 0.010);
    addBox(baseGroup, 'pedestal_post_core_' + sideTag, 0.15, 0.654, 0.28, lx, 0.568, 0.0, woodMat, 0.009);
    // Decorative recessed side panels on outer face of each leg
    addBox(baseGroup, 'pedestal_post_inlay_' + sideTag, 0.162, 0.42, 0.16, lx, 0.54, 0.0, woodDarkMat, 0.006);
    // Verdigris copper waist collar band around each post
    addBox(baseGroup, 'pedestal_verdigris_band_' + sideTag, 0.168, 0.032, 0.302, lx, 0.34, 0.0, verdigrisMat, 0.005);

    // Carved outward wooden corbel brackets supporting the 1.50m wide tabletop overhang
    var corbel = addBox(baseGroup, 'pedestal_corbel_' + sideTag, 0.14, 0.24, 0.18, lx + s * 0.139, 0.812, 0.0, woodMat, 0.008);
    corbel.rotation.z = -s * 0.34;

    // Sloped top saddle beam under the tilted display table (cleanly bridges post to tilted underside)
    var saddle = addBox(baseGroup, 'pedestal_top_saddle_' + sideTag, 0.16, 0.072, 0.62, lx, 0.916, 0.0, woodMat, 0.008);
    saddle.rotation.x = 0.35;

    // Riveted bronze corner brackets gripping the lower wood-to-limestone pedestal corners
    for (var fz = -1; fz <= 1; fz += 2) {
      var bz = fz * 0.218;
      var brk = addBox(baseGroup, 'bronze_foot_bracket_' + sideTag + '_' + (fz > 0 ? 'f' : 'b'), 0.224, 0.052, 0.022, lx, 0.169, bz, bronzeMat, 0.004);
      brk.updateMatrixWorld(true);
      pushRivet(brk.matrixWorld, -0.075, 0, fz * 0.012, 1.0);
      pushRivet(brk.matrixWorld,  0.075, 0, fz * 0.012, 1.0);

      // Upper bronze corner straps tying pedestal post to tabletop saddle
      var ubrk = addBox(baseGroup, 'bronze_upper_bracket_' + sideTag + '_' + (fz > 0 ? 'f' : 'b'), 0.156, 0.048, 0.022, lx, 0.815, fz * 0.146, bronzeMat, 0.004);
      ubrk.updateMatrixWorld(true);
      pushRivet(ubrk.matrixWorld, -0.052, 0, fz * 0.012, 0.9);
      pushRivet(ubrk.matrixWorld,  0.052, 0, fz * 0.012, 0.9);
    }

    // Side bronze strap wrapping outer face of pedestal plinth
    var sbrk = addBox(baseGroup, 'bronze_side_bracket_' + sideTag, 0.022, 0.052, 0.452, lx + s * 0.106, 0.169, 0.0, bronzeMat, 0.004);
    sbrk.updateMatrixWorld(true);
    pushRivet(sbrk.matrixWorld, s * 0.012, 0, -0.15, 1.0);
    pushRivet(sbrk.matrixWorld, s * 0.012, 0,  0.15, 1.0);
  }

  // Horizontal stretcher beam & central carved modesty/artisan panel tying left & right legs
  addBox(baseGroup, 'pedestal_stretcher_beam', 0.86, 0.095, 0.14, 0, 0.285, 0.0, woodMat, 0.009);
  addBox(baseGroup, 'pedestal_upper_tie_beam', 0.86, 0.085, 0.14, 0, 0.805, -0.04, woodMat, 0.008);
  addBox(baseGroup, 'pedestal_center_panel', 0.82, 0.44, 0.048, 0, 0.545, -0.02, woodDarkMat, 0.006);
  // Framed architectural pilasters & oxidized copper diamond medallion on center panel
  addBox(baseGroup, 'center_panel_rail_bot', 0.84, 0.045, 0.072, 0, 0.345, -0.02, woodMat, 0.006);
  addBox(baseGroup, 'center_panel_rail_top', 0.84, 0.045, 0.072, 0, 0.745, -0.02, woodMat, 0.006);
  var medallion = addBox(baseGroup, 'center_verdigris_medallion', 0.13, 0.13, 0.018, 0, 0.545, 0.009, verdigrisMat, 0.005);
  medallion.rotation.z = Math.PI / 4;
  var medFrame = addBox(baseGroup, 'center_brass_diamond', 0.075, 0.075, 0.014, 0, 0.545, 0.021, brassMat, 0.004);
  medFrame.rotation.z = Math.PI / 4;

  // =========================================================================
  // 3. TILTED FLAT DISPLAY TABLE (~1.50m wide x 0.78m deep, top edge ~1.15m)
  // =========================================================================
  var tableGroup = new THREE.Group();
  tableGroup.name = 'tilted_display_table';
  tableGroup.position.set(0, 0.968, 0.0);
  tableGroup.rotation.x = 0.35; // ~20 deg ergonomic outdoor reading tilt facing +Z
  root.add(tableGroup);

  var TW = 1.50, TD = 0.78, TT = 0.056;
  // Main solid chestnut tabletop slab
  addBox(tableGroup, 'table_main_slab', TW - 0.04, TT, TD - 0.04, 0, 0, 0, woodDarkMat, 0.007);

  // Raised perimeter carved chestnut molding frame (left, right, back, and tall lower scroll ledge)
  var railW = 0.058, railH = 0.078;
  addBox(tableGroup, 'table_rail_left',  railW, railH, TD, -TW / 2 + railW / 2, 0.010, 0, woodMat, 0.008);
  addBox(tableGroup, 'table_rail_right', railW, railH, TD,  TW / 2 - railW / 2, 0.010, 0, woodMat, 0.008);
  addBox(tableGroup, 'table_rail_back',  TW,    railH, railW, 0, 0.010, -TD / 2 + railW / 2, woodMat, 0.008);
  // Lower front ledge (raised scroll-stopper lip)
  addBox(tableGroup, 'table_front_scroll_ledge', TW, 0.092, 0.062, 0, 0.017, TD / 2 - 0.031, woodMat, 0.009);

  // Riveted bronze corner brackets & oxidized copper corner accents on all 4 tabletop corners
  tableGroup.updateMatrixWorld(true);
  for (var cx = -1; cx <= 1; cx += 2) {
    for (var cz = -1; cz <= 1; cz += 2) {
      var tag = (cx < 0 ? 'l' : 'r') + '_' + (cz < 0 ? 'b' : 'f');
      var brkX = addBox(tableGroup, 'table_corner_bronze_x_' + tag, 0.145, 0.086, 0.022,
        cx * (TW / 2 - 0.070), 0.012, cz * (TD / 2 + 0.002), bronzeMat, 0.004);
      var brkZ = addBox(tableGroup, 'table_corner_bronze_z_' + tag, 0.022, 0.086, 0.145,
        cx * (TW / 2 + 0.002), 0.012, cz * (TD / 2 - 0.070), bronzeMat, 0.004);
      // Top corner brass L-plate cap
      addBox(tableGroup, 'table_corner_cap_' + tag, 0.095, 0.012, 0.095,
        cx * (TW / 2 - 0.044), 0.052, cz * (TD / 2 - 0.044), brassMat, 0.003);
      // Small aged verdigris oxidized copper diamond inlay on top corner cap
      var vc = addBox(tableGroup, 'table_corner_verdigris_' + tag, 0.036, 0.016, 0.036,
        cx * (TW / 2 - 0.044), 0.055, cz * (TD / 2 - 0.044), verdigrisMat, 0.003);
      vc.rotation.y = Math.PI / 4;

      brkX.updateMatrixWorld(true);
      brkZ.updateMatrixWorld(true);
      pushRivet(brkX.matrixWorld, -0.042, 0.018, cz * 0.012, 0.9);
      pushRivet(brkX.matrixWorld,  0.042, 0.018, cz * 0.012, 0.9);
      pushRivet(brkX.matrixWorld, -0.042, -0.018, cz * 0.012, 0.9);
      pushRivet(brkZ.matrixWorld, cx * 0.012, 0.018, -0.042, 0.9);
      pushRivet(brkZ.matrixWorld, cx * 0.012, 0.018,  0.042, 0.9);
    }
  }

  // =========================================================================
  // 4. THICK RAISED RELIEF BRASS-FRAMED CIRCULAR MAP PLATE (PENTAGONAL STAR)
  // =========================================================================
  var mapGroup = new THREE.Group();
  mapGroup.name = 'circular_brass_map_plate';
  mapGroup.position.set(0, TT / 2 - 0.004, -0.015);
  tableGroup.add(mapGroup);

  var MAP_R = 0.305;
  // Thick raised relief cream limestone/stone-parchment map disc (embedded 4mm into slab, 22mm raised)
  var plateGeo = new THREE.CylinderGeometry(MAP_R - 0.018, MAP_R - 0.012, 0.032, 48);
  var plateMesh = new THREE.Mesh(plateGeo, mapReliefMat);
  plateMesh.name = 'map_relief_disc';
  plateMesh.position.y = 0.016;
  mapGroup.add(plateMesh);

  // Outer thick warm brushed brass circular bezel frame
  var brassRimGeo = new THREE.TorusGeometry(MAP_R - 0.004, 0.017, 16, 56);
  brassRimGeo.rotateX(Math.PI / 2);
  var brassRim = new THREE.Mesh(brassRimGeo, brassMat);
  brassRim.name = 'map_brass_bezel';
  brassRim.scale.set(1, 0.92, 1);
  brassRim.position.y = 0.021;
  mapGroup.add(brassRim);

  // Inner aged verdigris oxidized copper ring framing the embossed map geometry
  var copperRingGeo = new THREE.TorusGeometry(MAP_R - 0.026, 0.0065, 12, 48);
  copperRingGeo.rotateX(Math.PI / 2);
  var copperRing = new THREE.Mesh(copperRingGeo, verdigrisMat);
  copperRing.name = 'map_verdigris_inner_ring';
  copperRing.position.y = 0.031;
  mapGroup.add(copperRing);

  // 20 tiny brass rivets evenly spaced around the brass map bezel
  mapGroup.updateMatrixWorld(true);
  for (var mr = 0; mr < 20; mr++) {
    var ang = (mr / 20) * Math.PI * 2;
    pushRivet(mapGroup.matrixWorld, Math.cos(ang) * (MAP_R - 0.004), 0.036, Math.sin(ang) * (MAP_R - 0.004), 0.75);
  }

  // Faint embossed concentric city-district relief rings (pure geometric lines, NO text)
  var ringRadii = [0.238, 0.158, 0.088];
  for (var ri = 0; ri < ringRadii.length; ri++) {
    var rg = new THREE.TorusGeometry(ringRadii[ri], ri === 0 ? 0.0038 : 0.0026, 8, 48);
    rg.rotateX(Math.PI / 2);
    var rm = new THREE.Mesh(rg, ri === 0 ? brassMat : bronzeMat);
    rm.name = 'map_concentric_ring_' + ri;
    rm.scale.set(1, 0.55, 1);
    rm.position.y = 0.0315;
    mapGroup.add(rm);
  }

  // Faint embossed Pentagonal Star Lines (outer pentagon + 5-pointed star + 5 radial spokes)
  var starR = 0.236;
  var starVerts = [];
  for (var sv = 0; sv < 5; sv++) {
    var a = -Math.PI / 2 + (sv / 5) * Math.PI * 2; // top vertex pointing toward back (-Z)
    starVerts.push([Math.cos(a) * starR, Math.sin(a) * starR]);
  }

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

  function makeBarGeo(x1, z1, x2, z2, width, height, yPos) {
    var dx = x2 - x1, dz = z2 - z1;
    var len = Math.hypot(dx, dz);
    var r = width * 0.52;
    var barGeo = new THREE.CylinderGeometry(r, r, len, 8);
    barGeo.rotateZ(Math.PI / 2);
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.atan2(dz, dx), 0));
    m.compose(
      new THREE.Vector3((x1 + x2) * 0.5, yPos, (z1 + z2) * 0.5),
      q,
      new THREE.Vector3(1, height / Math.max(0.001, width), 1)
    );
    barGeo.applyMatrix4(m);
    return barGeo;
  }

  var brassStarGeos = [];
  var bronzeSpokeGeos = [];
  for (var si = 0; si < 5; si++) {
    var pA = starVerts[si];
    var pNext = starVerts[(si + 1) % 5];
    var pStar = starVerts[(si + 2) % 5];
    // Outer pentagon edge
    brassStarGeos.push(makeBarGeo(pA[0], pA[1], pNext[0], pNext[1], 0.0062, 0.0048, 0.0352));
    // 5-pointed pentagram star chord
    brassStarGeos.push(makeBarGeo(pA[0], pA[1], pStar[0], pStar[1], 0.0052, 0.0044, 0.0354));
    // Radial avenue spoke from center through pentagon vertex to inner verdigris wall ring
    var rimScale = (MAP_R - 0.024) / starR;
    bronzeSpokeGeos.push(makeBarGeo(0, 0, pA[0] * rimScale, pA[1] * rimScale, 0.0038, 0.0030, 0.0322));
    // Small raised geometric vertex node on each of the 5 star points
    var node = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.007, 12), verdigrisMat);
    node.name = 'map_star_node_' + si;
    node.position.set(pA[0], 0.034, pA[1]);
    mapGroup.add(node);
  }
  var starLinesMesh = new THREE.Mesh(mergeGeos(brassStarGeos), brassMat);
  starLinesMesh.name = 'map_pentagonal_star_relief';
  mapGroup.add(starLinesMesh);
  var spokeLinesMesh = new THREE.Mesh(mergeGeos(bronzeSpokeGeos), bronzeMat);
  spokeLinesMesh.name = 'map_radial_spokes_relief';
  mapGroup.add(spokeLinesMesh);

  // Central embossed brass compass hub
  var centerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.029, 0.010, 20), brassMat);
  centerHub.name = 'map_center_boss';
  centerHub.position.y = 0.035;
  mapGroup.add(centerHub);
  var centerGem = new THREE.Mesh(new THREE.SphereGeometry(0.011, 14, 10), verdigrisMat);
  centerGem.name = 'map_center_verdigris_cabochon';
  centerGem.scale.set(1, 0.55, 1);
  centerGem.position.y = 0.040;
  mapGroup.add(centerGem);

  // Decorative brass corner ornaments flanking the circular map plate on left & right wings
  for (var ws = -1; ws <= 1; ws += 2) {
    var wingX = ws * 0.51;
    var plate = addBox(tableGroup, 'table_wing_inlay_' + (ws < 0 ? 'l' : 'r'), 0.22, 0.008, 0.44, wingX, TT / 2 + 0.004, -0.03, woodMat, 0.003);
    // Subtle verdigris decorative medallion on upper wing
    var wMed = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.008, 18), verdigrisMat);
    wMed.name = 'wing_medallion_' + (ws < 0 ? 'l' : 'r');
    wMed.position.set(wingX, TT / 2 + 0.010, -0.15);
    tableGroup.add(wMed);
    var wRing = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.0045, 8, 24), brassMat);
    wRing.name = 'wing_medallion_ring_' + (ws < 0 ? 'l' : 'r');
    wRing.rotation.x = Math.PI / 2;
    wRing.position.set(wingX, TT / 2 + 0.0155, -0.15);
    tableGroup.add(wRing);
  }

  // =========================================================================
  // 5. TWO ROLLED CREAM PARCHMENT SCROLLS TIED WITH TEAL RIBBON (LOWER LEDGE)
  // =========================================================================
  function createRolledScroll(name, length, radius, x, z, rotY) {
    var sg = new THREE.Group();
    sg.name = name;
    sg.position.set(x, TT / 2 + radius + 0.001, z);
    sg.rotation.y = rotY;
    tableGroup.add(sg);

    // Outer rolled parchment cylinder
    var bodyGeo = new THREE.CylinderGeometry(radius, radius, length, 24);
    bodyGeo.rotateZ(Math.PI / 2);
    var body = new THREE.Mesh(bodyGeo, parchmentMat);
    body.name = name + '_body';
    sg.add(body);

    // Recessed darker inner spiral core visible at both scroll ends
    var coreGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, length + 0.004, 18);
    coreGeo.rotateZ(Math.PI / 2);
    var core = new THREE.Mesh(coreGeo, woodDarkMat);
    core.name = name + '_inner_core';
    sg.add(core);

    // Subtle paper edge overlap lip along the length
    var lip = addBox(sg, name + '_paper_edge', length - 0.006, 0.0035, 0.007, 0, radius * 0.92, -radius * 0.35, parchmentMat, 0.001);

    // Teal ribbon band wrapped around the center
    var bandGeo = new THREE.CylinderGeometry(radius + 0.0028, radius + 0.0028, 0.022, 24);
    bandGeo.rotateZ(Math.PI / 2);
    var band = new THREE.Mesh(bandGeo, ribbonMat);
    band.name = name + '_teal_ribbon_band';
    sg.add(band);

    // Neat knot + two small ribbon bow loops + two short tails resting on top
    var knot = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 10, 8), ribbonMat);
    knot.name = name + '_ribbon_knot';
    knot.scale.set(1.1, 0.75, 1.0);
    knot.position.set(0, radius + 0.0045, 0);
    sg.add(knot);

    for (var bs = -1; bs <= 1; bs += 2) {
      var loopGeo = new THREE.TorusGeometry(0.011, 0.0036, 8, 16);
      var loop = new THREE.Mesh(loopGeo, ribbonMat);
      loop.name = name + '_bow_loop_' + (bs < 0 ? 'l' : 'r');
      loop.position.set(bs * 0.012, radius + 0.007, -0.002);
      loop.rotation.set(0.35, bs * 0.35, bs * 0.45);
      loop.scale.set(1.2, 0.75, 0.8);
      sg.add(loop);

      var tail = addBox(sg, name + '_bow_tail_' + (bs < 0 ? 'l' : 'r'), 0.010, 0.0026, 0.028,
        bs * 0.009, radius + 0.003, 0.016, ribbonMat, 0.001);
      tail.rotation.y = bs * 0.32;
      tail.rotation.x = 0.25;
    }
    return sg;
  }

  // Two scrolls tucked neatly on the lower-right corner ledge against the raised front lip
  createRolledScroll('parchment_scroll_front', 0.25, 0.021, 0.50, TD / 2 - 0.088, 0.04);
  createRolledScroll('parchment_scroll_back',  0.22, 0.019, 0.52, TD / 2 - 0.136, -0.07);

  // =========================================================================
  // 6. SINGLE-DRAW-CALL INSTANCED BRASS RIVETS (ALL BRACKETS + MAP BEZEL)
  // =========================================================================
  if (rivetMatrices.length > 0) {
    var rivetGeo = new THREE.SphereGeometry(0.0052, 10, 8);
    var rivets = new THREE.InstancedMesh(rivetGeo, brassMat, rivetMatrices.length);
    rivets.name = 'brass_rivets_instanced';
    for (var ri2 = 0; ri2 < rivetMatrices.length; ri2++) {
      rivets.setMatrixAt(ri2, rivetMatrices[ri2]);
    }
    root.add(rivets);
  }

  return root;
};
