import { T, random } from './kit.js';
import { step, tower, gate as waterGate } from './layout.js';

// 以實際三角面建立局部體素。每個探針追蹤天光、直射遮擋與兩次漫反射。
// 把結果存成三維貼圖，轉動相機時沿用，不依賴螢幕上是否看得到反光面。
const NX = 108,
  NY = 51,
  NZ = 120,
  slice = NX * NY;
const W = NX / 3,
  H = NY / 3,
  D = NZ / 3;
function raster(scene, toCell) {
  const cells = new Uint32Array(slice * NZ),
    world = new T.Matrix4(),
    m = new T.Matrix4();
  const col = new T.Color(),
    tmp = new T.Vector3(),
    bounds = new T.Box3(),
    limit = new T.Box3(new T.Vector3(), new T.Vector3(NX, NY, NZ));
  const pts = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const rng = random(271);
  function triangle(a, b, c, rgb) {
    const ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z;
    const vx = c.x - a.x,
      vy = c.y - a.y,
      vz = c.z - a.z;
    let nx = Math.abs(uy * vz - uz * vy),
      ny = Math.abs(uz * vx - ux * vz),
      nz = Math.abs(ux * vy - uy * vx);
    const max = Math.max(nx, ny, nz);
    if (max < 0.24) return;
    const w = max === nx ? 'x' : max === ny ? 'y' : 'z',
      u = w === 'x' ? 'y' : 'x',
      v = w === 'z' ? 'y' : 'z';
    const strideX = u === 'x' ? 1 : NX,
      strideY = v === 'z' ? slice : NX,
      strideZ = w === 'z' ? slice : w === 'x' ? 1 : NX;
    const u0 = Math.max(0, Math.floor(Math.min(a[u], b[u], c[u]))),
      u1 = Math.min(u === 'x' ? NX : NY, Math.ceil(Math.max(a[u], b[u], c[u])));
    const v0 = Math.max(0, Math.floor(Math.min(a[v], b[v], c[v]))),
      v1 = Math.min(v === 'z' ? NZ : NY, Math.ceil(Math.max(a[v], b[v], c[v])));
    const bu = b[u] - a[u],
      bv = b[v] - a[v],
      cu = c[u] - a[u],
      cv = c[v] - a[v],
      rec = 1 / (bu * cv - bv * cu);
    for (let j = v0; j < v1; j++)
      for (let i = u0; i < u1; i++) {
        const x = i + 0.5 - a[u],
          y = j + 0.5 - a[v],
          s = (x * cv - y * cu) * rec,
          t = (bu * y - bv * x) * rec;
        if (s < -0.001 || t < -0.001 || s + t > 1.001) continue;
        const k = Math.floor(a[w] + s * (b[w] - a[w]) + t * (c[w] - a[w]));
        if (k >= 0 && k < (w === 'x' ? NX : w === 'y' ? NY : NZ))
          cells[i * strideX + j * strideY + k * strideZ] = rgb;
      }
  }
  scene.traverseVisible((o) => {
    const ember = o.userData.thermal;
    if (
      !ember &&
      (!o.isMesh || o.material.transparent || o.material.isShaderMaterial || !o.material.color)
    )
      return;
    const geo = o.geometry,
      index = geo.index,
      attr = geo.attributes.position;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const leaf = o.material.alphaTest > 0.1;
    const mat = o.material;
    world.multiplyMatrices(toCell, o.matrixWorld);
    for (let it = 0, n = o.isInstancedMesh ? o.count : 1; it < n; it++) {
      if (o.isInstancedMesh) {
        o.getMatrixAt(it, m);
        m.premultiply(world);
      } else m.copy(world);
      bounds.copy(geo.boundingBox).applyMatrix4(m);
      if (!bounds.intersectsBox(limit)) continue;
      bounds.getSize(tmp);
      if (tmp.x * tmp.y + tmp.y * tmp.z + tmp.z * tmp.x < 0.76) continue;
      if (o.instanceColor) {
        o.getColorAt(it, col);
        col.multiply(mat.color);
      } else if (ember) col.set(0xff5310);
      else col.copy(mat.color);
      const k = ember ? 230 : 255 * (mat.map ? 0.62 : 0.78) * (1 - 0.77 * (mat.metalness || 0));
      let pack =
        (ember ? 0x2000000 : 0x1000000) |
        (Math.min(249, col.r * k) << 16) |
        (Math.min(249, col.g * k) << 8) |
        Math.min(249, col.b * k);
      if (leaf) {
        if (rng() < 0.46) {
          bounds.getCenter(tmp).floor();
          if (tmp.x >= 0 && tmp.x < NX && tmp.y >= 0 && tmp.y < NY && tmp.z >= 0 && tmp.z < NZ)
            cells[tmp.x + tmp.y * NX + tmp.z * slice] = pack;
        }
        continue;
      }
      const count = index ? index.count : attr.count;
      for (let j = 0; j < count; j += 3) {
        for (let p = 0; p < 3; p++)
          pts[p].fromBufferAttribute(attr, index ? index.array[j + p] : j + p).applyMatrix4(m);
        if (geo.attributes.color && !o.isInstancedMesh && !ember) {
          const a = index ? index.array[j] : j;
          col.fromBufferAttribute(geo.attributes.color, a);
          pack =
            0x1000000 |
            (Math.min(239, col.r * k) << 16) |
            (Math.min(239, col.g * k) << 8) |
            Math.min(239, col.b * k);
        }
        triangle(pts[0], pts[1], pts[2], pack);
      }
    }
  });
  return cells;
}

function solve(cells, sun, light, evening, span) {
  // DDA 逐格追蹤，記錄最後的空格及命中面的法線。
  let ix = 0,
    iy = 0,
    iz = 0,
    nx = 0,
    ny = 0,
    nz = 0;
  function trace(x, y, z, dx, dy, dz) {
    const sx = dx < 0 ? -1 : 1,
      sy = dy < 0 ? -1 : 1,
      sz = dz < 0 ? -1 : 1;
    const rx = 1 / Math.max(0.00001, Math.abs(dx)),
      ry = 1 / Math.max(0.00001, Math.abs(dy)),
      rz = 1 / Math.max(0.00001, Math.abs(dz));
    let tx = 0.5 * rx,
      ty = 0.5 * ry,
      tz = 0.5 * rz;
    while (true) {
      ix = x;
      iy = y;
      iz = z;
      nx = ny = nz = 0;
      if (tx < ty && tx < tz) {
        x += sx;
        tx += rx;
        nx = -sx;
        if (x < 0 || x >= NX) return 0;
      } else if (ty < tz) {
        y += sy;
        ty += ry;
        ny = -sy;
        if (y < 0 || y >= NY) return 0;
      } else {
        z += sz;
        tz += rz;
        nz = -sz;
        if (z < 0 || z >= NZ) return 0;
      }
      const surface = cells[x + y * NX + z * slice];
      if (surface) return surface;
    }
  }
  const scale = new T.Vector3(NX / span[0], NY / span[1], NZ / span[2]);
  const data = new Uint8Array(W * H * D * 4),
    moment = new Uint8Array(data.length),
    daylight = new Uint8Array(data.length),
    rng = random(571),
    count = 64;
  const directions = Array.from({ length: count }, (_, n) => {
    const y = ((n + 0.5) * 2) / count - 1,
      r = Math.sqrt(1 - y * y),
      a = n * 2.399963;
    return [r * Math.cos(a), y, r * Math.sin(a)];
  });
  const ambient = evening ? 0.22 : 0.44;
  for (let k = 0; k < D; k++)
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const x = i * 3 + 1,
          y = j * 3 + 1,
          z = k * 3 + 1,
          idx = 4 * (i + W * (j + k * H));
        let R = 0,
          G = 0,
          B = 0,
          sky = 0,
          mx = 0,
          my = 0,
          mz = 0,
          bx = 0,
          by = 0,
          bz = 0;
        for (let n = 0; n < count; n++) {
          const startLight = 0.2126 * R + 0.7152 * G + 0.0722 * B;
          let [dx, dy, dz] = directions[n],
            px = x,
            py = y,
            pz = z;
          let tr = 1,
            tg = 1,
            tb = 1;
          for (let bounce = 0; bounce < 3; bounce++) {
            const hit = trace(px, py, pz, dx * scale.x, dy * scale.y, dz * scale.z);
            if (!hit) {
              if (dy > 0) {
                if (!bounce) {
                  sky += 2;
                  bx += dx;
                  by += dy;
                  bz += dz;
                } else {
                  R += tr * ambient * 0.69;
                  G += tg * ambient * 0.86;
                  B += tb * ambient;
                }
              }
              break;
            }
            if (hit & 0x2000000) {
              R += tr * 0.79;
              G += tg * 0.119;
              B += tb * 0.014;
              break;
            }
            if (bounce === 2) break;
            tr *= ((hit >> 16) & 255) / 255;
            tg *= ((hit >> 8) & 255) / 255;
            tb *= (hit & 255) / 255;
            const a = nx,
              b = ny,
              c = nz;
            px = ix;
            py = iy;
            pz = iz;
            const facing = a * sun.x + b * sun.y + c * sun.z;
            if (facing > 0 && !trace(px, py, pz, sun.x * scale.x, sun.y * scale.y, sun.z * scale.z)) {
              R += tr * light.r * facing;
              G += tg * light.g * facing;
              B += tb * light.b * facing;
            }
            if (!bounce) {
              // 餘弦加權的半球方向。
              const t = rng() * Math.PI * 2,
                r = Math.sqrt(rng()),
                h = Math.sqrt(1 - r * r),
                u = r * Math.cos(t),
                v = r * Math.sin(t);
              dx = a ? a * h : u;
              dy = b ? b * h : a ? u : v;
              dz = c ? c * h : v;
            }
          }
          // 以入射亮度的一階矩保留反射光的主方向。
          const energy = 0.2126 * R + 0.7152 * G + 0.0722 * B - startLight;
          mx += directions[n][0] * energy;
          my += directions[n][1] * energy;
          mz += directions[n][2] * energy;
        }
        const inv = 127 / (0.2126 * R + 0.7152 * G + 0.0722 * B + 1e-5);
        // 可見天穹的一階矩，給背向天空的牆面較少冷色環境光。
        daylight[idx] = Math.round(128 + (bx * 254) / count);
        daylight[idx + 1] = Math.round(128 + (by * 254) / count);
        daylight[idx + 2] = Math.round(128 + (bz * 254) / count);
        daylight[idx + 3] = Math.round((255 * sky) / count);
        moment[idx] = Math.round(128 + mx * inv);
        moment[idx + 1] = Math.round(128 + my * inv);
        moment[idx + 2] = Math.round(128 + mz * inv);
        moment[idx + 3] = cells[x + y * NX + z * slice] ? 0 : 255;
        data[idx] = Math.min(255, Math.round((510 * R) / count));
        data[idx + 1] = Math.min(255, Math.round((510 * G) / count));
        data[idx + 2] = Math.min(255, Math.round((510 * B) / count));
        data[idx + 3] = Math.round((255 * sky) / count);
      }
  // 在相鄰探針間沿三個主軸測試遮擋，跨越牆壁的樣本不參與間接光濾波。
  const smooth = new Uint8Array(data),
    axes = [
      [1, 4],
      [NX, 4 * W],
      [slice, 4 * W * H],
    ],
    sides = [-1, 1];
  for (let k = 1; k < D - 1; k++)
    for (let j = 1; j < H - 1; j++)
      for (let i = 1; i < W - 1; i++) {
        const idx = 4 * (i + W * (j + k * H));
        if (!moment[idx + 3]) continue;
        const start = 3 * i + 1 + (3 * j + 1) * NX + (3 * k + 1) * slice;
        let w = 5,
          r = data[idx] * w,
          g = data[idx + 1] * w,
          b = data[idx + 2] * w;
        for (const [cell, delta] of axes)
          for (const s of sides) {
            const other = idx + s * delta;
            if (!moment[other + 3] || cells[start + s * cell] || cells[start + s * 2 * cell]) continue;
            const a = 1 / (1 + Math.abs(data[idx + 3] - data[other + 3]) / 39);
            w += a;
            r += a * data[other];
            g += a * data[other + 1];
            b += a * data[other + 2];
          }
        smooth[idx] = Math.round(r / w);
        smooth[idx + 1] = Math.round(g / w);
        smooth[idx + 2] = Math.round(b / w);
      }
  function volume(buffer) {
    const tex = new T.Data3DTexture(buffer, W, H, D);
    tex.format = T.RGBAFormat;
    tex.type = T.UnsignedByteType;
    tex.minFilter = tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }
  return { radiance: volume(smooth), direction: volume(moment), sky: volume(daylight) };
}
export function probes(scene) {
  const cache = new Map(),
    uniforms = {
      radianceVolume: { value: null },
      skyVolume: { value: null },
      directionVolume: { value: null },
      probeSize: { value: new T.Vector3() },
      probeTransform: { value: new T.Matrix4() },
      worldInverse: { value: new T.Matrix4() },
    };
  const keyLight = scene.children.find((o) => o.isDirectionalLight);
  return {
    uniforms,
    prepare(camera, id) {
      uniforms.worldInverse.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      const evening = keyLight.color.b < 0.24,
        key = id + '-' + evening + scene.userData.lightRegion;
      const free = /^[FEW]/.test(id) || id === 'shop';
      if (!cache.has(key)) {
        const gate = id === 'S03' || id === 'S05',
          plaza = id === 'C01';
        const local = new T.Matrix4().makeRotationY(
          free ? 0 : plaza ? 0 : id === 'C02' ? step * 2 : step,
        );
        const range =
          id === 'W02'
            ? 186
            : id === 'F02' || id === 'F05'
              ? 125
              : id.startsWith('W')
                ? 77
                : id === 'shop'
                  ? 40
                  : 48;
        const span = free
          ? [range, range * 0.62, range]
          : ['T02', 'T03'].includes(id)
            ? [54, 27, 56]
            : id === 'T01'
              ? [96, 114, 88]
              : id === 'S06'
                ? [64, 29, 118]
                : id === 'C02'
                  ? [44, 21, 54]
                  : id === 'S02'
                    ? [32, 16, 34]
                    : id === 'S04'
                      ? [194, 410, 190]
                      : gate
                        ? [130, 74, 88]
                        : plaza
                          ? [58, 20, 66]
                          : [56, 19, 69];
        const anchor = camera.position
          .clone()
          .addScaledVector(camera.getWorldDirection(new T.Vector3()), range * 0.233);
        const start = free
          ? [anchor.x - range / 2, anchor.y - range * 0.23, anchor.z - range / 2]
          : ['T02', 'T03'].includes(id)
            ? [-27, 337, -tower - 28]
            : id === 'T01'
              ? [-48, -4, -tower - 44]
              : id === 'S06'
                ? [-32, -2, -waterGate]
                : id === 'C02'
                  ? [-22, -2, -waterGate - 12]
                  : id === 'S02'
                    ? [-16, -5, -waterGate - 24]
                    : id === 'S04'
                      ? [-97, -12, -tower - 51]
                      : gate
                        ? [-65, -7, -tower + 30]
                        : plaza
                          ? [-29, -1, -48]
                          : [-28, -1, -177];
        const unit = new T.Matrix4()
          .makeScale(1 / span[0], 1 / span[1], 1 / span[2])
          .multiply(new T.Matrix4().makeTranslation(...start.map((q) => -q)))
          .multiply(local);
        const toCell = new T.Matrix4().makeScale(NX, NY, NZ).multiply(unit);
        const sun = keyLight.position.clone().sub(keyLight.target.position).transformDirection(local);
        const color = keyLight.color.clone().multiplyScalar(keyLight.intensity / Math.PI);
        const tex = solve(raster(scene, toCell), sun, color, evening, span);
        if (cache.size >= 12) {
          const oldest = cache.keys().next().value;
          for (const data of Object.values(cache.get(oldest).tex)) data.dispose();
          cache.delete(oldest);
        }
        cache.set(key, { tex, unit, span });
      }
      const { tex, unit, span } = cache.get(key);
      uniforms.probeTransform.value.copy(unit);
      uniforms.radianceVolume.value = tex.radiance;
      uniforms.directionVolume.value = tex.direction;
      uniforms.skyVolume.value = tex.sky;
      uniforms.probeSize.value.fromArray(span);
    },
  };
}
export const probeShader = `
uniform highp sampler3D radianceVolume,directionVolume,skyVolume;
uniform vec3 probeSize;
uniform mat4 probeTransform,worldInverse;
vec3 diffuseField(vec3 color,vec2 uv){
 vec4 world=worldInverse*vec4(uv*2.-1.,texture2D(surface,uv).r*2.-1.,1.);
 vec3 q=(probeTransform*vec4(world.xyz/world.w,1.)).xyz;
 vec3 edge=min(q,1.-q);
 float inside=smoothstep(0.,.13,min(edge.x,min(edge.y,edge.z)));
 vec3 n=cross(dFdx(q)*probeSize,dFdy(q)*probeSize); n*=inversesqrt(max(1.e-18,dot(n,n)));
 if(inside<=0.)return color;
 vec3 samplePos=q+n*vec3(.017,.035,.015);
 vec4 moment=texture(directionVolume,samplePos);
 // 減少牆內探針穿透背光面。
 vec3 farther=samplePos+n*vec3(.022,.046,.02);
 vec4 light=mix(texture(radianceVolume,farther),texture(radianceVolume,samplePos),moment.w);
 vec3 axis=(moment.xyz*255.-128.)/127.;
 vec3 indirectDiffuse=light.rgb*.5*clamp(1.+1.52*dot(axis,n),.28,1.88);
 vec3 approxAlbedo=sqrt(clamp(color*1.35,0.,1.));
 float luma=dot(color,vec3(.2126,.7152,.0722));
 vec4 sky=texture(skyVolume,samplePos);
 vec3 bent=(255.*sky.rgb-128.)/127.;
 float openness=clamp(.54*sky.w+1.2*dot(bent,n),0.,1.);
 vec3 skylight=mix(vec3(.72,.675,.605),vec3(.996,1.024,1.052),openness);
 vec3 lit=color*skylight+indirectDiffuse*(.03+approxAlbedo)*1.29;
 return mix(color,lit,inside*(1.-smoothstep(.18,.77,luma)));
}`;
