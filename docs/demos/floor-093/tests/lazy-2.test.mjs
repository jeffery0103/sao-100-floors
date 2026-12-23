// 只靠一招贏不了（第 2 組）。模擬很慢，獨立成檔讓 node --test 平行執行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAZY, wins } from './bots.mjs';

test('只靠一招贏不了：一直放同一招劍技、翻滾接普攻', () => { for (const k of ['square', 'slant', 'leap', 'rollHit']) assert.equal(wins(LAZY[k], 420).rate, 0, k); });
