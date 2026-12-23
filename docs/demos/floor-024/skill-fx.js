import * as T from 'three';
import { budgetOf, cuesAt, has, palettes, signatures, tintAt, tintFor } from './skill-fx-data.js';
import { createYuukiCues, deepColor, shader as yuukiShader } from './yuuki-fx.js';

// The signature light of the sword skills (see skill-fx-data.js for the timing). One draw at most: one instanced mesh of
// quads that face the camera, lie along a line or lie flat, each drawn by its own shape in one shader; the full-screen
// tint is DOM over the canvas. Both are hidden while nothing shows, so an idle scene draws nothing more. All slots are made once.
// Yuuki's skills (yuuki-fx.js) are kinds 16 and up of the same mesh and use the same tint: still one draw.
const K = {glow:0,chevron:1,crescent:2,shock:3,slit:4,square:5,sparkle:7,eight:8,octave:9,comet:10,needle:11,rings:12,line:13,star:14,burst:15};
const FACE = 0, ALONG = 1, FLAT = 2, UPRIGHT = 3;

export function createSkillFx(scene, {calm = false, quality = () => 'laptop'} = {}) {
  const vec = () => new T.Vector3();
  const colors = {};
  for (const [hero,p] of Object.entries(palettes)) colors[hero] = Object.fromEntries(Object.entries(p).map(([k,v]) => [k,new T.Color(v)]));
  const size = 128;
  const slots = Array.from({length:size}, () => ({kind:0,align:FACE,p:vec(),axis:vec(),v:vec(),len:1,wide:1,rot:0,age:1,life:0,a:0,b:0,mark:0,color:new T.Color()}));
  const plane = new T.PlaneGeometry();
  const info = new T.InstancedBufferAttribute(new Float32Array(size*4),4);
  plane.setAttribute('info',info);
  const uniforms = {time:{value:0}};
  const material = new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,vertexShader:`
    attribute vec4 info;
    varying vec2 q; varying vec4 s; varying vec3 tint;
    void main(){ q=uv*2.-1.; s=info; tint=instanceColor;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,fragmentShader:`
    uniform float time;
    varying vec2 q; varying vec4 s; varying vec3 tint;
    const float TAU=6.28318;
    float hash(float n){ return fract(sin(n*91.7)*43758.5); }
    float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
    ${yuukiShader}
    void main(){
      float t=s.x, kind=s.y, p1=s.z, p2=s.w, r=length(q), ang=atan(q.y,q.x), light=0., deep=0.;
      float fade=1.-smoothstep(.55,1.,t);
      if(kind>15.5){
        light=yuuki(t,kind-16.,p1,p2,q,r,ang,deep);
      }else if(kind<.5){
        // Startup: the blade fills with light, flickering along its length.
        float y=abs(q.y), taper=1.-smoothstep(.7,1.,abs(q.x));
        float flick=.75+.25*sin(q.x*13.-time*31.)*sin(q.x*5.+time*17.);
        light=(1.5*(1.-smoothstep(0.,.22,y))+.8*(1.-smoothstep(.15,1.,y))*flick)*taper*p1*(1.-smoothstep(.5,1.,t));
        deep=smoothstep(.3,.9,y);
      }else if(kind<1.5){
        // The leap: chevrons running forward, two thin streaks at the edges.
        float band=fract((q.x-abs(q.y)*.55)*3.-t*3.);
        float stripe=smoothstep(0.,.06,band)*(1.-smoothstep(.28,.4,band))*(1.-smoothstep(.55,.85,abs(q.y)));
        float streak=(1.-smoothstep(0.,.05,abs(abs(q.y)-.9)))*.9;
        float tail=smoothstep(-1.,-.2,q.x-1.6*smoothstep(.35,1.,t));
        light=(1.5*stripe+streak)*tail*fade;
        deep=step(.2,band)*.6;
      }else if(kind<2.5){
        // A crescent drawn from top to bottom, ragged on its outer edge.
        float jag=.06*abs(fract(ang*7./TAU+.3*sin(ang*3.))-.5);
        float outer=.98-jag, inner=length(q-vec2(.42,0.))-.86;
        float body=(1.-smoothstep(outer-.02,outer,r))*smoothstep(0.,.03,inner);
        float core=1.-smoothstep(.0,.12,inner);
        float front=1.-2.2*smoothstep(0.,.22,t);
        light=body*(1.+1.1*core)*smoothstep(front-.12,front,q.y)*fade;
        deep=smoothstep(.15,.5,inner);
      }else if(kind<3.5){
        // The landing: a toothed ring going out, cracks left behind it.
        float front=mix(.18,.9,1.-pow(1.-min(1.,t*2.2),3.));
        float tooth=pow(1.-abs(fract(ang*22./TAU)-.5)*2.,6.);
        float ring=(1.-smoothstep(0.,.035+.07*tooth,abs(r-front)))*(1.-smoothstep(.35,.8,t));
        float fork=abs(fract(ang*9./TAU+.14*sin(r*19.)+.06*sin(r*43.))-.5)*2.;
        float crack=(1.-smoothstep(.01,.05,fork*(.25+r)))*step(r,front)*smoothstep(.05,.15,r)*(1.-smoothstep(.6,1.,t));
        light=1.6*ring+1.1*crack+.9*(1.-smoothstep(0.,.25,r))*(1.-smoothstep(0.,.2,t));
        deep=crack*.8;
      }else if(kind<4.5){
        // A slit of light, opening from its middle.
        float open=smoothstep(0.,.18,t), y=abs(q.y);
        light=(1.6*(1.-smoothstep(0.,.14,y))+.5*(1.-smoothstep(.1,1.,y)))*step(abs(q.x),open)*(1.-smoothstep(.75,1.,abs(q.x)))*fade;
      }else if(kind<5.5){
        // The square, one side for each cut so far; the newest side runs along its edge. Above 1.5 in p2: its shadow on the ground.
        float lying=step(1.5,p2), drawn=p2-2.*lying, wide=.82, far=max(abs(q.x),abs(q.y));
        vec2 u=q/wide;
        float side=abs(q.y)>abs(q.x) ? (q.y<0. ? 0. : 2.) : (q.x>0. ? 1. : 3.);
        float along=(side<.5 ? u.x : side<1.5 ? u.y : side<2.5 ? -u.x : -u.y)*.5+.5;
        float on=step(side+.5,p1)*(side+1.5>p1 ? step(along,drawn*1.02) : 1.);
        float off=abs(far-wide), done=step(3.5,p1)*drawn;
        light=on*(1.7*(1.-smoothstep(0.,.025,off))+.6*(1.-smoothstep(0.,.14,off)))*(1.-smoothstep(.85,1.,t))*(1.+done*.6)*(1.-.55*lying);
        deep=smoothstep(.02,.1,off);
      }else if(kind<7.5){
        // A sparkle: four thin rays and a hot point, popping in and twinkling.
        vec2 a=abs(q);
        float ray=max((1.-smoothstep(0.,.06,a.x))*(1.-a.y),(1.-smoothstep(0.,.06,a.y))*(1.-a.x));
        float pop=smoothstep(0.,.08,t)*(.85+.15*sin(time*24.+p2*7.));
        light=(1.8*(1.-smoothstep(.03,.28,r))+ray*ray*1.4)*pop*fade*max(1.,p1);
      }else if(kind<8.5){
        // Eight blades flung out from the middle, the level ones longest.
        float k=ang/TAU*8., i=floor(k+.5), d=abs(k-i)*TAU/8.*r;
        float level=step(abs(mod(i,4.)),.5), reach=mix(.72,1.,level)*smoothstep(0.,.18,t);
        float width=mix(.05,.08,level)*(1.-r/max(.01,reach));
        float blade=(1.-smoothstep(width*.5,width,d))*step(r,reach);
        light=(1.7*blade+1.2*(1.-smoothstep(0.,.18,r)))*fade;
        deep=smoothstep(width*.3,width,d);
      }else if(kind<9.5){
        // A ring on the ground with eight diamond marks around it; p1 of them lit.
        float ring=1.-smoothstep(0.,.022,abs(r-.7));
        float k=ang/TAU*8., i=floor(k+.5), a=i*TAU/8.;
        vec2 c=q-.85*vec2(cos(a),sin(a)), rad=vec2(cos(a),sin(a));
        float lx=dot(c,rad), ly=dot(c,vec2(-rad.y,rad.x));
        float lit=step(mod(i+8.,8.)+.5,p1);
        float mark=(1.-smoothstep(.9,1.05,abs(lx)/.13+abs(ly)/.045))*lit;
        light=(1.2*ring+1.6*mark+p2*.8*(1.-smoothstep(0.,.06,abs(r-.7))))*(1.-smoothstep(.85,1.,t));
      }else if(kind<10.5){
        // A comet: a flame along the way, its tail giving in at the end.
        float x=q.x*.5+.5;
        float w=.95*smoothstep(0.,.75,x)*(1.-smoothstep(.93,1.,x));
        float jag=abs(sin(q.x*19.+time*21.))*.35+abs(sin(q.x*7.-time*9.))*.2;
        float body=1.-smoothstep(w*(.55-.25*jag),w,abs(q.y));
        float core=1.-smoothstep(0.,max(.01,w*.3),abs(q.y));
        light=(body*1.05+core*.9)*smoothstep(1.4*smoothstep(.35,1.,t),1.4*smoothstep(.35,1.,t)+.15,x)*fade*max(.4,p1);
        deep=1.-core;
      }else if(kind<11.5){
        // A needle: a hair of light that runs through and on, then is pulled back.
        float head=mix(-1.,1.,smoothstep(0.,.2,t)), tail=mix(-1.,1.,smoothstep(.45,1.,t)), y=abs(q.y);
        light=(1.9*(1.-smoothstep(0.,.12,y))+.45*(1.-smoothstep(.1,1.,y)))*step(q.x,head)*step(tail,q.x);
      }else if(kind<12.5){
        // Three rings going out from the point, one after the other.
        for(float k=0.;k<3.;k++){
          float g=smoothstep(.0,.55,t-k*.06), R=(.3+.32*k)*mix(.55,1.,g);
          light+=(1.-smoothstep(.0,.03,abs(r-R)))*step(k*.06,t)*1.5;
        }
        light=light*fade+1.6*(1.-smoothstep(0.,.12,r))*(1.-smoothstep(0.,.3,t));
      }else if(kind<13.5){
        // A line between two stars, drawn from the first; p1 above 0 makes it flash. A white core with a wide glow,
        // so the constellation reads against a bright yard.
        float y=abs(q.y), drawn=mix(-1.,1.,smoothstep(0.,.25,t));
        light=(2.3*(1.-smoothstep(0.,.26,y))+.7*(1.-smoothstep(.2,1.,y)))*step(q.x,drawn)*(1.+p1)*(1.-smoothstep(.85,1.,t));
      }else if(kind<14.5){
        // A five-pointed star drawn in lines; above 1.5 in p1 on the ground, softer.
        float d=9.;
        for(float k=0.;k<5.;k++){
          float a=1.5708+k*TAU/5., b=1.5708+(k+2.)*TAU/5.;
          d=min(d,seg(q,.9*vec2(cos(a),sin(a)),.9*vec2(cos(b),sin(b))));
        }
        float lying=step(1.5,p1);
        light=(1.7*(1.-smoothstep(0.,.03,d))+.6*(1.-smoothstep(0.,.14,d))+.25*lying*(1.-smoothstep(.0,.9,r)))*smoothstep(0.,.12,t)*fade*(1.-.4*lying);
        deep=smoothstep(.03,.12,d);
      }else if(kind<15.5){
        // A burst of uneven spikes.
        float k=ang/TAU*13., i=floor(k), f=abs(fract(k)-.5)*2.;
        float reach=(.45+.55*hash(i+p2))*smoothstep(0.,.15,t);
        float spike=(1.-smoothstep(0.,max(.01,1.-r/max(.01,reach)),f))*step(r,reach);
        light=(1.6*spike+1.8*(1.-smoothstep(0.,.25,r)))*fade;
      }
      float a=min(1.,light);
      vec3 dark=kind>15.5 ? mix(tint,${deepColor},deep*.7) : mix(tint,tint*vec3(.35,.4,.7),deep*.6);
      vec3 col=mix(dark,vec3(1.),smoothstep(1.05,1.6,light));
      gl_FragColor=vec4(col*a,a*.45);
    }`});
  const quads = new T.InstancedMesh(plane,material,size);
  quads.frustumCulled = false;
  quads.count = 0;
  quads.visible = false;
  quads.renderOrder = 5;
  quads.setColorAt(0,slots[0].color);
  scene.add(quads);
  // The tint: plain DOM over the canvas, not a quad in the scene. A quad there is blended in linear light before the
  // cinema pipeline's tone mapping, gamma and bloom, so an alpha of .32 came out as a two-thirds white screen. Over the
  // finished picture the alpha is what one sees, and it adds no draw call. Speed lines towards the edges if asked.
  const veil = {color:{value:new T.Color()},alpha:{value:0},lines:{value:0}};
  const doc = globalThis.document;
  const screen = {visible:false,root:null,lines:null};
  if (doc?.body) {
    const root = screen.root = doc.createElement('div');
    root.id = 'skill-tint';
    root.setAttribute('aria-hidden','true');
    root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;display:none;overflow:hidden';
    const lines = screen.lines = doc.createElement('div');
    lines.style.cssText = 'position:absolute;inset:-25%;background:repeating-conic-gradient(from 0deg at 50% 50%,transparent 0deg 3.2deg,#fff 3.4deg 3.8deg,transparent 4deg 7deg);'+
      '-webkit-mask:radial-gradient(circle at 50% 50%,transparent 0 22%,#000 60%);mask:radial-gradient(circle at 50% 50%,transparent 0 22%,#000 60%)';
    root.append(lines);
    // First in the body: over the canvas (not positioned), under every positioned piece of the HUD that follows.
    doc.body.prepend(root);
  }
  const showVeil = on => {
    screen.visible = on;
    if (!screen.root) return;
    screen.root.style.display = on ? 'block' : 'none';
    if (!on) return;
    screen.root.style.background = '#'+veil.color.value.getHexString(T.SRGBColorSpace);
    screen.root.style.opacity = String(Math.min(.85,veil.alpha.value));
    screen.lines.style.display = veil.lines.value ? 'block' : 'none';
  };

  let time = 0, ring = 0, tint = null, tintAge = 0;
  const glow = {slot:null}, held = {square:null,shadow:null,octave:null,comet:null};
  const points = Array.from({length:8}, () => vec()), stars = [];
  let pointCount = 0;
  const pen = new T.Object3D(), basis = new T.Matrix4(), normal = vec(), side = vec(), up = vec(), Y = new T.Vector3(0,1,0), z = new T.Vector3(0,0,1);
  const a = vec(), b = vec(), c = vec(), fwd = vec(), right = vec(), centre = vec();

  function take() {
    for (let n = 0; n < size; n++) {
      const s = slots[(ring+n)%size];
      if (s.age >= s.life && s !== glow.slot && !keep.has(s)) { ring = (ring+n+1)%size; return s; }
    }
    const s = slots[ring];
    ring = (ring+1)%size;
    return s;
  }
  function spawn(kind, align, point, len, wide, life, color, extra) {
    const s = take();
    s.kind = kind; s.align = align; s.p.copy(point); s.len = len; s.wide = wide; s.life = life; s.age = 0;
    s.rot = 0; s.a = 0; s.b = 0; s.v.set(0,0,0); s.axis.set(1,0,0);
    s.color.copy(color);
    if (extra) Object.assign(s,extra);
    return s;
  }
  // Between two points: the middle, the way and the length.
  function between(slot, from, to) {
    slot.p.addVectors(from,to).multiplyScalar(.5);
    slot.axis.subVectors(to,from);
    slot.len = Math.max(.01,slot.axis.length());
    slot.axis.multiplyScalar(1/slot.len);
  }
  const alive = s => s && s.age < s.life;
  const keep = new Set();
  const startTint = t => { tint = t; tintAge = 0; veil.color.value.set(t.color); veil.lines.value = t.lines ? 1 : 0; };
  const yuuki = createYuukiCues({take,between,alive,keep,setTint:startTint,FACE,ALONG,FLAT,UPRIGHT,
    spawn:(kind, align, point, len, wide, life, color) => spawn(kind,align,point,len,wide,life,color)},{calm,quality});

  // ctx: hilt, tip (Vector3), at (the hero's feet), yaw, target (where the blows meet, chest high), dash (metres).
  function cue(id, c0, ctx) {
    const sig = signatures[id], pal = colors[sig.hero], {hilt,tip,at,target} = ctx, step = 1/60;
    fwd.set(-Math.cos(ctx.yaw),0,Math.sin(ctx.yaw));
    right.crossVectors(fwd,Y).normalize();
    const n = c0.n, i = c0.i, until = s => (s-c0.at)/60;
    switch (c0.cue) {
      case 'glow': {
        if (!alive(glow.slot)) glow.slot = take();
        const s = glow.slot;
        Object.assign(s,{kind:K.glow,align:ALONG,age:0,life:.14,a:c0.charge,b:0,rot:0});
        a.subVectors(tip,hilt);
        between(s,hilt,b.copy(tip).addScaledVector(a,.08));
        s.wide = .16+.2*c0.charge;
        s.color.copy(pal.light);
        s.v.set(0,0,0);
        return;
      }
      case 'dash': {
        if (sig.dash === 'chevron') {
          if (c0.start) {
            const s = spawn(K.chevron,ALONG,at,1,1.1,.6,pal.light);
            between(s,a.copy(at).setY(at.y+.45),b.copy(at).addScaledVector(fwd,(ctx.dash ?? 5)+1).setY(at.y+.45));
          }
          return;
        }
        // The comet runs from where the glide began to the point of the sword.
        if (c0.start || !alive(held.comet)) { held.comet = spawn(K.comet,ALONG,at,1,1,.5,pal.light,{a:1}); held.comet.v.copy(at).setY(at.y+.95); held.comet.b = 0; held.comet.mark = 1; }
        const s = held.comet;
        centre.copy(s.v);
        between(s,centre,b.copy(tip).addScaledVector(fwd,.35));
        s.v.copy(centre);
        s.age = 0;
        s.life = .45;
        s.wide = Math.min(1.3,.5+s.len*.18);
        // Kept from moving: v holds the tail, update() must not move it.
        s.mark = 1;
        if ((c0.at % budgetOf(quality()).trail) === 0) {
          a.copy(at).addScaledVector(right,(Math.random()-.5)*1.4).addScaledVector(fwd,-Math.random()*.8).setY(at.y+.6+Math.random()*.9);
          spawn(K.sparkle,FACE,a,.32,.32,.5,pal.second,{b:Math.random()*9});
        }
        return;
      }
      case 'release': {
        switch (sig.release) {
          case 'crescent':
            if (id === 'sonic_leap') {
              a.copy(target).addScaledVector(Y,.3);
              spawn(K.crescent,FACE,a,2.8,2.8,.32,pal.light,{rot:-.75});
            } else {
              a.copy(target).addScaledVector(right,i ? -.32 : .32).setY(target.y+.35);
              spawn(K.crescent,FACE,a,1.5,3.2,sig.linger,pal.light,{rot:i ? Math.PI : 0});
            }
            return;
          case 'square':
            if (!i || !alive(held.square)) {
              const life = until(ctx.end)+sig.linger;
              held.square = spawn(K.square,FLAT,a.copy(target).setY(target.y-.1),2.4,2.4,life,pal.light);
              held.square.axis.copy(fwd);
              held.shadow = spawn(K.square,FLAT,a.copy(target).setY(at.y+.04),2.4,2.4,life,pal.light);
              held.shadow.axis.copy(fwd);
            }
            for (const s of [held.square,held.shadow]) { s.a = i+1; s.mark = time; }
            return;
          case 'blade':
            if (i < n-1) spawn(K.crescent,FACE,target,1.7,1.7,.28,i%2 ? pal.second : pal.light,{rot:i*Math.PI/4+.4});
            return;
          case 'needle': {
            a.subVectors(tip,hilt).normalize();
            const s = spawn(K.needle,ALONG,hilt,1,.09,.3,pal.light);
            between(s,b.copy(hilt).addScaledVector(a,.3),c.copy(tip).addScaledVector(a,3));
            return;
          }
        }
        return;
      }
      case 'impact': {
        const last = c0.last;
        switch (sig.impact) {
          case 'shock':
            spawn(K.shock,FLAT,a.set(tip.x,at.y+.04,tip.z),3.4,3.4,.4+sig.linger,pal.light);
            spawn(K.burst,FACE,tip,1.5,1.5,.24,pal.core,{b:3});
            return;
          case 'slit':
            spawn(K.slit,FLAT,a.copy(target).setY(at.y+.04),2.2,.3,.5,pal.light).axis.copy(fwd);
            if (last) spawn(K.slit,ALONG,a.copy(target).setY(at.y+2.3),4.6,.22,.36,pal.light).axis.copy(Y);
            return;
          case 'corner': {
            const s = held.square;
            if (!alive(s)) return;
            right.crossVectors(fwd,Y).normalize();
            for (let k = last ? 0 : i; k <= i; k++) {
              // Corner k ends side k of the square, see the shader.
              const cx = [1,1,-1,-1][k], cz = [-1,1,1,-1][k];
              a.copy(s.p).addScaledVector(fwd,cx*.82*s.len*.5).addScaledVector(right,-cz*.82*s.len*.5);
              spawn(K.sparkle,FACE,a,last ? .9 : .6,last ? .9 : .6,last ? .5 : .35,pal.core,{b:k});
            }
            return;
          }
          case 'octave':
            if (!i || !alive(held.octave)) held.octave = spawn(K.octave,FLAT,a.copy(target).setY(at.y+.05),3,3,until(ctx.end)+sig.linger,pal.light);
            held.octave.a = i+1;
            held.octave.b = last ? 1 : 0;
            spawn(K.sparkle,FACE,tip,.5,.5,.22,pal.core,{b:i});
            if (last) spawn(K.eight,FACE,target,4.4,4.4,sig.linger,pal.light);
            break;
          case 'burst':
            spawn(K.burst,FACE,tip,2.4,2.4,.3,pal.light,{b:5});
            for (let k = 0; k < 4; k++) spawn(K.sparkle,FACE,a.copy(tip).addScaledVector(Y,(Math.random()-.3)*.8).addScaledVector(right,(Math.random()-.5)*1.2),.3,.3,.45,pal.second,{b:k});
            if (alive(held.comet)) {
              const s = spawn(K.comet,FLAT,at,1,.7,sig.linger+.15,pal.deep,{a:.5});
              between(s,a.copy(held.comet.v).setY(at.y+.04),b.copy(at).setY(at.y+.04));
            }
            break;
          case 'rings':
            spawn(K.rings,FACE,tip,1.8,1.8,.35,pal.light);
            break;
          case 'constellation': {
            if (!i) { pointCount = 0; stars.length = 0; }
            const p = points[pointCount % points.length].copy(tip);
            pointCount++;
            if (!last) {
              stars.push(spawn(K.sparkle,FACE,p,.55,.55,until(ctx.lastImpact)+.25,pal.second,{b:i}));
              if (pointCount > 1) {
                const s = spawn(K.line,ALONG,p,1,.13,until(ctx.lastImpact)+.25,pal.light);
                between(s,points[(pointCount-2) % points.length],p);
              }
              break;
            }
            // The last thrust: every star flashes, the figure opens, then it all breaks into sparkles.
            centre.set(0,0,0);
            for (let k = 0; k < pointCount; k++) centre.add(points[k]);
            centre.multiplyScalar(1/pointCount);
            for (const s of stars) if (alive(s)) { s.age = 0; s.life = .22; s.a = 2; }
            spawn(K.star,FACE,centre,2.6,2.6,.5,pal.light);
            spawn(K.star,FLAT,a.copy(centre).setY(at.y+.04),2.8,2.8,sig.linger,pal.light,{a:2}).axis.copy(fwd);
            const many = calm ? 4 : budgetOf(quality()).scatter;
            for (let k = 0; k < many; k++) {
              const from = points[k % pointCount];
              const s = spawn(K.sparkle,FACE,from,.18+Math.random()*.22,0,.45+Math.random()*.3,k%2 ? pal.second : pal.light,{b:k});
              s.wide = s.len;
              s.v.set(Math.random()-.5,Math.random()*.9+.2,Math.random()-.5).multiplyScalar(2.2);
            }
            break;
          }
        }
        const t = tintFor(id,c0,calm);
        if (t) startTint(t);
        return;
      }
    }
  }

  return {
    has:id => has(id) || yuuki.has(id),
    // One step of a skill: whatever its cues ask for. place(ctx) fills in where things are, only when needed.
    step(raw, step, place) {
      if (yuuki.has(raw.id)) return yuuki.step(raw,step,place);
      if (!has(raw.id)) return 0;
      let ctx = null;
      return cuesAt(raw,step,c0 => { ctx ??= place(); cue(raw.id,c0,ctx); });
    },
    // real goes on through a hit-stop, which the tint does not wait for.
    update(dt, camera, real = dt) {
      time += dt;
      uniforms.time.value = time;
      up.setFromMatrixColumn(camera.matrixWorld,1);
      quads.count = 0;
      for (const s of slots) {
        if (s.age >= s.life) continue;
        s.age += dt;
        if (s.age >= s.life) { if (s === glow.slot) glow.slot = null; if (keep.delete(s)) yuuki.expire(s); continue; }
        if ((s.kind === K.sparkle || yuuki.moves(s.kind)) && s.v.lengthSq()) { s.p.addScaledVector(s.v,dt); s.v.multiplyScalar(1-1.6*dt); s.v.y -= 1.2*dt; }
        const n = quads.count++;
        pen.position.copy(s.p);
        if (s.align === FACE) {
          pen.quaternion.setFromRotationMatrix(camera.matrixWorld);
          if (s.rot) pen.rotateOnAxis(z,s.rot);
          pen.scale.set(s.len,s.wide,1);
        } else if (s.align === ALONG) {
          normal.setFromMatrixPosition(camera.matrixWorld).sub(s.p);
          side.crossVectors(normal,s.axis);
          if (side.lengthSq() < 1e-10) side.crossVectors(up,s.axis);
          side.normalize();
          normal.crossVectors(s.axis,side);
          pen.quaternion.setFromRotationMatrix(basis.makeBasis(s.axis,side,normal));
          pen.scale.set(s.len,s.wide,1);
        } else if (s.align === FLAT) {
          side.crossVectors(Y,s.axis).normalize();
          pen.quaternion.setFromRotationMatrix(basis.makeBasis(s.axis,side,Y));
          pen.scale.set(s.len,s.wide,1);
        } else {
          // Upright, in the plane of the way ahead and up.
          side.crossVectors(s.axis,Y).normalize();
          pen.quaternion.setFromRotationMatrix(basis.makeBasis(s.axis,Y,side));
          pen.scale.set(s.len,s.wide,1);
        }
        pen.updateMatrix();
        quads.setMatrixAt(n,pen.matrix);
        quads.setColorAt(n,s.color);
        const grow = s.kind === K.square ? Math.min(1,(time-s.mark)/.12)+(s === held.shadow ? 2 : 0) : s.b;
        info.setXYZW(n,s.age/s.life,s.kind,s.a,grow);
      }
      quads.visible = quads.count > 0;
      if (quads.visible) info.needsUpdate = quads.instanceMatrix.needsUpdate = quads.instanceColor.needsUpdate = true;
      if (tint) {
        tintAge += real;
        veil.alpha.value = tintAt(tint,tintAge);
        if (tintAge >= tint.seconds) tint = null;
      }
      showVeil(Boolean(tint) && veil.alpha.value > 0);
    },
    // The live pieces, for tests: how many quads and whether the tint shows.
    get shown() { return {quads:quads.count,draws:quads.visible ? 1 : 0,tint:screen.visible ? veil.alpha.value : 0}; },
    clear() {
      for (const s of slots) s.age = s.life = 0;
      glow.slot = null;
      keep.clear();
      yuuki.clear();
      held.square = held.shadow = held.octave = held.comet = null;
      stars.length = 0;
      pointCount = 0;
      tint = null;
      quads.count = 0;
      quads.visible = false;
      showVeil(false);
    },
    // One picture with every shape, so their shaders are ready before the first skill.
    warm(camera, point) {
      // Long enough to outlive the first frame's time step; clear() follows.
      for (const kind of [...Object.values(K),...yuuki.kinds]) spawn(kind,FACE,point,.01,.01,30,colors.kirito.light);
      this.update(1/60,camera);
    }
  };
}
