// Owner: dialogue builder. NPC dialogue overlay. Speaker data lives here, every line is a key in strings/dialogue.js.
// Open with G.emit('dialogue:open', {npc}). Quest choices emit 'quest:accept' / 'quest:turnin' (quest.js owns the rules).
import {phaseAt} from '../world-engine.js';
export const NPC_IDS = ['vela', 'oren', 'marrie', 'penny'];
const COLOUR = {vela: '#d9d2c0', oren: '#c9d4de', marrie: '#9fd4e6', penny: '#e6c78f'};
const TOPICS = {vela: ['colour', 'notch', 'return', 'white'], oren: ['white', 'pay', 'walk', 'third'], marrie: ['system', 'mirror'], penny: ['sit', 'credit', 'why', 'lamp']};
const MORE = {l: 'dialogue.ui.more', go: 'hub'}, LEAVE = {l: 'dialogue.ui.leave', go: null};

/** One dialogue screen: {t: reply key, ch: [{l: label key, go: next node | null, act?: event, data?}]}. Pure, so selftest can walk it.
 *  phase (a daily_routine key, optional) picks the opening line; Penny's lamp topic is only answered at direct_noon (npc-penny.md dialogue_hooks). */
export function view(npc, node, stage, phase){
  const k = s => 'dialogue.' + npc + '.' + s;
  if (npc === 'penny' && node === 'lamp' && phase && phase !== 'direct_noon')
    return {t: k('t.lamp_' + phase), ch: [MORE, LEAVE]};
  if (npc === 'marrie' && node === 'q_none' && phase && phase !== 'long_dusk_second')   // npc-marrie-hone.md: 《試片》 is published in the second long dusk; handing in is not gated
    return {t: k('t.q_none_' + phase), ch: [MORE, LEAVE]};
  if (node === 'hub'){
    const ch = TOPICS[npc].map(x => ({l: k('c.' + x), go: x}));
    if (npc === 'marrie') ch.push({l: k('c.q_' + stage), go: 'q_' + stage});
    return {t: k(phase ? 'hub.' + phase : 'hub'), ch: [...ch, LEAVE]};
  }
  if (npc === 'marrie' && node === 'q_none')
    return {t: k('t.q_none'), ch: [{l: k('c.accept'), go: 'q_accepted', act: 'quest:accept'}, {l: 'dialogue.ui.notyet', go: 'hub'}]};
  if (npc === 'marrie' && node === 'q_verified')
    return {t: k('t.q_verified'), ch: [
      {l: k('c.publish'), go: 'q_published', act: 'quest:turnin', data: {mode: 'publish'}},
      {l: k('c.seal'), go: 'q_sealed', act: 'quest:turnin', data: {mode: 'seal'}},
      {l: k('c.both'), go: 'q_both', act: 'quest:turnin', data: {mode: 'both'}}]};
  return {t: k('t.' + node), ch: [MORE, LEAVE]};
}

export default {
  id: 'dialogue',
  flags: {},
  install(G){
    const el = document.createElement('div');
    el.style.cssText = 'align-items:flex-end;justify-content:center;background:rgba(0,0,0,.45)';
    el.innerHTML = '<div style="width:min(760px,92vw);margin-bottom:4vh;box-sizing:border-box;background:rgba(10,12,18,.96);border:1px solid rgba(190,160,110,.45);border-radius:8px;padding:14px 18px;font-size:15px;line-height:1.75">' +
      '<div><b data-r="name" style="font-size:17px"></b> <span data-r="role" style="color:#9a9388;font-size:12px"></span></div>' +
      '<p data-r="text" style="margin:8px 0 12px"></p><div data-r="choices"></div>' +
      '<div data-r="hint" style="margin-top:6px;font-size:11px;color:#9a9388"></div></div>';
    G.mountOverlay('dialogue', el);
    const part = n => el.querySelector('[data-r=' + n + ']');
    const dlg = () => G.state.ext.dialogue;
    const open = () => !!dlg().npc;

    function render(){
      const d = dlg(); if (!d.npc) return;
      const v = view(d.npc, d.node, G.state.ext.quest.stage, d.phase), t = G.t;
      part('name').textContent = t('dialogue.' + d.npc + '.name'); part('name').style.color = COLOUR[d.npc];
      part('role').textContent = t('dialogue.' + d.npc + '.role');
      part('text').textContent = t(v.t);
      part('hint').textContent = t('dialogue.ui.hint');
      const box = part('choices'); box.textContent = '';
      v.ch.forEach((c, i) => {
        const b = document.createElement('button');
        b.style.cssText = 'display:block;width:100%;text-align:left;margin:4px 0;padding:7px 11px;font-size:14px';
        b.textContent = (i + 1) + '.  ' + t(c.l);
        b.onclick = () => choose(i);
        box.appendChild(b);
      });
    }
    function close(){
      if (!open()) return;
      dlg().npc = null; G.hideOverlay('dialogue'); G.emit('dialogue:closed');
    }
    function choose(i){
      const c = view(dlg().npc, dlg().node, G.state.ext.quest.stage, dlg().phase).ch[i]; if (!c) return;
      if (c.act) G.emit(c.act, c.data);
      if (c.go === null) return close();
      dlg().node = c.go; render();
    }

    G.on('reset', () => { G.state.ext.dialogue = {npc: null, node: 'hub'}; G.hideOverlay('dialogue'); });
    G.on('dialogue:open', ({npc}) => {
      if (!NPC_IDS.includes(npc)) throw new Error('unknown npc: ' + npc);
      // phase is frozen for the whole talk: a boundary crossing never rewrites a line mid-conversation
      Object.assign(dlg(), {npc, node: 'hub', phase: phaseAt(G.spec, G.state.clock.tMin).phase}); render(); G.showOverlay('dialogue'); G.emit('dialogue:opened', {npc});
    });
    G.on('lang:change', render);
    G.on('key', e => {
      if (!open()) return;
      if (e.key === 'Escape') close();
      else if (/^[1-9]$/.test(e.key)) choose(+e.key - 1);
    });
  }
};
