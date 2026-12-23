import * as THREE from 'three';

const RING_COLUMNS = 12;
const RING_ROWS = 4;
const RING_STEP = 1.4;
const RING_HEIGHT = RING_ROWS * RING_STEP / 2;
const RING_COUNT = RING_COLUMNS * RING_ROWS;
const SNOW_COUNTS = [[12, 32, 24], [28, 62, 44]];
const RAIN_COUNTS = [[60, 120], [100, 190]];
const RAIN_CORNERS = [-1, 1, 0, -1, 1, 1];
const TAU = 2 * Math.PI;
const CLOCK_WINDOW_SECONDS = 64;
const REDUCED_SPIN_RATIO = 0.17 / 0.30;

// Each period is a common multiple of the active layer spans in that axis.
// Wind periods also account for the different layer wind coupling factors.
const SNOW_PERIODS = { horizontal: 5060, vertical: 35420, wind: 20240 };
const RAIN_PERIODS = { horizontal: 420, vertical: 420, wind: 14000 };

function periodic(value, period) {
  return value - Math.floor(value / period + 0.5) * period;
}

const vertexHeader = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec3 fieldOrigin; // Periodic camera position.
  uniform float localClock; // Seconds since the local clock origin.
  uniform vec4 windFrame;   // XZ drift at the local clock origin, XZ velocity.
  uniform vec4 viewFrame;   // Horizontal pixel to NDC scale, clock origin, signed pixel scale and size cap.
  uniform vec4 weatherFrame; // Intensity, opacity, daylight, rotation phase offset or motion multiplier.

  vec3 wrapField(vec3 p, float radius) {
    return mod(p + radius, 2.0 * radius) - radius;
  }

  float presence(float density) {
    return smoothstep(-0.12, 0.14, weatherFrame.x - density);
  }

  vec2 viewportScale() {
    return vec2(viewFrame.x, 1.0 / 360.0);
  }

  float simulationTime() {
    return viewFrame.y + localClock;
  }

  vec3 layerOffset(float windCoupling) {
    vec2 drift = windFrame.xy + localClock * windFrame.zw;
    return vec3(drift.x, 0.0, drift.y) * windCoupling - fieldOrigin;
  }

  float fades(vec3 p, float range, float inner, float distance) {
    float extent = max(max(abs(p.x), abs(p.y)), abs(p.z));
    float limbs = 1.0 - smoothstep(0.72 * range, 0.995 * range, extent);
    return limbs * smoothstep(inner, inner + 0.22 * range, distance);
  }
`;

const snowVertex = vertexHeader + `
  attribute vec4 particleMotion;
  attribute vec4 particleStyle;
  varying mediump vec4 vIce;
  varying mediump vec3 vRotation;

  void main() {
    float density = presence(particleStyle.z);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 1.0;
    if (density <= 0.0) return;
    // The exact half-integer packs the ice pattern with the layer number.
    float layerIndex = floor(particleStyle.w);
    float range = 4.6;
    float inner = 0.42;
    float cap = 20.0;
    float sway = 0.22;
    float windCoupling = 0.52;
    if (layerIndex < 0.5) {
      range = 22.0;
      inner = 7.0;
      cap = 4.3;
      sway = 0.24;
      windCoupling = 0.45;
    } else if (layerIndex < 1.5) {
      range = 10.0;
      inner = 2.8;
      cap = 16.0;
      sway = 0.33;
      windCoupling = 0.50;
    }

    bool onRing = layerIndex > 2.5;
    vec3 offset = layerOffset(windCoupling);
    float elapsed = simulationTime();
    vec3 world;
    if (onRing) {
      // All four rows in a column share the same radius, direction and fall
      // speed. This leaves a strict minimum separation between large flakes.
      vec2 centreShift = 0.21 * sin((mod(offset.xz + 4.6, 9.2) - 4.6) * (PI / 4.6));
      world = position + vec3(centreShift.x, -fieldOrigin.y - elapsed * particleMotion.y, centreShift.y);
      world.y = mod(world.y + ${RING_HEIGHT}, ${2 * RING_HEIGHT}) - ${RING_HEIGHT};
    } else {
      float phase = particleMotion.z + elapsed * particleStyle.x;
      vec2 swing = vec2(sin(phase), cos(phase));
      vec3 drift = vec3(swing.x, 0.20 * swing.y, 0.7 * swing.y - 0.3 * swing.x) * sway;
      world = wrapField(position + offset + drift - vec3(0.0, elapsed * particleMotion.y, 0.0), range);
    }

    vec3 viewPosition = mat3(viewMatrix) * world;
    vec4 clip = projectionMatrix * vec4(viewPosition, 1.0);
    if (clip.w <= 0.0 || abs(clip.z) > clip.w) return;
    vec2 ndc = clip.xy / clip.w;
    if (any(greaterThanEqual(abs(ndc), vec2(1.0)))) return;

    float distance = length(world);
    float size = particleMotion.x * abs(projectionMatrix[1][1]) * 360.0 / clip.w;
    float referenceSize = min(size, cap);
    float fade;
    if (onRing) {
      // A strict 45/30-degree gate on the nominal directions allows three/two
      // columns. The 2.24 m height window fits at most two rows per column.
      vec2 backward = vec2(viewMatrix[0][2], viewMatrix[2][2]);
      float facing = dot(-backward, position.xz) / max(length(backward) * length(position.xz), 0.001);
      float largeThreshold = viewFrame.w < 0.0 ? 0.8660254 : 0.7071068;
      float angular = smoothstep(largeThreshold, largeThreshold + 0.10, facing);
      float height = 1.0 - smoothstep(0.60, 1.12, abs(world.y));
      referenceSize = mix(referenceSize, max(referenceSize, min(size, abs(viewFrame.w))), angular * height);
      fade = 1.0 - smoothstep(1.85, ${RING_HEIGHT}, abs(world.y));
    } else {
      fade = fades(world, range, inner, distance);
    }
    referenceSize = max(1.15, referenceSize);
    // Points are clipped at their centres. Fade before a sizable flake
    // reaches either edge, so the clipped centre cannot cause a visible pop.
    vec2 edge = (1.0 - abs(ndc)) / max(viewportScale() * referenceSize * 0.64, vec2(0.001));
    float opacity = density * fade * smoothstep(0.0, 1.0, min(edge.x, edge.y)) * particleStyle.y * weatherFrame.y;
    if (opacity < 0.008) return;
    float dotMix = 1.0 - smoothstep(4.0, 11.0, referenceSize);
    if (dotMix < 0.98) {
      float spinRatio = viewFrame.z < 0.0 ? ${REDUCED_SPIN_RATIO} : 1.0;
      float spin = weatherFrame.w + spinRatio * localClock;
      float roll = particleMotion.z + spin * particleMotion.w;
      vRotation = vec3(cos(roll), sin(roll), mix(0.66 + 0.34 * abs(cos(particleMotion.z + 1.23 * roll)), 1.0, dotMix));
    } else {
      vRotation = vec3(1.0, 0.0, 1.0);
    }
    vIce = vec4(opacity * mix(0.69, 1.0, smoothstep(3.0, 23.0, referenceSize)),
      0.86 * (1.0 - smoothstep(0.8, 3.0, distance)), 2.0 * (particleStyle.w - layerIndex), dotMix);
    gl_Position = clip;
    gl_PointSize = min(68.0, referenceSize * abs(viewFrame.z));
    #include <logdepthbuf_vertex>
  }
`;

const snowFragment = `
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D artwork;
  uniform vec4 weatherFrame;
  varying mediump vec4 vIce;
  varying mediump vec3 vRotation;

  void main() {
    #include <logdepthbuf_fragment>
    mediump vec2 point = (gl_PointCoord * 2.0 - 1.0) * vec2(1.0, -1.0);
    mediump float circle = max(1.0 - dot(point, point), 0.0);
    mediump float opacity = 0.88 * circle * circle;
    if (vIce.w < 0.98) {
      mediump vec2 local = vec2(dot(point, vRotation.xy) / vRotation.z, dot(point, vec2(-vRotation.y, vRotation.x)));
      mediump vec4 ice = texture2D(artwork, local * 0.5 + 0.5);
      mediump vec2 crystal = mix(ice.rg, ice.ba, vIce.z);
      opacity = mix(mix(crystal.x, crystal.y, vIce.y), opacity, vIce.w);
    }
    vec3 tint = mix(vec3(0.43, 0.47, 0.54), vec3(0.96, 0.98, 1.0), weatherFrame.z);
    gl_FragColor = vec4(tint, opacity * vIce.x);
    #include <colorspace_fragment>
  }
`;

const rainVertex = vertexHeader + `
  attribute vec4 rainFactors; // Size, fall, opacity and density.
  attribute vec3 rainRibbon;  // Triangle corner and layer number.
  varying mediump vec2 vTrail;
  varying mediump float vOpacity;

  void main() {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    float density = presence(rainFactors.w);
    if (density <= 0.0) return;
    bool far = rainRibbon.z < 0.5;
    float range = far ? 21.0 : 10.0;
    float coupling = far ? 0.72 : 0.73;
    vec3 world = wrapField(position + layerOffset(coupling) - vec3(0.0, simulationTime() * rainFactors.y, 0.0), range);
    vec3 viewPosition = mat3(viewMatrix) * world;
    vec4 clip = projectionMatrix * vec4(viewPosition, 1.0);
    if (clip.w <= 0.0 || abs(clip.z) > clip.w) return;
    vec2 ndc = clip.xy / clip.w;
    float lengthPx = clamp(rainFactors.x * abs(projectionMatrix[1][1]) * 360.0 / clip.w, 2.8, far ? 35.0 : 80.0);
    if (any(greaterThan(abs(ndc), 1.0 + lengthPx * viewportScale()))) return;
    float fade = fades(world, range, far ? 5.0 : 0.58, length(world));
    vOpacity = density * fade * rainFactors.z * weatherFrame.y * mix(0.46, 0.84, smoothstep(5.0, 59.0, lengthPx));
    if (vOpacity < 0.008) return;

    vec3 velocity = mat3(viewMatrix) * vec3(windFrame.z * coupling, -rainFactors.y, windFrame.w * coupling) * weatherFrame.w;
    vec2 direction = velocity.xy;
    if (isPerspectiveMatrix(projectionMatrix)) direction -= viewPosition.xy * velocity.z / viewPosition.z;
    direction = length(direction) > 0.001 ? normalize(direction) : vec2(0.0, -1.0);
    vec2 side = vec2(direction.y, -direction.x);
    float width = clamp(lengthPx * 0.070, 1.95, 4.5);
    vec2 pixel = 0.5 * (side * rainRibbon.x * width + direction * rainRibbon.y * lengthPx);
    gl_Position = clip;
    gl_Position.xy += pixel * viewportScale() * clip.w;
    vTrail = rainRibbon.xy;
    #include <logdepthbuf_vertex>
  }
`;

const rainFragment = `
  #include <logdepthbuf_pars_fragment>
  uniform vec4 weatherFrame;
  varying mediump vec2 vTrail;
  varying mediump float vOpacity;

  void main() {
    #include <logdepthbuf_fragment>
    // The ribbon narrows toward the tail. Rescale across its triangular
    // cross section so that both sides consistently fade to zero.
    mediump float across = vTrail.x / max(0.001, 0.5 + 0.5 * vTrail.y);
    mediump float trail = smoothstep(-1.0, 0.32, vTrail.y) * (1.0 - smoothstep(0.70, 1.0, vTrail.y));
    mediump float core = max(0.0, 1.0 - across * across);
    mediump float sheath = core * core * (1.0 - smoothstep(0.64, 1.0, abs(across)));
    mediump vec2 shine = vec2(across, vTrail.y) - vec2(-0.16, 0.68);
    mediump float highlight = max(0.0, 1.0 - dot(shine * shine, vec2(5.5, 10.0)));
    highlight *= highlight;
    vec3 tint = mix(vec3(0.35, 0.44, 0.57), vec3(0.75, 0.85, 0.94), weatherFrame.z);
    gl_FragColor = vec4(tint, (sheath * trail * 0.77 + highlight * 0.22) * vOpacity);
    #include <colorspace_fragment>
  }
`;

function ringParticles(near) {
  const particles = [];
  for (let column = 0; column < RING_COLUMNS; column++) {
    const reference = near[column];
    const angle = near[0].phase + TAU * column / RING_COLUMNS;
    const radius = 2.8 + 1.2 * reference.density;
    const stagger = (reference.phase / TAU - 0.5) * RING_STEP;
    for (let row = 0; row < RING_ROWS; row++) {
      const particle = near[column * RING_ROWS + row];
      particles.push({
        ...particle,
        x: radius * Math.cos(angle),
        y: (row - 1.5) * RING_STEP + stagger,
        z: radius * Math.sin(angle),
        fall: 0.53 + 0.20 * reference.density,
        size: Math.max(0.15, particle.size)
      });
    }
  }
  return particles;
}

function makeGeometry(type, layers) {
  const snow = type === 'snow';
  const plans = snow ? SNOW_COUNTS : RAIN_COUNTS;
  const verticesPerParticle = snow ? 1 : 3;
  const segments = plans[1].map((count, index) => ({ count, particles: layers[index].particles }));
  if (snow) segments.push({ count: RING_COUNT, particles: ringParticles(layers[2].particles) });
  const particleCount = segments.reduce((sum, segment) => sum + segment.count, 0);
  const vertices = particleCount * verticesPerParticle;
  const position = new Float32Array(vertices * 3);
  const factors = new Float32Array(vertices * 4);
  const detailsSize = snow ? 4 : 3;
  const details = new Float32Array(vertices * detailsSize);
  let vertex = 0;
  for (let quality = 0; quality < 2; quality++) {
    for (let layer = 0; layer < segments.length; layer++) {
      const { count, particles } = segments[layer];
      const minimum = plans[0][layer] ?? RING_COUNT;
      const start = quality === 0 ? 0 : minimum;
      const end = quality === 0 ? minimum : count;
      for (let index = start; index < end; index++) {
        const particle = particles[index];
        for (let corner = 0; corner < verticesPerParticle; corner++) {
          position.set([particle.x, particle.y, particle.z], vertex * 3);
          if (snow) {
            factors.set([particle.size, particle.fall, particle.phase, particle.spin], vertex * 4);
            details.set([particle.drift, particle.opacity, particle.density, layer + particle.variant * 0.5], vertex * 4);
          } else {
            factors.set([particle.size, particle.fall, particle.opacity, particle.density], vertex * 4);
            details.set([RAIN_CORNERS[corner * 2], RAIN_CORNERS[corner * 2 + 1], layer], vertex * 3);
          }
          vertex++;
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute(snow ? 'particleMotion' : 'rainFactors', new THREE.BufferAttribute(factors, 4));
  geometry.setAttribute(snow ? 'particleStyle' : 'rainRibbon', new THREE.BufferAttribute(details, detailsSize));
  const minimalCount = plans[0].reduce((sum, count) => sum + count, snow ? RING_COUNT : 0);
  return { geometry, minimalCount, particleCount, verticesPerParticle };
}

function viewTilt(camera, useLocalPose) {
  if (!camera.isPerspectiveCamera) return 1;
  if (useLocalPose) {
    const { x, y, z, w } = camera.quaternion;
    return Math.abs(2 * (y * z - x * w));
  }
  const view = camera.matrixWorldInverse.elements;
  const xScale = view[0] ** 2 + view[1] ** 2 + view[2] ** 2;
  const yScale = view[4] ** 2 + view[5] ** 2 + view[6] ** 2;
  const zScale = view[8] ** 2 + view[9] ** 2 + view[10] ** 2;
  const xy = view[0] * view[4] + view[1] * view[5] + view[2] * view[6];
  const xz = view[0] * view[8] + view[1] * view[9] + view[2] * view[10];
  const yz = view[4] * view[8] + view[5] * view[9] + view[6] * view[10];
  const rigid = Math.abs(xScale - yScale) + Math.abs(xScale - zScale) +
    Math.abs(xy) + Math.abs(xz) + Math.abs(yz) < 0.001 * xScale;
  return rigid ? Math.abs(view[6]) / Math.sqrt(yScale || 1) : 1;
}

export function createMobilePrecipitation(type, layers, { viewportScale, daylight, artwork }) {
  const snow = type === 'snow';
  const { geometry, minimalCount, particleCount, verticesPerParticle } = makeGeometry(type, layers);
  const periods = snow ? SNOW_PERIODS : RAIN_PERIODS;
  const fieldOrigin = new THREE.Vector3();
  const localClock = { value: 0 };
  const windFrame = new THREE.Vector4();
  const viewFrame = new THREE.Vector4();
  const weatherFrame = new THREE.Vector4();
  const cameraOrigin = new THREE.Vector3();
  let clockOrigin = 0;
  let previousReducedMotion;
  let spinOffset = 0;
  const uniform = {
    fieldOrigin: { value: fieldOrigin },
    localClock,
    windFrame: { value: windFrame },
    viewFrame: { value: viewFrame },
    weatherFrame: { value: weatherFrame }
  };
  if (snow) uniform.artwork = artwork;

  const material = new THREE.ShaderMaterial({
    uniforms: uniform,
    vertexShader: snow ? snowVertex : rainVertex,
    fragmentShader: snow ? snowFragment : rainFragment,
    depthTest: true,
    depthWrite: false,
    transparent: true,
    toneMapped: false
  });
  const object = snow ? new THREE.Points(geometry, material) : new THREE.Mesh(geometry, material);
  object.name = snow ? 'Mobile snow' : 'Mobile rain';
  object.frustumCulled = false;
  object.visible = false;
  object.renderOrder = 20;

  function update(state, fieldPosition, windOffsetX, windOffsetZ, time, spinTime, deviceHeight, camera, useLocalPose) {
    const minimal = state.quality === 'minimal';
    const count = minimal ? minimalCount : particleCount;
    const submitted = count * verticesPerParticle;
    if (geometry.drawRange.count !== submitted) geometry.setDrawRange(0, submitted);
    if (!cameraOrigin.equals(fieldPosition)) {
      cameraOrigin.copy(fieldPosition);
      fieldOrigin.set(
        periodic(fieldPosition.x, periods.horizontal),
        periodic(fieldPosition.y, periods.vertical),
        periodic(fieldPosition.z, periods.horizontal)
      );
    }
    const resumed = !object.visible;
    let localTime = time - clockOrigin;
    const rebase = localTime >= CLOCK_WINDOW_SECONDS;
    if (rebase) {
      clockOrigin = time;
      localTime = 0;
    }
    localClock.value = localTime;
    const windSpeedScale = Math.min(1, 18 / (state.windSpeed || 1));
    const velocityX = state.windX * windSpeedScale;
    const velocityZ = state.windZ * windSpeedScale;
    // Preserve the current integrated displacement on a wind edit. Using a
    // short local clock keeps the shader's float interpolation precise over
    // long sessions, including after the total simulation time grows large.
    if (resumed || rebase || velocityX !== windFrame.z || velocityZ !== windFrame.w) {
      windFrame.set(
        periodic(windOffsetX - localTime * velocityX, periods.wind),
        periodic(windOffsetZ - localTime * velocityZ, periods.wind),
        velocityX,
        velocityZ
      );
    }
    const scaleX = viewportScale.value.x;
    const scaleY = viewportScale.value.y;
    if (snow) {
      if (resumed || rebase || previousReducedMotion !== state.reduceMotion) {
        const ratio = state.reduceMotion ? REDUCED_SPIN_RATIO : 1;
        spinOffset = spinTime - localTime * ratio;
        previousReducedMotion = state.reduceMotion;
      }
      if (weatherFrame.x !== state.intensity || weatherFrame.z !== daylight.value || weatherFrame.w !== spinOffset) {
        weatherFrame.set(state.intensity, 0.2 + 0.8 * Math.sqrt(state.intensity), daylight.value, spinOffset);
      }
      // The closest two eligible position rays are separated by more than
      // 0.20 in unit-vector distance. Perspective screen separation is at
      // least that distance times the smaller screen-space focal length.
      const tilt = viewTilt(camera, useLocalPose);
      let cap = 20;
      if (tilt < 0.74) {
        const projection = camera.projectionMatrix.elements;
        const focalPixels = Math.min(Math.abs(projection[0] / scaleX), Math.abs(projection[5] / scaleY));
        const limit = Math.max(20, Math.min(38, 0.18 * focalPixels - 3));
        const level = 1 - THREE.MathUtils.smoothstep(tilt, 0.55, 0.74);
        cap += (limit - 20) * level;
      }
      const pixelScale = (state.reduceMotion ? -1 : 1) * (deviceHeight / 720);
      viewFrame.set(scaleX, clockOrigin, pixelScale, minimal ? -cap : cap);
    } else {
      const motion = state.reduceMotion ? 0.30 : 1;
      if (weatherFrame.x !== state.intensity || weatherFrame.z !== daylight.value || weatherFrame.w !== motion) {
        weatherFrame.set(state.intensity, state.intensity ** 0.45, daylight.value, motion);
      }
      viewFrame.set(scaleX, clockOrigin, 0, 0);
    }
    object.visible = true;
    return count;
  }

  function dispose() {
    object.removeFromParent();
    geometry.dispose();
    material.dispose();
  }

  return { object, update, dispose };
}
