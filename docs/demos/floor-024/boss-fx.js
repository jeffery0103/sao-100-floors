import * as T from 'three';

// What the guardian sets going on the floor: the ring of the bell quake and the wall of water, and their warnings. Two meshes,
// drawn only while they are needed. Without lights: the foam is added to the picture.
const foam = 0xdff7ff;
const ringShader = {
  uniforms:{uRadius:{value:0},uWidth:{value:.6},uSize:{value:1},uStrength:{value:0},uTime:{value:0},uColor:{value:new T.Color(foam)}},
  vertexShader:'uniform float uSize; varying vec2 vAt; void main(){ vAt=position.xy*uSize; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:`uniform float uRadius,uWidth,uStrength,uTime; uniform vec3 uColor; varying vec2 vAt;
    void main(){
      float r=length(vAt), a=atan(vAt.y,vAt.x), edge=abs(r-uRadius)/(uWidth*.5);
      float band=1.-smoothstep(.55,1.,edge), crest=.75+.25*sin(a*23.+uTime*7.)*sin(a*9.-uTime*3.);
      float trail=r<uRadius ? exp(-(uRadius-r)*1.6)*.35 : 0.;
      float alpha=min(1.,(band*crest+trail)*uStrength);
      gl_FragColor=vec4(uColor*alpha,alpha);
    }`
};
const wallShader = {
  uniforms:{uTime:{value:0},uStrength:{value:0},uColor:{value:new T.Color(foam)},uDeep:{value:new T.Color(0x2c6f86)}},
  vertexShader:`uniform float uTime; varying vec2 vUv;
    void main(){ vUv=uv; vec3 p=position; p.z+=sin(uv.x*60.+uTime*5.)*.12*uv.y+(uv.y*uv.y)*.45; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
  fragmentShader:`uniform float uTime,uStrength; uniform vec3 uColor,uDeep; varying vec2 vUv;
    void main(){
      float streak=.5+.5*sin(vUv.x*180.+sin(vUv.x*31.)*4.-vUv.y*9.+uTime*11.);
      float top=smoothstep(.62,.98,vUv.y), body=mix(.55,.95,vUv.y);
      vec3 c=mix(uDeep,uColor,clamp(top+streak*.35*vUv.y,0.,1.));
      float alpha=uStrength*body*(.75+.25*streak);
      gl_FragColor=vec4(c*alpha,alpha);
    }`
};
const markShader = {
  vertexShader:`attribute vec4 aState; varying vec2 vUv; varying vec4 vState; varying float vExtent,vWidth;
    void main(){
      vUv=uv; vState=aState; vExtent=length(instanceMatrix[1].xyz); vWidth=length(instanceMatrix[0].xyz);
      if(aState.x>1.5&&aState.x<3.5){
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        vec2 size=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
        gl_Position=projectionMatrix*(center+vec4(position.xy*size,0.,0.));
      }else gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
  fragmentShader:`uniform float uTime; varying vec2 vUv; varying vec4 vState; varying float vExtent,vWidth;
    void main(){
      float kind=vState.x, k=vState.y, age=vState.z, strength=vState.w;
      vec2 q=vUv*2.-1.;
      float lane=1.-smoothstep(.38,.72,abs(q.x));
      float travel=vUv.y*vExtent;
      float flowline=.5+.5*sin(travel*2.4-uTime*5.+sin(q.x*13.)*1.5);
      float arrowSpacing=7., arrowPhase=mod(travel-uTime*1.6,arrowSpacing);
      float behind=arrowPhase-arrowSpacing, arrowSpan=min(vWidth*.38,2.5);
      float arrowEdge=abs(abs(q.x)*vWidth*.5-arrowSpan*(-behind*.5));
      float arrowArms=(1.-smoothstep(.10,.26,arrowEdge))*step(arrowSpacing-2.,arrowPhase);
      float arrowTip=(1.-smoothstep(.12,.3,arrowPhase))*(1.-smoothstep(.10,.26,abs(q.x)*vWidth*.5));
      float arrows=max(arrowArms,arrowTip);
      float crossMeters=q.x*vWidth*.5;
      float currentLane=floor((crossMeters+2.)/4.);
      float laneCross=mod(crossMeters+2.,4.)-2.;
      float currentTravel=travel-uTime*2.4+mod(currentLane,2.)*3.5;
      float currentPhase=mod(currentTravel,7.);
      float stream=1.-smoothstep(1.25,1.65,abs(currentPhase-3.5));
      stream*=1.-smoothstep(.1,.25,abs(laneCross));
      float currentArrowAlong=currentPhase-6.;
      float currentArrowEdge=abs(abs(laneCross)-(-currentArrowAlong)*.85);
      float currentArrow=(1.-smoothstep(.10,.26,currentArrowEdge))*
        step(-.9,currentArrowAlong)*(1.-step(0.,currentArrowAlong));
      float edgeFade=smoothstep(0.,2.5,(1.-abs(q.x))*vWidth*.5)*
        smoothstep(0.,2.5,(1.-abs(q.y))*vExtent);
      float ring=1.-smoothstep(.025,.11,abs(length(q)-(.12+.86*age)));
      float angle=atan(q.y,q.x);
      float arcMask=smoothstep(-1.6,-1.3,angle)*(1.-smoothstep(1.3,1.6,angle));
      float arc=(1.-smoothstep(.04,.13,abs(length(q)-.78)))*arcMask;
      float flash=(1.-smoothstep(.08,.72,length(q)))*(1.-smoothstep(.2,.48,age));
      float phaseRing=1.-smoothstep(.06,.17,abs(length(q)-(.08+.9*age)));
      float light=0.;
      if(kind<.5) light=lane*(.18+.2*flowline+.85*arrows)*k;
      else if(kind<1.5) light=(.025+.18*stream+.9*currentArrow)*edgeFade*k;
      else if(kind<2.5) light=arc*k*.35;
      else if(kind<3.5) light=(ring*1.15+flash)*(1.-smoothstep(.75,1.,age));
      else light=phaseRing*(1.-smoothstep(.82,1.,age));
      float a=clamp(light,0.,1.)*strength;
      vec3 tint=kind>1.5&&kind<2.5 ? vec3(1.,.72,.38) : vec3(.38,.86,.96);
      if(kind>3.5) tint=vec3(.72,.96,1.);
      gl_FragColor=vec4(tint*a,a);
    }`
};

export function createBossFx(scene,{calm=false}={}) {
  const shader=(definition) => new T.ShaderMaterial({
    ...definition,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
    premultipliedAlpha:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor
  });
  const ring=new T.Mesh(new T.PlaneGeometry(1,1),shader({...ringShader,uniforms:T.UniformsUtils.clone(ringShader.uniforms)}));
  const wall=new T.Mesh(new T.PlaneGeometry(1,1,48,6).translate(0,.5,0),shader({...wallShader,uniforms:T.UniformsUtils.clone(wallShader.uniforms)}));
  for (const mesh of [ring,wall]) { mesh.visible=false; mesh.frustumCulled=false; mesh.renderOrder=3; scene.add(mesh); }
  ring.rotation.x=-Math.PI/2;

  const slots=Array.from({length:15},(_,i)=>({active:false,kind:i<3?i:-1,point:new T.Vector3(),age:0,life:1,width:1,length:1,yaw:0,k:0,strength:1}));
  const geometry=new T.PlaneGeometry(1,1);
  const states=new T.InstancedBufferAttribute(new Float32Array(slots.length*4),4);
  geometry.setAttribute('aState',states);
  const instances=new T.InstancedMesh(geometry,shader({uniforms:{uTime:{value:0}},...markShader}),slots.length);
  instances.visible=false; instances.frustumCulled=false; instances.renderOrder=4; scene.add(instances);
  const pen=new T.Object3D(),basis=new T.Matrix4(),forward=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3(0,1,0);
  let next=3;
  const calmAlpha=calm?.5:1;

  function setSlot(slot,kind,x,y,z,width,length,yaw,k,time) {
    slot.kind=kind; slot.active=k>0; slot.point.set(x,y,z); slot.width=width; slot.length=length;
    slot.yaw=yaw; slot.k=T.MathUtils.clamp(k,0,1);
    instances.material.uniforms.uTime.value=time;
  }
  function transient(kind,x,y,z,size,strength=1) {
    const slot=slots[next]; next=next===slots.length-1?3:next+1;
    Object.assign(slot,{active:true,kind,age:0,life:kind===3?.38:1.15,width:size,length:size,k:1,strength:T.MathUtils.clamp(strength,0,1)});
    slot.point.set(x,y,z);
  }

  return {
    // radius in metres, strength 0 to 1; 0 hides it.
    // Width is metres and time drives the ring shader.
    ring(x,y,z,radius,width,strength,time) {
      ring.visible=strength>0;
      if (!ring.visible) return;
      const size=2*(radius+width+3),u=ring.material.uniforms;
      ring.position.set(x,y+.04,z); ring.scale.set(size,size,1);
      u.uRadius.value=radius; u.uWidth.value=width; u.uSize.value=size; u.uStrength.value=strength*calmAlpha; u.uTime.value=time;
    },
    // A wall across the floor: its middle, the way it runs, how wide and high.
    // yaw orients its span and time moves the foam.
    wall(x,y,z,yaw,width,high,strength,time) {
      wall.visible=strength>0;
      if (!wall.visible) return;
      wall.position.set(x,y,z); wall.rotation.y=yaw; wall.scale.set(width,high,1);
      wall.material.uniforms.uTime.value=time; wall.material.uniforms.uStrength.value=strength*calmAlpha;
    },
    // Start point in metres; yaw 0 is south and 1.57 east; k fades 0–1, time moves the chevrons.
    lane(x,y,z,yaw,length,width,k,time) {
      setSlot(slots[0],0,x+Math.sin(yaw)*length*.5,y+.035,z+Math.cos(yaw)*length*.5,width,length,yaw,k,time);
    },
    // Center in metres; width crosses flow, depth follows yaw (0 south, 1.57 east); k fades 0–1 and time animates it.
    current(x,y,z,yaw,width,depth,k,time) {
      setSlot(slots[1],1,x,y+.04,z,width,depth,yaw,k,time);
    },
    // Camera-facing claw arc at the given point; k raises brightness from 0 to 1 without pulsing, time keeps its shader clock.
    edge(x,y,z,size,k,time) {
      setSlot(slots[2],2,x,y,z,size,size,0,k,time);
    },
    // Camera-facing shell or water response; strength is clamped to 0–1.
    hit(x,y,z,strength) {
      if (strength>0) transient(3,x,y,z,1.8,strength);
    },
    // Ground ring for the phase-change slam; update(dt) advances and expires it.
    phase(x,y,z) {
      transient(4,x,y+.04,z,12,1);
    },
    update(dt) {
      for (let i=3;i<slots.length;i++) {
        const slot=slots[i];
        if (slot.active && (slot.age+=dt)>=slot.life) slot.active=false;
      }
      let count=0;
      for (const slot of slots) {
        if (!slot.active) continue;
        const index=count++;
        pen.position.copy(slot.point);
        const billboard=slot.kind===2||slot.kind===3;
        if (billboard) pen.quaternion.identity();
        else {
          forward.set(Math.sin(slot.yaw),0,Math.cos(slot.yaw));
          right.set(-Math.cos(slot.yaw),0,Math.sin(slot.yaw));
          pen.quaternion.setFromRotationMatrix(basis.makeBasis(right,forward,up));
        }
        pen.scale.set(slot.width,slot.length,1);
        pen.updateMatrix();
        instances.setMatrixAt(index,pen.matrix);
        const progress=slot.kind<3?slot.k:slot.age/slot.life;
        states.setXYZW(index,slot.kind,progress,slot.age/slot.life,slot.strength*calmAlpha);
      }
      instances.count=count; instances.visible=count>0;
      instances.instanceMatrix.needsUpdate=true; states.needsUpdate=true;
    },
    dispose() {
      for (const mesh of [ring,wall,instances]) scene.remove(mesh);
      ring.geometry.dispose(); ring.material.dispose();
      wall.geometry.dispose(); wall.material.dispose();
      geometry.dispose(); instances.material.dispose(); instances.dispose();
    }
  };
}
