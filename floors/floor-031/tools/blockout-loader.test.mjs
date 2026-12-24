import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as L from '../../../docs/demos/floor-031/blockout-loader.js';
import { questFlags } from '../../../docs/demos/floor-031/quests/drain-quest.js';
import { doorInto, linksFrom, linkStatus, reachable, STORE_GRATE, storeOpen, trialFlags } from '../../../docs/demos/floor-031/links.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const url = path.join(root, 'floors/floor-031/assets/blockout.json');
globalThis.fetch = async (u) => ({ ok: true, status: 200, json: async () => JSON.parse(readFileSync(u, 'utf8')) });
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };

const ctx = await L.loadBlockout(url);
const clone = () => JSON.parse(readFileSync(url, 'utf8'));

t('loads + validates the real file', () => assert.equal(ctx.data.version, '1.5.0'));
t('map <-> world round-trips (all placed landmarks)', () => {
  for (const m of L.landmarks(ctx).filter((k) => k.world)) {
    const [x, z] = L.mapToWorld(ctx, ...L.worldToMap(ctx, m.world[0], m.world[2]));
    assert.ok(Math.hypot(x - m.world[0], z - m.world[2]) < 1e-6, m.id);
  }
});
t('projection hits the drawn arena and dome; north is up', () => {
  for (const id of ['central-arena', 'teleport-plaza', 'boss-sanctum']) {
    const m = L.landmark(ctx, id), [x, y] = L.worldToMap(ctx, m.world[0], m.world[2]);
    assert.ok(Math.hypot(x - m.art[0], y - m.art[1]) < 1, id);
  }
  assert.ok(L.landmark(ctx, 'boss-sanctum').art[1] < L.landmark(ctx, 'central-arena').art[1]);
});
t('every landmark has lore in map.html, and map.html holds no coordinates of its own', () => {
  const html = readFileSync(path.join(root, 'docs/demos/floor-031/map.html'), 'utf8');
  const lore = html.slice(html.indexOf('const LORE = {'), html.indexOf('const svgNS'));
  for (const m of L.landmarks(ctx)) assert.ok(lore.includes(`'${m.id}': {`), m.id);
  assert.ok(!/\bx: \d/.test(lore));
});
t('the page copy of blockout.json is identical to the source', () => {
  assert.equal(readFileSync(url, 'utf8'), readFileSync(path.join(root, 'docs/demos/floor-031/blockout.json'), 'utf8'));
});
t('boss.md: four pillars at the hall edge, boss at the centre', () => {
  assert.deepEqual(ctx.data.combat.anchors.bossSpawn.pos, [0, 0, 0]);
  for (const p of ctx.data.combat.pillars) assert.ok(Math.abs(Math.hypot(...p.pos) - 20) < 0.01, p.id);
});
t('map markers and 3D colliders share one source (pillar_0..3)', () => {
  const cols = L.resolveColliders(ctx).filter((c) => c.id.startsWith('col_pillar_'));
  assert.equal(cols.length, 4);
  for (const c of cols) assert.deepEqual(c.position, ctx.byId.get(c.ref).pos);
});
t('combat -> world transform uses the sanctum centre', () => {
  assert.deepEqual(L.combatToWorld(ctx, [0, 0, 0]), ctx.data.combat.worldCenter);
});
t('camera clamp: radius and height', () => {
  const [x, y, z] = L.clampCombatCamera(ctx, [100, 99, 0]);
  assert.ok(Math.hypot(x, z) <= ctx.data.combat.camera.maxRadius + 1e-9); assert.equal(y, ctx.data.combat.camera.maxY);
});
t('Rapier descriptors (stub): 4 pillars + 48 wall segments, positions follow the JSON', () => {
  const calls = [];
  const mk = (kind, args) => { const o = { kind, args, setTranslation(...a) { o.t = a; return o; }, setRotation(r) { o.r = r; return o; } }; calls.push(o); return o; };
  const RAPIER = { ColliderDesc: { cylinder: (...a) => mk('cyl', a), cuboid: (...a) => mk('box', a) } };
  const d = L.rapierDescriptors(RAPIER, ctx);
  assert.equal(calls.filter((c) => c.kind === 'cyl').length, 4); assert.equal(calls.filter((c) => c.kind === 'box').length, 48);
  const p0 = ctx.byId.get('pillar_0').pos; const c0 = calls.find((c) => c.kind === 'cyl');
  assert.deepEqual([c0.t[0], c0.t[2]], p0); assert.equal(c0.t[1], 7);
});
t('mulberry32 is deterministic', () => { const a = L.mulberry32(42), b = L.mulberry32(42); for (let i = 0; i < 5; i++) assert.equal(a(), b()); });
t('REJECTS: missing pillar', () => { const d = clone(); d.combat.pillars.pop(); assert.throws(() => L.validateBlockout(d), /pillar_3 missing/); });
t('REJECTS: collider with a dangling ref', () => { const d = clone(); d.colliders[0].ref = 'pillar_99'; assert.throws(() => L.validateBlockout(d), /not found/); });
t('REJECTS: duplicate id', () => { const d = clone(); d.arena.id = 'fountain'; assert.throws(() => L.validateBlockout(d), /duplicate id/); });
t('REJECTS: viewBox aspect mismatch', () => { const d = clone(); d.map.viewBox = [0, 0, 1000, 1000]; assert.throws(() => L.validateBlockout(d), /aspect/); });
t('REJECTS: sanctum below spec', () => { const d = clone(); d.combat.diameter = 31; assert.throws(() => L.validateBlockout(d), /48 m/); });
t('REJECTS: calibration that folds back on itself', () => { const d = clone(); d.map.calibration.zPoints.reverse(); assert.throws(() => L.validateBlockout(d), /zPoints/); });
const { links } = ctx.data;
t('links: a visitor reaches every place on foot, through doors or the tunnel', () => {
  assert.equal(reachable(links, 'teleport-plaza', { visitor: true }).size, L.landmarks(ctx).length);
});
t('the old grate opens for a friend of Zhou Yi only, and the storeroom is no way round the lock of the market', () => {
  const friend = new Set([STORE_GRATE.flag]);
  assert.equal(storeOpen({ karma: 0, flags: new Set() }), false);
  assert.equal(storeOpen({ karma: -100, flags: trialFlags('dirty') }), false);
  assert.equal(storeOpen({ karma: 20, flags: friend }), true);
  assert.equal(storeOpen({ karma: -20, flags: new Set() }, 'black-market'), true);
  assert.equal(storeOpen({ visitor: true }), true);
  assert.equal(linkStatus(doorInto(links, 'black-market'), 'black-market', { karma: 20, flags: friend }), 'locked');
  assert.ok(readFileSync(path.join(root, 'floors/floor-031/quests/quest-f031-sq-ironworks.md'), 'utf8').includes(STORE_GRATE.flag));
});
t('links: the black market opens for a dirty win or karma of -20, and for nothing else', () => {
  const door = doorInto(links, 'black-market');
  const status = (state) => linkStatus(door, 'black-market', state);
  assert.equal(status({ karma: 0, flags: trialFlags(null) }), 'locked');
  assert.equal(status({ karma: 20, flags: trialFlags('honorable') }), 'locked');
  assert.equal(status({ karma: -19, flags: trialFlags('tactical') }), 'locked');
  assert.equal(status({ karma: -20, flags: new Set() }), 'open');
  assert.equal(status({ karma: 0, flags: trialFlags('dirty') }), 'open');
});
t('links: a lock never shuts anyone in, and either ending of the tunnel quest opens the way to the sanctum', () => {
  const out = linksFrom(links, 'black-market');
  assert.equal(linkStatus(out.find((e) => e.to === 'slum-alley').link, 'slum-alley', {}), 'open');
  const { link: tunnel } = out.find((e) => e.to === 'boss-sanctum');
  assert.equal(linkStatus(tunnel, 'black-market', {}), 'open');
  for (const [stage, status] of [['available', 'locked'], ['infiltrate', 'locked'], ['opened', 'locked'], ['breached', 'open'], ['leaked', 'open']]) assert.equal(linkStatus(tunnel, 'boss-sanctum', { flags: new Set(questFlags(stage)) }), status, stage);
  assert.equal(linkStatus({ ...tunnel, built: false }, 'boss-sanctum', { visitor: true }), 'planned');
});
t('REJECTS: link to an unknown place, door without a position', () => {
  let d = clone(); d.links[0].to = 'nowhere'; assert.throws(() => L.validateBlockout(d), /no marker/);
  d = clone(); delete d.links.find((l) => l.kind === 'door').at; assert.throws(() => L.validateBlockout(d), /needs "at"/);
});
console.log(`${n} tests passed`);
