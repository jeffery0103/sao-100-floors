/**
 * Bare rock for Floor 31 (the mine and the black market tunnel). One texture is projected from three sides, so cliffs do not stretch.
 * The geometry carries `rock` per vertex: x = gravel and earth, y = moss, z = how much silver ore shows.
 */
import * as THREE from 'three';
import { makeCanvas, makeTexture } from '../vegetation/forest.js';
import { mulberry32 } from '../architecture/building-kit.js';

function rockTexture() {
  const size = 512; const rng = mulberry32(31101);
  const canvas = makeCanvas(size); const c = canvas.getContext('2d');
  c.fillStyle = '#85878a'; c.fillRect(0, 0, size, size);
  const wrapped = (x, y, r, draw) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) if (x + dx > -r && x + dx < size + r && y + dy > -r && y + dy < size + r) draw(x + dx, y + dy); };
  for (let i = 0; i < 420; i++) { // stains
    const x = rng() * size; const y = rng() * size; const r = 8 + rng() * 46; const turn = rng() * 0.5 - 0.25;
    c.globalAlpha = 0.09; c.fillStyle = ['#505257', '#b3b4b5', '#746f66', '#5d6268'][Math.floor(rng() * 4)];
    wrapped(x, y, r * 1.5, (px, py) => { c.beginPath(); c.ellipse(px, py, r * 1.4, r * 0.55, turn, 0, 7); c.fill(); });
  }
  for (let i = 0; i < 90; i++) { // facets: a light edge above a dark crack
    let x = rng() * size; let y = rng() * size; const down = rng() < 0.4;
    const path = [[x, y]];
    for (let k = 0; k < 5; k++) { x += down ? (rng() - 0.5) * 20 : 12 + rng() * 26; y += down ? 12 + rng() * 24 : (rng() - 0.5) * 18; path.push([x, y]); }
    for (const [shift, colour, width, alpha] of [[-2.5, '#d4d5d5', 2.5, 0.28], [0, '#25272a', 1 + rng() * 2.4, 0.62]]) {
      c.globalAlpha = alpha; c.strokeStyle = colour; c.lineWidth = width;
      wrapped(path[0][0], path[0][1], 200, (px, py) => { c.beginPath(); path.forEach(([u, v], k) => (k ? c.lineTo(u - path[0][0] + px, v - path[0][1] + py + shift) : c.moveTo(px, py + shift))); c.stroke(); });
    }
  }
  for (let i = 0; i < 4200; i++) { c.globalAlpha = 0.24; c.fillStyle = rng() < 0.5 ? '#3a3c3f' : '#c9cacb'; c.fillRect(rng() * size, rng() * size, 1 + rng() * 2, 1 + rng() * 2); }
  c.globalAlpha = 1;
  return makeTexture(canvas, THREE.SRGBColorSpace, true);
}

/** `ore`: brightness of the silver veins. */
export function createRockMaterial({ ore = 1, colour = 0xffffff } = {}) {
  const material = new THREE.MeshStandardMaterial({ map: rockTexture(), color: colour, roughness: 0.92, metalness: 0, flatShading: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec3 rock;\nvarying vec3 vRock;\nvarying vec3 vRockAt;\nvarying vec3 vRockUp;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRock = rock; vRockAt = position; vRockUp = normal;');
    shader.fragmentShader = `varying vec3 vRock;\nvarying vec3 vRockAt;\nvarying vec3 vRockUp;
      float rockSpot(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float rockLump(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(rockSpot(i), rockSpot(i + vec2(1.0, 0.0)), f.x), mix(rockSpot(i + vec2(0.0, 1.0)), rockSpot(i + 1.0), f.x), f.y); }
      ${shader.fragmentShader}`
      .replace('#include <map_fragment>', `
        vec3 side = pow(abs(normalize(vRockUp)), vec3(4.0)); side /= side.x + side.y + side.z;
        vec3 q = vRockAt * 0.19;
        vec3 tone = texture2D(map, q.zy).rgb * side.x + texture2D(map, q.xz).rgb * side.y + texture2D(map, q.xy).rgb * side.z;
        vec3 q2 = vRockAt * 0.053 + 0.4;
        vec3 wideTone = texture2D(map, q2.zy).rgb * side.x + texture2D(map, q2.xz).rgb * side.y + texture2D(map, q2.xy).rgb * side.z;
        float grit = tone.g;
        vec3 stone = tone * (0.45 + wideTone.g * 2.0) * vec3(0.93, 0.93, 0.94);
        float flatness = smoothstep(0.72, 0.93, abs(vRockUp.y));
        float broad = rockLump(vRockAt.xz * 0.35);
        vec3 gravel = mix(vec3(0.115, 0.095, 0.075), vec3(0.19, 0.17, 0.148), broad) * (0.45 + grit * 2.4);
        stone = mix(stone, gravel, vRock.x * flatness * smoothstep(0.1, 0.4, broad + vRock.x * 0.5));
        vec3 moss = mix(vec3(0.05, 0.075, 0.03), vec3(0.10, 0.12, 0.045), rockLump(vRockAt.xz * 1.7)) * (0.5 + grit * 2.2);
        stone = mix(stone, moss, vRock.y * smoothstep(0.35, 0.62, broad * 0.6 + flatness * 0.45));
        vec2 v = vec2(vRockAt.x + vRockAt.z * 0.8, vRockAt.y * 1.3 + vRockAt.z * 0.35);
        float seam = abs(rockLump(v * 0.42) + rockLump(v * 1.1) * 0.5 + rockLump(v * 3.1) * 0.2 - 0.85);
        float vein = smoothstep(0.2, 0.03, seam + (rockLump(v * 6.0) - 0.5) * 0.16) * smoothstep(0.52, 0.68, rockLump(v * 0.16 + 4.0)) * vRock.z * (1.0 - flatness);
        float glint = vein * (0.35 + 0.65 * smoothstep(0.35, 0.75, rockLump(v * 11.0)));
        diffuseColor.rgb *= mix(stone, vec3(0.60, 0.65, 0.70), glint);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.28, glint);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = glint * 0.55;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(vViewPosition); vec3 sy = dFdy(vViewPosition); vec3 r1 = cross(sy, normal); vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1); vec2 slope = vec2(dFdx(grit), dFdy(grit)) * 0.16 * (1.0 - 0.8 * flatness) * smoothstep(70.0, 12.0, length(vViewPosition));
          normal = normalize(abs(det) * normal - sign(det) * (slope.x * r1 + slope.y * r2)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(0.30, 0.46, 0.62) * glint * ${(0.07 * ore).toFixed(3)};`);
  };
  material.customProgramCacheKey = () => `floor31-rock-${ore}`;
  return material;
}
