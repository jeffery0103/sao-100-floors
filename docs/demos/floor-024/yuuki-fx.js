import * as T from 'three';
import { budgetOf, cuesAt, has, palette, signatures, tintFor } from './yuuki-fx-data.js';

// Yuuki's signature light (timing in yuuki-fx-data.js). It has no mesh of its own: its shapes are kinds 16 and up of
// skill-fx.js's one instanced mesh, its tint goes through the same DOM layer, so her skills add no draw call beyond it.
export const K = {glow:16,fork:17,fan:18,sparkle:19,seg:20,shard:21,wheel:22,wings:23,bead:24,bloom:25,swipe:26,aside:27,rays:28};
export const deepColor = 'vec3(.23,.12,.48)';
// GLSL: the light of one of her quads, kind already less 16. q, r, ang as in skill-fx.js; deep is how far into the dark edge.
export const shader = `
    float yline(float d,float w){ return 1.-smoothstep(w*.4,w,d); }
    float yuuki(float t, float kind, float p1, float p2, vec2 q, float r, float ang, inout float deep){
      float light=0.;
      float fade=1.-smoothstep(.55,1.,t);
      if(kind<.5){
        // The blade fills with violet light.
        float y=abs(q.y);
        light=(1.4*yline(y,.25)+.6*(1.-smoothstep(.1,1.,y)))*(1.-smoothstep(.7,1.,abs(q.x)))*p1*(1.-smoothstep(.5,1.,t));
        deep=smoothstep(.3,.9,y);
      }else if(kind<1.5){
        // A swallow's tail: one ribbon that splits in two towards the back (q.x -1), drawn from the back on.
        float x=q.x*.5+.5, split=.62*(1.-smoothstep(0.,.55,x));
        float d=min(abs(q.y-split),abs(q.y+split));
        float w=.12*(.4+x);
        light=(1.6*yline(d,w*.5)+.5*yline(d,w*1.6))*step(1.-smoothstep(0.,.35,t),x)*fade;
        deep=smoothstep(w*.3,w,d);
      }else if(kind<2.5){
        // A flat half circle swept in front: thin, faint, its rim brighter.
        float front=step(0.,q.x), rim=yline(abs(r-.92),.07), body=(1.-smoothstep(.85,.95,r))*.22*smoothstep(.2,.9,r);
        light=(rim*1.2+body)*front*smoothstep(-.2,1.,ang/3.1416*2.-mix(1.,-1.,smoothstep(0.,.2,t)))*fade*.4;
      }else if(kind<3.5){
        // A small feather: a pointed oval with its quill.
        vec2 a=vec2(q.x,q.y*2.6);
        light=(1.-smoothstep(.55,.9,length(a)))*(1.1+.5*yline(abs(q.y),.06))*fade*(.8+.2*sin(time*20.+p2*5.));
      }else if(kind<4.5){
        // One stroke of the zigzag; p1 lights it all up.
        float y=abs(q.y), drawn=mix(-1.,1.,smoothstep(0.,.15,t*(1.+p2)));
        light=(1.7*yline(y,.22)+.5*yline(y,.8))*step(q.x,drawn)*(1.+p1*1.2)*(1.-smoothstep(.85,1.,t));
        deep=smoothstep(.1,.6,y);
      }else if(kind<5.5){
        // A triangular shard.
        vec2 a=q*vec2(1.,1.15);
        float tri=max(abs(a.x)*.87+a.y*.5,-a.y);
        light=(1.-smoothstep(.45,.55,tri))*(1.2+.8*(1.-smoothstep(0.,.3,tri)))*fade;
      }else if(kind<6.5){
        // The upright wheel the point draws in the somersault; p1 of it drawn so far, from the top.
        float round=fract((.25-ang/TAU)+1.), on=step(round,p1);
        light=(1.6*yline(abs(r-.9),.05)+.4*yline(abs(r-.9),.2))*on*(1.-smoothstep(.8,1.,t));
        deep=smoothstep(.02,.15,abs(r-.9));
      }else if(kind<7.5){
        // A crack straight ahead, and a wing of light opening on each side of it.
        float crack=yline(abs(q.y+.04*sin(q.x*31.)),.05)*step(abs(q.x),smoothstep(0.,.15,t));
        float open=smoothstep(0.,.3,t), side=abs(q.y), along=q.x*.5+.5;
        float wing=step(.06,side)*(1.-smoothstep(open*.85*(1.-along*.6),open*.95*(1.-along*.6),side))*(.35+.5*fract(along*5.))*smoothstep(0.,.2,along);
        light=(1.8*crack+.8*wing)*fade;
        deep=wing*.7;
      }else if(kind<8.5){
        // A bead of the rosary; brighter while p1 is up.
        light=(1.8*(1.-smoothstep(.12,.4,r))+.6*(1.-smoothstep(.3,1.,r)))*smoothstep(0.,.05,t)*(1.-smoothstep(.9,1.,t))*(1.+p1);
      }else if(kind<9.5){
        // The last thrust: five petals open around a hot middle.
        float petal=abs(cos(ang*2.5));
        float reach=smoothstep(0.,.2,t)*(.45+.55*petal);
        light=(.9*(1.-smoothstep(reach-.12,reach,r))*smoothstep(.1,.3,r)*petal+1.1*(1.-smoothstep(0.,.16,r)))*fade;
        deep=smoothstep(.2,.8,r);
      }else if(kind<10.5){
        // The backhand of the counter: a half moon running round.
        float outer=.95, inner=length(q-vec2(-.35,0.))-.8;
        float body=(1.-smoothstep(outer-.04,outer,r))*smoothstep(0.,.05,inner)*step(0.,q.x+.1);
        light=body*(1.+1.2*(1.-smoothstep(0.,.15,inner)))*smoothstep(mix(1.,-1.,smoothstep(0.,.25,t))-.1,mix(1.,-1.,smoothstep(0.,.25,t)),q.y)*fade;
        deep=smoothstep(.1,.5,inner);
      }else if(kind<11.5){
        // Turned aside: one short slanted flash.
        vec2 a=vec2(q.x*.7+q.y*.7,-q.x*.7+q.y*.7);
        light=(2.*yline(abs(a.y),.1)+.5*yline(abs(a.y),.5))*(1.-smoothstep(.6,1.,abs(a.x)))*(1.-smoothstep(.0,1.,t));
      }else{
        // Thin rays out of the middle, for a moment.
        float k=fract(ang/TAU*16.+.5)-.5;
        light=yline(abs(k)*r*6.,.08)*smoothstep(.15,.4,r)*(1.-smoothstep(.6,1.,r))*(1.-smoothstep(0.,.6,t))*1.4;
      }
      return light;
    }`;

// pool: what skill-fx.js lends her: spawn, take, between, alive (see there), FACE, ALONG, FLAT, UPRIGHT and keep, the set of
// slots take() must not hand out. setTint(tint) starts a full-screen tint.
export function createYuukiCues(pool, {calm = false, quality = () => 'laptop'} = {}) {
  const {take, between, alive, keep, setTint, FACE, ALONG, FLAT, UPRIGHT} = pool;
  const vec = () => new T.Vector3();
  const pal = Object.fromEntries(Object.entries(palette).map(([k,v]) => [k,new T.Color(v)]));
  let glow = null, wheel = null, count = 0;
  const points = Array.from({length:12}, () => vec()), strokes = [];
  // The cross of Mother's Rosario: heights of the upright beads and offsets of the level ones from its middle, in metres.
  const cross = {centre:vec(),right:vec()}, rosary = {down:[1,.5,-.5,-1,-1.5],across:[-1,-.5,0,.5,1]};
  const Y = new T.Vector3(0,1,0), a = vec(), b = vec(), fwd = vec(), right = vec();
  const spawn = (kind, align, point, len, wide, life, color, extra) => {
    const s = pool.spawn(kind,align,point,len,wide,life,color);
    s.axis.copy(fwd);
    if (extra) Object.assign(s,extra);
    return s;
  };
  function scatter(kind, from, many, speed, up, color) {
    for (let k = 0; k < many; k++) {
      const s = spawn(kind,FACE,from,.16+Math.random()*.14,0,.45+Math.random()*.3,color,{b:k,rot:Math.random()*6.3});
      s.wide = kind === K.sparkle ? s.len*.5 : s.len;
      s.v.set(Math.random()-.5,up+Math.random()*.6,Math.random()-.5).multiplyScalar(speed);
    }
  }

  // ctx: hilt, tip, at (feet), yaw, target (chest high, where the blows meet), dash, end, lastImpact.
  function cue(id, c, ctx) {
    const sig = signatures[id], {hilt,tip,at,target} = ctx, until = s => (s-c.at)/60, many = calm ? 3 : budgetOf(quality()).scatter;
    fwd.set(-Math.cos(ctx.yaw),0,Math.sin(ctx.yaw));
    right.crossVectors(fwd,Y).normalize();
    switch (c.cue) {
      case 'glow': {
        if (!alive(glow)) { glow = take(); keep.add(glow); }
        Object.assign(glow,{kind:K.glow,align:ALONG,age:0,life:.14,a:c.charge,b:0,rot:0,wide:.14+.18*c.charge});
        glow.color.copy(pal.light);
        between(glow,hilt,tip);
        return;
      }
      case 'dash':
        if (c.start) between(spawn(K.fork,ALONG,at,1,.9,.55+sig.linger,pal.light),a.copy(at).setY(at.y+.4),b.copy(at).addScaledVector(fwd,ctx.dash+.8).setY(at.y+.4));
        return;
      case 'round': {
        if (c.start || !alive(wheel)) {
          wheel = spawn(K.wheel,UPRIGHT,a.copy(at).addScaledVector(fwd,.7).setY(at.y+1.2),1.7,1.7,1,pal.light);
          keep.add(wheel);
          wheel.axis.copy(fwd);
        }
        wheel.a = Math.min(1,wheel.a+1/7);
        wheel.age = 0;
        wheel.life = (ctx.end-c.at)/60+sig.linger;
        return;
      }
      case 'release':
        if (sig.release === 'zigzag' && !c.i) { count = 0; strokes.length = 0; points[0].copy(tip); count = 1; }
        if (sig.release === 'turnaside') spawn(K.aside,FACE,tip,1.1,1.1,.25,pal.core);
        return;
      case 'impact': {
        switch (sig.impact) {
          case 'fan':
            spawn(K.sparkle,FACE,tip,.4,.25,.3,pal.second);
            if (c.last) {
              // Smaller and fainter than the sheet, as the review asked.
              const s = spawn(K.fan,FLAT,a.copy(at).setY(at.y+.04).addScaledVector(fwd,.3),1.6,1.6,.3+sig.linger,pal.light);
              s.axis.copy(fwd);
              scatter(K.sparkle,a.copy(at).addScaledVector(fwd,1).setY(at.y+.3),Math.ceil(many/2),2,.3,pal.second);
            }
            break;
          case 'zigzag': {
            // One stroke per cut, from where the last one ended to the point now; they stay until the end.
            const p = points[count % points.length].copy(tip);
            const s = spawn(K.seg,ALONG,p,1,.12,until(ctx.end)+sig.linger,pal.light,{b:1});
            between(s,points[(count-1) % points.length],p);
            strokes.push(s);
            count++;
            if (c.last) {
              for (const k of strokes) if (alive(k)) { k.a = 1; k.age = 0; k.life = .3; }
              for (let k = 0; k < Math.min(count,4); k++) scatter(K.shard,points[k],Math.ceil(many/4),2.6,1,k%2 ? pal.second : pal.light);
              spawn(K.rays,FACE,target,3,3,.25,pal.second);
            }
            break;
          }
          case 'wings':
            spawn(K.wings,FLAT,a.set(tip.x,at.y+.04,tip.z),3.2,2.6,.4+sig.linger,pal.light).axis.copy(fwd);
            spawn(K.sparkle,FACE,tip,.9,.9,.25,pal.core);
            break;
          case 'rosary': {
            // An upright cross in front of her, facing the camera behind her: five beads top to bottom, five left to right,
            // one lit with each thrust and joined to the last by a bright line; the eleventh opens like a flower in the middle.
            if (!c.i) {
              count = 0; strokes.length = 0;
              cross.centre.copy(target).addScaledVector(fwd,-.35).setY(at.y+1.55);
              cross.right.copy(right);
            }
            if (!c.last) {
              const k = count, p = points[k % points.length].copy(cross.centre);
              if (k < 5) p.y += rosary.down[k]; else p.addScaledVector(cross.right,rosary.across[k-5]);
              const life = until(ctx.lastImpact)+.35;
              strokes.push(spawn(K.bead,FACE,p,.62,.62,life,pal.light));
              if (k % 5) {
                const line = spawn(K.seg,ALONG,p,1,.16,life,pal.second,{b:3});
                between(line,points[(k-1) % points.length],p);
                strokes.push(line);
              }
              spawn(K.sparkle,FACE,tip,.35,.25,.2,pal.second);
              count++;
              break;
            }
            for (const k of strokes) if (alive(k)) { k.a = 1.2; k.age = 0; k.life = .4; }
            spawn(K.bloom,FACE,cross.centre,2,2,.5,pal.second);
            scatter(K.sparkle,cross.centre,many,2.4,.4,pal.second);
            break;
          }
          case 'swipe':
            spawn(K.swipe,FACE,target,1.9,1.9,.2+sig.linger,pal.light,{rot:Math.PI});
            break;
        }
        const t = tintFor(id,c,calm);
        if (t) setTint(t);
        return;
      }
    }
  }

  return {
    has,
    kinds:Object.values(K),
    light:pal.light,
    step(raw, step, place) {
      if (!has(raw.id)) return 0;
      let ctx = null;
      return cuesAt(raw,step,c => { ctx ??= place(); cue(raw.id,c,ctx); });
    },
    // A slot ran out: forget it if it was hers.
    expire(s) { if (s === glow) glow = null; if (s === wheel) wheel = null; },
    moves:kind => kind >= 16,
    clear() { glow = wheel = null; strokes.length = 0; count = 0; }
  };
}
