// Pure logic for sword trails: no three.js, no DOM. Vectors are [x,y,z] arrays.

/** How long a ribbon sample stays (seconds) and the visible share left at age `age`. */
export const RIBBON_LIFE = 0.16;
export function ribbonFade(age, life = RIBBON_LIFE) {
  const f = 1 - age / life;
  return f > 0 ? (f < 1 ? f : 1) : 0;
}

/** Lifetimes for cut marks and thrust streaks. */
export function markLife(heavy) { return heavy ? 0.24 : 0.16; }
export function thrustLife(heavy) { return heavy ? 0.2 : 0.14; }

/** A fixed ring of preallocated slots; `take()` reuses the oldest one. */
export function createPool(size, make) {
  const items = Array.from({ length: size }, (_, i) => make(i));
  let next = 0;
  return {
    items,
    take() { const it = items[next]; next = (next + 1) % size; return it; }
  };
}

/**
 * A ring buffer of ribbon samples for one swing. `push` fills `steps` samples
 * between the previous and current hilt/tip so fast swings stay smooth.
 * Sample: {base:[3], tip:[3], time, head}. Nothing is allocated after creation.
 */
export function createRibbon(capacity = 512) {
  const samples = Array.from({ length: capacity }, () => ({ base: [0, 0, 0], tip: [0, 0, 0], time: 0, head: 0 }));
  const prev = [0, 0, 0], older = [0, 0, 0], dir = [0, 0, 0], cur = [0, 0, 0], d = [0, 0, 0];
  const r = { samples, capacity, next: 0, size: 0, serial: 0, active: false, last: 0, length: 0, inner: 0.35 };

  r.reset = (inner) => { r.next = r.size = r.serial = 0; r.active = false; r.inner = inner; };
  r.at = (j) => samples[(r.next - r.size + j + capacity) % capacity];
  r.push = (hilt, tip, time) => {
    for (let k = 0; k < 3; k++) { cur[k] = hilt[k]; d[k] = tip[k] - hilt[k]; }
    const len = Math.hypot(d[0], d[1], d[2]) || 1e-6;
    for (let k = 0; k < 3; k++) d[k] /= len;
    if (!r.active) {
      for (let k = 0; k < 3; k++) { prev[k] = older[k] = cur[k]; dir[k] = d[k]; }
      r.length = len; r.last = time;
    }
    const steps = r.active ? 7 : 1;
    for (let i = 1; i <= steps; i++) {
      const u = i / steps, bend = u * (1 - u) * (1 - u);
      const s = samples[r.next];
      // Blade direction: normalized lerp; length: linear.
      let nx = dir[0] + (d[0] - dir[0]) * u, ny = dir[1] + (d[1] - dir[1]) * u, nz = dir[2] + (d[2] - dir[2]) * u;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const l = (r.length + (len - r.length) * u) / nl;
      nx *= l; ny *= l; nz *= l;
      for (let k = 0; k < 3; k++) {
        // Hilt path: Catmull-Rom style blend using the previous step as tangent.
        const c = prev[k] + (cur[k] - prev[k]) * (u - bend) + (cur[k] - older[k]) * 0.5 * bend;
        const n = k === 0 ? nx : k === 1 ? ny : nz;
        s.tip[k] = c + n;
        s.base[k] = c + n * r.inner;
      }
      s.time = r.last + (time - r.last) * u;
      s.head = Math.min(1, r.serial++ / 2);
      r.next = (r.next + 1) % capacity;
      r.size = Math.min(capacity, r.size + 1);
    }
    for (let k = 0; k < 3; k++) { older[k] = prev[k]; prev[k] = cur[k]; dir[k] = d[k]; }
    r.length = len; r.last = time; r.active = true;
  };
  return r;
}

/**
 * Writes visible ribbon quads into flat arrays. Returns {vertices, indices} counts.
 * pos/shade/params: Float32Array (3 per vertex); idx: Uint16Array/Uint32Array.
 * The base edge slides toward the tip as the sample fades.
 */
export function buildRibbon(ribbon, color, now, out, vertex = 0, index = 0, life = RIBBON_LIFE) {
  const { pos, shade, params, idx } = out;
  let first = true;
  for (let j = 0; j < ribbon.size; j++) {
    const s = ribbon.at(j), fade = ribbonFade(now - s.time, life);
    if (fade <= 0) continue;
    if ((vertex + 2) * 3 > pos.length) break;
    const v = vertex * 3;
    for (let k = 0; k < 3; k++) {
      pos[v + k] = s.tip[k] + (s.base[k] - s.tip[k]) * fade;
      pos[v + 3 + k] = s.tip[k];
      shade[v + k] = shade[v + 3 + k] = color[k];
    }
    params[v] = 0; params[v + 1] = fade; params[v + 2] = s.head;
    params[v + 3] = 1; params[v + 4] = fade; params[v + 5] = s.head;
    if (!first) {
      idx[index++] = vertex - 2; idx[index++] = vertex - 1; idx[index++] = vertex;
      idx[index++] = vertex; idx[index++] = vertex - 1; idx[index++] = vertex + 1;
    }
    first = false;
    vertex += 2;
  }
  return { vertices: vertex, indices: index };
}

/** Quality per level: 'phone' halves sample capacity and drops sparks. */
export function levelConfig(level = 'full') {
  return level === 'phone'
    ? { capacity: 192, marks: 10, sparks: 0, alpha: 0.85 }
    : { capacity: 512, marks: 16, sparks: 96, alpha: 1 };
}
