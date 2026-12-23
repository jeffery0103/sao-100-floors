import * as T from './three.module.min.js'

const { sin, cos, PI: pi } = Math

// The sea around the whole coast: a refracted seabed, the mirrored skyline and foam.
// lighting.js adds the dusk and night colours to this shader.
export function buildSea({ mesh, texture, noiseField, clock, reflections }) {
  // Low-frequency refracted seabed. The brush marks represent stones and the
  // light sand seen between them, in a 164 m square centred on the harbour.
  function coralShelf() {
    let seed = 81
    const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    return texture(1536, (c, n) => {
      c.fillStyle = '#679991'
      c.fillRect(0, 0, n, n)
      c.translate(n / 2, 1120)
      c.scale(n / 164, -n / 164)
      for (let j = 0; j < 830; j++) {
        let x = (R() - 0.5) * 164,
          z = R() * 90
        let col = ['#2e726d', '#c0cf98', '#768456', '#93a479'][j % 4]
        for (let k = 0; k < 14; k++) {
          const s = 0.21 + R() * 0.79,
            a = R() * pi * 2,
            d = R() * 3.44
          const u = x + cos(a) * d,
            v = z + sin(a) * d
          const g = c.createRadialGradient(u - 0.24 * s, v + 0.31 * s, 0.03 * s, u, v, s)
          g.addColorStop(0, '#ded996')
          g.addColorStop(0.37, col)
          g.addColorStop(0.76, '#294845')
          g.addColorStop(1, '#30535300')
          c.fillStyle = g
          c.beginPath()
          c.ellipse(u, v, s, s * (0.53 + R() * 0.48), R() * pi, 0, pi * 2)
          c.fill()
        }
      }
    })
  }

  const water = mesh(
    new T.PlaneGeometry(1100, 1100),
    new T.ShaderMaterial({
      uniforms: {
        shelf: { value: coralShelf() },
        islands: { value: null },
        t: clock,
        n: { value: noiseField },
        mirror: { value: reflections.mirrorRT.texture },
        vp: { value: reflections.vp },
      },
      vertexShader:
        'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform float t;uniform sampler2D n,mirror,shelf,islands;uniform mat4 vp;varying vec3 p;
   void main(){
   vec2 a=p.xz;float d=length(cameraPosition-p);vec3 V=normalize(cameraPosition-p);
   vec2 uv=a*vec2(.013,.035);
   vec2 q=texture2D(n,uv+vec2(t*.018,t*.011)).rg+texture2D(n,-uv*1.74+vec2(-.012*t,.023*t)).gb-1.;
   // Slowly varying currents bend the crests independently of the fine ripples.
   vec3 current=textureLod(n,a*.022+vec2(-.003,.002)*t,3.).rgb-.5;
   vec2 phase=vec2(dot(a,vec2(1.45,8.)),dot(a,vec2(-1.2,5.)))+vec2(1.23,.85)*t;
   phase+=current.rg*64.+q*4.;
   float ripple=sin(phase.x)+sin(phase.y);
   vec4 ref=vp*vec4(p,1.);vec2 m=ref.xy/ref.w*.5+.5;
   vec3 mir=texture2D(mirror,clamp(m+vec2(q.x*.024,.054*q.y+.005*ripple),.002,.998)).rgb;
   mir=pow(max(mir,vec3(.001)),vec3(.455));
   vec2 st=(a+vec2(.43,-.27)+q*.69-V.xz*1.02)/164.+vec2(.5,.270833);
   vec3 bed=texture2D(shelf,st).rgb;
   float harbor=max(abs(a.x)-40.,a.y-10.);
   // Continue the shallow shelf around the west bend to Net Wharf.
   float bank=-44.7+6.85*smoothstep(13.,26.8,a.y);
   float coveEdge=max(abs(a.x-bank)-1.8,abs(a.y-18.)-9.);
   harbor=min(harbor,min(coveEdge,max(abs(a.x+39.9)-4.1,abs(a.y-29.05)-2.25)));
   float headland=length(a-vec2(64.,30.))-10.85;
   headland=min(headland,length(a-vec2(116.,218.))-10.85);
   float edge=min(harbor,headland);
   vec2 av=a-vec2(27.,6.4);
   float along=dot(av,vec2(.843,.538));
   float offset=dot(av,vec2(.538,-.843));
   float shoal=min(edge,abs(offset)+max(-along,max(0.,along-34.)));
   vec2 coastUV = (vec2(a.x,-a.y)+vec2(240.,260.)+q*.68)/480.;
   float coastline = textureLod(islands, coastUV, 5.).a;
   float beach = textureLod(islands, coastUV, 6.8).a;
   shoal=min(shoal,15.*(1.-smoothstep(.025,.46,beach)) + 1.3 - coastline*2.5);
   float seaDepth=smoothstep(.4,15.,shoal+sin(a.y*1.43)*.59+q.y*4.+bed.g*1.24);
   float f=seaDepth*smoothstep(7.,40.,a.y+sin(a.x*.47)*3.+q.x*3.);
   vec3 ocean=mix(vec3(.022,.63,.692),vec3(.013,.287,.521),f);
   ocean+=vec3(.073,.182,.203)*(q.x+q.y);
   float clear=(1.-smoothstep(3.,22.,shoal))*min(1.,abs(V.y)*1.42+.19);
   ocean=mix(ocean,vec3(.04,.38,.45)+sqrt(bed.rgb)*vec3(.4,.672,.543),clear*.75);
   vec2 refr=a*.64+q*.39;
   vec3 w=vec3(refr,t*.21);
   mat3 roll=mat3(-2.,-1.,2.,3.,-2.,1.,1.,2.,2.);
   float caustic=1.;
   for(int k=0;k<3;k++){
    w=roll*w*(k==0?.71:1.13);
    caustic=min(caustic,length(.5-fract(w)));
   }
   ocean+=vec3(.37,.59,.47)*pow(max(0.,1.-caustic),5.)*clear;
   // Short capillary waves break up the image of the tall buildings at low angles.
   vec3 detailWave=texture2D(n,a*vec2(.076,.224)+vec2(.025*t,-.014*t)+q*.056).rgb-.5;
   float distFade=1.-smoothstep(14.,63.,d);
   vec2 shift=vec2(.009,.041)*detailWave.rg*(.45+distFade);
   vec3 fineMirror=texture2D(mirror,clamp(m+shift+vec2(.011*q.x,.024*q.y),.002,.998)).rgb;
   mir=mix(mir,pow(max(fineMirror,vec3(.001)),vec3(.455)),.54);
   float fres=pow(1.-abs(V.y),3.);
   vec3 col=mix(ocean,mir*vec3(.88,.962,1.),.156+fres*.63);
   // Project the wooden deck, its T-shaped landing and the bridge onto the shallows.
   float jetty=max(abs(a.x-.62)-1.97,abs(a.y-15.31)-6.5);
   float landing=max(abs(a.x-.64)-6.85,abs(a.y-23.78)-2.44);
   float netPier=max(abs(a.x+37.5)-1.5,abs(a.y-36.1)-4.8);
   float netFinger=max(abs(a.x+31.6)-4.2,abs(a.y-28.75)-1.35);
   landing=min(landing,min(netPier,netFinger));
   float causeway=max(abs(offset-1.65)-2.,abs(along-17.)-17.);
   float shade=smoothstep(-1.22,.95,min(min(jetty,landing),causeway)+q.x*.58);
   col*=mix(vec3(.46,.62,.71),vec3(1.),shade);
   float piers=max(abs(offset)-2.,abs(mod(along+2.482,4.964)-2.482)-.43);
   edge=min(edge,max(piers,abs(along-17.38)-17.89));
   float breaker=.39+.16*sin(a.x*1.3+t*.86+q.y*3.28)+q.x*.36;
   float seam=1.-smoothstep(.014,.081,abs(edge-breaker));
   col+=vec3(.64,.79,.84)*(seam*.49+smoothstep(.3,.68,q.x+.27)*.47)*(1.-smoothstep(.15,.92,edge));
   // A crossing swell lights only fragments of the crests, with quieter water between gusts.
   float swell=sin(dot(a,vec2(6.37,3.63))-1.07*t+current.b*43.+q.x*3.);
   float gust=smoothstep(-.066,.075,current.b+q.x*.39);
   float star=smoothstep(2.14,2.69,ripple+.8*swell+q.y*1.23)*gust;
   col+=star*vec3(1.,.98,.8)*exp(-d*.017)*mix(.17,1.,shade)*(.35+.65*distFade);
   float glitter=smoothstep(.156,.28,detailWave.g+detailWave.b*.49+.025*ripple);
   col+=vec3(.91,.952,.971)*glitter*(.16+.55*distFade);
   col=mix(col,vec3(.47,.65,.74),smoothstep(48.,240.,d)*.72);
   gl_FragColor=vec4(col,1.);}`,
    }),
    0,
    -1.12,
    0,
  )
  water.rotation.x = -pi / 2
  return water
}
