import test from 'node:test';
import assert from 'node:assert/strict';
import { createBullsCows, createSequence, createTimingBar, createLightsOut } from '../puzzles.js';
import { mountPuzzlePanel } from '../puzzle-panel.js';

// 最小假 DOM：只實作面板用到的部分，不引入外部套件。
function fakeDoc() {
  const doc = {
    head: null, body: null,
    createElement(tag) {
      const el = {
        tag, children: [], style: {}, ownerDocument: doc, parent: null, id: '', className: '', onclick: null, _text: '',
        classList: { set: new Set(), add(c) { this.set.add(c); }, contains(c) { return this.set.has(c); } },
        get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); },
        set textContent(v) { this._text = v; this.children = []; },
        appendChild(c) { c.parent = el; el.children.push(c); return c; },
        append(...cs) { cs.forEach((c) => el.appendChild(c)); },
        remove() { if (el.parent) el.parent.children = el.parent.children.filter((c) => c !== el); },
      };
      return el;
    },
    getElementById(id) {
      const walk = (n) => (n.id === id ? n : n.children.map(walk).find(Boolean));
      return walk(doc.head) || null;
    },
  };
  doc.head = doc.createElement('head'); doc.body = doc.createElement('body');
  return doc;
}
globalThis.requestAnimationFrame ??= () => 0;
globalThis.cancelAnimationFrame ??= () => {};

const seeded = (s = 1) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
const all = (n) => [n, ...n.children.flatMap(all)];
const buttons = (p) => all(p.el).filter((n) => n.tag === 'button');
const press = (p, text) => buttons(p).find((b) => b._text === text).onclick();
const msg = (p) => all(p.el).find((n) => n.className === 'pz-msg')._text;
const mount = (g, o) => { const d = fakeDoc(); return mountPuzzlePanel(d.body, g, o); };

test('面板 1A2B：錯誤原因不被 refresh 覆寫', () => {
  const p = mount(createBullsCows({ rng: seeded(2) }));
  press(p, '1'); press(p, 'OK');
  assert.match(msg(p), /bad_guess/);
  press(p, '1'); press(p, '1'); press(p, '2'); press(p, 'OK');
  assert.match(msg(p), /repeat_digit/);
});

test('面板順序記憶：答錯顯示 ✕', () => {
  const g = createSequence({ symbols: ['A', 'B'], rng: seeded(3) });
  const p = mount(g);
  press(p, g.state.seq[0] === 'A' ? 'B' : 'A');
  assert.match(msg(p), /✕/);
});

test('面板提示顯示可讀文字而非 JSON', () => {
  const g = createBullsCows({ hintAfter: 1, rng: seeded(4) });
  g.state.fails = 1;
  const p = mount(g);
  press(p, '?');
  assert.equal(msg(p).includes('{'), false);
  assert.match(msg(p), new RegExp(`第 1 位是 ${g.state.secret[0]}`));
  const l = createLightsOut({ size: 3, hintAfter: 1, rng: seeded(5) });
  l.state.fails = 1;
  const q = mount(l);
  press(q, '?');
  assert.match(msg(q), /列第 \d 格/);
});

test('面板時機條：結束後指針停在最後一次位置', () => {
  let t = 0;
  const g = createTimingBar({ speed: 1, zone: 0.1, target: 0.5, now: () => t });
  const p = mount(g);
  t = 250; press(p, '■');
  const ptr = all(p.el).find((n) => n.className === 'pz-ptr');
  const stopped = ptr.style.left;
  t = 700; p.refresh();
  assert.equal(all(p.el).find((n) => n.className === 'pz-ptr').style.left, stopped);
  assert.equal(stopped, `${g.state.tries[0].pos * 100}%`);
});

test('面板 onDone 在完成時呼叫', () => {
  let done = null;
  const g = createSequence({ length: 1, symbols: ['A', 'B'], rng: seeded(1) });
  const p = mount(g, { onDone: (r) => { done = r; } });
  press(p, g.state.seq[0]);
  assert.equal(done.status, 'solved');
});
