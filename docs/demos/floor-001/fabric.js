import * as THREE from 'three';

// Building surfaces in metres: cut stone, limewash and overlapping roof tiles.
// Patterns come from world position and the facet normal, so every wall keeps
// the same courses whatever its size. Towers must use flat facets.
const common = `
  float fabHash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
  float fabNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(fabHash(i),fabHash(i+vec2(1.,0.)),f.x),mix(fabHash(i+vec2(0.,1.)),fabHash(i+vec2(1.)),f.x),f.y);}
  vec3 fabBump(vec3 at,vec3 n,float h){
    vec3 sx=dFdx(at),sy=dFdy(at),r1=cross(sy,n),r2=cross(n,sx);
    float det=dot(sx,r1);
    return normalize(abs(det)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2)+1e-9*n);
  }
`;
// Shared raw RGB samples are relative to the limestone's average colour.
const limestone = new THREE.TextureLoader().load(new URL('./textures/hewn-limestone.jpg', import.meta.url).href);
limestone.wrapS = THREE.MirroredRepeatWrapping;
limestone.wrapT = THREE.RepeatWrapping;
limestone.anisotropy = 4;
const rock = `
    vec3 sampleStone = textureGrad(hewnMap, stoneUV, dFdx(baseUV), dFdy(baseUV)).rgb;
    vec3 mineral = sampleStone / vec3(.63,.58,.52);
    float level = dot(mineral, vec3(.3,.6,.1));
    diffuseColor.rgb *= pow(max(mix(vec3(level),mineral,.65),vec3(.08)),vec3(1.55));
    fabRelief = .017 * smoothstep(.38,1.28,level);`;
const patterns = {
  wall: `
    vec2 baseUV = fab / vec2(4.2*courseW,10.*courseH);
    // Shift each ten-course band along its mortar bed.
    vec2 stoneUV = baseUV;
    stoneUV.x += .73*fabHash(vec2(floor(stoneUV.y),4.));
    ${rock}
    diffuseColor.rgb *= .78+.33*fabNoise(fab*.38)+.12*fabNoise(fab*1.3);`,
  block: `vec2 baseUV = blockUV, stoneUV = baseUV; ${rock}`,
  ashlar: `
    float row=floor(fab.y/courseH), v=fab.y-row*courseH;
    float wide=courseW*(.8+.45*fabHash(vec2(row,3.)));
    float along=fab.x+fabHash(vec2(row,9.))*courseW*3., col=floor(along/wide), u=along-col*wide;
    float edge=min(min(u,wide-u),min(v,courseH-v)), px=max(fwidth(fab.x),fwidth(fab.y));
    float sharp=1.-smoothstep(.03,.14,px);
    float seam=smoothstep(.008,.03+px,edge);
    float tone=fabHash(vec2(col,row));
    float grain=fabNoise(fab*2.1)*.6+fabNoise(fab*9.)*.4;
    diffuseColor.rgb*=mix(1.,.80+.36*tone,.35+.65*sharp)*(.88+.24*grain);
    diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.93,.98,1.07),vec3(1.08,1.,.90),fabHash(vec2(row,col+7.))),.7);
    diffuseColor.rgb*=mix(1.,mix(.46,1.,seam),.3+.7*sharp);
    diffuseColor.rgb*=.86+.14*smoothstep(.2,.7,fabNoise(vec2(fab.x*1.4,fab.y*.13)));
    fabRelief=(smoothstep(0.,.07,edge)*.028+.012*fabNoise(fab*7.))*sharp;`,
  plaster: `
    float broad=fabNoise(fab*.55), grain=fabNoise(fab*3.1)*.6+fabNoise(fab*11.)*.4;
    diffuseColor.rgb*=.90+.13*broad+.09*grain;
    diffuseColor.rgb*=.90+.10*smoothstep(.15,.6,fabNoise(vec2(fab.x*2.3,fab.y*.22)));
    fabRelief=.011*grain*(1.-smoothstep(.02,.08,fwidth(fab.x)));`,
  shingle: `
    float row=floor(fab.y/courseH), v=fab.y/courseH-row;
    float along=fab.x/courseW+.5*mod(row,2.)+.07*fabHash(vec2(row,5.)), col=floor(along), u=along-col-.5;
    // Each tile ends in a rounded lip and lies over the row below it.
    float lip=.30*(1.-sqrt(max(0.,1.-3.4*u*u)));
    float px=max(fwidth(fab.x)/courseW,fwidth(fab.y)/courseH), sharp=1.-smoothstep(.25,.95,px);
    float under=smoothstep(lip-.02,lip+.10+px*.5,v), tone=fabHash(vec2(col,row));
    diffuseColor.rgb*=mix(1.,.72+.50*tone,.25+.75*sharp)*(.86+.24*fabNoise(fab*.8));
    diffuseColor.rgb*=mix(1.,mix(.40,1.,under)*(1.10-.22*v),sharp);
    diffuseColor.rgb*=mix(1.,.80,smoothstep(.40,.5,abs(u))*sharp);
    fabRelief=(under*.03+(1.-v)*.045)*sharp;`
};
function fabric(kind, color, { w, h, roughness = .88, metalness = 0 }) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  mat.customProgramCacheKey = () => `fabric-${kind}-${w}-${h}`;
  mat.onBeforeCompile = shader => {
    if (kind === 'wall' || kind === 'block') {
      shader.uniforms.hewnMap = { value: limestone };
      shader.fragmentShader = 'uniform sampler2D hewnMap;\n' + shader.fragmentShader;
    }
    if (kind === 'block') {
      shader.vertexShader = 'varying vec2 blockUV;\n' + shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nblockUV = uv;');
      shader.fragmentShader = 'varying vec2 blockUV;\n' + shader.fragmentShader;
    }
    shader.vertexShader = 'varying vec3 fabAt, fabUp;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
      fabAt=(modelMatrix*vec4(position,1.)).xyz; fabUp=mat3(modelMatrix)*normal;`);
    shader.fragmentShader = `varying vec3 fabAt, fabUp;
      const float courseW=${w.toFixed(3)}, courseH=${h.toFixed(3)};
      ${common}` + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        // Project stone from the triangle plane even on smooth columns.
        vec3 fn=${kind === 'wall' ? 'normalize(cross(dFdx(fabAt),dFdy(fabAt)))' : 'normalize(fabUp)'};
        vec3 ft=abs(fn.y)>.96?vec3(1.,0.,0.):normalize(vec3(fn.z,0.,-fn.x));
        vec2 fab=vec2(dot(fabAt,ft),dot(fabAt,cross(fn,ft)));
        float fabRelief=0.;
        {${patterns[kind]}}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal=fabBump(-vViewPosition,normal,fabRelief);`);
  };
  return mat;
}
export const ashlar = (color, w = 1.25, h = .56, more = {}) => fabric(w === h ? 'ashlar' : 'wall', color, { w, h, ...more });
export const cutStone = color => fabric('block', color, { w: 1, h: 1 });
export const limewash = color => fabric('plaster', color, { w: 1, h: 1, roughness: .94 });
export const shingle = (color, w = .34, h = .36, more = {}) => fabric('shingle', color, { w, h, roughness: .72, ...more });

// Facets need their own normals for the courses to run level round a tower.
export function faceted(geo) {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  flat.computeVertexNormals();
  return flat;
}
// A turned roof or shaft. `profile` lists [radius, height] from the bottom up.
export function turned(profile, sides) {
  return faceted(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, .001), y)), sides));
}
// A spire that sweeps out over its eaves.
export const spireShape = (r, h) => [[r * 1.18, 0], [r * .93, h * .075], [r * .70, h * .22], [r * .44, h * .48], [r * .2, h * .77], [.02, h]];
// Individual faces in hewn-limestone.jpg, in source pixels (top-left origin).
const faces = [
  [66,10,556,144], [804,12,1214,144], [475,167,975,265],
  [124,294,599,405], [647,293,1055,408], [245,435,664,522],
  [30,551,516,655], [180,678,639,775], [748,801,1212,892],
  [216,922,567,1010], [688,1042,1170,1126]
];

// Repeatable chipped corners and slant. Keep the back embedded in its support.
export function stoneCutter(seed) {
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  return function cut(w, h, d) {
    const b = Math.min(w,h,d) * (.055 + .08*random());
    const x = w/2-b, y = h/2-b;
    const chip = () => Math.min(x,y)*(.05 + .48*random()**2);
    const corners = [[-x+chip(),-y],[x-chip(),-y],[x,-y+chip()],[x,y-chip()],
      [x-chip(),y],[-x+chip(),y],[-x,y-chip()],[-x,-y+chip()]];
    const shape = new THREE.Shape(corners.map(([a,c]) => new THREE.Vector2(a,c)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth:d-2*b, bevelSize:b, bevelThickness:b, bevelSegments:1
    }).translate(0,0,b-d/2);
    const {position:p,uv} = geo.attributes;
    const [l,t,r,bottom] = faces[Math.floor(random()*faces.length)];
    const slope = (random()-.5)*.08, lean = (random()-.5)*.09;
    for (let i=0; i<p.count; i++) {
      const a=p.getX(i), c=p.getY(i), z=p.getZ(i);
      const u = Math.abs(geo.attributes.normal.getX(i))>.7 ? z/d : a/w;
      const v = Math.abs(geo.attributes.normal.getY(i))>.7 ? z/d : c/h;
      uv.setXY(i,(l+(r-l)*(.5+u))/1254,1-(t+(bottom-t)*(.5-v))/1254);
      p.setXYZ(i,a+lean*c,c+slope*a,z+lean*a);
    }
    geo.computeVertexNormals();
    return geo;
  };
}

// Stone courses for a large scan whose own texture blurs close up. They fade in as
// the camera approaches and keep the average colour of the scan.
export function hewn(mat) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey.call(mat);
  mat.customProgramCacheKey = () => key + 'hewn';
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    shader.uniforms.hewnMap = { value: limestone };
    shader.vertexShader = 'varying vec3 hewnAt, hewnUp;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nhewnAt=(modelMatrix*vec4(position,1.)).xyz; hewnUp=mat3(modelMatrix)*normal;');
    shader.fragmentShader = 'varying vec3 hewnAt, hewnUp;\nuniform sampler2D hewnMap;\n' + common + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float hewnRelief=0.;
        {
          // Blend three flat projections. The scan is too lumpy for facet normals.
          vec3 w=pow(abs(normalize(hewnUp)),vec3(6.)); w/=w.x+w.y+w.z;
          vec2 span=vec2(5.2,5.8);
          vec3 grain=texture2D(hewnMap,hewnAt.zy/span).rgb*w.x+texture2D(hewnMap,hewnAt.xz/span).rgb*w.y+texture2D(hewnMap,hewnAt.xy/span).rgb*w.z;
          float level=dot(grain/vec3(.63,.58,.52),vec3(.3,.6,.1));
          float close=1.-smoothstep(26.,72.,length(hewnAt-cameraPosition));
          float cut=pow(max(level,.08),1.7);
          diffuseColor.rgb*=mix(1.,cut*(1.12+.3*fabNoise(hewnAt.xy*.5+hewnAt.z)),.85*close);
          hewnRelief=.03*smoothstep(.38,1.28,level)*close;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal=fabBump(-vViewPosition,normal,hewnRelief);`);
  };
  mat.needsUpdate = true;
}
