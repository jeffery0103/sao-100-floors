import * as THREE from "three";

export function box(label, x, z, width, depth, bottom, top, yaw = 0) {
  return { kind: "box", label, cx: x, cz: z, hx: width / 2, hz: depth / 2, yaw, zMin: bottom, zMax: top };
}

export function circle(label, x, z, radius, bottom, top) {
  return { kind: "circle", label, cx: x, cz: z, r: radius, zMin: bottom, zMax: top };
}

export function wall(label, ax, az, bx, bz, thickness, bottom, top) {
  return box(label, (ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az), thickness, bottom, top, Math.atan2(bz - az, bx - ax));
}

export function arcWall(label, x, z, radius, start, end, count, thickness, bottom, top) {
  const segments = [];
  for (let i = 0; i < count; i++) {
    const a = start + (end - start) * i / count;
    const b = start + (end - start) * (i + 1) / count;
    segments.push(wall(label, x + radius * Math.cos(a), z - radius * Math.sin(a),
      x + radius * Math.cos(b), z - radius * Math.sin(b), thickness, bottom, top));
  }
  return segments;
}

export function edge(label, ax, az, bx, bz, inx, inz, bottom, top, joinStart = false, joinEnd = false) {
  return { kind: "edgeGuard", label, ax, az, bx, bz, inx, inz, margin: 1.3, zMin: bottom, zMax: top, joinStart, joinEnd };
}

export function arcEdge(label, x, z, radius, start, end, count, inward, bottomAt, topAt = (y) => y + 1.1) {
  const segments = [];
  for (let i = 0; i < count; i++) {
    const a = start + (end - start) * i / count;
    const b = start + (end - start) * (i + 1) / count;
    const mid = (a + b) / 2;
    const y = bottomAt(i / count);
    segments.push(edge(label, x + radius * Math.cos(a), z - radius * Math.sin(a),
      x + radius * Math.cos(b), z - radius * Math.sin(b), -inward * Math.cos(mid), inward * Math.sin(mid), y - 0.35, topAt(bottomAt((i + 1) / count)), i > 0, i + 1 < count));
  }
  return segments;
}

export function flatAt(a, b, c, ...heights) {
  return heights.some(y => [a, b, c].every(v => Math.abs(v.y - y) < 0.015));
}

export function debugLines(shapes) {
  const positions = [];
  const colors = [];
  const color = new THREE.Color();
  const segment = (ax, ay, az, bx, by, bz) => {
    positions.push(ax, ay, az, bx, by, bz);
    colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
  };
  for (const shape of shapes) {
    color.set(shape.kind === "edgeGuard" ? 0xffce60 : shape.kind === "circle" ? 0xff865d : 0x55e0ff);
    const low = Number.isFinite(shape.zMin) ? shape.zMin : 0.4;
    const high = Math.min(Number.isFinite(shape.zMax) ? shape.zMax : low + 1.1, low + 12);
    if (shape.kind === "edgeGuard") {
      segment(shape.ax, low, shape.az, shape.bx, low, shape.bz);
      segment(shape.ax, high, shape.az, shape.bx, high, shape.bz);
      segment(shape.ax, low, shape.az, shape.ax, high, shape.az);
      continue;
    }
    const points = [];
    if (shape.kind === "circle") {
      for (let i = 0; i < 20; i++) {
        const a = i * Math.PI / 10;
        points.push([shape.cx + shape.r * Math.cos(a), shape.cz + shape.r * Math.sin(a)]);
      }
    } else {
      const c = Math.cos(shape.yaw ?? 0), s = Math.sin(shape.yaw ?? 0);
      for (const [x, z] of [[-shape.hx,-shape.hz], [shape.hx,-shape.hz], [shape.hx,shape.hz], [-shape.hx,shape.hz]]) {
        points.push([shape.cx + x * c - z * s, shape.cz + x * s + z * c]);
      }
    }
    for (let i = 0; i < points.length; i++) {
      const [ax, az] = points[i], [bx, bz] = points[(i + 1) % points.length];
      segment(ax, low, az, bx, low, bz);
      segment(ax, high, az, bx, high, bz);
      segment(ax, low, az, ax, high, az);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false });
  const lines = new THREE.LineSegments(geometry, material);
  lines.renderOrder = 4999;
  return lines;
}
