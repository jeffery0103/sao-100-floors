import { propFinish } from './assets/materials/workshop.js'
import { sceneProfiles } from './assets/profiles.js'
import { rounder } from './assets/rounds.js'
import {attachFinish} from './assets/materials/pbr.js'
import { surfaceAtlas } from './assets/materials/surfaces.js'
import * as T from './three.module.min.js'
import {windowGlow} from './lamplight.js'
import {cafeX, marketX} from './plaza.js'
import { joinSmall } from './cells.js'
import { giveWay } from './assets/wind.js'

export function prepareMaterials(scene, town, stage, mapURL = name=>'./assets/materials/'+name) {
  const {noiseField, twilight, texture, batches, cube, sphere, cylinder, cone, ico, cut,
    reflectedDetails, hallBays, ground, disk, wetVP, wetRT} = town
  const bounce = town.cityLight.bounce, roughStone = {value:1}
  // Grain and salt pitting, mapped in world space to preserve scale on instances
  const surfaces = surfaceAtlas()
  attachFinish(town.coast.paint,mapURL('facade-nr.webp'))
  const material = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness:.75 })
  const smoothMaterial = material.clone()
  smoothMaterial.defines.SMOOTH_FINISH = 1
  const lampMaterial = material.clone()
  lampMaterial.defines.LAMP_GLASS = 1
  smoothMaterial.onBeforeCompile = lampMaterial.onBeforeCompile = material.onBeforeCompile = function (sh) {
    sh.uniforms.coastNoise = { value: noiseField }
    sh.uniforms.dusk = twilight
    sh.vertexShader =
      'varying vec3 site;flat varying vec3 room;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n site=(instanceMatrix*vec4(position,1.)).xyz;room=floor(instanceMatrix[3].xyz*vec3(.55,.42,.55));',
      )
    sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', `
      float metalnessFactor=0.;
      #ifndef SMOOTH_FINISH
        bool metal=finish.x>.5 && finish.y<.5;
        bool timber=finish.x<.5 && finish.y<.5;
        bool pane=distance(vColor.rgb,vec3(.008,.055,.1384))<.007;
        metalnessFactor=metal && !pane ? .82 : 0.;
        roughnessFactor=pane ? .14 : clamp((metal ? .34 : timber ? .67 : .89)+.32*relief,.23,.98);
      #endif
    `)
    sh.fragmentShader =
      'uniform float dusk;uniform sampler2D coastNoise;varying vec3 site;flat varying vec3 room;\n' + windowGlow +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
   vec3 p=site;
   vec2 uvS=vec2(p.x+.47*p.z,p.y+.37*p.z+.2*p.x);
   #ifndef SMOOTH_FINISH
   float grain=texture2D(coastNoise,uvS*.69).g-.5;
   vec3 fleck=texture2D(coastNoise,uvS*.085).rgb-.5;
   float patina=grain*.29+fleck.g*.37+fleck.r*.23;
   // Vary plaster, timber and painted iron by exposure and by individual piece.
   float fade=smoothstep(.015,.19,fleck.b+grain*.46);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.87,.76,.58),.043*fade);
   float stain=(1.-smoothstep(.02,1.21,p.y))*smoothstep(-.16,.16,fleck.r+grain*.42);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.55,.63,.61),stain*.65);
   if(diffuseColor.r>diffuseColor.g*1.65 && diffuseColor.g>diffuseColor.b*1.4){
     patina+=.38*(texture2D(coastNoise,uvS*vec2(.03,1.15)).b-.5);
   }
   diffuseColor.rgb*=1.+patina;
   #endif
   diffuseColor.rgb*=.68+.32*smoothstep(-.1,.86,p.y);
   float shade=smoothstep(2.8,5.9,-p.z);
   if(p.x< ${cafeX(-8.5)}&&p.x> ${cafeX(-21.5)}&&p.y<4.)diffuseColor.rgb*=mix(vec3(1.),vec3(.7,.55,.45),shade);
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
   vec3 base=vColor.rgb;
   #ifdef LAMP_GLASS
     outgoingLight+=vec3(.24,.18,.076)+dusk*vec3(1.,.66,.19);
   #endif
   if(distance(base,vec3(.008,.055,.1384))<.007 && (site.z< -2.6 || site.z>60.))
     outgoingLight+=dusk*windowGlow(fract(dot(room,vec3(.618,.377,.271))),vec2(.5,.36))*.85;
   float arcade=exp(-.84*abs(p.z+3.)-.15*pow(abs(p.y-2.),2.))*step(p.x,${cafeX(-8)}.)*step(${cafeX(-22)}.,p.x);
   float bazaar=exp(-.87*abs(p.z-2.)-.58*abs(p.y-2.))*step(${marketX(8)}.,p.x)*step(p.x,${marketX(26)}.);
   float portal=exp(-.37*length(p-vec3(0.,2.,-7.)));
   outgoingLight+=diffuseColor.rgb*(vec3(1.,.39,.091)*(.85*arcade+.98*bazaar)*dusk+vec3(.07,.42,1.)*portal*(.32+dusk));
   float boardwalk=exp(-.52*abs(abs(site.x)-1.7)-.25*abs(site.y-.86))*smoothstep(8.8,11.,site.z)*(1.-smoothstep(22.,28.,site.z));
   float displays=exp(-.49*abs(p.z+7.53)-.58*abs(p.y-1.7))*step(p.x,${cafeX(-8)}.)*step(${cafeX(-22)}.,p.x);
   outgoingLight+=diffuseColor.rgb*vec3(1.,.478,.192)*((.52+.62*dusk)*displays+.74*dusk*boardwalk);

   #include <opaque_fragment>`,
        )
    giveWay(sh,this.defines.SWAY)
    if (!this.defines.SMOOTH_FINISH) surfaces.apply(sh, this.color)
    propFinish(sh,this.userData.workshop,this.color)
    addDaylight(sh, true)
    town.cityLight.apply(sh, 'site', twilight, true)
  }
  const variants=new Map()
  function surfaceFor(geo,lit){
    if(lit) return lampMaterial
    const base=geo.userData.smoothFinish ? smoothMaterial : material
    const kind=geo.userData.workshop
    if(!kind) return base
    const sway=geo.userData.sway, key=[base.id,kind,sway].join('/')
    if(!variants.has(key)){
      const variant=base.clone()
      variant.defines={...base.defines}
      if(sway) variant.defines.SWAY=sway
      variant.onBeforeCompile=base.onBeforeCompile
      variant.userData.workshop=kind
      variants.set(key,variant)
    }
    return variants.get(key)
  }
  lampMaterial.userData.workshop=4
  // Shared static geometry. Bucket only the dense surfaces by district.
  // Small ornamentation uses cheaper profiles; each region can be culled independently.
  const pebble = new T.IcosahedronGeometry(1, 0),
    bead = new T.SphereGeometry(1, 7, 5),
    smallCap = new T.CylinderGeometry(1, 1, 1, 9)
  const dowel = new T.CylinderGeometry(1, 1, 1, 5, 1, true)
  const twigCap = new T.CylinderGeometry(1, 1, 1, 6)
  const triangles = geo => (geo.index ?? geo.attributes.position).count / 3
  const districtKey = (value, width) => Math.floor(value / width + 0.5)

  // Remove hidden caps on fine joinery. Coarse profiles for small distant rings
  // leave the near rails, bells and wheels fully rounded.
  const slimDowel = new T.CylinderGeometry(1, 1, 1, 6, 1, true)
  const lowRings = new Map()
  const round = rounder([sphere, cylinder, cone])
  // A single instanced bevel profile for short pieces of joinery and stonework.
  // Keep flat bearing surfaces and avoid rounding adjacent structural seams.
  const eased = new T.BoxGeometry(1, 1, 1, 3, 3, 3)
  {
    const { position, normal } = eased.attributes
    const p = new T.Vector3(), n = new T.Vector3()
    const inner = 0.46
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
      n.set(Math.abs(p.x) > 0.4 ? Math.sign(p.x) : 0,
        Math.abs(p.y) > 0.4 ? Math.sign(p.y) : 0,
        Math.abs(p.z) > 0.4 ? Math.sign(p.z) : 0).normalize()
      p.set(Math.sign(p.x) * inner, Math.sign(p.y) * inner, Math.sign(p.z) * inner)
      p.addScaledVector(n, 0.5 - inner)
      position.setXYZ(i, p.x, p.y, p.z)
      normal.setXYZ(i, n.x, n.y, n.z)
    }
  }
  function emitInstances() {
    // Lamp glass has its own material, so each profile keeps two sets of cells.
    const plain = new Map(), lit = new Map()
    for (let [g, arr] of batches) {
      const profile = sceneProfiles.get(g)
      for (let item of arr) {
        const e = item[0].elements,
          sz = Math.hypot(e[0], e[1], e[2]),
          h = Math.hypot(e[4], e[5], e[6])
        let geom = profile ?? g
        if(item[2] && !item[3]){
          town.detail.trim(item[2],g,g===cube,material,item[0],item[1])
          continue
        }
        const x = e[12],
          z = e[14],
          far = (Math.abs(x) > 38 && !(x < -34 && x > -76 && z > -14 && z < 16) && !(x > 33 && x < 50 && z > -4 && z < 14)) || z > 35 || z < -26
        if (!profile && g.type === 'TorusGeometry' && (sz < 0.156 || (far && sz < 1.6))) {
          const gauge = Math.max(0.025, Math.round(g.parameters.tube * 32) / 32)
          if (!lowRings.has(gauge)) lowRings.set(gauge, new T.TorusGeometry(1, gauge, 4, 12))
          geom = lowRings.get(gauge)
        }
        if (g === cube && !far && h >= 0.075 && h < 2 && sz >= 0.1 && sz < 4) {
          const depth = Math.hypot(e[8], e[9], e[10])
          if (depth >= 0.1 && depth < 3 && Math.max(sz, h, depth) < 7 * Math.min(sz, h, depth)) geom = eased
        }
        if (g === sphere && sz < 0.235) {
          // Keep the lanterns and rail finials framing the gate round at eye level.
          const gateFixture = sz >= 0.08 && Math.abs(x) < 6 && z > -19 && z < -2 && e[13] > 1
          if (!gateFixture) geom = sz < 0.069 ? pebble : bead
        }
        if (g === cylinder) {
          if (sz < 0.046 && h > 0.073) geom = dowel
          else if (sz < 0.145 && h > sz * 5) geom = slimDowel
          else if (sz < 0.076) geom = twigCap
          else if (sz < 0.173) geom = smallCap
          else if (far && sz < 1.1) geom = smallCap
        }
        if (g === ico && (sz < 0.186 || (far && sz < 0.86))) geom = pebble
        const radius = Math.max(sz, Math.hypot(e[8], e[9], e[10]))
        if (g !== cube && g.type !== 'TorusGeometry' && radius >= (far ? 1.5 : 0.6)) geom = round(geom, radius)
        const width =
          geom === cube || geom === dowel || geom === smallCap || geom === pebble || geom === cylinder ? 32 : 56
        const section = arr.length < 320 ? 0 : districtKey(x, width) + districtKey(z, width) * 32
        const cells = item[3] ? lit : plain
        if (!cells.has(geom)) cells.set(geom, new Map())
        const sections = cells.get(geom)
        if (!sections.has(section)) sections.set(section, [])
        sections.get(section).push(item)
      }
    }
    for (const cells of [plain, lit]) for (const [geo, sections] of cells) for (const arr of joinSmall(sections.values(), triangles(geo))) {
      let o = new T.InstancedMesh(geo, surfaceFor(geo,cells===lit), arr.length)
      arr.forEach(([mt, c], i) => {
        o.setMatrixAt(i, mt)
        o.setColorAt(i, c)
      })
      if(geo===cube && cells===plain) o.userData.buildingBox=true
      o.computeBoundingSphere()
      o.matrixAutoUpdate = false
      if (
        geo === pebble ||
        geo === bead ||
        geo === twigCap ||
        geo === dowel ||
        geo === slimDowel ||
        geo.type === 'TorusGeometry'
      )
        reflectedDetails.push(o)
      o.castShadow = geo !== pebble
      o.receiveShadow = true
      scene.add(o)
    }
  }
  emitInstances()
  stage('instances')
  // Switch between the bright coast and the summer lantern festival.
  const lights = []
  const halo = texture(128, (c, n) => {
    const f = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    f.addColorStop(0, '#ffeedfff')
    f.addColorStop(0.12, '#ffcb86ae')
    f.addColorStop(0.4, '#ff8e4830')
    f.addColorStop(1, '#ff643000')
    c.fillStyle = f
    c.fillRect(0, 0, n, n)
  })
  function glow(x, y, z, w) {
    lights.push([x, y, z, w])
  }
  // GPU-facing quads draw the lanterns in a single pass.
  function emitLights() {
    for (let arr of batches.values())
      for (let [mt, , , lamp] of arr) {
        const e = mt.elements
        if (lamp) {
          glow(e[12], e[13], e[14], Math.max(0.91, Math.abs(e[0]) * 9))
        }
      }
    const halos = new T.InstancedMesh(
      cut,
      new T.ShaderMaterial({
        uniforms: { halo: { value: halo }, dusk: twilight },
        vertexShader: `varying vec2 v;void main(){
     v=uv;vec4 p=viewMatrix*vec4(instanceMatrix[3].xyz,1.);
     float s=instanceMatrix[0][0];p.z+=min(.32,s*.12);p.xy+=position.xy*s;
     gl_Position=projectionMatrix*p;}`,
        fragmentShader: `uniform sampler2D halo;uniform float dusk;varying vec2 v;void main(){gl_FragColor=texture2D(halo,v)*vec4(1.,.79,.6,.31+dusk*.56);}`,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
      lights.length,
    )
    lights.forEach(([x, y, z, size], i) =>
      halos.setMatrixAt(i, new T.Matrix4().makeScale(size, size, size).setPosition(x, y, z)),
    )
    halos.frustumCulled = false
    halos.renderOrder = 6
    scene.add(halos)
  }
  emitLights()
  const lightPools = texture(2048, (c, n) => {
    c.fillStyle = 'black'
    c.fillRect(0, 0, n, n)
    c.globalCompositeOperation = 'lighter'
    function pool(x, z, w, h, f) {
      c.save()
      c.translate(((x + 40) / 80) * n, ((z + 22) / 32) * n)
      c.scale((w * n) / 80, (h * n) / 32)
      let g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, 'rgba(255,220,166,' + f + ')')
      g.addColorStop(0.31, 'rgba(255,170,87,' + f * 0.58 + ')')
      g.addColorStop(1, 'rgba(222,81,50,0)')
      c.fillStyle = g
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    for (let [x, , z, w] of lights) {
      if (w > 1) pool(x, z, 2.7, 3.15, 0.68)
    }
    for (let x of [-19, -15, -11].map(cafeX)) pool(x, -4.7, 4, 4.7, 0.69)
    for (let x of hallBays) pool(x, 2.8, 3.2, 4, 0.61)
  })
  lightPools.colorSpace = T.NoColorSpace
  const quayGI = new T.TextureLoader().load('./assets/quay-gi.webp')
  quayGI.flipY = false
  quayGI.generateMipmaps = false
  quayGI.minFilter = T.LinearFilter
  function addDaylight(sh, volume) {
    sh.uniforms.quayGI = { value: quayGI }
    sh.uniforms.bounce = bounce
    const probes = `
      vec4 probeLayer(vec2 point, float layer, vec3 n) {
        vec3 w = n*n;
        vec3 row = vec3(128.+layer*64.) + step(n,vec3(0.))*32.;
        return w.x*texture2D(quayGI,(point+vec2(0.,row.x))/vec2(320.,768.))
             + w.y*texture2D(quayGI,(point+vec2(80.,row.y))/vec2(320.,768.))
             + w.z*texture2D(quayGI,(point+vec2(160.,row.z))/vec2(320.,768.));
      }
      vec4 sampleQuay(vec3 p, vec3 n) {
        // Bias out of the wall. Solid cells are transparent in the atlas.
        p += n*.52;
        vec2 point = clamp(p.xz+vec2(40.,22.),vec2(.5),vec2(79.5,31.5));
        float y = clamp(p.y-.5,0.,9.);
        return mix(probeLayer(point,floor(y),n),probeLayer(point,ceil(y),n),fract(y));
      }`
    const sample = volume ? 'sampleQuay(site,inverseTransformDirection(normal,viewMatrix))' :
      'texture2D(quayGI,clamp((site.xz+vec2(40.,22.))*4.,vec2(.5),vec2(319.5,127.5))/vec2(320.,768.))'
    sh.fragmentShader = 'uniform sampler2D quayGI;uniform float bounce;\n' + (volume ? probes : '') +
      sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 margin=vec3(40.-abs(site.x),10.-site.y,16.-abs(site.z+6.));
        float coverage=(1.-dusk)*smoothstep(0.,2.,min(margin.x,min(margin.y,margin.z)))*smoothstep(-.6,0.,site.y);
        if(coverage>0.){
          vec4 field=${sample};
          float sky=clamp((field.a*255.-64.)/191.,0.,1.);
          // Keep skylight occlusion identical in both comparisons.
          reflectedLight.indirectDiffuse*=mix(1.,.22+.78*sky,coverage*smoothstep(.03,.25,field.a));
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*field.rgb*bounce*coverage;
        }`)
  }
  for (let surface of [ground, disk]) {
    const base = surface.material.onBeforeCompile
    surface.material.onBeforeCompile = (sh) => {
      base(sh)
      sh.uniforms.wetVP = { value: wetVP }
      sh.uniforms.poolTex = { value: wetRT.texture }
      sh.uniforms.noiseW = { value: noiseField }
      sh.uniforms.dusk = twilight
      sh.uniforms.lit = { value: lightPools }
      addDaylight(sh, false)
      if (surface === ground) {
        sh.uniforms.roughStone = roughStone
        sh.fragmentShader = 'uniform float roughStone;\n' + sh.fragmentShader
      }
      sh.fragmentShader =
        'uniform sampler2D lit,poolTex,noiseW;uniform mat4 wetVP;uniform float dusk;\n' +
        sh.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
   // Damp seams and chalky inclusions follow the stone in world space.
   vec3 chalk=texture2D(noiseW,site.xz*.137).rgb-.5;
   float chips=texture2D(noiseW,site.xz*1.07).r-.5;
   outgoingLight*=clamp(1.+chalk.r*.56+chalk.b*.37+chips*.46,.61,1.37);
   outgoingLight+=vec3(.15,.11,.064)*smoothstep(.12,.28,chips)*(1.-dusk);
   vec3 coastIrradiance=texture2D(lit,vec2(.5+site.x/80.,1.-(site.z+22.)/32.)).rgb;
   outgoingLight+=dusk*(coastIrradiance*vec3(1.,.64,.275)*diffuseColor.rgb*.75+
   exp(-abs(site.x)*.55-abs(site.z+5.)*.34)*vec3(.03,.49,1.));
  // Smaller-scale highlights make the stone, wood and brass read differently.
  vec4 proj=wetVP*vec4(site,1.);
  vec2 coord=proj.xy/max(.01,proj.w)*.5+.5;
  float grain=texture2D(noiseW,site.xz*.169).r-.5;
  vec2 disturb=(texture2D(noiseW,site.xz*vec2(.38,.11)).gb-.5);
  float facing=1.-abs(normalize(cameraPosition-site).y);
  vec2 delta=vec2(.009,.045)*disturb;
  vec2 q=coord+delta;
  vec3 image=texture2D(poolTex,q).rgb*.32;
  for(int i=1;i<=3;i++){
   vec2 stepUV=vec2(.0011,.0043)*float(i);
   image+=(texture2D(poolTex,q+stepUV).rgb+texture2D(poolTex,q-stepUV).rgb)*.113;
  }
  float damp=smoothstep(-.12,.076,grain+disturb.y*.54);
  float edges=smoothstep(.0,.077,min(min(q.x,1.-q.x),min(q.y,1.-q.y)));
  float wet=(1.-smoothstep(10.,11.,cameraPosition.z))*edges*(.10+.12*dusk)*(.18+.82*damp)*smoothstep(.08,.82,facing);
  outgoingLight=mix(outgoingLight,image,wet);
  outgoingLight+=image*image*wet*1.19;
   #include <opaque_fragment>`,
        )
    }
  }

  attachFinish(ground.material,mapURL('stone-nr.webp'),`
    float pools=texture2D(noiseW,site.xz*.169).r;
    float moisture=smoothstep(.46,.65,pools+.055*smoothstep(1.,9.,site.z));
    roughnessFactor=mix(roughness,mix(packedFinish.b,.23,moisture),roughStone);
    surfaceDepth=.82-.44*moisture;
    diffuseColor.rgb*=1.-.16*moisture;
  `)
  function emitOuter() {
    lights.length = 0
    emitInstances()
    emitLights()
  }
  return {emitOuter, bounce, roughStone}
}
