// Asuna's other sword skills, in the terms of combat-data.js. slot is the key a skill can be put on.
// Every step is short enough for the standing leg, so that foot stays where it is until its own turn.
// light names a colour the fight may give the thrusts and may be left unread.

const garde = {twist:5,lean:3,hips:[0,-.06],right:[.17,0],left:[-.17,0],hand:[.26,.2,1.06],blade:[.98,-.08,.16]};
const settle = [{at:26,...garde}];
const inOrder = keys => keys.sort((p,q) => p.at-q.at);

// Quick thrusts, each [step it can hit from, side, height] of the point against the middle of the chest. The shoulder goes
// out with the arm, and the hips sink for a low point and rise for a high one.
const stabs = points => points.flatMap(([at,r,u]) => [
  {at:at-1,twist:8-r*14,lean:6-u*8,hips:[-.01,-.15+u*.06],hand:[.29,.24+r*.12,1.18+u*.28],blade:[1,r*.45-.08,u*.5]},
  {at:at+2,twist:43-r*16,lean:12-u*20,hips:[.09,-.16+u*.14],hand:[.715-.18*u-.12*u*u-.17*r*r,.09+r*.4,1.12+u*.52],blade:[1,r*.9-.04,u]}
]);
// The last thrust of a series: drawn back for a moment, then the whole body behind it, and slowly up again.
const last = (at,r = 0,u = 0) => [
  {at:at-5,twist:-40,lean:2,hips:[-.08,-.18],hand:[-.06,.31+r*.1,1.2],blade:[.99,r*.3-.08,u*.4+.04]},
  {at:at-3,twist:-38,lean:4,hips:[-.07,-.19],hand:[-.04,.31+r*.1,1.19],blade:[.99,r*.3-.08,u*.4+.03]},
  {at,twist:2,lean:12,hand:[.37,.23+r*.2,1.16+u*.3],blade:[1,r*.6-.03,u*.7]},
  {at:at+3,twist:47-r*14,lean:24-u*14,hips:[.12,-.24+u*.1],hand:[.8-u*.12-r*r*.12,.08+r*.4,1+u*.7],blade:[1,r*.8,u]},
  {at:at+5,twist:48-r*14,lean:25-u*14,hips:[.13,-.25+u*.1],hand:[.81-u*.12-r*r*.12,.08+r*.4,.985+u*.7],blade:[1,r*.8,u]},
  {at:at+18,twist:43-r*12,lean:20-u*12,hips:[.1,-.21+u*.08],hand:[.75-u*.12,.1+r*.35,1.02+u*.6],blade:[1,r*.7-.01,u*.9+.02]},
  {at:at+41,twist:16,lean:6,hips:[.02,-.1],hand:[.38,.18,1.08],blade:[.98,-.06,.16]}
];

export const asunaSkills = [
  // Gathers low for a long moment, then two bounds with the body flat behind the point.
  {id:'flashing_penetrator',slot:'dash',name:'閃光穿刺',windup:24,active:26,recover:15,foot:'right',thrust:true,dash:9,then:0,
    damage:[1250],hits:[[29,49]],stop:6,heavy:true,path:[
    {at:5,twist:-20,lean:4,hips:[-.05,-.14],hand:[.2,.26,1.2],blade:[.98,-.1,.16]},
    {at:13,twist:-54,lean:10,hips:[-.14,-.28],hand:[-.2,.33,1.06],blade:[.99,-.1,.06]},
    {at:21,twist:-58,lean:14,hips:[-.15,-.31],hand:[-.21,.33,1.02],blade:[.99,-.1,.06]},
    {at:24,twist:-40,lean:26,hips:[-.02,-.26],hand:[.02,.33,.89],blade:[1,-.05,.04],right:[.06,.05],left:[-.3,.02],step:.3},
    {at:29,twist:40,lean:38,hips:[.12,-.16],hand:[.74,.06,.99],blade:[1,0,.02],right:[-.4,.22],left:[.22,.24]},
    {at:34,right:[-.44,.3],left:[.3,.26]},
    {at:41,twist:46,lean:38,right:[.4,.2],left:[-.46,.26]},
    {at:45,right:[.52,.04],left:[-.5,.14],step:9},
    {at:47,twist:48,lean:30,hips:[.14,-.26],hand:[.82,.05,.96],blade:[1,0,0],right:[.54,0]},
    {at:50,twist:47,lean:27,hips:[.14,-.26],hand:[.81,.06,.97],blade:[1,0,.02],left:[-.46,0]},
    {at:65,twist:22,lean:10,hips:[.04,-.15],hand:[.46,.16,1.1],blade:[.98,-.04,.14],right:[.54,0],left:[-.46,0]}
  ],settle},
  // From a crouch up along one line from the back heel to a point above the enemy's head.
  {id:'streak',slot:'main',name:'疾紋',windup:9,active:5,recover:15,foot:'right',thrust:true,then:2,damage:[1100],hits:[[9,14]],stop:6,heavy:true,path:[
    {at:3.4,twist:-18,lean:8,hand:[.28,.26,1.02],blade:[.97,-.1,.2]},
    {at:6,twist:-42,lean:14,hips:[-.08,-.26],hand:[-.06,.3,.88],blade:[.93,-.08,.36]},
    {at:7.5,right:[.22,.1]},
    {at:9,twist:6,lean:8,hips:[0,-.2],hand:[.23,.25,1.06],blade:[.85,-.06,.52]},
    {at:10.5,right:[.4,0],step:.24},
    {at:12.4,twist:46,lean:-1,hips:[.12,-.1],hand:[.57,.07,1.46],blade:[.78,-.05,.62]},
    {at:14,twist:48,lean:-2,hips:[.13,-.1],hand:[.575,.07,1.465],blade:[.77,-.05,.63]},
    {at:28,twist:30,lean:3,hips:[.06,-.09],hand:[.5,.13,1.3],blade:[.92,-.04,.38],right:[.4,0]}
  ],settle},
  // Lifts the hilt over the shoulder and drives the point down before the front foot.
  {id:'oblique',slot:'main',name:'斜刺',windup:11,active:5,recover:15,foot:'right',thrust:true,then:2,damage:[1200],hits:[[11,16]],stop:7,heavy:true,path:[
    {at:4,twist:-20,lean:-2,hips:[-.02,-.03],hand:[.16,.3,1.4],blade:[.98,-.08,.1]},
    {at:8,twist:-40,lean:-8,hips:[-.06,0],hand:[-.04,.32,1.54],blade:[.95,-.1,-.26]},
    {at:9.5,right:[.22,.14]},
    {at:11,twist:4,lean:8,hips:[0,-.12],hand:[.32,.25,1.18],blade:[.88,-.06,-.44]},
    {at:12.5,right:[.42,0],step:.3},
    {at:14.5,twist:44,lean:24,hips:[.1,-.27],hand:[.74,.09,.72],blade:[.88,-.02,-.46]},
    {at:16,twist:46,lean:25,hips:[.11,-.28],hand:[.75,.09,.705],blade:[.88,-.02,-.46]},
    {at:31,twist:28,lean:14,hips:[.05,-.16],hand:[.52,.14,.98],blade:[.98,-.04,-.1],right:[.42,0]}
  ],settle},
  // A leaf: up from the left hip, round its tip and down to the right.
  {id:'folium',slot:'main',name:'葉紋',windup:9,active:13,recover:15,foot:'right',then:2,damage:[1250],hits:[[9,21]],stop:6,heavy:true,path:[
    {at:3,twist:30,lean:7,hips:[-.01,-.12],hand:[.36,.04,1.02],blade:[.8,-.58,.1]},
    {at:6,twist:48,lean:10,hips:[-.02,-.18],hand:[.2,-.16,.94],blade:[.05,-.98,-.2]},
    {at:7.5,right:[.22,.09]},
    {at:9,twist:34,lean:8,hand:[.36,-.14,1.02],blade:[.56,-.82,-.06]},
    {at:10.5,hips:[.06,-.12],right:[.38,0],step:.26},
    {at:12,twist:24,lean:2,hand:[.5,0,1.3],blade:[.84,-.36,.42]},
    {at:15,twist:8,lean:-5,hips:[.05,-.08],hand:[.3,.14,1.54],blade:[.34,.06,.94]},
    {at:18,twist:-8,lean:6,hand:[.49,.26,1.28],blade:[.86,.44,.2]},
    {at:21,twist:-32,lean:15,hips:[.08,-.18],hand:[.34,.46,.94],blade:[.5,.74,-.42]},
    {at:36,twist:-18,lean:9,hips:[.04,-.12],hand:[.3,.38,.98],blade:[.78,.5,-.14],right:[.38,0]}
  ],settle},
  // Two thrusts in one upright plane, high and then low, both on the front foot.
  {id:'parallel_sting',slot:'main',name:'平行刺',windup:8,active:14,recover:15,foot:'right',thrust:true,then:2,damage:[560,740],hits:[[8,12],[17,22]],stop:[3,6],heavy:[false,true],path:[
    {at:2,twist:-12},
    {at:3.2,hand:[.2,.26,1.2]},
    {at:5,twist:-38,lean:-4,hips:[-.05,-.07],hand:[-.04,.3,1.36],blade:[.97,-.1,.2]},
    {at:6.5,right:[.22,.07]},
    {at:8,twist:4,lean:0,hand:[.24,.22,1.4],blade:[.95,-.06,.3]},
    {at:9,hips:[.06,-.08],right:[.38,0],step:.14},
    {at:11,twist:44,lean:0,hand:[.58,.08,1.4],blade:[.92,-.06,.38]},
    {at:12,twist:44,lean:1,hips:[.07,-.08],hand:[.585,.08,1.4],blade:[.92,-.06,.38]},
    {at:15,twist:-10,lean:10,hips:[0,-.18],hand:[.2,.26,1.04],blade:[.99,-.06,-.04],right:[.44,.06]},
    {at:17,twist:2,lean:16,hand:[.4,.22,.96],blade:[.98,-.04,-.18]},
    {at:17.5,right:[.5,0],step:.34},
    {at:20,twist:46,lean:29,hips:[.11,-.27],hand:[.78,.1,.77],blade:[.95,-.02,-.3]},
    {at:22,twist:47,lean:30,hips:[.12,-.28],hand:[.795,.1,.755],blade:[.95,-.02,-.3]},
    {at:36,twist:28,lean:13,hips:[.05,-.15],hand:[.52,.14,1.04],blade:[.99,-.04,0],right:[.5,0]}
  ],settle},
  // High on the left, then the other foot passes and the point goes low on the right.
  {id:'diagonal_sting',slot:'main',name:'對角刺',windup:9,active:19,recover:15,foot:[[0,'right'],[14,'left']],thrust:true,then:3,damage:[580,820],hits:[[9,13],[22,28]],stop:[3,6],heavy:[false,true],path:[
    {at:3.4,twist:-18,hand:[.26,.26,1.24]},
    {at:6,twist:-46,lean:0,hips:[-.06,-.1],hand:[-.06,.34,1.3],blade:[.96,-.2,.16]},
    {at:7.5,right:[.24,.08]},
    {at:9,twist:8,lean:2,hand:[.24,.17,1.34],blade:[.92,-.3,.24]},
    {at:10,hips:[.07,-.1],right:[.3,0],step:.26},
    {at:12,twist:54,lean:2,hand:[.56,-.08,1.39],blade:[.87,-.38,.32]},
    {at:13,twist:55,lean:2,hips:[.08,-.1],hand:[.565,-.085,1.39],blade:[.87,-.38,.32]},
    {at:14,right:[.3,0],step:.26},
    {at:18.5,twist:-34,lean:8,hips:[.02,-.16],hand:[.04,.38,1.12],blade:[.98,.08,-.08],left:[-.1,.09]},
    {at:20,twist:-38,lean:12,hand:[.03,.39,1.08],blade:[.97,.12,-.12]},
    {at:22,twist:-16,lean:16,hand:[.29,.35,1],blade:[.94,.2,-.2],left:[.42,0],step:.66},
    {at:25,twist:24,lean:25,hips:[.12,-.23],hand:[.73,.28,.845],blade:[.92,.24,-.28]},
    {at:28,twist:26,lean:26,hips:[.13,-.24],hand:[.745,.28,.83],blade:[.92,.24,-.28]},
    {at:42,twist:14,lean:11,hips:[.05,-.13],hand:[.48,.24,1.02],blade:[.98,.08,0],left:[.42,0]}
  ],settle},
  // Top, lower left and lower right: out, the back foot up to it, and out again.
  {id:'triangular',slot:'main',name:'三角刺',windup:9,active:25,recover:15,foot:[[0,'right'],[14,'left'],[24,'right']],thrust:true,then:2,
    damage:[470,470,560],hits:[[9,13],[19,23],[29,34]],stop:[3,3,6],heavy:[false,false,true],path:inOrder([
    {at:3.4,twist:-18,hand:[.26,.26,1.24]},
    {at:6,twist:-40,lean:-3,hips:[-.05,-.08],hand:[.09,.3,1.33],blade:[.96,-.08,.24]},
    {at:7.5,right:[.24,.07]},{at:10,right:[.38,0],step:.26},
    ...stabs([[9,0,.42],[19,-.4,-.3]]),
    {at:14,right:[.38,0],step:.26},{at:17,left:[-.3,.06]},{at:20,left:[-.14,0],step:.36},
    {at:24,left:[-.14,0],step:.36},{at:26.5,right:[.34,.1]},
    {at:26,twist:-26,lean:6,hips:[0,-.15],hand:[.1,.36,1.14],blade:[.98,.06,-.06]},
    {at:29,twist:0,lean:14,hand:[.38,.32,1.01],blade:[.95,.18,-.16],right:[.5,0],step:.66},
    {at:32,twist:34,lean:25,hips:[.12,-.23],hand:[.75,.26,.855],blade:[.93,.26,-.26]},
    {at:34,twist:35,lean:26,hips:[.13,-.24],hand:[.765,.26,.84],blade:[.93,.26,-.26]},
    {at:48,twist:22,lean:12,hips:[.05,-.14],hand:[.5,.2,1.04],blade:[.98,.04,0],right:[.5,0]}
  ]),settle},
  // Four at the corners of a bolt of lightning, the last one driven in deep.
  {id:'quadruple_pain',slot:'burst',name:'四重痛',windup:14,active:30,recover:36,foot:[[0,'right'],[17,'left'],[32,'right']],thrust:true,then:0,fixed:true,light:'red',
    damage:[900,900,900,1950],hits:[[14,17],[21,24],[28,31],[39,44]],stop:[2,2,2,9],heavy:[false,false,false,true],path:inOrder([
    {at:4,twist:-24,lean:0,hips:[-.05,-.1],hand:[.12,.3,1.26],blade:[.98,-.04,.2]},
    {at:9,twist:-46,lean:-2,hips:[-.1,-.2],hand:[.02,.34,1.3],blade:[.97,.06,.2]},
    {at:11.5,right:[.26,.08]},{at:15,right:[.4,0],step:.28},
    ...stabs([[14,.4,.42],[21,-.38,.1],[28,.36,-.18]]),
    {at:17,right:[.4,0],step:.28},{at:20,left:[-.3,.06]},{at:23,left:[-.14,0],step:.38},
    {at:32,left:[-.14,0],step:.38},{at:35.5,right:[.34,.11]},{at:39.5,right:[.54,0],step:.72},
    ...last(39,-.2,-.3)
  ]),settle},
  // No wind-up to speak of: five along one line while the feet keep walking in.
  {id:'neutron',slot:'burst',name:'中子',windup:8,active:32,recover:36,foot:[[0,'right'],[12,'left'],[26,'right']],thrust:true,then:0,fixed:true,
    damage:[740,740,740,740,1660],hits:[[8,11],[14,17],[20,23],[26,29],[35,40]],stop:[2,2,2,2,8],heavy:[false,false,false,false,true],path:inOrder([
    {at:3.4,twist:-16,lean:4,hand:[.3,.25,1.18],blade:[.99,-.08,.06]},
    {at:5.5,right:[.22,.07]},{at:9,right:[.32,0],step:.28},
    ...stabs([[8,0,.06],[14,.06,-.04],[20,-.06,.04],[26,.04,-.08]]),
    {at:12,right:[.32,0],step:.28},{at:15.5,left:[-.06,.07]},{at:19,left:[.36,0],step:.54},
    {at:26,left:[.36,0],step:.54},{at:30,right:[.22,.09]},{at:34.5,right:[.5,0],step:.8},
    {at:32,twist:-18,lean:10,hips:[-.02,-.18],hand:[.2,.28,1.14],blade:[1,-.06,0]},
    ...last(35).slice(2)
  ]),settle},
  // A salute, then the five points of a star in the order one draws it.
  {id:'starry_tear',slot:'burst',name:'星淚',windup:20,active:47,recover:36,foot:[[0,'right'],[24,'left'],[52,'right']],thrust:true,then:0,fixed:true,mark:'star',
    damage:[860,860,860,860,1570],hits:[[20,23],[30,33],[40,43],[50,53],[62,67]],stop:[3,3,3,3,9],heavy:[false,false,false,false,true],path:inOrder([
    {at:5.5,twist:6,lean:0,hips:[-.02,-.04],hand:[.3,.12,1.3],blade:[.2,0,.98]},
    {at:9,twist:-4,lean:-2,hips:[-.04,-.06],hand:[.28,.12,1.34],blade:[.12,0,.99]},
    {at:14.5,twist:-26,hand:[.2,.2,1.24],blade:[.8,-.06,.6]},
    {at:17.5,right:[.26,.08]},{at:21,right:[.4,0],step:.28},
    ...stabs([[20,-.32,-.36],[30,0,.5],[40,.36,-.36],[50,-.46,.16]]),
    {at:24,right:[.4,0],step:.28},{at:27,left:[-.3,.06]},{at:30,left:[-.14,0],step:.38},
    {at:52,left:[-.14,0],step:.38},{at:58,right:[.34,.12]},{at:62.5,right:[.5,0],step:.68},
    ...last(62,.42,.2)
  ]),settle}
];

// Mother's Rosario is Yuuki's now (moves-yuuki.js), made of the same thrusts (moves-yuuki.js).
export { stabs, last, inOrder };
