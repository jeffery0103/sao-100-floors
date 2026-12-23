import * as THREE from 'three';

const SNOW_SIZE = 96;
const FOG_SIZE = 80;
const snowPixels = {};
let fogPixels;

function paintIceSegment(mask, x1, y1, x2, y2, width, opacity) {
  const halfWidth = width / 2;
  const padding = halfWidth + 1.5;
  const xMin = Math.max(0, Math.floor(Math.min(x1, x2) - padding));
  const yMin = Math.max(0, Math.floor(Math.min(y1, y2) - padding));
  const xMax = Math.min(SNOW_SIZE - 1, Math.ceil(Math.max(x1, x2) + padding));
  const yMax = Math.min(SNOW_SIZE - 1, Math.ceil(Math.max(y1, y2) + padding));
  const dx = x2 - x1;
  const dy = y2 - y1;
  const squareLength = dx * dx + dy * dy;
  for (let y = yMin; y <= yMax; y++) {
    for (let x = xMin; x <= xMax; x++) {
      const t = THREE.MathUtils.clamp(((x - x1) * dx + (y - y1) * dy) / squareLength, 0, 1);
      const distance = Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
      const alpha = THREE.MathUtils.clamp(halfWidth + 0.85 - distance, 0, 1) * opacity;
      const pixel = y * SNOW_SIZE + x;
      mask[pixel] = Math.max(alpha, mask[pixel]);
    }
  }
}

function iceCrystal(plated, fine = false) {
  const mask = new Float32Array(SNOW_SIZE * SNOW_SIZE);
  const center = (SNOW_SIZE - 1) / 2;
  const radius = fine ? 34 : plated ? 39 : 42;
  const branches = fine ? (plated ? [[0.62, 7]] : [[0.5, 8]]) : plated ? [[0.45, 12], [0.72, 9]] : [[0.35, 15], [0.57, 12], [0.77, 8]];
  const armWidth = fine ? 2.2 : 3.05;
  for (let arm = 0; arm < 6; arm++) {
    const angle = arm * Math.PI / 3;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    paintIceSegment(mask, center, center, center + radius * ux, center + radius * uy, armWidth, 1);
    for (const [along, length] of branches) {
      const x = center + radius * along * ux;
      const y = center + radius * along * uy;
      for (const side of [-1, 1]) {
        const branch = angle + side * Math.PI / 3;
        const bx = x + length * Math.cos(branch);
        const by = y + length * Math.sin(branch);
        paintIceSegment(mask, x, y, bx, by, fine ? 1.8 : plated ? 3.2 : 2.3, 0.96);
        if (!fine && !plated && along === 0.35) {
          paintIceSegment(mask, (x + bx) / 2, (y + by) / 2, (x + bx) / 2 + ux * 5, (y + by) / 2 + uy * 5, 1.6, 0.8);
        }
      }
    }
    const hexagon = fine ? (plated ? 8 : 5) : plated ? 14 : 9;
    const nextArm = angle + Math.PI / 3;
    paintIceSegment(mask, center + ux * hexagon, center + uy * hexagon, center + Math.cos(nextArm) * hexagon, center + Math.sin(nextArm) * hexagon, 2.1, 0.86);
  }
  return mask;
}

function blurIce(mask) {
  const weights = [1, 4, 7, 10, 12, 10, 7, 4, 1];
  const horizontal = new Float32Array(mask.length);
  const blurred = new Float32Array(mask.length);
  for (let y = 4; y < SNOW_SIZE - 4; y++) {
    for (let x = 4; x < SNOW_SIZE - 4; x++) {
      let total = 0;
      for (let offset = -4; offset <= 4; offset++) total += mask[y * SNOW_SIZE + x + offset] * weights[4 + offset];
      horizontal[y * SNOW_SIZE + x] = total / 56;
    }
  }
  for (let y = 4; y < SNOW_SIZE - 4; y++) {
    for (let x = 4; x < SNOW_SIZE - 4; x++) {
      let total = 0;
      for (let offset = -4; offset <= 4; offset++) total += horizontal[(y + offset) * SNOW_SIZE + x] * weights[4 + offset];
      blurred[y * SNOW_SIZE + x] = Math.min(total / 44, 1);
    }
  }
  return blurred;
}

// `style` 'crystal' (the default) draws fern and plate dendrites; 'fine' draws small, thin six-armed crystals at a lower contrast.
export function makeSnowTexture(style = 'crystal') {
  if (!snowPixels[style]) {
    const fine = style === 'fine';
    const strength = fine ? 0.72 : 1;
    const fern = iceCrystal(false, fine);
    const plate = iceCrystal(true, fine);
    const fernSoft = blurIce(fern);
    const plateSoft = blurIce(plate);
    const pixels = snowPixels[style] = new Uint8Array(SNOW_SIZE * SNOW_SIZE * 4);
    for (let pixel = 0; pixel < fern.length; pixel++) {
      pixels[4 * pixel] = Math.round(255 * strength * fern[pixel]);
      pixels[4 * pixel + 1] = Math.round(255 * strength * fernSoft[pixel]);
      pixels[4 * pixel + 2] = Math.round(255 * strength * plate[pixel]);
      pixels[4 * pixel + 3] = Math.round(255 * strength * plateSoft[pixel]);
    }
  }
  const texture = new THREE.DataTexture(snowPixels[style], SNOW_SIZE, SNOW_SIZE);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function valueNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = THREE.MathUtils.smoothstep(x - ix, 0, 1);
  const v = THREE.MathUtils.smoothstep(y - iy, 0, 1);
  const noise = (nx, ny) => {
    let hash = Math.imul(nx + 79, 73856093) ^ Math.imul(ny + 41, 19349663);
    hash = Math.imul(hash ^ (hash >>> 16), 1597334677);
    return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
  };
  const rowA = THREE.MathUtils.lerp(noise(ix, iy), noise(ix + 1, iy), u);
  const rowB = THREE.MathUtils.lerp(noise(ix, iy + 1), noise(ix + 1, iy + 1), u);
  return THREE.MathUtils.lerp(rowA, rowB, v);
}

export function makeFogTexture() {
  if (!fogPixels) {
    fogPixels = new Uint8Array(FOG_SIZE * FOG_SIZE);
    for (let y = 0; y < FOG_SIZE; y++) {
      for (let x = 0; x < FOG_SIZE; x++) {
        const u = (x + 0.5) / FOG_SIZE * 2 - 1;
        const v = (y + 0.5) / FOG_SIZE * 2 - 1;
        const wisp = v - 0.18 * Math.sin(u * 4);
        const envelope = 1 - THREE.MathUtils.smoothstep(Math.hypot(u, wisp * 1.22), 0.09, 0.95);
        const noise = valueNoise(3 * u, 3.8 * v) * 0.68 + valueNoise(7 * u, 10 * v) * 0.32;
        fogPixels[y * FOG_SIZE + x] = Math.round(255 * envelope * noise);
      }
    }
  }
  const texture = new THREE.DataTexture(fogPixels, FOG_SIZE, FOG_SIZE, THREE.RedFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export const particleVertex = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 weatherCenter;
  attribute vec4 weatherShape;
  attribute vec4 weatherStyle;
  uniform vec2 viewportScale;
  varying vec2 vShape;
  varying vec4 vStyle;

  void main() {
    vec2 corner = position.xy * weatherShape.xy;
    vec2 rotated = vec2(
      weatherShape.z * corner.x - weatherShape.w * corner.y,
      weatherShape.w * corner.x + weatherShape.z * corner.y
    );
    vShape = position.xy;
    vStyle = weatherStyle;
    gl_Position = projectionMatrix * vec4(weatherCenter, 1.0);
    gl_Position.xy += rotated * viewportScale * gl_Position.w;
    #include <logdepthbuf_vertex>
  }
`;

export const particleFragment = `
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D artwork;
  uniform int weatherMode;
  uniform float daylight;
  varying vec2 vShape;
  varying vec4 vStyle;

  void main() {
    #include <logdepthbuf_fragment>
    float alpha;
    vec3 tint;
    if (weatherMode == 0) {
      vec4 ice = texture2D(artwork, vShape * 0.5 + 0.5);
      vec2 crystal = mix(ice.rg, ice.ba, vStyle.z);
      float silhouette = mix(crystal.x, crystal.y, vStyle.y);
      float distant = pow(max(1.0 - dot(vShape, vShape), 0.0), 1.8) * 0.88;
      alpha = mix(silhouette, distant, vStyle.w);
      tint = mix(vec3(0.43, 0.47, 0.54), vec3(0.96, 0.98, 1.0), daylight);
    } else if (weatherMode == 1) {
      float trail = smoothstep(-1.0, 0.38, vShape.y) * (1.0 - smoothstep(0.71, 1.0, vShape.y));
      float sheath = exp(-2.95 * vShape.x * vShape.x) * (1.0 - smoothstep(0.69, 1.0, abs(vShape.x)));
      vec2 shine = vShape - vec2(-0.16, 0.68);
      float highlight = exp(-dot(shine * shine, vec2(11.0, 20.0)));
      alpha = sheath * trail * 0.77 + highlight * 0.22;
      tint = mix(vec3(0.35, 0.44, 0.57), vec3(0.75, 0.85, 0.94), daylight);
    } else {
      alpha = texture2D(artwork, vShape * 0.5 + 0.5).r;
      tint = mix(vec3(0.18, 0.22, 0.30), vec3(0.75, 0.79, 0.82), daylight);
    }
    gl_FragColor = vec4(tint, alpha * vStyle.x);
    #include <colorspace_fragment>
  }
`;

export const lensVertex = `
  attribute vec3 weatherCenter;
  attribute vec4 weatherShape;
  attribute vec4 weatherStyle;
  uniform vec2 viewportScale;
  varying vec2 vShape;
  varying float vOpacity;

  void main() {
    vShape = position.xy;
    vOpacity = weatherStyle.x;
    vec2 corner = position.xy * weatherShape.xy;
    vec2 rotated = vec2(
      weatherShape.z * corner.x - weatherShape.w * corner.y,
      weatherShape.w * corner.x + weatherShape.z * corner.y
    );
    gl_Position = vec4(weatherCenter.xy + rotated * viewportScale, 0.0, 1.0);
  }
`;

export const lensFragment = `
  uniform float daylight;
  varying vec2 vShape;
  varying float vOpacity;

  void main() {
    vec2 drop = vec2(vShape.x * (1.15 - 0.20 * vShape.y), vShape.y * 1.10);
    float radius = length(drop);
    float edge = smoothstep(0.62, 0.88, radius) * (1.0 - smoothstep(0.88, 1.0, radius));
    float glint = edge * smoothstep(0.20, 0.93, dot(drop, vec2(-0.47, 0.88)));
    vec2 shine = drop - vec2(-0.23, 0.49);
    glint += exp(-dot(shine * shine, vec2(90.0, 32.0))) * 0.65;
    float shade = edge * smoothstep(0.07, 0.85, dot(drop, vec2(0.37, -0.93)));
    float meniscus = (1.0 - smoothstep(0.0, 0.94, radius)) * 0.13;
    vec3 tint = mix(vec3(0.045, 0.078, 0.12), vec3(0.75, 0.85, 0.98), clamp(0.2 + glint, 0.0, 1.0));
    gl_FragColor = vec4(tint * (0.62 + 0.38 * daylight), (glint * 0.63 + shade * 0.49 + meniscus) * vOpacity);
    #include <colorspace_fragment>
  }
`;
