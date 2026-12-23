// Ported from the Floor 041 vegetation set. Floor 001 loads Three from its import map.
import * as T from 'three'
import { blow } from './wind.js'

// Use the shadowed sunlight already evaluated by Three. Thin edges transmit
// more light when viewed toward the sun. Branches use the solid atlas corner.
export function foliageLight(shader, tree) {
  const crown = tree ? 'vMapUv.x>.06' : 'true'
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
    #include <lights_fragment_end>
    if(${crown}){
      vec2 radial=vMapUv-vec2(.52,.5);
      float rim=smoothstep(.018,.22,dot(radial,radial));
      float openness=.48+.28*rim+.24*vMapUv.y;
      reflectedLight.indirectDiffuse*=openness*1.9;
      reflectedLight.directDiffuse*=.58+.32*openness;
      #if NUM_DIR_LIGHTS > 0
        float back=max(0.,-dot(geometryViewDir,directLight.direction));
        float thin=.15+.85*rim;
        float transmission=(.035+.33*pow(back,4.))*thin;
        // Light scattered through adjacent leaves softens self-shadow edges.
        float wrap=.09+.15*max(0.,dot(geometryNormal,directLight.direction));
        reflectedLight.indirectDiffuse+=directionalLights[0].color*BRDF_Lambert(diffuseColor.rgb)
          *openness*wrap;
        reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(diffuseColor.rgb)
          *vec3(1.,1.07,.72)*transmission;
      #endif
    }
  `)
}

// Shared cutout. The white corner also textures solid branches.
export function leafMaterial(snow = false) {
  const canvas = document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d')
  let seed=41
  const rand=()=>(seed=seed*16807%2147483647)/2147483647
  // Sparse tapering branchlets. Leave transparent gaps between leaf pairs.
  function limb(x,y,X,Y,width){
    c.strokeStyle='#817968'
    c.lineWidth=width
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
  }
  for(let i=0;i<17;i++){
    const side=i%2 ? -1:1, t=i/17
    const y=460-363*t, x=267+13*Math.sin(t*6)
    const reach=side*(115+rand()*92)*Math.sqrt(1-t)
    const rise=65+rand()*87
    limb(x,y,x+reach,y-rise,4)
    limb(x,y,x+1,y-24,6)
    for(let j=0;j<18;j++){
      const k=(j+rand())/18
      const xx=x+reach*k, yy=y-rise*k
      const l=20+rand()*25,w=l*(.21+rand()*.16)
      const value=Math.floor(154+rand()*76+28*k)
      c.save()
      c.translate(xx,yy)
      c.rotate(Math.atan2(-rise,reach)+(j%2?1:-1)*(.5+.76*rand()))
      c.beginPath()
      c.moveTo(0,0)
      c.quadraticCurveTo(l*.45,-w*1.75,l,0)
      c.quadraticCurveTo(l*.61,w*1.92,0,0)
      const light=c.createLinearGradient(0,-w,0,w)
      light.addColorStop(0,'#ffffff')
      light.addColorStop(.48,'rgb('+[value,value,value]+')')
      light.addColorStop(.51,'#babbb9')
      light.addColorStop(1,'#f3f1e8')
      c.fillStyle=light;c.fill()
      c.restore()
    }
  }
  c.fillStyle='white'
  c.fillRect(0,0,28,28)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const mat = new T.MeshLambertMaterial({map, vertexColors:true, side:T.DoubleSide, alphaTest:0.42})
  // Shade the crown as a volume. Intersecting sprays should not read as
  // sheets of paper when the sun grazes the back side of a card.
  mat.onBeforeCompile = shader => {
    foliageLight(shader,true)
    blow(shader)
    shader.vertexShader = 'varying vec3 barkPoint;\nvarying vec3 crownNormal;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
        barkPoint=position;
        #ifdef USE_INSTANCING
        {
          vec3 home=instanceMatrix[3].xyz;
          float own=home.x*2.7+home.z*3.9, size=length(instanceMatrix[1].xyz), rise=max(0.,position.y-.7);
          float gust=gustAt(home.xz+position.xz*.5);
          // The trunk leans a little, the crown more, and each spray trembles alone.
          float lean=size*(.006+.020*gust+.007*sin(windClock*1.3+own))*pow(rise,1.45);
          vec3 push=vec3(windWay.x,0.,windWay.y)*lean;
          if(uv.x>.06){
            float beat=windClock*(2.3+.8*fract(own))+dot(position,vec3(3.1,2.3,3.7))+own;
            push+=size*(.012+.045*gust)*vec3(sin(beat),.6*sin(beat*1.31+1.7),cos(beat*.87));
          }
          transformed+=windIn(instanceMatrix,push);
        }
        #endif
        vec3 radial=position-vec3(0.,2.65,0.);
        radial.y=radial.y*.72+.45;
        #ifdef USE_INSTANCING
          radial=mat3(instanceMatrix)*radial;
        #endif
        crownNormal=normalMatrix*radial;
      `)
    const chunk = '#include <normal_fragment_begin>'
    shader.fragmentShader = 'varying vec3 barkPoint;\nvarying vec3 crownNormal;\n'+shader.fragmentShader.replace(chunk, chunk + `
      if(vMapUv.x<.02){
        float u=barkPoint.x+.71*barkPoint.z;
        float phase=u*158.+sin(barkPoint.y*5.+u*14.)*1.8;
        float groove=pow(.5+.5*sin(phase+sin(phase*.43)),5.);
        float fibres=sin(phase*2.7+sin(5.*barkPoint.y));
        float visible=1.-smoothstep(.5,2.5,fwidth(phase));
        diffuseColor.rgb*=.95+visible*(.13-.47*groove+.085*fibres);
        diffuseColor.rgb*=mix(.77,1.,smoothstep(.0,.46,barkPoint.y));
      }
      if (vMapUv.x > 0.06) {
        vec2 leaf = vMapUv - vec2(0.53, 0.5);
        vec3 sky = mat3(viewMatrix) * vec3(0., 1., 0.);
        normal = normalize(normalize(crownNormal)+sky*(.56+leaf.y)+normal*faceDirection*.16);
        ${snow ? `float load=dot(normalize(crownNormal),sky)*.8+leaf.y*.7+.35*sin(barkPoint.x*9.+barkPoint.z*7.);
        diffuseColor.rgb=mix(diffuseColor.rgb*.8,vec3(.78,.84,.92),smoothstep(.30,.72,load));` : ''}
      }
    `)
  }
  return mat
}
