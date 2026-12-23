// Built in the offline page only. RG stores signed tangent slopes, B stores
// roughness. Use the same atlas layout and orientation as the colour textures.
function surfaceData(source, size, facade) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.drawImage(source, 0, 0, size, size)
  const image = ctx.getImageData(0, 0, size, size)
  const h = new Float32Array(size * size)
  for (let i=0; i<h.length; i++) {
    const [r,g,b] = image.data.subarray(4*i,4*i+3)
    h[i] = (.3*r+.6*g+.1*b)/255
  }
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const i = x+y*size
    const u = 4*(x+.5)/size, v = 4*(y+.5)/size
    const id = facade ? Math.floor(u)+4*Math.floor(v) : -1
    const strength = facade ? 1.1 : 1.7
    let dx = (h[x ? i-1 : i]-h[x<size-1 ? i+1 : i])*strength
    let dy = (h[y<size-1 ? i+size : i]-h[y ? i-size : i])*strength
    let roughness = .91-.23*h[i]
    if (id===3) {
      // Sixteen curved pans and eight overlapping courses per roof face.
      dx = .31*Math.sin(32*Math.PI*u-Math.PI)+dx*.34
      dy = (v*8%1>.9 ? -.3 : .054)+dy*.34
      roughness -= .12
    }
    const length = Math.hypot(dx,dy,1)
    // Quantize fine variation before lossless compression. Keep flat normals neutral.
    image.data.set([128+4*Math.round(32*dx/length),128+4*Math.round(32*dy/length),
      4*Math.round(64*roughness),255],4*i)
  }
  ctx.putImageData(image,0,0)
  return canvas.toDataURL().split(',')[1]
}

export async function bakePBR({T,scene,town}) {
  const {setupLighting} = await import('./lighting.js')
  const {prepareMaterials} = await import('./materials.js')
  const facade = town.coast.paint.map.image
  const maps = {
    'facade-nr.webp':surfaceData(facade,512,true),
    'stone-nr.webp':surfaceData(town.ground.material.map.image,512,false),
  }
  const renderer = new T.WebGLRenderer()
  renderer.debug.onShaderError = (gl,program,vs,fs) => {
    throw Error(gl.getProgramInfoLog(program)+gl.getShaderInfoLog(vs)+gl.getShaderInfoLog(fs))
  }
  const camera = new T.CubeCamera(.15,650,new T.WebGLCubeRenderTarget(128))
  camera.position.set(0,5,5)
  town.sky.position.copy(camera.position)
  const light = setupLighting(scene,camera,renderer,town.twilight,town.sky,town.water)
  town.foliage()
  town.trees.update(camera)
  prepareMaterials(scene,town,()=>{},name=>'data:image/png;base64,'+maps[name])
  town.detail.update(camera)
  light.districtShadows(false,false,null)
  await new Promise(resolve=>{T.DefaultLoadingManager.onLoad=resolve})
  camera.update(renderer,scene)
  // Three's equirectangular lookup uses atan(z,x) for longitude.
  const view = new T.Scene()
  view.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{probe:{value:camera.renderTarget.texture}},
    vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform samplerCube probe; varying vec2 st;
      void main(){
        vec2 a=(st-.5)*vec2(6.2831853,3.14159265);
        vec3 dir=vec3(cos(a.x)*cos(a.y),sin(a.y),sin(a.x)*cos(a.y));
        gl_FragColor=textureCube(probe,dir);
        #include <colorspace_fragment>
      }`,
  })))
  renderer.setSize(512,256)
  renderer.render(view,new T.OrthographicCamera(-1,1,1,-1,0,1))
  maps['harbour-probe.webp']=renderer.domElement.toDataURL('image/webp',.94).split(',')[1]
  return maps
}
