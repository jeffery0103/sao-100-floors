import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSail, times } from '../docs/demos/floor-024/sail.js';
import { sailPose, ferryAt } from '../docs/demos/floor-024/lake.js';
import { sailing, forecast } from '../docs/demos/floor-024/quest.js';

const world = JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/data.json',import.meta.url)));
const run = (sail, seconds, dt = .05) => { for (let t = 0; t < seconds; t += dt) sail.step(dt); };

test('the crossing goes boarding, sailing, landing and hands out the landing once', () => {
  const sail = createSail();
  assert.equal(sail.start({to:'duel-island'}),'');
  assert.equal(sail.phase,'boarding');
  assert.equal(sail.start({to:'duel-island'}),'船已經離岸');
  run(sail,times.board+.1);
  assert.equal(sail.phase,'sailing');
  assert.equal(sail.u < .05,true);
  run(sail,times.sail/2);
  assert.ok(sail.u > .4 && sail.u < .6);
  run(sail,times.sail);
  assert.equal(sail.phase,'landing');
  assert.equal(sail.arrived(),'duel-island');
  assert.equal(sail.arrived(),null);
  sail.end();
  assert.equal(sail.active,false);
});

test('a standing halt refuses boarding with its reasons, and the player can hurry only while on the water', () => {
  const sail = createSail();
  assert.match(sail.start({to:'duel-island',reasons:['強風','湖霧']}),/停航：強風、湖霧.*步橋/);
  assert.equal(sail.active,false);
  sail.start({to:'dawn-harbor',back:true});
  assert.equal(sail.hurry(),false);
  run(sail,times.board+.1);
  assert.equal(sail.hurry(),true);
  run(sail,times.rush+.5);
  assert.equal(sail.phase,'landing');
});

test('the departure conditions of environment.yaml stop the crossing: wind at 9 m/s or fog', () => {
  const slots = Array.from({length:400},(_,i) => forecast(i*1800000,world)), halted = slots.filter(t => t.reasons.length);
  assert.ok(halted.length > 0 && halted.length < slots.length,'some slots are halted, not all');
  for (const t of slots) assert.equal(t.reasons.length > 0,t.wind >= 9 || t.weather === 'lake_fog');
  const sail = createSail();
  assert.match(sail.start({to:'duel-island',reasons:halted[0].reasons}),/停航/);
  assert.equal(sail.start({to:'duel-island',reasons:slots.find(t => !t.reasons.length).reasons}),'');
});

test('the player\'s boat runs the schedule\'s line out and back, ending where the scheduled boat starts and turns', () => {
  const out0 = sailPose(0,false,world), out1 = sailPose(1,false,world), back0 = sailPose(0,true,world), back1 = sailPose(1,true,world);
  const start = ferryAt(0,sailing(0,2,false),world);
  assert.ok(Math.hypot(out0.x-start.x,out0.z-start.z) < 1e-6);
  assert.ok(Math.hypot(out1.x-back0.x,out1.z-back0.z) < 1e-6);
  assert.ok(Math.hypot(back1.x-out0.x,back1.z-out0.z) < 1e-6);
  assert.ok(Math.hypot(out1.x-out0.x,out1.z-out0.z) > 300);
  const turn = Math.abs(((back0.yaw-out1.yaw)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI);
  assert.ok(turn > 3.1 && turn < 3.2);
});
