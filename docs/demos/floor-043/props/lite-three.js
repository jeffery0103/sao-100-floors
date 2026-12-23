import * as T from '../../floor-041/three.module.min.js';

// Geometry budget wrapper ONLY for Gemini-generated static plaza props.
// Keeps the exact handcrafted silhouettes while avoiding multi-million-triangle
// lathe/extrude/rivet blowups alongside Floor 43's existing 7.5M-tri plaza.
export * from '../../floor-041/three.module.min.js';

function downsamplePoints(points, maxPts) {
  if (!Array.isArray(points) || points.length <= maxPts) return points;
  const out = [points[0]];
  const step = (points.length - 1) / (maxPts - 1);
  for (let i = 1; i < maxPts - 1; i++) {
    out.push(points[Math.round(i * step)]);
  }
  out.push(points[points.length - 1]);
  return out;
}

export class LatheGeometry extends T.LatheGeometry {
  constructor(points, segments = 10, phiStart = 0, phiLength = Math.PI * 2) {
    const pts = downsamplePoints(points, 10);
    const segs = Math.max(6, Math.min(segments || 10, 10));
    super(pts, segs, phiStart, phiLength);
  }
}

export class ExtrudeGeometry extends T.ExtrudeGeometry {
  constructor(shapes, options = {}) {
    const o = { ...options };
    o.curveSegments = Math.max(2, Math.min(o.curveSegments ?? 6, 4));
    o.steps = Math.max(1, Math.min(o.steps ?? 1, 1));
    if (o.bevelEnabled) {
      o.bevelSegments = Math.max(1, Math.min(o.bevelSegments ?? 1, 1));
    }
    super(shapes, o);
  }
}

export class SphereGeometry extends T.SphereGeometry {
  constructor(radius = 1, widthSegments = 8, heightSegments = 6, phiStart, phiLength, thetaStart, thetaLength) {
    const small = radius < 0.03;
    const ws = Math.max(4, Math.min(widthSegments || 8, small ? 5 : 8));
    const hs = Math.max(3, Math.min(heightSegments || 5, small ? 3 : 5));
    super(radius, ws, hs, phiStart, phiLength, thetaStart, thetaLength);
  }
}

export class TorusGeometry extends T.TorusGeometry {
  constructor(radius = 1, tube = 0.4, radialSegments = 6, tubularSegments = 12, arc = Math.PI * 2) {
    const rs = Math.max(4, Math.min(radialSegments || 5, 4));
    const ts = Math.max(6, Math.min(tubularSegments || 10, 10));
    super(radius, tube, rs, ts, arc);
  }
}

export class TubeGeometry extends T.TubeGeometry {
  constructor(path, tubularSegments = 10, radius = 1, radialSegments = 5, closed = false) {
    const ts = Math.max(5, Math.min(tubularSegments || 10, 9));
    const rs = Math.max(4, Math.min(radialSegments || 4, 4));
    super(path, ts, radius, rs, closed);
  }
}

export class CylinderGeometry extends T.CylinderGeometry {
  constructor(radiusTop = 1, radiusBottom = 1, height = 1, radialSegments = 10, heightSegments = 1, openEnded = false, thetaStart, thetaLength) {
    const small = Math.max(Math.abs(radiusTop || 0), Math.abs(radiusBottom || 0)) < 0.03;
    const rs = Math.max(5, Math.min(radialSegments || 10, small ? 5 : 10));
    const hs = Math.max(1, Math.min(heightSegments || 1, 1));
    super(radiusTop, radiusBottom, height, rs, hs, openEnded, thetaStart, thetaLength);
  }
}

export class TorusKnotGeometry extends T.TorusKnotGeometry {
  constructor(radius = 1, tube = 0.4, tubularSegments = 32, radialSegments = 6, p = 2, q = 3) {
    super(radius, tube, Math.min(tubularSegments || 24, 24), Math.min(radialSegments || 6, 5), p, q);
  }
}
