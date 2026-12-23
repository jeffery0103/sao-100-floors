// Shows Yue and his motions. Not linked from the game.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadYue } from './rival.js';
import { light } from './rival-data.js';
import { spearAt } from './rival-motion.js';
import { createStrikeFx, looks } from './strike-fx.js';
import { place } from './moves.js';

looks.yue = light;
looks.plain = {color:'#cfdcdc',core:'#ffffff',inner:.6};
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
Object.assign(sun.shadow.camera,{left:-3.5,right:3.5,top:3.5,bottom:-3.5});
scene.add(sun,sun.target);
// Lines every half metre, so a sliding foot would show.
const floor = new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshStandardMaterial({color:0xa39a7e,roughness:1}));
floor.rotation.x = -Math.PI/2;
floor.receiveShadow = true;
const grid = new T.GridHelper(60,120,0x857d66,0x948b72);
grid.position.y = .002;
scene.add(floor,grid);

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, figure = await loadYue({calm}), {motion,root:player,poser} = figure;
const fx = createStrikeFx(scene,{calm});
scene.add(player);

const rush = {vx:0,vz:0}, once = run => t => { if (t === 20) run(); return {fighting:true}; };
let playing = 'idle', clock = 0, shown = false;
export const plays = {
  idle:['輕鬆站立',() => ({})],
  walk:['走路',() => ({vx:-1.5})],
  run:['跑步',t => ({vx:t < 200 ? -5 : 0,run:true})],
  guard:['持槍警戒',() => ({fighting:true})],
  steps:['戰鬥步伐',t => { const a = t/60*1.7; return {fighting:true,vx:1.9*Math.cos(a),vz:1.5*Math.sin(a*.5)}; }],
  combo:['四連擊',t => { if (t%10 === 0 && t < 270) motion.attack(); return {fighting:true}; }],
  lunge:['潮頭一線',once(() => motion.skill('lunge'))],
  whirl:['回瀾掃岸',once(() => motion.skill('whirl'))],
  block:['架槍格擋',t => { motion.block(t%120 > 20 && t%120 < 80); return {fighting:true}; }],
  parry:['撥擋',once(() => motion.parry())],
  left:['左閃',once(() => motion.dodge('left'))],
  right:['右閃',once(() => motion.dodge('right'))],
  back:['後撤',once(() => motion.dodge('back'))],
  hurt:['受擊',once(() => motion.play('hurt'))],
  stagger:['踉蹌',once(() => motion.play('stagger'))],
  kneel:['敗北跪地',once(() => motion.play('kneel'))],
  win:['獲勝',t => { if (t === 20) motion.play('win'); return {fighting:t < 20}; }],
  greet:['賽前行禮',t => { if (t === 20) motion.play('greet'); return {fighting:t > 20}; }]
};
const calmStart = ['idle','walk','run','greet'];
export function play(name) {
  playing = name;
  clock = 0;
  rush.vx = rush.vz = 0;
  fx.clear();
  motion.put(0,0,0,!calmStart.includes(name));
}
const turn = new T.Vector3();
// One step of 1/60 s. The speed is eased the way a walking person gains it.
function step() {
  const want = plays[playing][1](clock++), most = playing === 'run' ? .3 : .12;
  for (const k of ['vx','vz']) rush[k] += T.MathUtils.clamp((want[k] ?? 0)-rush[k],-most,most);
  motion.step({...want,...rush});
  const {pose,act,body:at} = motion;
  figure.show();
  const glowing = act?.name === 'lunge' || act?.name === 'whirl', cutting = act?.hits.some(([from,to]) => act.t >= from-1 && act.t <= to+1);
  const look = glowing ? 'yue' : 'plain', ends = act?.raw.by && spearAt(pose,act.raw.by).map(p => place(player.position.toArray(),at.yaw,p));
  // The point lights up while he draws back for a skill.
  if (glowing && act.t > 12 && act.t < act.raw.windup) fx.star(ends[1],.03,look);
  if (act && act.t === act.raw.flash) fx.thrust(...ends,look,act.raw.heavy);
  if (cutting) fx.trail(...ends,look);
  else if (shown) fx.cut();
  shown = cutting;
  fx.update(1/60,camera);
}
export const caption = () => '岳｜'+plays[playing][0];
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
camera.position.set(-4.2,1.6,3.4);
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
window.rivalReview = {snap:() => renderer.render(scene,camera),caption,hold:() => { held = true; },play,step,draw,camera,controls,motion,poser,figure,T};
