// Runs the quests of src/quests.mjs on the shared quest log (S15): talk, choices, rewards, and what to do next.
// ai_assisted: true, human_reviewed: false
import { createQuestLog, defineQuests } from '../../../../shared/quest-log/quest-log.js';
import { IDLE, ITEMS, QUESTS } from './quests.mjs';
import { FLOOR } from './progress.mjs';

const WALK_HOME = ['woodland-way', 'hillway'];
export function createStory({ people, progress, sound, talk, say, L, seen, dev = false, onChange = () => {} }) {
  const defs = defineQuests(QUESTS.map(q => ({ floor: FLOOR, id: q.id, title: q.title[0], steps: q.steps.map(s => ({ id: s.id, text: s.goal[0] })), reward: { id: 'reward-' + q.id } })));
  const log = createQuestLog({ quests: defs, flags: n => progress.now.flags[n] ?? false, memoryOnly: dev, readOnly: false }), byId = Object.fromEntries(QUESTS.map(q => [q.id, q])); let tracked = null, busy = false, trip = null, turn = {};
  const state = id => log.state(FLOOR, id), step = q => { const n = log.next(FLOOR, q.id); return n ? q.steps.find(s => s.id === n.id) : null; };
  const done = id => state(id) === 'done', view = { done, seen }, open = q => !q.needs || q.needs(view), active = () => QUESTS.filter(q => ['active', 'ready'].includes(state(q.id)));
  const current = () => { const q = byId[tracked]; if (q && state(q.id) === 'active') return q; const n = active().find(q => state(q.id) === 'active'); tracked = n?.id ?? null; return n ?? null; };
  const choice = q => progress.now.choice[q.id] ?? {};
  const who = id => { if (id === 'note') return ''; const p = people.get(id); return p ? L([p.zh, p.en]) : ''; };
  async function lines(list) { for (const [id, zh, en] of list) { if (id !== 'note') people.talk(id, 6); await talk.line(who(id), L([zh, en]), people.get(id)?.portrait); } }
  function place() { const s = byId['heavy-armor-road'], at = state(s.id) === 'active' && step(s)?.id === 'deliver'; if (at) people.move('sera', 203, -523, -2.2); else { const o = people.get('sera'); if (o) people.move('sera', ...o.at, o.yaw); } }
  async function finish(q, s) { // the step is done: choice, flags, next step or reward
    const say2 = s.lines ?? [], c = choice(q); let alt = null; for (const [st, m] of Object.entries(s.alt ?? {})) if (m[c[st]]) alt = m[c[st]]; if (alt ?? say2.length) await lines(alt ?? say2); if (s.pick) { const i = await talk.pick(s.npc ? who(s.npc) : '', s.pick.map(p => L(p.t))); const p = s.pick[i]; if (!p) return false; progress.choose(q.id, s.id, p.id); if (p.flag) progress.flag(p.flag); if (p.say) await lines(p.say); } if (s.flag) progress.flag(s.flag);
    const r = await log.advance(FLOOR, q.id, s.id); if (!r.ok) return false; sound.ui('quest-page'); if (s.id === 'share') trip = null; if (state(q.id) === 'ready') await reward(q); else { const n = step(q); if (n) say(L(q.title), L(n.goal)); } place(); onChange(); return true;
  }
  async function reward(q) { const got = await log.claim(FLOOR, q.id); if (!got) return; const r = q.reward(choice(q)); await progress.gain(r); sound.ui('quest-complete'); if (r.col) setTimeout(() => sound.ui('col-credit'), 700); const items = Object.entries(r.items ?? {}).map(([id, n]) => `${L([ITEMS[id].zh, ITEMS[id].en])} ×${n}`); say(L(['任務完成', 'Quest complete']) + '　' + L(q.title), [r.col ? `${r.col.toLocaleString()} Col` : '', ...items].filter(Boolean).join('　')); if (q.id === tracked) tracked = null; onChange(); }
  async function guarded(f) { if (busy) return false; busy = true; talk.open(); sound.ui('dialogue-start'); try { await f(); } catch (e) { if (e !== 'closed') throw e; } finally { busy = false; talk.close(); onChange(); } return true; }
  const waiting = id => active().filter(q => state(q.id) === 'active').map(q => [q, step(q)]).find(([, s]) => s?.npc === id), offers = id => QUESTS.find(q => q.giver === id && state(q.id) === 'unknown');
  return {
    log, quests: QUESTS, state, step, current, active, choice, get busy() { return busy; }, place, open, done, track(id) { tracked = id; onChange(); },
    // Talking to someone: a waiting step first, then an offer, then small talk.
    speak: id => guarded(async () => {
      const w = waiting(id); if (w) { tracked = w[0].id; await finish(...w); return; } const q = offers(id);
      if (q) { if (!open(q)) { const a = q.locked[0]; await lines([[id, ...a]]); return; } await lines(q.offer.map(l => [id, ...l])); const i = await talk.pick(L(q.title), [L(['接下任務', 'Accept']), L(['晚點再說', 'Later'])]); if (i === 0) { const r = await log.accept(FLOOR, q.id); if (r.ok) { tracked = q.id; sound.ui('quest-accept'); place(); say(L(['接下任務', 'Quest accepted']) + '　' + L(q.title), L(q.steps[0].goal)); } } return; }
      const p = people.get(id), set = IDLE[id] ?? p?.lines ?? []; if (set.length) { const k = turn[id] = ((turn[id] ?? -1) + 1) % set.length; await lines([[id, ...set[k]]]); }
    }),
    // Things in the world a step asks for, as interact targets.
    spots() { return active().filter(q => state(q.id) === 'active').map(q => ({ q, s: step(q) })).filter(o => o.s?.spot); },
    use: (q, s) => guarded(() => finish(q, s)),
    async enter(zone) { if (busy) return; for (const q of active()) { const s = state(q.id) === 'active' && step(q); if (s?.zone === zone) await guarded(() => finish(q, s)); } const w = byId['blue-meadow-retreat']; if (state(w.id) === 'active' && step(w)?.id === 'return') { if (zone === 'retreat-camp' || zone === 'meadow') trip ??= new Set(); if (trip && WALK_HOME.includes(zone)) trip.add(zone); if (trip && zone === 'kamdet-plaza') { if (WALK_HOME.every(z => trip.has(z))) await this.event('walked-home'); else trip = null; } } },
    async event(name) { if (busy) return; for (const q of active()) { const s = state(q.id) === 'active' && step(q); if (s?.event === name) await guarded(() => finish(q, s)); } },
    expects: name => active().some(q => state(q.id) === 'active' && step(q)?.event === name),
    travelled() { const w = byId['blue-meadow-retreat']; if (state(w.id) === 'active' && step(w)?.id === 'return') { trip = null; say(L(['退路未驗證', 'The way back is unproven']), L(['用了傳送。請回到退路營，再走一次。', 'You used a travel stone. Go back to the camp and walk it.'])); } },
    // For the map: who has something to say, and where the tracked step is.
    markOf(id) { if (waiting(id)) return 'next'; const q = offers(id); return q ? open(q) ? 'offer' : 'locked' : null; },
    goal() { const q = current(); if (!q) return null; const s = step(q); if (!s) return null; const npc = s.npc && people.get(s.npc), at = npc ? [npc.p.x, npc.p.z] : s.spot?.at ?? s.at; return { q, s, at, y: s.y, title: L(q.title), text: L(s.goal), r: s.spot?.r ?? 4 }; },
  };
}
