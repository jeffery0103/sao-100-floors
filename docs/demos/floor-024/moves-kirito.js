// Kirito's skills beyond the four he starts with. The format is that of combat-data.js, with some more fields:
//   by     what hits: the right sword, the left one, fist, kick or body. May list one for each hit
//   loose  both feet come from the data, because the body turns or leaves the ground
//   light  the colour of its light, see strike-fx.js
//   beam   how far a thrust of light goes beyond the point
//   area   its hits reach everything this near, in metres. `slow` then holds a dummy back for so many steps
//   fist   how far the free hand is closed, in degrees
//   dual   the second sword is in the left hand while it lasts
//   line   a streak of light through the target, so many degrees from upright
//   wake   hoops of light behind a leap
//   linger the point of every thrust stays lit until so many seconds after the last one

export const guard = {twist:-8,lean:2,hips:[0,-.03],right:[-.16,0],left:[.16,0],hand:[.26,.28,1],blade:[.72,.1,.69]};

// The places around the body a cut leaves from and goes to: up, down, left, right. For each the pose drawn back there,
// the one in which the blade comes round, and the one in which a cut that went there ends.
const places = {
  UR:{back:{twist:-44,lean:-4,hand:[-.04,.4,1.55],blade:[-.34,.75,.56]},come:{twist:-16,lean:4,hand:[.12,.34,1.56],blade:[.26,.77,.58]},gone:{twist:-38,lean:-3,hand:[.22,.42,1.46],blade:[.14,.8,.58]}},
  R:{back:{twist:-46,lean:5,hand:[.06,.5,1.14],blade:[-.24,.96,0]},come:{twist:-20,lean:7,hand:[.28,.44,1.14],blade:[.34,.93,-.02]},gone:{twist:-38,lean:6,hand:[.26,.51,1.2],blade:[.16,.97,.06]}},
  DR:{back:{twist:-46,lean:13,hand:[.08,.5,1],blade:[-.4,.8,-.44]},come:{twist:-24,lean:15,hand:[.32,.44,1],blade:[.36,.82,-.44]},gone:{twist:-32,lean:20,hand:[.36,.42,.96],blade:[.36,.76,-.54]}},
  UL:{back:{twist:50,lean:-8,hand:[.18,-.13,1.62],blade:[-.46,-.54,.7]},come:{twist:26,lean:2,hand:[.3,-.04,1.55],blade:[.3,-.6,.74]},gone:{twist:38,lean:-3,hand:[.34,-.14,1.55],blade:[.26,-.72,.64]}},
  L:{back:{twist:50,lean:5,hand:[.2,-.26,1.16],blade:[-.2,-.97,.1]},come:{twist:26,lean:6,hand:[.32,-.2,1.2],blade:[.34,-.93,.06]},gone:{twist:42,lean:8,hand:[.32,-.22,1.14],blade:[.16,-.98,.02]}},
  DL:{back:{twist:46,lean:8,hand:[.2,-.25,1.06],blade:[-.1,-.95,-.3]},come:{twist:22,lean:8,hand:[.32,-.2,1.06],blade:[.34,-.88,-.34]},gone:{twist:38,lean:14,hand:[.34,-.21,.98],blade:[.38,-.78,-.5]}},
  U:{back:{twist:-48,lean:-8,hand:[-.06,.34,1.56],blade:[-.62,.38,.68]},come:{twist:-24,lean:2,hand:[.04,.28,1.6],blade:[0,.25,.97]},gone:{twist:22,lean:-4,hand:[.29,.12,1.63],blade:[.18,.06,.98]}},
  D:{back:{twist:-8,lean:17,hand:[.36,.2,1.08],blade:[.46,.2,-.86]},come:{twist:2,lean:13,hand:[.36,.24,.99],blade:[.52,.3,-.8]},gone:{twist:14,lean:19,hand:[.42,.08,1.03],blade:[.45,-.12,-.88]}}
};
// The sword in front of the body halfway through a cut.
function front(from, to, lean) {
  const a = places[from].come, b = places[to].gone, high = (a.hand[2]+b.hand[2])/2;
  return {twist:(a.twist+b.twist)/2,lean:lean ?? (a.lean+b.lean)/2+2,hand:[.54,.1,Math.min(1.36,Math.max(1.04,high))],
    blade:[1,(a.blade[1]+b.blade[1])*.12,(a.blade[2]+b.blade[2])*.2]};
}
// Ways back to the ready pose from where the last cut ended, and the attack of the loop that begins there.
const rest = {
  DL:[1,[{at:10,twist:24,hand:[.34,.02,1.02],blade:[.8,-.45,.25]},{at:26,...guard}]],
  DR:[2,[{at:10,twist:-22,hand:[.24,.42,1.1],blade:[.45,.8,.35]},{at:26,...guard}]],
  UL:[3,[{at:10,twist:20,hand:[.34,.04,1.36],blade:[.5,-.3,.8]},{at:26,...guard}]],
  UR:[0,[{at:26,...guard}]]
};
Object.assign(rest,{L:rest.DL,D:rest.DL,R:rest.DR,U:rest.UL});

// Where the sword passes on its way up from a cut that went down.
const past = {twist:-40,lean:6,hand:[.1,.47,1.24],blade:[-.12,.98,.1]};

// A chain of blows, each [step, from, to, steps it takes, more]. `more` may give the foot that steps and how far the body
// has come by then (go), lean and hips, and `keys` of its own from the step it starts. `free` lets go of both feet.
// Between two cuts the sword is drawn back where the next one starts.
// Instead of `from` a blow may say stab, with the height of the point as `to`, or ram, with the shoulder that hits.
function chain(list, recover, ending = {}) {
  const path = [], foot = [], [first] = list, last = list.at(-1), end = last[0]+last[3];
  let gone = 0, place = null;
  const held = ([,from,to]) => from === 'ram' ? to === 'left' ? 'R' : 'L' : from === 'stab' ? 'R' : from;
  const begins = held(first), front0 = begins === 'DR' ? {at:4.5,hand:[.3,.36,1.1],blade:[.7,.5,.3]}
    : begins.endsWith('L') ? {at:3.3,hand:[.36,.08,1.16],blade:[.8,-.1,.5]} : {at:4,hand:[.31,.3,1.2],blade:[.5,.2,.84]};
  path.push(first[1] === 'stab' ? {...front0,hand:[.36,.26,1.2]} : front0);
  if (first[1] !== 'stab') path.push({at:first[0]-3,...places[begins].back,hips:[-.07,-.12]});
  list.forEach((blow,i) => {
    const [at,from,to,n,{step,go,lean,hips,wide = .34,free,keys = []} = {}] = blow, before = list[i-1], pause = before && at-before[0]-before[3];
    if (from === 'stab') {
      path.push({at:at-2,twist:-12,lean:4,hips:[0,-.1],hand:i ? [.28,.28,1.2+to*.2] : [.14,.33,1.22],blade:[1,-.03,to*.5]},
        {at:at+n-1,twist:34,lean:10,hips:[.07,-.13],hand:[.6,.08,1.22+to*.5],blade:[1,0,to]});
      place = 'R';
    } else {
      if (place?.startsWith('D') && from.startsWith('U')) path.push({at:at-pause*.6,...past});
      if (pause >= 4) path.push({at:at-Math.min(4,pause/2),...places[held(blow)].back,hips:[-.02,-.1]});
      place = from === 'ram' ? held(blow) : to;
      if (from === 'ram') {
        const side = to === 'left' ? -1 : 1, {hand,blade} = places[place].back;
        path.push({at,twist:side*34,lean:12,hips:[.02,-.14],hand,blade},{at:at+n-2,twist:side*62,lean:25,hips:[.15,-.2],hand,blade},{at:at+n,twist:side*58,lean:20,hips:[.14,-.18],hand,blade});
      } else path.push({at,...places[from].come},{at:at+n/2,...front(from,to,lean),hips:hips ?? [.05,-.11]},{at:at+n,...places[to].gone});
    }
    path.push(...keys.map(k => ({...k,at:at+k.at})));
    if (!step) return;
    foot.push(free ? [i ? at-4 : 0,step,true] : [i ? at-4 : 0,step]);
    if (i) path.push({at:at-4,step:gone});
    path.push({at:at-2+.5*(i === 0),[step]:[.12,.09]},{at:at+1.5,[step]:[wide,0],step:go});
    gone = go;
  });
  const side = foot.at(-1)[1], [then,settle] = rest[place];
  path.push({at:end+recover,...places[place].back,lean:6,hips:[.02,-.08],[side]:[last[4].wide ?? .34,0],step:gone,...ending});
  return {windup:first[0],active:end-first[0],recover,foot:foot.length > 1 ? foot : side,then,
    hits:list.map(([at,,,n]) => [at,at+n]),path:path.sort((a,b) => a.at-b.at),settle};
}
// One hand cuts inwards, then the other, then both outwards, so that no sword has to be carried back empty.
const three = (at, beat, [from,to], [out,open], right, left) => [[at,'right',from,to,5.5,right],[at+beat,'left',from,to,5.5,left],[at+beat*2,'both',out,open,5.5]];
// A chain with a sword in each hand: [step, hand, from, to, steps, more], where hand is right, left, both or stab. The left
// hand uses the same places mirrored, so both cut from their own side inwards and the trunk swings from one to the other.
const aside = ([f,r,u]) => [f,-r,u];
const ready2 = {hand:[.36,.3,1.1],blade:[.74,.36,.56]};
function twins(list, recover, ending = {}) {
  const path = [], foot = [], first = list[0][0], last = list.at(-1), end = last[0]+last[4];
  const arms = {right:(at,{hand,blade}) => path.push({at,hand,blade}),left:(at,{hand,blade}) => path.push({at,offHand:aside(hand),offBlade:aside(blade)})};
  let gone = 0;
  path.push({at:first-5,off:1});
  for (const side of ['right','left']) {
    const own = list.filter(([,hand]) => hand === side || hand === 'both' || side === 'right' && hand === 'stab'), put = arms[side];
    put(4,ready2);
    if (own[0][2].endsWith('L')) put(own[0][0]-7,{hand:[.36,.08,1.16],blade:[.8,-.1,.5]});
    own.forEach(([at,hand,from,to,n],i) => {
      const before = i ? own[i-1][0]+own[i-1][4] : 4, stays = i && own[i-1][3] === from;
      if (hand === 'stab') {
        put(at-3,{hand:[-.04,.32,1.28],blade:[.99,-.1,.02]});
        put(at+n-2,{hand:[.74,.06,1.16],blade:[1,0,.02]});
        put(at+n,{hand:[.75,.06,1.15],blade:[1,0,.02]});
        return;
      }
      if (!stays) put(at-3,places[from].back);
      // A hand that waits in front of the body stays close while the other shoulder comes through.
      if (stays && at-before > 5) {
        const {hand:[f,r,u],blade} = places[from].gone;
        for (const when of [before+3,at-2]) put(when,{hand:r < 0 ? [f-.12,r+.16,u] : [f,r,u],blade});
      }
      put(at,places[from].come);
      put(at+n/2,front(from,to));
      put(at+n,places[to].gone);
    });
    const [at,,,,n] = own.at(-1);
    if (at+n < end-4) put(at+n+6,side === 'left' ? {hand:[.1,.42,1.05],blade:[.3,.8,.3]} : ready2);
  }
  list.forEach(([at,hand,from,to,n,{step,go,lean,hips,wide = .32,free,early = 4,keys = []} = {}],i) => {
    const side = hand === 'left' ? -1 : 1, low = lean ?? (hand === 'both' ? 12 : hand === 'stab' ? 18 : 6);
    if (hand === 'both') path.push({at,twist:-4,lean:2},{at:at+n-.5,twist:4,lean:low,hips:hips ?? [.06,-.14]});
    else path.push({at:at-.5,twist:side*(hand === 'stab' ? -44 : -18)},{at:at+n-.5,twist:side*(hand === 'stab' ? 46 : 30),lean:low,hips:hips ?? (hand === 'stab' ? [.12,-.2] : [.04,-.1])});
    path.push(...keys.map(k => ({...k,at:at+k.at})));
    if (!step) return;
    foot.push([i ? at-early : 0,step,free]);
    if (i) path.push({at:at-early,step:gone});
    path.push({at:at-2+.5*(i === 0),[step]:[.12,.08]},{at:at+1.5,[step]:[wide,0],step:go});
    gone = go;
  });
  const side = foot.at(-1)?.[1] ?? 'right';
  path.push({at:end+recover*.4,off:1,...last[3] === 'UR' && ready2},{at:end+recover,off:0,twist:34,lean:7,hips:[.02,-.08],hand:[.3,-.2,1.04],blade:[.4,-.85,-.3],[side]:[last[5]?.wide ?? .32,0],step:gone,...ending});
  return {dual:true,windup:first,active:end-first,recover,foot,then:1,hits:list.map(([at,,,,n]) => [at,at+n]),
    by:list.map(([,hand]) => hand === 'stab' ? 'right' : hand),thrust:list.map(([,hand]) => hand === 'stab'),path:path.sort((a,b) => a.at-b.at),settle:rest.DL[1]};
}
// What a list of blows strikes with, for the field `by`.
const means = list => list.map(([,from]) => from === 'ram' ? 'body' : 'right');
const stabs = list => list.map(([,from]) => from === 'stab');
// The share of the damage of each of n hits when the last is worth `end` of the others, rounded to tens.
const spread = (total, n, end = 2) => Array.from({length:n},(_,i) => Math.round(total*(i === n-1 ? end : 1)/(n-1+end)/10)*10);
const lastOf = (n, one, end) => Array.from({length:n},(_,i) => i === n-1 ? end : one);

const main = {slot:'main'}, burst = {slot:'burst',fixed:true};

const meteor = [[14,'UR','DL',6,{step:'right',go:.3}],[25,'DL','UR',6,{step:'left',go:.5}],[37,'ram','left',6,{step:'right',go:1}],
  [48,'R','L',6,{step:'left',go:1.15}],[59,'ram','right',6,{step:'right',go:1.4}],[70,'L','R',6,{step:'left',go:1.55}],
  [84,'UR','DL',7,{step:'right',go:1.9,wide:.42,hips:[.1,-.22]}]];
const octave = [[12,'stab',.04,4,{step:'right',go:.35}],[20,'stab',-.14,4],[28,'stab',.16,4,{step:'left',go:.5}],[36,'stab',-.06,4],[44,'stab',.1,4,{step:'right',go:.7}],
  [60,'U','D',6,{step:'left',go:1}],[71,'D','U',6],[85,'U','D',7,{step:'right',go:1.6,wide:.44,hips:[.1,-.26]}]];
// Once round on the spot, and once over backwards, from five steps before a cut.
const round = from => [{at:-5,turn:from},{at:9,turn:from+360},{at:-3,left:[-.06,.03]},{at:4,left:[-.04,.04]},{at:9,left:[-.2,0]}];
const over = [{at:-3,flip:0,rise:0},{at:4,flip:-18,rise:.12},{at:8,flip:-105,rise:.5},{at:12,flip:-225,rise:.64},{at:17,flip:-360,rise:0},
  {at:-1,left:[-.02,.1]},{at:6,right:[.3,.3],left:[.1,.34]},{at:11,right:[.24,.34],left:[0,.36]},{at:17,right:[.24,0],left:[-.16,0]}];
const sins = [[13,'DR','UL',6,{step:'right',go:.3}],[23,'UL','DR',6,{step:'left',go:.5}],[36,'R','L',7,{step:'right',go:.75,free:true,keys:round(0)}],
  [50,'L','R',6,{step:'left',go:.95}],[62,'DR','UL',8,{step:'right',go:1.15,free:true,keys:over}],[86,'UL','DR',6,{step:'left',go:1.35}],
  [104,'UR','DL',8,{step:'right',go:1.8,free:true,keys:round(360),hips:[.08,-.2]}]];
// Fifteen cuts without a breath, and one thrust.
const stream = [...three(14,6,['UR','DL'],['DL','R'],{step:'right',go:.3},{step:'left',go:.42}),...three(33,6,['R','L'],['L','UR'],{step:'right',go:.55}),
  ...three(52,6,['UR','DL'],['DL','UR'],{step:'left',go:.75},{step:'right',go:.85}),...three(71,6,['UR','L'],['L','R'],{step:'left',go:1}),
  ...three(90,6,['R','DL'],['DL','UR'],{step:'right',go:1.15},{step:'left',go:1.3}),[117,'stab','UR','R',7,{step:'right',go:2,wide:.5}]];
// Six cuts from each side of the target and nine from the last, with a low leap a quarter of the way round in between.
const leap = from => [{at:-11,round:from,rise:0},{at:-6.5,rise:.12},{at:-2,round:from+90,rise:0},{at:-8,right:[.12,.12],left:[-.14,.14]},{at:-4.5,right:[.16,.1],left:[-.12,.1]},{at:-1,right:[.2,0],left:[-.16,0]}];
const eclipse = [0,1,2,3].flatMap(side => [0,1,2].slice(side === 3 ? 0 : 1).flatMap((_,i,{length}) => {
  const at = 14+side*49+i*18, high = i%2, last = side === 3 && i === length-1;
  return three(at,6,high ? ['R','L'] : ['UR','DL'],high ? ['L','UR'] : ['DL',last ? 'UR' : 'R'],
    i ? {step:'right',go:.5+side*.3+i*.1} : side ? {step:'right',go:.35+side*.3,free:true,early:11,keys:leap(side*90-90)} : {step:'right',go:.3},{step:'left',go:.42+side*.3+i*.1});
}));
const circular = twins([[17,'right','DL','UR',5,{lean:6,hips:[.07,-.16],keys:[{at:-6,step:.3},{at:-3,right:[.5,.1],left:[-.56,.14]},{at:1,step:5},{at:3,right:[.5,0],left:[-.5,.02]},
  {at:-6,right:[.22,.08],left:[-.3,.03]}]}],[24,'left','UR','DL',6,{lean:16,hips:[.1,-.24]}]],20,{right:[.5,0],left:[-.46,0],step:5});

export const kiritoSkills = [
  {...main,id:'slant',name:'斜斬',light:'pale',damage:[1350],stop:6,heavy:true,
    ...chain([[10,'UR','DL',6,{step:'right',go:.6,wide:.4,hips:[.08,-.18]}]],16)},
  {...main,id:'horizontal',name:'水平斬',light:'kirito',damage:[1350],stop:6,heavy:true,
    ...chain([[11,'R','L',6,{step:'right',go:.6,wide:.42,hips:[.07,-.22],lean:12}]],16)},
  {...main,id:'vertical',name:'垂直斬',line:0,light:'pale',damage:[1350],stop:6,heavy:true,
    ...chain([[10,'U','D',6,{step:'right',go:.6,wide:.42,hips:[.08,-.2]}]],16)},
  {...main,id:'horizontal_arc',name:'水平弧斬',light:'kirito',damage:[600,950],stop:[4,5],heavy:[false,true],
    ...chain([[10,'L','R',6,{step:'left',go:.45}],[20,'R','L',6,{step:'right',go:.9}]],16)},
  {...main,id:'snake_bite',name:'蛇咬',light:'purple',damage:[600,950],stop:[3,5],heavy:[false,true],
    ...chain([[10,'DL','R',5,{step:'left',go:.5,wide:.4,hips:[.04,-.26],lean:20}],[18,'R','DL',5,{hips:[.08,-.28],lean:22}]],16)},
  {...main,id:'sharp_nail',name:'銳爪',light:'red',damage:[570,570,740],stop:[3,3,5],heavy:[false,false,true],
    ...chain([[12,'DR','UL',6,{step:'right',go:.35}],[21,'L','R',6,{step:'left',go:.6}],[34,'UR','DL',6,{step:'right',go:.95}]],16)},
  {...main,id:'savage_fulcrum',name:'兇猛支點',light:'kirito',damage:[570,570,760],stop:[4,4,7],heavy:true,
    ...chain([[10,'R','L',6,{step:'right',go:.4,hips:[.05,-.2]}],[21,'DL','UR',6,{step:'left',go:.7}],[35,'U','D',6,{step:'right',go:1.05,wide:.42,hips:[.09,-.24]}]],16)},
  // Low over the ground with the sword at the left hip, which then goes straight in.
  {slot:'dash',id:'rage_spike',name:'憤怒刺擊',light:'kirito',thrust:true,dash:5,wake:true,damage:[900],stop:5,heavy:true,
    windup:9,active:16,recover:16,foot:'right',then:3,hits:[[17,25]],path:[
      {at:3.3,hand:[.36,.08,1.16],blade:[.8,-.1,.5]},
      {at:7,twist:40,lean:20,hips:[-.08,-.3],hand:[.2,-.2,.96],blade:[.97,.2,-.06]},
      {at:9,twist:42,lean:30,hips:[-.02,-.34],hand:[.22,-.2,.92],blade:[.98,.18,-.04],right:[.22,.08],left:[-.34,.03],step:.3},
      {at:15,twist:41,lean:34,hips:[.04,-.36],hand:[.28,-.22,.84],blade:[.98,.16,0],right:[.5,.08],left:[-.6,.14]},
      {at:20,right:[.52,0],left:[-.54,.06],step:5},
      {at:21,twist:36,lean:30,hips:[.1,-.34],hand:[.76,-.01,.95],blade:[1,.02,.04]},
      {at:25,twist:55,lean:28,hips:[.1,-.33],hand:[.68,.01,1.05],blade:[1,.02,.05],left:[-.48,0]},
      {at:39,twist:34,lean:8,hips:[.05,-.16],hand:[.44,-.06,1.2],blade:[.8,-.3,.5],right:[.52,0],left:[-.48,0]}
    ],settle:rest.UL[1]},
  // The free hand aims, the sword is drawn far back over the right shoulder, and everything goes into one thrust.
  {slot:'dash',id:'vorpal_strike',name:'奪命擊',light:'crimson',thrust:true,dash:5.5,beam:2.2,damage:[1100],stop:9,heavy:true,fist:8,
    windup:19,active:16,recover:20,foot:'right',then:1,hits:[[27,35]],path:[
      {at:4,hand:[.28,.32,1.22],blade:[.6,.14,.78],off:.4,offHand:[.34,-.2,1.2],offBlade:[.9,-.1,.4]},
      {at:11,twist:-52,lean:-4,hips:[-.12,-.18],hand:[-.1,.32,1.42],blade:[.99,-.12,-.04],off:1,offHand:[.44,-.1,1.34],offBlade:[.95,0,.3]},
      {at:17,twist:-56,lean:-3,hips:[-.14,-.2],hand:[-.12,.32,1.42],blade:[.99,-.12,-.04],off:1,offHand:[.43,-.1,1.35],offBlade:[.95,0,.3]},
      {at:19,twist:-46,lean:10,hips:[-.06,-.2],right:[.2,.1],left:[-.3,.03],step:.3},
      {at:24,twist:-29,lean:18,hand:[.1,.36,1.29],blade:[.91,.09,.06],right:[.5,.14],left:[-.56,.2],off:1,offHand:[.42,-.22,1.2],offBlade:[1.05,-.19,.25]},
      {at:29,twist:42,lean:26,hips:[.12,-.22],hand:[.78,-.05,1.02],blade:[.98,.12,.08],step:5.5,off:.5,offHand:[.1,-.38,1.08],offBlade:[.16,-.48,-.83]},
      {at:30,right:[.52,0],left:[-.5,.08]},
      {at:35,twist:46,lean:26,hips:[.13,-.24],hand:[.75,.06,1.07],blade:[1,0,0],left:[-.46,0],off:0},
      {at:53,twist:40,lean:12,hips:[.06,-.14],hand:[.4,-.12,1.02],blade:[.6,-.7,-.2],right:[.52,0],left:[-.46,0]}
    ],settle:rest.DL[1]},
  // Over in a somersault, and down with the point into the ground.
  {slot:'dash',id:'lightning_fall',name:'雷霆墜',light:'storm',loose:true,dash:3.8,area:2.6,damage:[1100],stop:8,heavy:true,
    windup:10,active:24,recover:20,foot:'right',then:1,hits:[[30,34]],path:[
      {at:4,hand:[.28,.32,1.22],blade:[.5,.2,.84]},
      {at:7,twist:-34,lean:12,hips:[-.04,-.3],hand:[.08,.36,1.2],blade:[.2,.4,.89]},
      {at:10,twist:-20,lean:10,hips:[0,-.26],right:[.12,.02],left:[-.2,.02],step:.2,turn:0,flip:0,rise:0},
      {at:13,twist:-4,lean:22,hips:[0,-.1],hand:[.3,.24,1.3],blade:[.5,.1,.86],right:[.1,.16],left:[-.22,.16],flip:30,rise:.4},
      {at:19,twist:0,lean:30,right:[.2,.46],left:[.06,.5],rise:.95,flip:190,hand:[.34,.2,1.34],blade:[.6,.06,.8]},
      {at:25,twist:4,lean:6,hips:[0,-.04],hand:[.37,.06,1.62],blade:[.55,-.05,.1],flip:345,rise:.5,right:[.16,.14],left:[-.14,.16],step:3.6},
      {at:29,twist:2,lean:10,hips:[0,-.14],hand:[.35,.1,1.46],blade:[.2,-.03,-.97],flip:360,rise:.06,right:[.3,.02],left:[-.3,.02],step:3.8},
      {at:31,twist:7,lean:24,hips:[.06,-.38],hand:[.5,.08,1.07],blade:[.13,-.15,-.95],flip:360,rise:0,right:[.34,0],left:[-.38,0]},
      {at:40,twist:8,lean:22,hips:[.06,-.36],hand:[.5,.08,1.08],blade:[.12,-.02,-.99]},
      {at:52,twist:22,lean:10,hips:[.04,-.16],hand:[.36,0,1.12],blade:[.7,-.4,.1],right:[.34,0],left:[-.38,0],turn:0,flip:360,rise:0}
    ],settle:rest.DL[1]},
  // Past the guard: the right sword comes up from below on the left, the left one down behind it.
  {slot:'dash',id:'double_circular',name:'雙重環斬',light:'star',dash:5,damage:[570,690],stop:[3,8],heavy:[false,true],...circular,windup:12,active:circular.windup+circular.active-12,foot:'right'},
  // The sword strikes the ground, and a saw-toothed wave runs out from there.
  {...main,id:'serration_wave',name:'鋸齒波',light:'kirito',area:2.8,slow:240,damage:[1400],stop:5,heavy:true,
    windup:11,active:10,recover:16,foot:'right',then:1,hits:[[17,21]],path:[
      {at:4,hand:[.28,.32,1.22],blade:[.5,.2,.84]},
      {at:8,...places.U.back,hips:[-.07,-.09]},
      {at:9.5,right:[.12,.09]},
      {at:11,...places.U.come},
      {at:13,right:[.44,0],step:.6},
      {at:14.2,twist:4,lean:18,hand:[.52,.12,1.22],blade:[.98,.03,.2]},
      {at:17,twist:14,lean:28,hips:[.1,-.34],hand:[.5,.08,.82],blade:[.74,-.02,-.67]},
      {at:24,twist:14,lean:27,hips:[.1,-.33],hand:[.5,.08,.83],blade:[.74,-.02,-.67]},
      {at:35,twist:28,lean:12,hips:[.05,-.16],hand:[.34,-.12,1.04],blade:[.7,-.6,-.1],right:[.44,0],step:.6}
    ],settle:rest.DL[1]},
  // The left fist, straight from the hip.
  {...main,id:'senda',name:'閃打',light:'pale',by:'fist',fist:90,thrust:true,beam:.5,damage:[1350],stop:6,heavy:true,
    windup:10,active:5,recover:15,foot:'left',then:2,hits:[[10,15]],path:[
      {at:4,twist:6,hand:[.28,.32,1.06],blade:[.68,.36,.64],off:.6,offHand:[.16,-.26,1.06],offBlade:[.9,.1,.1]},
      {at:7,twist:36,lean:2,hips:[-.06,-.16],hand:[.3,.3,1.02],blade:[.5,.6,.62],off:1,offHand:[-.04,-.26,1.08],offBlade:[.98,.1,.1]},
      {at:8,left:[.14,.08]},
      {at:10,twist:10,lean:10,hand:[.16,.4,1.04],blade:[.3,.75,.58],off:1,offHand:[.2,-.2,1.16],offBlade:[1,.05,.08],left:[.42,0],step:.75},
      {at:13,twist:-44,lean:17,hips:[.12,-.2],hand:[-.08,.5,1.02],blade:[-.1,.86,.5],off:1,offHand:[.68,-.03,1.2],offBlade:[1,.06,.02]},
      {at:16,twist:-46,lean:17,hips:[.12,-.2],hand:[-.1,.5,1.02],blade:[-.12,.86,.5],off:1,offHand:[.68,-.03,1.2],offBlade:[1,.06,.02]},
      {at:28,twist:-40,lean:8,hips:[.05,-.12],hand:[.06,.5,1.08],blade:[-.1,.95,.2],off:0,left:[.42,0],step:.75}
    ],settle:rest.DR[1]},
  // Once round on the left foot, and the right heel sweeps through at the height of the belt.
  {...main,id:'suigetsu',name:'水月',light:'ice',by:'kick',loose:true,damage:[1350],stop:6,heavy:true,
    windup:12,active:8,recover:16,foot:'right',then:0,hits:[[13,20]],path:[
      {at:5,twist:-20,hips:[-.03,-.12],hand:[.27,.34,1.12],blade:[.3,.36,.88],turn:0},
      {at:8,twist:-26,lean:-2,turn:60},
      {at:8.6,right:[-.08,.05],left:[.12,0]},
      {at:12,twist:-18,lean:-12,hips:[-.04,-.04],hand:[.22,.36,1.18],blade:[.1,.4,.9],turn:210,right:[.3,.5],left:[.05,0],step:.62},
      {at:15,right:[.84,.86],lean:-24,hips:[-.08,0],turn:305},
      {at:19,right:[.84,.88],lean:-24,turn:400},
      {at:24,twist:-24,lean:-4,hips:[-.02,-.08],turn:385,right:[.36,.2],left:[0,0]},
      {at:28,right:[.34,0],left:[-.05,0],turn:360,step:.7},
      {at:34,twist:-40,lean:-3,hips:[-.02,-.07],hand:[.02,.4,1.5],blade:[-.2,.7,.66],turn:360,right:[.34,0],left:[-.05,0],step:.7}
    ],settle:rest.UR[1]},
  // Backwards over in the air, the toes first.
  {...main,id:'gengetsu',name:'弦月',light:'ice',by:'kick',loose:true,damage:[1400],stop:6,heavy:true,
    windup:11,active:8,recover:22,foot:'right',then:0,hits:[[12,19]],path:[
      {at:5,twist:-14,lean:14,hips:[0,-.28],hand:[.28,.34,1.06],blade:[.4,.4,.8],flip:0,rise:0},
      {at:8,right:[-.1,.04],left:[.14,0],step:.1},
      {at:11,twist:-10,lean:-10,hips:[0,-.06],hand:[.24,.35,1.1],blade:[.3,.46,.83],right:[.36,.1],left:[.05,.02],flip:-22,rise:.16,step:.5},
      {at:15,lean:-16,right:[.66,.42],left:[.1,.22],flip:-95,rise:.5,hand:[.2,.36,1.1],blade:[.2,.5,.84]},
      {at:21,lean:4,right:[.4,.46],left:[.12,.4],flip:-210,rise:.62},
      {at:28,twist:-16,lean:10,hips:[0,-.16],right:[.1,.14],left:[-.12,.12],flip:-345,rise:.14,step:.4},
      {at:31,hips:[0,-.26],lean:14,right:[.2,0],left:[-.2,0],flip:-360,rise:0},
      {at:39,twist:-38,lean:0,hips:[-.02,-.1],hand:[.02,.4,1.48],blade:[-.2,.7,.66],flip:-360,rise:0,right:[.2,0],left:[-.2,0],step:.4}
    ],settle:rest.UR[1]},
  // So close that the open hand goes through the guard.
  {...main,id:'embracer',name:'擁抱者',light:'corona',by:'fist',fist:6,thrust:true,beam:.9,damage:[1750],stop:9,heavy:true,
    windup:15,active:5,recover:20,foot:'left',then:2,hits:[[15,20]],path:[
      {at:4.6,twist:10,hand:[.28,.33,1.04],blade:[.56,.44,.7],off:.6,offHand:[.1,-.28,1.1],offBlade:[.8,.1,.5]},
      {at:10,twist:48,lean:6,hips:[-.08,-.26],hand:[.32,.26,.98],blade:[.4,.66,.62],off:1,offHand:[-.1,-.24,1.14],offBlade:[.98,.14,.05]},
      {at:13,twist:46,lean:14,hips:[-.02,-.28],left:[.2,.07],off:1,offHand:[-.04,-.22,1.14],offBlade:[.99,.1,.05]},
      {at:15.5,twist:10,lean:22,hand:[.2,.4,.98],blade:[.3,.78,.5],left:[.5,0],step:1,off:1,offHand:[.3,-.16,1.1],offBlade:[1,.04,.05]},
      {at:18,twist:-48,lean:28,hips:[.16,-.3],hand:[-.1,.5,1],blade:[-.1,.88,.42],off:1,offHand:[.74,-.02,1.08],offBlade:[1,.05,.06]},
      {at:22,twist:-50,lean:28,hips:[.16,-.3],hand:[-.12,.5,1],blade:[-.12,.88,.42],off:1,offHand:[.74,-.02,1.08],offBlade:[1,.05,.06]},
      {at:38,twist:-40,lean:9,hips:[.05,-.14],hand:[.06,.5,1.08],blade:[-.1,.95,.2],off:0,left:[.5,0],step:1}
    ],settle:rest.DR[1]},
  // Turns like a windmill in front, which stops more, but only its first moment parries.
  {slot:'guard',id:'spinning_shield',name:'旋轉盾',guard:true,factor:.15,parry:6,pace:.3,light:'kirito',wheel:26,grasp:[.35,-.35,.87],
    block:{path:[{at:6,twist:12,lean:4,hips:[-.04,-.12],hand:[.46,.14,1.2],blade:[.1,-.7,.7]}]}},
  {slot:'guard',id:'cross_block',name:'十字格擋',guard:true,dual:true,factor:.08,parry:8,pace:.2,light:'star',
    block:{path:[{at:4,off:.8},{at:7,twist:2,lean:7,hips:[-.05,-.17],hand:[.4,.12,1.32],blade:[.12,-.74,.66],off:1,offHand:[.44,-.1,1.32],offBlade:[.12,.74,.66]}]}},
  // Down, down, up and down again. The light stands on its corner.
  {...burst,id:'vertical_square',name:'垂直四方斬',light:'kirito',mark:'diamond',line:0,damage:spread(4900,4),stop:lastOf(4,3,9),heavy:lastOf(4,false,true),
    ...chain([[16,'U','D',6,{step:'right',go:.35}],[32,'U','D',6,{step:'left',go:.6}],[43,'D','U',6,{step:'right',go:.85}],[57,'U','D',7,{step:'left',go:1.4,wide:.44,hips:[.1,-.26]}]],36)},
  // Sword and shoulders by turns.
  {...burst,id:'meteor_break',name:'流星碎擊',light:'corona',by:means(meteor),damage:spread(4900,7),stop:lastOf(7,3,9),heavy:lastOf(7,false,true),...chain(meteor,36)},
  {...burst,id:'deadly_sins',name:'七大罪',light:'crimson',damage:spread(4900,7),stop:lastOf(7,3,9),heavy:lastOf(7,false,true),...chain(sins,36)},
  {...burst,id:'howling_octave',name:'咆哮八度',light:'kirito',thrust:stabs(octave),damage:spread(4900,8),stop:lastOf(8,2,9),heavy:lastOf(8,false,true),...chain(octave,36)},
  {...burst,id:'nova_ascension',name:'新星升騰',light:'ice',damage:spread(4900,10),stop:lastOf(10,2,9),heavy:lastOf(10,false,true),
    ...chain([[11,'U','D',6,{step:'right',go:.4}],[20,'DL','UR',5.5,{step:'left',go:.5}],[27,'UR','DL',5,{step:'right',go:.6}],[35,'DL','R',5],[43,'R','L',5,{step:'left',go:.8}],
      [51,'L','UR',5],[59,'UR','L',5,{step:'right',go:1}],[67,'L','R',5],[75,'R','UL',5,{step:'left',go:1.2}],[88,'UL','DR',7,{step:'right',go:1.7,wide:.42,hips:[.1,-.22]}]],36)},
  {...burst,id:'starburst_stream',name:'星爆氣流斬',light:'star',beam:2,damage:spread(5200,16,3),stop:lastOf(16,1,10),heavy:lastOf(16,false,true),...twins(stream,36)},
  {...burst,id:'the_eclipse',name:'日蝕',light:'corona',damage:spread(6400,27,3),stop:lastOf(27,1,10),heavy:lastOf(27,false,true),...twins(eclipse,36)}
];

// Yuuki builds her own cuts from the same places (moves-yuuki.js).
export { places, rest, chain };
