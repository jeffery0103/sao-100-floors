import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldPlayLogin, markLoginPlayed, loginKey } from '../docs/demos/floor-024/login-gate.js';

const store = () => { const m = new Map(); return {getItem:k => m.get(k) ?? null, setItem:(k,v) => m.set(k,v)}; };

test('the LINK START opening plays once per tab and never with ?nologin or in a test page', () => {
  const storage = store();
  assert.equal(shouldPlayLogin({search:'',storage}), true);
  markLoginPlayed(storage);
  assert.equal(storage.getItem(loginKey), '1');
  assert.equal(shouldPlayLogin({search:'',storage}), false);
  assert.equal(shouldPlayLogin({search:'?login',storage}), true);
  assert.equal(shouldPlayLogin({search:'?nologin&login',storage:store()}), false);
  assert.equal(shouldPlayLogin({search:'',storage:store(),skip:true}), false);
  assert.equal(shouldPlayLogin({search:'',storage:{getItem() { throw new Error('blocked'); }}}), true);
});
