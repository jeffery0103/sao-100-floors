import * as T from 'three';

// Not switched to the shared sword trail (docs/shared/sword-trail, S33) on purpose:
// - The shared mark mesh draws only cuts, thrusts, rings and bursts. This floor's skills also draw the square/diamond,
//   star, ground waves, held points of light, edge-on lines and warning glints in the same instanced mesh. Wrapping the
//   shared module would need a second mesh for those: one more draw call whenever a skill lights up.
// - `calm` (half-strength light for still motion) has no shared equivalent.
// - The shared ribbon turns the blade by normalised lerp, this one by slerp, which keeps wide swings round.
// Same three draws as S33 'full' (ribbon, marks, sparks). Revisit when S33 takes extra mark kinds.

// The colours a move can give off. inner is where along the blade its trail begins.
export const looks = {
  kirito:{color:'#5ab8ff', inner:.35},
  asuna:{color:'#ffc8da', inner:.72},
  pale:{color:'#c4e4ff', inner:.35},
  ice:{color:'#7fe9ff', inner:.3},
  star:{color:'#a9d4ff', inner:.3},
  corona:{color:'#ffd27a', inner:.3},
  red:{color:'#ff5340', inner:.35},
  crimson:{color:'#ff2e4d', inner:.3},
  purple:{color:'#b884ff', inner:.35},
  storm:{color:'#8d8cff', inner:.35}
};

export function createStrikeFx(scene, {calm = false} = {}) {
  const vec = () => new T.Vector3();
  const shader = (vertexShader, fragmentShader) => new T.ShaderMaterial({
    vertexShader, fragmentShader, transparent:true, depthWrite:false, side:T.DoubleSide,
    forceSinglePass:true, toneMapped:false, premultipliedAlpha:true, blending:T.CustomBlending,
    blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor
  });
  function add(mesh) {
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }
  const capacity = 512;
  const ribbons = Array.from({length:4}, () => ({
    next:0, size:0, serial:0, style:looks.kirito, color:new T.Color(),
    samples:Array.from({length:capacity}, () => ({base:vec(), tip:vec(), time:0, head:0}))
  }));
  const geometry = new T.BufferGeometry();
  function attribute(name, size) {
    const attr = new T.Float32BufferAttribute(new Float32Array(capacity * 4 * size), size);
    geometry.setAttribute(name, attr);
    return attr;
  }
  const positions = attribute('position', 3), shades = attribute('shade', 3), params = attribute('params', 3);
  const indices = new Uint16Array(capacity * 12);
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  geometry.setDrawRange(0, 0);
  add(new T.Mesh(geometry, shader(`
    attribute vec3 shade, params;
    varying vec3 tint, p;
    void main(){ tint=shade; p=params; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, `
    varying vec3 tint, p;
    void main(){
      float streak=fract(sin(floor(p.x*23.)*78.23)*4375.5);
      float core=smoothstep(.85,.88,p.x);
      float a=mix(mix(.12,.65,smoothstep(0.,.88,p.x)),.95,core)*smoothstep(0.,.55,p.y)*p.z*${calm ? '.5' : '1.'};
      gl_FragColor=vec4(mix(tint*(.75+.25*streak),vec3(1.),core)*a*(1.+core*.6),a);
    }`)));
  const current = vec(), direction = vec();
  // One pen for each hand, which draws its two ribbons in turn.
  const pens = [0,2].map(first => ({first,slot:1,active:false,last:0,length:0,prev:vec(),older:vec(),dir:vec()}));
  const tangent = vec(), axis = vec(), interpolated = vec(), center = vec();
  const rotation = new T.Quaternion(), partial = new T.Quaternion();
  let time = 0;
  function trail(hilt, tip, look, hand = 0) {
    const own = pens[hand], {prev,older,dir} = own;
    current.fromArray(hilt);
    direction.fromArray(tip).sub(current);
    const length = direction.length();
    direction.normalize();
    if (!own.active) {
      own.slot = 1 - own.slot;
      const r = ribbons[own.first+own.slot];
      r.size = r.next = r.serial = 0;
      r.style = looks[look];
      r.color.set(r.style.color);
      prev.copy(current);
      older.copy(current);
      dir.copy(direction);
      own.length = length;
      own.last = time;
    }
    const r = ribbons[own.first+own.slot], steps = own.active ? 7 : 1, {last} = own;
    rotation.setFromUnitVectors(dir, direction);
    // Catmull-Rom endpoint tangents with a linearly extrapolated future hilt.
    tangent.subVectors(current, older).multiplyScalar(.5);
    axis.subVectors(current, prev);
    for (let i = 1; i <= steps; i++) {
      const u = i / steps, bend = u * (1-u) * (1-u);
      center.copy(prev).addScaledVector(axis, u-bend).addScaledVector(tangent, bend);
      partial.identity().slerp(rotation, u);
      interpolated.copy(dir).applyQuaternion(partial).multiplyScalar(own.length+(length-own.length)*u);
      const s = r.samples[r.next];
      s.tip.copy(center).add(interpolated);
      s.base.copy(center).addScaledVector(interpolated, r.style.inner);
      s.time = last+(time-last)*u;
      s.head = Math.min(1, r.serial++ / 2);
      r.next = (r.next+1)%capacity;
      r.size = Math.min(capacity, r.size+1);
    }
    older.copy(prev);
    prev.copy(current);
    dir.copy(direction);
    own.length = length;
    own.last = time;
    own.active = true;
  }
  const marks = Array.from({length:16}, () => ({point:vec(), along:vec(), age:1, life:.16, heavy:false, kind:0, length:1, sides:0, color:new T.Color()}));
  // Lights that stay have places of their own, so that the short ones never take them.
  const held = Array.from({length:12}, () => ({point:vec(), age:1, life:1, heavy:false, kind:8, color:new T.Color()}));
  const plane = new T.PlaneGeometry();
  const info = new T.InstancedBufferAttribute(new Float32Array((marks.length+held.length)*3), 3);
  plane.setAttribute('info', info);
  const lenses = add(new T.InstancedMesh(plane, shader(`
    attribute vec3 info;
    varying vec2 q; varying vec3 state;
    varying vec3 tint;
    void main(){q=uv*2.-1.; state=info; tint=instanceColor;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      // A thrust goes away from the camera behind the hero, so its light lies over the body.
      if(state.z>.5&&state.z<5.5||state.z>7.5) gl_Position.z=-.9*gl_Position.w;}`, `
    varying vec2 q; varying vec3 state;
    varying vec3 tint;
    float lens(vec2 p){
      float t=state.x;
      float reach=.03+.97*smoothstep(0.,.15,t);
      float back=mix(-reach,reach,smoothstep(.65,1.,t));
      float x=(2.*p.x-back-reach)/max(.001,reach-back);
      float width=.07*max(0.,1.-x*x)*(1.-smoothstep(.15,1.,t));
      return clamp((width-abs(p.y))/max(.001,fwidth(p.y)),0.,1.)*
        (1.+.6*(1.-smoothstep(.15,.72,abs(p.y)/max(.0001,width))));
    }
    void main(){
      float t=state.x;
      float ring=1.-smoothstep(.018,.05,abs(length(q)-(.09+.88*t)));
      float light;
      if(state.z>7.5){
        // A point of light with four thin rays.
        vec2 s=abs(q);
        float ray=max((1.-smoothstep(0.,.05,s.x))*(1.-s.y),(1.-smoothstep(0.,.05,s.y))*(1.-s.x));
        light=(1.7*(1.-smoothstep(.04,.3,length(q)))+.8*ray*ray)*(1.-smoothstep(.75,1.,t));
      }else if(state.z>5.5){
        // A wave over the ground: a plain ring with forks of lightning, or one with the teeth of a saw.
        float r=length(q), a=atan(q.y,q.x)/6.2832, saw=step(6.5,state.z);
        float tooth=abs(fract(a*18.)-.5)*2., fork=abs(fract(a*7.+.18*sin(r*21.)+.06*sin(r*47.))-.5)*2.;
        float front=mix(.12,.88,1.-(1.-t)*(1.-t))+saw*.1*(tooth-.5);
        float wave=(1.-smoothstep(0.,.035+.02*saw,abs(r-front)))*1.5+(1.-smoothstep(0.,.3,front-r))*step(r,front)*.45;
        float bolt=(1.-saw)*(1.-smoothstep(.02,.1,fork*(.3+r)))*step(r,front)*smoothstep(.03,.12,r)*1.5;
        light=max(wave,bolt)*(1.-smoothstep(.45,1.,t))*(1.-smoothstep(.96,1.,r));
      }else if(state.z>4.5){
        // A five-pointed star that opens, then thins out.
        float r=length(q), a=(.5-abs(fract(atan(q.x,q.y)*5./6.2832)-.5))*1.2566;
        float edge=.2122/(.2234*cos(a)+.6426*sin(a))*smoothstep(-.15,.3,t);
        light=(1.-smoothstep(.0,.07,abs(r-edge)))*1.5*(1.-smoothstep(.35,1.,t))+(1.-smoothstep(0.,edge,r))*.8*(1.-smoothstep(0.,.6,t));
      }else if(state.z>3.5){
        // A square, one side for each hit so far. The newest side runs along its edge, and the last hit throws it outwards.
        float sides=state.y, wide=.62+.3*step(3.5,sides)*smoothstep(.1,1.,t), far=max(abs(q.x),abs(q.y));
        vec2 s=q/wide;
        float side=abs(q.y)>abs(q.x) ? (q.y<0. ? 0. : 2.) : (q.x>0. ? 1. : 3.);
        float along=(side<.5 ? s.x : side<1.5 ? s.y : side<2.5 ? -s.x : -s.y)*.5+.5;
        float drawn=step(side+.5,sides)*(side+1.5>sides ? step(along,smoothstep(0.,.22,t)*1.02) : 1.);
        float off=abs(far-wide);
        light=drawn*(1.6*(1.-smoothstep(.0,.028,off))+.5*(1.-smoothstep(0.,.14,off)))*(1.-smoothstep(.55,1.,t));
      }else if(state.z>2.5){
        float r=length(q), head=mix(.2,1.,smoothstep(0.,.35,t)), tail=.1+.85*smoothstep(.25,1.,t);
        float turn=atan(q.y,q.x)*(state.y>.5 ? 13. : 9.)/6.2832+.13;
        float uneven=fract(sin(floor(turn+.5)*12.9)*437.5);
        float ray=1.-smoothstep(.02,.1,abs(fract(turn+.5)-.5)*(.5+r));
        r/=.55+.45*uneven;
        light=1.5*ray*smoothstep(tail,tail+.2,r)*(1.-smoothstep(head-.3,head,r))+1.6*(1.-smoothstep(.02,.13,r))*(1.-t);
      }else if(state.z>1.5){
        light=ring*(1.-t);
      }else if(state.z>.5){
        float head=mix(-.9,1.,smoothstep(0.,.3,t));
        float width=min(1.,max(0.,(head-q.x)*4.));
        light=(1.-smoothstep(.5,1.,abs(q.y)/max(.001,width)))*
          smoothstep(-1.,-.5,q.x-2.*smoothstep(.3,1.,t))*
          step(q.x,head)*(.8+.8*(1.-smoothstep(.15,.65,abs(q.y)/max(.001,width))));
      }else{
        light=max(lens(q),state.y*lens(mat2(.342,-.940,.940,.342)*q/.6));
        light=max(light,${calm ? '0.' : '1.'}*ring*state.y*(1.-t)*.82);
      }
      float a=min(1.,light)*(state.z>.5 ? ${calm ? '.5' : '1.'} : 1.);
      gl_FragColor=vec4(mix(tint,vec3(1.),smoothstep(1.,1.55,light))*a,a);
    }`), marks.length+held.length));
  lenses.setColorAt(0, marks[0].color);
  lenses.count = 0;
  let mark = 0, bit = 0, place = 0, figure;
  const bits = Array.from({length:156}, () => ({p:vec(), v:vec(), age:1}));
  const streaks = add(new T.InstancedMesh(new T.BoxGeometry(.006,.006,.07),
    new T.MeshBasicMaterial({color:0xffdf9e, blending:T.AdditiveBlending, transparent:true, depthWrite:false}), bits.length));
  streaks.count = 0;
  const pen = new T.Object3D(), dest = vec(), right = vec(), up = vec(), z = vec().set(0,0,1);
  const side = vec(), normal = vec(), basis = new T.Matrix4();
  function update(dt, camera) {
    time += dt;
    let vertex = 0, index = 0;
    for (let k = 0; k < ribbons.length; k++) {
      const r = ribbons[k];
      let first = true;
      for (let j = 0; j < r.size; j++) {
        const s = r.samples[(r.next-r.size+j+capacity)%capacity];
        const fade = 1-(time-s.time)/.16;
        if (fade <= 0) continue;
        dest.copy(s.tip).lerp(s.base, fade);
        positions.setXYZ(vertex, dest.x,dest.y,dest.z);
        positions.setXYZ(vertex+1, s.tip.x,s.tip.y,s.tip.z);
        for (let e = 0; e < 2; e++) {
          shades.setXYZ(vertex+e,r.color.r,r.color.g,r.color.b);
          params.setXYZ(vertex+e,e,fade,s.head);
        }
        if (!first) {
          indices[index++] = vertex-2; indices[index++] = vertex-1; indices[index++] = vertex;
          indices[index++] = vertex; indices[index++] = vertex-1; indices[index++] = vertex+1;
        }
        first = false;
        vertex += 2;
      }
    }
    geometry.setDrawRange(0,index);
    positions.needsUpdate = shades.needsUpdate = params.needsUpdate = geometry.index.needsUpdate = true;
    right.setFromMatrixColumn(camera.matrixWorld,0);
    up.setFromMatrixColumn(camera.matrixWorld,1);
    lenses.count = 0;
    for (const m of [...marks,...held]) {
      if ((m.age += dt) >= m.life) continue;
      const n = lenses.count++;
      pen.position.copy(m.point);
      if (m.kind === 8) {
        pen.quaternion.setFromRotationMatrix(camera.matrixWorld);
        pen.scale.setScalar(.6);
      } else if (m.kind === 1) {
        normal.setFromMatrixPosition(camera.matrixWorld).sub(m.point);
        if (camera.isOrthographicCamera) normal.setFromMatrixColumn(camera.matrixWorld,2);
        side.crossVectors(normal,m.along);
        if (side.lengthSq() < 1e-10) side.crossVectors(up,m.along);
        side.normalize();
        normal.crossVectors(m.along,side);
        pen.quaternion.setFromRotationMatrix(basis.makeBasis(m.along,side,normal));
        pen.scale.set(m.length,m.heavy ? .26 : .16,1);
      } else if (m.kind > 5) {
        pen.quaternion.setFromUnitVectors(z,up.set(0,1,0));
        up.setFromMatrixColumn(camera.matrixWorld,1);
        pen.scale.setScalar(m.length);
      } else if (m.kind > 3) {
        pen.quaternion.setFromRotationMatrix(camera.matrixWorld);
        if (m.tilt) pen.rotateOnAxis(z,m.tilt);
        pen.scale.setScalar(m.length);
      } else if (m.kind === 3) {
        pen.quaternion.setFromRotationMatrix(camera.matrixWorld);
        pen.scale.setScalar(m.heavy ? 2.6 : 1.7);
      } else if (m.kind === 2) {
        pen.quaternion.setFromUnitVectors(z,m.along);
        pen.scale.setScalar(m.wide ?? .7);
      } else {
        pen.quaternion.setFromRotationMatrix(camera.matrixWorld);
        pen.rotateOnAxis(z, Math.atan2(m.along.dot(up),m.along.dot(right)));
        pen.scale.setScalar(m.wide ?? (m.heavy ? .95 : .55));
      }
      pen.updateMatrix();
      lenses.setMatrixAt(n,pen.matrix);
      lenses.setColorAt(n,m.color);
      info.setXYZ(n,m.age/m.life,m.kind === 4 ? m.sides : +m.heavy,m.kind);
    }
    info.needsUpdate = lenses.instanceMatrix.needsUpdate = lenses.instanceColor.needsUpdate = true;
    streaks.count = 0;
    for (let i = 0; i < bits.length; i++) {
      const b = bits[i];
      if ((b.age += dt) >= .22) continue;
      b.v.y -= 9*dt;
      b.p.addScaledVector(b.v,dt);
      pen.position.copy(b.p);
      pen.lookAt(dest.copy(b.p).add(b.v));
      pen.scale.setScalar(1-b.age/.22);
      pen.updateMatrix();
      streaks.setMatrixAt(streaks.count++,pen.matrix);
    }
    streaks.instanceMatrix.needsUpdate = true;
  }
  return {
    trail, update,
    cut(hand = 0) { pens[hand].active = false; },
    // `beam` is how far the light goes beyond the point.
    thrust(hilt, tip, look, heavy, beam = 1.2) {
      const m = marks[mark];
      mark = (mark+1)%marks.length;
      m.point.fromArray(hilt);
      m.along.fromArray(tip).sub(m.point);
      m.length = m.along.length()+beam;
      m.along.normalize();
      m.point.addScaledVector(m.along,m.length*.5+.2);
      m.kind = 1;
      m.age = 0;
      m.heavy = !!heavy;
      m.life = heavy ? .2 : .14;
      m.color.set(looks[look].color);
      if (!calm) {
        const burst = marks[mark];
        mark = (mark+1)%marks.length;
        burst.kind = 3;
        burst.point.fromArray(tip);
        burst.life = heavy ? .26 : .17;
        burst.age = 0;
        burst.heavy = !!heavy;
        burst.color.copy(m.color);
      }
      if (heavy && !calm) {
        const ring = marks[mark];
        mark = (mark+1)%marks.length;
        ring.kind = 2;
        ring.wide = undefined;
        ring.point.fromArray(tip);
        ring.along.copy(m.along);
        ring.life = m.life;
        ring.age = 0;
        ring.color.copy(m.color);
      }
    },
    // A red glint where a blow is coming from.
    warn(point) {
      const m = marks[mark];
      mark = (mark+1)%marks.length;
      m.kind = 3;
      m.point.fromArray(point);
      m.color.set('#ff5a3c');
      m.heavy = false;
      m.life = .3;
      m.age = 0;
    },
    // A tall streak through the target, `angle` degrees over to the right, for cuts the camera sees from their edge.
    line(point, angle, look) {
      const m = marks[mark], a = angle*Math.PI/180;
      mark = (mark+1)%marks.length;
      Object.assign(m,{kind:0,heavy:false,life:.26,age:0,wide:2.5});
      m.point.fromArray(point);
      m.along.copy(up).multiplyScalar(Math.cos(a)).addScaledVector(right,Math.sin(a));
      m.color.set(looks[look].color);
    },
    // A hoop of light left behind by a leap.
    ring(point, yaw, look) {
      const m = marks[mark];
      mark = (mark+1)%marks.length;
      Object.assign(m,{kind:2,heavy:false,life:.36,age:0,wide:1.5});
      m.point.fromArray(point);
      m.along.set(-Math.cos(yaw),0,Math.sin(yaw));
      m.color.set(looks[look].color);
    },
    // A point of light that stays for so many seconds.
    star(point, life, look) {
      const m = held[place];
      place = (place+1)%held.length;
      m.point.fromArray(point);
      m.age = 0;
      m.life = life;
      m.color.set(looks[look].color);
    },
    // Runs over the ground around a point as far as `reach`.
    wave(name, point, reach, look) {
      const m = marks[mark];
      mark = (mark+1)%marks.length;
      Object.assign(m,{kind:name === 'saw' ? 7 : 6,length:reach*2.2,life:name === 'saw' ? .6 : .45,age:0,heavy:true});
      m.point.fromArray(point);
      m.color.set(looks[look].color);
    },
    // The light of the strongest skill for hit i of n: the square at `point` grows a side, and stands on a corner as a diamond.
    // A star opens there.
    figure(name, point, i, n, look) {
      if (!i || name === 'star') {
        figure = marks[mark];
        mark = (mark+1)%marks.length;
      }
      const last = i === n-1;
      figure.point.fromArray(point);
      figure.kind = name === 'star' ? 5 : 4;
      figure.sides = i+1;
      figure.tilt = name === 'diamond' ? Math.PI/4 : 0;
      figure.length = name === 'star' ? last ? 2.6 : 1.1 : 2.5;
      figure.life = name === 'star' ? last ? .5 : .28 : last ? .55 : .5;
      figure.age = 0;
      figure.heavy = last;
      figure.color.set(looks[look].color);
    },
    slash(point, along, out, look, heavy) {
      const m = marks[mark];
      mark = (mark+1)%marks.length;
      m.kind = 0;
      m.wide = undefined;
      m.point.copy(point);
      m.along.copy(along);
      m.color.set(looks[look].color);
      m.heavy = !!heavy;
      m.life = heavy ? .24 : .16;
      m.age = 0;
    },
    sparks(point, out, along, heavy) {
      if (calm) return;
      for (let i = 0; i < (heavy ? 26 : 14); i++) {
        const b = bits[bit];
        bit = (bit+1)%bits.length;
        b.age = 0;
        b.p.copy(point);
        b.v.copy(out).multiplyScalar(1.2+Math.random()*2.2).addScaledVector(along,.8+Math.random()*2.4);
        b.v.x += Math.random()*1.6-.8;
        b.v.y += Math.random()*2.2-.5;
        b.v.z += Math.random()*1.6-.8;
      }
    },
    clear() {
      for (const own of pens) own.active = false;
      for (const r of ribbons) r.size = 0;
      for (const m of [...marks,...held]) m.age = m.life;
      for (const b of bits) b.age = 1;
      geometry.setDrawRange(0,0);
      lenses.count = streaks.count = 0;
    }
  };
}
