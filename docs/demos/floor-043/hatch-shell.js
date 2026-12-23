// 兩次孵化共用同一套殼片。只在圓廳展示，不建立角色或戰鬥狀態。
import { T, sin, cos, pi, tau, random, group, mesh } from './kit.js';

const height = 6.35;
function surface(a, t, d = 0) {
  const h = -cos(t * pi),
    r = (2.24 - 0.38 * h) * sin(t * pi) + d;
  return [sin(a) * r, height * (0.5 + 0.5 * h), cos(a) * r];
}

// 甲片的交界共用輪廓。殼頂偏窄，下半部較重，每片都能獨自脫落。
function scales() {
  const geo = new T.BufferGeometry(),
    pos = [],
    uv = [],
    data = [],
    idx = [],
    rand = random(4314);
  const cols = 14,
    rows = 9,
    n = 12;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const id = pos.length / 3,
        seed = rand(),
        center = (tau * (i + 0.5)) / cols;
      for (let y = 0; y <= n; y++)
        for (let x = 0; x <= n; x++) {
          const u = x / n,
            v = y / n;
          const t = (j + v + 0.37 * sin(pi * u) * sin(((j + v) * pi) / rows)) / rows;
          const a = (tau * (i + u)) / cols + 0.86 * sin(3.75 * t - 1.6) + 0.08 * sin(t * 12);
          const ridge = Math.pow(Math.max(0, sin(pi * u) * sin(pi * v)), 0.42);
          const d =
            (0.012 + 0.078 * ridge + 0.036 * Math.exp(-Math.abs(u - 0.5) * 32) * sin(pi * v)) *
            sin(t * pi);
          pos.push(...surface(a, t, d));
          uv.push(u, v);
          data.push(
            center + 0.86 * sin((3.75 * (j + 0.5)) / rows - 1.6),
            seed,
            (j + 0.5) / rows,
            i < cols / 2 ? 1 : 0,
          );
          if (x && y) {
            const k = id + y * (n + 1) + x;
            idx.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1);
          }
        }
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('plate', new T.Float32BufferAttribute(data, 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 裂紋紋理的紅通道是寬度，綠通道紀錄裂紋沿分支到達的時間。
function fractures() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 768;
  const g = c.getContext('2d'),
    rand = random(4382);
  g.lineCap = 'round';
  function path(x, y, dir, len, w, birth, fork) {
    for (let k = 0; k < len; k++) {
      const a = dir + (rand() - 0.5) * 1.48,
        d = 4 + rand() * 15;
      const tx = x + cos(a) * d,
        ty = y + sin(a) * d;
      const age = Math.min(0.99, birth + (k / len) * (1 - birth));
      g.lineWidth = Math.max(0.45, w * (1 - (0.84 * k) / len));
      g.strokeStyle = 'rgb(255,' + Math.floor(age * 255) + ',0)';
      for (let off of [-1024, 0, 1024]) {
        g.beginPath();
        g.moveTo(x + off, y);
        g.lineTo(tx + off, ty);
        g.stroke();
      }
      if (fork && k % 5 === 2)
        path(
          x,
          y,
          dir + (rand() > 0.5 ? 1 : -1) * 1.02,
          5 + Math.floor(10 * rand()),
          w * 0.49,
          age,
          false,
        );
      x = tx;
      y = ty;
    }
  }
  for (let k = 0; k < 9; k++) {
    const x = 110 * k + rand() * 66,
      y = 310 + rand() * 175;
    for (let j = 0; j < 3; j++)
      path(
        x,
        y,
        (tau * j) / 3 + 0.63 * k,
        20 + Math.floor(14 * rand()),
        2.1 + rand() * 3.9,
        rand() * 0.55,
        true,
      );
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = T.RepeatWrapping;
  return tex;
}

export function makeShell(root) {
  const holder = group(root, 0, 0, 0.19, 0);
  const u = {
    dual: { value: 0 },
    beat: { value: 0 },
    split: { value: 0 },
    burst: { value: 0 },
    fissure: { value: fractures() },
  };
  const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, metalness: 0.51, roughness: 0.29 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    const vars =
      'uniform float dual, beat, split, burst; varying vec2 panel; varying vec4 piece; varying vec3 shellP;\n';
    s.vertexShader =
      vars +
      'attribute vec4 plate;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   shellP=position;panel=uv;piece=plate;
   vec3 dir=vec3(sin(plate.x),0.,cos(plate.x));
   float gap=1.-smoothstep(.0,.13,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
   transformed+=dir*split*.022*(1.-gap);
   float f=smoothstep(.0,.94,burst*(1.26-.22*plate.y));
   vec3 pivot=vec3(0.,3.175-3.175*cos(3.14159*plate.z),0.)+2.2*sin(3.14159*plate.z)*dir;
   float angle=f*(1.1+plate.y*3.4);
   vec3 localPart=transformed-pivot;
   localPart.xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*localPart.xy;
   transformed=pivot+localPart*(1.-smoothstep(.61,1.,f));
   transformed+=dir*f*(2.3+3.8*plate.y);
   transformed.y+=f*(2.6+plate.y*2.1)-6.8*f*f;
   transformed.y=max(0.,transformed.y);`,
      );
    s.fragmentShader =
      vars +
      'uniform sampler2D fissure;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   float whiteSide=piece.w*dual;
   float dx=abs(panel.x-.5);
   float edge=min(.5-dx,min(panel.y,1.-panel.y));
   float feather=.5+.5*sin((panel.y-dx*.93)*115.+sin(dx*18.)*.7);
   float flute=pow(feather,6.)*smoothstep(.0,.2,dx);
   float rim=1.-smoothstep(.014,.034,edge);
   float spine=(1.-smoothstep(.004,.016,dx))*smoothstep(.06,.31,panel.y);
   float filigree=(1.-smoothstep(.002,.008,abs(edge-.062)))*.6;
   float trim=max(filigree,max(spine*.8,rim))*smoothstep(.13,.42,piece.z*2.);
   vec3 metalTint=mix(vec3(.31,.115,.036),vec3(.70,.48,.22),whiteSide);
   vec3 base=mix(vec3(.016,.022,.037),vec3(.89,.87,.78),whiteSide);
   diffuseColor.rgb=mix(base*(.69+.28*piece.y+.23*flute),metalTint,trim);
   diffuseColor.rgb*=.46+.54*smoothstep(0.,.09,edge);
   vec2 loc=vec2(atan(shellP.x,shellP.z)/6.283185+.5,clamp(shellP.y/6.35,0.,1.));
   vec2 mark=texture2D(fissure,loc).rg;
   float progress=mark.g/max(.01,mark.r);
   float scar=mark.r*(1.-smoothstep(split-.08,split+.04,progress));
   vec3 heat=mix(vec3(1.,.163,.022),vec3(.39,.78,1.),whiteSide);
   float line=(1.-smoothstep(0.,.014,edge))*(.17+.43*beat+split*.8);
   totalEmissiveRadiance+=heat*(line+scar*(2.3+beat*3.4)+trim*.035);
   totalEmissiveRadiance+=vec3(.21,.32,.48)*pow(1.-abs(dot(normalize(vViewPosition),normalize(vNormal))),3.)*.44;`,
      );
  };
  const shell = mesh(holder, scales(), mat);
  shell.frustumCulled = false;
  const core = mesh(
    holder,
    new T.SphereGeometry(1, 36, 24),
    new T.MeshBasicMaterial(),
    0,
    height / 2,
    0,
  );
  const contact = mesh(
    root,
    new T.PlaneGeometry(7, 7),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: u,
      vertexShader:
        'varying vec2 p;void main(){p=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 p;uniform float dual,beat,split,burst;
 void main(){float r=length(p);float light=(.12+.31*beat+.58*split)*smoothstep(.08,.65,r);
 vec3 glow=mix(vec3(1.,.14,.02),vec3(.33,.74,1.),dual*smoothstep(-.24,.24,p.x));
 gl_FragColor=vec4(glow*light,(1.-smoothstep(.06,.99,r))*(1.-burst));}`,
    }),
    0,
    0.205,
    0,
  );
  contact.rotation.x = -pi / 2;
  const rng = random(4355),
    motes = [];
  for (let i = 0; i < 260; i++) motes.push(tau * rng(), rng(), rng());
  const sparks = new T.BufferGeometry();
  sparks.setAttribute('position', new T.Float32BufferAttribute(motes, 3));
  const dust = new T.Points(
    sparks,
    new T.ShaderMaterial({
      uniforms: { ...u, age: { value: 0 } },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `uniform float age,dual,burst;varying vec4 col;
 void main(){
 float f=fract(position.y+age*(.09+.076*position.z));
 float a=position.x+f*2.;
 float r=mix(5.8,1.35,sqrt(f))+burst*position.z*5.;
 vec3 p=vec3(sin(a)*r,.17+f*f*(4.+4.*position.z),cos(a)*r);
 col=vec4(mix(vec3(1.,.44,.13),vec3(.6,.87,1.),dual*step(0.,p.x)),sin(f*3.14159)*(.43+.56*position.z));
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=1.+position.z*2.3;}`,
      fragmentShader:
        'varying vec4 col;void main(){gl_FragColor=col*max(0.,1.-length(gl_PointCoord*2.-1.));}',
    }),
  );
  dust.frustumCulled = false;
  root.add(dust);
  return (state) => {
    holder.visible = dust.visible = contact.visible = !!state;
    if (!state) return;
    const { dual, age, beat, split, burst } = state;
    u.dual.value = +dual;
    u.beat.value = beat;
    u.split.value = split;
    u.burst.value = burst;
    dust.material.uniforms.age.value = age;
    holder.scale.set(1 + 0.018 * beat, 1 + 0.009 * beat, 1 + 0.018 * beat);
    core.material.color.set(dual ? 0xfff1ca : 0xff5109).multiplyScalar(1 + beat);
    core.scale.set(1.56, 2.61, 1.56).multiplyScalar(1 - burst);
  };
}
