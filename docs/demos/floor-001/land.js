// Hills, woods and paving detail around the town.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, abs, PI } = Math;
const smooth = THREE.MathUtils.smoothstep;
function hash(x, y) { const s = sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  let u = x - i, v = y - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
function ridges(x, z) {
  let sum = 0, size = .56, f = 1;
  for (let i = 0; i < 5; i++) {
    sum += size * (1 - abs(2 * noise(x * f + 11.3 * i, z * f - 7.1 * i) - 1)) ** 1.6;
    f *= 2.07; size *= .5;
  }
  return sum;
}

// Woods in clumps outside the walls. Keep the road, the tower and the palace open.
export function plantWoods(plant, height) {
  for (let i = 0; i < 1500; i++) {
    const x = (hash(i, 3) - .5) * 268, z = -88 + hash(i, 9) * 266;
    const side = abs(x);
    if (z < 34 ? side < 42 : side < 34 + 14 * noise(z * .06, x > 0 ? 3 : 8)) continue;
    if (Math.hypot(x, z - 122) < 34 || (z < -60 && side < 52)) continue;
    if (noise(x * .036 + 5, z * .036) < .52) continue;
    plant(hash(i, 5) < .17 ? 'cypress' : 'oak', x, height(x, z) - .1, z, 1.35 + hash(i, 7) * .85);
  }
}

// One welded mesh. Displacing an unwelded solid tears every edge open.
export function boulderGeometry(seed) {
  let geo = new THREE.IcosahedronGeometry(1, 5);
  geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
  geo = mergeVertices(geo, 1e-4);
  const p = geo.attributes.position, v = new THREE.Vector3(), uv = [];
  const cuts = Array.from({ length: 9 }, (_, i) => ({
    n: new THREE.Vector3(hash(seed, i) - .5, hash(seed, i + 20) * .9 - .25, hash(seed, i + 40) - .5).normalize(), d: .62 + .24 * hash(seed, i + 60) }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Shave flat cleavage planes, then roughen them a little.
    for (const { n, d } of cuts) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over * .92); }
    v.multiplyScalar(1 + .07 * (noise(v.x * 4 + seed, v.y * 4 + v.z * 3) - .5));
    p.setXYZ(i, v.x * 1.3, v.y * .86, v.z * 1.05);
    uv.push(v.x * .6 + v.y * .25, v.z * .6 + v.y * .35);
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return toCreasedNormals(geo, .42);
}

// Moss, or snow in winter, settles on faces that look up.
export function mossy(mat, snow) {
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 mossUp;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nmossUp=vec3(mat3(modelMatrix)*normal);');
    shader.fragmentShader = 'varying vec3 mossUp;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float moss=smoothstep(.42,.86,normalize(mossUp).y+.5*(diffuseColor.g-.32));
      diffuseColor.rgb=mix(diffuseColor.rgb,${snow ? 'vec3(.74,.80,.88),smoothstep(.2,.7,moss)' : 'vec3(.085,.135,.030)*(.7+diffuseColor.g),moss*.8'});`);
  };
  return mat;
}

export const turfNoise = `
  float turfHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float turfNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(turfHash(i),turfHash(i+vec2(1.,0.)),f.x),mix(turfHash(i+vec2(0.,1.)),turfHash(i+vec2(1.)),f.x),f.y);}
`;

// Lay snow on the upward faces of roofs, sills and wall tops above head height.
const capped = new WeakSet();
export function capSnow(root) {
  root.traverse(node => {
    if (!node.isMesh || node.isSkinnedMesh || node.isInstancedMesh) return;
    for (const mat of [node.material].flat()) {
      if (!mat.isMeshStandardMaterial || mat.alphaTest || mat.transparent || capped.has(mat)) continue;
      capped.add(mat);
      const before = mat.onBeforeCompile, key = mat.customProgramCacheKey.call(mat);
      mat.customProgramCacheKey = () => key + 'snow';
      mat.onBeforeCompile = (shader, renderer) => {
        before.call(mat, shader, renderer);
        shader.vertexShader = 'varying vec3 capAt, capUp;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          capAt=(modelMatrix*vec4(transformed,1.)).xyz; capUp=mat3(modelMatrix)*normal;`);
        shader.fragmentShader = 'varying vec3 capAt, capUp;\n' + turfNoise.replaceAll('turf', 'cap') + shader.fragmentShader
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float drift=capNoise(capAt.xz*.55+capAt.y*vec2(.41,-.33))*.6+capNoise(capAt.xz*2.3+capAt.y*vec2(1.7,1.1))*.4;
          float cap=smoothstep(.34,.60,normalize(capUp).y*.86+(drift-.5)*.62)*smoothstep(2.5,3.1,capAt.y);
          // The great hall is indoors.
          cap*=1.-step(capAt.z,-34.)*step(-73.,capAt.z)*step(capAt.y,17.)*step(abs(capAt.x),17.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.80,.88)*(.88+.16*drift),cap);
          roughnessFactor=mix(roughnessFactor,.9,cap);`)
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-cap;');
      };
      mat.needsUpdate = true;
    }
  });
}

// The colour of the meadow at a place in the plan. Ground, blades and foothills share it.
export const meadowTone = turfNoise + `
  vec3 meadowTone(vec2 at){
    float broad=turfNoise(at*.045), patchy=turfNoise(at*.13+broad*3.), fine=turfNoise(at*.55+9.);
    vec3 c=mix(vec3(.052,.098,.022),vec3(.098,.140,.030),patchy);
    c=mix(c,vec3(.175,.165,.050),smoothstep(.55,.86,broad*.65+patchy*.35)*.75);
    return c*(.82+.36*fine);
  }
`;
export function meadowGround(mat, snow) {
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 turf;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nturf=position;');
    shader.fragmentShader = 'varying vec3 turf;\n' + meadowTone + shader.fragmentShader.replace('#include <map_fragment>', snow ? `#include <map_fragment>
      // Blue hollows and wind-packed crests.
      float dune=turfNoise(turf.xz*vec2(.16,.31))*.6+turfNoise(turf.xz*vec2(.62,1.05)+4.)*.4;
      diffuseColor.rgb*=mix(vec3(.80,.87,.97),vec3(1.05,1.03,1.),smoothstep(.25,.75,dune));` : `
      float grain=dot(texture2D(map,vMapUv).rgb,vec3(.3,.6,.1))/.07;
      float bare=smoothstep(.72,.86,turfNoise(turf.xz*.23)*.62+turfNoise(turf.xz*.9)*.38);
      diffuseColor.rgb=mix(meadowTone(turf.xz),vec3(.145,.100,.056),bare*.7)*(.34+.34*clamp(grain,.3,1.8))*(.7+.6*turfNoise(turf.xz*vec2(7.,5.)));`)
      .replace('#include <normal_fragment_maps>', snow ? `#include <normal_fragment_maps>
      {
        vec2 e=vec2(.12,0.);
        #define DRIFT(q) (turfNoise((q)*vec2(.55,1.1))*.22+turfNoise((q)*vec2(2.1,3.4))*.035)
        float h=DRIFT(turf.xz);
        vec3 tilt=vec3(h-DRIFT(turf.xz+e.xy),0.,h-DRIFT(turf.xz+e.yx))/e.x;
        normal=normalize(normal+(viewMatrix*vec4(tilt,0.)).xyz*(1.-smoothstep(25.,90.,vViewPosition.z)));
      }` : '#include <normal_fragment_maps>');
  };
}

// A ring of lit hills. It starts below the meadow and clears the palace.
function hillHeight(x, z, r) {
  const low = smooth(r, 176, 262), high = smooth(r, 235, 345), n = ridges(x * .0125, z * .0125);
  // Gullies run down the upper slopes.
  const cut = 1 - abs(2 * noise(x * .055 + 40, z * .055) - 1);
  return -.3 + low * (3 + 17 * n) + high * (74 * n ** 1.7 - 6 - 9 * cut * n);
}
export function buildHills(snow) {
  const sides = 360, rings = 38, position = [], index = [];
  for (let j = 0; j <= rings; j++) {
    const r = 138 + 247 * (j / rings) ** 1.05;
    for (let i = 0; i <= sides; i++) {
      const a = (i % sides) / sides * 2 * PI, x = r * sin(a), z = 46 + r * cos(a);
      position.push(x, hillHeight(x, z, r), z);
      if (i && j) {
        const k = j * (sides + 1) + i, d = k - sides - 1;
        index.push(d - 1, k - 1, d, d, k - 1, k);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 hillAt, hillUp;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nhillAt=position; hillUp=normal;');
    shader.fragmentShader = 'varying vec3 hillAt, hillUp;\n' + meadowTone + `
      // Crag relief in metres: tilted beds broken by gullies.
      float crag(vec3 p){
        float bend=turfNoise(p.xz*.03)*9.;
        float bed=turfNoise(vec2(p.y*.42+bend,dot(p.xz,vec2(.021,.017))));
        float split=abs(turfNoise(p.xz*.11+p.y*.03)*2.-1.);
        return bed*1.5+split*2.2+turfNoise(p.xz*.36+p.y*.2)*.8;
      }
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 lie=normalize(hillUp);
        float broad=turfNoise(hillAt.xz*.02), mottle=turfNoise(hillAt.xz*.17), rough=crag(hillAt);
        float bare=smoothstep(.30,.62,1.-lie.y+.10*(rough-2.2)+.0085*(hillAt.y-26.)+.25*(broad-.5));
        float crowns=turfNoise(hillAt.xz*.42)*.6+turfNoise(hillAt.xz*.95)*.4;
        float woods=smoothstep(.36,.52,broad*.6+mottle*.4+.004*hillAt.y)*smoothstep(-.1,3.,hillAt.y);
        vec3 turfed=${snow ? 'vec3(.66,.73,.82)*(.9+.2*mottle)' : 'meadowTone(hillAt.xz)'};
        vec3 canopy=mix(vec3(.018,.040,.014),vec3(.075,.118,.030),smoothstep(.25,.75,crowns));
        ${snow ? 'canopy=mix(canopy*vec3(1.1,1.15,1.5),vec3(.52,.60,.70),smoothstep(.42,.68,crowns));' : ''}
        vec3 stone=mix(vec3(.150,.140,.128),vec3(.40,.375,.335),smoothstep(1.1,3.5,rough));
        diffuseColor.rgb=mix(mix(turfed,canopy,woods),stone,bare);
        // Snow keeps to the high ledges, and in winter to every ledge.
        float ledge=smoothstep(${snow ? '-6.,14.' : '52.,74.'},hillAt.y+10.*(mottle-.5))*smoothstep(.42,.72,lie.y+.14*(rough-2.2));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.81,.88),ledge*bare);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 e=vec2(.9,0.);
          float h=crag(hillAt)*bare+crowns*1.7*woods*(1.-bare);
          #define KNOLL(q) (crag(q)*bare+(turfNoise((q).xz*.42)*.6+turfNoise((q).xz*.95)*.4)*1.7*woods*(1.-bare))
          vec3 tilt=vec3(h-KNOLL(hillAt+e.xyy),(h-KNOLL(hillAt+e.yxy))*bare,h-KNOLL(hillAt+e.yyx))/e.x;
          normal=normalize(normal+.62*(viewMatrix*vec4(tilt,0.)).xyz);
        }`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Hills';
  return mesh;
}

// A ragged tree line where the plain meets the hills.
export function hillWoods(snow) {
  const spots = [[], []];
  for (let i = 0; i < 5200; i++) {
    const a = hash(i, 21) * 2 * PI, r = 146 + 108 * hash(i, 33) ** .8, x = r * sin(a), z = 46 + r * cos(a);
    if (noise(x * .03 + 17, z * .03) < .50 + .10 * hash(i, 4)) continue;
    const pine = noise(x * .02, z * .02 + 70) + .25 * (hash(i, 8) - .5) > .5 ? 1 : 0;
    spots[pine].push([x, hillHeight(x, z, r), z, .8 + .6 * hash(i, 12), hash(i, 13)]);
  }
  const lump = new THREE.IcosahedronGeometry(1, 0), p = lump.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .34 * (noise(x * 2.3 + 5, z * 2.3 + y * 1.7) - .5);
    p.setXYZ(i, x * k * 2.9, (y * .95 + .9) * k * 2.9, z * k * 2.9);
  }
  lump.deleteAttribute('uv'); lump.computeVertexNormals();
  const tiers = [0, 1, 2].map(k => new THREE.ConeGeometry(2.1 - .55 * k, 4.4 - .5 * k, 5, 1, true).rotateY(k).translate(0, 2.7 + 2.3 * k, 0));
  const pine = mergeGeometries(tiers); pine.deleteAttribute('uv');
  const group = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  [lump, pine].forEach((geo, kind) => {
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 firUp;varying float firTall;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfirUp=normal; firTall=position.y;');
      shader.fragmentShader = 'varying vec3 firUp;varying float firTall;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb*=.5+.5*smoothstep(0.,6.,firTall);
        ${snow ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.73,.82),smoothstep(.12,.55,normalize(firUp).y));' : ''}`);
    };
    const mesh = new THREE.InstancedMesh(geo, mat, spots[kind].length);
    spots[kind].forEach(([x, y, z, s, t], i) => {
      m.compose(new THREE.Vector3(x, y - .5, z), q.setFromAxisAngle(up, t * 6.28), new THREE.Vector3(s, s * (.85 + .4 * t), s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, kind ? c.setRGB(.030 + .02 * t, .070 + .03 * t, .032) : c.setRGB(.060 + .05 * t, .105 + .04 * t, .022));
    });
    mesh.computeBoundingSphere();
    mesh.name = kind ? 'Hill pines' : 'Hill oaks';
    group.add(mesh);
  });
  return group;
}

// Collapse the vertices of a dense scan that share a small cell, a facing and a patch
// of the texture. Attributes stay as they are, so every copy of the prop benefits.
const thinned = new WeakMap();
export function thin(root, cells) {
  const p = new THREE.Vector3(), n = new THREE.Vector3(), size = new THREE.Vector3();
  root.traverse(node => {
    const geo = node.geometry, index = geo?.index;
    if (!node.isMesh || !index || index.count < 60000) return;
    if (!thinned.has(geo)) {
      const { position, normal, uv } = geo.attributes, first = new Map(), stand = new Uint32Array(position.count);
      geo.computeBoundingBox();
      const step = Math.max(...geo.boundingBox.getSize(size).toArray()) / cells, low = geo.boundingBox.min;
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).sub(low).divideScalar(step).round();
        let key = p.x + 512 * (p.y + 512 * p.z);
        if (normal) { n.fromBufferAttribute(normal, i); key = key * 8 + (n.x > 0) + 2 * (n.y > 0) + 4 * (n.z > 0); }
        const patch = uv ? Math.floor(uv.getX(i) * 24) + ',' + Math.floor(uv.getY(i) * 24) : '';
        const id = key + ':' + patch;
        if (!first.has(id)) first.set(id, i);
        stand[i] = first.get(id);
      }
      const kept = [];
      for (let i = 0; i < index.count; i += 3) {
        const a = stand[index.getX(i)], b = stand[index.getX(i + 1)], c = stand[index.getX(i + 2)];
        if (a !== b && b !== c && c !== a) kept.push(a, b, c);
      }
      const light = geo.clone();
      light.setIndex(kept);
      thinned.set(geo, light);
    }
    node.geometry = thinned.get(geo);
  });
  return root;
}

// Merge a finished, unmoving prop group into one mesh per material.
export function bake(group) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert(), batches = new Map();
  group.traverse(node => {
    if (!node.isMesh) return;
    const { material, castShadow, receiveShadow } = node;
    const key = material.uuid + castShadow + receiveShadow;
    if (!batches.has(key)) batches.set(key, { material, castShadow, receiveShadow, parts: [] });
    let geo = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    batches.get(key).parts.push(geo.applyMatrix4(inverse.clone().multiply(node.matrixWorld)));
  });
  const out = new THREE.Group();
  out.position.copy(group.position); out.quaternion.copy(group.quaternion); out.scale.copy(group.scale);
  for (const { material, castShadow, receiveShadow, parts } of batches.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.castShadow = castShadow; mesh.receiveShadow = receiveShadow;
    out.add(mesh);
  }
  return out;
}

// Cut travertine for the transfer dais: staggered rings around an eight-point rose.
export function daisTexture(anisotropy) {
  const size = 1024, half = size / 2, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.fillStyle = '#6d6353'; c.fillRect(0, 0, size, size);
  c.translate(half, half);
  const tones = ['#b9ab93', '#aa9b83', '#c4b7a0', '#b3a288', '#9f927d', '#bdb09b'];
  const edges = [118, 178, 236, 300, 362, 432, 512];
  for (let r = 1; r < edges.length; r++) {
    const count = [0, 16, 24, 24, 32, 40, 48][r], a = edges[r - 1], b = edges[r];
    const dark = r === 3;
    for (let i = 0; i < count; i++) {
      const from = (i + (r % 2) * .5) / count * 2 * PI + 1.6 / a, to = (i + 1 + (r % 2) * .5) / count * 2 * PI - 1.6 / a;
      c.fillStyle = dark ? ['#5d6876', '#667080', '#566070'][i % 3] : tones[Math.floor(hash(i, r) * tones.length)];
      c.beginPath(); c.arc(0, 0, b - 2, from, to); c.arc(0, 0, a + 2, to, from, true); c.closePath(); c.fill();
    }
  }
  c.fillStyle = '#b8aa92'; c.beginPath(); c.arc(0, 0, 116, 0, 2 * PI); c.fill();
  for (let i = 0; i < 16; i++) {
    const long = i % 2 === 0, r = long ? 112 : 66, a = i * PI / 8;
    for (const s of [-1, 1]) {
      c.fillStyle = s > 0 ? '#4c5a6c' : '#a8854c';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(r * cos(a), r * sin(a));
      c.lineTo(30 * cos(a + s * PI / 8), 30 * sin(a + s * PI / 8)); c.closePath(); c.fill();
    }
  }
  for (let i = 0; i < 9000; i++) {
    const a = hash(i, 1) * 2 * PI, r = half * Math.sqrt(hash(i, 2));
    c.fillStyle = hash(i, 3) > .5 ? 'rgba(236,224,200,.10)' : 'rgba(62,50,36,.13)';
    c.fillRect(r * cos(a), r * sin(a), 2 + 7 * hash(i, 4), 1 + 2 * hash(i, 5));
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  return map;
}
