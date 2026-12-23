import { tideMesh, swell, impact } from './surf.js';
import { T, pi, tau, sin, cos, canvas, random, mesh, group } from './kit.js';
import { apron, tideDrop, step, gate, span, tower, H, R } from './layout.js';
export const noise = `
float hash(vec2 p){
 vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 v){
 float f=0.,w=.5;
 for(int i=0;i<5;i++){f+=w*noise(v);v=mat2(1.68,1.24,-1.24,1.68)*v;w*=.5;}
 return f;
}
`;
export const dusk = { value: 0 },
  time = { value: 0 };
export const vertexShader = `varying vec3 world;
void main(){world=(modelMatrix*vec4(position,1.)).xyz;
gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;
export function climate(scene, renderer) {
  const sky = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { time, weather: { value: 0 }, dusk, detailSky: { value: 0 }, horizon: { value: 0 } },
    vertexShader,
    fragmentShader: `varying vec3 world;uniform float time,dusk,detailSky,horizon,weather;
  ${noise}
  void main(){
    vec3 v=normalize(world-cameraPosition);
    vec3 hor=mix(vec3(.82,.91,.96),vec3(1.,.62,.37),dusk);
    vec3 zen=mix(vec3(.10,.40,.76),vec3(.13,.13,.33),dusk);
    vec3 col=mix(hor,zen,pow(clamp(v.y,0.,1.),.48));
    col=mix(col,mix(vec3(.23,.47,.82),vec3(.024,.2,.58),smoothstep(.00,.4,max(v.y,0.))),detailSky*(1.-dusk));
    float a=fbm(v.xz*2./(.09+abs(v.y)));
    float c=smoothstep(.44,.69,a);
    float wisp=fbm(v.xz*9.7/(.13+abs(v.y))+a*1.34);
    float cumulus=smoothstep(.38,.69,a*.78+wisp*.24);
    vec3 clouds=mix(vec3(.63,.725,.813),vec3(1.2,1.15,1.),smoothstep(.32,.66,wisp*.68+a*.32));
    col=mix(col,mix(mix(vec3(.99,.99,1.),clouds,detailSky),vec3(1.,.73,.54),dusk),mix(c*.85,cumulus*.9,detailSky));
    if(v.y<0.) col=mix(hor,vec3(1.,.98,.95),smoothstep(.27,.68,a));
    col=mix(col,hor,(1.-smoothstep(.0,.09,abs(v.y)))*detailSky);
    if(horizon>.5){
      vec3 ray=vec3(.309017*v.x+.951057*v.z,v.y,.951057*v.x-.309017*v.z);
      vec3 sun=normalize(vec3(-.582,.091,1.));
      float m=length(ray-sun);
      float level=clamp(ray.y,0.,1.);
      vec3 gradient=mix(vec3(.84,.384,.193),vec3(.069,.105,.219),smoothstep(-.036,.57,level));
      float f=fbm(vec2(ray.x,level*1.32)*7.5/(.68+ray.z*.42));
      float threads=fbm(vec2(ray.x,level*1.34)*35.+f*2.35);
      float puff=smoothstep(.44,.628,.67*f+.33*threads);
      vec3 summer=mix(vec3(.34,.598,.94),vec3(.017,.152,.51),smoothstep(.0,.381,level));
      col=mix(summer,mix(vec3(.52,.62,.74),vec3(1.14),smoothstep(.40,.73,threads*.63+level*.42+.23)),puff*.78);
      vec3 vapor=mix(vec3(.25,.19,.267),vec3(1.32,.52,.22),exp(-m*2.72)*1.06+threads*.14);
      gradient=mix(gradient,vapor,puff*.84);
      float glow=smoothstep(.4,.56,f*.59+threads*.41)*(1.-smoothstep(.56,.64,f*.59+threads*.41));
      gradient+=glow*vec3(.49,.184,.05)*exp(-1.38*m);
      gradient+=vec3(1.,.362,.095)*(.048/(m+.07)+.37*exp(-m*10.));
      gradient+=vec3(3.8,3.66,2.6)*(1.-smoothstep(.009,.014,m));
      gradient=mix(gradient,vec3(.52,.303,.286),1.-smoothstep(-.011,.066,ray.y));
      col=mix(col,gradient,dusk);
    }
    if(weather>0.){
    vec2 q=v.xz/(.15+abs(v.y));float n=fbm(q*1.34);
    float wisps=fbm(q*4.33+2.4*n);
    float mass=pow(.42*n+.58*wisps,.83);
    vec3 sun=normalize(vec3(-.32,.34,-.91));
    float halo=max(0.,dot(sun,v));
    col=mix(col,vec3(.53,.708,.88),.32)+.21*pow(halo,24.);
    if(weather==1.||weather==6.)col=mix(col,vec3(.052,.221,.469),smoothstep(.13,.58,v.y)*.37);if(weather==4.)col=mix(vec3(.057,.036,.041),vec3(.39,.116,.059),mass*(1.-smoothstep(-.21,.51,v.y)))+.11*wisps;
    if(weather==5.){
      float wall=smoothstep(.33,.51,mass-.19-1.09*v.y-.36*v.z);
      col=mix(col,vec3(.162,.042,.013)+mass*vec3(.68,.31,.106),wall);
    }
    if(weather==10.){
      vec3 lit=mix(vec3(.27,.32,.45),vec3(1.,.897,.751),smoothstep(.294,.78,mass));
      col=mix(col,lit+pow(wisps,3.)*.49,1.-smoothstep(-.21,.04,v.y));
    }
    }
    if(weather>0.&&weather!=4.&&weather!=10.&&v.y>0.){
      vec2 uv=v.xz/(.16+v.y)*1.69+vec2(time*.004,0.);
      float base=fbm(uv);
      float edge=fbm(uv*3.14+base*2.13);
      float density=.64*base+.36*edge;
      float lightSide=fbm(uv+vec2(.065,.092));
      float silver=smoothstep(.429,.52,density)*(1.-smoothstep(.52,.63,density));
      float sunlight=clamp(.67+3.7*(base-lightSide)+.37*(edge-.57),0.,1.);
      vec3 cloud=mix(vec3(.209,.299,.414),vec3(1.18,1.14,1.08),sunlight)+.21*silver;
      vec3 air=mix(vec3(.405,.613,.856),vec3(.029,.153,.445),smoothstep(.015,.51,v.y));
      float field=weather==1.||weather>=6.?1.:0.;
 float cloudMask=smoothstep(.433,.57,density-.071*field);
      vec3 skyLit=mix(air,cloud,cloudMask);
      skyLit+=vec3(1.,.89,.6)*pow(max(0.,dot(v,normalize(vec3(-.65,.53,-.59)))),53.)*.52;
      if(weather==5.)skyLit=mix(skyLit,vec3(.545,.264,.132),.65);
      if(field>.5){
 float angle=1.256637*(weather==1.?.5:weather-4.5);
 vec3 local=vec3(v.x*cos(angle)+v.z*sin(angle),v.y,-v.z*cos(angle)+v.x*sin(angle));
 vec3 direction=normalize(vec3(weather==1.?.97:weather==9.?-1.1:-.47,.56,1.));
 float ds=length(direction-local);
 skyLit+=vec3(1.,.86,.69)*(.051/(ds+.043)+2.1*exp(-63.*ds)+2.8*(1.-smoothstep(.008,.015,ds)));
 }
 col=mix(col,skyLit,(.83+.13*field)*smoothstep(0.,.085,v.y));
    }
    gl_FragColor=vec4(col,1.);
  }`,
  });
  const dome = mesh(scene, new T.SphereGeometry(12000, 48, 32), sky);
  dome.renderOrder = -1;
  const light = new T.DirectionalLight(),
    hemi = new T.HemisphereLight();
  scene.add(light, light.target, hemi);
  light.layers.enable(2);
  hemi.layers.enable(2);
  dome.layers.enable(2);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, {
    left: -72,
    right: 72,
    bottom: -72,
    top: 72,
    near: 0.5,
    far: 450,
  });
  light.shadow.normalBias = 0.025;
  light.shadow.bias = -0.000065;
  const tex = canvas(256, (c, n) => {
    const g = c.createLinearGradient(0, 0, 0, n);
    for (const [t, k] of [
      [0, '#458bcd'],
      [0.42, '#bddfff'],
      [0.49, '#fff8df'],
      [0.53, '#7c6a5d'],
      [1, '#483830'],
    ])
      g.addColorStop(t, k);
    c.fillStyle = g;
    c.fillRect(0, 0, n, n);
    c.fillStyle = '#fff';
    c.fillRect(80, 58, 32, 57);
    for (let i = 0; i < 48; i++) {
      const x = i * 5.33;
      c.fillStyle = i % 2 ? '#412319' : '#2c3338';
      c.fillRect(x, 114 + 5 * sin(i * 13), 2 + (i % 5), 21);
      c.fillStyle = i % 3 ? '#ffe0ac' : '#fef1d0';
      c.fillRect(x + 1, 121, 1.3, 5 + (i % 5));
    }
  });
  tex.mapping = T.EquirectangularReflectionMapping;
  const env = new T.PMREMGenerator(renderer);
  scene.environment = env.fromEquirectangular(tex).texture;
  env.dispose();
  tex.dispose();
  scene.environmentIntensity = 0.72;
  const water = group(scene, -step);
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute([-span, -2, -gate, span, -2, -gate, 0, -2, -R], 3),
  );
  const swellGrid = tideMesh(),
    closeSea = { value: 0 };
  // 低潮時補齊退水後露出的兩岸，避免從塔前自由鏡頭看見地表下方。
  const skirt = group(water);
  const bank = new T.MeshStandardMaterial({ color: 0x705746, roughness: 0.93 });
  for (const k of [-1, 1]) {
    const coast = mesh(
      skirt,
      new T.BoxGeometry(0.56, tideDrop + 0.42, Math.hypot(span, R - gate)),
      bank,
      k * span * 0.5,
      -2 - tideDrop * 0.5,
      -(gate + R) * 0.5,
    );
    coast.rotation.y = (k * pi) / 10;
  }
  mesh(skirt, new T.BoxGeometry(span * 2, 2 + tideDrop, 0.5), bank, 0, -2, -gate);
  const sea = mesh(
    water,
    geo,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { time, dusk, closeSea },
      vertexShader: swell,
      fragmentShader: `varying vec3 world,oceanGradient;uniform float time,dusk,closeSea;
  ${impact}
  ${noise}
  void main(){
    vec2 p=world.xz;
    vec3 v=normalize(cameraPosition-world);
    float d=length(cameraPosition-world);
    vec2 q=vec2(dot(p,vec2(.309017,.951057)),dot(p,vec2(.951057,-.309017)));
    float coast=min(651.09-.32492*(q.y-896.149)-abs(q.x),q.y-896.149);
    float tower=length(q-vec2(0.,1564.1))-64.;
    float s=min(coast,tower);
    float field=fbm(p*.013);
    vec2 u=p*vec2(.28,.67)+time*.22;
    float a=fbm(u+field*4.);
    float b=fbm(u*2.7-time*.4+a*4.);
    float wave=a*.65+b*.35;
    vec3 col=mix(vec3(.018,.16,.27),vec3(.05,.49,.61),wave*.78+field*.25);
    col+=vec3(.04,.18,.14)*exp(-max(s,0.)*.022);
    col+=vec3(.34,.5,.61)*pow(1.-v.y,5.)*wave;
    col+=smoothstep(.65,.85,wave)*.45;
    col+=smoothstep(.76,.93,b)*.6;
    col=mix(col,vec3(.84,.96,1.),smoothstep(.55,.79,wave+exp(-abs(s)*.17)*.37)*.88);
    col=mix(col,mix(vec3(.015,.181,.325),vec3(.114,.403,.52),field)+.101*noise(p*vec2(.051,.167)+field*2.)+.68*exp(-abs(coast)*.035)*(.54+wave),smoothstep(360.,1850.,cameraPosition.y)*.95);
    if(closeSea<.5&&cameraPosition.y<490.){
      vec2 swellUV=vec2(q.x*.108+q.y*.032,q.y*.249+q.x*.037);
      float groundswell=sin(swellUV.y+.63*sin(swellUV.x)+time*1.31+1.83*field);
      float stall=sin(.87*max(coast,0.)+1.86*time+wave*3.4+field*3.);
      float beach=1.-smoothstep(1.,32.,coast);
      float foam=(.61+.36*noise(p*2.13+time*.37))*smoothstep(.51,.96,stall*.72+b*.6)*beach;
      float cap=smoothstep(.64,.87,wave*.63+groundswell*.28+.24*noise(p*.82-time*.37));
      vec3 deep=mix(vec3(.006,.049,.103),vec3(.016,.175,.287),wave+.24*groundswell);
      deep+=vec3(.055,.108,.135)*pow(1.-clamp(v.y,0.,1.),4.);
      deep+=vec3(.03,.12,.12)*beach;
      col=mix(deep,col,.22);
      col=mix(col,vec3(.72,.89,.97),clamp(cap*.83+foam,0.,1.));
      col+=vec3(.61,.84,1.)*smoothstep(.64,.82,b)*(.67+.31*groundswell);
      col=mix(col,vec3(.32,.49,.66),smoothstep(230.,1280.,d)*.49);
    }
    if(tower<176.){
      float apron=length(vec2(q.x/${(apron.radius + 0.43).toFixed(2)},(q.y-1504.1)/22.65));
      float surf=min(tower,(apron-1.)*21.);
      surf=min(surf,max(abs(q.x)-${apron.stair},1473.35-q.y));
      float shore=abs(surf)+6.2*(a-.5)+.63*(noise(p*3.)-.5);
      float foam=smoothstep(.42,.76,b+exp(-abs(shore)*.9)*.47+.23*(noise(p*6.)-.45));
      vec3 tide=mix(col*vec3(.073,.122,.228),vec3(.9,.97,1.),foam*exp(-abs(shore)*.49));
      vec2 ripple=vec2(noise(u*4.),noise(u*3.1+7.4));
      float shine=smoothstep(.6,.83,b+.25*(ripple.x-.5));
      tide=tide*(.69+.71*ripple.y)+shine*vec3(.18,.27,.34);
      col=mix(tide,col,smoothstep(40.,176.,tower));
      col+=vec3(1.,.78,.45)*smoothstep(.65,.83,b)*smoothstep(4.,24.,-q.x)*(1.-smoothstep(45.,124.,tower));
    }
    if(closeSea>.5){
     vec2 loc=vec2(q.x,${tower.toFixed(3)}-q.y);
     vec2 drift=loc*vec2(.49,.85)+vec2(.15,.41)*time;
     float quayD=min(tower,shoreDistance(loc));
     float pulse=strike(loc,time),age=shoreAge(loc,time);
     float retreat=age*2.56-1.3;
     float ringWave=exp(-abs(quayD-retreat+(a-.48)*1.68)*1.79)*exp(-abs(quayD)*.32)*smoothstep(.04,.48,age)*(1.-smoothstep(1.96,2.565,age));
     float ridge=oceanGradient.z;
     float micro=noise(drift*7.8+wave)-.5;
     vec2 slope=oceanGradient.xy+.21*vec2(micro,noise(drift*11.+a)-.5);
     slope+=.074*vec2(sin(6.3*drift.x+3.*b),cos(12.*drift.y+4.*a));
     vec3 normal=normalize(vec3(-.309017*slope.x+.951057*slope.y,1.,-.951057*slope.x-.309017*slope.y));
     float angle=clamp(dot(normal,v),0.,1.);
     float fresnel=.026+.974*pow(1.-angle,5.);
     float farSea=smoothstep(106.,340.,d);
     float occlusion=1.-smoothstep(0.,32.,quayD);
     vec3 refl=reflect(-v,normal);
     float reflectedSky=smoothstep(-.08,.68,refl.y);
     vec3 skyColor=mix(vec3(.23,.35,.43),vec3(.095,.259,.505),reflectedSky);
     skyColor=mix(skyColor,vec3(.165,.087,.042),occlusion*smoothstep(.25,.67,b)*.72);
     vec3 deep=mix(vec3(.005,.029,.064),vec3(.013,.118,.156),smoothstep(.15,.82,wave+ridge*.32));
     col=mix(deep,skyColor*(.5+.42*wave),.15+.85*fresnel);
     col*=.94-.36*occlusion;
     vec3 sun=normalize(vec3(.52,.29,-.82));
     vec3 halfDir=normalize(sun+v);
     float lobe=clamp(dot(halfDir,normal),0.,1.);
     float sparkle=pow(lobe,258.)*1.32+pow(lobe,39.)*.15;
     col+=sparkle*vec3(1.27,.71,.32)*(.07+.93*smoothstep(4.,47.,-loc.x));
     float falloff=exp(-abs(quayD+.9*(a-.46))*.69);
     float bubbles=noise(drift*17.+micro*.31);
     float ribbons=abs(b-.46)*5.+.21*(bubbles-.5);
     float curl=smoothstep(.45,.89,falloff+.35*ridge+.55*(a-.37)+micro*.39);
     float lace=smoothstep(.23,.79,ribbons)*exp(-abs(quayD)*.44);
     float laceEdge=1.-smoothstep(.034,.117,abs(b-.46)+.08*(bubbles-.5));
     float foam=clamp(curl*(.54+.39*pulse)+lace*.27+smoothstep(.47,1.06,ridge)*.68+
                  ringWave*(.28+.74*laceEdge)*smoothstep(.08,.68,bubbles+.16),0.,1.);
     vec3 foamColor=mix(vec3(.39,.54,.63),vec3(.98,.99,1.),bubbles*.72+.19);
     float wake=exp(-abs(quayD-1.2-age*2.08)*.94)*exp(-age*.83);
     vec2 backwash=drift*vec2(2.43,1.8)+vec2(.67*a,age*3.);
     float filament=1.-smoothstep(.007,.106,abs(fbm(backwash+micro*.16)-.53));
     foam=clamp(foam*(.79+.26*bubbles)+wake*(.33+.66*filament)+.24*filament*exp(-abs(quayD)*.39),0.,1.);
     col=mix(col,foamColor,foam);
     col=mix(col,vec3(.061,.166,.263)+vec3(.11,.13,.17)*wave,farSea);
    }
    col*=mix(vec3(1.),vec3(1.15,.68,.60),dusk);
    gl_FragColor=vec4(col,1.);
  }`,
    }),
  );
  function set(evening, atlas) {
    dusk.value = +evening;
    light.color.set(evening ? 0xffae68 : 0xffedd4);
    light.intensity = evening ? 2.6 : 2.35;
    hemi.color.set(evening ? 0xb0b8ea : 0xe5f3ff);
    hemi.groundColor.set(evening ? 0x845d69 : 0xc9a47d);
    hemi.intensity = evening ? 0.82 : 1.12;
    scene.fog = atlas ? null : new T.FogExp2(evening ? 0xda957a : 0xcde0ed, 0.00039);
    scene.environmentIntensity = evening ? 0.38 : 0.77;
  }
  return {
    dome,
    set,
    focus(p, id) {
      const habitat = id.startsWith('W');
      if (habitat) id = ['F02', 'F01', 'F03', 'F04', 'F05'][Number(id[2]) - 1];
      dome.position.copy(p);
      sky.uniforms.weather.value = id === 'E01' ? 10 : id.startsWith('F') ? Number(id.slice(1)) : 0;
      const dock = id === 'S03' || id === 'S05';
      closeSea.value = +dock;
      sea.visible = id !== 'S02' && id !== 'S04';
      sky.uniforms.horizon.value = +!sea.visible;
      sea.geometry = dock ? swellGrid : geo;
      skirt.visible = dock;
      const detail = ['C01', 'S01', 'S03', 'S05'].includes(id);
      sky.uniforms.detailSky.value = +(/^[FE]/.test(id) || detail || ['C02', 'S02', 'S04'].includes(id));
      if (/^[FE]/.test(id)) {
        const at = Math.atan2(p.x, -p.z),
          dir = new T.Vector3(-120, 84, -69).applyAxisAngle(new T.Vector3(0, 1, 0), -at);
        if (!habitat && ['F01', 'F06', 'F07', 'F08', 'F09'].includes(id))
          dir
            .set(id === 'F01' ? 100 : id === 'F09' ? -110 : -47, 56, -100)
            .applyAxisAngle(new T.Vector3(0, 1, 0), -at);
        if (id === 'F03') dir.set(-72, 142, -86);
        if (habitat)
          dir
            .fromArray(
              id === 'F02'
                ? [92, 69, -111]
                : id === 'F01'
                  ? [-119, 82, -86]
                  : id === 'F03'
                    ? [58, 151, -61]
                    : id === 'F04'
                      ? [104, 34, 42]
                      : [-131, 46, -73],
            )
            .applyAxisAngle(new T.Vector3(0, 1, 0), -at);
        light.target.position.copy(p);
        light.position.copy(p).add(dir);
        const reach = habitat ? 29 : id === 'F03' ? 35 : id === 'F02' || id === 'F05' ? 90 : 16;
        Object.assign(light.shadow.camera, {
          left: -reach,
          right: reach,
          top: reach,
          bottom: -reach,
          far: 450,
        });
        light.shadow.camera.updateProjectionMatrix();
        light.intensity = dusk.value ? 2.81 : id === 'F03' ? 4.12 : 3.35;
        hemi.intensity = id === 'F03' ? 0.93 : 0.94;
        scene.environmentIntensity = id === 'F03' ? 0.53 : 0.58;
        light.color.set(dusk.value ? 0xffb055 : id === 'F08' || id === 'F09' ? 0xffd7a2 : 0xffe7c9);
        if (scene.fog) {
          scene.fog.density =
            id === 'F03' ? (habitat ? 0.013 : 0.023) : id === 'F05' ? 0.00247 : 0.00145;
          scene.fog.color.set(
            id === 'F05' ? 0xab6842 : id === 'F03' ? 0x657e70 : id === 'F04' ? 0x653a2c : 0xc7deeb,
          );
        }
        if (habitat) {
          const n = ['F02', 'F01', 'F03', 'F04', 'F05'].indexOf(id);
          if (!dusk.value) {
            light.intensity = [4.43, 3.81, 4.72, 2.31, 3.65][n];
            light.color.set([0xffe1a6, 0xfff7da, 0xfff0b7, 0xff8744, 0xffbc7a][n]);
            hemi.color.set([0xc8dcff, 0xd8f6ff, 0xbadecd, 0xe7978b, 0xffe2b2][n]);
            hemi.groundColor.set([0xf9b653, 0x257088, 0x889852, 0xff390c, 0xdc8e53][n]);
            hemi.intensity = [0.97, 1.19, 1.13, 1.39, 1.02][n];
          }
          if (scene.fog) {
            scene.fog.density = [0.0023, 0.00162, 0.026, 0.0081, 0.0051][n];
            scene.fog.color.set([0xffdf9c, 0xaad9ee, 0x8fae9a, 0xa04225, 0xe89d60][n]);
          }
        }
        return;
      }
      if (id === 'shop') {
        // 整座城共享日照方向，過街或反看後門時光源保持連續。
        const v = dusk.value ? new T.Vector3(-176, 56, 80) : new T.Vector3(-120, 165, 86);
        light.target.position.copy(p);
        light.position.copy(p).add(v);
        Object.assign(light.shadow.camera, { left: -31, right: 31, top: 31, bottom: -31, far: 450 });
        light.shadow.camera.updateProjectionMatrix();
        light.intensity = dusk.value ? 1.97 : 3.84;
        hemi.intensity = dusk.value ? 0.89 : 1.24;
        scene.environmentIntensity = dusk.value ? 0.44 : 0.71;
        return;
      }
      if (id === 'T02' || id === 'T03') {
        const up = new T.Vector3(0, 1, 0);
        light.target.position.set(0, 340, -tower).applyAxisAngle(up, -step);
        light.position
          .copy(light.target.position)
          .add(new T.Vector3(-153, 105, -39).applyAxisAngle(up, -step));
        Object.assign(light.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, far: 520 });
        light.shadow.camera.updateProjectionMatrix();
        light.intensity = dusk.value ? 1.83 : 2.74;
        light.color.set(dusk.value ? 0xffa454 : 0xffdfab);
        hemi.intensity = 0.84;
        scene.environmentIntensity = 0.56;
        if (scene.fog) scene.fog.density = 0.002;
        return;
      }
      if (id === 'T01' || id === 'S06') {
        const inner = id === 'T01',
          warm = !!dusk.value;
        const limit = inner ? 71 : 134;
        Object.assign(light.shadow.camera, {
          left: -limit,
          right: limit,
          top: limit,
          bottom: -limit,
          far: 520,
        });
        light.shadow.camera.updateProjectionMatrix();
        const up = new T.Vector3(0, 1, 0);
        light.target.position
          .set(0, inner ? 45 : 4, inner ? -tower : -gate + 66)
          .applyAxisAngle(up, -step);
        const ray = inner ? new T.Vector3(-76, 135, 173) : new T.Vector3(67, 76, -211);
        light.position.copy(light.target.position).add(ray.applyAxisAngle(up, -step));
        light.color.set(inner ? 0xffcb89 : warm ? 0xffb567 : 0xffe4b7);
        light.intensity = inner ? 2.72 : warm ? 4.31 : 3.85;
        hemi.color.set(inner ? 0xa2b0d1 : warm ? 0xb5c1fe : 0xe1efff);
        hemi.groundColor.set(inner ? 0x806454 : warm ? 0xc09482 : 0xb79872);
        hemi.intensity = inner ? 0.67 : warm ? 0.98 : 1.3;
        scene.environmentIntensity = inner ? 0.32 : warm ? 0.54 : 0.76;
        if (scene.fog) {
          scene.fog.color.set(inner ? 0x302931 : warm ? 0xe3a493 : 0xcadfeb);
          scene.fog.density = inner ? 0.00195 : 0.00085;
        }
        return;
      }
      if (['C02', 'S02', 'S04'].includes(id)) {
        const timber = id === 'C02',
          far = id === 'S04',
          twilight = dusk.value > 0;
        const offset = timber ? step * 2 : step;
        const ext = timber ? 33 : far ? 295 : 26;
        const camera = light.shadow.camera;
        Object.assign(camera, { left: -ext, right: ext, top: ext, bottom: -ext, far: far ? 1650 : 450 });
        camera.updateProjectionMatrix();
        if (scene.fog) scene.fog.density = timber ? 0.0043 : far ? 0.00095 : 0.00067;
        light.color.set(twilight ? 0xffb561 : 0xffe7c4);
        light.intensity = twilight ? 4.26 : timber ? 3.91 : 4.15;
        hemi.color.set(twilight ? 0xadc1fa : 0xd6e9ff);
        hemi.groundColor.set(twilight ? 0xa87466 : 0xd5b28d);
        hemi.intensity = twilight ? 0.83 : 1.29;
        scene.environmentIntensity = twilight ? 0.49 : 0.75;
        const at = far
          ? new T.Vector3(0, 171, -tower)
          : new T.Vector3(0, 0, timber ? -gate + 18 : -gate - 6);
        light.target.position.copy(at.applyAxisAngle(new T.Vector3(0, 1, 0), -offset));
        const dir = twilight
          ? new T.Vector3(-1, 0.21, 0.31)
          : new T.Vector3(timber ? 1.16 : 1, timber ? 1.38 : 0.92, timber ? 0.63 : 0.45);
        light.position.copy(light.target.position).add(
          dir
            .normalize()
            .multiplyScalar(far ? 780 : 165)
            .applyAxisAngle(new T.Vector3(0, 1, 0), -offset),
        );
        return;
      }
      light.shadow.camera.far = 450;
      const extent = id === 'C01' ? 31 : id === 'S01' ? 54 : 72;
      const cam = light.shadow.camera;
      Object.assign(cam, { left: -extent, right: extent, top: extent, bottom: -extent });
      cam.updateProjectionMatrix();
      if (scene.fog)
        scene.fog.density = /^F/.test(id)
          ? 0.0016
          : id === 'C01'
            ? 0.00324
            : id === 'S01'
              ? 0.000315
              : detail
                ? 0.00192
                : 0.00039;
      if (!dusk.value) {
        light.intensity = detail ? (id === 'S01' ? 4.27 : 4.08) : 2.35;
        hemi.intensity = id === 'S01' ? 1.28 : 1.16;
        scene.environmentIntensity = detail ? 0.72 : 0.77;
        light.color.set(detail ? 0xffdfae : 0xffedd4);
      }
      light.target.position.copy(p);
      if (detail && !dusk.value) {
        const a = id === 'C01' ? 0 : step;
        const aim = id === 'C01' ? 9 : id === 'S01' ? 36 : 77;
        light.target.position.add(
          new T.Vector3(sin(a) * aim, id === 'S03' || id === 'S05' ? 14 : 0, -cos(a) * aim),
        );
        const offset = new T.Vector3(
          id === 'S01' ? -97 : id === 'C01' ? -129 : -154,
          id === 'S03' || id === 'S05' ? 76 : id === 'C01' ? 157 : 197,
          id === 'S01' ? 118 : id === 'C01' ? 93 : 78,
        ).applyAxisAngle(new T.Vector3(0, 1, 0), -a);
        light.position.copy(light.target.position).add(offset);
        return;
      }
      light.position
        .copy(p)
        .add(dusk.value ? new T.Vector3(-176, 56, 80) : new T.Vector3(-120, 165, 86));
    },
  };
}
