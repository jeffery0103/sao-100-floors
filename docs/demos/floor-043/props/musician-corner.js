import * as _THREE_REF from './lite-three.js';
import { StudioKernel as _SharedKernel } from './studio-kernel.js';
/**
 * SAO Floor 43 — Resting Street Musician's Wooden Corner Vignette (~1.12m W x 1.18m H)
 * Standalone Three.js 3D Procedural Asset Factory (zero external asset dependencies).
 *
 * Usage (ES Module):
 *   import * as THREE from 'three';
 *   import { createMusicianCornerAsset } from './sao_musician_corner_floor43.js';
 *   const corner = createMusicianCornerAsset({ THREE, finish: 'weathered', detail: 'medium', scale: 1 });
 *   scene.add(corner);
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

export function createMusicianCornerAsset(options) {
  options = options || {};
  var THREE = options.THREE || _THREE_REF;
  if (!THREE) throw new Error('createMusicianCornerAsset: pass { THREE } or load THREE globally.');
  var K = options.StudioKernel || _SharedKernel;

  var finish = options.finish || 'weathered';
  var detail = options.detail || 'medium';
  var seed = options.seed !== undefined ? options.seed : 4308;
  var scale = options.scale !== undefined ? options.scale : 1.0;

  var root = new THREE.Group();
  root.name = 'SAO_Floor43_Street_Musician_Corner';

  var texSize = detail === 'low' ? 256 : 512;
  var wLevel = finish === 'pristine' ? 0.14 : (finish === 'aged' ? 0.65 : 0.34);

  // =========================================================================
  // 1. CALIBRATED SAO FLOOR 43 PBR MATERIALS
  // =========================================================================
  function makePBR(name, spec, wearMul, seedOff, rep, normalStr, sz) {
    var m = K.createFastWeatheredPBR(spec, {
      size: sz || texSize,
      wearAmount: wLevel * (wearMul !== undefined ? wearMul : 1.0),
      seed: seed + seedOff,
      repeat: rep || 2,
      cacheKey: 'musician_' + name + '_' + finish + '_' + (sz || texSize)
    }).material;
    m.name = name;
    if (m.normalScale && normalStr !== undefined) m.normalScale.set(normalStr, normalStr);
    return m;
  }

  // Dark chestnut carved timber for stool, music stand & lute bowl (#5E3522)
  var chestnutMat = makePBR('dark_chestnut_timber', {
    baseHex: 0x5e3522, darkHex: 0x3b1e12, edgeHex: 0x8a563b, grimeHex: 0x321c12,
    metalness: 0.0, roughRange: [0.48, 0.72], grainType: 'wood'
  }, 0.75, 1, 2, 0.36);

  // Warm honey-spruce wood for the lute soundboard (#D29B5E)
  var spruceMat = makePBR('warm_lute_spruce', {
    baseHex: 0xd49c5e, darkHex: 0xa36e36, edgeHex: 0xedc18a, grimeHex: 0x805428,
    metalness: 0.0, roughRange: [0.40, 0.60], grainType: 'wood'
  }, 0.50, 2, 2, 0.24);

  // Deep ebony-chestnut for lute fretboard, bridge & recessed soundhole
  var ebonyMat = makePBR('lute_ebony_trim', {
    baseHex: 0x2b1b14, darkHex: 0x170d09, edgeHex: 0x4d3326, grimeHex: 0x1a110d,
    metalness: 0.0, roughRange: [0.45, 0.65], grainType: 'wood'
  }, 0.40, 3, 2, 0.20, 256);

  // Warm brushed brass hardware, coins, pegs & rivets (#ECAF62)
  var brassMat = makePBR('warm_brushed_brass', {
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfae0ad, grimeHex: 0x6e4e26,
    metalness: 0.90, roughRange: [0.20, 0.38], grainType: 'brushed'
  }, 0.55, 4, 2, 0.20);

  // Aged verdigris oxidized copper accents & pouch cord (#51AFA1)
  var verdigrisMat = makePBR('aged_verdigris_accent', {
    baseHex: 0x51afa1, darkHex: 0x2f6e64, edgeHex: 0x88d4c8, grimeHex: 0x3b4d48,
    metalness: 0.42, roughRange: [0.42, 0.66], grainType: 'patina'
  }, 0.85, 5, 2, 0.30);

  // Supple warm leather for the coin pouch (#7C4524)
  var leatherMat = makePBR('coin_pouch_leather', {
    baseHex: 0x7c4524, darkHex: 0x4f2912, edgeHex: 0xad6d42, grimeHex: 0x3d2010,
    metalness: 0.0, roughRange: [0.58, 0.80], grainType: 'fabric'
  }, 0.65, 6, 2, 0.38, 256);

  // Blank warm cream parchment sheet pages (#F3E6CE)
  var parchmentMat = makePBR('blank_cream_sheet_pages', {
    baseHex: 0xf4e7cf, darkHex: 0xdccaa8, edgeHex: 0xfff8eb, grimeHex: 0xc2af8e,
    metalness: 0.0, roughRange: [0.76, 0.92], grainType: 'fabric'
  }, 0.30, 7, 1, 0.18, 256);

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

  var segCirc = detail === 'low' ? 18 : (detail === 'high' ? 32 : 24);

  // =========================================================================
  // 2. SMALL ROUND STURDY THREE-LEGGED CHESTNUT WOOD STOOL
  // =========================================================================
  var stoolGroup = new THREE.Group();
  stoolGroup.name = 'three_legged_chestnut_stool';
  stoolGroup.position.set(0.22, 0, 0.08);
  root.add(stoolGroup);

  var STOOL_H = 0.475;
  var STOOL_R = 0.205;
  var stoolWoodGeos = [];
  var stoolBrassGeos = [];

  // Thick round chestnut wood seat (top at y = STOOL_H)
  stoolWoodGeos.push(xformGeo(new THREE.CylinderGeometry(STOOL_R, STOOL_R - 0.008, 0.046, segCirc), 0, STOOL_H - 0.023, 0));
  // Subtle rounded bevel ring around seat edge
  stoolWoodGeos.push(xformGeo(new THREE.TorusGeometry(STOOL_R - 0.008, 0.016, 10, segCirc), 0, STOOL_H - 0.014, 0, Math.PI / 2, 0, 0));
  // Under-seat octagonal wooden apron hub
  stoolWoodGeos.push(xformGeo(new THREE.CylinderGeometry(0.142, 0.132, 0.036, 16), 0, STOOL_H - 0.056, 0));
  // Warm brushed brass trim band around stool seat rim
  stoolBrassGeos.push(xformGeo(new THREE.TorusGeometry(STOOL_R + 0.004, 0.007, 8, segCirc), 0, STOOL_H - 0.026, 0, Math.PI / 2, 0, 0));

  // 3 Sturdy Thick Splayed Chestnut Legs resting flat on y = 0 with brass ferrules
  for (var sl = 0; sl < 3; sl++) {
    var ang = (sl / 3) * Math.PI * 2 + Math.PI / 6;
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var legPts = [
      [ca * 0.118, STOOL_H - 0.045, sa * 0.118],
      [ca * 0.155, STOOL_H * 0.55,  sa * 0.155],
      [ca * 0.208, 0.018,           sa * 0.208]
    ];
    stoolWoodGeos.push(makeTube(legPts, 0.024, 14, 10));

    // Brass ferrule foot pad resting flat on y = 0
    var sFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.024, 12), brassMat);
    sFoot.name = 'stool_brass_foot_' + sl;
    sFoot.position.set(ca * 0.208, 0.012, sa * 0.208);
    sFoot.userData.isFoot = true;
    stoolGroup.add(sFoot);
  }

  // Sturdy circular chestnut stretcher ring tying all 3 legs together at y = 0.165m
  stoolWoodGeos.push(xformGeo(new THREE.TorusGeometry(0.175, 0.015, 10, segCirc), 0, 0.165, 0, Math.PI / 2, 0, 0));

  var stoolWoodMesh = new THREE.Mesh(mergeGeos(stoolWoodGeos), chestnutMat);
  stoolWoodMesh.name = 'stool_chestnut_body_and_legs';
  stoolGroup.add(stoolWoodMesh);

  var stoolBrassMesh = new THREE.Mesh(mergeGeos(stoolBrassGeos), brassMat);
  stoolBrassMesh.name = 'stool_brass_trim';
  stoolGroup.add(stoolBrassMesh);

  // =========================================================================
  // 3. TINY LEATHER COIN POUCH + BRASS COINS ON THE STOOL EDGE
  // =========================================================================
  var pouchGroup = new THREE.Group();
  pouchGroup.name = 'leather_coin_pouch_on_stool';
  pouchGroup.position.set(0.088, STOOL_H - 0.004, 0.082); // Seated 4mm into stool top
  stoolGroup.add(pouchGroup);

  var pouchLeatherGeos = [];
  // Plump gathered leather belly + ruffled drawstring top collar
  pouchLeatherGeos.push(xformGeo(new THREE.SphereGeometry(0.056, 18, 12), 0, 0.044, 0, 0, 0, 0, 1.08, 0.84, 1.0));
  pouchLeatherGeos.push(xformGeo(new THREE.CylinderGeometry(0.038, 0.024, 0.028, 16), 0, 0.095, 0));
  var pouchMesh = new THREE.Mesh(mergeGeos(pouchLeatherGeos), leatherMat);
  pouchMesh.name = 'coin_pouch_leather_body';
  pouchGroup.add(pouchMesh);

  // Verdigris/teal drawstring cord & knot tassels cinched around pouch neck
  var cordGeos = [];
  cordGeos.push(xformGeo(new THREE.TorusGeometry(0.028, 0.0065, 8, 18), 0, 0.084, 0, Math.PI / 2, 0, 0));
  cordGeos.push(makeTube([[0.024, 0.084, 0.015], [0.044, 0.068, 0.032], [0.052, 0.042, 0.038]], 0.0045, 10, 6));
  cordGeos.push(makeTube([[0.014, 0.084, 0.025], [0.026, 0.065, 0.048], [0.032, 0.036, 0.054]], 0.0045, 10, 6));
  var cordMesh = new THREE.Mesh(mergeGeos(cordGeos), verdigrisMat);
  cordMesh.name = 'coin_pouch_teal_drawstring';
  pouchGroup.add(cordMesh);

  // 3 tiny warm brass coins resting neatly right beside the pouch on the stool top
  var coinGeos = [];
  coinGeos.push(xformGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.0045, 14), -0.058, 0.0045,  0.042));
  coinGeos.push(xformGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.0045, 14), -0.042, 0.0045,  0.056));
  coinGeos.push(xformGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.0045, 14), -0.050, 0.0090,  0.049, 0.08, 0, -0.06));
  var coinsMesh = new THREE.Mesh(mergeGeos(coinGeos), brassMat);
  coinsMesh.name = 'stool_brass_coins';
  pouchGroup.add(coinsMesh);

  // =========================================================================
  // 4. PEAR-SHAPED CARVED WOODEN LUTE / MANDOLIN LEANING AGAINST STOOL SIDE
  // =========================================================================
  // Built in local lute space (bottom resting at y=0, body extends y=0..0.42, thick neck y=0.40..0.76, angled pegbox y=0.76..0.90)
  var luteGroup = new THREE.Group();
  luteGroup.name = 'carved_wooden_lute';
  // Bottom sits firmly on y = 0 at (-0.09, 0, 0.18), leaning back-right so upper body/neck rests cleanly against stool side!
  luteGroup.position.set(-0.145, 0.0934, 0.220);
  luteGroup.rotation.set(-0.22, 0.44, -0.32);
  root.add(luteGroup);

  var luteBowlGeos = [];
  var luteTopGeos = [];
  var luteEbonyGeos = [];
  var luteBrassGeos = [];
  var luteVerdigrisGeos = [];

  // Pear-shaped vaulted dark chestnut lute bowl (deep rounded back + tapered upper shoulder)
  luteBowlGeos.push(xformGeo(new THREE.SphereGeometry(0.148, 24, 18), 0, 0.158, -0.015, 0, 0, 0, 1.0, 1.15, 0.72));
  luteBowlGeos.push(xformGeo(new THREE.CylinderGeometry(0.042, 0.125, 0.195, 22), 0, 0.315, -0.010, 0, 0, 0, 1.0, 1.0, 0.68));
  // Solid thick carved chestnut neck (thick & clean for 3D conversion!)
  luteBowlGeos.push(xformGeo(K.createBeveledBoxGeometry(0.056, 0.365, 0.036, 0.007, 1), 0, 0.565, 0.012));
  // Classic gently angled-back pegbox head at top of neck
  luteBowlGeos.push(xformGeo(K.createBeveledBoxGeometry(0.062, 0.165, 0.032, 0.006, 1), 0, 0.805, -0.022, -0.45, 0, 0));

  // Warm honey-spruce pear-shaped flat soundboard face (+Z front)
  luteTopGeos.push(xformGeo(new THREE.SphereGeometry(0.140, 24, 14), 0, 0.160, 0.048, 0, 0, 0, 1.0, 1.14, 0.14));
  luteTopGeos.push(xformGeo(new THREE.CylinderGeometry(0.038, 0.118, 0.185, 20), 0, 0.315, 0.044, 0, 0, 0, 1.0, 1.0, 0.18));

  // Ebony fretboard running smoothly up the thick neck + recessed circular sound-hole + bridge
  luteEbonyGeos.push(xformGeo(K.createBeveledBoxGeometry(0.048, 0.360, 0.012, 0.003, 1), 0, 0.565, 0.032));
  luteEbonyGeos.push(xformGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.012, 20), 0, 0.215, 0.064, Math.PI / 2, 0, 0));
  luteEbonyGeos.push(xformGeo(K.createBeveledBoxGeometry(0.115, 0.022, 0.018, 0.004, 1), 0, 0.105, 0.068));

  // Ornate brass & verdigris rosette ring around sound-hole + brass tailpiece + 6 solid brass tuning pegs
  luteBrassGeos.push(xformGeo(new THREE.TorusGeometry(0.048, 0.007, 8, 22), 0, 0.215, 0.068));
  luteVerdigrisGeos.push(xformGeo(new THREE.TorusGeometry(0.038, 0.0055, 8, 20), 0, 0.215, 0.070));
  // Bottom brass end-button resting cleanly at floor contact
  luteBrassGeos.push(xformGeo(new THREE.SphereGeometry(0.016, 12, 10), 0, 0.003, 0.005));
  // Subtle brass bridge saddle & 4 thicker-than-hair stylized brass strings (solid 3D rods)
  for (var st = -1.5; st <= 1.5; st += 1.0) {
    luteBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.0024, 0.0024, 0.615, 6), st * 0.009, 0.415, 0.050, 0.042, 0, 0));
  }
  // 6 solid brass tuning pegs (3 on each side of the angled pegbox)
  for (var ps = -1; ps <= 1; ps += 2) {
    for (var pi = 0; pi < 3; pi++) {
      var py = 0.765 + pi * 0.038;
      var pz = -0.006 - pi * 0.018;
      luteBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.042, 8), ps * 0.045, py, pz, 0, 0, Math.PI / 2));
      luteBrassGeos.push(xformGeo(new THREE.SphereGeometry(0.011, 8, 6), ps * 0.068, py, pz));
    }
  }

  var luteBowlMesh = new THREE.Mesh(mergeGeos(luteBowlGeos), chestnutMat);
  luteBowlMesh.name = 'lute_carved_chestnut_bowl_and_neck';
  luteBowlMesh.userData.isFoot = true;
  luteGroup.add(luteBowlMesh);

  var luteTopMesh = new THREE.Mesh(mergeGeos(luteTopGeos), spruceMat);
  luteTopMesh.name = 'lute_spruce_soundboard';
  luteGroup.add(luteTopMesh);

  var luteEbonyMesh = new THREE.Mesh(mergeGeos(luteEbonyGeos), ebonyMat);
  luteEbonyMesh.name = 'lute_fretboard_and_bridge';
  luteGroup.add(luteEbonyMesh);

  var luteBrassMesh = new THREE.Mesh(mergeGeos(luteBrassGeos), brassMat);
  luteBrassMesh.name = 'lute_brass_rosette_pegs_and_strings';
  luteGroup.add(luteBrassMesh);

  var luteVerdigrisMesh = new THREE.Mesh(mergeGeos(luteVerdigrisGeos), verdigrisMat);
  luteVerdigrisMesh.name = 'lute_verdigris_rosette_inlay';
  luteGroup.add(luteVerdigrisMesh);

  // =========================================================================
  // 5. COMPACT WOODEN MUSIC STAND HOLDING BLANK CREAM SHEET PAGES
  // =========================================================================
  var standGroup = new THREE.Group();
  standGroup.name = 'wooden_music_stand';
  standGroup.position.set(-0.48, 0, -0.25);
  standGroup.rotation.y = 0.42; // Angled warmly toward the musician's stool
  root.add(standGroup);

  var standWoodGeos = [];
  var standBrassGeos = [];
  var standVerdigrisGeos = [];

  // 3 Sturdy Thick Curved Chestnut Tripod Legs resting flat on y = 0 with brass feet
  for (var tl = 0; tl < 3; tl++) {
    var tang = (tl / 3) * Math.PI * 2 + Math.PI / 6;
    var tca = Math.cos(tang), tsa = Math.sin(tang);
    var tLegPts = [
      [tca * 0.036, 0.245, tsa * 0.036],
      [tca * 0.115, 0.185, tsa * 0.115],
      [tca * 0.185, 0.068, tsa * 0.185],
      [tca * 0.212, 0.016, tsa * 0.212]
    ];
    standWoodGeos.push(makeTube(tLegPts, 0.020, 14, 10));

    var tFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.022, 12), brassMat);
    tFoot.name = 'stand_brass_foot_' + tl;
    tFoot.position.set(tca * 0.212, 0.011, tsa * 0.212);
    tFoot.userData.isFoot = true;
    standGroup.add(tFoot);
  }

  // Turned sturdy chestnut vertical column + verdigris height-adjustment collar + brass thumbscrew
  standWoodGeos.push(xformGeo(new THREE.CylinderGeometry(0.038, 0.048, 0.165, 18), 0, 0.245, 0));
  standWoodGeos.push(xformGeo(new THREE.CylinderGeometry(0.026, 0.034, 0.422, 18), 0, 0.535, 0));
  standVerdigrisGeos.push(xformGeo(new THREE.CylinderGeometry(0.032, 0.034, 0.064, 18), 0, 0.775, 0));
  // Brass thumbscrew lock knob on verdigris collar
  standBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.042, 10), 0.042, 0.775, 0, 0, 0, Math.PI / 2));
  standBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12), 0.062, 0.775, 0, 0, 0, Math.PI / 2));
  // Upper brass extension rod rising into tilted music desk
  standBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.165, 14), 0, 0.885, 0));

  // Tilted Carved Chestnut Music Desk (centered at y = 0.96m, tilted back ~32 deg for comfortable reading)
  var DESK_Y = 0.975;
  var DESK_TILT = -0.56; // Tilted backward so front face (+Z) faces up & forward
  var deskGroup = new THREE.Group();
  deskGroup.name = 'music_stand_tilted_desk';
  deskGroup.position.set(0, DESK_Y, 0.01);
  deskGroup.rotation.x = DESK_TILT;
  standGroup.add(deskGroup);

  var deskWoodGeos = [];
  var deskBrassGeos = [];
  var sheetGeos = [];

  // Solid chestnut music desk backing board (0.43m wide x 0.30m tall) + raised bottom page ledge
  deskWoodGeos.push(xformGeo(K.createBeveledBoxGeometry(0.43, 0.30, 0.020, 0.005, 1), 0, 0, 0));
  deskWoodGeos.push(xformGeo(K.createBeveledBoxGeometry(0.44, 0.024, 0.056, 0.005, 1), 0, -0.144, 0.026));
  // Decorative carved lyre/scroll top crest on music desk
  deskWoodGeos.push(xformGeo(new THREE.CylinderGeometry(0.036, 0.046, 0.018, 16), 0, 0.158, 0, Math.PI / 2, 0, 0));
  // Brass corner brackets & page-holder clips on desk
  for (var dx = -1; dx <= 1; dx += 2) {
    deskBrassGeos.push(xformGeo(K.createBeveledBoxGeometry(0.048, 0.048, 0.024, 0.003, 1), dx * 0.194,  0.128, 0.002));
    deskBrassGeos.push(xformGeo(K.createBeveledBoxGeometry(0.048, 0.048, 0.024, 0.003, 1), dx * 0.194, -0.128, 0.002));
    // Small brass page-holder clip pins on lower ledge
    deskBrassGeos.push(xformGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.042, 8), dx * 0.115, -0.118, 0.032));
  }

  // Open Blank Cream Sheet Pages (left & right slightly angled open pages — completely blank, NO text!)
  sheetGeos.push(xformGeo(K.createBeveledBoxGeometry(0.175, 0.245, 0.008, 0.002, 1), -0.090, -0.006, 0.018, 0,  0.07, 0));
  sheetGeos.push(xformGeo(K.createBeveledBoxGeometry(0.175, 0.245, 0.008, 0.002, 1),  0.090, -0.006, 0.018, 0, -0.07, 0));
  // Subtle second stacked sheet layer beneath for realistic page thickness
  sheetGeos.push(xformGeo(K.createBeveledBoxGeometry(0.352, 0.242, 0.007, 0.002, 1),  0.000, -0.008, 0.013));

  var deskWoodMesh = new THREE.Mesh(mergeGeos(deskWoodGeos), chestnutMat);
  deskWoodMesh.name = 'music_desk_chestnut_board';
  deskGroup.add(deskWoodMesh);

  var deskBrassMesh = new THREE.Mesh(mergeGeos(deskBrassGeos), brassMat);
  deskBrassMesh.name = 'music_desk_brass_brackets';
  deskGroup.add(deskBrassMesh);

  var sheetMesh = new THREE.Mesh(mergeGeos(sheetGeos), parchmentMat);
  sheetMesh.name = 'blank_cream_sheet_music_pages';
  deskGroup.add(sheetMesh);

  // Finalize stand base meshes
  var standWoodMesh = new THREE.Mesh(mergeGeos(standWoodGeos), chestnutMat);
  standWoodMesh.name = 'music_stand_chestnut_tripod';
  standGroup.add(standWoodMesh);

  var standBrassMesh = new THREE.Mesh(mergeGeos(standBrassGeos), brassMat);
  standBrassMesh.name = 'music_stand_brass_rod_and_knob';
  standGroup.add(standBrassMesh);

  var standVerdigrisMesh = new THREE.Mesh(mergeGeos(standVerdigrisGeos), verdigrisMat);
  standVerdigrisMesh.name = 'music_stand_verdigris_collar';
  standGroup.add(standVerdigrisMesh);

  // Apply requested uniform scale
  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  // =========================================================================
  // 6. COMPILE, SELF-HEAL & RETURN
  // =========================================================================
  root.userData.spec = {
    assetName: 'SAO_Floor43_Street_Musician_Corner',
    footprintMeters: { width: 1.15, height: 1.14, depth: 0.82 },
    finish: finish,
    detail: detail,
    seed: seed
  };

  var compiled = K.compileAndHealAsset(root);
  return compiled.root;
}

export default createMusicianCornerAsset;
