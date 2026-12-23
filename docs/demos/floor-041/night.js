import * as T from './three.module.min.js'

// Night shares the lamps and windows of dusk. This switch adds the eclipse,
// the aurora and the moonlight on top, for the sky, the sea and the final grade.
export const nightfall = {value:0}

// High over the hill town. Street views and the harbour both face it, so roofs
// catch a cold rim while the lamps light the side towards the visitor.
export const moon = {
  offset: new T.Vector3(10.4, 23, -40.5), color: 0xa9ccff, direct: 1.5,
  sky: 0x7ba6dc, ground: 0x34435f, fill: .92, fog: 0x2b4d6b,
}

export const nightSky = `
  uniform float night;uniform vec3 moonDirection;
  float nightHash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
  // Each star is a point on the unit sphere, so none stretch near the horizon.
  vec3 starField(vec3 d,float cells,float share){
    vec3 cell=floor(d*cells);
    float pick=nightHash(cell);
    if(pick<1.-share) return vec3(0.);
    vec3 offset=vec3(nightHash(cell+3.1),nightHash(cell+7.7),nightHash(cell+13.3));
    vec3 star=normalize(cell+.25+.5*offset);
    float size=mix(.0009,.0019,pow(offset.x,5.));
    float power=.22+1.5*pow(offset.y,6.);
    power*=.8+.2*sin(t*(1.+3.*offset.z)+offset.x*40.);
    return mix(vec3(.65,.82,1.),vec3(1.,.84,.66),offset.z)*power*(1.-smoothstep(size*.35,size,length(d-star)));
  }
  // Curtains stand on two winding lines in a high plane. Marching upward through
  // them draws the vertical rays in the right perspective.
  vec3 aurora(vec3 d){
    float low=smoothstep(.10,.30,d.y);
    if(low==0.) return vec3(0.);
    vec3 sum=vec3(0.);
    float jitter=fract(52.983*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec2 slope=d.xz/(d.y+.10);
    for(int i=0;i<22;i++){
      float k=(float(i)+jitter)/22.;
      vec2 p=slope*(1.+.72*k);
      float bend=.36*sin(p.x*1.15+t*.031)+.17*sin(p.x*2.7-t*.047);
      float north=p.y+1.62+.42*p.x-bend;
      float south=p.y-2.30+.25*p.x+bend;
      float rays=smoothstep(.30,.68,textureLod(n,vec2(p.x*.21+t*.0014,.31),1.).g);
      float drift=smoothstep(.36,.60,textureLod(n,vec2(p.x*.034-t*.0009,.72),2.).r);
      float curtain=exp(-north*north*95.)+.72*exp(-south*south*75.);
      vec3 tint=mix(vec3(.08,.92,.60),vec3(.06,.62,.62),smoothstep(.05,.45,k));
      tint=mix(tint,vec3(.34,.20,.58),smoothstep(.38,.95,k));
      sum+=curtain*(.16+.84*rays)*(.12+.88*drift)*tint*smoothstep(0.,.06,k)*exp(-2.3*k);
    }
    return sum*low*.19;
  }
  // An open ring of light. The sky shows through the eclipsed centre, and the
  // band swells towards the lower right. Alpha dims the sky inside the ring.
  vec4 eclipse(vec3 d){
    float facing=dot(d,moonDirection);
    if(facing<.55) return vec4(0.);
    vec3 side=normalize(cross(moonDirection,vec3(0.,1.,0.))), up=cross(side,moonDirection);
    vec2 q=vec2(dot(d,side),dot(d,up))/.098;
    float r=length(q);
    vec2 turn=q/max(r,.001);
    // Ragged light, like a corona breaking over the rim. It creeps slowly.
    float coarse=textureLod(n,turn*.10+vec2(.3+t*.0011,.6),2.).r-.5;
    float fine=textureLod(n,turn*.42+vec2(.1,.2-t*.0016),1.).g-.5;
    float swell=.5+.5*dot(turn,normalize(vec2(.88,-.47)));
    float width=.020+.105*pow(swell,1.7);
    float outer=1.+.016*coarse+.010*fine;
    float inner=outer-width*(1.+.55*coarse+.35*fine);
    float soft=max(.007,fwidth(r));
    float band=smoothstep(inner-soft,inner+soft,r)*(1.-smoothstep(outer-soft,outer+soft,r));
    float away=max(max(r-outer,inner-r),0.);
    float power=.45+.55*swell;
    vec3 light=vec3(2.15,2.32,2.38)*band*(.80+.20*power);
    light+=(1.-band)*power*(vec3(.80,1.,1.06)*exp(-away*24.)+vec3(.20,.37,.46)*exp(-away*5.5));
    light+=vec3(.055,.125,.175)*exp(-.75*max(0.,r-1.))*(1.-smoothstep(4.,8.,r));
    float hollow=1.-smoothstep(inner-.10,inner,r);
    return vec4(light,max(.30*hollow,band));
  }
  vec3 nightView(vec3 d){
    float h=max(0.,d.y);
    vec3 color=mix(vec3(.235,.41,.51),vec3(.105,.215,.37),smoothstep(0.,.27,h));
    color=mix(color,vec3(.045,.085,.205),smoothstep(.18,.85,h));
    float gap=smoothstep(.02,.22,h);
    // A faint galactic band, amber along its core.
    vec3 pole=normalize(vec3(.72,.30,.42));
    float belt=dot(d,pole);
    vec2 bandUV=vec2(atan(d.x,d.z)*.32,belt*.6);
    float dustLane=textureLod(n,bandUV*.55+.2,1.).r*.6+textureLod(n,bandUV*1.7,1.).b*.4;
    float band=exp(-belt*belt*15.)*smoothstep(.30,.68,dustLane);
    color+=band*mix(vec3(.10,.09,.19),vec3(.24,.17,.13),smoothstep(.48,.70,dustLane))*gap;
    vec3 stars=starField(d,62.,.17)+starField(d,118.,.05+.10*band)*.55;
    vec4 moonlight=eclipse(d);
    color+=stars*gap*(1.-smoothstep(.1,.3,moonlight.a));
    // Keep the sky quiet around the ring so its edge stays legible.
    vec3 curtain=aurora(d)*(1.-.72*smoothstep(.90,.988,dot(d,moonDirection)));
    color+=curtain*(1.-moonlight.a);
    color=mix(color,vec3(0.),moonlight.a)+moonlight.rgb;
    // One meteor every nineteen seconds, on a different path each time.
    float round=floor(t/19.), flight=fract(t/19.)*19./.9;
    if(flight<1. && night>0.){
      float a=6.283*nightHash(vec3(round,2.,5.));
      vec3 from=normalize(vec3(cos(a),.75,sin(a))), to=normalize(vec3(cos(a+.38),.42,sin(a+.38)));
      vec3 head=normalize(mix(from,to,flight)), tail=normalize(mix(from,to,max(0.,flight-.28)));
      vec3 path=head-tail;
      float along=clamp(dot(d-tail,path)/max(dot(path,path),1e-6),0.,1.);
      float streak=1.-smoothstep(.0004,.0021,length(d-tail-path*along));
      color+=vec3(.85,1.,1.1)*streak*along*along*sin(3.1416*flight)*1.3;
    }
    // Broken cloud, dark in the middle and silver where the moon shines through.
    vec2 p=d.xz/(.20+h)*.115+vec2(t*.0009,t*.0002);
    vec2 warp=(textureLod(n,p*.45,3.).rg-.5)*.07;
    vec2 q=p+warp, toMoon=normalize(moonDirection.xz/(.20+moonDirection.y)*.115-p+1e-4);
    float body=textureLod(n,q*.62,2.6).r*.60+textureLod(n,q*1.9,2.).g*.26+textureLod(n,q*5.3,1.2).b*.14;
    float ahead=textureLod(n,(q+toMoon*.028)*.62,2.6).r*.60+textureLod(n,(q+toMoon*.028)*1.9,2.).g*.26+textureLod(n,(q+toMoon*.028)*5.3,1.2).b*.14;
    float cloud=smoothstep(.465,.575,body)*smoothstep(.015,.13,h)*(1.-.45*smoothstep(.55,.95,h));
    float glow=pow(max(0.,dot(d,moonDirection)),7.);
    float rim=clamp((body-ahead)*5.5+.36,0.,1.)*(1.-.45*smoothstep(.55,.72,body));
    vec3 vapour=mix(vec3(.095,.165,.265),vec3(.46,.62,.69),rim*(.48+.52*glow));
    vapour+=vec3(.36,.50,.53)*glow*rim+curtain*.35;
    float cover=cloud*(.88-.50*smoothstep(.972,.996,dot(d,moonDirection)));
    return mix(color,vapour,cover);
  }
`
