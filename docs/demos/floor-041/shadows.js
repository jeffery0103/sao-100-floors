import * as T from './three.module.min.js'

// Three r170 unrolls the directional loop. Evaluate the BRDF only once, using
// the finest projection that contains the receiver, fading at its edges.
function installCascades() {
  const source=T.ShaderChunk.lights_fragment_begin
  if(source.includes('coastVisibility')) return
  const begin=source.indexOf('DirectionalLight directionalLight;')
  const end=source.indexOf('#pragma unroll_loop_end',begin)
  const loop=source.slice(begin,end)
  const sample=loop.match(/getShadow\( directionalShadowMap.*?\)/)?.[0]
  if(!sample) throw Error('Unsupported Three directional shadow shader')
  const enabled='defined(USE_SHADOWMAP) && NUM_DIR_LIGHTS == 3 && NUM_DIR_LIGHT_SHADOWS == 3'
  const code=loop.replace('DirectionalLight directionalLight;',`
    #if ${enabled}
      float coastVisibility=0., coastRemaining=1.;
      vec2 coastEdge;
      float coastWeight;
    #endif
    DirectionalLight directionalLight;`).replace(/directLight.color \*= .*?;/,`
    #if ${enabled}
      coastEdge=abs(vDirectionalShadowCoord[ i ].xy-.5);
      coastWeight=coastRemaining;
      #if UNROLLED_LOOP_INDEX < 2
        coastWeight*=1.-smoothstep(.36,.48,max(coastEdge.x,coastEdge.y));
      #endif
      if(receiveShadow && coastWeight>0.) coastVisibility+=coastWeight*${sample};
      coastRemaining-=coastWeight;
      if(receiveShadow) directLight.color*=coastVisibility;
    #else
      directLight.color *= (directLight.visible && receiveShadow) ? ${sample} : 1.;
    #endif`).replace(/RE_Direct\( directLight.*?;/,`
    #if !(${enabled}) || UNROLLED_LOOP_INDEX == 2
      $&
    #endif`)
  T.ShaderChunk.lights_fragment_begin=source.slice(0,begin)+code+source.slice(end)
}

export function shadowCascades(scene,renderer,sun) {
  installCascades()
  const lights=[sun,new T.DirectionalLight(),new T.DirectionalLight()]
  const maps=renderer.shadowMap
  maps.enabled=true
  maps.type=T.PCFSoftShadowMap
  maps.autoUpdate=false
  maps.needsUpdate=true
  const spans=[0,0,0], updates=[0,0,0]
  const axis=new T.Vector3(), up=new T.Vector3(), focus=new T.Vector3()
  const previous=new T.Vector3()
  lights.forEach((light,i)=>{
    light.castShadow=true
    const shadow=light.shadow
    shadow.autoUpdate=false
    shadow.mapSize.setScalar(2048)
    scene.add(light.target)
    if(i) scene.add(light)
  })
  function update(camera,manual,offset) {
    const dirty=maps.needsUpdate || !previous.equals(offset)
    previous.copy(offset)
    axis.set(offset.z,0,-offset.x).normalize()
    up.crossVectors(offset,axis).normalize()
    for(let i=0;i<3;i++){
      const light=lights[i], shadow=light.shadow
      light.color.copy(sun.color)
      light.intensity=sun.intensity
      const width=i===2 ? 720 : i===1 ? Math.max(320,manual) : manual || 112
      if(i===2) focus.set(0,24,20)
      else {
        camera.getWorldDirection(focus)
        focus.multiplyScalar(width*.16).add(camera.position)
        // Move by integral shadow texels, in the light's own coordinate frame.
        const step=width/2048
        for(const basis of [axis,up]){
          const d=focus.dot(basis)
          focus.addScaledVector(basis,Math.round(d/step)*step-d)
        }
      }
      if(!dirty && spans[i]===width && focus.distanceToSquared(light.target.position)<(width*.045)**2) continue
      spans[i]=width
      const half=width/2
      Object.assign(shadow.camera,{left:-half,right:half,bottom:-half,top:half,near:.5,far:1600})
      shadow.camera.updateProjectionMatrix()
      shadow.bias=-.000017
      shadow.normalBias=width/2048*.54
      light.target.position.copy(focus)
      light.target.updateMatrixWorld()
      light.position.copy(offset).setLength(800).add(focus)
      shadow.needsUpdate=maps.needsUpdate=true
      updates[i]++
    }
  }
  return {update,spans,updates,lights}
}
