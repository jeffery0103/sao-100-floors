// 花瓣（FR-3、FR-28）。沿用本機的花瓣原型，改成跟著團長、可以從任何方向看。
// 保留原型的五點：花瓣留在原地、範圍跟著團長；落櫻斬的縫從玩家眼睛看是一條線；被推開的花瓣堆在縫兩側；
// 縫邊的花瓣順著斬線排列；遠處的花瓣淡進霧裡。
import * as THREE from 'three';
const V3 = THREE.Vector3;
export const DENSITY = { low: 3000, mid: 8000, high: 17000 };

// fog：霧色（THREE.Color，外面每幀更新）；halo：光環位置（THREE.Vector3）
export function createPetals({ fog, halo }) {
  const petalGeo = new THREE.InstancedBufferGeometry();
  petalGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -.5, 0, -.3, -.1, .06, .3, -.1, .06, -.36, .22, .1, .36, .22, .1, -.17, .5, .05, .17, .5, .05, 0, .38, .02], 3));
  petalGeo.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 7, 5, 3, 4, 7, 4, 6, 7]);
  {
    let s = 20261220; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, n = DENSITY.high, a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a.set([rnd(), rnd(), rnd(), rnd()], i * 4); const k = rnd(); b.set([k < .16 ? 1 : k < .74 ? 2 : 0, rnd(), rnd(), rnd()], i * 4); }   // 1 落在地上、2 繞著團長、0 散在庭院
    petalGeo.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); petalGeo.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4));
  }
  const U = { uTime: { value: 0 }, uP: { value: new V3(0, 1.3, 0) }, uD: { value: new V3(1, 0, 0) }, uB: { value: new V3() }, uAng: { value: 0 }, uYaw: { value: 0 }, uOpen: { value: 0 }, uFade: { value: 0 },
    uWidth: { value: .35 }, uFogColor: { value: fog }, uFog: { value: .034 }, uHalo: { value: halo }, uLit: { value: 1 }, uDim: { value: 1 } };
  const petals = new THREE.Mesh(petalGeo, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aA, aB; uniform float uTime, uOpen, uFade, uWidth, uAng, uYaw; uniform vec3 uP, uD, uB; varying vec3 vN, vW; varying float vEdge, vTint;
      mat3 rot(vec3 a) { vec3 s = sin(a), c = cos(a);
        return mat3(c.y*c.z, c.y*s.z, -s.y,  s.x*s.y*c.z-c.x*s.z, s.x*s.y*s.z+c.x*c.z, s.x*c.y,  c.x*s.y*c.z+s.x*s.z, c.x*s.y*s.z-s.x*c.z, c.x*c.y); }
      void main() {
        bool ground = abs(aB.x - 1.) < .5, near = aB.x > 1.5;
        float cy = cos(uYaw), sy = sin(uYaw);
        vec3 box = near ? vec3(7.6, 4.2, 7.) : vec3(20., 4.8, 20.), p = aA.xyz * box;
        vec2 mid = uB.xz + (near ? vec2(sy, cy) * .9 : vec2(0.));
        float t = uTime * (.6 + aB.y * .8);
        if (!ground) { p.x += sin(t * 1.3 + aA.w * 40.) * .22 + uTime * .12; p.z += cos(t * 1.1 + aB.z * 40.) * .2; p.y = mod(p.y - uTime * (.22 + aB.y * .22), box.y); }
        vec2 cell = mod(p.xz - mid + box.xz * .5, box.xz) - box.xz * .5;         // 花瓣留在原地，團長走到哪，範圍就跟到哪
        p.xz = cell + mid; if (ground) p.y = .02 + aA.y * .02;
        float rim = smoothstep(1., .86, max(abs(cell.x) / box.x, abs(cell.y) / box.z) * 2.);

        // 讓縫：斬擊平面通過「斬線」與「玩家的眼睛」，所以玩家看到的是一條線，前後的花瓣不會把縫填滿
        vec3 toB = uP - cameraPosition; float L = length(toB); toB /= L;
        vec3 n = normalize(cross(uD, toB)), rel = p - cameraPosition;
        float k = max(dot(rel, toB) / L, .05), along = dot(rel, uD) / k - dot(uP - cameraPosition, uD), side = dot(rel, n) / k, d = abs(side);
        along /= 2.5;
        float m = smoothstep(0., .32, uOpen * 1.32 - (along * .5 + .5)) * (1. - smoothstep(.85, 1.08, abs(along))) * smoothstep(.12, .3, k) * (1. - smoothstep(1.6, 2., k)) * uFade;
        float w = uWidth * m * (1. - .8 * along * along) + m * aA.w * aA.w * .16, R = uWidth + 1.3;
        float nd = d < R ? w + (R - w) * pow(d / R, 1. + 1.4 * m) : d;            // 被推開的花瓣堆在縫的兩側
        p += n * ((side < 0. ? -1. : 1.) * nd - side) * k;
        if (ground) p.y = .02 + aA.y * .02;
        vEdge = m * (1. - smoothstep(w, w + .34, nd)) * (.45 + .55 * aB.z);

        vec3 ang = ground ? vec3(1.45 + aB.z * .25, 0., aA.w * 6.28) : vec3(aA.w, aB.z, aB.w) * 6.28 + vec3(t * 1.7, t * 1.1, t * .7);
        if (!ground) ang = mix(ang, vec3(.35, aB.z * .6 - .3, 1.5708 - uAng), vEdge);   // 縫邊的花瓣順著斬線排列
        mat3 r = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy) * rot(ang);
        float size = mix(.055, .095, aB.w) * rim * smoothstep(.9, 2.6, distance(p, cameraPosition));
        vec3 wp = p + r * (position * size);
        vN = r * normalize(vec3(position.x * -.5, 0., 1.)); vW = wp; vTint = aB.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uFogColor, uHalo; uniform float uFog, uLit, uDim; varying vec3 vN, vW; varying float vEdge, vTint;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), base = mix(vec3(.42, .22, .30), vec3(.86, .55, .64), vTint);
        float key = abs(dot(n, normalize(vec3(-.45, .8, .5)))) * .55 + .28;
        vec3 toH = uHalo - vW; float hd = length(toH);
        vec3 c = base * key + vec3(.16, .62, .56) * abs(dot(n, toH / hd)) * .9 * uLit / (1. + hd * hd * .8) + vec3(.30, .62, .60) * vEdge * .5;
        c *= uDim; float f = 1. - exp(-pow(distance(vW, cameraPosition) * uFog, 2.));
        gl_FragColor = vec4(mix(c, uFogColor * mix(.4, 1., uDim), clamp(f * 1.6, 0., 1.)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  petals.frustumCulled = false; petals.name = 'petals';
  return { mesh: petals, geo: petalGeo, U };
}
