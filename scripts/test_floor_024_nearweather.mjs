import assert from 'node:assert/strict';
import test from 'node:test';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

// The page takes three from a CDN; the shared layer only needs the same API, so the repository's own copy stands in for it here.
const local = pathToFileURL(new URL('../docs/demos/floor-041/three.module.min.js',import.meta.url).pathname.replace(/^\/(\w:)/,'$1')).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => s === 'three' ? {url:${JSON.stringify(local)},shortCircuit:true} : next(s, c);`)}`);
const T = await import('three');
const { createNearLayer } = await import('../docs/demos/floor-024/near-layer.js');

test('the near-weather layer is built only once snow or rain is asked for, and follows the level', () => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(60,16/9,.1,500);
  const near = createNearLayer({scene,camera});
  near.update({type:'clear',intensity:0,hours:12,level:'laptop',dt:.016});
  assert.equal(near.layer, null);
  assert.equal(scene.children.length, 0);
  near.update({type:'snow',intensity:1,hours:22,level:'phone',dt:.016});
  let state = near.layer.getState();
  assert.equal(state.type, 'snow');
  assert.equal(state.quality, 'mobile');
  assert.equal(near.layer.group.visible, true);
  near.update({type:'rain',intensity:.5,hours:9,level:'low',dt:.016});
  state = near.layer.getState();
  assert.equal(state.type, 'rain');
  assert.equal(state.quality, 'minimal');
  near.update({type:'clear',intensity:0,hours:9,level:'low',dt:.016});
  assert.equal(near.layer.group.visible, false);
  near.dispose();
  assert.equal(near.layer, null);
});
