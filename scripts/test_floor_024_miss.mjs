// node --test scripts/test_floor_024_miss.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fight = readFileSync(new URL('../docs/demos/floor-024/fight.js', import.meta.url), 'utf8');

test('MISS: once per swing, only in a fight, never in a skill-book demo, still when motion is kept down', () => {
  const block = fight.slice(fight.indexOf('// A swing that met nothing'), fight.indexOf('// A star opens'));
  assert.match(block, /!show && combat && !play\.landed && !play\.missed/);
  assert.match(block, /play\.missed = true/);
  assert.match(block, /value:'MISS'.*miss:true/);
  assert.match(block, /sound\.whiff\(/);
  assert.match(fight, /hits\+\+;\s*since = 0;\s*if \(strike\.play\) strike\.play\.landed = true;/);
  assert.match(fight, /miss \? calm\.matches \? 0/);
  const css = readFileSync(new URL('../docs/demos/floor-024/index.html', import.meta.url), 'utf8');
  assert.match(css, /#hits \.miss\{font-size:clamp\(14px,3\.8vw,17px\);color:#c9d2d8/);
});
