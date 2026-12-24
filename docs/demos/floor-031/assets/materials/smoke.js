/**
 * Chimney smoke for Floor 31: soft puffs that leave the chimney, billow, drift with the wind and thin out.
 * All chimneys share one draw call (instanced quads that face the camera); the motion runs in the vertex shader.
 */
import * as THREE from 'three';
import { mulberry32 } from '../architecture/building-kit.js';

const PUFFS = 18;          // per chimney
const LIFE = 11;           // seconds from the chimney to nothing
const RISE = 5.6;          // metres climbed in that time
const WIND = new THREE.Vector2(0.94, 0.34);   // one wind for the whole floor
const NOISE = 128;

// Tileable cloud noise, one channel.
function noiseTexture() {
  const rng = mulberry32(31060);
  const data = new Uint8Array(NOISE * NOISE);
  const sum = new Float32Array(NOISE * NOISE);
  const ease = (t) => t * t * (3 - 2 * t);
  let weight = 0.5;
  for (let cells = 4; cells <= 64; cells *= 2, weight *= 0.55) {
    const grid = Float32Array.from({ length: cells * cells }, () => rng());
    const at = (i, j) => grid[(j % cells) * cells + (i % cells)];
    for (let y = 0; y < NOISE; y++) for (let x = 0; x < NOISE; x++) {
      const u = (x / NOISE) * cells; const v = (y / NOISE) * cells;
      const i = Math.floor(u); const j = Math.floor(v); const a = ease(u - i); const b = ease(v - j);
      sum[y * NOISE + x] += weight * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
    }
  }
  let low = Infinity; let high = -Infinity;
  for (const value of sum) { low = Math.min(low, value); high = Math.max(high, value); }
  for (let i = 0; i < sum.length; i++) data[i] = (255 * (sum[i] - low)) / (high - low);
  const texture = new THREE.DataTexture(data, NOISE, NOISE, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */`
  attribute vec3 mouth;
  attribute vec4 dice;      // phase in the life of the plume, two seeds, strength of this chimney
  attribute float soot;
  uniform float time;
  uniform vec2 wind;
  varying vec2 vUv;
  varying vec2 vTurned;
  varying vec2 vSeed;
  varying float vAge;
  varying float vAlpha;
  varying float vSoot;
  #include <fog_pars_vertex>

  void main() {
    float age = fract(time / ${LIFE.toFixed(1)} + dice.x);
    float gust = 0.8 + 0.3 * sin(time * 0.23 + mouth.x * 0.05) + 0.14 * sin(time * 0.61 + mouth.z * 0.09);
    // Quick and upright out of the pot, then the wind takes over.
    vec3 centre = mouth;
    centre.y += ${RISE.toFixed(1)} * pow(age, 0.72) * (0.85 + 0.3 * dice.w);
    centre.xz += wind * gust * 4.6 * pow(age, 1.5);
    float sway = age * (0.2 + 0.55 * age);
    centre.x += sin(time * 0.7 + age * 7.0 + mouth.z) * sway * 0.5 + (dice.y - 0.5) * sway * 1.3;
    centre.z += cos(time * 0.55 + age * 6.0 + mouth.x) * sway * 0.5 + (dice.z - 0.5) * sway * 1.3;
    float size = (0.24 + 1.45 * pow(age, 0.8)) * (0.8 + 0.4 * dice.y);

    float turn = (dice.z - 0.5) * 6.28 + (dice.y - 0.5) * age * 2.4;
    vec2 corner = position.xy * 2.0;
    vUv = corner;
    vTurned = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * corner;
    vSeed = dice.yz * 7.0;
    vAge = age;
    vSoot = soot;

    vec4 mvPosition = viewMatrix * vec4(centre, 1.0);
    mvPosition.xy += corner * size;
    float near = smoothstep(0.6, 3.0, -mvPosition.z);       // never a grey sheet right in front of the camera
    vAlpha = smoothstep(-0.004, 0.02, age) * pow(1.0 - age, 1.15) * (0.7 + 0.3 * dice.w) * near;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const fragmentShader = /* glsl */`
  uniform sampler2D noise;
  uniform vec3 lit;
  uniform vec3 shade;
  uniform vec2 lightSide;   // direction of the sun on the screen
  uniform float strength;
  varying vec2 vUv;
  varying vec2 vTurned;
  varying vec2 vSeed;
  varying float vAge;
  varying float vAlpha;
  varying float vSoot;
  #include <common>
  #include <fog_pars_fragment>

  float cloud(vec2 p) {
    float big = texture2D(noise, p * 0.17 + vSeed).r;
    float small = texture2D(noise, p * 0.43 - vSeed.yx + vec2(0.0, vAge * 0.22)).r;
    return big * 0.62 + small * 0.38;
  }

  void main() {
    float r = length(vUv);
    if (r > 1.0) discard;
    float n = cloud(vTurned);
    // Ragged edge: the noise eats into the round puff, more so as it ages.
    float body = 1.0 - r + (n - 0.5) * (0.9 + 0.7 * vAge);
    float alpha = smoothstep(0.05 + 0.14 * vAge, 0.62 + 0.3 * vAge, body) * smoothstep(1.0, 0.72, r) * vAlpha * strength;
    if (alpha < 0.004) discard;
    float light = clamp(0.5 + dot(vUv, lightSide) * 0.36 + (n - 0.5) * 1.3, 0.0, 1.0);
    vec3 colour = mix(shade, lit, light);
    colour *= mix(1.0, 0.36 + 0.5 * vAge, vSoot);             // coal smoke leaves the pot dark
    gl_FragColor = vec4(colour, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/**
 * `mouths`: [{ position, soot }], the tops of the smoking chimneys; soot 0 = wood smoke, 1 = black coal smoke.
 * Returns { mesh, update(camera, dt), setWeather(preset) }. The mesh owns its texture, material and geometry.
 */
export function createSmoke(mouths) {
  const rng = mulberry32(31061);
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(quad.index);
  geometry.setAttribute('position', quad.attributes.position);
  const count = mouths.length * PUFFS;
  const place = new Float32Array(count * 3); const dice = new Float32Array(count * 4); const soot = new Float32Array(count);
  mouths.forEach((mouth, i) => {
    const start = rng(); const strength = rng();
    for (let k = 0; k < PUFFS; k++) {
      const n = i * PUFFS + k;
      mouth.position.toArray(place, n * 3);
      dice.set([start + (k + rng() * 0.5) / PUFFS, rng(), rng(), strength], n * 4);
      soot[n] = mouth.soot;
    }
  });
  geometry.setAttribute('mouth', new THREE.InstancedBufferAttribute(place, 3));
  geometry.setAttribute('dice', new THREE.InstancedBufferAttribute(dice, 4));
  geometry.setAttribute('soot', new THREE.InstancedBufferAttribute(soot, 1));
  geometry.instanceCount = count;

  const texture = noiseTexture();
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    time: { value: 40 }, wind: { value: WIND }, noise: { value: texture }, strength: { value: 0.6 },
    lit: { value: new THREE.Color() }, shade: { value: new THREE.Color() }, lightSide: { value: new THREE.Vector2() },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true });
  material.name = 'chimney_smoke';
  material.map = texture;      // so that the scene's clean-up finds it
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'house_smoke';
  mesh.frustumCulled = false;  // the shader moves the puffs
  mesh.renderOrder = 2;

  const sun = new THREE.Vector3(0, 1, 0); const seen = new THREE.Vector3();
  return {
    mesh,
    update(camera, dt) {
      uniforms.time.value += dt;
      seen.copy(sun).transformDirection(camera.matrixWorldInverse);
      uniforms.lightSide.value.set(seen.x, seen.y);
    },
    setWeather({ hemiSky, hemiIntensity, sunColor, sunIntensity, sunPos, mistOpacity }) {
      const sky = new THREE.Color(hemiSky).multiplyScalar(hemiIntensity);
      uniforms.shade.value.copy(sky).multiplyScalar(0.17);
      uniforms.lit.value.copy(sky).multiplyScalar(0.34).add(new THREE.Color(sunColor).multiplyScalar(sunIntensity * 0.2));
      uniforms.strength.value = 0.8 + mistOpacity * 0.2;   // heavier in thick weather
      sun.set(...sunPos).normalize();
    },
  };
}
