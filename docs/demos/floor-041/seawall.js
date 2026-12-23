import * as T from './three.module.min.js'

// The exposed side of the land. Low banks are coursed stone under a pale
// coping, with a wet line and weed above the sea. High faces stay bare rock.
export function seaWall({position, rim, noise, twilight, cityLight}) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('rim', new T.Float32BufferAttribute(rim, 2))
  g.computeVertexNormals()
  const mat = new T.MeshLambertMaterial({side: T.DoubleSide})
  mat.onBeforeCompile = shader => {
    shader.uniforms.wallGrit = {value: noise}
    shader.vertexShader = 'attribute vec2 rim;varying vec2 wallRim;varying vec3 wallPoint,wallFace;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n wallRim=rim; wallPoint=position; wallFace=normal;')
    shader.fragmentShader = `uniform sampler2D wallGrit;varying vec2 wallRim;varying vec3 wallPoint,wallFace;
      float chip(vec2 p) { vec3 q=fract(p.xyx*vec3(.1031,.103,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float along = abs(wallFace.x)>abs(wallFace.z) ? wallPoint.z : wallPoint.x;
      vec2 face = vec2(along,wallPoint.y);
      vec3 grit = texture2D(wallGrit,face*.31).rgb-.5, wide = texture2D(wallGrit,face*.043).rgb-.5;
      // Courses of uneven stones, each with its own tone and a dark joint.
      vec2 stone = vec2(along/1.05,(wallRim.x-.24)/.4+.18*grit.g);
      float course = floor(stone.y);
      stone.x = stone.x*(.85+.3*chip(vec2(course,4.)))+.47*course;
      float tone = chip(vec2(floor(stone.x),course))-.5;
      vec2 seam = abs(fract(stone)-.5)*vec2(1.05,.4);
      vec2 thin = max(vec2(.012),fwidth(stone)*vec2(1.05,.4)*.7);
      float joint = max(smoothstep(.525-.03-thin.x,.525,seam.x),smoothstep(.2-.025-thin.y,.2,seam.y));
      float far = clamp(1.6-6.*fwidth(stone.y),0.,1.);
      vec3 masonry = mix(vec3(.50,.415,.31),vec3(.42,.385,.33),smoothstep(-.2,.2,wide.r))*(1.+.42*tone+.35*grit.r);
      masonry *= 1.-.5*joint*far-.14*(1.-far);
      float coping = 1.-smoothstep(.2,.225,wallRim.x);
      float block = smoothstep(.47,.49,abs(fract(along/1.5)-.5))*far;
      masonry = mix(masonry,vec3(.66,.58,.45)*(1.+.2*grit.b-.4*block)*(1.-.45*smoothstep(.15,.2,wallRim.x)),coping);
      vec3 rock = vec3(.49,.385,.265)*(1.+.5*wide.g+.4*grit.r+.18*sin(wallPoint.y*3.+4.*wide.b));
      vec3 wall = mix(masonry,rock,smoothstep(3.6,4.4,wallRim.y));
      // Damp stone and weed follow the tide line.
      float wet = 1.-smoothstep(-.72,-.3,wallPoint.y+.5*wide.g+.25*grit.g);
      wall = mix(wall,vec3(.13,.15,.085)*(1.+grit.r),.82*wet);
      wall = mix(wall,vec3(.20,.27,.08)*(1.+.8*grit.b),.6*smoothstep(.02,.16,wide.b+.6*grit.g)*(1.-coping)*(1.-smoothstep(3.6,4.4,wallRim.y)));
      diffuseColor.rgb = wall*mix(1.,.8,smoothstep(0.,2.5,wallRim.x));
    `)
    cityLight?.apply(shader, 'wallPoint', twilight)
  }
  const mesh = new T.Mesh(g, mat)
  mesh.receiveShadow = true
  return mesh
}
