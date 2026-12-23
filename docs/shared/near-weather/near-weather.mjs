import * as THREE from 'three';
import { prefersReducedMotion, resolveWeather } from './weather-state.mjs';
import { createMobilePrecipitation } from './near-weather-mobile.mjs';
import {
  makeSnowTexture, makeFogTexture, particleVertex, particleFragment, lensVertex, lensFragment
} from './near-weather-art.mjs';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TAU = 2 * Math.PI;
const HALF_REFERENCE_HEIGHT = 360;
const LARGE_FLAKE_DIAMETER = 21;
const CAMERA_CUT_METRES = 4;
const QUALITY_INDEX = { high: 0, medium: 1, low: 2, mobile: 3, minimal: 4 };
const LARGE_FLAKES = [10, 8, 7, 6, 4];
const LENS_DROPS = [9, 8, 6, 5, 3];
const MODES = { snow: 0, rain: 1, fog: 2 };

// Far layers are submitted first. Dimensions are in world metres, then in
// pixels relative to a 720-pixel-high viewport for the size caps.
const LAYERS = {
  snow: [
    { range: 22, inner: 7, counts: [88, 62, 44, 32, 16], size: [0.075, 0.14], cap: 4.3, fall: [0.57, 0.92], sway: 0.24, wind: 0.45 },
    { range: 10, inner: 2.8, counts: [216, 170, 130, 88, 54], size: [0.105, 0.19], cap: 17, fall: [0.49, 0.87], sway: 0.33, wind: 0.50 },
    { range: 4.6, inner: 0.42, counts: [320, 240, 174, 120, 74], size: [0.12, 0.26], cap: 44, fall: [0.40, 0.80], sway: 0.22, wind: 0.52 }
  ],
  rain: [
    { range: 21, inner: 5, counts: [356, 268, 210, 164, 94], size: [0.28, 0.57], cap: 35, fall: [6.1, 9.2], sway: 0, wind: 0.72 },
    { range: 10, inner: 0.58, counts: [446, 340, 266, 256, 150], size: [0.26, 0.54], cap: 80, fall: [6.3, 9.4], sway: 0, wind: 0.73 }
  ],
  fog: [
    { range: 10, height: 5.8, inner: 2.6, counts: [32, 28, 24, 22, 16], size: [3.5, 7.1], cap: 450, fall: [-0.015, 0.045], sway: 0.58, wind: 0.16 },
    { range: 5.5, height: 2.8, inner: 1.05, counts: [36, 32, 28, 24, 18], size: [3.45, 5.0], cap: 385, fall: [-0.034, 0.021], sway: 0.52, wind: 0.23 }
  ]
};

function randomSequence(seed) {
  // FNV-1a of the string representation gives both string and numeric seeds.
  let value = 2166136261;
  for (const character of String(seed)) {
    value = Math.imul(value ^ character.codePointAt(0), 16777619);
  }
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let hash = Math.imul(value ^ (value >>> 15), value | 1);
    hash ^= hash + Math.imul(hash ^ (hash >>> 7), hash | 61);
    return ((hash ^ (hash >>> 14)) >>> 0) / 4294967296;
  };
}

function fraction(value) {
  return value - Math.floor(value);
}

function wrap(value, halfSize) {
  return (fraction((value + halfSize) / (2 * halfSize)) * 2 - 1) * halfSize;
}

function buildField(layers, random) {
  return layers.map(layer => {
    const offsetX = random();
    const offsetY = random();
    const offsetZ = random();
    const span = layer.range * 2;
    const height = layer.height ?? layer.range;
    // Keep the prefix well spread when the quality budget drops.
    const particles = Array.from({ length: layer.counts[0] }, (_, index) => ({
      x: (fraction(offsetX + index * 0.8191725134) - 0.5) * span,
      y: (fraction(offsetY + index * 0.6710436067) - 0.5) * height * 2,
      z: (fraction(offsetZ + index * 0.5497004779) - 0.5) * span,
      size: lerp(...layer.size, random()),
      fall: lerp(...layer.fall, random()),
      phase: random() * TAU,
      drift: lerp(0.48, 1.10, random()),
      spin: lerp(-0.72, 0.72, random()),
      opacity: lerp(0.66, 1, random()),
      density: random(),
      variant: random() < 0.58 ? 0 : 1
    }));
    return { ...layer, height, verticalFadeScale: layer.range / height, particles };
  });
}

function makeBatch(capacity, vertexShader, fragmentShader, uniforms, depthTest) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const center = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const shape = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const style = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('weatherCenter', center);
  geometry.setAttribute('weatherShape', shape);
  geometry.setAttribute('weatherStyle', style);
  geometry.instanceCount = 0;

  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, depthTest, depthWrite: false, transparent: true, toneMapped: false
  });
  const mesh = new THREE.Mesh(geometry, material);
  // The shader receives view coordinates. The CPU already culls the instances.
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, geometry, material, attributes: [center, shape, style], center, shape, style };
}

function showInstances(batch, count) {
  batch.geometry.instanceCount = count;
  batch.mesh.visible = count > 0;
  if (!count) return;
  for (const attribute of batch.attributes) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
}

function canReadLocalPose(camera) {
  if (camera.parent || camera.constructor !== THREE.PerspectiveCamera ||
      !camera.matrixAutoUpdate || !camera.matrixWorldAutoUpdate ||
      camera.updateMatrix !== THREE.Object3D.prototype.updateMatrix ||
      camera.updateMatrixWorld !== THREE.Camera.prototype.updateMatrixWorld ||
      camera.updateWorldMatrix !== THREE.Camera.prototype.updateWorldMatrix) return false;
  const scale = camera.scale;
  return scale.x === 1 && scale.y === 1 && scale.z === 1 &&
    Math.abs(camera.quaternion.lengthSq() - 1) < 1e-8;
}

export function createNearWeather({
  scene, camera, renderer, seed = 371829, source = null, type = 'clear', intensity = 1,
  windDeg = 300, windSpeed = 2, hour = 12, brightness = null, quality = 'auto',
  firstPerson = false, droplets = false, reduceMotion = 'auto', snowArt = 'crystal', snowSize = 1
} = {}) {
  if (!scene?.isScene || !camera?.isCamera) {
    throw new TypeError('createNearWeather requires a Three.js Scene and Camera');
  }
  const options = { camera, renderer, source, type, intensity, windDeg, windSpeed, hour, brightness, quality, firstPerson, droplets, reduceMotion };
  const state = { count: 0, disposed: false };
  let optionsDirty = true;
  const random = randomSequence(seed);
  // `snowArt` picks the flake picture ('crystal' or 'fine'); `snowSize` scales every snow flake and its pixel cap. Both are fixed at creation.
  const scaled = name => name === 'snow' && snowSize !== 1
    ? LAYERS.snow.map(layer => ({ ...layer, size: layer.size.map(v => v * snowSize), cap: layer.cap * snowSize })) : LAYERS[name];
  const fields = Object.fromEntries(Object.keys(LAYERS).map(name => [name, buildField(scaled(name), random)]));
  const lenses = Array.from({ length: LENS_DROPS[0] }, (_, index) => ({
    x: (index % 2 ? 1 : -1) * lerp(0.23, 0.83, random()),
    y: lerp(-0.77, 0.86, random()),
    size: lerp(7, 19, random()),
    period: lerp(4.5, 9, random()),
    phase: (index + random()) / LENS_DROPS[0]
  }));

  const group = new THREE.Group();
  group.name = 'Near weather';
  const viewportScale = { value: new THREE.Vector2() };
  const daylight = { value: 1 };
  const weatherMode = { value: 0 };
  const artwork = { value: null };
  const capacity = Math.max(...Object.values(fields).map(layers =>
    layers.reduce((sum, layer) => sum + layer.particles.length, 0)));
  const batch = makeBatch(capacity,
    particleVertex, particleFragment, { viewportScale, daylight, weatherMode, artwork }, true);
  batch.mesh.name = 'Weather particles';
  batch.mesh.renderOrder = 20;
  group.add(batch.mesh);
  scene.add(group);

  let lensBatch;
  let snowTexture;
  let fogTexture;
  const mobile = { snow: null, rain: null };
  let activeMobile;
  let time = 0;
  let spinTime = 0;
  let lensTime = 0;
  let windOffsetX = 0;
  let windOffsetZ = 0;
  const lastCameraPosition = new THREE.Vector3();
  const fieldPosition = new THREE.Vector3();
  let cameraTracked = false;
  const viewportSize = new THREE.Vector2();
  const viewportRect = new THREE.Vector4();
  const nearPoolSize = fields.snow.at(-1).particles.length;
  const candidateSize = new Float64Array(nearPoolSize);
  const candidateX = new Float64Array(nearPoolSize);
  const candidateY = new Float64Array(nearPoolSize);
  const candidateInstance = new Int16Array(nearPoolSize);
  let previousLarge = new Int16Array(LARGE_FLAKES[0]);
  let nextLarge = new Int16Array(LARGE_FLAKES[0]);
  let previousSize = new Float64Array(nearPoolSize);
  let nextSize = new Float64Array(nearPoolSize);
  let previousLargeCount = 0;
  let largeTracked = false;
  const largeX = new Float32Array(LARGE_FLAKES[0]);
  const largeY = new Float32Array(LARGE_FLAKES[0]);
  const largeRadius = new Float32Array(LARGE_FLAKES[0]);

  function trackCamera(useLocalPose) {
    const activeCamera = options.camera;
    let x, y, z;
    if (useLocalPose) {
      // An independent auto-updated camera has world position equal to its
      // local position. The renderer computes its view matrix before drawing.
      const position = activeCamera.position;
      x = position.x;
      y = position.y;
      z = position.z;
    } else {
      activeCamera.updateWorldMatrix(true, false);
      const world = activeCamera.matrixWorld.elements;
      x = world[12];
      y = world[13];
      z = world[14];
    }
    if (cameraTracked) {
      const dx = x - lastCameraPosition.x;
      const dy = y - lastCameraPosition.y;
      const dz = z - lastCameraPosition.z;
      if (dx === 0 && dy === 0 && dz === 0) return;
      // Preserve the local field across a camera cut. Walking and head sway
      // still move through the weather in world orientation.
      if (dx * dx + dy * dy + dz * dz <= CAMERA_CUT_METRES ** 2) {
        fieldPosition.x += dx;
        fieldPosition.y += dy;
        fieldPosition.z += dz;
      }
    } else {
      cameraTracked = true;
      fieldPosition.set(x, y, z);
    }
    lastCameraPosition.set(x, y, z);
  }

  function updateViewport(projection, measurePointSize = false) {
    const activeRenderer = options.renderer;
    let aspect = Math.abs(projection[5] / projection[0]);
    let deviceHeight = HALF_REFERENCE_HEIGHT * 2;
    if (typeof activeRenderer?.getViewport === 'function') {
      const viewport = activeRenderer.getViewport(viewportRect);
      if (viewport.z > 0 && viewport.w > 0) aspect = viewport.z / viewport.w;
      if (measurePointSize && viewport.w > 0) deviceHeight = viewport.w * (activeRenderer.getPixelRatio?.() ?? 1);
    } else if (typeof activeRenderer?.getDrawingBufferSize === 'function') {
      const size = activeRenderer.getDrawingBufferSize(viewportSize);
      if (size.x > 0 && size.y > 0) aspect = size.x / size.y;
      if (measurePointSize && size.y > 0) deviceHeight = size.y;
    }
    viewportScale.value.set(1 / (HALF_REFERENCE_HEIGHT * aspect), 1 / HALF_REFERENCE_HEIGHT);
    return deviceHeight;
  }

  function constrainLargeFlakes(budget, limit, seconds) {
    let largeCount = 0;
    nextSize.fill(0);
    for (let order = 0; order < previousLargeCount + budget; order++) {
      const retained = order < previousLargeCount;
      const index = retained ? previousLarge[order] : order - previousLargeCount;
      if (index >= budget || (!retained && previousSize[index] > 0)) continue;
      const size = candidateSize[index];
      if (size <= LARGE_FLAKE_DIAMETER) continue;

      // Retain the previous frame's large flakes first so crossing the edge of
      // the view doesn't displace a flake already on screen. New ones grow into
      // a free slot. Bounding circles keep the larger silhouettes separated.
      const px = candidateX[index];
      const py = candidateY[index];
      let diameter = LARGE_FLAKE_DIAMETER;
      if (largeCount < limit) {
        const growthLimit = (previousSize[index] || LARGE_FLAKE_DIAMETER) + seconds * 165;
        diameter = Math.min(size, largeTracked ? growthLimit : size);
        for (let other = 0; other < largeCount; other++) {
          const gap = Math.hypot(px - largeX[other], py - largeY[other]) - largeRadius[other] - 3;
          diameter = Math.max(LARGE_FLAKE_DIAMETER, Math.min(diameter, 2 * gap));
        }
      }
      if (diameter > LARGE_FLAKE_DIAMETER) {
        nextLarge[largeCount] = index;
        nextSize[index] = diameter;
        largeX[largeCount] = px;
        largeY[largeCount] = py;
        largeRadius[largeCount++] = diameter / 2;
      }
      const instance = candidateInstance[index];
      if (instance >= 0) {
        batch.shape.setXY(instance, batch.shape.getX(instance) * diameter / size, diameter / 2);
      }
    }
    if (seconds > 0 || !largeTracked) {
      [previousLarge, nextLarge] = [nextLarge, previousLarge];
      [previousSize, nextSize] = [nextSize, previousSize];
      previousLargeCount = largeCount;
      largeTracked = true;
    }
  }

  function resetLargeFlakes() {
    if (!largeTracked) return;
    largeTracked = false;
    previousLargeCount = 0;
    previousSize.fill(0);
  }

  function fillWeather(seconds) {
    const activeCamera = options.camera;
    const view = activeCamera.matrixWorldInverse.elements;
    const projection = activeCamera.projectionMatrix.elements;
    updateViewport(projection);
    const scaleX = viewportScale.value.x;
    const scaleY = viewportScale.value.y;
    const mode = weatherMode.value;
    const qualityLevel = QUALITY_INDEX[state.quality];
    const motion = state.reduceMotion ? 0.30 : 1;
    const limit = Math.min(1, 18 / (state.windSpeed || 1));
    const windX = state.windX * limit * motion;
    const windZ = state.windZ * limit * motion;
    let total = 0;

    for (const layer of fields[state.type]) {
      const offsetX = windOffsetX * layer.wind - fieldPosition.x;
      const offsetY = -fieldPosition.y;
      const offsetZ = windOffsetZ * layer.wind - fieldPosition.z;
      const budget = layer.counts[qualityLevel];
      const nearestSnow = mode === MODES.snow && layer.cap > LARGE_FLAKE_DIAMETER;
      const nearFadeEnd = layer.inner + layer.range * 0.22;
      if (nearestSnow) candidateSize.fill(0);
      for (let index = 0; index < budget; index++) {
        const particle = layer.particles[index];
        const presence = smoothstep(state.intensity - particle.density, -0.12, 0.14);
        if (presence <= 0) continue;

        // Wrap about the camera on world axes. Camera motion changes which
        // periodic tile is nearby, preserving the position in overlapping space.
        const sway = particle.phase + time * particle.drift;
        const swingX = layer.sway ? Math.sin(sway) * layer.sway : 0;
        const swingY = layer.sway ? Math.cos(sway * 0.8) * layer.sway * 0.20 : 0;
        const swingZ = layer.sway ? Math.sin(sway * 0.71 + 1.4) * layer.sway : 0;
        const x = wrap(particle.x + offsetX + swingX, layer.range);
        const y = wrap(particle.y + offsetY - time * particle.fall + swingY, layer.height);
        const z = wrap(particle.z + offsetZ + swingZ, layer.range);

        const vx = view[0] * x + view[4] * y + view[8] * z;
        const vy = view[1] * x + view[5] * y + view[9] * z;
        const vz = view[2] * x + view[6] * y + view[10] * z;
        const clipW = projection[3] * vx + projection[7] * vy + projection[11] * vz + projection[15];
        if (clipW <= 0) continue;
        const depth = (projection[2] * vx + projection[6] * vy + projection[10] * vz + projection[14]) / clipW;
        if (depth < -1 || depth > 1) continue;
        const centerX = (projection[0] * vx + projection[4] * vy + projection[8] * vz + projection[12]) / clipW;
        const centerY = (projection[1] * vx + projection[5] * vy + projection[9] * vz + projection[13]) / clipW;
        const pixelsPerMetre = HALF_REFERENCE_HEIGHT * Math.abs(projection[5]) / clipW;
        const size = Math.min(layer.cap, particle.size * pixelsPerMetre);
        const marginX = 1 + size * scaleX;
        const marginY = 1 + size * scaleY;
        const onScreen = Math.abs(centerX) <= marginX && Math.abs(centerY) <= marginY;
        const largeCandidate = nearestSnow && size > LARGE_FLAKE_DIAMETER &&
          (onScreen || (previousSize[index] > 0 && Math.abs(centerX) <= marginX + 0.12 && Math.abs(centerY) <= marginY + 0.12));
        if (!onScreen && !largeCandidate) continue;

        // The fade reaches zero before the invisible side of a tile wraps.
        const largestAxis = Math.max(Math.abs(x), Math.abs(y) * layer.verticalFadeScale, Math.abs(z));
        const edgeFade = 1 - smoothstep(largestAxis, layer.range * 0.72, layer.range * 0.995);
        const distanceSquared = x * x + y * y + z * z;
        const distance = nearestSnow || distanceSquared < nearFadeEnd ** 2 ? Math.sqrt(distanceSquared) : nearFadeEnd;
        let opacity = presence * edgeFade * smoothstep(distance, layer.inner, nearFadeEnd) * particle.opacity;
        if (opacity < 0.012) continue;
        if (largeCandidate) {
          candidateSize[index] = size;
          candidateX[index] = centerX / scaleX;
          candidateY[index] = centerY / scaleY;
          candidateInstance[index] = onScreen ? total : -1;
        }
        if (!onScreen) continue;

        let width;
        let height = size;
        let angle;
        let defocus = 0;
        let dot = 0;
        if (mode === MODES.snow) {
          height = Math.max(height, 1.15);
          angle = particle.phase + spinTime * particle.spin;
          dot = 1 - smoothstep(height, 4, 11);
          width = height * lerp(0.66 + 0.34 * Math.abs(Math.cos(particle.phase + 1.23 * angle)), 1, dot);
          defocus = 0.86 * (1 - smoothstep(distance, 0.8, 3.0));
          opacity *= lerp(0.69, 1, smoothstep(height, 3, 23)) * lerp(0.2, 1, Math.sqrt(state.intensity));
        } else if (mode === MODES.rain) {
          const fall = -particle.fall * motion;
          const velocityX = layer.wind * windX;
          const velocityZ = layer.wind * windZ;
          let dx = view[0] * velocityX + view[4] * fall + view[8] * velocityZ;
          let dy = view[1] * velocityX + view[5] * fall + view[9] * velocityZ;
          if (activeCamera.isPerspectiveCamera) {
            const dz = view[2] * velocityX + view[6] * fall + view[10] * velocityZ;
            dx -= vx * dz / vz;
            dy -= vy * dz / vz;
          }
          angle = Math.atan2(-dx, dy);
          width = clamp(size * 0.063, 1.75, 4.25);
          height = Math.max(size, 2.8);
          opacity *= lerp(0.46, 0.84, smoothstep(height, 5, 59)) * state.intensity ** 0.45;
        } else {
          width = size;
          height = size * (0.25 + 0.07 * particle.variant);
          angle = 0.19 * Math.sin(particle.phase + spinTime * 0.17);
          opacity *= state.intensity * 0.205;
        }
        batch.center.setXYZ(total, vx, vy, vz);
        batch.shape.setXYZW(total, width / 2, height / 2, Math.cos(angle), Math.sin(angle));
        batch.style.setXYZW(total, opacity, defocus, particle.variant, dot);
        total++;
      }
      if (nearestSnow) constrainLargeFlakes(budget, LARGE_FLAKES[qualityLevel], seconds);
    }
    return total;
  }

  function fillLens() {
    if (!lensBatch) {
      lensBatch = makeBatch(lenses.length, lensVertex, lensFragment, { viewportScale, daylight }, false);
      lensBatch.mesh.name = 'Lens droplets';
      lensBatch.mesh.renderOrder = 1000;
      group.add(lensBatch.mesh);
    }
    const budget = LENS_DROPS[QUALITY_INDEX[state.quality]];
    let count = 0;
    for (let index = 0; index < budget; index++) {
      const lens = lenses[index];
      const age = fraction(lens.phase + lensTime / lens.period);
      const opacity = smoothstep(age, 0.06, 0.21) * (1 - smoothstep(age, 0.66, 0.92)) * state.intensity;
      if (opacity < 0.012) continue;
      const dropY = lens.y - 0.44 * age ** 2.4;
      const x = lens.x + 0.009 * Math.sin(age * TAU);
      lensBatch.center.setXYZ(count, x, dropY, 0);
      lensBatch.shape.setXYZW(count, lens.size, lens.size * (1.05 + 0.85 * age), 1, 0);
      lensBatch.style.setXYZW(count, opacity, 0, 0, 0);
      count++;
    }
    showInstances(lensBatch, count);
  }

  function update(dt) {
    if (state.disposed) return;
    // 'auto' follows the player's reduce-motion wish as it changes, also without a source.
    if (options.reduceMotion === 'auto' && prefersReducedMotion() !== state.reduceMotion) optionsDirty = true;
    if (optionsDirty || typeof options.source === 'function') {
      resolveWeather(options, state);
      optionsDirty = false;
    }
    const seconds = Number.isFinite(dt) ? clamp(dt, 0, 5) : 0;
    const motion = state.reduceMotion ? 0.30 : 1;
    time += seconds * motion;
    spinTime += seconds * (state.reduceMotion ? 0.17 : 1);

    // Integrating the velocity keeps position continuous through wind edits.
    const windStep = seconds * motion * Math.min(1, 18 / (state.windSpeed || 1));
    windOffsetX += windStep * state.windX;
    windOffsetZ += windStep * state.windZ;
    const staticPrecipitation = (state.quality === 'mobile' || state.quality === 'minimal') &&
      (state.type === 'snow' || state.type === 'rain') && state.intensity > 0;
    const activeCamera = options.camera;
    const useLocalPose = staticPrecipitation && canReadLocalPose(activeCamera);
    trackCamera(useLocalPose);
    if (largeTracked && (state.type !== 'snow' || state.intensity === 0 || staticPrecipitation)) resetLargeFlakes();
    if (activeMobile && (!staticPrecipitation || activeMobile !== mobile[state.type])) {
      activeMobile.object.visible = false;
      activeMobile = undefined;
    }
    if (state.type === 'clear' || state.intensity === 0) {
      state.count = 0;
      if (batch.mesh.visible) showInstances(batch, 0);
      if (lensBatch?.mesh.visible) showInstances(lensBatch, 0);
      return;
    }
    daylight.value = state.brightness ** 0.66;
    if (state.type === 'snow') {
      snowTexture ??= makeSnowTexture(snowArt);
      artwork.value = snowTexture;
    } else if (state.type === 'fog') {
      fogTexture ??= makeFogTexture();
      artwork.value = fogTexture;
    }
    if (staticPrecipitation) {
      if (!mobile[state.type]) {
        mobile[state.type] = createMobilePrecipitation(state.type, fields[state.type], { viewportScale, daylight, artwork });
        group.add(mobile[state.type].object);
      }
      activeMobile = mobile[state.type];
      const deviceHeight = updateViewport(activeCamera.projectionMatrix.elements, state.type === 'snow');
      state.count = activeMobile.update(state, fieldPosition, windOffsetX, windOffsetZ,
        time, spinTime, deviceHeight, activeCamera, useLocalPose);
      if (batch.mesh.visible) showInstances(batch, 0);
    } else {
      weatherMode.value = MODES[state.type];
      state.count = fillWeather(seconds);
      showInstances(batch, state.count);
    }
    if (state.activeDrops) {
      lensTime += seconds;
      fillLens();
    } else if (lensBatch?.mesh.visible) {
      showInstances(lensBatch, 0);
    }
  }

  function setOptions(partial = {}) {
    if (state.disposed) return;
    if (partial.camera !== undefined && !partial.camera?.isCamera) {
      throw new TypeError('Near weather requires a Three.js Camera');
    }
    for (const name of Object.keys(options)) {
      if (Object.hasOwn(partial, name) && (name !== 'camera' || partial.camera !== undefined)) {
        options[name] = partial[name];
      }
    }
    optionsDirty = true;
    update(0);
  }

  function dispose() {
    if (state.disposed) return;
    state.disposed = true;
    state.activeDrops = false;
    state.count = 0;
    group.removeFromParent();
    for (const renderBatch of [batch, lensBatch]) {
      if (!renderBatch) continue;
      showInstances(renderBatch, 0);
      group.remove(renderBatch.mesh);
      renderBatch.geometry.dispose();
      renderBatch.material.dispose();
    }
    mobile.snow?.dispose();
    mobile.rain?.dispose();
    mobile.snow = null;
    mobile.rain = null;
    activeMobile = undefined;
    snowTexture?.dispose();
    fogTexture?.dispose();
    artwork.value = null;
    snowTexture = undefined;
    fogTexture = undefined;
    options.source = null;
    options.camera = null;
    options.renderer = null;
  }

  update(0);
  return { group, update, setOptions, getState: () => ({ ...state }), dispose };
}
