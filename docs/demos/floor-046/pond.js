// 第 46 層｜殿前池水面：真實的平面反射 + 折射 + 菲涅耳 + Beer-Lambert 吸收
//
// 倒影的物理（boss.md §2，無魔法）：
//   * 反射：另一台鏡像相機把水面以上的世界畫進 reflRT（天空、殿宇、燈籠）。
//   * 折射：主相機把水面以下的世界（池壁、池底、贔屓）畫進 refrRT（連同深度圖）。
//   * 菲涅耳 F = F0 + (1-F0)(1-cosθ)^5：低角度斜看 F 很大，幾乎全是反射；高處陡看 F 小，透射占主導。
//   * 透射光走過水體 L 公尺，被吸收 exp(-σL)（紅光吸收最快）；L 由折射 RT 的深度圖與水面深度相減、
//     再用司乃耳定律換算成折射路徑。贔屓在 8–10 m 深，斜看時路徑長、被吸光，只剩反射；高處陡看路徑短，影子透得出來。
//   * 水下景物的亮度：陽光先往下走 depth / cosθsun' 公尺才照到物體（下行衰減），出水時輻亮度再乘 1/n²（≈0.56，
//     折射把光束壓窄的輻亮度定律）。這兩項讓水下 2 m 的碑頂在平台低角度下仍被天空倒影壓過。
//   * 泥沙軌跡：贔屓在池底爬行時揚起的懸浮泥沙（散射體），只存在於水下，所以只透過透射項 (1-F) 被看見：
//     高處陡看時看得到一條由淡變濃、指向頭部的泥沙帶；平台低角度 F≈1 時被反射蓋掉，平台上依然只看得到倒影。
//   * 開爾文尾波：碑頂離水面約 2 m，牠前進時把水面推出 V 字形的船跡波（半角 19.47°，頂點在碑頂正上方、開口朝後）
//     和頂點前方一團隆起的弓形波。波長由游速決定（k0 = g/U²），振幅隨碑頂深度按 exp(-k0·d) 衰減、隨游速增減；
//     它只是擾動水面法線，所以只透過倒影的扭曲被看見：亭上陡看時天光倒影是亮面，V 字清楚；
//     平台低角度時倒影本來就被拉長壓扁，細小的斜率幾乎看不出方向。
//   * 划水漩渦：前肢每划一下，掌面在池底附近甩出一對反向旋轉的小泥沙渦，左右各一，順著身後漂走、散開。
//     頭在前、兩側是成對的漩渦、身後是泥沙尾跡，三者合起來指出游向。
// 沒有任何「靠近就顯示」的判斷：可見性只來自上面的光學公式。
import * as THREE from 'three';
import { POND, PAL } from './config.js';

const VERT = /* glsl */`
uniform vec4 uBulge;      // xy = 水包中心, z = 高度, w = 半徑
uniform float uDraw;      // 池緣退水量（潛流拍岸）
uniform vec2 uHalf;        // 池半寬（x）、半長（z）
uniform vec2 uCenter;      // 池心
varying vec3 vWorld;
varying vec3 vView;
varying float vBump;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float d = distance(wp.xz, uBulge.xy);
  float b = uBulge.z * exp(-d * d / (uBulge.w * uBulge.w));
  vec2 q = abs(wp.xz - uCenter) - uHalf;
  float sd = max(q.x, q.y);                                  // 池內為負：離最近池岸的距離
  float rim = smoothstep(-7.0, 0.0, sd);
  wp.y += b - uDraw * rim;
  vBump = b;
  vWorld = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vView = mv.xyz;
  vec4 mvPosition = mv;
  gl_Position = projectionMatrix * mv;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
#include <common>
#include <packing>
uniform sampler2D tRefl; uniform sampler2D tRefr; uniform sampler2D tDepth; uniform sampler2D tNormals;
uniform mat4 reflMatrix;
uniform vec2 uRes;
uniform float uTime, uNear, uFar, uRipple, uCover;
uniform vec2 uRippleCenter;
uniform vec3 uWaterColor, uSunColor, uSunDir, uAbsorb;
uniform float uSunCosT;
uniform vec4 uBulge;
#define WAKE_N 20
uniform vec4 uWake[WAKE_N];   // 泥沙軌跡：xy = 位置, z = 濃度, w = 擴散半徑
uniform vec4 uHead;           // xy = 尾波源（碑頂正上方）, z = 尾波振幅（已含深度衰減）, w = 游向角（x = sin, z = cos）
uniform float uK0;            // 尾波波數 g/U²
#define VORT_N 8
uniform vec4 uVort[VORT_N];   // 划水漩渦：xy = 位置, z = 濃度, w = 旋向（±）× 年齡
float kelvin(vec2 p) {
  vec2 F = vec2(sin(uHead.w), cos(uHead.w)), Pp = vec2(F.y, -F.x);
  vec2 d = p - uHead.xy;
  float s = -dot(d, F), l = dot(d, Pp), al = abs(l);
  float k0 = uK0;
  // 弓形波：頂點前方的隆起（壓力場往前推出的水丘）
  float bow = exp(-((s + 1.6) * (s + 1.6) + l * l * 0.7) / 2.2);
  if (s < 0.0) return uHead.z * bow * 0.35;
  float edge = s * 0.3536 + 0.5;                                     // tan 19.47°
  float env = exp(-s / 9.0) / (1.0 + s * 0.15);
  float inW = 1.0 - smoothstep(edge * 0.8, edge * 1.08, al);
  // 橫波（彎向前的弧形波峰）＋ 沿兩條尖點線的斜波
  float trans = cos(k0 * (s + 0.5 * l * l / max(s, 0.8))) * inW * 0.7;
  float cusp = exp(-pow((al - edge) / (0.8 + s * 0.08), 2.0)) * cos(k0 * 1.6 * (s * 0.35 + al)) * 0.9;
  return uHead.z * (env * (trans + cusp) + bow * 0.35);
}
varying vec3 vWorld; varying vec3 vView; varying float vBump;
#include <fog_pars_fragment>
void main() {
  // 法線：兩層捲動的法線貼圖 + 漣漪 + 水包坡度
  vec2 p = vWorld.xz;
  vec3 n1 = texture2D(tNormals, p / 7.0 + vec2(uTime * 0.012, uTime * 0.007)).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(tNormals, p / 3.1 - vec2(uTime * 0.009, -uTime * 0.014)).xyz * 2.0 - 1.0;
  vec2 slope = (n1.xy + n2.xy) * 0.045;                     // 水園幾乎無風（environment.yaml）：近乎鏡面的靜水
  vec2 rv = p - uRippleCenter; float rd = length(rv) + 1e-3;
  float ringEnv = uRipple * exp(-rd * 0.07);
  slope += ringEnv * sin(rd * 2.4 - uTime * 7.0) * 0.16 * (rv / rd);
  vec2 bv = p - uBulge.xy; slope -= 2.0 * bv / (uBulge.w * uBulge.w) * vBump * 0.5;
  // 開爾文尾波（有限差分求坡度）
  if (uHead.z > 1e-4) {
    float h0 = kelvin(p);
    slope -= vec2(kelvin(p + vec2(0.12, 0.0)) - h0, kelvin(p + vec2(0.0, 0.12)) - h0) / 0.12;
  }
  // 懸浮泥沙濃度
  float silt = 0.0;
  for (int i = 0; i < WAKE_N; i++) { vec2 w = p - uWake[i].xy; silt += uWake[i].z * exp(-dot(w, w) / (uWake[i].w * uWake[i].w)); }
  // 划水漩渦：成對反向旋轉的泥沙渦，旋臂隨時間捲緊
  for (int i = 0; i < VORT_N; i++) {
    vec2 w = p - uVort[i].xy; float r2 = dot(w, w);
    float age = abs(uVort[i].w), R = 0.7 + age * 0.45, sgn = sign(uVort[i].w + 1e-5);
    float th = atan(w.y, w.x), r = sqrt(r2);
    float arm = 0.5 + 0.5 * sin(2.0 * th + sgn * (r * 4.2 - age * 5.0));
    silt += uVort[i].z * exp(-r2 / (R * R)) * (0.35 + 0.65 * arm);
  }
  silt = 1.0 - exp(-silt);
  vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
  vec3 V = normalize(cameraPosition - vWorld);
  float cosI = clamp(dot(N, V), 0.02, 1.0);
  // 菲涅耳（Schlick, n_water = 1.333 → F0 ≈ 0.02）
  float F = 0.02 + 0.98 * pow(1.0 - cosI, 5.0);
  F = clamp(F + uCover * (1.0 - F) , 0.0, 1.0);   // 漣漪遮蔽：水面被擾亂，等同鏡面化
  // 反射
  vec4 ruv = reflMatrix * vec4(vWorld, 1.0);
  ruv.xy += slope * 0.35 * ruv.w;
  vec3 refl = texture2DProj(tRefl, ruv).rgb;
  // 折射 + 吸收
  vec2 suv = gl_FragCoord.xy / uRes;
  vec2 duv = suv + slope * 0.06;
  float zWater = -vView.z;
  float zS = -perspectiveDepthToViewZ(texture2D(tDepth, duv).x, uNear, uFar);
  if (zS < zWater) { duv = suv; zS = -perspectiveDepthToViewZ(texture2D(tDepth, duv).x, uNear, uFar); }
  vec3 under = texture2D(tRefr, duv).rgb;
  float sinT = sqrt(max(1.0 - cosI * cosI, 0.0)) / 1.333;
  float cosT = sqrt(max(1.0 - sinT * sinT, 0.0));
  float path = max(zS - zWater, 0.0) / max(-normalize(vView).z, 0.15) * (cosI / cosT);
  vec3 T = exp(-uAbsorb * path);
  float depthV = path * cosT;                                          // 物體在水面下的垂直深度
  vec3 Tdown = exp(-uAbsorb * depthV / uSunCosT);                       // 陽光下行到該深度的衰減
  under *= Tdown * 0.5625;                                             // 1/n² 輻亮度定律（n = 1.333）
  float sunLit = 0.55 + 0.45 * clamp(dot(N, normalize(uSunDir)), 0.0, 1.0);
  vec3 deep = uWaterColor * sunLit;                         // 水體本色（天青 0x2a4a48）
  vec3 trans = under * T + deep * (1.0 - T);
  // 泥沙：從池底揚起、懸浮在中層水體（約一半深度），散射日光；往上走過剩下的水柱再被吸收
  float siltPath = min(path, 4.5 / max(cosT, 0.2));                 // 泥沙團上緣約在水下 4.5 m：視線只需穿過它上方的水
  vec3 Ts = exp(-uAbsorb * siltPath) * exp(-uAbsorb * 4.5 / uSunCosT);   // 出水路徑 × 陽光下行到該深度
  vec3 siltCol = vec3(0.72, 0.68, 0.55) * sunLit * 0.5625;
  trans = mix(trans, siltCol * Ts + deep * (1.0 - Ts), silt * 0.75);
  vec3 col = mix(trans, refl, F);
  // 太陽高光
  vec3 H = normalize(normalize(uSunDir) + V);
  col += uSunColor * pow(max(dot(N, H), 0.0), 320.0) * 0.9 * (1.0 - uCover * 0.5);
  // 水包浪頭泡沫
  float foam = smoothstep(0.08, 0.5, vBump);
  col = mix(col, vec3(0.78, 0.8, 0.77), foam * 0.55);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function createPond(renderer, camera, sunDir) {
  const tl = new THREE.TextureLoader();
  const normals = tl.load('./textures/waternormals.png');
  normals.wrapS = normals.wrapT = THREE.RepeatWrapping; // 法線貼圖：線性空間
  normals.colorSpace = THREE.NoColorSpace;

  const size = new THREE.Vector2(); renderer.getDrawingBufferSize(size);
  const mk = (scale, depth) => {
    const rt = new THREE.WebGLRenderTarget(Math.max(2, Math.round(size.x * scale)), Math.max(2, Math.round(size.y * scale)), { type: THREE.HalfFloatType });
    if (depth) { rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height); rt.depthTexture.type = THREE.UnsignedIntType; }
    return rt;
  };
  const reflRT = mk(0.5, false);
  const refrRT = mk(0.5, true);

  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    tRefl: { value: null }, tRefr: { value: null }, tDepth: { value: null }, tNormals: { value: normals },
    reflMatrix: { value: new THREE.Matrix4() }, uRes: { value: size.clone() },                                  // 畫面（drawing buffer）尺寸：gl_FragCoord 用的是畫面像素，不是半解析度 RT
    uTime: { value: 0 }, uNear: { value: camera.near }, uFar: { value: camera.far }, uRipple: { value: 0 }, uCover: { value: 0 },
    uRippleCenter: { value: new THREE.Vector2() },
    uWaterColor: { value: new THREE.Color(PAL.waterColor) }, uSunColor: { value: new THREE.Color(PAL.sunColor) },
    uSunDir: { value: sunDir.clone().normalize() },
    uSunCosT: { value: Math.sqrt(1 - Math.pow(Math.sqrt(1 - sunDir.clone().normalize().y ** 2) / 1.333, 2)) },   // 陽光折射進水後與鉛直的夾角餘弦
    uAbsorb: { value: new THREE.Vector3(0.21, 0.066, 0.058) },      // 每公尺吸收（R, G, B）：紅光衰減最快；清水池，8 m 深的綠光約剩 6 成
    uBulge: { value: new THREE.Vector4(0, 0, 0, 2.4) }, uDraw: { value: 0 },
    uHalf: { value: new THREE.Vector2(POND.hx, (POND.zS - POND.zN) / 2) }, uCenter: { value: new THREE.Vector2(POND.x, (POND.zN + POND.zS) / 2) },
    uWake: { value: Array.from({ length: 20 }, () => new THREE.Vector4(0, 0, 0, 1)) }, uHead: { value: new THREE.Vector4() }, uK0: { value: 1.5 },
    uVort: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 1)) },
  }]);
  uniforms.tRefl.value = reflRT.texture; uniforms.tRefr.value = refrRT.texture; uniforms.tDepth.value = refrRT.depthTexture; // RT 貼圖不能經 mergeUniforms 複製，所以合併後再指定
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: true });
  const W = POND.hx * 2 + 0.6, D = POND.zS - POND.zN + 0.6;   // 水面伸進石岸壓頂下 0.3 m
  const ring = new THREE.PlaneGeometry(W, D, 110, 100); ring.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(ring, mat);
  mesh.position.set(POND.x, POND.waterY, (POND.zN + POND.zS) / 2); mesh.name = 'pond-water'; mesh.frustumCulled = false;

  const mirror = new THREE.PerspectiveCamera(); mirror.layers.enable(1);
  const planeRefl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -POND.waterY - 0.02);
  const planeRefr = new THREE.Plane(new THREE.Vector3(0, -1, 0), POND.waterY + 0.02);
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const v = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), up: new THREE.Vector3() };

  function resize() {
    renderer.getDrawingBufferSize(size);
    reflRT.setSize(Math.max(2, Math.round(size.x * 0.5)), Math.max(2, Math.round(size.y * 0.5)));
    refrRT.setSize(Math.max(2, Math.round(size.x * 0.5)), Math.max(2, Math.round(size.y * 0.5)));
    uniforms.uRes.value.copy(size);
  }

  // 每幀先畫反射、折射兩張圖，再由主流程畫畫面（水面本身在這兩趟隱藏）
  function renderPasses(scene) {
    uniforms.uNear.value = camera.near; uniforms.uFar.value = camera.far;
    const prevTarget = renderer.getRenderTarget(), prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    mesh.visible = false;
    camera.updateMatrixWorld();
    camera.getWorldPosition(v.pos); camera.getWorldDirection(v.dir); v.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const wy = POND.waterY;
    mirror.position.set(v.pos.x, 2 * wy - v.pos.y, v.pos.z);
    mirror.up.set(v.up.x, -v.up.y, v.up.z);
    mirror.lookAt(v.pos.x + v.dir.x, 2 * wy - (v.pos.y + v.dir.y), v.pos.z + v.dir.z);
    mirror.fov = camera.fov; mirror.aspect = camera.aspect; mirror.near = camera.near; mirror.far = camera.far;
    mirror.updateProjectionMatrix(); mirror.updateMatrixWorld();
    uniforms.reflMatrix.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);

    renderer.clippingPlanes = [planeRefl];
    renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, mirror);
    renderer.clippingPlanes = [planeRefr];
    const layerMask = camera.layers.mask; camera.layers.set(0);          // 水下這一趟只畫圖層 0（遠景在圖層 1，不可能在水下）
    renderer.setRenderTarget(refrRT); renderer.clear(); renderer.render(scene, camera);
    camera.layers.mask = layerMask;
    renderer.clippingPlanes = [];
    renderer.setRenderTarget(prevTarget);
    mesh.visible = true;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
  }

  // 泥沙軌跡：贔屓在池底移動時每 0.4 s 揚起一團泥沙，約 9 s 內擴散、沉降。高於水面時不揚沙。
  // st = boss.swimState()：根部位置、游向、碑頂、前肢掌位、划水相位
  const wake = uniforms.uWake.value, vort = uniforms.uVort.value; let wakeT = 0, wakeI = 0, vortI = 0, lastStroke = 0;
  const last = new THREE.Vector3(1e9, 0, 0), prevPos = new THREE.Vector3(1e9, 0, 0); let speed = 0;
  function trackWake(st, dt) {
    const pos = st.pos, yaw = st.yaw;
    for (const w of wake) { w.z *= Math.exp(-dt / 3.6); w.w += dt * 0.5; }
    const back = [-Math.sin(yaw), -Math.cos(yaw)];
    for (const w of vort) { w.z *= Math.exp(-dt / 2.2); w.w += Math.sign(w.w || 1) * dt; w.x += back[0] * dt * 0.35; w.y += back[1] * dt * 0.35; }
    if (prevPos.x < 1e8 && dt > 0) speed = THREE.MathUtils.damp(speed, Math.hypot(pos.x - prevPos.x, pos.z - prevPos.z) / dt, 4, dt);
    prevPos.copy(pos);
    const depth = POND.waterY - pos.y;                         // 根部在水面下幾公尺
    const under = depth > 4 && pondSdfInside(pos.x, pos.z);
    // 開爾文尾波：源點是最淺的碑頂；波數 k0 = g/U²，振幅 ∝ 游速 × exp(-k0·碑頂深度)
    const sd = Math.max(0.3, POND.waterY - st.stele.y), U = Math.max(speed, 0.4), k0 = THREE.MathUtils.clamp(9.81 / (U * U), 0.9, 5);
    const amp = under ? Math.min(1, speed / 2.5) * Math.exp(-k0 * sd) * 0.4 : 0;
    uniforms.uHead.value.set(st.stele.x, st.stele.z, amp, yaw); uniforms.uK0.value = k0;
    // 划水漩渦：每次前肢划到底（相位過零）甩出一個渦，左右反向
    if (under && st.footL && Math.abs(st.stroke) > 0.05) {
      const s = Math.sign(st.stroke);
      if (s !== lastStroke && lastStroke !== 0) {
        const f = s > 0 ? st.footL : st.footR, spin = s > 0 ? 1 : -1;
        const v = vort[vortI]; vortI = (vortI + 1) % vort.length;
        v.set(f.x, f.z, Math.min(1.4, 0.5 + speed * 0.35), spin * 0.001);
      }
      lastStroke = s;
    }
    wakeT += dt;
    if (wakeT < 0.3) return; wakeT = 0;
    const moved = Math.hypot(pos.x - last.x, pos.z - last.z); last.copy(pos);
    if (!under || moved < 0.08) return;
    const w = wake[wakeI]; wakeI = (wakeI + 1) % wake.length;
    w.set(pos.x - Math.sin(yaw) * 3.0, pos.z - Math.cos(yaw) * 3.0, Math.min(2.6, 1.2 + moved * 0.8), 2.2);   // 沙從後肢揚起
  }
  function pondSdfInside(x, z) { return Math.abs(x - POND.x) < POND.hx && z > POND.zN && z < POND.zS; }

  function dispose() {
    reflRT.dispose(); refrRT.dispose(); refrRT.depthTexture.dispose(); normals.dispose(); ring.dispose(); mat.dispose();
  }
  return { mesh, uniforms, renderPasses, resize, trackWake, dispose };
}
