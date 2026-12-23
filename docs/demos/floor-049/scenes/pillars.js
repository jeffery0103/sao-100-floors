// The four riveted pillars, shared by the valley scene and the Whitelamp Hollow scene so they look the same in both.
// `B` is anything with the batcher's box / cyl / ball / rock / rod methods (the real batcher or a queueing proxy); this file only queues geometry.
// Flush with makePillarMaterial() so the steel stays readable above the 40 m dusk fog. The night beam and the low brace trusses are the valley
// scene's own (scenes/valley3d.js); here are the shaft, stiffener ribs, hoops, foot plate, rivets, the low-brace collar, the spiders' silk and
// the sawn-off maintenance ladder.
export const SKY_CEIL_M = 840;   // environment.yaml line 58 (lighting.sky_dome_ceiling_datum: "about 840 m" from the valley floor). world-data.js does not parse it into spec, so it stays a constant
const PANELS = 24, ROW_H = 42, PANEL_T = 1.2;   // pillar skin: 24 plates per ring, a ring every 42 m
const C = {steel: 0x38424e, steel2: 0x2f3844, rib: 0x2a333e, core: 0x07090c, rivet: 0xaec3da, silk: 0x9aa0a8, wood: 0x4a3b2a, cut: 0xd9dde2};

export function rng(seed){ let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A clone of the valley material whose fog thins with height (pillar and beam steel must stay visible above the 40 m dusk fog). Keeps the clone's `fog` switch usable. */
export function makePillarMaterial(material){
  const base = material.onBeforeCompile, high = material.clone();
  high.userData = material.userData;
  high.onBeforeCompile = (shader, r) => {
    base.call(high, shader, r);
    // Fog only ever thickens with distance (a 40 m dusk fog would erase an 840 m steel column outright, so it is capped: the steel stays a dim, readable shape).
    // Toward the top the fog colour turns into the sky's own colour in that view direction, so the column dissolves into the sky instead of ending in a hard edge.
    shader.uniforms.uSkyTop = high.userData.uniforms.skyTop;
    shader.fragmentShader = 'uniform vec3 uSkyTop;\n' + shader.fragmentShader.replace('#include <fog_fragment>', `
      #if defined( USE_FOG ) && defined( FOG_EXP2 )
        float fogF = min( 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), 0.8 );
        fogF = max( fogF, smoothstep( 520.0, 840.0, vWorld.y ) );
        vec3 fogTo = mix( fogColor, uSkyTop, smoothstep( 0.0, 0.6, normalize( vWorld - cameraPosition ).y ) );
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTo, fogF );
      #endif`);
  };
  high.customProgramCacheKey = () => 'valley049-high';
  return high;
}

/**
 * Queue the four pillars. T = terrain module, spec = G.spec. opts.top = absolute y the shafts run up to (default SKY_CEIL_M above the valley floor);
 * opts.rand = random source (default rng(49)). Returns {nests}: where the truss spiders live, for the valley scene.
 */
export function buildPillars(B, T, spec, opts = {}){
  const ST = T.STRUCTURE, pillars = T.pillarSites(spec), top = opts.top ?? SKY_CEIL_M, rand = opts.rand ?? rng(49);
  const cx0 = pillars.reduce((a, p) => a + p.x, 0) / pillars.length, cz0 = pillars.reduce((a, p) => a + p.z, 0) / pillars.length;
    const rd = ST.rivetDiameter / 2, apoOf = r => r * Math.cos(Math.PI / PANELS);
    const polar = (p, th, rr) => [p.x + rr * Math.cos(th), p.z + rr * Math.sin(th)];
    const nests = [];
    for (const p of pillars){
      const r = p.radius, apo = apoOf(r), chord = 2 * r * Math.sin(Math.PI / PANELS) * 1.03, y0 = p.footY - 3;
      const rows = Math.ceil((top - y0) / ROW_H), tall = top - y0, rivet = (th, y, rr = apo + 0.2) => { const [x, z] = polar(p, th, rr); B.ball(C.rivet, x, y, z, rd); };
      B.cyl(p.x, y0 + tall / 2, p.z, r - 1.4, tall, C.core);
      for (let j = 0; j < rows; j++) for (let i = 0; i < PANELS; i++){
        const th = (i + 0.5) * 2 * Math.PI / PANELS, [x, z] = polar(p, th, apo - PANEL_T / 2 + (j % 2) * 0.12);
        const rowH = Math.min(ROW_H, top - y0 - j * ROW_H);   // the last ring stops at `top`, it does not overshoot
        B.box((i + j) % 3 ? C.steel : C.steel2, x, y0 + j * ROW_H + rowH / 2, z, chord, rowH - 0.25, PANEL_T, 0, Math.PI / 2 - th, 0);
      }
      for (let i = 0; i < PANELS; i += 3){   // vertical stiffener ribs on every third seam
        const th = i * 2 * Math.PI / PANELS, [x, z] = polar(p, th, apo + 0.1);
        B.box(C.rib, x, y0 + tall / 2, z, 0.9, tall, 0.7, 0, Math.PI / 2 - th, 0);
      }
      for (let k = 1; y0 + k * 3 * ROW_H < top; k++) for (let i = 0; i < PANELS; i++){   // hoops
        const th = (i + 0.5) * 2 * Math.PI / PANELS, [x, z] = polar(p, th, apo + 0.15);
        B.box(C.rib, x, y0 + k * 3 * ROW_H, z, chord, 3.2, 0.8, 0, Math.PI / 2 - th, 0);
      }
      for (let i = 0; i < PANELS; i++){   // steel foot plate with anchor bolts: steps on it ring dull and short
        const th = (i + 0.5) * 2 * Math.PI / PANELS, [x, z] = polar(p, th, apo + 0.5), [bx, bz] = polar(p, th, apo + 2.4);
        B.box(C.rib, x, p.footY + 1.5, z, chord * 1.1, 3, 3.4, 0, Math.PI / 2 - th, 0);
        B.ball(C.rivet, bx, p.footY + 3.2, bz, 0.7);
      }
      for (let i = 0; i < PANELS; i++){   // rivets: vertical seams low, horizontal seams up to just above the beam
        const th = i * 2 * Math.PI / PANELS;
        for (let y = p.footY + 5; y < p.footY + 110; y += 4.2) rivet(th, y);
      }
      for (let j = 1; y0 + j * ROW_H < ST.nightBeamY + 60; j++) for (let i = 0; i < PANELS; i++){
        const y = y0 + j * ROW_H, low = y < p.footY + 130;
        rivet((i + 0.25) * 2 * Math.PI / PANELS, y); if (low) rivet((i + 0.75) * 2 * Math.PI / PANELS, y);
      }
      // low-brace collar: the riveted seam the truss spiders nest in
      for (let i = 0; i < PANELS; i++){
        const th = (i + 0.5) * 2 * Math.PI / PANELS, [x, z] = polar(p, th, apo + 1.0);
        B.box(C.rib, x, p.footY + ST.lowBraceY, z, chord * 1.05, 7, 3, 0, Math.PI / 2 - th, 0);
        rivet(th - 0.04, p.footY + ST.lowBraceY + 2.6, apo + 2.7); rivet(th + 0.04, p.footY + ST.lowBraceY - 2.6, apo + 2.7);
      }
      // silk: strands draped under the collar, lumpy wads, and cargo crates wrapped and hauled up
      for (let k = 0; k < 46; k++){
        const th = rand() * 2 * Math.PI, y1 = p.footY + ST.lowBraceY - 3.4, [ax, az] = polar(p, th, apo + 2.4), [bx, bz] = polar(p, th + (rand() - 0.5) * 0.25, apo + 0.4);
        B.rod([ax, y1, az], [bx, y1 - 3 - rand() * 10, bz], 0.04, C.silk);
      }
      for (let k = 0; k < 18; k++){
        const th = rand() * 2 * Math.PI, [x, z] = polar(p, th, apo + 2.2);
        B.rock(C.silk, x, p.footY + ST.lowBraceY - 3.4 - rand() * 2, z, 0.5 + rand() * 1.1, rand() * 6);
      }
      for (let k = 0; k < 3; k++){
        const th = rand() * 2 * Math.PI, [x, z] = polar(p, th, apo + 3.6), y = p.footY + ST.lowBraceY + 4.4;
        B.box(C.wood, x, y, z, 1.5, 1.1, 1.1, 0, Math.PI / 2 - th, 0); B.rock(C.silk, x, y, z, 1.25, rand() * 6);
      }
      const out = Math.atan2(p.z - cz0, p.x - cx0);   // spiders crawl out toward the road side of their pillar
      for (const o of [-0.55, 0.55]){
        const [ax, az] = polar(p, out + o, apo + 2.2), [hx, hz] = polar(p, out + o, apo + 4.5);
        nests.push({ax, ay: p.footY + ST.lowBraceY - 1, az, hx, hz, hy: T.surfaceY(hx, hz, spec) + 7, th: out + o, apo, p});
      }
      // sawn-off maintenance ladder (README): hangs from the brace and stops ladderCutY above the ground
      const lth = p.z < cz0 ? -Math.PI / 2 : Math.PI / 2, loff = apo + 0.5, [lx, lz] = polar(p, lth, loff), tx = -Math.sin(lth), tz = Math.cos(lth);
      const gy = p.footY, topY = gy + ST.lowBraceY + 8, cutY = gy + ST.ladderCutY, hw = 0.45;
      for (const side of [-1, 1]){
        const bot = cutY + (side > 0 ? 0.6 : 0), px = lx + tx * hw * side, pz = lz + tz * hw * side;
        B.rod([px, bot, pz], [px, topY, pz], 0.06, C.rivet); B.ball(C.cut, px, bot, pz, 0.1);   // pale bare metal where the saw went through
      }
      for (let y = cutY + 1.1; y < topY; y += 0.55) B.rod([lx - tx * hw, y, lz - tz * hw], [lx + tx * hw, y, lz + tz * hw], 0.04, C.rivet);
      for (let y = cutY + 3; y < topY; y += 6){ const [bx, bz] = polar(p, lth, apo + 0.25); B.box(C.rib, bx, y, bz, 1.1, 0.14, 0.5, 0, Math.PI / 2 - lth, 0); }
      {  // the piece that came down, lying at the foot
        const [fx, fz] = polar(p, lth + 0.35, r + 5), fy = T.surfaceY(fx, fz, spec) + 0.12, ang = lth + 1.2, dx = Math.cos(ang) * 2.7, dz = Math.sin(ang) * 2.7;
        for (const side of [-0.45, 0.45]){
          const ox = -Math.sin(ang) * side, oz = Math.cos(ang) * side;
          B.rod([fx - dx + ox, fy, fz - dz + oz], [fx + dx + ox, fy, fz + dz + oz], 0.06, C.rivet); B.ball(C.cut, fx + dx + ox, fy, fz + dz + oz, 0.1);
        }
        for (let s = -2.4; s <= 2.4; s += 0.55) B.rod([fx + dx * s / 2.7 - Math.sin(ang) * 0.45, fy, fz + dz * s / 2.7 + Math.cos(ang) * 0.45], [fx + dx * s / 2.7 + Math.sin(ang) * 0.45, fy, fz + dz * s / 2.7 - Math.cos(ang) * 0.45], 0.04, C.rivet);
      }
    }
  return {nests};
}
