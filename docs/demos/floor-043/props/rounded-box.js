import * as THREE from '../../floor-041/three.module.min.js';

// Lightweight drop-in RoundedBoxGeometry compatible with Three.js r170
// (zero external addons/CDN required).
const _tempNormal = new THREE.Vector3();

function _getUv(faceDirVector, normal, uvAxis, projectionAxis, radius, sideLength) {
  const totArcLength = 2 * Math.PI * radius / 4;
  const centerLength = Math.max(0, sideLength - 2 * radius);
  const halfArc = Math.PI / 2;
  let maxDot = -1;
  let uvDir = 0;

  // Approximate planar-box UV matching Three.js RoundedBoxGeometry continuity
  const absN = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
  const dominant = absN[0] >= absN[1] && absN[0] >= absN[2] ? 0 : absN[1] >= absN[2] ? 1 : 2;
  const u = dominant === 0 ? faceDirVector.z : faceDirVector.x;
  const v = dominant === 1 ? faceDirVector.z : faceDirVector.y;
  const denom = Math.max(1e-5, sideLength + totArcLength * 0.0 + centerLength * 0.0 + halfArc * 0.0);
  return [(u / denom) + 0.5, (v / denom) + 0.5];
}

export class RoundedBoxGeometry extends THREE.BoxGeometry {
  constructor(width = 1, height = 1, depth = 1, segments = 2, radius = 0.1) {
    const segs = Math.min(1, Math.max(1, Math.floor(segments))) * 2 + 1;
    const minDim = Math.min(width, height, depth);
    const r = Math.min(Math.max(0, radius), minDim * 0.5 - 1e-4);

    if (r <= 1e-5) {
      super(width, height, depth, 1, 1, 1);
      this.type = 'RoundedBoxGeometry';
      return;
    }

    super(1, 1, 1, segs, segs, segs);
    this.type = 'RoundedBoxGeometry';

    const position = this.attributes.position;
    const normal = this.attributes.normal;
    const half = new THREE.Vector3(width, height, depth).multiplyScalar(0.5);
    const box = new THREE.Vector3(
      Math.max(0, half.x - r),
      Math.max(0, half.y - r),
      Math.max(0, half.z - r),
    );
    const v = new THREE.Vector3();
    const corner = new THREE.Vector3();
    const edgeOffset = new THREE.Vector3();
    const unit = 1 / segs;

    // Distribute grid vertices smoothly onto rounded corners/edges
    const remap = (val, boxExtent, radiusVal) => {
      const sign = Math.sign(val);
      const a = Math.abs(val); // in [0, 0.5]
      // Map inner segment near 0..0.5 onto flat box and corner arc
      const steps = Math.max(1, (segs - 1) * 0.5);
      const t = a * 2; // 0..1
      const arcStart = (steps - Math.floor(segments)) / steps;
      if (t <= arcStart) {
        return sign * boxExtent * (arcStart > 0 ? t / arcStart : 0);
      }
      const k = (t - arcStart) / Math.max(1e-5, 1 - arcStart);
      return sign * (boxExtent + k * radiusVal);
    };

    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      _tempNormal.fromBufferAttribute(normal, i);

      // Smoothly map each cube face point onto the rounded box surface
      v.x = remap(v.x, box.x, r);
      v.y = remap(v.y, box.y, r);
      v.z = remap(v.z, box.z, r);

      // Clamp inner core point, project excess onto sphere of radius r
      corner.set(
        THREE.MathUtils.clamp(v.x, -box.x, box.x),
        THREE.MathUtils.clamp(v.y, -box.y, box.y),
        THREE.MathUtils.clamp(v.z, -box.z, box.z),
      );
      edgeOffset.subVectors(v, corner);
      const len = edgeOffset.length();
      if (len > 1e-6) {
        edgeOffset.multiplyScalar(r / len);
        v.copy(corner).add(edgeOffset);
        normal.setXYZ(i, edgeOffset.x / r, edgeOffset.y / r, edgeOffset.z / r);
      } else {
        normal.setXYZ(i, _tempNormal.x, _tempNormal.y, _tempNormal.z);
      }
      position.setXYZ(i, v.x, v.y, v.z);
    }

    position.needsUpdate = true;
    normal.needsUpdate = true;
    this.computeBoundingBox();
    this.computeBoundingSphere();
  }
}

export default RoundedBoxGeometry;
