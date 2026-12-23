import * as THREE from 'three';

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
const { lerp, clamp, smoothstep } = THREE.MathUtils;

function randomFrom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function trailAt(z) {
  return -2.6 + 2.5 * Math.sin((19 - z) * 0.061) + 0.3 * Math.sin(z * 0.2);
}

export function groundAt(x, z) {
  const edge = smoothstep(Math.abs(x - trailAt(z)), 1.5, 12);
  const slope = 0.14 * Math.sin(x * 0.13 + z * 0.045) + 0.1 * Math.sin(z * 0.27);
  const banks = 1.2 * Math.sin(x * 0.055 + 0.9) * Math.cos(z * 0.053);
  const detail = 0.15 * Math.sin(x * 0.71 + z * 0.39) * Math.cos(z * 0.49);
  return slope + (banks * 0.6 + detail) * edge;
}

function canvasMap(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function snowMap() {
  const random = randomFrom(332);
  const texture = canvasMap(128, (ctx, size) => {
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const offset = (y * size + x) * 4;
        const ripple = Math.sin(x * TAU / size * 3 + Math.sin(y * TAU / size * 2));
        const brightness = 240 + 3 * ripple + Math.floor(random() * 13);
        image.data.set([brightness, brightness, Math.min(255, brightness + 3), 255], offset);
      }
    }
    ctx.putImageData(image, 0, 0);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(192, 192);
  return texture;
}

function woodMap() {
  const random = randomFrom(315);
  return canvasMap(256, (ctx, size) => {
    ctx.fillStyle = '#e1d4bd';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 175; i++) {
      const x = random() * size;
      const y = random() * size;
      const end = x + random() * 170;
      const curve = random() * 7 - 3.5;
      ctx.strokeStyle = i % 3 ? 'rgba(52,32,21,.14)' : 'rgba(255,249,223,.31)';
      ctx.lineWidth = 0.4 + random() * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(lerp(x, end, 0.3), y + curve, lerp(x, end, 0.75), y - curve, end, y);
      ctx.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const x = random() * size;
      const y = random() * size;
      for (let j = 1; j < 5; j++) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(53,32,24,.19)';
        ctx.ellipse(x, y, 4 * j, j * 1.4, 0.04, 0, TAU);
        ctx.stroke();
      }
    }
  });
}

function windowMap() {
  return canvasMap(128, (ctx, size) => {
    ctx.fillStyle = '#bd5a21';
    ctx.fillRect(0, 0, size, size);
    const flame = ctx.createRadialGradient(size * 0.56, size * 0.69, 4, size * 0.5, size * 0.53, size * 0.66);
    flame.addColorStop(0, '#fff6bd');
    flame.addColorStop(0.36, '#ffcf77');
    flame.addColorStop(0.79, '#d67e36');
    flame.addColorStop(1, '#8b481f');
    ctx.fillStyle = flame;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#6d362470';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(45, 11, 14, size);
    ctx.lineTo(0, size);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.quadraticCurveTo(82, 8, 112, size);
    ctx.lineTo(size, size);
    ctx.fill();
  });
}

function glowMap() {
  return canvasMap(48, (ctx, size) => {
    const glow = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    glow.addColorStop(0, 'rgba(255,255,255,.95)');
    glow.addColorStop(0.2, 'rgba(255,255,255,.47)');
    glow.addColorStop(0.58, 'rgba(255,255,255,.09)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);
  });
}

function instances(parent, geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const holder = new THREE.Object3D();
  const color = new THREE.Color();
  items.forEach(({ position, scale, rotation, tint }, index) => {
    holder.position.fromArray(position);
    holder.scale.fromArray(scale);
    holder.rotation.set(...(rotation || [0, 0, 0]));
    holder.updateMatrix();
    mesh.setMatrixAt(index, holder.matrix);
    if (tint != null) mesh.setColorAt(index, color.set(tint));
  });
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function ground(scene) {
  const geometry = new THREE.PlaneGeometry(322, 282, 156, 150);
  geometry.rotateX(-HALF_PI);
  geometry.translate(0, 0, -43);
  const vertices = geometry.getAttribute('position');
  const colors = [];
  const powder = new THREE.Color('#e5edf0');
  const shade = new THREE.Color('#a2bec5');
  const path = new THREE.Color('#536970');
  const color = new THREE.Color();
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    const z = vertices.getZ(i);
    vertices.setY(i, groundAt(x, z));
    const ripple = 0.23 + 0.18 * Math.sin(x * 0.26 + z * 0.21) + 0.1 * Math.sin(z * 0.5);
    const pathMask = (1 - smoothstep(Math.abs(x - trailAt(z)), 0.9, 2.2)) * smoothstep(z, -9, -5);
    color.copy(powder).lerp(shade, ripple).lerp(path, pathMask * 0.78).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, map: snowMap() }));
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function mountains(scene) {
  const layers = [
    { z: -259, height: 78, seed: 2.3, low: '#4f687b', rock: '#6b7f91', snow: '#b8cfdf' },
    { z: -184, height: 54, seed: 1.2, low: '#3f5c6b', rock: '#576b76', snow: '#aabdd1' },
    { z: -114, height: 29, seed: 6.2, low: '#304d56', rock: '#476168', snow: '#8fa7b2' }
  ];
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const color = new THREE.Color();
  for (const layer of layers) {
    const geometry = new THREE.PlaneGeometry(640, 115, 98, 24);
    geometry.rotateX(-HALF_PI);
    const vertices = geometry.getAttribute('position');
    const colors = [];
    const low = new THREE.Color(layer.low);
    const rock = new THREE.Color(layer.rock);
    const snow = new THREE.Color(layer.snow);
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i);
      const z = vertices.getZ(i);
      const t = x * 0.022 + layer.seed;
      const ridge = 0.39 + 0.35 * Math.abs(Math.sin(t * 1.12)) + 0.15 * Math.sin(t * 2.33) + 0.13 * Math.sin(t * 5);
      const edge = Math.exp(-Math.pow((z + 7 * Math.sin(t * 1.35)) / 25, 2));
      const channels = Math.sin(t * 11 + z * 0.12) * 0.044 + 0.045 * Math.cos(z * 0.17 - t * 14);
      const y = (ridge + channels) * edge * layer.height - 5;
      vertices.setXYZ(i, x + Math.sin(i * 2.2) * 1.7, y, z + layer.z);
      const rockLine = smoothstep(y / layer.height, 0.16, 0.49);
      const snowLine = smoothstep(y / layer.height + Math.sin(t * 7 + z * 0.08) * 0.15, 0.36, 0.73);
      color.copy(low).lerp(rock, rockLine).lerp(snow, snowLine).toArray(colors, i * 3);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    scene.add(new THREE.Mesh(geometry, material));
  }
}

function pineGeometry(seed, detailed = true) {
  const random = randomFrom(seed);
  const positions = [];
  const colors = [];
  const indices = [];
  const deep = new THREE.Color('#25443e');
  const needles = new THREE.Color('#32584e');
  const snow = new THREE.Color('#dee9e6');
  const shadedSnow = new THREE.Color('#788f8f');
  const color = new THREE.Color();
  const profile = [
    { radius: 0.78, height: -0.14, tint: 0 }, { radius: 1, height: 0, tint: 0.13 },
    { radius: 0.81, height: 0.22, tint: 0.62 }, { radius: 0.49, height: 0.58, tint: 1 },
    { radius: 0.23, height: 0.81, tint: 0.9 }, { radius: 0.015, height: 1, tint: 0.45 }
  ];
  const rings = detailed ? profile : [profile[1], profile[2], profile[3], profile[5]];
  const segments = detailed ? 24 : 12;
  const tiers = detailed ? 8 : 6;
  for (let tier = 0; tier < tiers; tier++) {
    const taper = tier / (tiers - 1);
    const height = lerp(0.95, 5.85, taper);
    const radius = lerp(1.65, 0.31, taper) * lerp(0.9, 1.09, random());
    const peak = lerp(1.55, 1.21, taper);
    const offset = positions.length / 3;
    const rotate = random() * TAU;
    const shape = Array.from({ length: segments + 1 }, (_, j) => {
      const lobe = (j % 4) === 0 ? 1.1 : (j % 4) === 2 ? 0.76 : 0.95;
      return { lobe: lobe * lerp(0.86, 1.14, random()), y: lerp(-0.21, 0.16, random()), snow: random() };
    });
    shape[segments] = shape[0];
    for (const ring of rings) {
      for (let j = 0; j <= segments; j++) {
        const profile = shape[j];
        const phi = rotate + j / segments * TAU;
        const extent = radius * ring.radius * lerp(1, profile.lobe, ring.radius);
        positions.push(Math.cos(phi) * extent, height + ring.height * peak + profile.y * ring.radius, Math.sin(phi) * extent);
        color.copy(deep).lerp(needles, profile.snow * 0.85);
        const cap = smoothstep(ring.tint + 0.32 * profile.snow, 0.63, 1);
        color.lerp(shadedSnow, Math.min(1, cap * 1.55)).lerp(snow, cap * (0.58 + profile.snow * 0.42));
        colors.push(color.r, color.g, color.b);
      }
    }
    for (let row = 0; row < rings.length - 1; row++) {
      for (let j = 0; j < segments; j++) {
        const i = offset + row * (segments + 1) + j;
        const k = i + segments + 1;
        indices.push(i, k, i + 1, i + 1, k, k + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function forest(scene, random) {
  const positions = [
    [-8.7, 8.6, 1.36], [9.8, 10, 1.4], [-7.4, 0.1, 1.22], [9.8, -3, 1.37],
    [13, 0.6, 1.7], [-10.5, -9, 1.33], [8.2, -19.4, 1.61], [-6.7, -19.1, 1.2],
    [-12.1, 2.1, 0.86], [5.2, 7.2, 0.54], [-7.1, 12.8, 0.68], [-4.7, -9.4, 0.48]
  ];
  for (let i = 0; i < 168; i++) {
    const z = lerp(-96, 22, random());
    const x = lerp(-100, 100, random());
    const size = lerp(0.64, 1.74, random());
    if (Math.abs(x) < 12 && z > -24) continue;
    positions.push([x, z, size]);
  }
  const groups = [[], [], [], []];
  const trunks = [];
  positions.forEach(([x, z, size], i) => {
    const y = groundAt(x, z);
    const width = lerp(0.83, 1.16, random()) * size;
    const distant = Math.abs(x) > 32 || z < -35;
    groups[distant ? 3 : i % 3].push({
      position: [x, y, z], scale: [width, size, width],
      rotation: [0, random() * TAU, lerp(-0.07, 0.07, random())],
      tint: ['#f4faf9', '#c0d2ca', '#dbe7ef', '#d1e1d5'][i % 4],
    });
    trunks.push({ position: [x, y + 0.66 * size, z], scale: [size, size, size] });
  });
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  groups.forEach((items, i) => {
    if (!items.length) return;
    const near = i < 3;
    instances(scene, pineGeometry(821 + i * 79, near), material, items).castShadow = near;
  });
  instances(scene, new THREE.CylinderGeometry(0.11, 0.19, 1.52, 7), new THREE.MeshLambertMaterial({ color: '#544439' }), trunks);
  return positions;
}

function stones(scene, random) {
  const cobbles = [];
  const boulders = [];
  const caps = [];
  for (let row = 0; row < 92; row++) {
    const z = -6.7 + row * 0.51;
    for (let column = -2; column <= 2; column++) {
      if (Math.abs(column) === 2 && random() < 0.17) continue;
      const x = trailAt(z) + column * 0.52 + lerp(-0.18, 0.18, random());
      const jittered = z + lerp(-0.17, 0.17, random());
      cobbles.push({
        position: [x, groundAt(x, jittered) + 0.036, jittered],
        scale: [lerp(0.22, 0.4, random()), lerp(0.04, 0.1, random()), lerp(0.25, 0.4, random())],
        rotation: [0, random() * TAU, 0],
        tint: ['#53676c', '#899c9d', '#778b91', '#617981', '#50676c', '#97a6a7'][Math.floor(random() * 6)],
      });
    }
  }
  for (let i = 0; i < 57; i++) {
    const z = lerp(-29, 29, random());
    const x = trailAt(z) + (i % 2 ? -1 : 1) * lerp(1.85, 19, random());
    if (Math.abs(x - 0.8) < 5.0 && z < -7.5 && z > -17.0) continue;
    const y = groundAt(x, z);
    const size = lerp(0.17, 1, random());
    const angle = random() * TAU;
    boulders.push({ position: [x, y + size * 0.18, z], rotation: [0, angle, 0], scale: [size, size * 0.52, size * 0.76], tint: i % 2 ? '#4b6469' : '#465357' });
    caps.push({ position: [x + 0.07, y + size * 0.56, z], rotation: [0, angle, 0], scale: [size * 0.76, size * 0.17, size * 0.62], tint: i % 2 ? '#d5e6e7' : '#bccfd5' });
  }
  const geometry = new THREE.DodecahedronGeometry(1, 0);
  const material = new THREE.MeshLambertMaterial({ flatShading: true });
  instances(scene, geometry, material, cobbles);
  instances(scene, geometry, material, boulders);
  instances(scene, geometry, material, caps);
}

function cabin(scene) {
  const house = new THREE.Group();
  house.position.set(0.65, 0.02, -11.35);
  scene.add(house);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const wood = new THREE.MeshLambertMaterial({ map: woodMap() });
  const solid = new THREE.MeshLambertMaterial();
  const boxes = [];
  const painted = [];
  const add = (items, position, scale, tint, rotation) => items.push({ position, scale, tint, rotation });
  const lumber = (p, s, c, r) => add(boxes, p, s, c, r);
  const trim = (p, s, c, r) => add(painted, p, s, c, r);
  const facade = ['#3f4a43', '#343d36', '#52564a', '#424b43', '#565448', '#45433b'];
  const columns = [
    [-4.2, -3.29], [-1.79, -0.64], [0.64, 1.71], [3.26, 4.2],
  ];
  trim([0, 0.12, 0], [8.6, 0.44, 7.48], '#485455');
  for (let i = 0; i < 17; i++) {
    const y = 0.34 + i * 0.181;
    const color = facade[i % facade.length];
    const cuts = i >= 6 && i <= 12 ? columns : i < 14 ? [[-4.2, -0.64], [0.64, 4.2]] : [[-4.2, 4.2]];
    for (const [left, right] of cuts) lumber([(left + right) / 2, y, 3.62], [right - left, 0.167, 0.3], color);
    lumber([0, y, -3.59], [8.5, 0.168, 0.24], color);
    for (const x of [-4.05, 4.05]) lumber([x, y, 0], [7.05, 0.167, 0.24], color, [0, HALF_PI, 0]);
  }
  for (let i = 0; i < 14; i++) {
    const y = 3.43 + i * 0.165;
    const width = 8.32 * (1 - (y - 3.42) / 2.44);
    for (const z of [-3.59, 3.62]) lumber([0, y, z], [width, 0.161, 0.24], facade[(i + 3) % facade.length]);
  }
  for (const x of [-4.18, 4.18]) {
    for (const z of [-3.67, 3.75]) lumber([x, 1.82, z], [0.27, 3.4, 0.27], '#252e2c');
  }

  const pitch = 0.51;
  for (const side of [-1, 1]) {
    const rotation = [0, 0, -side * pitch];
    trim([side * 2.32, 4.64, 0], [5.43, 0.22, 8.74], '#273638', rotation);
    for (let i = 0; i < 8; i++) {
      const x = 0.27 + i * 0.57;
      const ice = ['#d4e3e9', '#c5d8df', '#e2e9e9', '#dae5e6'][i % 4];
      trim([side * x, 5.99 - x * Math.tan(pitch), -0.04], [0.68, 0.16, 8.56 - (i % 3) * 0.055], ice, rotation);
    }
    for (const z of [-4.42, 4.42]) {
      lumber([side * 2.37, 4.71, z], [5.46, 0.24, 0.22], '#573c2b', rotation);
      trim([side * 2.36, 4.87, z], [5.48, 0.075, 0.32], '#d9e6e6', rotation);
    }
  }
  trim([0, 6.045, 0], [0.26, 0.13, 8.68], '#f0f2ee');
  trim([-2.34, 5.45, -1.8], [0.74, 2.07, 0.83], '#657176');
  for (let row = 0; row < 8; row++) {
    for (let side = 0; side < 2; side++) {
      trim([-2.34 + (side ? 0.185 : -0.185), 4.54 + row * 0.23, -1.79], [0.35, 0.201, 0.87], row % 2 === side ? '#626364' : '#555958');
    }
  }
  trim([-2.34, 6.52, -1.8], [0.93, 0.17, 1.01], '#4e585b');
  trim([-2.34, 6.64, -1.8], [0.96, 0.09, 1.05], '#dce9e9');

  const glass = new THREE.MeshBasicMaterial({ map: windowMap(), color: '#ffd494', toneMapped: false });
  const panes = [];
  function windowAt(x, y, z, width, height, side = false) {
    const window = new THREE.Group();
    window.position.set(x, y, z);
    if (side) window.rotation.y = HALF_PI;
    house.add(window);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), glass);
    window.add(pane);
    if (!side) panes.push([x, y, z + 0.06]);
    const frame = [];
    for (const edge of [-1, 1]) {
      add(frame, [edge * width / 2, 0, 0.045], [0.09, height + 0.13, 0.12], '#4d3530');
      add(frame, [0, edge * height / 2, 0.045], [width + 0.11, 0.087, 0.12], '#513d31');
    }
    add(frame, [0, 0, 0.036], [0.045, height, 0.095], '#52372c');
    add(frame, [0, 0, 0.039], [width, 0.055, 0.093], '#52372c');
    add(frame, [0, -height / 2 - 0.054, 0.058], [width + 0.28, 0.111, 0.37], '#705139');
    add(frame, [0, -height / 2 - 0.001, 0.12], [width + 0.29, 0.037, 0.31], '#bacfd0');
    instances(window, box, solid, frame);
  }
  windowAt(-2.53, 1.99, 3.79, 1.49, 1.19);
  windowAt(2.49, 1.99, 3.79, 1.52, 1.19);
  windowAt(0, 4.21, 3.79, 0.68, 0.63);
  windowAt(4.212, 1.93, 0.75, 1.28, 1.12, true);
  for (const x of [-3.51, -1.55, 1.49, 3.5]) {
    lumber([x, 2, 3.86], [0.32, 1.27, 0.08], '#354841');
    for (let y = 1.53; y < 2.52; y += 0.12) lumber([x, y, 3.915], [0.28, 0.058, 0.126], '#5c6960');
  }
  lumber([0, 1.13, 3.7], [1.27, 2.31, 0.24], '#50352d');
  for (let i = 0; i < 8; i++) {
    lumber([-0.54 + i * 0.153, 1.2, 3.854], [0.144, 1.98, 0.115], i % 2 ? '#855c43' : '#744b38');
  }
  windowAt(0, 1.7, 3.932, 0.57, 0.46);
  for (const x of [-0.67, 0.67]) lumber([x, 1.29, 3.94], [0.17, 2.33, 0.22], '#302d28');
  lumber([0, 2.46, 3.94], [1.52, 0.16, 0.24], '#302d28');
  trim([0.45, 1.12, 3.99], [0.076, 0.073, 0.11], '#bc9358');
  lumber([0, 0.28, 4.03], [2, 0.21, 0.76], '#594e3f');
  lumber([0, 0.14, 4.41], [2.22, 0.15, 0.48], '#504840');
  trim([0, 0.055, 4.69], [2.37, 0.09, 0.41], '#6d7e7d');
  for (const x of [-2.05, 2.04]) {
    for (const z of [3.84, 4.99]) lumber([x, 1.16, z], [0.17, 2.34, 0.19], '#674a34');
  }
  trim([0, 2.77, 4.52], [4.51, 0.18, 1.68], '#503829', [0.08, 0, 0]);
  trim([0, 2.9, 4.53], [4.56, 0.105, 1.74], '#dfe8eb', [0.08, 0, 0]);
  for (const x of [-3.37, 3.35]) {
    lumber([x, 0.65, 4.18], [1.1, 0.16, 0.51], '#786344');
    for (const offset of [-0.39, 0.39]) lumber([x + offset, 0.36, 4.18], [0.1, 0.61, 0.12], '#43392d');
  }
  instances(house, box, wood, boxes).castShadow = true;
  instances(house, box, solid, painted).castShadow = true;

  const wreath = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.094, 7, 30),
    new THREE.MeshLambertMaterial({ color: '#234f3f', flatShading: true })
  );
  wreath.position.set(0, 3.45, 3.9);
  house.add(wreath);
  const decoration = [];
  for (let i = 0; i < 12; i++) {
    const angle = TAU * (i / 12 + 0.03);
    add(decoration, [Math.cos(angle) * 0.32, 3.45 + Math.sin(angle) * 0.32, 3.99], [0.048, 0.054, 0.048], i % 3 ? '#b64432' : '#ecc272');
  }
  instances(house, new THREE.IcosahedronGeometry(1, 0), solid, decoration);
  return { house, panes };
}

function lights(scene, house, panes) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const solid = new THREE.MeshLambertMaterial();
  const glowing = new THREE.MeshBasicMaterial({ toneMapped: false });
  const bulbs = [];
  const haloPositions = [];
  const haloColors = [];
  const pointLights = [];
  const posts = [];
  const color = new THREE.Color();

  function addHalo(position, tint) {
    haloPositions.push(...position);
    color.set(tint).toArray(haloColors, haloColors.length);
  }
  function bulbAt(position, tint, size) {
    bulbs.push({ position, scale: [size, size * 1.28, size], tint });
    addHalo(position, tint);
  }
  function lamp(position, strength, reach) {
    const lamp = new THREE.PointLight('#ffac51', strength, reach, 2);
    lamp.position.fromArray(position);
    scene.add(lamp);
    pointLights.push({ lamp, strength });
  }
  function lantern(x, z, size) {
    const y = groundAt(x, z);
    posts.push(
      { position: [x, y + size * 0.7, z], scale: [0.127 * size, 1.4 * size, 0.126 * size], tint: '#543c2a' },
      { position: [x, y + size * 1.48, z], scale: [0.236 * size, 0.061 * size, 0.236 * size], tint: '#3f4940' },
      { position: [x, y + size * 1.68, z], scale: [0.27 * size, 0.08 * size, 0.27 * size], tint: '#3c4135' },
      { position: [x, y + size * 1.728, z], scale: [0.25 * size, 0.042 * size, 0.25 * size], tint: '#bccbd0' },
    );
    for (const ix of [-1, 1]) {
      for (const iz of [-1, 1]) {
        posts.push({ position: [x + ix * 0.101 * size, y + size * 1.58, z + iz * 0.101 * size], scale: [0.023 * size, 0.19 * size, 0.023 * size], tint: '#44453a' });
      }
    }
    bulbs.push({ position: [x, y + size * 1.58, z], scale: [0.094 * size, 0.13 * size, 0.094 * size], tint: '#ffd183' });
    addHalo([x, y + size * 1.59, z], '#ffc77e');
    lamp([x, y + size * 1.58, z], 26, 9);
  }
  lantern(-4.54, 3.6, 1.45);
  lantern(1.98, -3.28, 1.15);
  lantern(-2.1, -5.48, 1.29);
  lamp([house.position.x, 2.49, house.position.z + 5.2], 43, 8);
  instances(scene, box, solid, posts);

  const cables = new THREE.LineBasicMaterial({ color: '#3f473c' });
  function garland(location, count, colors, size) {
    const points = [];
    for (let i = 0; i <= count * 3; i++) {
      const position = location(i / (count * 3));
      points.push(new THREE.Vector3().fromArray(position));
      if (i % 3 === 0) {
        bulbAt([position[0], position[1] - 0.05, position[2]], colors[(i / 3) % colors.length], size);
      }
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), cables));
  }
  const holiday = ['#ffd58e', '#ffc491', '#ecc381', '#e67253', '#a1c3a8', '#ffe6af'];
  for (const side of [-1, 1]) {
    garland((t) => {
      const x = side * (0.08 + t * 4.7);
      const y = 5.74 - Math.abs(x) * 0.565 - 0.078 * Math.sin(t * Math.PI * 6);
      return [house.position.x + x, y, house.position.z + 4.57];
    }, 16, holiday, 0.043);
  }
  garland((t) => [
    house.position.x + (t - 0.5) * 4.53,
    2.7 - 0.21 * Math.sin(t * Math.PI * 2) ** 2,
    house.position.z + 5.38
  ], 12, ['#ffbc6f', '#ffdf9d', '#ffd59b'], 0.036);

  const fir = new THREE.Group();
  fir.position.set(3.95, groundAt(3.95, -4.87), -4.87);
  fir.scale.setScalar(0.51);
  fir.add(new THREE.Mesh(pineGeometry(1002), new THREE.MeshLambertMaterial({ vertexColors: true })));
  scene.add(fir);
  for (let i = 0; i < 52; i++) {
    const t = i / 52;
    const angle = i * 0.63 + 0.14;
    const spread = lerp(0.81, 0.19, t);
    const position = [
      fir.position.x + Math.cos(angle) * spread,
      fir.position.y + lerp(0.52, 2.86, t),
      fir.position.z + Math.sin(angle) * spread,
    ];
    bulbAt(position, holiday[i % holiday.length], 0.033);
  }
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5 + HALF_PI;
    const r = i % 2 === 0 ? 0.243 : 0.102;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) star.moveTo(x, y);
    else star.lineTo(x, y);
  }
  star.closePath();
  const finial = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.057, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 1 }), new THREE.MeshBasicMaterial({ color: '#ffc676', toneMapped: false }));
  finial.position.set(fir.position.x, fir.position.y + 3.64, fir.position.z);
  addHalo([finial.position.x, finial.position.y, finial.position.z + 0.07], '#ffbd6e');
  scene.add(finial);

  instances(scene, new THREE.IcosahedronGeometry(1, 1), glowing, bulbs);
  const haloGeometry = new THREE.BufferGeometry();
  haloGeometry.setAttribute('position', new THREE.Float32BufferAttribute(haloPositions, 3));
  haloGeometry.setAttribute('color', new THREE.Float32BufferAttribute(haloColors, 3));
  const texture = glowMap();
  const halo = new THREE.PointsMaterial({
    map: texture, vertexColors: true, size: 0.62, opacity: 0.7, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  scene.add(new THREE.Points(haloGeometry, halo));
  const windowGlow = new THREE.SpriteMaterial({
    map: texture, color: '#ff972f', opacity: 0.26, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  for (const position of panes) {
    const sprite = new THREE.Sprite(windowGlow);
    sprite.position.fromArray(position);
    sprite.scale.set(1.75, 1.75, 1);
    house.add(sprite);
  }
  return (daylight) => {
    for (const { lamp, strength } of pointLights) lamp.intensity = strength * lerp(1, 0.18, daylight);
    halo.opacity = lerp(0.85, 0.28, daylight);
    windowGlow.opacity = lerp(0.36, 0.1, daylight);
  };
}

function fenceAndGrass(scene, random) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const fence = [];
  const caps = [];
  const outdoors = new THREE.MeshLambertMaterial();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const z = 0.4 + i * 2.02;
      const x = trailAt(z) + side * 2.8;
      const y = groundAt(x, z);
      const tint = i % 2 ? '#495146' : '#595745';
      fence.push({ position: [x, y + 0.43, z], scale: [0.16, 0.94, 0.19], tint });
      caps.push({ position: [x, y + 0.9, z], scale: [0.18, 0.064, 0.22], tint: '#c5d6d8' });
      if (i === 6 || side === 1 && i === 1) continue;
      const dx = trailAt(z + 2.02) - trailAt(z);
      for (const height of [0.31, 0.64]) {
        fence.push({
          position: [x + dx / 2, y + height, z + 1.01], scale: [0.11, 0.13, Math.hypot(2.02, dx)],
          rotation: [0, Math.atan2(dx, 2.02), 0], tint
        });
      }
      caps.push({
        position: [x + dx / 2, y + 0.715, z + 1.01], scale: [0.13, 0.051, Math.hypot(1.86, dx)],
        rotation: [0, Math.atan2(dx, 2.02), 0], tint: '#bdced1'
      });
    }
  }
  instances(scene, box, outdoors, fence).castShadow = true;
  instances(scene, box, outdoors, caps);
  const blades = [];
  for (let i = 0; i < 134; i++) {
    const z = lerp(-6, 30, random());
    const x = trailAt(z) + (i % 2 ? -1 : 1) * lerp(1.7, 11.5, random());
    const y = groundAt(x, z);
    for (let blade = 0; blade < 4; blade++) {
      const height = lerp(0.08, 0.25, random());
      blades.push({
        position: [x + lerp(-0.13, 0.13, random()), y + height * 0.42, z + lerp(-0.14, 0.14, random())],
        scale: [lerp(0.01, 0.026, random()), height, 0.017],
        rotation: [lerp(-0.45, 0.45, random()), random() * TAU, lerp(-0.31, 0.31, random())],
        tint: ['#697972', '#877c66', '#9a9e87'][blade % 3],
      });
    }
  }
  instances(scene, new THREE.ConeGeometry(1, 1, 4), outdoors, blades);
}

function makeTraveler(scene) {
  const traveler = new THREE.Group();
  scene.add(traveler);
  const coat = new THREE.MeshLambertMaterial({ color: '#66453a' });
  const red = new THREE.MeshLambertMaterial({ color: '#a4503c' });
  const scarf = new THREE.MeshLambertMaterial({ color: '#bf664c' });
  const dark = new THREE.MeshLambertMaterial({ color: '#2f3a3d' });
  const wool = new THREE.MeshLambertMaterial({ color: '#d0ae88' });
  const fleece = new THREE.MeshLambertMaterial({ color: '#e1cbaa' });
  const satchel = new THREE.MeshLambertMaterial({ color: '#714a32' });
  const leather = new THREE.MeshLambertMaterial({ color: '#624638' });
  const ellipsoid = new THREE.SphereGeometry(1, 12, 9);
  const box = new THREE.BoxGeometry(1, 1, 1);
  function piece(parent, geometry, material, position, scale) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.fromArray(position);
    mesh.scale.fromArray(scale);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
  piece(traveler, new THREE.CylinderGeometry(0.27, 0.37, 0.73, 11), coat, [0, 1.1, 0], [1, 1, 0.64]);
  piece(traveler, ellipsoid, scarf, [0, 1.49, 0.015], [0.245, 0.108, 0.172]);
  piece(traveler, ellipsoid, wool, [0, 1.698, -0.076], [0.13, 0.152, 0.132]);
  piece(traveler, ellipsoid, red, [0, 1.78, 0.015], [0.185, 0.192, 0.174]);
  const brim = piece(traveler, new THREE.TorusGeometry(0.163, 0.032, 8, 28), fleece, [0, 1.686, 0.004], [1, 0.97, 1.15]);
  brim.rotation.x = HALF_PI;
  piece(traveler, ellipsoid, fleece, [0.008, 1.999, 0.052], [0.061, 0.066, 0.059]);
  piece(traveler, ellipsoid, satchel, [0, 1.15, 0.24], [0.224, 0.255, 0.136]);
  piece(traveler, ellipsoid, leather, [0, 1.252, 0.324], [0.218, 0.15, 0.114]);
  for (const side of [-1, 1]) {
    piece(traveler, box, wool, [0.072 * side, 1.151, 0.438], [0.039, 0.063, 0.025]);
    piece(traveler, box, satchel, [0.137 * side, 1.27, -0.157], [0.053, 0.44, 0.047]).rotation.z = -side * 0.19;
  }
  const tail = new THREE.Group();
  tail.position.set(0.172, 1.273, 0.385);
  tail.rotation.z = -0.244;
  traveler.add(tail);
  piece(tail, box, scarf, [0, 0, 0], [0.097, 0.365, 0.046]);
  for (const y of [-0.111, -0.146]) piece(tail, box, fleece, [0, y, 0.024], [0.098, 0.016, 0.009]);
  for (let i = -2; i <= 2; i++) piece(tail, box, scarf, [i * 0.019, -0.195, 0], [0.012, 0.043, 0.019]);
  const legs = [];
  const arms = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.156, 0.73, 0);
    piece(leg, new THREE.CapsuleGeometry(0.11, 0.49, 4, 8), dark, [0, -0.31, 0], [1, 1, 0.9]);
    piece(leg, ellipsoid, leather, [0, -0.62, -0.05], [0.129, 0.108, 0.197]);
    traveler.add(leg);
    legs.push(leg);
    const arm = new THREE.Group();
    arm.position.set(side * 0.259, 1.32, 0);
    const sleeve = piece(arm, new THREE.CapsuleGeometry(0.105, 0.37, 4, 8), coat, [side * 0.038, -0.21, 0], [1, 1, 1.08]);
    sleeve.rotation.z = side * 0.18;
    piece(arm, ellipsoid, dark, [side * 0.081, -0.44, 0], [0.091, 0.117, 0.083]);
    traveler.add(arm);
    arms.push(arm);
  }
  let stride = 0;
  return {
    traveler,
    pose(dt, moving, reduceMotion) {
      if (moving && !reduceMotion) stride += dt * 9.8;
      const swing = moving && !reduceMotion ? Math.sin(stride) * 0.41 : 0;
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      arms[0].rotation.x = -swing * 0.52;
      arms[1].rotation.x = swing * 0.52;
    },
  };
}

export function createWinterScene() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#98afb4', 0.005);
  const sun = new THREE.DirectionalLight('#ffecd8', 1.8);
  const hemi = new THREE.HemisphereLight('#bad6e5', '#526064', 0.8);
  const fill = new THREE.HemisphereLight('#b3cdea', '#829bb2', 0.58);
  const shadow = sun.shadow;
  Object.assign(shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 1, far: 110 });
  shadow.mapSize.set(1024, 1024);
  shadow.normalBias = 0.038;
  shadow.bias = -0.00016;
  scene.add(sun, sun.target, hemi, fill);

  const random = randomFrom(6001);
  ground(scene);
  mountains(scene);
  const trees = forest(scene, random);
  stones(scene, random);
  fenceAndGrass(scene, random);
  const { house, panes } = cabin(scene);
  const lanterns = lights(scene, house, panes);
  const { traveler, pose } = makeTraveler(scene);

  return {
    scene, sun, hemi, traveler, pose,
    light(daylight) {
      fill.intensity = lerp(0.62, 0.36, daylight);
      lanterns(daylight);
    },
    canWalk(x, z, clearance = 0) {
      if (Math.abs(x) + clearance > 41 || z - clearance < -41 || z + clearance > 35) return false;
      if (x > -3.83 - clearance && x < 5.13 + clearance && z > -15.4 - clearance && z < -7.45 + clearance) return false;
      return !trees.some(([tx, tz, size]) => Math.hypot(x - tx, z - tz) < 0.37 * size + 0.22 + clearance);
    },
    dispose() {
      const resources = new Set();
      scene.traverse(({ geometry, material }) => {
        if (geometry) resources.add(geometry);
        if (material) {
          resources.add(material);
          if (material.map) resources.add(material.map);
        }
      });
      sun.shadow.dispose();
      for (const resource of resources) resource.dispose();
      scene.clear();
    },
  };
}
