// Shared by map.html (2D lore/tactical view) and world-engine.js (3D view), and ready for the sanctum combat slice.
// Both read the SAME blockout.json; neither keeps its own coordinates.
// Source: floors/floor-031/assets/blockout.json (this folder holds a byte-identical copy the site can serve).
// Units: metres, +Y up, north = -Z, model front = +Z. Combat coordinates are local to the sanctum floor centre.

export async function loadBlockout(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`blockout: HTTP ${res.status} for ${url}`);
  const data = await res.json();
  validateBlockout(data);
  return buildContext(data);
}

function indexById(o, out = new Map()) {
  if (Array.isArray(o)) o.forEach((v) => indexById(v, out));
  else if (o && typeof o === 'object') {
    if (typeof o.id === 'string') {
      if (out.has(o.id)) throw new Error(`blockout: duplicate id "${o.id}"`);
      out.set(o.id, o);
    }
    Object.values(o).forEach((v) => indexById(v, out));
  }
  return out;
}

// Resolve any entity / anchor / marker to a world [x, z]. Follows { ref, at } chains.
export function resolveXZ(ctx, e, depth = 0) {
  if (depth > 4) throw new Error('blockout: ref loop');
  if (e.ref !== undefined) {
    const base = ctx.byId.get(e.ref);
    if (!base) throw new Error(`blockout: unknown ref "${e.ref}"`);
    return resolveXZ(ctx, e.at ? { pos: base[e.at] } : base, depth + 1);
  }
  for (const k of ['pos', 'center', 'from', 'world']) {
    const v = e[k];
    if (v) return v.length === 3 ? [v[0], v[2]] : [v[0], v[1]];
  }
  throw new Error(`blockout: no position on ${e.id ?? '(entity)'}`);
}

export function validateBlockout(d, { pillars = 4 } = {}) {
  const errs = [];
  const need = ['version', 'units', 'axes', 'worldBounds', 'map', 'town', 'arena', 'cliff', 'citadel', 'anchors', 'combat', 'colliders', 'links'];
  for (const k of need) if (!(k in d)) errs.push(`missing "${k}"`);
  if (errs.length) throw new Error('blockout invalid: ' + errs.join('; '));
  if (d.units !== 'm') errs.push('units must be "m"');
  if (d.axes.north !== '-Z' || d.axes.modelFront !== '+Z') errs.push('axes must be north=-Z, modelFront=+Z');
  let byId;
  try { byId = indexById(d); } catch (e) { throw new Error('blockout invalid: ' + e.message); }
  const bad = (o, p = '$') => {
    if (typeof o === 'number' && !Number.isFinite(o)) errs.push(`non-finite at ${p}`);
    else if (Array.isArray(o)) o.forEach((v, i) => bad(v, `${p}[${i}]`));
    else if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => bad(v, `${p}.${k}`));
  };
  bad(d);
  for (let k = 0; k < pillars; k++) if (!byId.has(`pillar_${k}`)) errs.push(`pillar_${k} missing`);
  for (const c of d.colliders) {
    if (c.ref && !byId.has(c.ref)) errs.push(`${c.id}: ref "${c.ref}" not found`);
    if (c.pointsRef && !digPath(d, c.pointsRef)) errs.push(`${c.id}: pointsRef "${c.pointsRef}" not found`);
  }
  const { imageSize: [w, h], viewBox: vb } = d.map;
  if (Math.abs(vb[2] / vb[3] - w / h) > 0.005) errs.push('map viewBox aspect != image aspect');
  const cal = d.map.calibration;
  if (!(cal.metersPerUnitX > 0)) errs.push('calibration.metersPerUnitX must be > 0');
  if (!(cal.zPoints?.length >= 2) || cal.zPoints.some((p, i, a) => i && (p.z <= a[i - 1].z || p.y <= a[i - 1].y))) errs.push('calibration.zPoints must be 2+ points, increasing in z and y');
  for (const m of d.map.markers) {
    if (!Array.isArray(m.art) || m.art.length !== 2) errs.push(`marker ${m.id}: needs art [x, y]`);
    if (m.world !== null && !(Array.isArray(m.world) && m.world.length === 3)) errs.push(`marker ${m.id}: world must be [x, y, z] or null`);
  }
  const places = new Set(d.map.markers.map((m) => m.id));
  for (const l of d.links) {
    for (const end of [l.from, l.to]) if (!places.has(end)) errs.push(`${l.id}: no marker "${end}"`);
    if (!['walk', 'door', 'tunnel'].includes(l.kind)) errs.push(`${l.id}: unknown kind "${l.kind}"`);
    if (l.kind === 'door' && !l.at) errs.push(`${l.id}: a door needs "at"`);
    if (l.via && !byId.has(l.via)) errs.push(`${l.id}: gate "${l.via}" not found`);
    if (l.lock && !l.lock.anyOf?.every((c) => typeof c.flag === 'string' || Number.isFinite(c.karmaMax))) errs.push(`${l.id}: a lock needs anyOf with karmaMax or flag`);
  }
  if (d.combat.diameter < 48 || d.combat.clearance < 18) errs.push('combat slice below 48 m / 18 m spec');
  if (errs.length) throw new Error('blockout invalid: ' + errs.join('; '));
  return true;
}

function digPath(o, path) { return path.split('.').reduce((a, k) => (a == null ? a : a[k]), o); }

function buildContext(data) {
  const ctx = { data, byId: indexById(data) };
  return Object.freeze(ctx);
}

// ---------- 2D map (map.html) ----------
// The illustration is not to scale: x is linear, depth is piecewise linear between calibration.zPoints.
function lerpTable(points, from, to, v) {
  let i = 0;
  while (i < points.length - 2 && v > points[i + 1][from]) i++;
  const a = points[i], b = points[i + 1];
  return a[to] + ((v - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
}
export function worldToMap(ctx, x, z) {             // metres -> viewBox units (e.g. a live player dot)
  const c = ctx.data.map.calibration;
  return [c.originX + x / c.metersPerUnitX, lerpTable(c.zPoints, 'z', 'y', z)];
}
export function mapToWorld(ctx, mx, my) {           // viewBox units -> metres, approximate
  const c = ctx.data.map.calibration;
  return [(mx - c.originX) * c.metersPerUnitX, lerpTable(c.zPoints, 'y', 'z', my)];
}
export function landmarks(ctx) { return ctx.data.map.markers; }
export function landmark(ctx, id) { return ctx.data.map.markers.find((m) => m.id === id) ?? null; }

// ---------- sanctum combat slice (not built yet) ----------
export function combatToWorld(ctx, [x, y, z]) {
  const [cx, cy, cz] = ctx.data.combat.worldCenter;
  return [cx + x, cy + y, cz + z];
}
export function combatAnchor(ctx, name) { return ctx.data.combat.anchors[name].pos; }

export function resolveColliders(ctx) {
  const { data } = ctx;
  return data.colliders.map((c) => {
    const out = { ...c };
    if (c.ref) { const [x, z] = resolveXZ(ctx, ctx.byId.get(c.ref)); out.position = [x, z]; }
    if (c.pointsRef) out.points = digPath(data, c.pointsRef);
    return out;
  });
}

// Rapier descriptors. `RAPIER` is the initialised module; world is only ever created/freed by the combat slice.
export function rapierDescriptors(RAPIER, ctx, frame = 'combat') {
  const out = [];
  for (const c of resolveColliders(ctx).filter((k) => k.frame === frame)) {
    if (c.shape === 'cylinder') {
      out.push({ id: c.id, desc: RAPIER.ColliderDesc.cylinder(c.height / 2, c.radius).setTranslation(c.position[0], c.height / 2, c.position[1]) });
    } else if (c.shape === 'ring_inner') {            // approximated by cuboid segments on a circle
      const n = 48, len = (2 * Math.PI * c.radius) / n, t = c.thickness ?? 1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, s = Math.sin(a / 2), q = Math.cos(a / 2);
        out.push({ id: `${c.id}_${i}`, desc: RAPIER.ColliderDesc.cuboid(len / 2 + 0.05, c.height / 2, t / 2)
          .setTranslation(Math.sin(a) * c.radius, c.height / 2, Math.cos(a) * c.radius)
          .setRotation({ x: 0, y: s, z: 0, w: q }) });
      }
    }
  }
  return out;
}

// Keep the combat camera inside the sanctum (radius) and between floor/ceiling.
export function clampCombatCamera(ctx, [x, y, z]) {
  const { maxRadius, minY, maxY } = ctx.data.combat.camera;
  const r = Math.hypot(x, z), k = r > maxRadius ? maxRadius / r : 1;
  return [x * k, Math.min(Math.max(y, minY), maxY), z * k];
}

// Deterministic PRNG for any runtime-only decoration (never use it to re-roll baked placements).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
