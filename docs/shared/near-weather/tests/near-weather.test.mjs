import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';

// Match the browser import map without copying the vendored module or requiring an npm install.
const three = new URL('../../../demos/floor-041/three.module.min.js', import.meta.url).href;
const resolver = `
export function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') {
    return { url: ${JSON.stringify(three)}, format: 'module', shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
`;
register(`data:text/javascript,${encodeURIComponent(resolver)}`);

const THREE = await import('three');
const { createNearWeather } = await import('../near-weather.mjs');

function makeCamera() {
  const camera = new THREE.PerspectiveCamera(75, 1280 / 720, 0.1, 1000);
  camera.position.set(0, 2, 0);
  return camera;
}

function setup(options) {
  const scene = new THREE.Scene();
  const camera = makeCamera();
  const renderer = {
    getDrawingBufferSize(target) { return target.set(1280, 720); },
  };
  const weather = createNearWeather({ scene, camera, renderer, seed: 24, ...options });
  return { scene, camera, weather };
}

function particleCenters(weather) {
  const geometry = weather.group.children.find((child) => child.geometry?.hasAttribute('weatherCenter')).geometry;
  const centers = geometry.getAttribute('weatherCenter');
  return Array.from({ length: geometry.instanceCount }, (_, index) => [
    centers.getX(index), centers.getY(index), centers.getZ(index),
  ]);
}

const budgets = {
  high: { snow: 624, rain: 802, fog: 68, large: 10, drops: 9 },
  medium: { snow: 472, rain: 608, fog: 60, large: 8, drops: 8 },
  low: { snow: 348, rain: 476, fog: 52, large: 7, drops: 6 },
  mobile: { snow: 182, rain: 290, fog: 46, large: 6, drops: 5 },
  minimal: { snow: 116, rain: 180, fog: 34, large: 4, drops: 3 },
};

function mobileDrift(uniforms) {
  const { localClock, windFrame } = uniforms;
  const elapsed = localClock.value;
  return new THREE.Vector2(windFrame.value.x + elapsed * windFrame.value.z, windFrame.value.y + elapsed * windFrame.value.w);
}

function mobileTime(uniforms) {
  return uniforms.viewFrame.value.y + uniforms.localClock.value;
}

test('near-weather attaches to its scene, responds to updates and disposes its render resources', () => {
  const { scene, camera, weather } = setup({ type: 'snow', quality: 'high' });
  assert.equal(weather.group.parent, scene);
  assert.equal(camera.children.length, 0);
  weather.update(1 / 60);
  const snow = weather.getState();
  assert.equal(snow.type, 'snow');
  assert.ok(snow.count > 0 && snow.count <= budgets.high.snow);
  const particles = weather.group.children[0];
  const snowTexture = particles.material.uniforms.artwork.value;
  snow.type = 'fog';
  assert.equal(weather.getState().type, 'snow');

  weather.setOptions({ type: 'rain', intensity: 0.8, quality: 'mobile', firstPerson: true, droplets: true });
  weather.update(1 / 60);
  const rain = weather.getState();
  assert.equal(rain.type, 'rain');
  assert.equal(rain.quality, 'mobile');
  assert.equal(rain.activeDrops, true);
  assert.ok(rain.count > 0 && rain.count <= budgets.mobile.rain);
  weather.setOptions({ reduceMotion: true });
  weather.update(1 / 60);
  assert.equal(weather.getState().activeDrops, false);

  weather.setOptions({ type: 'fog' });
  const fogTexture = particles.material.uniforms.artwork.value;
  assert.notEqual(snowTexture, fogTexture);
  weather.setOptions({ intensity: 0 });
  weather.update(1 / 60);
  assert.equal(weather.getState().count, 0);

  const resources = new Set([snowTexture, fogTexture]);
  weather.group.traverse((object) => {
    if (object.geometry) resources.add(object.geometry);
    if (object.material) resources.add(object.material);
  });
  let disposals = 0;
  for (const resource of resources) resource.addEventListener('dispose', () => { disposals++; });

  weather.dispose();
  assert.equal(weather.group.parent, null);
  assert.equal(weather.getState().disposed, true);
  assert.equal(disposals, resources.size);
  assert.doesNotThrow(() => weather.dispose());
  assert.equal(disposals, resources.size);
});

test('changing the active camera and dropping the source preserve a usable weather instance', () => {
  let type = 'snow';
  const source = () => ({ type, intensity: 1, quality: 'mobile' });
  const { scene, weather } = setup({ source });
  try {
    weather.update(1 / 60);
    let state = weather.getState();
    assert.equal(state.quality, 'mobile');
    assert.ok(state.count > 0);

    type = 'clear';
    weather.update(1 / 60);
    assert.equal(weather.getState().count, 0);

    const replacement = makeCamera();
    replacement.position.set(400, 13, -810);
    replacement.lookAt(412, 13, -810);
    weather.setOptions({ camera: replacement, source: null, type: 'rain' });
    weather.update(1 / 60);
    state = weather.getState();
    assert.equal(weather.group.parent, scene);
    assert.equal(replacement.children.length, 0);
    assert.equal(state.type, 'rain');
    assert.equal(state.quality, 'medium');
    assert.ok(state.count > 0);

    weather.setOptions({ type: 'fog', quality: 'minimal' });
    state = weather.getState();
    assert.equal(state.type, 'fog');
    assert.ok(state.count > 0 && state.count <= budgets.minimal.fog);
  } finally {
    weather.dispose();
  }
});

test('each quality caps weather instances, lens droplets and overlapping large snowflakes', () => {
  const { camera, weather } = setup({ type: 'snow', intensity: 1, firstPerson: true, droplets: true });
  const particles = weather.group.children[0];
  const positions = particles.geometry.getAttribute('weatherCenter');
  const shapes = particles.geometry.getAttribute('weatherShape');
  try {
    for (const [quality, budget] of Object.entries(budgets)) {
      for (const type of ['snow', 'rain', 'fog']) {
        weather.setOptions({ type, quality });
        let hasParticles = false;
        let hasDrops = false;
        for (let heading = 0; heading < 16; heading++) {
          camera.rotation.y = heading * Math.PI / 8;
          weather.update(1 / 30);
          const state = weather.getState();
          const sample = `${quality}/${type} at heading ${heading}`;
          const gpuPath = (quality === 'mobile' || quality === 'minimal') && type !== 'fog';
          const active = weather.group.children.find(child => child.visible && child.material.depthTest);
          const count = gpuPath ? active.geometry.drawRange.count / (type === 'rain' ? 3 : 1) : particles.geometry.instanceCount;
          assert.equal(count, state.count, sample);
          assert.ok(count <= budget[type], sample);
          hasParticles ||= count > 0;

          const lens = weather.group.children.find(child => !child.material.depthTest);
          const drops = lens?.geometry.instanceCount ?? 0;
          assert.equal(state.activeDrops, type === 'rain', sample);
          assert.ok(drops <= (type === 'rain' ? budget.drops : 0), sample);
          hasDrops ||= drops > 0;

          if (type !== 'snow' || gpuPath) continue;
          const large = [];
          for (let index = 0; index < count; index++) {
            const radius = shapes.getY(index);
            if (radius <= 10.5) continue;
            const center = new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(camera.projectionMatrix);
            const x = center.x * 640;
            const y = center.y * 360;
            assert.ok(large.every(other => Math.hypot(other.x - x, other.y - y) >= other.radius + radius), sample);
            large.push({ x, y, radius });
          }
          assert.ok(large.length <= budget.large, sample);
        }
        assert.ok(hasParticles, `${quality}/${type} never rendered particles`);
        assert.equal(hasDrops, type === 'rain');
      }
    }
  } finally {
    weather.dispose();
  }
});

test('mobile precipitation uses static geometry, changes only draw range and uniforms, and hides the CPU path', () => {
  const { camera, weather } = setup({ type: 'clear', quality: 'mobile' });
  try {
    const cpu = weather.group.children[0];
    assert.equal(weather.group.children.length, 1);
    for (const type of ['snow', 'rain']) {
      weather.setOptions({ type, quality: 'mobile' });
      const active = weather.group.children.find(child => child.visible);
      const { geometry, material } = active;
      const verticesPerParticle = type === 'snow' ? 1 : 3;
      assert.equal(active.isPoints === true, type === 'snow');
      assert.ok(!geometry.isInstancedBufferGeometry);
      assert.equal(geometry.drawRange.count, budgets.mobile[type] * verticesPerParticle);
      assert.equal(geometry.getAttribute('position').count, geometry.drawRange.count);
      assert.equal(weather.getState().count, budgets.mobile[type]);
      assert.equal(cpu.visible, false);
      assert.equal(cpu.geometry.instanceCount, 0);
      const attributes = Object.values(geometry.attributes);
      assert.equal(attributes.length, 3);
      assert.equal(geometry.getAttribute(type === 'snow' ? 'particleStyle' : 'rainRibbon').itemSize, type === 'snow' ? 4 : 3);
      const snapshots = attributes.map(attribute => ({
        version: attribute.version,
        array: Float32Array.from(attribute.array),
      }));
      const field = material.uniforms.fieldOrigin.value;
      const look = material.uniforms.weatherFrame.value;
      const clock = mobileTime(material.uniforms);
      const oldDrift = mobileDrift(material.uniforms);
      weather.setOptions({ windDeg: 90, windSpeed: 8, hour: 2 });
      assert.equal(mobileTime(material.uniforms), clock);
      assert.ok(mobileDrift(material.uniforms).equals(oldDrift));
      assert.equal(look.z, 0);
      weather.update(0.1);
      assert.equal(mobileTime(material.uniforms), clock + 0.1);
      assert.notEqual(mobileDrift(material.uniforms).x, oldDrift.x);
      const beforeTeleport = field.clone();
      camera.position.z += 100;
      weather.update(0);
      assert.ok(field.equals(beforeTeleport));
      camera.position.z += 0.05;
      weather.update(0);
      assert.notEqual(field.z, beforeTeleport.z);
      weather.setOptions({ quality: 'minimal' });
      assert.equal(weather.getState().count, budgets.minimal[type]);
      assert.equal(geometry.drawRange.count, budgets.minimal[type] * verticesPerParticle);
      for (const [index, attribute] of attributes.entries()) {
        assert.equal(attribute.usage, THREE.StaticDrawUsage);
        assert.equal(attribute.version, snapshots[index].version);
        assert.deepEqual(attribute.array, snapshots[index].array);
      }
      weather.setOptions({ quality: 'high' });
      assert.equal(active.visible, false);
      assert.ok(cpu.visible);
      weather.setOptions({ quality: 'mobile', intensity: 0 });
      assert.equal(weather.getState().count, 0);
      assert.ok(weather.group.children.every(child => !child.visible));
      weather.setOptions({ type: 'clear', intensity: 1 });
    }
  } finally {
    weather.dispose();
  }
});

test('mobile ring geometry limits large snow by heading, row spacing and projection', () => {
  const { camera, weather } = setup({ type: 'snow', quality: 'mobile' });
  const active = weather.group.children.find(child => child.isPoints);
  const geometry = active.geometry;
  const uniforms = active.material.uniforms;
  const field = uniforms.fieldOrigin.value;
  const size = uniforms.viewFrame.value;
  const positions = geometry.getAttribute('position');
  const styles = geometry.getAttribute('particleStyle');
  const motion = geometry.getAttribute('particleMotion');
  const world = new THREE.Vector3();
  try {
    for (const quality of ['mobile', 'minimal']) {
      weather.setOptions({ quality });
      for (const fov of [35, 58, 100, 148, 173]) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
        for (const pitch of [-0.7, -0.2, 0, 0.2, 0.7]) {
          for (let heading = 0; heading < 24; heading++) {
            camera.rotation.set(pitch, Math.PI * heading / 12, 0, 'YXZ');
            weather.update(0.032);
            camera.updateMatrixWorld();
            const view = camera.matrixWorldInverse.elements;
            const backwardLength = Math.hypot(view[2], view[10]);
            const max = Math.abs(size.w);
            const threshold = size.w < 0 ? Math.sqrt(3) / 2 : Math.SQRT1_2;
            const drift = mobileDrift(uniforms);
            const circles = [];
            for (let i = 0; i < geometry.drawRange.count; i++) {
              const packed = styles.getW(i);
              const layer = Math.floor(packed);
              assert.ok(packed === layer || packed === layer + 0.5);
              if (layer !== 3) continue;
              world.fromBufferAttribute(positions, i);
              const facing = -(view[2] * world.x + view[10] * world.z) / (backwardLength * Math.hypot(world.x, world.z));
              world.y -= field.y + mobileTime(uniforms) * motion.getY(i);
              world.y = THREE.MathUtils.euclideanModulo(world.y + 2.8, 5.6) - 2.8;
              if (facing <= threshold || Math.abs(world.y) >= 1.12 || max <= 21) continue;
              world.x += 0.21 * Math.sin((0.52 * drift.x - field.x) * Math.PI / 4.6);
              world.z += 0.21 * Math.sin((0.52 * drift.y - field.z) * Math.PI / 4.6);
              world.transformDirection(camera.matrixWorldInverse);
              if (world.z >= 0) continue;
              world.applyMatrix4(camera.projectionMatrix);
              const x = world.x * 640;
              const y = world.y * 360;
              assert.ok(circles.every(other => Math.hypot(x - other.x, y - other.y) > max));
              circles.push({ x, y });
            }
            assert.ok(circles.length <= budgets[quality].large);
          }
        }
      }
    }
    const orthographic = new THREE.OrthographicCamera(-3, 3, 2, -2, 0.1, 20);
    weather.setOptions({ camera: orthographic });
    assert.equal(Math.abs(size.w), 20);
  } finally {
    weather.dispose();
  }
});

test('packed mobile field and wind periods preserve each layer across a uniform wrap', () => {
  const cases = [
    { type: 'snow', boundary: [2530, 17710], spans: [44, 20, 9.2], coupling: [0.45, 0.50, 0.52] },
    { type: 'rain', boundary: [210, 210], spans: [42, 20], coupling: [0.72, 0.73] },
  ];
  const wrapDelta = (delta, span) => THREE.MathUtils.euclideanModulo(delta + span / 2, span) - span / 2;
  for (const { type, boundary, spans, coupling } of cases) {
    const camera = makeCamera();
    const rig = new THREE.Group();
    rig.scale.set(1.5, 0.75, 1.25);
    rig.rotation.y = 0.73;
    rig.add(camera);
    rig.position.set(boundary[0] - 0.01, boundary[1] - 1.51, 0);
    const { weather } = setup({ camera, type, quality: 'mobile', windDeg: 270, windSpeed: 18 });
    const object = weather.group.children.find(child => child.visible);
    const uniforms = object.material.uniforms;
    const { fieldOrigin } = uniforms;
    try {
      const before = fieldOrigin.value.clone();
      rig.position.x += 0.02;
      rig.position.y += 0.02;
      weather.update(0);
      const after = fieldOrigin.value;
      assert.ok(after.x < before.x && after.y < before.y);
      for (const span of spans) {
        assert.ok(Math.abs(wrapDelta(after.x - before.x, span) - 0.02) < 1e-8);
        assert.ok(Math.abs(wrapDelta(after.y - before.y, span) - 0.02) < 1e-8);
      }
      if (type === 'snow') {
        assert.ok(Math.abs(wrapDelta(after.y - before.y, 5.6) - 0.02) < 1e-8);
        assert.equal(Math.abs(object.material.uniforms.viewFrame.value.w), 20);
      }
      let previousWind = mobileDrift(uniforms).x;
      let wrapped = false;
      for (let frame = 0; frame < 130; frame++) {
        weather.update(5);
        const currentWind = mobileDrift(uniforms).x;
        if (currentWind < previousWind) {
          for (const [index, span] of spans.entries()) {
            const expected = wrapDelta(90 * coupling[index], span);
            assert.ok(Math.abs(wrapDelta((currentWind - previousWind) * coupling[index], span) - expected) < 1e-8);
          }
          wrapped = true;
          break;
        }
        previousWind = currentWind;
      }
      assert.ok(wrapped);
    } finally {
      weather.dispose();
    }
  }
});

test('steady mobile wind and yaw update only the scalar clock, preserving wind and snow spin through transitions', () => {
  const { camera, weather } = setup({ type: 'snow', quality: 'mobile', windDeg: 270, windSpeed: 4 });
  const snow = weather.group.children.find(child => child.isPoints);
  const uniforms = snow.material.uniforms;
  const { fieldOrigin, localClock, windFrame, viewFrame, weatherFrame } = uniforms;
  const view = viewFrame.value;
  const strength = weatherFrame.value;
  const spin = () => strength.w + localClock.value * (view.z < 0 ? 0.17 / 0.30 : 1);
  try {
    const clockStart = localClock.value;
    const stable = [windFrame.value, view, strength, fieldOrigin.value].map(value => value.clone());
    for (let i = 0; i < 20; i++) {
      camera.rotation.y += 0.15;
      weather.update(0.1);
      assert.ok(windFrame.value.equals(stable[0]));
      assert.ok(view.equals(stable[1]));
      assert.ok(strength.equals(stable[2]));
      assert.ok(fieldOrigin.value.equals(stable[3]));
    }
    assert.equal(typeof localClock.value, 'number');
    assert.ok(Math.abs(localClock.value - clockStart - 2) < 1e-8);
    assert.ok(Math.abs(mobileDrift(uniforms).x - 8) < 1e-8);
    const firstRoll = spin();
    const firstDrift = mobileDrift(uniforms);
    weather.setOptions({ reduceMotion: true, windDeg: 90, windSpeed: 6 });
    assert.ok(Math.abs(spin() - firstRoll) < 1e-8);
    assert.ok(mobileDrift(uniforms).distanceTo(firstDrift) < 1e-8);
    weather.update(1);
    assert.ok(Math.abs(spin() - firstRoll - 0.17) < 1e-8);
    assert.ok(Math.abs(mobileDrift(uniforms).x - firstDrift.x + 1.8) < 1e-8);

    const lastRoll = spin();
    const lastDrift = mobileDrift(uniforms);
    weather.setOptions({ type: 'clear', reduceMotion: false, windDeg: 270, windSpeed: 3 });
    weather.update(2);
    weather.setOptions({ windDeg: 0, windSpeed: 4 });
    weather.update(1);
    weather.setOptions({ type: 'snow', windDeg: 90, windSpeed: 6 });
    assert.ok(Math.abs(spin() - lastRoll - 3) < 1e-8);
    assert.ok(Math.abs(mobileDrift(uniforms).x - lastDrift.x - 6) < 1e-8);
    assert.ok(Math.abs(mobileDrift(uniforms).y - lastDrift.y - 4) < 1e-8);

    const resumedRoll = spin();
    const resumedDrift = mobileDrift(uniforms);
    const resumedTime = mobileTime(uniforms);
    for (let interval = 0; interval < 15; interval++) weather.update(5);
    assert.ok(view.y > resumedTime);
    assert.ok(Math.abs(spin() - resumedRoll - 75) < 1e-8);
    assert.ok(Math.abs(mobileDrift(uniforms).x - resumedDrift.x + 450) < 1e-8);
  } finally {
    weather.dispose();
  }
});

test('manual settings resolve when edited and the active source is sampled once per update', () => {
  let samples = 0;
  let sourceType = 'rain';
  const source = () => {
    samples++;
    return { type: sourceType, intensity: 0.6 };
  };
  const { weather } = setup({ type: 'snow', quality: 'mobile', intensity: 0.8 });
  try {
    for (let frame = 0; frame < 8; frame++) weather.update(1 / 60);
    assert.equal(weather.getState().type, 'snow');
    assert.equal(weather.getState().intensity, 0.8);
    weather.setOptions({ source });
    assert.equal(samples, 1);
    assert.equal(weather.getState().type, 'rain');
    sourceType = 'fog';
    weather.update(1 / 60);
    assert.equal(samples, 2);
    assert.equal(weather.getState().type, 'fog');
    weather.setOptions({ source: null, quality: 'minimal', intensity: 0.5 });
    weather.update(1 / 60);
    assert.equal(samples, 2);
    assert.equal(weather.getState().type, 'snow');
    assert.equal(weather.getState().quality, 'minimal');
    assert.equal(weather.getState().intensity, 0.5);
  } finally {
    weather.dispose();
  }
});

test('independent mobile cameras use their live pose while rigs and custom updates still refresh world matrices', () => {
  const camera = makeCamera();
  const { weather } = setup({ camera, type: 'snow', quality: 'mobile' });
  const material = weather.group.children.find(child => child.isPoints).material;
  const field = material.uniforms.fieldOrigin.value;
  const cap = () => Math.abs(material.uniforms.viewFrame.value.w);
  const matrixAtStart = camera.matrixWorld.clone();
  const rig = new THREE.Group();
  const rigCamera = makeCamera();
  rig.add(rigCamera);
  const reference = setup({ camera: rigCamera, type: 'snow', quality: 'mobile' }).weather;
  try {
    assert.equal(field.y, 2);
    for (const pitch of [-0.8, -0.63, 0, 0.63, 0.8]) {
      camera.rotation.set(pitch, 0.7, 0.27, 'YXZ');
      rigCamera.rotation.copy(camera.rotation);
      weather.update(0);
      reference.update(0);
      const referenceCap = Math.abs(reference.group.children.find(child => child.isPoints).material.uniforms.viewFrame.value.w);
      assert.ok(Math.abs(cap() - referenceCap) < 1e-8);
      assert.ok(camera.matrixWorld.equals(matrixAtStart));
    }
    camera.position.x += 0.1;
    weather.update(0);
    assert.ok(Math.abs(field.x - 0.1) < 1e-8);
    assert.ok(camera.matrixWorld.equals(matrixAtStart));

    rig.rotation.y = Math.PI / 2;
    rig.scale.set(1.7, 1.1, 1.3);
    rig.add(camera);
    weather.update(0);
    assert.ok(!camera.matrixWorld.equals(matrixAtStart));
    assert.equal(cap(), 20);
    const expected = camera.getWorldPosition(new THREE.Vector3());
    assert.ok(Math.abs(field.y - expected.y) < 1e-8);
    assert.ok(Math.abs(field.z - expected.z) < 1e-8);

    rig.remove(camera);
    camera.updateMatrixWorld = function updateCustomMatrixWorld(force) {
      return THREE.Camera.prototype.updateMatrixWorld.call(this, force);
    };
    camera.position.z += 0.4;
    weather.update(0);
    assert.equal(camera.matrixWorld.elements[14], camera.position.z);
  } finally {
    weather.dispose();
    reference.dispose();
  }
});

test('the local mobile wind clock retains sub-frame precision in a long session', () => {
  const { weather } = setup({ type: 'snow', quality: 'mobile', windDeg: 270, windSpeed: 18 });
  const { uniforms } = weather.group.children.find(child => child.isPoints).material;
  const float = Math.fround;
  const gpuDrift = () => float(float(uniforms.windFrame.value.x) +
    float(float(uniforms.localClock.value) * float(uniforms.windFrame.value.z)));
  try {
    for (let frame = 0; frame < 9000; frame++) weather.update(5);
    assert.equal(mobileTime(uniforms), 45000);
    const previousDrift = gpuDrift();
    weather.update(1 / 120);
    assert.ok(uniforms.localClock.value < 64);
    assert.ok(Math.abs(gpuDrift() - previousDrift - 0.15) <= 0.001);
  } finally {
    weather.dispose();
  }
});

test('reduced motion keeps falling snow moving at a slower rate', () => {
  const normal = setup({ type: 'snow', windSpeed: 0 }).weather;
  const reduced = setup({ type: 'snow', windSpeed: 0, reduceMotion: true }).weather;
  try {
    const normalStart = particleCenters(normal);
    const reducedStart = particleCenters(reduced);
    assert.ok(normalStart.length > 0);
    assert.deepEqual(normalStart, reducedStart);
    normal.update(0.008);
    reduced.update(0.008);
    const distance = (start, [x, y, z]) => Math.hypot(x - start[0], y - start[1], z - start[2]);
    const normalStep = distance(normalStart[0], particleCenters(normal)[0]);
    const reducedStep = distance(reducedStart[0], particleCenters(reduced)[0]);
    assert.ok(reducedStep > 0 && reducedStep < normalStep);
  } finally {
    normal.dispose();
    reduced.dispose();
  }
});

test("the default reduceMotion 'auto' follows the shared menu's <body class=\"still\"> while running, without a source", (t) => {
  const had = Object.hasOwn(globalThis, 'document');
  const saved = globalThis.document;
  const { weather } = setup({ type: 'rain', intensity: 0.8, firstPerson: true, droplets: true });
  t.after(() => {
    weather.dispose();
    if (had) globalThis.document = saved;
    else delete globalThis.document;
  });
  weather.update(1 / 60);
  assert.equal(weather.getState().reduceMotion, false);
  assert.equal(weather.getState().activeDrops, true);

  const classes = new Set(['still']);
  globalThis.document = { body: { classList: { contains: (name) => classes.has(name) } } };
  weather.update(1 / 60);
  assert.equal(weather.getState().reduceMotion, true);
  assert.equal(weather.getState().activeDrops, false);
  classes.clear();
  weather.update(1 / 60);
  assert.equal(weather.getState().reduceMotion, false);
  assert.equal(weather.getState().activeDrops, true);

  // an explicit choice stops following the menu
  weather.setOptions({ reduceMotion: false });
  classes.add('still');
  weather.update(1 / 60);
  assert.equal(weather.getState().reduceMotion, false);
  weather.setOptions({ reduceMotion: 'auto' });
  assert.equal(weather.getState().reduceMotion, true);
});

test('teleporting preserves visible particles and smaller translations retain parallax', () => {
  const { camera, weather } = setup({ type: 'snow', quality: 'high' });
  try {
    weather.update(0);
    const initial = particleCenters(weather);
    assert.ok(initial.length > 0);
    camera.position.x += 100;
    weather.update(0);
    const teleported = particleCenters(weather);
    assert.equal(teleported.length, initial.length);
    for (let index = 0; index < initial.length; index++) {
      for (let axis = 0; axis < 3; axis++) {
        assert.ok(Math.abs(initial[index][axis] - teleported[index][axis]) < 1e-5);
      }
    }

    const step = 0.05;
    camera.position.x += step;
    weather.update(0);
    const translated = particleCenters(weather);
    const matches = teleported.filter(([x, y, z]) => translated.some(([newX, newY, newZ]) => (
      Math.abs(newX - x + step) < 1e-5
      && Math.abs(newY - y) < 1e-5
      && Math.abs(newZ - z) < 1e-5
    )));
    assert.ok(matches.length > teleported.length / 2);
  } finally {
    weather.dispose();
  }
});
