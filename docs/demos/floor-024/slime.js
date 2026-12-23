// Tide Clot: the look of its water and of the things inside. The shape and the clips come from slime.glb.
import * as T from 'three';

const paint = hex => { const {r,g,b} = new T.Color(hex); return `vec3(${[r,g,b].map(v => v.toFixed(4))})`; };
// The whole slime is drawn as if 10 cm nearer, so uneven ground under the sole does not shine through the water.
const nearer = `vec4 nearer=projectionMatrix*(mvPosition+vec4(0.,0.,.10,0.));
      gl_Position.z=nearer.z/nearer.w*gl_Position.w;`;
const level = new T.Vector3(.25,1,.15).normalize();

// The drawing is laid over the ball as the camera sees it, in the resting shape: `at` runs from -1 to 1 across and up.
// A squashed body therefore stretches its highlight and its tones instead of letting them slide.
const waterHead = `
  uniform vec3 eyeRest,acrossRest,upRest,core,ink;
  uniform float light;
  varying vec3 restPoint,restNormal,worldPoint,worldNormal;
  varying vec4 info;
  void lay(inout vec4 to,vec3 c,float a){ float o=a+to.a*(1.-a); to.rgb=(c*a+to.rgb*to.a*(1.-a))/max(o,.0001); to.a=o; }
  float pixel;
  // 1 where the distance x is negative, with an edge one pixel wide.
  float cut(float x){ return clamp(.5-x/pixel,0.,1.); }
  float egg(vec2 p,vec2 c,vec2 r){ return (length((p-c)/r)-1.)*min(r.x,r.y); }
`;
const waterBody = `
  vec3 sight=normalize(worldPoint-cameraPosition), own=vec3(0.);
  vec2 at=vec2(dot(restPoint,acrossRest),dot(restPoint,upRest));
  // The size of a pixel comes from the sight line: the surface itself runs away at its rim.
  pixel=max(length(dFdx(sight))*distance(worldPoint,cameraPosition)/.475,.0001);
  float high=at.y*.5+.5, kind=info.x;
  vec4 sheet=vec4(0.);
  if (kind>1.5) {
    float r=length(info.yz), edge=fwidth(r);
    if (r>1.) discard;
    float ring=smoothstep(.80-edge,.80+edge,r), spark=1.-smoothstep(.24-edge,.24+edge,length(info.yz-vec2(-.36,.36)));
    sheet=vec4(mix(${paint('#8fd6cc')},${paint('#e9fffa')},max(ring,spark)),mix(.30,.95,max(ring,spark)));
  } else {
    float facing=abs(dot(normalize(worldNormal),sight)), rim=facing*facing;
    float step_=max(length(vec2(dFdx(rim),dFdy(rim))),.0001), line=clamp(.5+(max(1.3,.0178/pixel)-rim/step_)/1.4,0.,1.);
    vec3 toCore=core-cameraPosition;
    float off=length(toCore-sight*dot(toCore,sight));
    float glow=light*(.20*smoothstep(.34,.10,off)+.48*smoothstep(.19,.06,off));
    if (kind<.5) {
      vec3 c=${paint('#4aa09e')};
      c=mix(c,${paint('#3c8189')},cut(egg(at,vec2(.16,-.20),vec2(.98,1.04))));
      c=mix(c,${paint('#336e78')},cut(egg(at,vec2(.06,-.10),vec2(.74,.78))));
      c=mix(c,${paint('#2f606b')},.55*cut(high-.128-.055*at.x-.187*at.x*at.x));
      float floor_=.75*cut(max(.0325+.12*at.x*at.x-high,high-.072-.078*at.x*at.x));
      c=mix(c,${paint('#7cdcc6')},floor_);
      float g=clamp(glow,0.,.94);
      c=mix(c,mix(${paint('#8cc79c')},${paint('#e3cf86')},smoothstep(.15,.6,g)),g);
      own=c*(g*g*.45+.10*floor_);
      float halo=smoothstep(.0055,.0030,abs(off-.088))*min(light,1.);
      c=mix(c,${paint('#ffe9b8')},.8*halo);
      own+=.35*halo*${paint('#ffe9b8')};
      sheet=vec4(c,.94);
    } else {
      sheet=vec4(${paint('#40999c')},.14);
      lay(sheet,${paint('#ffe2ac')},clamp(glow*.22,0.,.5));
      own=${paint('#ffe2ac')}*glow*.06;
      float far=sqrt(max(1.-rim,0.));
      float crown=cut(1.-.105*smoothstep(-.10,.95,at.y)-far);
      lay(sheet,${paint('#a4f6e4')},crown);
      own+=crown*${paint('#a4f6e4')}*.13;
      // The window: one broad stroke with a round foot and a pointed head, a drop below it, a thin arc opposite.
      float stroke=9.;
      vec3 from=vec3(-.62,.17,.083);
      for (int i=1;i<8;i++) {
        float t=float(i)/7.;
        vec3 to=vec3(mix(mix(vec2(-.62,.17),vec2(-.50,.68),t),mix(vec2(-.50,.68),vec2(-.22,.81),t),t),.083*min(1.,pow((1.-t)/.45,.85)));
        vec2 way=to.xy-from.xy;
        float k=clamp(dot(at-from.xy,way)/dot(way,way),0.,1.);
        stroke=min(stroke,length(at-from.xy-way*k)-mix(from.z,to.z,k));
        from=to;
      }
      float white=max(cut(stroke),cut(egg(at,vec2(-.60,-.10),vec2(.045,.068))));
      lay(sheet,vec3(1.),.94*white);
      own=mix(own,vec3(.45),white);
      float low=atan(at.y,at.x), bow=clamp((low+1.00)/.68,0.,1.);
      float arc=length(at-vec2(cos(mix(-1.00,-.32,bow)),sin(mix(-1.00,-.32,bow)))*(.955-.07*bow*bow))-.014;
      lay(sheet,${paint('#e8fffa')},.8*cut(arc));
    }
    lay(sheet,ink,line);
    own*=1.-line;
  }
  diffuseColor=sheet;
`;

function dressWater(mesh, bones, state) {
  const inverse = name => mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(bones[name])];
  const uniforms = {eyeRest:{value:new T.Vector3()},acrossRest:{value:new T.Vector3()},upRest:{value:new T.Vector3()},
    core:state.core,light:state.light,ink:{value:new T.Color('#26484f')},seconds:state.seconds};
  const material = new T.MeshLambertMaterial({transparent:true});
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms,{level:{value:level}});
    shader.vertexShader = `attribute vec4 _info;
uniform float seconds;
varying vec3 restPoint,restNormal,worldPoint,worldNormal;
varying vec4 info;
// How fast the shares of base, middle and top change over the height (joints 1, 2 and 3, see share() in the motion script).
float change(float joint,float s){ return 2./.85*(joint<.5 || joint>3.5 ? 0. : joint<1.5 ? s-1. : joint<2.5 ? 1.-2.*s : s); }
` + shader.vertexShader.replace('#include <project_vertex>',`
      info=_info;
      vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
      restPoint=(position-vec3(0.,.425,0.))/vec3(.475,.425,.475);
      restNormal=normal;
      if (_info.x>1.5) {
        // Bubbles climb a little, turn to the camera and vanish before they reach the wall.
        float way=fract(seconds*.11+fract(dot(position,vec3(17.3,9.1,23.7))));
        transformed.y+=(way-.5)*.16;
        vec3 middle=(modelMatrix*vec4(transformed,1.)).xyz;
        float size=_info.w*smoothstep(0.,.15,way)*smoothstep(1.,.88,way)*length(mat3(skinMatrix)[0]);
        mvPosition=viewMatrix*vec4(middle,1.);
        mvPosition.xy+=_info.yz*size;
        worldPoint=middle;
        worldNormal=vec3(0.,1.,0.);
      } else {
        worldPoint=(modelMatrix*vec4(transformed,1.)).xyz;
        // three.js turns normals with the plain bone matrix. A squashed body needs the true change of its surface.
        // skinMatrix already leads back to the space of the mesh, the single bones lead to the world.
        mat3 m=mat3(skinMatrix);
        vec4 p=bindMatrix*vec4(position,1.), home=modelMatrix*skinMatrix*p;
        float s=clamp(position.y/.85,0.,1.);
        m[1]+=mat3(bindMatrixInverse)*(change(skinIndex.x,s)*(boneMatX*p-home)+change(skinIndex.y,s)*(boneMatY*p-home)
          +change(skinIndex.z,s)*(boneMatZ*p-home)+change(skinIndex.w,s)*(boneMatW*p-home)).xyz;
        worldNormal=mat3(modelMatrix)*(mat3(cross(m[1],m[2]),cross(m[2],m[0]),cross(m[0],m[1]))*normal);
      }
      gl_Position=projectionMatrix*mvPosition;
      ${nearer}`);
    shader.fragmentShader = 'uniform vec3 level;\n' + waterHead + shader.fragmentShader
      .replace('#include <color_fragment>',waterBody)
      // One light for the whole body: the tones are drawn, not shaded.
      .replace('#include <normal_fragment_maps>','normal=normalize(mat3(viewMatrix)*level);')
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=own;');
  };
  mesh.material.dispose();
  mesh.material = material;
  mesh.castShadow = true;
  // After the lake. The file holds far wall, bubbles and near wall in this order, so one draw sorts itself.
  mesh.renderOrder = 1;
  const body = new T.Matrix4(), eye = uniforms.eyeRest.value, across = uniforms.acrossRest.value, up = uniforms.upRest.value;
  const half = new T.Vector3(.475,.425,.475), middle = new T.Vector3(0,.425,0);
  mesh.onBeforeRender = (renderer,scene,camera) => {
    body.multiplyMatrices(bones.middle.matrixWorld,inverse('middle')).invert();
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(body).sub(middle).divide(half).normalize();
    up.setFromMatrixColumn(camera.matrixWorld,1).transformDirection(body).divide(half);
    across.crossVectors(up,eye).normalize();
    up.crossVectors(eye,across);
    state.look();
  };
  return uniforms;
}

function dressInside(mesh, state) {
  const material = mesh.material;
  material.emissive.set(0);
  material.emissiveMap = null;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{core:state.core,light:state.light});
    shader.vertexShader = 'attribute float _kind;\nvarying float kind;\nvarying vec3 worldPoint,worldNormal;\n' + shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      ${nearer}
      kind=_kind;
      worldPoint=(modelMatrix*vec4(transformed,1.)).xyz;
      worldNormal=mat3(modelMatrix)*objectNormal;`);
    shader.fragmentShader = `uniform vec3 core;
uniform float light;
varying float kind;
varying vec3 worldPoint,worldNormal;
` + shader.fragmentShader
      .replace('#include <color_fragment>',`
        vec3 n=normalize(worldNormal), toCore=core-worldPoint;
        float shade=dot(n,normalize(vec3(.25,1.,.15)))+.25*dot(n,normalize(cameraPosition-worldPoint));
        if (kind<.5) diffuseColor.rgb*=mix(vec3(.60,.66,.74),vec3(1.),smoothstep(-.03,.03,shade+.12));
        if (kind>.5 && kind<1.5) diffuseColor.rgb=mix(${paint('#8f9a86')},diffuseColor.rgb,min(light,1.));`)
      .replace('#include <normal_fragment_maps>','normal=normalize(mat3(viewMatrix)*vec3(.24,.96,.14));')
      .replace('#include <emissivemap_fragment>',`
        if (kind>.5 && kind<1.5) totalEmissiveRadiance+=diffuseColor.rgb*light*.75;
        else totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.82,.5)*light*.45*smoothstep(.45,.08,length(toCore))*(.4+.6*max(dot(n,normalize(toCore)),0.));`);
  };
}

/** Gives a loaded slime.glb or slime_low.glb its look. `mark(true)` colours the ink as the outline of other targets. */
export function dressSlime(model) {
  const bones = {}, parts = [];
  model.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) parts.push(o); });
  const state = {core:{value:new T.Vector3()},light:{value:1},seconds:{value:0},look() {
    const size = bones.core.scale.x;
    state.core.value.setFromMatrixPosition(bones.core.matrixWorld);
    // The size of the core joint carries its light through the clips: .62 is out, 1 is rest, 1.45 is the brightest.
    state.light.value = size < 1 ? Math.max(0,(size-.62)/.38) : 1+(size-1)*2.2;
  }};
  const [skin] = parts.filter(p => p.name.endsWith('Skin')), [inside] = parts.filter(p => p.name.endsWith('Inside'));
  for (const p of parts) p.frustumCulled = false;
  dressInside(inside,state);
  const {ink} = dressWater(skin,bones,state);
  inside.onBeforeRender = state.look;
  return {
    update(dt) { state.seconds.value += dt; },
    mark(on) { ink.value.setRGB(...on ? [1,.77,.49] : new T.Color('#26484f').toArray()); }
  };
}
