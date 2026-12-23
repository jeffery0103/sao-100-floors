// Shows Xi and her motions. Not linked from the game.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadXi } from './xi.js';
import { xi } from './xi-data.js';
import { createStrikeFx, looks } from './strike-fx.js';
import { place } from './moves.js';

looks.xi = {color:'#bfe3d6',core:'#ffffff',inner:.45};
const renderer = new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);
const scene = new T.Scene(), camera = new T.PerspectiveCamera(32,1,.05,60), controls = new OrbitControls(camera,renderer.domElement);
scene.background = new T.Color(0xb9cdd2);
scene.add(new T.HemisphereLight(0xdfefff,0x8c8468,1.6));
const sun = new T.DirectionalLight(0xfff0d6,2.6);
sun.castShadow = true;
sun.shadow.normalBias = .03;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3});
scene.add(sun,sun.target);
// Lines every half metre, so a sliding foot would show.
const floor = new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshStandardMaterial({color:0xa39a7e,roughness:1}));
floor.rotation.x = -Math.PI/2;
floor.receiveShadow = true;
const grid = new T.GridHelper(60,120,0x857d66,0x948b72);
grid.position.y = .002;
scene.add(floor,grid);

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, figure = await loadXi({calm}), {motion,poser,root:player} = figure;
const fx = createStrikeFx(scene,{calm});
scene.add(player);

const rush = {vx:0,vz:0};
let playing = 'idle', clock = 0, shown = 0;
export const plays = {
  idle:['待機',() => ({})],
  walk:['走路',() => ({vx:-1.4})],
  steps:['戰鬥步伐',t => { const a = t/60*1.7; return {fighting:true,vx:1.5*Math.cos(a),vz:1.1*Math.sin(a*.5)}; }],
  combo:['四連揮劍',t => { if (t % 10 === 0 && t < 110) motion.attack(); return {fighting:true}; }],
  tide:['十一重潮',t => { if (t === 20) motion.tide(); return {fighting:t < 300}; }],
  hurt:['受擊',t => { if (t === 20) motion.hurt(); return {fighting:true}; }],
  bow:['認輸行禮',t => { if (t === 20) motion.bow(); return {fighting:t < 20}; }]
};
export function play(name) {
  playing = name;
  clock = 0;
  rush.vx = rush.vz = 0;
  fx.clear();
  motion.put(0,0,0,['steps','combo','tide','hurt','bow'].includes(name));
}
// One step of 1/60 s. The speed is eased the way a walking person gains it.
function step() {
  const want = plays[playing][1](clock++);
  for (const k of ['vx','vz']) rush[k] += T.MathUtils.clamp((want[k] ?? 0)-rush[k],-.12,.12);
  motion.step({...want,...rush});
  const {pose,act,body:at} = motion;
  figure.show();
  const cutting = act?.hits.some(([from,to]) => act.t >= from-1 && act.t <= to+1);
  if (cutting) fx.trail(...[pose.hand,pose.hand.map((v,i) => v+pose.blade[i]*xi.bladeLength)].map(p => place(player.position.toArray(),at.yaw,p)),'xi');
  else if (shown) fx.cut();
  shown = cutting;
  fx.update(1/60,camera);
}
export function caption() {
  const {act} = motion;
  return '汐｜'+plays[playing][0]+(act?.name === 'tide' && act.wave >= 0 ? `｜第 ${act.wave+1} 潮` : '');
}
const turn = new T.Vector3();
function follow() {
  const goal = turn.set(motion.body.x,.95,motion.body.z), by = goal.clone().sub(controls.target);
  controls.target.add(by);
  camera.position.add(by);
  sun.target.position.copy(goal);
  sun.position.copy(goal).add(new T.Vector3(-3,5,2.5));
}
function size() {
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect = innerWidth/innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize',size);
size();
camera.position.set(-3.6,1.5,2.6);
controls.target.set(0,.95,0);
function draw() {
  follow();
  controls.update();
  renderer.render(scene,camera);
}
// The page replaces this to show the caption.
export const page = {drawn() {}};
let last = performance.now(), left = 0, held = false;
function frame(time) {
  if (!held) {
    left = Math.min(.1,left+(time-last)/1000);
    for (; left >= 1/60; left -= 1/60) step();
    draw();
    page.drawn();
  }
  last = time;
  requestAnimationFrame(frame);
}
play('idle');
requestAnimationFrame(frame);
// For photographs: stop the clock and step by hand.
window.xiReview = {caption,hold:() => { held = true; },play,step,draw,camera,controls,motion,poser,T};
