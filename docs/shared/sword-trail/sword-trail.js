// Shared sword trail, cut marks and thrust light. three.js is passed in.
// Draw calls: 1 ribbon mesh + 1 instanced mark mesh + 1 instanced spark mesh (none on 'phone').
import { createRibbon, createPool, buildRibbon, levelConfig, markLife, thrustLife } from './trail-core.js';

/** Example presets; floors pass their own `colors`. `inner` = where along the blade the ribbon starts (0 hilt, 1 tip). */
export const DEFAULT_COLORS = {
  blue: { color: '#5ab8ff', inner: 0.35 },
  pink: { color: '#ffc8da', inner: 0.72 },
  pale: { color: '#c4e4ff', inner: 0.35 },
  red: { color: '#ff5340', inner: 0.35 },
  purple: { color: '#b884ff', inner: 0.35 }
};

const RIBBON_VS = `attribute vec3 shade, params; varying vec3 tint, p;
void main(){ tint=shade; p=params; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const ribbonFs = (alpha) => `varying vec3 tint, p;
void main(){
  float streak=fract(sin(floor(p.x*23.)*78.23)*4375.5);
  float core=smoothstep(.85,.88,p.x);
  float a=mix(mix(.12,.65,smoothstep(0.,.88,p.x)),.95,core)*smoothstep(0.,.55,p.y)*p.z*${alpha.toFixed(2)};
  gl_FragColor=vec4(mix(tint*(.75+.25*streak),vec3(1.),core)*a*(1.+core*.6),a);
}`;
const MARK_VS = `attribute vec3 info; varying vec2 q; varying vec3 state, tint;
void main(){ q=uv*2.-1.; state=info; tint=instanceColor;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  if(state.z>.5&&state.z<3.5) gl_Position.z=-.9*gl_Position.w; }`;
const markFs = (alpha) => `varying vec2 q; varying vec3 state, tint;
float lens(vec2 p){
  float t=state.x, reach=.03+.97*smoothstep(0.,.15,t), back=mix(-reach,reach,smoothstep(.65,1.,t));
  float x=(2.*p.x-back-reach)/max(.001,reach-back);
  float width=.07*max(0.,1.-x*x)*(1.-smoothstep(.15,1.,t));
  return clamp((width-abs(p.y))/max(.001,fwidth(p.y)),0.,1.)*(1.+.6*(1.-smoothstep(.15,.72,abs(p.y)/max(.0001,width))));
}
void main(){
  float t=state.x, ring=1.-smoothstep(.018,.05,abs(length(q)-(.09+.88*t))), light;
  if(state.z>2.5){
    float r=length(q), head=mix(.2,1.,smoothstep(0.,.35,t)), tail=.1+.85*smoothstep(.25,1.,t);
    float turn=atan(q.y,q.x)*(state.y>.5?13.:9.)/6.2832+.13, uneven=fract(sin(floor(turn+.5)*12.9)*437.5);
    float ray=1.-smoothstep(.02,.1,abs(fract(turn+.5)-.5)*(.5+r)); r/=.55+.45*uneven;
    light=1.5*ray*smoothstep(tail,tail+.2,r)*(1.-smoothstep(head-.3,head,r))+1.6*(1.-smoothstep(.02,.13,r))*(1.-t);
  }else if(state.z>1.5){ light=ring*(1.-t); }
  else if(state.z>.5){
    float head=mix(-.9,1.,smoothstep(0.,.3,t)), width=min(1.,max(0.,(head-q.x)*4.));
    light=(1.-smoothstep(.5,1.,abs(q.y)/max(.001,width)))*smoothstep(-1.,-.5,q.x-2.*smoothstep(.3,1.,t))*
      step(q.x,head)*(.8+.8*(1.-smoothstep(.15,.65,abs(q.y)/max(.001,width))));
  }else{
    light=max(lens(q),state.y*lens(mat2(.342,-.940,.940,.342)*q/.6));
    light=max(light,ring*state.y*(1.-t)*.82);
  }
  float a=min(1.,light)*${alpha.toFixed(2)};
  gl_FragColor=vec4(mix(tint,vec3(1.),smoothstep(1.,1.55,light))*a,a);
}`;

/**
 * createSwordTrail({THREE, scene, camera, colors, level})
 * level: 'full' | 'phone'. colors: {name:{color, inner}}.
 */
export function createSwordTrail({ THREE: T, scene, camera = null, colors = DEFAULT_COLORS, level = 'full' }) {
  const cfg = levelConfig(level);
  const meshes = [];
  const shader = (vs, fs) => new T.ShaderMaterial({
    vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: T.DoubleSide,
    toneMapped: false, premultipliedAlpha: true, blending: T.CustomBlending,
    blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor
  });
  const add = (m) => { m.frustumCulled = false; scene.add(m); meshes.push(m); return m; };
  const tmpColor = new T.Color();
  const rgbOf = (look, out) => { tmpColor.set((colors[look] || DEFAULT_COLORS.blue).color); out[0] = tmpColor.r; out[1] = tmpColor.g; out[2] = tmpColor.b; return out; };

  // Ribbons: two per hand, alternated so a new swing never erases the fading one.
  const ribbons = Array.from({ length: 4 }, () => Object.assign(createRibbon(cfg.capacity), { rgb: [1, 1, 1] }));
  const pens = [{ first: 0, slot: 1 }, { first: 2, slot: 1 }];
  const maxVerts = cfg.capacity * 4 * 2;
  const out = {
    pos: new Float32Array(maxVerts * 3), shade: new Float32Array(maxVerts * 3),
    params: new Float32Array(maxVerts * 3), idx: new Uint16Array(cfg.capacity * 4 * 6)
  };
  const geometry = new T.BufferGeometry();
  const posAttr = new T.BufferAttribute(out.pos, 3), shadeAttr = new T.BufferAttribute(out.shade, 3), paramAttr = new T.BufferAttribute(out.params, 3);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('shade', shadeAttr);
  geometry.setAttribute('params', paramAttr);
  geometry.setIndex(new T.BufferAttribute(out.idx, 1));
  geometry.setDrawRange(0, 0);
  add(new T.Mesh(geometry, shader(RIBBON_VS, ribbonFs(cfg.alpha))));

  // Marks: 0 lens cut (+ring when heavy), 1 thrust streak, 2 ring across the thrust, 3 burst.
  const pool = createPool(cfg.marks, () => ({ point: new T.Vector3(), along: new T.Vector3(1, 0, 0), age: 1, life: 1, heavy: false, kind: 0, length: 1, color: new T.Color() }));
  const plane = new T.PlaneGeometry();
  const info = new T.InstancedBufferAttribute(new Float32Array(cfg.marks * 3), 3);
  plane.setAttribute('info', info);
  const lenses = add(new T.InstancedMesh(plane, shader(MARK_VS, markFs(cfg.alpha)), cfg.marks));
  lenses.setColorAt(0, tmpColor.set(0xffffff));
  lenses.count = 0;

  const bits = Array.from({ length: cfg.sparks }, () => ({ p: new T.Vector3(), v: new T.Vector3(), age: 1 }));
  let bit = 0, streaks = null;
  if (cfg.sparks) {
    streaks = add(new T.InstancedMesh(new T.BoxGeometry(0.006, 0.006, 0.07),
      new T.MeshBasicMaterial({ color: 0xffdf9e, blending: T.AdditiveBlending, transparent: true, depthWrite: false }), cfg.sparks));
    streaks.count = 0;
  }

  const pen = new T.Object3D(), dest = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(), z = new T.Vector3(0, 0, 1);
  const side = new T.Vector3(), normal = new T.Vector3(), basis = new T.Matrix4();
  let time = 0;

  const arr = (v, o) => (Array.isArray(v) ? v : v.toArray(o));
  const hiltA = [0, 0, 0], tipA = [0, 0, 0];

  function spawn(kind, point, look, heavy, life) {
    const m = pool.take();
    m.kind = kind; m.heavy = !!heavy; m.age = 0; m.life = life;
    if (Array.isArray(point)) m.point.fromArray(point); else m.point.copy(point);
    rgbOf(look, hiltA); m.color.setRGB(hiltA[0], hiltA[1], hiltA[2]);
    return m;
  }
  function sparks(point, outDir, along, heavy) {
    if (!cfg.sparks) return;
    for (let i = 0; i < (heavy ? 26 : 14); i++) {
      const b = bits[bit]; bit = (bit + 1) % bits.length;
      b.age = 0; b.p.copy(point);
      b.v.copy(outDir).multiplyScalar(1.2 + Math.random() * 2.2).addScaledVector(along, 0.8 + Math.random() * 2.4);
      b.v.x += Math.random() * 1.6 - 0.8; b.v.y += Math.random() * 2.2 - 0.5; b.v.z += Math.random() * 1.6 - 0.8;
    }
  }

  return {
    /** Add the blade position this frame. opts: {hand:0|1}. Call end(hand) when the swing stops. */
    sample(hilt, tip, look, opts) {
      const hand = (opts && opts.hand) || 0, pn = pens[hand];
      let r = ribbons[pn.first + pn.slot];
      if (!r.active) {
        pn.slot = 1 - pn.slot; r = ribbons[pn.first + pn.slot];
        r.reset((colors[look] || DEFAULT_COLORS.blue).inner ?? 0.35);
        rgbOf(look, r.rgb);
      }
      r.push(arr(hilt, hiltA), arr(tip, tipA), time);
    },
    end(hand = 0) { const pn = pens[hand]; ribbons[pn.first + pn.slot].active = false; },
    /** Lens-shaped cut at a hit point; `along` is the blade travel direction; pass `outDir` (surface normal) for sparks. */
    mark(point, along, heavy, look = 'blue', outDir = null) {
      const m = spawn(0, point, look, heavy, markLife(heavy));
      if (Array.isArray(along)) m.along.fromArray(along); else m.along.copy(along);
      m.along.normalize();
      if (outDir) sparks(m.point, Array.isArray(outDir) ? dest.fromArray(outDir) : outDir, m.along, heavy);
    },
    /** Streak along the blade plus a burst at the tip; heavy adds a ring. */
    thrust(hilt, tip, look, heavy, beam = 1.2) {
      const m = spawn(1, hilt, look, heavy, thrustLife(heavy));
      if (Array.isArray(tip)) m.along.fromArray(tip); else m.along.copy(tip);
      m.along.sub(m.point); m.length = m.along.length() + beam; m.along.normalize();
      const tipPoint = dest.copy(m.point).addScaledVector(m.along, m.length - beam);
      m.point.addScaledVector(m.along, m.length * 0.5 + 0.2);
      const b = spawn(3, tipPoint, look, heavy, heavy ? 0.26 : 0.17);
      if (heavy && cfg.sparks) { const r = spawn(2, b.point, look, true, m.life); r.along.copy(m.along); }
    },
    update(dt, cam = camera) {
      time += dt;
      let v = 0, i = 0;
      for (let k = 0; k < ribbons.length; k++) {
        const res = buildRibbon(ribbons[k], ribbons[k].rgb, time, out, v, i);
        v = res.vertices; i = res.indices;
      }
      geometry.setDrawRange(0, i);
      posAttr.needsUpdate = shadeAttr.needsUpdate = paramAttr.needsUpdate = geometry.index.needsUpdate = true;
      if (!cam) return;
      right.setFromMatrixColumn(cam.matrixWorld, 0);
      up.setFromMatrixColumn(cam.matrixWorld, 1);
      lenses.count = 0;
      for (const m of pool.items) {
        if ((m.age += dt) >= m.life) continue;
        const n = lenses.count++;
        pen.position.copy(m.point);
        if (m.kind === 1) {
          normal.setFromMatrixPosition(cam.matrixWorld).sub(m.point);
          if (cam.isOrthographicCamera) normal.setFromMatrixColumn(cam.matrixWorld, 2);
          side.crossVectors(normal, m.along);
          if (side.lengthSq() < 1e-10) side.crossVectors(up, m.along);
          side.normalize(); normal.crossVectors(m.along, side);
          pen.quaternion.setFromRotationMatrix(basis.makeBasis(m.along, side, normal));
          pen.scale.set(m.length, m.heavy ? 0.26 : 0.16, 1);
        } else if (m.kind === 3) {
          pen.quaternion.setFromRotationMatrix(cam.matrixWorld);
          pen.scale.setScalar(m.heavy ? 2.6 : 1.7);
        } else if (m.kind === 2) {
          pen.quaternion.setFromUnitVectors(z, m.along);
          pen.scale.setScalar(0.7);
        } else {
          pen.quaternion.setFromRotationMatrix(cam.matrixWorld);
          pen.rotateOnAxis(z, Math.atan2(m.along.dot(up), m.along.dot(right)));
          pen.scale.setScalar(m.heavy ? 0.95 : 0.55);
        }
        pen.updateMatrix();
        lenses.setMatrixAt(n, pen.matrix);
        lenses.setColorAt(n, m.color);
        info.setXYZ(n, m.age / m.life, +m.heavy, m.kind);
      }
      info.needsUpdate = lenses.instanceMatrix.needsUpdate = true;
      if (lenses.instanceColor) lenses.instanceColor.needsUpdate = true;
      if (!streaks) return;
      streaks.count = 0;
      for (let k = 0; k < bits.length; k++) {
        const b = bits[k];
        if ((b.age += dt) >= 0.22) continue;
        b.v.y -= 9 * dt; b.p.addScaledVector(b.v, dt);
        pen.position.copy(b.p); pen.quaternion.identity();
        pen.lookAt(dest.copy(b.p).add(b.v));
        pen.scale.setScalar(1 - b.age / 0.22);
        pen.updateMatrix();
        streaks.setMatrixAt(streaks.count++, pen.matrix);
      }
      streaks.instanceMatrix.needsUpdate = true;
    },
    clear() {
      for (const r of ribbons) { r.size = 0; r.active = false; }
      for (const m of pool.items) m.age = m.life;
      for (const b of bits) b.age = 1;
      geometry.setDrawRange(0, 0); lenses.count = 0; if (streaks) streaks.count = 0;
    },
    dispose() {
      for (const m of meshes) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose?.(); }
      meshes.length = 0;
    },
    drawCalls: meshes.length
  };
}
