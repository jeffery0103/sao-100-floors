import { StudioKernel as _SK } from './studio-kernel.js';
import * as THREE from './lite-three.js';

function makeFallbackPBR(spec) {
  const rough = Array.isArray(spec.roughRange)
    ? (spec.roughRange[0] + spec.roughRange[1]) * 0.5
    : 0.55;
  return {
    material: new THREE.MeshStandardMaterial({
      color: spec.baseHex,
      metalness: spec.metalness || 0.0,
      roughness: rough
    })
  };
}

function getKernel() {
  return _SK;
  return {
    createFastWeatheredPBR: (spec) => makeFallbackPBR(spec),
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

// SAO Floor 43 — Large Decorative Glazed Terracotta Plaza Planter Urn (~0.85m wide, ~1.05m tall)
// Warm ochre-and-teal hand-thrown ceramic belly with riveted bronze side ring handles
// and cream limestone pedestal foot, planted with lush compact sage foliage and clusters
// of soft peach-pink and cream star-shaped flowers.
// Pure-code Three.js procedural factory using StudioKernel v6.3.

export function createPlanterUrnAsset(options = {}) {
  options = options || {};
  var K = getKernel();
  var finish = options.finish || 'weathered';
  var detail = options.detail || 'medium';
  var seed = options.seed !== undefined ? options.seed : 4309;
  var scale = options.scale !== undefined ? options.scale : 1.0;

  var root = new THREE.Group();
  root.name = 'SAO_Floor43_Glazed_Terracotta_Planter_Urn';

  var texSize = detail === 'low' ? 256 : 512;
  var wLevel = finish === 'pristine' ? 0.14 : (finish === 'aged' ? 0.65 : 0.32);

  // =========================================================================
  // 1. CALIBRATED SAO FLOOR 43 PBR MATERIALS
  // =========================================================================
  function makePBR(name, spec, wearMul, seedOff, rep, normalStr, sz) {
    var m = K.createFastWeatheredPBR(spec, {
      size: sz || texSize,
      wearAmount: wLevel * (wearMul !== undefined ? wearMul : 1.0),
      seed: seed + seedOff,
      repeat: rep || 2,
      cacheKey: 'urn_' + name + '_' + finish + '_' + (sz || texSize)
    }).material;
    m.name = name;
    if (m.normalScale && normalStr !== undefined) m.normalScale.set(normalStr, normalStr);
    return m;
  }

  // Sun-warmed cream limestone pedestal foot (#EAD1AD)
  var limestoneMat = makePBR('cream_limestone_foot', {
    baseHex: 0xead1ad, darkHex: 0xc2a57e, edgeHex: 0xf7e7ce, grimeHex: 0x9e8b70,
    metalness: 0.0, roughRange: [0.64, 0.86], grainType: 'stone'
  }, 0.85, 1, 2, 0.42);

  // Warm glazed ochre-terracotta hand-thrown ceramic belly (#C97B42)
  var ochreGlazeMat = makePBR('glazed_ochre_terracotta', {
    baseHex: 0xc97b42, darkHex: 0x8f4d20, edgeHex: 0xeba973, grimeHex: 0x784422,
    metalness: 0.04, roughRange: [0.24, 0.42], grainType: 'stone'
  }, 0.45, 2, 2, 0.22);

  // Glazed teal / verdigris ceramic shoulder dip (#51AFA1)
  var tealGlazeMat = makePBR('glazed_teal_ceramic', {
    baseHex: 0x4ca89b, darkHex: 0x2b7066, edgeHex: 0x85d4c8, grimeHex: 0x2f544e,
    metalness: 0.06, roughRange: [0.18, 0.34], grainType: 'patina'
  }, 0.35, 3, 2, 0.18);

  // Dark bronze side ring handles & boss plates (#4C3625)
  var bronzeMat = makePBR('riveted_dark_bronze', {
    baseHex: 0x4c3625, darkHex: 0x2b1d13, edgeHex: 0x856343, grimeHex: 0x303b35,
    metalness: 0.85, roughRange: [0.32, 0.52], grainType: 'cast'
  }, 0.80, 4, 2, 0.28);

  // Warm brushed brass trim rings, flower centers & rivets (#ECAF62)
  var brassMat = makePBR('warm_brushed_brass', {
    baseHex: 0xecaf62, darkHex: 0x9c6d32, edgeHex: 0xfae0ad, grimeHex: 0x6e4e26,
    metalness: 0.88, roughRange: [0.22, 0.40], grainType: 'brushed'
  }, 0.50, 5, 2, 0.20, 256);

  // Rich dark soil mound inside urn
  var soilMat = makePBR('rich_potting_soil', {
    baseHex: 0x4a3424, darkHex: 0x2b1c12, edgeHex: 0x6b4e38, grimeHex: 0x24170f,
    metalness: 0.0, roughRange: [0.85, 0.96], grainType: 'stone'
  }, 0.80, 6, 3, 0.50, 256);

  // Lush sage-green foliage (mid-tone & deep-tone for Ghibli botanical depth)
  var sageLightMat = makePBR('lush_sage_foliage', {
    baseHex: 0x7ea176, darkHex: 0x51704b, edgeHex: 0xa8c99e, grimeHex: 0x465e41,
    metalness: 0.0, roughRange: [0.58, 0.78], grainType: 'fabric'
  }, 0.30, 7, 2, 0.28, 256);

  var sageDarkMat = makePBR('deep_sage_foliage', {
    baseHex: 0x5c7d56, darkHex: 0x395434, edgeHex: 0x82a67b, grimeHex: 0x32472e,
    metalness: 0.0, roughRange: [0.62, 0.82], grainType: 'fabric'
  }, 0.35, 8, 2, 0.30, 256);

  // Soft pastel peach-pink star-shaped flowers (#F2A99B)
  var peachFlowerMat = makePBR('pastel_peach_blossom', {
    baseHex: 0xf2a99b, darkHex: 0xd17e6f, edgeHex: 0xffd6ce, grimeHex: 0xbf7467,
    metalness: 0.0, roughRange: [0.46, 0.64], grainType: 'fabric'
  }, 0.15, 9, 1, 0.14, 256);

  // Soft buttercream star-shaped flowers (#F7E8C6)
  var creamFlowerMat = makePBR('buttercream_blossom', {
    baseHex: 0xf7e8c6, darkHex: 0xdcc79b, edgeHex: 0xfff8e6, grimeHex: 0xc9b489,
    metalness: 0.0, roughRange: [0.46, 0.64], grainType: 'fabric'
  }, 0.15, 10, 1, 0.14, 256);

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

  var rngState = seed * 1664525 + 1013904223;
  function rand() {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  }

  var segCirc = detail === 'low' ? 22 : (detail === 'high' ? 40 : 32);
  var OCT_ROT = Math.PI / 8;

  // =========================================================================
  // 2. CREAM LIMESTONE PEDESTAL FOOT (resting flat on y = 0)
  // =========================================================================
  var stoneGeos = [];
  // Stepped octagonal limestone foot resting flat on y = 0
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.285, 0.298, 0.068, 8), 0, 0.034, 0, 0, OCT_ROT, 0));
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.232, 0.268, 0.048, 8), 0, 0.090, 0, 0, OCT_ROT, 0));
  // Round carved stone pedestal collar cradling the urn base
  stoneGeos.push(xformGeo(new THREE.CylinderGeometry(0.205, 0.222, 0.064, segCirc), 0, 0.144, 0));

  var stoneMesh = new THREE.Mesh(mergeGeos(stoneGeos), limestoneMat);
  stoneMesh.name = 'urn_limestone_pedestal_foot';
  stoneMesh.userData.isFoot = true;
  root.add(stoneMesh);

  // =========================================================================
  // 3. WARM OCHRE & TEAL HAND-THROWN GLAZED TERRACOTTA BELLY (y = 0.17 -> 0.68m)
  // =========================================================================
  var ochreGeos = [];
  var tealGeos = [];
  var brassGeos = [];
  var bronzeGeos = [];

  // Hand-thrown warm ochre ceramic lower-to-mid urn belly (smoothly layered turned profile)
  ochreGeos.push(xformGeo(new THREE.CylinderGeometry(0.242, 0.192, 0.088, segCirc), 0, 0.214, 0));
  // Plump hand-thrown ochre ceramic belly bulb (R = 0.348m at y = 0.41m)
  ochreGeos.push(xformGeo(new THREE.SphereGeometry(0.348, segCirc, 20), 0, 0.415, 0, 0, 0, 0, 1.0, 0.72, 1.0));
  // Subtle wheel-thrown horizontal pottery ribs around the ochre belly
  ochreGeos.push(xformGeo(new THREE.TorusGeometry(0.326, 0.008, 8, segCirc), 0, 0.335, 0, Math.PI / 2, 0, 0));
  ochreGeos.push(xformGeo(new THREE.TorusGeometry(0.344, 0.008, 8, segCirc), 0, 0.425, 0, Math.PI / 2, 0, 0));

  // Warm brushed brass decorative waist band separating ochre belly & teal glazed shoulder
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.333, 0.011, 10, segCirc), 0, 0.488, 0, Math.PI / 2, 0, 0));
  // Brass foot trim collar
  brassGeos.push(xformGeo(new THREE.TorusGeometry(0.206, 0.009, 8, segCirc), 0, 0.178, 0, Math.PI / 2, 0, 0));

  // Glazed Teal Ceramic Upper Shoulder, Neck & Thick Rolled Lip Rim (y = 0.48 -> 0.67m)
  tealGeos.push(xformGeo(new THREE.CylinderGeometry(0.278, 0.334, 0.105, segCirc), 0, 0.542, 0));
  tealGeos.push(xformGeo(new THREE.CylinderGeometry(0.308, 0.274, 0.068, segCirc), 0, 0.625, 0));
  // Thick hand-thrown rolled ceramic lip rim
  tealGeos.push(xformGeo(new THREE.TorusGeometry(0.304, 0.028, 12, segCirc), 0, 0.658, 0, Math.PI / 2, 0, 0));
  // Subtle scalloped glaze-drip medallions along the ochre-to-teal transition
  for (var gd = 0; gd < 16; gd++) {
    var gang = (gd / 16) * Math.PI * 2;
    tealGeos.push(xformGeo(new THREE.SphereGeometry(0.022, 10, 8), Math.cos(gang) * 0.336, 0.478, Math.sin(gang) * 0.336, 0, 0, 0, 1.0, 1.35, 1.0));
  }

  // Dark rich potting soil dome nestled inside the urn rim (top at y = 0.695m)
  var soilMesh = new THREE.Mesh(
    xformGeo(new THREE.SphereGeometry(0.295, 22, 12), 0, 0.635, 0, 0, 0, 0, 1.0, 0.28, 1.0),
    soilMat
  );
  soilMesh.name = 'urn_potting_soil_mound';
  root.add(soilMesh);

  // =========================================================================
  // 4. RIVETED BRONZE SIDE RING HANDLES (±X at y = 0.485m -> ~0.84m total width)
  // =========================================================================
  for (var hs = -1; hs <= 1; hs += 2) {
    var hx = hs * 0.338;
    // Sculpted circular dark bronze boss plate riveted to the urn shoulder
    bronzeGeos.push(xformGeo(new THREE.CylinderGeometry(0.064, 0.070, 0.024, 18), hx, 0.488, 0, 0, 0, Math.PI / 2));
    // Central ring-hanger lug
    bronzeGeos.push(xformGeo(new THREE.SphereGeometry(0.024, 12, 10), hx + hs * 0.018, 0.488, 0));
    // Heavy cast dark bronze hanging ring handle (swung slightly outward for crisp 3/4 silhouette)
    bronzeGeos.push(xformGeo(new THREE.TorusGeometry(0.068, 0.013, 10, 24), hx + hs * 0.036, 0.422, 0, 0, Math.PI / 2, hs * 0.22));

    // 4 warm brushed brass rivets around each bronze boss plate
    for (var hr = 0; hr < 4; hr++) {
      var hang = (hr / 4) * Math.PI * 2 + Math.PI / 4;
      pushRivet(hx + hs * 0.013, 0.488 + Math.cos(hang) * 0.048, Math.sin(hang) * 0.048, 0.85);
    }
  }

  // =========================================================================
  // 5. LUSH COMPACT SAGE FOLIAGE & SOFT PEACH-PINK / CREAM STAR-SHAPED FLOWERS
  // =========================================================================
  var sageLightGeos = [];
  var sageDarkGeos = [];
  var peachFlowerGeos = [];
  var creamFlowerGeos = [];

  // Core compact sage-green botanical dome (grounded solidly into soil mound)
  sageDarkGeos.push(xformGeo(new THREE.SphereGeometry(0.285, 20, 14), 0, 0.725, 0, 0, 0, 0, 1.12, 0.68, 1.12));

  // Layered rings of plump Ghibli-style sculpted sage leaf clusters around & atop the mound
  var leafRings = [
    { count: 16, r: 0.315, y: 0.705, sx: 0.072, sy: 0.046, sz: 0.115, tiltOut: 0.68 }, // spilling over rim
    { count: 14, r: 0.255, y: 0.785, sx: 0.074, sy: 0.048, sz: 0.112, tiltOut: 0.44 }, // mid lush tier
    { count: 10, r: 0.165, y: 0.875, sx: 0.074, sy: 0.050, sz: 0.106, tiltOut: 0.24 }, // upper crown tier
    { count:  6, r: 0.068, y: 0.940, sx: 0.068, sy: 0.048, sz: 0.092, tiltOut: 0.10 }  // top tuft
  ];

  for (var ri = 0; ri < leafRings.length; ri++) {
    var lr = leafRings[ri];
    for (var li = 0; li < lr.count; li++) {
      var ang = (li / lr.count) * Math.PI * 2 + ri * 0.37 + (rand() - 0.5) * 0.18;
      var rad = lr.r + (rand() - 0.5) * 0.032;
      var ly = lr.y + (rand() - 0.5) * 0.028;
      var leafGeo = new THREE.SphereGeometry(1.0, 10, 8);
      // Shape into a broad cupped botanical sage leaf
      xformGeo(leafGeo, 0, 0, 0, lr.tiltOut + (rand() - 0.5) * 0.18, 0, 0,
        lr.sx * (0.88 + rand() * 0.26),
        lr.sy * (0.88 + rand() * 0.24),
        lr.sz * (0.88 + rand() * 0.26)
      );
      xformGeo(leafGeo, Math.cos(ang) * rad, ly, Math.sin(ang) * rad, 0, -ang + Math.PI / 2, 0);
      if ((li + ri) % 2 === 0) { xformGeo(leafGeo, 0, 0.025, 0, 0, 0, 0, 1.045, 1.0, 1.045); sageLightGeos.push(leafGeo); }
      else sageDarkGeos.push(leafGeo);
    }
  }

  // Helper: Build a crisp, open 5-pointed star-shaped blossom (5 radiating petals + golden-brass center)
  function addStarFlower(targetGeos, x, y, z, normalYaw, tiltOut, flowerScale) {
    var sc = (flowerScale || 1.0) * 1.38;
    var petalGeosLocal = [];
    for (var p = 0; p < 5; p++) {
      var pang = (p / 5) * Math.PI * 2;
      // Wide open tapered pointed star petal radiating horizontally in XZ (tilted slightly upward +0.22 rad)
      var pet = new THREE.CylinderGeometry(0.003 * sc, 0.019 * sc, 0.056 * sc, 6);
      xformGeo(pet, 0, 0.026 * sc, 0, 0, 0, 0, 1.0, 1.0, 0.36);
      // First lay petal radially outward along +Z (rotateX +PI/2 - 0.22), then fan around Y by pang
      xformGeo(pet, 0, 0, 0, Math.PI / 2 - 0.22, 0, 0);
      xformGeo(pet, 0, 0, 0, 0, pang, 0);
      petalGeosLocal.push(pet);
    }
    var mergedPetals = mergeGeos(petalGeosLocal);
    // Orient blossom outward along mound normal
    xformGeo(mergedPetals, 0, 0, 0, tiltOut, 0, 0);
    xformGeo(mergedPetals, x, y, z, 0, -normalYaw + Math.PI / 2, 0);
    targetGeos.push(mergedPetals);

    // Warm golden-brass stamen center bead
    var center = new THREE.SphereGeometry(0.013 * sc, 8, 6);
    xformGeo(center, 0, 0.009 * sc, 0);
    xformGeo(center, 0, 0, 0, tiltOut, 0, 0);
    xformGeo(center, x, y, z, 0, -normalYaw + Math.PI / 2, 0);
    brassGeos.push(center);

    // Green botanical calyx cup & sturdy stem plunging straight down into the sage foliage dome (zero floating!)
    var calyx = new THREE.CylinderGeometry(0.016 * sc, 0.008 * sc, 0.018 * sc, 8);
    xformGeo(calyx, 0, -0.008 * sc, 0);
    xformGeo(calyx, 0, 0, 0, tiltOut, 0, 0);
    xformGeo(calyx, x, y, z, 0, -normalYaw + Math.PI / 2, 0);
    sageDarkGeos.push(calyx);

    var stem = new THREE.CylinderGeometry(0.0065 * sc, 0.0075 * sc, 0.095, 6);
    xformGeo(stem, 0, -0.052, 0);
    xformGeo(stem, 0, 0, 0, tiltOut, 0, 0);
    xformGeo(stem, x, y, z, 0, -normalYaw + Math.PI / 2, 0);
    sageDarkGeos.push(stem);
  }

  // Place 19 cheerful clusters of soft peach-pink & buttercream star-shaped flowers across the foliage dome
  var flowerSpecs = [
    // Lower perimeter ring (8 blossoms)
    { r: 0.31, y: 0.775, a: 0.20, tilt: 0.85, sc: 1.05, peach: true  },
    { r: 0.32, y: 0.760, a: 0.95, tilt: 0.90, sc: 0.95, peach: false },
    { r: 0.30, y: 0.780, a: 1.72, tilt: 0.82, sc: 1.08, peach: true  },
    { r: 0.31, y: 0.765, a: 2.48, tilt: 0.88, sc: 0.96, peach: false },
    { r: 0.31, y: 0.775, a: 3.28, tilt: 0.84, sc: 1.04, peach: true  },
    { r: 0.32, y: 0.760, a: 4.05, tilt: 0.90, sc: 0.94, peach: false },
    { r: 0.30, y: 0.780, a: 4.85, tilt: 0.82, sc: 1.06, peach: true  },
    { r: 0.31, y: 0.770, a: 5.62, tilt: 0.86, sc: 0.98, peach: false },
    // Mid-upper floral ring (7 blossoms)
    { r: 0.20, y: 0.895, a: 0.55, tilt: 0.52, sc: 1.12, peach: false },
    { r: 0.21, y: 0.885, a: 1.42, tilt: 0.56, sc: 1.04, peach: true  },
    { r: 0.19, y: 0.905, a: 2.30, tilt: 0.48, sc: 1.10, peach: false },
    { r: 0.21, y: 0.888, a: 3.18, tilt: 0.55, sc: 1.06, peach: true  },
    { r: 0.20, y: 0.895, a: 4.10, tilt: 0.52, sc: 1.08, peach: false },
    { r: 0.21, y: 0.885, a: 5.00, tilt: 0.55, sc: 1.05, peach: true  },
    { r: 0.19, y: 0.900, a: 5.88, tilt: 0.50, sc: 1.02, peach: true  },
    // Top crown bouquet cluster (4 blossoms peaking right around y = 1.04m)
    { r: 0.09, y: 0.975, a: 0.80, tilt: 0.24, sc: 1.15, peach: true  },
    { r: 0.09, y: 0.970, a: 2.85, tilt: 0.26, sc: 1.10, peach: false },
    { r: 0.08, y: 0.980, a: 4.85, tilt: 0.22, sc: 1.12, peach: true  },
    { r: 0.01, y: 1.005, a: 0.00, tilt: 0.05, sc: 1.22, peach: false }
  ];

  for (var fi = 0; fi < flowerSpecs.length; fi++) {
    var fs = flowerSpecs[fi];
    var rOut = fs.r > 0.12 ? fs.r + 0.030 : fs.r;
    var yOut = fs.y + 0.012;
    var fx = Math.cos(fs.a) * rOut;
    var fz = Math.sin(fs.a) * rOut;
    addStarFlower(fs.peach ? peachFlowerGeos : creamFlowerGeos, fx, yOut, fz, fs.a, fs.tilt, fs.sc);
  }

  // Finalize merged meshes
  var ochreMesh = new THREE.Mesh(mergeGeos(ochreGeos), ochreGlazeMat);
  ochreMesh.name = 'urn_ochre_ceramic_belly';
  root.add(ochreMesh);

  var tealMesh = new THREE.Mesh(mergeGeos(tealGeos), tealGlazeMat);
  tealMesh.name = 'urn_teal_glazed_shoulder_and_rim';
  root.add(tealMesh);

  var bronzeMesh = new THREE.Mesh(mergeGeos(bronzeGeos), bronzeMat);
  bronzeMesh.name = 'urn_bronze_ring_handles';
  root.add(bronzeMesh);

  var brassMesh = new THREE.Mesh(mergeGeos(brassGeos), brassMat);
  brassMesh.name = 'urn_brass_trim_and_flower_centers';
  root.add(brassMesh);

  var sageLightMesh = new THREE.Mesh(mergeGeos(sageLightGeos), sageLightMat);
  sageLightMesh.name = 'planter_lush_sage_foliage_outer';
  root.add(sageLightMesh);

  var sageDarkMesh = new THREE.Mesh(mergeGeos(sageDarkGeos), sageDarkMat);
  sageDarkMesh.name = 'planter_deep_sage_foliage_core';
  root.add(sageDarkMesh);

  var peachMesh = new THREE.Mesh(mergeGeos(peachFlowerGeos), peachFlowerMat);
  peachMesh.name = 'planter_peach_pink_star_flowers';
  root.add(peachMesh);

  var creamMesh = new THREE.Mesh(mergeGeos(creamFlowerGeos), creamFlowerMat);
  creamMesh.name = 'planter_buttercream_star_flowers';
  root.add(creamMesh);

  // Instanced warm brushed brass rivets
  if (rivetMatrices.length > 0) {
    var rivetInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.007, 8, 6), brassMat, rivetMatrices.length);
    rivetInst.name = 'urn_brass_rivets_instanced';
    for (var rv = 0; rv < rivetMatrices.length; rv++) {
      rivetInst.setMatrixAt(rv, rivetMatrices[rv]);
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
    assetName: 'SAO_Floor43_Glazed_Terracotta_Planter_Urn',
    dimensionsMeters: { width: 0.85, height: 1.05, depth: 0.80 },
    finish: finish,
    detail: detail,
    seed: seed
  };

  var compiled = K.compileAndHealAsset(root);
  return compiled.root;
};

export default createPlanterUrnAsset;