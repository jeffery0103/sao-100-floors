// 只靠一招贏不了（第 1 組）。模擬很慢，獨立成檔讓 node --test 平行執行。
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAZY, wins } from './bots.mjs';

test('只靠一招贏不了：一直後退、一直格擋、站著連打、一直翻滾', () => { for (const k of ['retreat', 'turtle', 'mash', 'roll']) assert.equal(wins(LAZY[k], 420).rate, 0, k); });
