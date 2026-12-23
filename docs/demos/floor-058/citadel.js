// North-High / South-Low Topology Citadel aligned with floors/floor-058/map.yaml v1.1
// - North Highland (Y=1.2, Z<=-10): Tide Temple (tiny safe zone) + Grand Tide Bell Tower (Step 3: drain valve)
// - East Route (X>0): Sea-Salt Ultramarine Auction Hall (Step 1: tuning token) + White-Stone Causeway (Ambush B)
// - West Route (X<0): West-Reef Colonnade Outpost (Ambush A) + Outer-Edge Cliff Lighthouse (Step 2: beam lock + Ambush C)
// - South Underwater (Z>=20): Sunken Mirror Hall entrance stairs (revealed once Steps 1 -> 2 -> 3 complete)
export function buildGlassTideCitadel({ T, scene, box, cyl, ball, twilight, textures }) {
  const WHITE_STONE = 0xebe7df; // Strict albedo cap <= #EBE7DF
  const WARM_STONE = 0xd8d2c7;
  const SALT_STONE = 0xa8acb2;
  const STEEL_DARK = 0x2a3642;
  const BRONZE = 0x5d4b37;
  const BRASS = 0xc9a96e;

  const { noiseField, stoneNormal, stoneRoughness, clockFaceTex, stainedGlassTex } = textures;

  // Tiny Safe-Zone Brazier Ring surrounding Tide Temple forecourt (center 0, 1.2, -16, r~11m)
  const brazierCenters = [
    new T.Vector3(-6.2, 2.0, -10.5),
    new T.Vector3(6.2, 2.0, -10.5),
    new T.Vector3(-7.5, 2.0, -17.5),
    new T.Vector3(7.5, 2.0, -17.5),
    new T.Vector3(24.5, 0.9, 2.0),  // Auction Hall entry brazier
    new T.Vector3(11.5, 2.0, -22.0), // Dominic workshop brazier
  ];

  const stoneMat = new T.MeshStandardMaterial({
    vertexColors: true,
    normalMap: stoneNormal,
    normalScale: new T.Vector2(0.75, 0.75),
    roughnessMap: stoneRoughness,
    roughness: 0.85,
    metalness: 0.04,
    side: T.DoubleSide,
  });

  stoneMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseField };
    sh.uniforms.uEvening = twilight;
    sh.uniforms.uBraziers = { value: brazierCenters };

    sh.vertexShader =
      'varying vec3 vWorldPos;\nvarying vec3 vWorldNorm;\n' +
      sh.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * normal);`
      );

    sh.fragmentShader =
      'varying vec3 vWorldPos;\nvarying vec3 vWorldNorm;\nuniform sampler2D uNoise;\nuniform float uEvening;\nuniform vec3 uBraziers[6];\n' +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 uvX = vWorldPos.zy * 0.075;
          vec2 uvY = vWorldPos.xz * 0.075;
          vec2 uvZ = vWorldPos.xy * 0.075;
          vec3 blend = abs(vWorldNorm);
          blend /= (blend.x + blend.y + blend.z + 0.0001);
          vec3 wNoise = texture2D(uNoise, uvX).rgb * blend.x
                      + texture2D(uNoise, uvY).rgb * blend.y
                      + texture2D(uNoise, uvZ).rgb * blend.z;
          diffuseColor.rgb *= clamp(0.88 + 0.24 * (wNoise.r - 0.5), 0.78, 1.04);
          float wetBand = 1.0 - smoothstep(0.02, 1.20, vWorldPos.y);
          float frostRim = smoothstep(0.85, 1.05, vWorldPos.y) * (1.0 - smoothstep(1.05, 1.32, vWorldPos.y)) * wNoise.g;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.45, 0.49), wetBand * (0.58 + 0.22 * wNoise.g));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.87, 0.88), frostRim * 0.55);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float wetR = 1.0 - smoothstep(0.02, 1.20, vWorldPos.y);
          roughnessFactor = mix(roughnessFactor, 0.22, wetR * 0.75);`
        )
        .replace(
          '#include <opaque_fragment>',
          `float warmPool = 0.0;
          for (int i = 0; i < 6; i++) {
            float d = length(vWorldPos - uBraziers[i]);
            warmPool += exp(-d * 0.22);
          }
          outgoingLight += vec3(1.0, 0.56, 0.18) * warmPool * (0.28 + 0.75 * uEvening);
          #include <opaque_fragment>`
        );
  };

  let positions = [];
  let normals = [];
  let uvs = [];
  let colors = [];
  let indices = [];
  const rgb = new T.Color();

  function pushTriQuad(a, b, c, d, norm, tint, shade, uScale = 1, vScale = 1) {
    const n = positions.length / 3;
    rgb.set(tint);
    const pts = [a, b, c, d];
    const qUvs = [[0, 0], [uScale, 0], [uScale, vScale], [0, vScale]];
    for (let i = 0; i < 4; i++) {
      positions.push(pts[i].x, pts[i].y, pts[i].z);
      normals.push(norm.x, norm.y, norm.z);
      uvs.push(qUvs[i][0], qUvs[i][1]);
      colors.push(rgb.r * shade, rgb.g * shade, rgb.b * shade);
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }

  function block(x, y, z, w, h, d, tint) {
    const pt = (a, b, k) => new T.Vector3(x + (a * w) / 2, y + (b * h) / 2, z + (k * d) / 2);
    for (const s of [-1, 1]) {
      pushTriQuad(pt(s, -1, -1), pt(s, -1, 1), pt(s, 1, 1), pt(s, 1, -1), new T.Vector3(s, 0, 0), tint, 0.92, d * 0.25, h * 0.25);
      pushTriQuad(pt(-1, s, -1), pt(1, s, -1), pt(1, s, 1), pt(-1, s, 1), new T.Vector3(0, s, 0), tint, s > 0 ? 1.0 : 0.72, w * 0.25, d * 0.25);
      pushTriQuad(pt(-1, -1, s), pt(1, -1, s), pt(1, 1, s), pt(-1, 1, s), new T.Vector3(0, 0, s), tint, 0.88, w * 0.25, h * 0.25);
    }
  }

  const boxColliders = [];
  const addSolid = (x, z, w, d) => boxColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

  // 1. NORTH HIGHLAND (Y = 1.2m): Tide Temple Safe Zone Forecourt & Grand Tide Bell Tower
  block(0, 0.6, -22, 34, 1.2, 30, WHITE_STONE); // Highland terrace
  // Stepped aprons descending South, East, and West
  block(0, 0.45, -5.5, 16, 0.9, 3.0, WARM_STONE);
  block(0, 0.2, -3.0, 16, 0.4, 2.2, SALT_STONE);
  block(18.0, 0.5, -6.0, 4.0, 1.0, 10.0, WARM_STONE);
  block(-18.0, 0.5, -4.0, 4.0, 1.0, 10.0, WARM_STONE);

  // Tide Temple Forecourt Pillars
  for (const [px, pz] of [[-8.5, -11.5], [8.5, -11.5], [-8.5, -20.5], [8.5, -20.5]]) {
    block(px, 4.2, pz, 1.4, 6.0, 1.4, WHITE_STONE);
    addSolid(px, pz, 1.6, 1.6);
  }

  // Grand Tide Bell Tower (0, 1.2, -32) — Step 3 Drain Valve
  for (const sx of [-4.2, 4.2]) {
    for (const sz of [-4.2, 4.2]) {
      block(sx, 9.7, -32 + sz, 2.1, 17, 2.1, WARM_STONE);
      block(sx, 1.9, -32 + sz, 2.7, 1.4, 2.7, SALT_STONE);
      addSolid(sx, -32 + sz, 2.3, 2.3);
    }
  }
  block(0, 18.7, -32, 11.4, 1.6, 11.4, WHITE_STONE);
  block(0, 23.0, -32, 8.2, 7.0, 8.2, WARM_STONE);
  block(0, 27.4, -32, 9.2, 1.1, 9.2, WHITE_STONE);
  block(0, 30.7, -32, 5.0, 5.6, 5.0, WHITE_STONE);

  // Dominic's Stone-Step Workshop at Bell-Tower base (11.5, 1.2, -22.0)
  block(11.5, 2.5, -25.0, 5.2, 2.6, 1.4, WARM_STONE);
  block(11.5, 4.0, -24.0, 5.6, 0.4, 3.6, WHITE_STONE);
  addSolid(11.5, -25.0, 5.2, 1.4);

  // 2. EAST ROUTE: Sea-Salt Ultramarine Auction Hall (32, 0, 2) + White-Stone Causeway (Ambush B)
  block(32, -0.35, 2, 24, 0.7, 24, WARM_STONE);
  block(32, 0.25, 2, 20.5, 0.5, 20.5, WHITE_STONE);
  block(32, 6.2, 2, 18.8, 0.9, 18.8, WHITE_STONE);
  block(32, 3.3, 2, 12.6, 5.2, 12.6, WARM_STONE);
  addSolid(32, 2, 12.8, 12.8);

  // East Elevated White-Stone Causeway (connects Highland East -> Auction Hall -> South Lakefront)
  block(23.5, -0.25, -4.0, 12.0, 0.5, 6.0, WHITE_STONE);
  block(30.0, -0.25, 17.5, 6.0, 0.5, 18.0, WHITE_STONE);
  block(16.0, -0.25, 23.0, 32.0, 0.5, 5.5, WHITE_STONE);

  // 3. WEST ROUTE: West-Reef Colonnade Outpost (-30, 0, 0, Ambush A) + Cliff Lighthouse (-38, 0, 24, Step 2 + Ambush C)
  block(-24.0, -0.25, -2.0, 14.0, 0.5, 6.0, WHITE_STONE);
  block(-30.0, -0.3, 0.0, 20, 0.6, 20, SALT_STONE);
  // Ambush A cover pillars (sightline blind spots)
  for (const [px, pz] of [[-36, -6], [-24, -6], [-36, 6], [-24, 6], [-32, 0]]) {
    block(px, 4.2, pz, 1.8, 8.4, 1.8, WARM_STONE);
    block(px, 8.6, pz, 2.3, 0.6, 2.3, WHITE_STONE);
    addSolid(px, pz, 1.9, 1.9);
  }
  // West bridge to Lighthouse
  block(-34.0, -0.25, 12.0, 5.2, 0.5, 20.0, WHITE_STONE);
  // Outer-Edge Cliff Lighthouse (-38, 0, 24)
  block(-38.0, -0.2, 24.0, 16, 0.8, 16, SALT_STONE);
  block(-38.0, 10.5, 24.0, 5.4, 21, 5.4, WHITE_STONE);
  block(-38.0, 21.8, 24.0, 6.8, 1.1, 6.8, WARM_STONE);
  addSolid(-38.0, 24.0, 5.6, 5.6);

  // South Approach Walkway to Sunken Mirror Hall (0, 0, 8..20)
  block(0, -0.25, 9.5, 11.0, 0.5, 22.0, WHITE_STONE);
  block(-20.0, -0.25, 23.0, 32.0, 0.5, 5.5, WHITE_STONE);

  // 4. Distant Sea-Eroded Reef Islands & Act VI Upper Steel-Castle Truss
  const reefs = [
    [76, -54, 18, 7, 15],
    [-82, -74, 22, 9, 19],
    [108, 48, 20, 6, 16],
    [-95, 76, 16, 8, 14],
    [45, -145, 28, 11, 22],
  ];
  for (const [rx, rz, rw, rh, rd] of reefs) {
    block(rx, rh * 0.35 - 1.2, rz, rw, rh, rd, SALT_STONE);
    block(rx + 2, rh * 0.7 - 0.5, rz - 1, rw * 0.55, rh * 0.6, rd * 0.55, WARM_STONE);
  }
  block(0, 74, -220, 260, 5.0, 9.0, STEEL_DARK);
  block(-96, 44, -220, 5.0, 64, 5.0, STEEL_DARK);
  block(96, 44, -220, 5.0, 64, 5.0, STEEL_DARK);

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const citadelMesh = new T.Mesh(geo, stoneMat);
  citadelMesh.castShadow = true;
  citadelMesh.receiveShadow = true;
  scene.add(citadelMesh);

  // --- Safe Zone Subtle Ring Indicator (Tide Temple Forecourt) ---
  const safeRing = new T.Mesh(
    new T.RingGeometry(10.7, 11.0, 48),
    new T.MeshBasicMaterial({ color: 0x4ca3dd, transparent: true, opacity: 0.42, side: T.DoubleSide })
  );
  safeRing.rotation.x = -Math.PI / 2;
  safeRing.position.set(0, 1.24, -16);
  scene.add(safeRing);

  // --- PvP Ambush Zone Ground Markers (A / B / C) ---
  const ambushMat = new T.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.25, side: T.DoubleSide });
  for (const [ax, az, r] of [[-30, 0, 7.5], [30, 15, 3.0], [-38, 24, 7.0]]) {
    const ring = new T.Mesh(new T.RingGeometry(r - 0.25, r, 32), ambushMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(ax, 0.08, az);
    scene.add(ring);
  }

  // --- Auction Hall Classical Columns & Ultramarine Dome (32, 0, 2) ---
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const cx = 32 + Math.cos(a) * 8.6;
    const cz = 2 + Math.sin(a) * 8.6;
    cyl(cx, 1.0, cz, 0.52, 0.38, SALT_STONE);
    cyl(cx, 3.4, cz, 0.34, 4.5, WHITE_STONE);
    box(BRASS, cx, 5.75, cz, 0.92, 0.32, 0.92);
  }
  const drum = new T.Mesh(
    new T.CylinderGeometry(8.2, 8.5, 2.0, 24, 1, true),
    new T.MeshStandardMaterial({ color: WARM_STONE, roughness: 0.78 })
  );
  drum.position.set(32, 7.6, 2);
  scene.add(drum);
  const domeMat = new T.MeshStandardMaterial({
    map: stainedGlassTex,
    emissive: 0x1a4b84,
    emissiveMap: stainedGlassTex,
    emissiveIntensity: 0.9,
    roughness: 0.18,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });
  const dome = new T.Mesh(new T.SphereGeometry(8.2, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.position.set(32, 8.6, 2);
  scene.add(dome);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (let s = 0; s < 5; s++) {
      const phi = ((s + 0.5) / 5) * (Math.PI / 2);
      const r = 8.25 * Math.cos(phi);
      const y = 8.6 + 8.25 * Math.sin(phi);
      box(BRASS, 32 + Math.cos(a) * r, y, 2 + Math.sin(a) * r, 0.16, 1.7, 0.16, 0, -a, phi);
    }
  }
  cyl(32, 17.5, 2, 0.18, 2.4, BRASS);
  ball(BRASS, 32, 18.8, 2, 0.36, 0.36, 0.36);

  // --- Bell Tower Clock Faces, Pendulum, Gears (0, 1.2, -32) ---
  const clockMat = new T.MeshStandardMaterial({
    map: clockFaceTex,
    emissive: 0xffe4b5,
    emissiveMap: clockFaceTex,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  const clockFront = new T.Mesh(new T.CircleGeometry(2.6, 24), clockMat);
  clockFront.position.set(0, 23.2, -27.82);
  const clockBack = new T.Mesh(new T.CircleGeometry(2.6, 24), clockMat);
  clockBack.position.set(0, 23.2, -36.18);
  clockBack.rotation.y = Math.PI;
  scene.add(clockFront, clockBack);

  const brassMat = new T.MeshStandardMaterial({ color: BRASS, metalness: 0.72, roughness: 0.28 });
  const pendulumPivot = new T.Group();
  pendulumPivot.position.set(0, 17.7, -32);
  const pRod = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 11.2, 8), brassMat);
  pRod.position.y = -5.6;
  const pDisc = new T.Mesh(new T.CylinderGeometry(1.35, 1.35, 0.35, 20), brassMat);
  pDisc.rotation.x = Math.PI / 2;
  pDisc.position.y = -11.4;
  pendulumPivot.add(pRod, pDisc);
  scene.add(pendulumPivot);

  function makeGear(radius, teeth, mat) {
    const g = new T.Group();
    g.add(new T.Mesh(new T.TorusGeometry(radius, 0.16, 8, 20), mat));
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const tooth = new T.Mesh(new T.BoxGeometry(0.28, 0.36, 0.24), mat);
      tooth.position.set(Math.cos(a) * (radius + 0.16), Math.sin(a) * (radius + 0.16), 0);
      tooth.rotation.z = a;
      g.add(tooth);
    }
    return g;
  }
  const gear1 = makeGear(1.6, 12, brassMat);
  gear1.position.set(-1.3, 14.0, -32);
  const gear2 = makeGear(1.1, 9, new T.MeshStandardMaterial({ color: BRONZE, metalness: 0.65, roughness: 0.35 }));
  gear2.position.set(1.5, 14.0, -32);
  scene.add(gear1, gear2);

  // --- 3-Step Unlock Interaction Altars ---
  // Step 1: Auction Hall Tuning Token Pedestal (23.5, 0, 2.0)
  const tokenPos = new T.Vector3(23.5, 0, 2.0);
  box(SALT_STONE, 23.5, 0.55, 2.0, 1.2, 1.1, 1.2);
  const tokenCrystal = new T.Mesh(
    new T.OctahedronGeometry(0.32, 0),
    new T.MeshStandardMaterial({ color: 0x4ca3dd, emissive: 0x1a4b84, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.4 })
  );
  tokenCrystal.position.set(23.5, 1.45, 2.0);
  scene.add(tokenCrystal);

  // Step 2: Cliff Lighthouse Beam Control Pedestal (-33.5, 0, 24.0)
  const lighthousePos = new T.Vector3(-33.5, 0, 24.0);
  box(SALT_STONE, -33.5, 0.55, 24.0, 1.2, 1.1, 1.2);
  const lighthouseWheel = new T.Mesh(new T.TorusGeometry(0.42, 0.06, 8, 16), brassMat);
  lighthouseWheel.position.set(-33.5, 1.35, 24.0);
  lighthouseWheel.rotation.x = Math.PI / 3;
  scene.add(lighthouseWheel);

  // Step 3: Bell-Tower Drain Valve Altar (0, 1.2, -25.8)
  const valvePos = new T.Vector3(0, 1.2, -25.8);
  box(SALT_STONE, 0, 1.75, -25.8, 1.4, 1.1, 1.4);
  const valveWheel = new T.Mesh(new T.TorusGeometry(0.45, 0.07, 8, 16), brassMat);
  valveWheel.position.set(0, 2.55, -25.8);
  valveWheel.rotation.x = Math.PI / 3;
  scene.add(valveWheel);

  // --- Lighthouse Rotating Beam (faces outer sea/mirror lake; locks onto South lake center (0, 0, 34)) ---
  const beamPivot = new T.Group();
  beamPivot.position.set(-38.0, 22.8, 24.0);
  const beamMat = new T.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.15, side: T.DoubleSide, depthWrite: false });
  const beamMesh = new T.Mesh(new T.ConeGeometry(6.8, 56, 16, 1, true), beamMat);
  beamMesh.rotation.x = Math.PI / 2;
  beamMesh.position.z = 28.0;
  beamPivot.add(beamMesh);
  scene.add(beamPivot);

  // Dynamic Braziers
  const flames = [];
  const flameMat = new T.MeshBasicMaterial({ color: 0xffb24c });
  brazierCenters.forEach((b, idx) => {
    cyl(b.x, b.y - 0.42, b.z, 0.44, 0.92, BRONZE);
    cyl(b.x, b.y + 0.04, b.z, 0.56, 0.16, BRASS);
    const f = new T.Mesh(new T.ConeGeometry(0.24, 0.52, 8), flameMat);
    f.position.set(b.x, b.y + 0.34, b.z);
    scene.add(f);
    flames.push(f);
    if (idx < 4) {
      const pt = new T.PointLight(0xff9438, 2.2, 16, 1.6);
      pt.position.set(b.x, b.y + 0.6, b.z);
      scene.add(pt);
    }
  });

  // Causeway railings (East Ambush B)
  for (let z = 10; z <= 25; z += 3) {
    box(WHITE_STONE, 27.1, 0.55, z, 0.24, 1.1, 0.24);
    box(WHITE_STONE, 32.9, 0.55, z, 0.24, 1.1, 0.24);
  }

  return {
    tokenPos,
    lighthousePos,
    valvePos,
    getFloorHeight(x, z) {
      // North Highland terrace (Y = 1.2)
      if (x >= -17 && x <= 17 && z >= -37 && z <= -7) return 1.2;
      // Stepped ramp South of Tide Temple
      if (x >= -8 && x <= 8 && z > -7 && z <= -2) {
        return Math.max(0, (( -2 - z) / 5) * 1.2);
      }
      return 0.0;
    },
    resolveCollision(pos, radius = 0.48) {
      for (const c of boxColliders) {
        const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq) || 0.001;
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        }
      }
    },
    update(t, dt, { tokenObtained, beamLocked, calibrated, dusk }) {
      const stutter = !calibrated && Math.sin(t * 2.1) > 0.88 ? 0.15 : 1.0;
      pendulumPivot.rotation.z = Math.sin(t * 1.45) * 0.26 * stutter;
      gear1.rotation.z += dt * 0.55 * stutter;
      gear2.rotation.z -= dt * 0.73 * stutter;
      valveWheel.rotation.z = calibrated ? t * 0.4 : 0;

      // Step 1 token animation
      tokenCrystal.visible = !tokenObtained;
      tokenCrystal.rotation.y = t * 1.4;
      tokenCrystal.position.y = 1.45 + Math.sin(t * 2.6) * 0.12;

      // Step 2 lighthouse beam orientation:
      // Unlocked: sweeps outer sea/mirror lake (west-southwest); Locked: aims straight at South lake center (0, 0, 34)
      if (beamLocked) {
        const targetAngle = Math.atan2(0 - -38, 34 - 24);
        beamPivot.rotation.y = targetAngle;
        beamPivot.rotation.x = 0.36;
        beamMat.color.setHex(0x88d4ff);
        beamMat.opacity = 0.26 + 0.14 * dusk;
        lighthouseWheel.rotation.z += dt * 0.6;
      } else {
        beamPivot.rotation.y = -Math.PI * 0.65 + Math.sin(t * 0.45) * 0.45;
        beamPivot.rotation.x = 0.08;
        beamMat.color.setHex(0xffe6a8);
        beamMat.opacity = 0.12 + 0.14 * dusk;
      }

      flames.forEach((f, i) => {
        f.scale.y = 0.88 + 0.26 * Math.sin(t * 9.5 + i * 1.7);
        f.scale.x = f.scale.z = 0.92 + 0.12 * Math.cos(t * 7.2 + i);
      });
      domeMat.emissiveIntensity = 0.65 + 0.85 * dusk;
    },
  };
}
