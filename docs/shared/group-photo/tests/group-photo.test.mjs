import test from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_DEFAULTS, layoutFor, placeParty, entryPoint, nearestLandmark, partyHeading, frameShot, watermarkText, readiness,
  createTimeline, headingTo } from '../group-photo-core.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a-b) < e, `${a} vs ${b}`);

test('trio stands 0.9 m aside and 0.4 m back, turned in 20 degrees', () => {
  const {layout,spots} = placeParty({at:[0,0],heading:0});
  assert.equal(layout,'trio');
  assert.deepEqual(spots.map(s => s.slot),['left','center','right']);
  const [l,c,r] = spots;
  near(Math.hypot(l.x-c.x),.9); near(l.z,-.4); near(r.z,-.4);
  near(Math.abs(l.heading-c.heading),20*Math.PI/180);
  assert.ok(l.x*r.x < 0, 'one on each side');
  // Heading 0 faces +z, so the camera stands at +z looking down -z and the picture's left is -x.
  assert.ok(l.x < 0 && r.x > 0);
  // Both turn in towards the leader.
  assert.ok(Math.sin(l.heading) > 0 && Math.sin(r.heading) < 0);
});

test('a blocked spot moves outwards, no room on a side gives a line, no room at all gives solo', () => {
  const wallNear = placeParty({at:[0,0],heading:0,free:(x) => Math.abs(x) > 1.1 || Math.abs(x) < .01});
  assert.equal(wallNear.layout,'trio');
  assert.ok(Math.abs(wallNear.spots[0].x) > 1.1);
  const corridor = placeParty({at:[0,0],heading:0,free:(x) => Math.abs(x) < .5});
  assert.equal(corridor.layout,'line');
  assert.equal(corridor.spots.length,3);
  assert.ok(corridor.spots.every(s => Math.abs(s.x) < .5));
  const boxed = placeParty({at:[0,0],heading:0,free:() => false});
  assert.equal(boxed.layout,'solo');
  assert.equal(placeParty({at:[1,2],heading:0,count:1}).spots.length,1);
});

test('companions start outside the picture on their own side', () => {
  const {spots:[l,,r]} = placeParty({at:[0,0],heading:0});
  const a = entryPoint(l,0), b = entryPoint(r,0);
  assert.ok(Math.sign(a.x-l.x) === Math.sign(l.x) && Math.sign(b.x-r.x) === Math.sign(r.x));
  near(Math.hypot(a.x-l.x,a.z-l.z),PHOTO_DEFAULTS.offstage);
});

test('a near landmark turns the party so it stands behind them', () => {
  const tree = {name:'聖誕樹',at:[0,-10]};
  assert.equal(nearestLandmark([0,0],[tree]),tree);
  assert.equal(nearestLandmark([0,0],[{at:[0,-60]}]),null);
  const h = partyHeading([0,0],1.2,tree);
  near(h,headingTo([0,-10],[0,0]));
  near(h,0);
  assert.equal(partyHeading([0,0],1.2,null),1.2);
});

test('half shot uses FOV 35 at chest height in front, full shot FOV 45 further back', () => {
  const {spots} = placeParty({at:[0,0],heading:0});
  const half = frameShot({spots,ground:2,heading:0});
  const full = frameShot({spots,ground:2,heading:0,framing:'full',landmark:{at:[0,-10]}});
  assert.equal(half.fov,35); assert.equal(full.fov,45);
  assert.ok(half.pos[2] > 0 && full.pos[2] > half.pos[2]);
  assert.ok(half.look[1] > 2+1 && half.look[1] < 2+1.6);
  assert.ok(full.look[1] > 2.5);
  // A phone held upright looks higher, so the party is not lost above an empty floor.
  const tall = frameShot({spots,ground:2,heading:0,framing:'full',aspect:390/844,landmark:{at:[0,-10]}});
  assert.ok(tall.look[1] > full.look[1]+1);
});

test('a tall picture stands the party closer and keeps a square of the faces from eye height', () => {
  assert.deepEqual(layoutFor(16/9),{side:.9,back:.4,inward:20});
  assert.deepEqual(layoutFor(390/844),{side:.5,back:.5,inward:20});
  const {spots} = placeParty({at:[0,0],heading:0,...layoutFor(390/844)});
  const tall = frameShot({spots,heading:0,framing:'half',aspect:390/844}), wide = frameShot({spots,heading:0,framing:'half',aspect:16/9});
  assert.equal(tall.crop,1);
  assert.equal(wide.crop,undefined);
  near(tall.pos[1],1.55);
  assert.ok(tall.look[1] > 1.6 && tall.look[1] < 2,'the square is centred above the chests');
  // The visible width at the party is about 1.6 m: the faces fill it.
  const dist = Math.hypot(tall.pos[0],tall.pos[2]-spots[1].z), width = 2*dist*Math.tan(tall.fov*Math.PI/360)*390/844;
  assert.ok(width > 1.3 && width < 2,`${width}`);
});

test('watermark text', () => {
  const day = new Date(2026,11,24);
  assert.equal(watermarkText({floor:'第 24 層 帕納雷澤'},day),'SAO 100 Floors · 第 24 層 帕納雷澤 · 2026-12-24');
  assert.equal(watermarkText({floor:'第 85 層',date:false},day),'SAO 100 Floors · 第 85 層');
});

test('readiness: busy, refused, solo, ok', () => {
  assert.equal(readiness({busy:true}).ok,false);
  assert.deepEqual(readiness({canShoot:() => '附近有敵人，無法合照'}),{ok:false,reason:'附近有敵人，無法合照'});
  assert.deepEqual(readiness({budget:() => 'solo'}),{ok:true,solo:true,note:'此處只能單人合照'});
  assert.deepEqual(readiness(),{ok:true,solo:false});
});

test('timeline runs enter, pose in turns, push, hold, shoot, preview; next changes the pose; close leaves', () => {
  const t = createTimeline({poses:[{id:'a'},{id:'c'},{id:'d'}]});
  assert.equal(t.busy,false);
  t.start();
  assert.equal(t.phase,'enter');
  t.update(1.6);
  assert.equal(t.phase,'pose');
  assert.equal(t.since('right'),-1);
  t.update(.35);
  assert.ok(t.since('left') > 0 && t.since('center') > 0 && t.since('right') < 0);
  const seen = new Set();
  for (let i = 0; i < 200 && t.phase !== 'shoot'; i++) seen.add(t.update(1/60));
  assert.ok(seen.has('push') && seen.has('hold'));
  assert.equal(t.update(1),'shoot', 'waits for the picture');
  t.shot();
  assert.equal(t.phase,'preview');
  assert.equal(t.update(5),'preview');
  t.next();
  assert.equal(t.pose.id,'c');
  assert.equal(t.phase,'pose');
  for (let i = 0; i < 300 && t.phase !== 'shoot'; i++) t.update(1/60);
  t.shot();
  t.next(true);
  assert.equal(t.phase,'push');
  assert.equal(t.pose.id,'c');
  t.close();
  assert.equal(t.phase,'leave');
  assert.equal(t.update(1),'done');
  assert.equal(t.busy,false);
});

test('fade timeline is short', () => {
  const t = createTimeline({poses:[{}],fade:true});
  t.start();
  t.update(PHOTO_DEFAULTS.fade+.01);
  assert.equal(t.phase,'pose');
  assert.throws(() => createTimeline({poses:[]}));
});
