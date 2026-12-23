// Main city. Plain masses from world/city.json stop the camera. The visible houses come from town.glb.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { local, deckHeight } from './city-map.js';
import { groundMaterial } from './ground.js';
import { markThin, seeThrough } from './see-through.js';

const tone = {wall:0xb9b4a8,roof:0x5f7079,stone:0x8f8f88,wood:0x7c6a58,copper:0x5d8378,lamp:0xe6c68a,awning:0xa65a48};

// Collects flat-coloured triangles in scene space.
function collector() {
  const position = [], color = [], tint = new T.Color();
  function face(points, tone) {
    tint.setHex(tone);
    for (let i=1;i<points.length-1;i++) {
      for (const [x,y,h] of [points[0],points[i],points[i+1]]) {
        position.push(x,h,-y);
        color.push(tint.r,tint.g,tint.b);
      }
    }
  }
  // Eight corners: four below and four above, both counter-clockwise from above.
  function hull(low, high, side, top = side) {
    for (let i=0;i<4;i++) face([low[i],low[(i+1)%4],high[(i+1)%4],high[i]],side);
    face(high,top);
  }
  return {face,hull,mesh() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
    geometry.computeVertexNormals();
    return new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide}));
  }};
}

function building(b, type, {face,hull}) {
  const w = type.width/2, d = type.depth/2, {eave,ridge,roof} = type;
  const at = (x,y,h) => [...local(b,x,y),b.level+h];
  const ring = (x0,x1,y0,y1,h) => [at(x0,y0,h),at(x1,y0,h),at(x1,y1,h),at(x0,y1,h)];
  function box(x0,x1,y0,y1,h0,h1,color,taper = 1,top) {
    const cx = (x0+x1)/2, cy = (y0+y1)/2, s = v => v*taper;
    hull(ring(x0,x1,y0,y1,h0),ring(cx+s(x0-cx),cx+s(x1-cx),cy+s(y0-cy),cy+s(y1-cy),h1),color,top);
  }
  const centred = (r,h0,h1,color,taper) => box(-r,r,-r,r,h0,h1,color,taper);
  function gable(along, out, gableTone) {
    const X = w+out, Y = d+out, [a,b2,c,e] = ring(-X,X,-Y,Y,eave);
    const [p,q] = along === 'y' ? [at(0,-Y,ridge),at(0,Y,ridge)] : [at(-X,0,ridge),at(X,0,ridge)];
    if (along === 'y') {
      face([b2,c,q,p],tone.roof); face([e,a,p,q],tone.roof); face([a,b2,p],gableTone); face([c,e,q],gableTone);
    } else {
      face([a,b2,q,p],tone.roof); face([c,e,p,q],tone.roof); face([b2,c,q],gableTone); face([e,a,p],gableTone);
    }
    face([a,e,c,b2],tone.wood);
  }
  if (type.gate) {
    const pier = type.bays[0];
    box(-w,-w+pier,-d,d,0,eave,tone.stone);
    box(w-pier,w,-d,d,0,eave,tone.stone);
    const [a,b2,c,e] = ring(-w+pier,w-pier,-d,d,type.door.h);
    face([a,e,c,b2],tone.stone);
    box(-w+pier,w-pier,-d,d,type.door.h,eave,tone.stone);
    gable('x',.4,tone.roof);
  } else if (roof === 'gable-front' || roof === 'gable-side') {
    if (type.open) {
      box(-w,w,d-.2,d,0,eave,tone.wood);
      for (const x of [-w,w-.35]) box(x,x+.35,-d,d,0,eave,tone.wood);
    } else box(-w,w,-d,d,0,eave,tone.wall);
    gable(roof === 'gable-front' ? 'y' : 'x',.45,tone.wall);
  } else if (roof === 'hip') {
    box(-w,w,-d,d,0,eave,tone.wall);
    box(-w-.5,w+.5,-d-.5,d+.5,eave,ridge,tone.roof,.42);
    centred(2.5,ridge-.6,type.top-3.5,tone.wall);
    centred(3,type.top-3.5,type.top,tone.copper,0);
  } else if (roof === 'spire') {
    centred(w,0,27,tone.stone);
    centred(w+.7,27,28.4,tone.stone);
    centred(3,28.4,31,tone.stone);
    centred(3.6,31,36,tone.copper,0);
  } else if (roof === 'lantern') {
    centred(w,0,16,tone.wood,.86);
    centred(3.6,16,20.5,tone.lamp);
    centred(4.2,20.5,24,tone.roof,0);
  } else if (roof === 'awning') {
    for (const x of [-w,w-.1]) {
      box(x,x+.1,-d,-d+.1,0,2.4,tone.wood);
      box(x,x+.1,d-.1,d,0,2.6,tone.wood);
    }
    box(-w+.2,w-.2,-d+.3,d-.6,0,.95,tone.wood);
    box(-w-.2,w+.2,-d-.3,d+.1,2.4,2.7,tone.awning);
  }
}

function bridge(b, {hull}) {
  const [x,y] = b.path[0], half = b.width/2;
  const at = (s,side,h) => [x+b.ux*s-b.uy*side,y+b.uy*s+b.ux*side,h];
  const run = b.kind === 'pontoon' ? Math.min(4.5,b.length/3) : (b.risers ?? 0)*(b.going ?? 0);
  const marks = run ? [0,run,b.length-run,b.length] : [0,b.length];
  const floor = b.kind === 'arch' ? h => h-.45 : () => -.15;
  const deck = b.kind === 'pontoon' ? tone.wood : tone.stone;
  for (let i=1;i<marks.length;i++) {
    const [a,c] = [marks[i-1],marks[i]], [ha,hc] = [deckHeight(b,a),deckHeight(b,c)];
    const strip = (s0,s1,lift,drop,color) => hull(
      [at(a,s0,drop(ha)),at(c,s0,drop(hc)),at(c,s1,drop(hc)),at(a,s1,drop(ha))],
      [at(a,s0,ha+lift),at(c,s0,hc+lift),at(c,s1,hc+lift),at(a,s1,ha+lift)],color);
    strip(-half,half,.01,floor,deck);
    for (const side of [-half,half-.2]) strip(side,side+.2,.9,h => h,tone.stone);
  }
}

function slab(ring, level) {
  const shape = new T.Shape(ring.map(([x,y]) => new T.Vector2(x,y)));
  const geometry = new T.ExtrudeGeometry(shape,{depth:level+.6,bevelEnabled:false});
  return geometry.rotateX(-Math.PI/2).translate(0,-.6,0);
}

const nearRange = 62;  // metres from the walker at which a house gets its detailed model
const washes = [0xfff8ea,0xf7dfb2,0xf1c9a5,0xd9e2df,0xe9d3c4,0xdfe3c8,0xfff1d0].map(c => new T.Color(c));

// Wall wash, rising damp and window light, on top of the shared atlas.
export function townMaterial(source) {
  const material = source.clone();
  const uniforms = {evening:{value:0},wet:{value:0}};
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec4 vKit; varying vec3 vWash; varying vec3 vSpot;')
      .replace('#include <color_vertex>',`
        vKit = color;
        vWash = vec3(1.);
        vSpot = (modelMatrix*vec4(position,1.)).xyz;
        #ifdef USE_BATCHING
          vSpot = (modelMatrix*getBatchingMatrix(getIndirectIndex(gl_DrawID))*vec4(position,1.)).xyz;
        #endif
        #ifdef USE_BATCHING_COLOR
          vWash = getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec4 vKit; varying vec3 vWash; varying vec3 vSpot;
        uniform float evening, wet;
        float townHash(vec2 p) { p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
        float townNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f *= f*(3.-2.*f);
          return mix(mix(townHash(i),townHash(i+vec2(1,0)),f.x),mix(townHash(i+vec2(0,1)),townHash(i+1.),f.x),f.y);
        }`)
      .replace('#include <color_fragment>',`
        vec2 along = vec2(vSpot.x+vSpot.z,vSpot.y);
        float patches = townNoise(along*.45)*.6+townNoise(along*1.7)*.4;
        // A wash brighter than white counts for the whole piece, not only where the model asks for colour.
        diffuseColor.rgb *= vKit.r*mix(vec3(1.),vWash,max(vKit.a,smoothstep(1.,2.,vWash.b)))*(.88+.24*patches);
        // Canal damp climbs the first metre and leaves green at the foot of the walls.
        float damp = smoothstep(1.1+patches*1.2,.1,vSpot.y-.35);
        diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.5,.58,.46),damp*.75);
        diffuseColor.rgb *= 1.-.28*wet;`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor,roughnessFactor*.45,wet);')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance *= evening*step(vKit.g,.55)*(1.25-vKit.g)*mix(vec3(.75,.42,.4),vec3(1.1,.9,.72),smoothstep(0.,.05,vKit.g));');
  };
  return {material,uniforms};
}

const propModel = {'quay-crane':['crane',90],'scout-notice':['notice',0],'sign-n':['signpost',90],'sign-e':['signpost',0],
  'sign-w':['signpost',180],'sign-s':['signpost',-90],'well-garden':['well',0]};
const furnitureRange = 48, white = new T.Color(1,1,1);

// The whole town is one draw. Houses and lamps swap between a near and a far model, small things fade out of the list.
function models(scene, city, kit, outside) {
  const parts = {};
  let vertices = 0, indices = 0;
  kit.traverse(o => {
    if (!o.isMesh) return;
    // Faces never share corners, so this gives flat normals without storing them in the file.
    o.geometry.computeVertexNormals();
    parts[o.name] = o;
    vertices += o.geometry.attributes.position.count;
    indices += o.geometry.index.count;
  });
  const items = [
    ...city.buildings.filter(b => !city.types[b.type].model).map(b => ({...b,model:b.type,range:nearRange+Math.hypot(city.types[b.type].width,city.types[b.type].depth)/2})),
    ...(city.furniture ?? []).map(f => ({...f,model:f.kind,range:furnitureRange})),
    ...city.props.filter(p => propModel[p.id]).map(p => ({...p,model:propModel[p.id][0],rot:propModel[p.id][1],level:.8})),
    ...city.bridges.map(b => ({model:b.id,center:b.path[0],rot:Math.atan2(b.uy,b.ux)*180/Math.PI,level:0})),
    ...city.stairs.map(s => ({model:s.id,center:s.bottom,rot:Math.atan2(s.uy,s.ux)*180/Math.PI,level:0})),
    ...city.islands.map(i => ({model:'quay-'+i.id,center:[0,0],level:0})),
    // Wall colours follow the order of this list, so anything new goes last.
    ...outside.filter(p => parts[p.kind]).map(p => ({level:.8,range:furnitureRange,...p,model:p.kind}))
  ];
  const source = Object.values(parts)[0].material;
  source.flatShading = false;
  const {material,uniforms} = townMaterial(source);
  seeThrough(material,true);
  const batch = new T.BatchedMesh(items.length,vertices,indices,material);
  const ids = {}, pieces = [];
  for (const [name,o] of Object.entries(parts)) {
    markThin(o.geometry,/^(lamp|signpost|notice|nets)/.test(name));
    ids[name] = batch.addGeometry(o.geometry);
  }
  const place = new T.Object3D(), swaps = [];
  items.forEach((b,i) => {
    place.position.set(b.center[0],b.level,-b.center[1]);
    place.rotation.y = (b.rot ?? 0)*Math.PI/180;
    place.updateMatrix();
    const near = ids[b.model], far = ids[b.model+'-far'];
    const id = batch.addInstance(far ?? near);
    batch.setMatrixAt(id,place.matrix);
    batch.setColorAt(id,b.moves ? white : washes[Math.abs(i*5+Math.round(b.center[0]))%washes.length]);
    if (b.moves) pieces.push({kind:b.kind,center:b.center,place:matrix => batch.setMatrixAt(id,matrix),tint:color => batch.setColorAt(id,color)});
    if (!b.range) return;
    if (far === undefined) batch.setVisibleAt(id,false);
    swaps.push({id,x:b.center[0],z:-b.center[1],reach:b.range,near,far,close:false});
  });
  scene.add(batch);
  return {pieces,update(p,quality,evening,wet) {
    uniforms.evening.value = evening;
    uniforms.wet.value = wet;
    const scale = quality === 'laptop' ? 1 : .45;
    for (const h of swaps) {
      // A few metres of slack stop a model from flickering at the edge of the range.
      const close = Math.hypot(h.x-p.x,h.z-p.z) < h.reach*scale+(h.close ? 4 : 0);
      if (close === h.close) continue;
      h.close = close;
      if (h.far === undefined) batch.setVisibleAt(h.id,close);
      else batch.setGeometryIdAt(h.id,close ? h.near : h.far);
    }
  }};
}

// Warm pools on the paving under every street lamp, and one real light at the lamp nearest to the walker.
function lampLight(scene, city, outside) {
  const place = list => list.filter(f => f.kind === 'lamp').map(f => {
    const [x,y] = local(f,0,-.55);
    return new T.Vector3(x,f.level ?? .8,-y);
  });
  const paved = place(city.furniture ?? []), lamps = [...paved,...place(outside)];
  const strength = {value:0};
  const pools = new T.InstancedMesh(new T.PlaneGeometry(9,9).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:{strength},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'varying vec2 vSpot; void main() { vSpot = uv*2.-1.; gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }',
    fragmentShader:'varying vec2 vSpot; uniform float strength; void main() { float d = max(0.,1.-length(vSpot)); gl_FragColor = vec4(vec3(1.,.56,.22)*d*d*strength,1.); }'
  }),paved.length);
  const at = new T.Matrix4();
  // Pools are wider than a platform and would hang over the water there.
  paved.forEach((p,i) => pools.setMatrixAt(i,at.makeTranslation(p.x,p.y+.03,p.z)));
  scene.add(pools);
  return (p,evening,light) => {
    strength.value = evening*.3;
    pools.visible = evening > .01;
    let best = lamps[0];
    for (const lamp of lamps) if (lamp.distanceToSquared(p) < best.distanceToSquared(p)) best = lamp;
    if (best.distanceTo(p) > 40) return false;
    light.position.set(best.x,best.y+2.5,best.z);
    return true;
  };
}

// `outside` lists props on the roads, islands and in the yard that use the same models. Those with `moves` come back as
// `pieces`, which take a matrix and a colour.
export function buildCity(scene, city, kit, outside) {
  const shell = collector();
  for (const b of city.buildings) building(b,city.types[b.type],shell);
  for (const b of city.bridges) bridge(b,shell);
  for (const s of city.stairs) {
    const going = s.length/s.risers;
    for (let i=0;i<s.risers;i++) {
      const at = (d,side,h) => [s.bottom[0]+s.ux*d-s.uy*side,s.bottom[1]+s.uy*d+s.ux*side,h];
      const h = s.levels[0]+(s.levels[1]-s.levels[0])*(i+1)/s.risers, a = i*going;
      const ring = h => [at(a,-s.width/2,h),at(s.length,-s.width/2,h),at(s.length,s.width/2,h),at(a,s.width/2,h)];
      shell.hull(ring(0),ring(h),tone.stone);
    }
  }
  const solid = shell.mesh();
  solid.visible = false;
  scene.add(solid);
  const {pieces,update:updateModels} = models(scene,city,kit,outside), updateLamps = lampLight(scene,city,outside);
  const paving = {island:groundMaterial(T,'road'),plaza:groundMaterial(T,'plaza'),float:groundMaterial(T,'quay')};
  const floats = isle => isle.id.startsWith('islet');
  for (const [material,isles] of [[paving.island,city.islands.filter(i => !floats(i))],[paving.float,city.islands.filter(floats)]]) {
    scene.add(new T.Mesh(mergeGeometries(isles.map(i => slab(i.polygon,i.level))),material));
  }
  // The gate plaza lies on its island, so keep it in front at any distance.
  paving.plaza.polygonOffset = true;
  paving.plaza.polygonOffsetFactor = paving.plaza.polygonOffsetUnits = -2;
  const plaza = new T.Mesh(new T.ShapeGeometry(new T.Shape(city.plaza.map(p => new T.Vector2(...p)))).rotateX(-Math.PI/2),paving.plaza);
  plaza.position.y = .803;
  scene.add(plaza);
  return {solids:[solid],pieces,update(p,quality,evening,wet,light) {
    updateModels(p,quality,evening,wet);
    return updateLamps(p,evening,light);
  }};
}

// Distance from every given outline, baked once for the water shader. Map metres to texels.
export function shoreField(outlines, [x0,y0,width,height]) {
  const reach = 7, scale = 1, across = width*scale, down = height*scale;
  const values = new Float32Array(across*down).fill(reach);
  for (const polygon of outlines) {
    for (let k=0;k<polygon.length;k++) {
      const [ax,ay] = polygon[k], [bx,by] = polygon[(k+1)%polygon.length];
      const ux = bx-ax, uy = by-ay, squared = ux*ux+uy*uy;
      const low = v => Math.max(0,Math.floor(v)), high = (v,size) => Math.min(size-1,Math.ceil(v));
      for (let j=low((Math.min(ay,by)-reach-y0)*scale);j<=high((Math.max(ay,by)+reach-y0)*scale,down);j++) {
        for (let i=low((Math.min(ax,bx)-reach-x0)*scale);i<=high((Math.max(ax,bx)+reach-x0)*scale,across);i++) {
          const px = x0+(i+.5)/scale-ax, py = y0+(j+.5)/scale-ay;
          const t = Math.min(1,Math.max(0,(px*ux+py*uy)/squared));
          const d = Math.hypot(px-ux*t,py-uy*t), n = j*across+i;
          if (d < values[n]) values[n] = d;
        }
      }
    }
  }
  const half = new Uint16Array(values.length);
  values.forEach((v,i) => { half[i] = T.DataUtils.toHalfFloat(v); });
  const texture = new T.DataTexture(half,across,down,T.RedFormat,T.HalfFloatType);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return {texture,origin:new T.Vector2(x0,y0),size:new T.Vector2(width,height)};
}
