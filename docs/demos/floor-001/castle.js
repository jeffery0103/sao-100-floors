import * as THREE from 'three';
import { masonry, tinted } from './architecture.js';
import { ashlar, cutStone, stoneCutter, shingle, turned, spireShape } from './fabric.js?v=2';

const { sin, cos, PI, sqrt } = Math;

// Pointed arch. Both flanks are arcs struck from beyond the centre line.
const LEAN = .38;
const apex = r => r * sqrt(1 + 2 * LEAN);
function flank(r, spring, n = 14) {
  const c = LEAN * r, R = r + c, end = Math.acos(c / R), out = [];
  for (let i = 0; i <= n; i++) { const a = end * i / n; out.push([R * cos(a) - c, spring + R * sin(a)]); }
  return out;
}
function outline(r, spring, base = 0) {
  const right = flank(r, spring);
  return [[r, base], ...right, ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y]), [-r, base]];
}
const path = points => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

// The exterior of the Black Iron Palace, around the existing walk-in hall.
// Local metres, +Z faces the plaza. The hall occupies |x| < 18, y < 23.
export function buildCastle(m) {
  const { add, box, solid, finish } = masonry();
  const stone = ashlar(0x4b505c, 1.5, .66);
  const dark = ashlar(0x2c3039, 1.3, .6);
  const pale = ashlar(0xc4b9a4, 1.9, .9, { roughness: .78 });
  const slate = shingle(0x2a4568, .46, .5, { roughness: .5, metalness: .18 });
  const dome = new THREE.MeshStandardMaterial({ color: 0x23476b, roughness: .5, metalness: .45 });
  const iron = m.wroughtIronMat, gold = tinted(m.brassMat, 0xf0c777), glass = m.windowGlassMat;

  const lathe = (mat, x, y, z, profile, sides = 8) => add(mat, turned(profile, sides).rotateY(PI / sides), x, y, z);
  const band = (mat, x, y, z, r, h, sides = 8, out = .3) =>
    lathe(mat, x, y, z, [[r, 0], [r + out, h * .45], [r + out, h * .8], [r, h]], sides);
  // Everything on a wall is drawn facing +Z, then turned to its own bearing.
  const turnedTo = (geo, yaw, reach, x, y, z) => geo.translate(0, 0, reach).rotateY(yaw).translate(x, y, z);

  function hoop(mat, r, spring, t, x, y, z, yaw = 0, reach = 0, legs = true) {
    const pts = outline(r, spring, legs ? 0 : spring).map(([a, b]) => new THREE.Vector3(a, b, 0));
    const path3 = new THREE.CurvePath();
    for (let i = 1; i < pts.length; i++) path3.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    add(mat, turnedTo(new THREE.TubeGeometry(path3, pts.length * 2, t, 6), yaw, reach, x, y, z), 0, 0, 0);
  }
  function window_(r, spring, x, y, z, yaw = 0, reach = 0, lights = 1) {
    const put = (mat, geo) => add(mat, turnedTo(geo, yaw, reach, x, y, z), 0, 0, 0);
    put(glass, new THREE.ShapeGeometry(path(outline(r, spring))).translate(0, 0, .06));
    hoop(pale, r + .1, spring, r * .10 + .07, x, y, z, yaw, reach + .12);
    hoop(iron, r * .92, spring, .05, x, y, z, yaw, reach + .1);
    put(pale, new THREE.BoxGeometry(2 * r + .7, .26, .55).translate(0, -.1, .15));
    if (lights > 1) {
      put(pale, new THREE.CylinderGeometry(.075, .09, spring, 6).translate(0, spring / 2, .14));
      for (const s of [-1, 1]) hoop(pale, r * .47, spring * .86, .06, x + s * r * .5 * cos(yaw), y, z - s * r * .5 * sin(yaw), yaw, reach + .12, false);
      put(pale, new THREE.TorusGeometry(r * .34, .065, 6, 20).translate(0, spring + r * .56, .14));
      put(gold, new THREE.TorusGeometry(r * .17, .035, 6, 16).translate(0, spring + r * .56, .15));
    }
    const bars = Math.floor(spring / 1.15);
    for (let i = 1; i <= bars; i++) put(iron, new THREE.BoxGeometry(2 * r, .05, .07).translate(0, spring * i / (bars + 1), .1));
  }
  function pinnacle(x, y, z, size = 1) {
    lathe(pale, x, y, z, [[.62 * size, 0], [.62 * size, 1.7 * size], [.8 * size, 1.9 * size], [.62 * size, 2.1 * size]], 4);
    lathe(slate, x, y + 2.1 * size, z, spireShape(.62 * size, 3.5 * size), 8);
    for (let i = 1; i < 4; i++) add(pale, new THREE.TorusGeometry((.5 - i * .1) * size, .07 * size, 5, 8).rotateX(PI / 2), x, y + (2.1 + i * .75) * size, z);
    add(gold, new THREE.SphereGeometry(.17 * size, 8, 6), x, y + 5.65 * size, z);
  }
  function finial(x, y, z, h) {
    add(gold, new THREE.CylinderGeometry(.05, .16, h, 8), x, y + h / 2, z);
    add(gold, new THREE.SphereGeometry(.34, 12, 8), x, y + h * .24, z);
    add(gold, new THREE.SphereGeometry(.2, 10, 8), x, y + h * .52, z);
    for (let i = 0; i < 4; i++) add(gold, new THREE.ConeGeometry(.1, .9, 4).rotateZ(PI / 2).translate(-.4, 0, 0).rotateY(i * PI / 2), x, y + h * .72, z);
  }
  function parapet(x, y, z, r, sides, size = .8) {
    const face = 2 * r * Math.tan(PI / sides), n = Math.max(2, Math.round(face / (size * 1.9)));
    for (let k = 0; k < sides; k++) for (let i = 0; i < n; i++) {
      const at = (i + .5) / n * face - face / 2, yaw = k * 2 * PI / sides;
      add(pale, turnedTo(new THREE.BoxGeometry(size, size * 1.15, .42).translate(at, size * .57, 0), yaw, r, x, y, z), 0, 0, 0);
    }
  }
  // Octagonal tower: battered foot, tall lights, corbelled gallery, open belfry, swept spire.
  function tower(x, z, r, shaft, belfry, spire) {
    lathe(dark, x, 0, z, [[r * 1.24, 0], [r * 1.2, 2.6], [r * 1.03, 4], [r, 4.2]]);
    lathe(stone, x, 4, z, [[r, 0], [r * .96, shaft - 4]]);
    const flat = r * cos(PI / 8);
    for (let k = 0; k < 8; k++) {
      const a = (k + .5) * PI / 4;
      add(pale, new THREE.CylinderGeometry(.17, .21, shaft - 4, 6), x + r * .985 * sin(a), 4 + (shaft - 4) / 2, z + r * .985 * cos(a));
      if (k % 2 === 0 && k !== 4) {
        const yaw = k * PI / 4;
        window_(r * .24, 5.6, x, 8, z, yaw, flat * .99);
        window_(r * .24, 5.6, x, shaft - 11, z, yaw, flat * .965);
      }
    }
    for (const y of [4, 17, 25.5]) if (y < shaft - 4) { band(pale, x, y, z, r, .6); band(gold, x, y + .6, z, r * .985, .14, 8, .1); }
    // Corbels carry the gallery.
    const g = r * 1.22;
    lathe(pale, x, shaft - 1.6, z, [[r * .96, 0], [r * 1.03, .5], [g * .97, 1.5], [g, 1.6], [g, 2.1]]);
    for (let k = 0; k < 24; k++) { const a = k * PI / 12; add(dark, new THREE.BoxGeometry(.34, 1, .7), x + r * 1.08 * sin(a), shaft - .7, z + r * 1.08 * cos(a), 0, a); }
    parapet(x, shaft + .5, z, g * cos(PI / 8) - .2, 8, .75);
    // Belfry: eight piers, pointed openings, a lit core.
    const b = r * .84, y = shaft + .4;
    lathe(glass, x, y, z, [[b * .72, 0], [b * .72, belfry]]);
    for (let k = 0; k < 8; k++) {
      const a = (k + .5) * PI / 4;
      add(stone, new THREE.BoxGeometry(.75, belfry, .9), x + b * sin(a), y + belfry / 2, z + b * cos(a), 0, a);
      add(pale, new THREE.CylinderGeometry(.13, .15, belfry, 6), x + (b + .48) * sin(a), y + belfry / 2, z + (b + .48) * cos(a));
      hoop(pale, b * .27, belfry * .62, .13, x, y, z, k * PI / 4, b * .97);
      if (k % 2 === 0) pinnacle(x + g * .93 * sin(a), y + .1, z + g * .93 * cos(a), .72);
      if (k % 2) pinnacle(x + g * .93 * sin(a), y + .1, z + g * .93 * cos(a), .72);
    }
    lathe(pale, x, y + belfry - .9, z, [[b * .9, 0], [b * 1.08, .3], [b * 1.17, .8], [b * 1.17, 1.15], [b, 1.2]]);
    band(gold, x, y + belfry + .05, z, b * 1.1, .2, 8, .12);
    const top = y + belfry + .2;
    lathe(slate, x, top, z, spireShape(b * 1.1, spire));
    // Gabled lucarnes break the slope.
    for (let k = 0; k < 4; k++) {
      const yaw = k * PI / 2, reach = b * .80;
      add(pale, turnedTo(new THREE.BoxGeometry(1.1, 1.9, 1.2), yaw, reach, x, top + spire * .16, z), 0, 0, 0);
      add(glass, turnedTo(new THREE.PlaneGeometry(.62, 1.25), yaw, reach + .62, x, top + spire * .16, z), 0, 0, 0);
      add(slate, turnedTo(turned([[1, 0], [.02, 1.7]], 4).rotateY(PI / 4), yaw, reach, x, top + spire * .16 + .95, z), 0, 0, 0);
    }
    for (let k = 0; k < 8; k++) {
      const a = (k + .5) * PI / 4, P = spireShape(b * 1.1, spire).map(([q, h]) => new THREE.Vector3(q * sin(a), h, q * cos(a)));
      add(gold, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 14, .075, 5), x, top, z);
    }
    finial(x, top + spire - .3, z, 4.6);
  }

  // ---- West front ----
  const Z = 18.2, FACE = Z + 1.2;
  const wall = [[-7.4, 0], [-7.4, 25], [7.4, 25], [7.4, 0], ...outline(5.3, 6.6)];
  solid(stone, path(wall), 0, 0, Z, 2.4);
  const cut = stoneCutter(41);
  const pier = cutStone(0x515563), trim = cutStone(0xb8ab93), voussoir = cutStone(0x393b46);
  // Six receding orders. Alternate stone and iron, with a gilt inner edge.
  for (let i = 0; i < 6; i++) {
    const r = 5.35 + i * .29, z = FACE + .1 + i * .42;
    const ring = path(outline(r + .34, 6.6));
    ring.holes.push(new THREE.Path(outline(r, 6.6).map(([x, y]) => new THREE.Vector2(x, y))));
    solid(i % 2 ? dark : pale, ring, 0, 0, z, .46);
    // Bed wedge stones into the outer mouldings, following both arch radii.
    if (i >= 4) for (const side of [-1, 1]) {
      const inner = flank(r + .075, 6.6), outer = flank(r + .39, 6.6);
      for (let k = 0; k < inner.length - 1; k++) {
        const wedge = cut(.32, .8, .24);
        const p = wedge.attributes.position;
        for (let j = 0; j < p.count; j++) {
          const u = .5 + side*p.getX(j)/.32, v = .5 + p.getY(j)/.81;
          const at = (a, axis) => THREE.MathUtils.lerp(a[k][axis], a[k+1][axis], v);
          const coord = axis => THREE.MathUtils.lerp(at(inner, axis), at(outer, axis), u);
          p.setXYZ(j, side*coord(0), coord(1), p.getZ(j));
        }
        wedge.computeVertexNormals();
        add(i === 4 ? trim : voussoir, wedge, 0, 0, z + .2 + .035*sin(k*8+side));
      }
    }
    if (i === 0 || i === 3 || i === 5) hoop(gold, r + .02, 6.6, .075, 0, 0, z + .25);
    for (const s of [-1, 1]) {
      add(i % 2 ? iron : pale, new THREE.CylinderGeometry(.13, .15, 5.6, 8), s * (r + .1), 3.4, z + .3);
      add(gold, new THREE.CylinderGeometry(.24, .13, .4, 8), s * (r + .1), 6.35, z + .3);
    }
  }
  // Crockets climb the outer order to a gilt finial.
  const crown = flank(7.25, 6.6, 9);
  for (const [i, [x, y]] of crown.entries()) for (const s of [-1, 1])
    if (i) add(i % 2 ? pale : gold, new THREE.OctahedronGeometry(.3), s * x, y, FACE + 2.1);
  finial(0, 6.6 + apex(7.25) - .4, FACE + 2.1, 1.7);

  // Rose window, set deep in five mouldings.
  const ry = 20.1;
  add(m.roseGlassMat, new THREE.CircleGeometry(3.5, 64), 0, ry, FACE + .06);
  for (const [r, t, z, mat] of [[4.35, .26, .3, pale], [4.02, .15, .42, dark], [3.78, .13, .34, pale], [3.55, .08, .28, gold], [1.02, .11, .26, pale], [.8, .06, .3, gold]])
    add(mat, new THREE.TorusGeometry(r, t, 8, 64), 0, ry, FACE + z);
  for (let i = 0; i < 16; i++) {
    const a = i * PI / 8;
    add(pale, new THREE.CylinderGeometry(.055, .075, 1.75, 6).translate(0, 1.88, 0), 0, ry, FACE + .2, a);
    add(pale, new THREE.TorusGeometry(.52, .06, 6, 20), 2.95 * cos(a + PI / 16), ry + 2.95 * sin(a + PI / 16), FACE + .2);
  }
  // Star tracery fills the spandrels.
  for (const s of [-1, 1]) for (const [x, y] of [[5.6, 23.4], [5.9, 16.6]]) {
    add(pale, new THREE.TorusGeometry(.78, .11, 6, 24), s * x, y, FACE + .1);
    add(gold, new THREE.TorusGeometry(.42, .05, 6, 4), s * x, y, FACE + .1);
    add(glass, new THREE.CircleGeometry(.74, 24), s * x, y, FACE + .05);
  }

  for (const s of [-1, 1]) {
    box(stone, s * 12.6, 12.5, Z, 10.6, 25, 2.4);
    box(dark, s * 11.7, 1.1, FACE + .15, 8.4, 2.2, .7);
    box(pale, s * 11.7, 2.35, FACE + .2, 8.4, .32, .95);
    // Arcade, great traceried light, then a gallery of small arches.
    for (const x of [9.55, 11.55, 13.55]) window_(.68, 2.7, s * x, 3.1, FACE);
    box(pale, s * 11.6, 7.55, FACE + .15, 8, .36, .8);
    box(gold, s * 11.6, 7.82, FACE + .15, 8, .1, .72);
    window_(1.42, 7.1, s * 9.9, 8.7, FACE, 0, 0, 2);
    window_(1.42, 7.1, s * 13.2, 8.7, FACE, 0, 0, 2);
    box(pale, s * 11.6, 19.1, FACE + .15, 8, .36, .8);
    for (let i = 0; i < 7; i++) {
      const x = s * (8.6 + i * 1.02);
      hoop(pale, .42, 2, .085, x, 20, FACE + .28);
      add(glass, new THREE.ShapeGeometry(path(outline(.4, 2))), x, 20, FACE + .03);
    }
    // Buttresses step back as they rise. The banners hang on the inner pair.
    for (const x of [7.55, 15.5]) {
      for (const [y0, y1, w, d] of [[0, 8, 1.7, 2], [8, 16.5, 1.4, 1.5], [16.5, 24.6, 1.1, 1]]) {
        // A recessed core closes the joints between projecting courses.
        box(dark, s*x, (y0+y1)/2, FACE+d/2-.27, w-.16, y1-y0, d-.18);
        const count = Math.round((y1-y0)/.73);
        let low = y0;
        for (let j=1; j<=count; j++) {
          const phase = j*7.8 + s*x + y0;
          const high = y0 + (y1-y0)*j/count + (j===count ? 0 : .105*sin(phase));
          add(pier, cut(w+.09*cos(phase), high-low+.012, d+.09*sin(phase)),
            s*x+.035*sin(phase), (low+high)/2, FACE+d/2-.2+.04*cos(phase));
          low = high;
        }
        box(pale, s * x, y1, FACE + d / 2 - .1, w + .34, .34, d + .4);
        box(gold, s * x, y1 - .28, FACE + d / 2 - .15, w + .14, .1, d + .2);
      }
      pinnacle(s * x, 24.7, FACE + .3, 1.35);
    }
  }
  // Cornice, corbels and pierced parapet.
  box(pale, 0, 25.1, FACE, 36, .5, 1.5);
  box(gold, 0, 25.45, FACE, 36, .14, 1.2);
  for (let i = -20; i <= 20; i++) box(dark, i * .86, 24.55, FACE + .35, .36, .7, .7);
  box(pale, 0, 27.2, FACE - .1, 36, .26, .6);
  for (let i = -17; i <= 17; i++) {
    if (i < 17) add(pale, new THREE.TorusGeometry(.5, .085, 6, 18), (i + .5) * 1.04, 26.3, FACE - .1);
    box(pale, i * 1.04, 26.3, FACE - .1, .15, 1.6, .34);
  }

  box(iron, 0, 23.4, -1.6, 39, 1.2, 37.6);

  // Vaulting ribs inside the hall, one pair of arches for each pair of columns.
  for (let i = 0; i < 5; i++) {
    const z = -14 + i * 7.2;
    hoop(pale, 11.3, 7.4, .3, 0, 0, z, 0, 0, false);
    hoop(gold, 10.95, 7.4, .07, 0, 0, z, 0, 0, false);
    for (const s of [-1, 1]) add(gold, new THREE.CylinderGeometry(1.25, .85, .9, 16), s * 11.5, 7.3, z);
  }

  // ---- Side walls ----
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const z = -15.5 + i * 7;
    box(stone, s * 20.3, 11.5, z, 1.4, 23, 1.5);
    box(pale, s * 20.4, 23, z, 1.9, .5, 1.9);
    pinnacle(s * 20.4, 23.2, z, 1.15);
    if (i < 4) window_(1.35, 7, 0, 9, z + 3.5, s * PI / 2, 19.85, 2);
  }
  for (const s of [-1, 1]) { box(stone, s * 19.75, 11.6, -1, .2, 23.2, 37); box(pale, s * 19.8, 23.4, -1, 1.2, .6, 38); }

  // ---- Drum, ribbed dome and lantern ----
  const D = -1, R = 13.4, base = 24;
  lathe(dark, 0, base, D, [[R + 2.4, 0], [R + 2.2, 1.6], [R + .5, 2.2]], 16);
  lathe(stone, 0, base + 2, D, [[R, 0], [R, 8]], 16);
  for (let k = 0; k < 16; k++) {
    const a = k * PI / 8, e = a + PI / 16, reach = R * cos(PI / 16);
    window_(1.12, 4, 0, base + 3, D, a, reach);
    for (const d of [-.045, .045]) add(pale, new THREE.CylinderGeometry(.24, .28, 7.4, 8), (R + .3) * sin(e + d), base + 6, D + (R + .3) * cos(e + d));
    add(gold, new THREE.CylinderGeometry(.62, .34, .55, 8), (R + .3) * sin(e), base + 9.5, D + (R + .3) * cos(e));
  }
  lathe(pale, 0, base + 9.7, D, [[R, 0], [R + 1.1, .4], [R + 1.1, .95], [R + .3, 1.2], [R + .3, 1.6]], 48);
  lathe(gold, 0, base + 11.2, D, [[R + .3, 0], [R + .55, .15], [R + .3, .3]], 48);
  // Sixteen swelling gores between gilt ribs.
  const rise = 17.5, foot = base + 11.4, top = 1.9;
  const swell = t => (R + .1) * Math.pow(cos(t * PI / 2), .78) * (1 + .055 * sin(PI * Math.min(1, t * 1.9))) * (1 - t) + (R * Math.pow(1 - t, .62)) * t + top * t;
  const gores = 16, steps = 26, per = 10, xyz = [], ix = [];
  for (let j = 0; j <= steps; j++) for (let i = 0; i <= gores * per; i++) {
    const t = j / steps, a = i / (gores * per) * 2 * PI, bulge = 1 + .045 * Math.abs(sin(a * gores / 2)) * (1 - t);
    const r = swell(t) * bulge;
    xyz.push(r * sin(a), t * rise, r * cos(a));
    if (i && j) { const p = xyz.length / 3 - 1, q = p - gores * per - 1; ix.push(q - 1, q, p, q - 1, p, p - 1); }
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  shell.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(xyz.length / 3 * 2), 2));
  shell.setIndex(ix); shell.computeVertexNormals();
  add(dome, shell, 0, foot, D);
  for (let k = 0; k < gores; k++) {
    const a = k * 2 * PI / gores, curve = [];
    for (let j = 0; j <= 16; j++) { const t = j / 16, r = swell(t) + .06; curve.push(new THREE.Vector3(r * sin(a), t * rise, r * cos(a))); }
    add(gold, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve), 32, .17, 6), 0, foot, D);
  }
  // Lucarnes ring the foot of the dome.
  for (let k = 0; k < 8; k++) {
    const yaw = (k + .5) * PI / 4, reach = R - .35;
    add(pale, turnedTo(new THREE.CylinderGeometry(1.12, 1.12, 1.3, 20).rotateX(PI / 2), yaw, reach, 0, foot + 3.2, D), 0, 0, 0);
    add(glass, turnedTo(new THREE.CircleGeometry(.8, 20), yaw, reach + .68, 0, foot + 3.2, D), 0, 0, 0);
    add(gold, turnedTo(new THREE.TorusGeometry(.88, .1, 6, 20), yaw, reach + .68, 0, foot + 3.2, D), 0, 0, 0);
  }
  const L = foot + rise - .3;
  lathe(pale, 0, L, D, [[2.6, 0], [2.9, .4], [2.6, .8], [2, .9]], 16);
  lathe(glass, 0, L + .8, D, [[1.45, 0], [1.45, 3.6]], 8);
  for (let k = 0; k < 8; k++) { const a = k * PI / 4; add(pale, new THREE.CylinderGeometry(.17, .2, 3.6, 8), 1.95 * sin(a), L + 2.6, D + 1.95 * cos(a)); }
  lathe(pale, 0, L + 4.3, D, [[1.8, 0], [2.6, .3], [2.5, .7], [1.9, .8]], 16);
  lathe(slate, 0, L + 5, D, [[2.5, 0], [2.3, .7], [1.4, 1.8], [.75, 3.1], [.3, 5], [.05, 7]], 16);
  finial(0, L + 11.6, D, 5);

  // Flying buttresses spring from outer piers to the drum.
  for (let k = 0; k < 8; k++) {
    const a = (k + .5) * PI / 4, far = 18.2, x = far * sin(a), z = D + far * cos(a);
    add(stone, turnedTo(new THREE.BoxGeometry(1.5, 6.4, 1.9), a, far, 0, base + 3.2, D), 0, 0, 0);
    pinnacle(x, base + 6.3, z, 1.3);
    const rib = new THREE.Shape();
    rib.moveTo(0, 4.6); rib.quadraticCurveTo(2.9, 5.2, 4.7, 8.6); rib.lineTo(4.7, 9.6); rib.lineTo(0, 6.1); rib.closePath();
    const geo = new THREE.ExtrudeGeometry(rib, { depth: .8, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -.4).rotateY(PI / 2);
    // The rib now runs along -Z, from the pier in toward the drum.
    add(pale, geo.translate(0, 0, far).rotateY(a).translate(0, base, D), 0, 0, 0);
  }

  for (const s of [-1, 1]) {
    tower(s * 22, 17.4, 4.1, 33, 6.6, 17.5);
    tower(s * 21.8, -22.8, 3.6, 38, 6, 16);
  }
  return finish('Black Iron Palace');
}

// The way into the dungeon: recessed orders round a pair of bronze doors.
// Local origin at the foot of the tower wall, +Z toward the road.
export function buildLabyrinthGate(m) {
  const { add, box, solid, finish } = masonry();
  const pale = ashlar(0xa9a08f, 1.1, .6), dark = ashlar(0x4a4e58, 1.1, .6);
  const bronze = new THREE.MeshStandardMaterial({ color: 0x8a5f38, roughness: .5, metalness: .25 });
  const gold = tinted(m.brassMat, 0xe0b467);
  const rune = new THREE.MeshBasicMaterial({ color: new THREE.Color(.22, 1.1, 1.5) });
  const base = 1.1, spring = 4.5, R = 2.7;
  solid(bronze, path(outline(R + .1, spring)), 0, base, .12, .22);
  for (let i = 0; i < 5; i++) {
    const r = R + i * .32, ring = path(outline(r + .37, spring));
    ring.holes.push(new THREE.Path(outline(r, spring).map(([x, y]) => new THREE.Vector2(x, y))));
    solid(i % 2 ? dark : pale, ring, 0, base, .35 + i * .42, .5);
    for (const s of [-1, 1]) {
      add(i % 2 ? pale : dark, new THREE.CylinderGeometry(.12, .14, spring - .5, 8), s * (r + .12), base + spring / 2 - .1, .68 + i * .42);
      add(gold, new THREE.CylinderGeometry(.22, .12, .34, 8), s * (r + .12), base + spring - .2, .68 + i * .42);
    }
  }
  box(gold, 0, base + 4.2, .26, .1, 8.2, .1);
  for (const s of [-1, 1]) {
    for (const y of [.7, 2.5, 4.3]) box(gold, s * 1.35, base + y, .27, 2.45, .15, .1);
    for (const x of [.45, 1.3, 2.15]) for (const y of [.7, 2.5, 4.3]) add(gold, new THREE.SphereGeometry(.1, 8, 6), s * x, base + y, .34);
    add(gold, new THREE.TorusGeometry(.27, .05, 8, 20), s * .5, base + 1.75, .4);
  }
  // Floor seal across both leaves.
  const y = base + 3.4;
  for (const [r, t, mat] of [[1.32, .1, gold], [1.12, .035, rune], [.52, .035, rune]]) add(mat, new THREE.TorusGeometry(r, t, 6, 40), 0, y, .38);
  for (let k = 0; k < 8; k++) add(rune, new THREE.BoxGeometry(.05, k % 2 ? .34 : .55, .04).translate(0, .84, 0), 0, y, .38, k * PI / 4);
  // Lamps on the outer jambs.
  for (const s of [-1, 1]) {
    box(dark, s * 3.68, .3, 1.35, 1.75, 1.7, 2.7);
    box(pale, s * 3.68, 1.12, 1.35, 1.9, .2, 2.84);
    box(m.wroughtIronMat, s * 4.15, base + 3.6, 2.75, .1, .1, .7);
    add(m.warmLanternMat, new THREE.CylinderGeometry(.2, .15, .55, 6), s * 4.15, base + 3.1, 3.05);
    add(m.wroughtIronMat, new THREE.ConeGeometry(.3, .34, 6), s * 4.15, base + 3.52, 3.05);
  }
  for (let i = 0; i < 4; i++) box(i % 2 ? dark : pale, 0, base - .14 - i * .27, 1.3 + i * .32, 7 + i * .5, .28, 2.6 + i * .64);
  return finish('Labyrinth gate');
}

// Tall leaded lights for the hall: a star over a field of blue, red and gold.
function stainedGlass() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 704;
  const c = canvas.getContext('2d');
  const tones = ['#1d4f9e', '#2f7cc4', '#66b4dc', '#17386f', '#2b63b4', '#8a2434', '#d59a35'];
  c.fillStyle = '#0a0d14'; c.fillRect(0, 0, 256, 704);
  c.beginPath(); c.moveTo(8, 700); c.lineTo(8, 170); c.quadraticCurveTo(12, 60, 128, 6); c.quadraticCurveTo(244, 60, 248, 170); c.lineTo(248, 700); c.closePath(); c.clip();
  for (let j = 0; j < 23; j++) for (let i = -1; i < 9; i++) {
    const x = i * 32 + (j % 2) * 16, y = j * 32, pick = Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758.5) % 1;
    c.fillStyle = tones[i === 0 || i === 7 ? 5 + j % 2 : Math.floor(pick * 5)];
    c.beginPath(); c.moveTo(x + 16, y - 30); c.lineTo(x + 31, y); c.lineTo(x + 16, y + 30); c.lineTo(x + 1, y); c.fill();
  }
  for (const [y, r] of [[170, 62], [400, 48], [600, 48]]) {
    c.fillStyle = '#0a0d14'; c.beginPath(); c.arc(128, y, r + 8, 0, 7); c.fill();
    c.fillStyle = '#7fc4e8'; c.beginPath(); c.arc(128, y, r, 0, 7); c.fill();
    c.fillStyle = '#f0bd55'; c.strokeStyle = '#0a0d14'; c.lineWidth = 4;
    c.beginPath();
    for (let k = 0; k < 16; k++) { const a = k * PI / 8, q = k % 2 ? r * .38 : r * .92; c.lineTo(128 + q * sin(a), y - q * cos(a)); }
    c.closePath(); c.fill(); c.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}

// The first version stays available to other floors. Take its outer shell away here.
export function clearOldShell(group, m) {
  const wall = ashlar(0x4b443b, 1.5, .7), floor = ashlar(0x5f574b, 2.4, 2.4, { roughness: .26, metalness: .35 });
  const panes = new THREE.MeshBasicMaterial({ map: stainedGlass(), side: THREE.DoubleSide });
  for (const child of [...group.children]) {
    const { x, y } = child.position;
    if (child.name.startsWith('Black Iron Palace') || y >= 23 || (Math.abs(x) === 19.2)) group.remove(child);
    else if (child.isMesh) {
      const { material, geometry } = child;
      if (material.isMeshBasicMaterial && geometry.type === 'PlaneGeometry') child.material = panes;
      else if (geometry.parameters?.width === 38) child.material = floor;
      else if (material === m.blackIronMat) child.material = wall;
      else if (material.map && material.map === m.blackIronMat.map) {
        // Polished iron columns and beams, without the tread-plate pattern.
        material.map = material.normalMap = null;
        material.color.setHex(0x34322f);
      }
    }
  }
}
