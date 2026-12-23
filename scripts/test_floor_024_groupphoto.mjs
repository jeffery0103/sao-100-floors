// The group photo of floor 24 (S37): its poses, its key and button, and that it stays out of a fight and the poster mode.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupPoses, poseFor } from '../docs/demos/floor-024/group-poses.js';
import { placeParty, readiness } from '../docs/shared/group-photo/group-photo-core.js';

const read = name => readFileSync(new URL('../docs/demos/floor-024/'+name,import.meta.url),'utf8');
const heroes = ['kirito','asuna','yuuki'], slots = ['left','center','right'];
const finite = (v, path) => {
  if (Array.isArray(v)) v.forEach((x,i) => finite(x,path+'['+i+']'));
  else if (v && typeof v === 'object') Object.entries(v).forEach(([k,x]) => finite(x,path+'.'+k));
  else if (typeof v === 'number') assert.ok(Number.isFinite(v),path);
};

test('A, C and D are there; B waits for its drawing', () => {
  assert.deepEqual(groupPoses.map(p => p.id),['cross','peace','signature']);
  assert.ok(!groupPoses.some(p => /back/.test(p.id)));
});

test('every hero in every slot has a pose of finite numbers', () => {
  for (const set of groupPoses) for (const id of heroes) for (const slot of slots) {
    const pose = poseFor(set,id,slot);
    assert.ok(pose,`${set.id} ${id} ${slot}`);
    finite(pose,`${set.id}.${id}.${slot}`);
    if (pose.sword) for (const k of ['hand','blade']) assert.equal(pose[k].length,3,`${set.id} ${k}`);
    else assert.ok(pose.arms?.right && pose.arms?.left,`${set.id} free arms`);
    for (const foot of ['right','left']) if (pose[foot]) assert.equal(pose[foot].length,6);
  }
});

test('crossed swords point to the middle and the half shot looks up for them', () => {
  const [cross] = groupPoses;
  assert.ok(cross.raise > 0);
  // The left companion stands on the leader's right hand: the middle is on her left (r < 0), and the other way round.
  assert.ok(cross.bySlot.left.blade[1] < 0 && cross.bySlot.right.blade[1] > 0);
  assert.ok(Object.values(cross.bySlot).every(p => p.blade[2] > .5),'raised');
});

test('Asuna steps short in her stance, so the skirt stays clear of the knees', () => {
  const {asuna} = groupPoses.find(p => p.id === 'signature').byHero;
  assert.ok(Math.abs(asuna.right[0]-asuna.left[0]) <= .25,'stride');
});

test('the three stand apart', () => {
  const {spots} = placeParty({at:[0,0],heading:0,inward:0});
  for (let i = 0; i < 3; i++) for (let j = i+1; j < 3; j++) assert.ok(Math.hypot(spots[i].x-spots[j].x,spots[i].z-spots[j].z) > .8);
});

test('P and the camera buttons open it; Esc closes it; the menu keeps Esc', () => {
  const hud = read('hud.js'), main = read('main.js'), page = read('index.html'), actions = read('actions.js');
  assert.match(hud,/KeyP:\{id:'photo\.open'\}/);
  assert.match(main,/'photo\.open':/);
  assert.match(main,/'ui\.menu':e => groupPhoto\?\.busy \? groupPhoto\.close\(\)/);
  assert.match(actions,/'photo\.open'/,'P closes the preview while the game is paused');
  assert.match(main,/className:'round gp-desk'/);
  assert.match(read('hud.js'),/setPhoto\(desk, phone\)/);
  assert.match(main,/className:'gp-phone'/);
  assert.match(page,/\.gp-phone\{position:fixed/);
  assert.match(page,/html\.gp-busy body>\*:not\(canvas\):not\(\.gp-preview\):not\(\.gp-flash\)\{visibility:hidden/);
});

test('no photo in a fight, near a foe, in the guardian chamber, or in the poster mode', () => {
  const main = read('main.js');
  for (const text of ['戰鬥中無法合照','附近有敵人，無法合照','頭目區無法合照']) assert.ok(main.includes(text),text);
  assert.match(main,/< 15\) near = true/);
  assert.match(main,/groupPhoto = photo \? null :/);
  assert.match(main,/if \(!groupPhoto\?\.busy\) fight\.update/);
  assert.deepEqual(readiness({canShoot:() => '戰鬥中無法合照'}),{ok:false,reason:'戰鬥中無法合照'});
});

test('the watermark names the floor', () => {
  assert.match(read('group-photo-floor.js'),/floorName = '第 24 層 帕納雷澤'/);
});
