import assert from 'node:assert/strict';
import test from 'node:test';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

// The page takes three from a CDN; the repository's own copy stands in for it here.
const local = pathToFileURL(new URL('../docs/demos/floor-041/three.module.min.js',import.meta.url).pathname.replace(/^\/(\w:)/,'$1')).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => s === 'three' ? {url:${JSON.stringify(local)},shortCircuit:true} : next(s, c);`)}`);
const T = await import('three');
const { createSolidGrid } = await import('../docs/demos/floor-024/solid-grid.js');

function shell() {
  const parts = [];
  let seed = 7;
  const rnd = () => (seed = (seed*1664525+1013904223)>>>0)/4294967296;
  for (let i = 0; i < 60; i++) parts.push(new T.BoxGeometry(2+rnd()*6,2+rnd()*8,2+rnd()*6).translate((rnd()-.5)*50,2,(rnd()-.5)*50));
  const position = [];
  for (const g of parts) { const n = g.toNonIndexed().attributes.position.array; for (const x of n) position.push(x); }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  const mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));
  mesh.position.set(3,0,-2);
  return {mesh, rnd};
}

test('the solid grid answers like Raycaster.intersectObjects for camera-length rays', () => {
  const {mesh, rnd} = shell(), grid = createSolidGrid([mesh]), ray = new T.Raycaster();
  assert.equal(grid.covers(mesh), true);
  let hits = 0;
  for (let i = 0; i < 1500; i++) {
    const from = new T.Vector3((rnd()-.5)*55,rnd()*6,(rnd()-.5)*55), dir = new T.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).normalize(), far = i%3 ? .3 : 1+rnd()*6;
    ray.set(from,dir);
    ray.far = far;
    const want = ray.intersectObject(mesh,true)[0]?.distance ?? Infinity, got = grid.cast(from.x,from.y,from.z,dir.x,dir.y,dir.z,far);
    if (want === Infinity) assert.equal(got, Infinity);
    else { hits++; assert.ok(Math.abs(got-want) < 1e-4, `${got} vs ${want}`); }
  }
  assert.ok(hits > 100, 'the rays must meet the shell often enough to mean something');
});

test('a mesh that is not double-sided is left to the raycaster', () => {
  const mesh = new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
  assert.equal(createSolidGrid([mesh]).covers(mesh), false);
});
