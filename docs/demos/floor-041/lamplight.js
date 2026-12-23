import * as T from './three.module.min.js'

// One plan of the whole coast, painted from the lamps that stand in it. Ground
// and walls read their evening light here, so no street lamp needs a real light.
const canvas = document.createElement('canvas')
canvas.width = canvas.height = 1024
export const lampMap = {value:new T.CanvasTexture(canvas)}
lampMap.value.colorSpace = T.NoColorSpace
lampMap.value.flipY = false
lampMap.value.generateMipmaps = false
lampMap.value.minFilter = T.LinearFilter

let halos
export function paintLamplight(scene, groups) {
  const c = canvas.getContext('2d'), scale = canvas.width/480
  c.globalCompositeOperation = 'source-over'
  c.fillStyle = 'black'
  c.fillRect(0,0,canvas.width,canvas.width)
  c.globalCompositeOperation = 'lighter'
  function pool(x,z,radius,[r,g,b],power) {
    const u = (x+240)*scale, v = (z+220)*scale, w = radius*scale
    const fill = c.createRadialGradient(u,v,0,u,v,w)
    for (const [stop,level] of [[0,1],[.18,.72],[.42,.29],[.7,.07],[1,0]])
      fill.addColorStop(stop,`rgba(${r},${g},${b},${level*power})`)
    c.fillStyle = fill
    c.fillRect(u-w,v-w,2*w,2*w)
  }
  const lamp = [255,158,72], posts = []
  let shared
  scene.traverse(o => {
    if (o.isInstancedMesh && o.material.uniforms?.halo && o !== halos) shared = o
  })
  // The lanterns already in the shared batches. Festoon bulbs are the small ones.
  const m = new T.Matrix4()
  for (let i=0; i<(shared?.count ?? 0); i++) {
    shared.getMatrixAt(i,m)
    const e = m.elements
    pool(e[12],e[14],e[0]>1 ? 6.5 : 3.2,lamp,e[0]>1 ? .42 : .045)
  }
  groups.forEach(({kind,center,parts},i) => {
    if (kind==='lamp') {
      pool(center.x,center.z,13,lamp,1)
      posts.push(parts[0].matrix.elements)
    }
    // Rooms spill a little of their own colour onto the street and the garden.
    if (kind==='house') {
      const tone = (i*.618)%1
      pool(center.x,center.z,13,tone<.62 ? [255,138,58] : tone<.90 ? [255,170,98] : [96,186,214],.34+.42*((i*.382)%1))
    }
  })
  lampMap.value.needsUpdate = true
  if (halos) { scene.remove(halos); halos.dispose() }
  halos = null
  if (!shared || !posts.length) return
  halos = new T.InstancedMesh(shared.geometry,shared.material,posts.length)
  posts.forEach((e,i) => halos.setMatrixAt(i,m.makeScale(2.7,2.7,2.7).setPosition(e[12],e[13]+3.33*e[5],e[14])))
  halos.frustumCulled = false
  halos.renderOrder = 6
  scene.add(halos)
}

// People keep different hours. A third of the rooms are dark; the others burn
// lamps, candles or a little aether, behind curtains and half-drawn blinds.
export const windowGlow = `
  float windowHash(float x){return fract(sin(x*127.1+3.7)*43758.5453);}
  vec3 windowGlow(float seed,vec2 local){
    float room=windowHash(seed), habit=windowHash(seed+.417), level=.70+.60*windowHash(seed+.733);
    if(room<.36) return vec3(.038,.068,.118)*(.6+.8*local.y);
    vec3 light=room<.66 ? vec3(1.,.50,.17) : room<.81 ? vec3(1.,.72,.42)*.92 :
      room<.91 ? vec3(1.,.32,.085)*.52 : room<.955 ? vec3(.14,.66,.78)*.62 : vec3(.94,.30,.36)*.55;
    // Brightest around the lamp, falling away into the corners of the room.
    vec2 lampAt=vec2(.32+.36*habit,.36);
    light*=.52+.72*exp(-7.*dot(local-lampAt,local-lampAt));
    if(habit<.36) light*=mix(1.,.30,smoothstep(.10,.20,abs(local.x-.5)));
    else if(habit>.74) light*=mix(1.,.34,smoothstep(-.02,.03,local.y-(.30+1.2*(habit-.74))));
    return light*level*.52;
  }
`
