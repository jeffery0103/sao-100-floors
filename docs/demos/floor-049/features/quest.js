// Owner: quest builder. 《試片》: accept from Marrie -> hold the pane -> check it at direct noon -> hand in -> flag.
// Rules live in the exported pure functions; install() only wires them to events and the tracker panel.
import {phaseAt, cycleMin} from '../world-engine.js';

export const FLAG_LOCKED = 'flag_f049_fourth_mast_locked';   // the boss feature reads this exact name
const CHECK_PHASE = 'direct_noon';

/** Why the pane cannot be checked right now (a msg key), or null when it can. */
export function verifyBlock(stage, phaseId){
  if (stage === 'none') return 'quest.msg.noPane';
  if (stage === 'done') return 'quest.msg.handedIn';
  if (stage !== 'active') return 'quest.msg.already';
  return phaseId === CHECK_PHASE ? null : 'quest.msg.wrongPhase';
}
export const canVerify = (stage, phaseId) => verifyBlock(stage, phaseId) === null;

/** Whole minutes until the next direct noon begins (0 while it is on). */
export function minsToNoon(spec, tMin){
  if (phaseAt(spec, tMin).phase === CHECK_PHASE) return 0;
  let start = 0;
  for (const p of spec.phases){ if (p.phase === CHECK_PHASE) break; start += p.min; }
  const c = cycleMin(spec);
  return Math.ceil((((start - tMin) % c) + c) % c);
}

export default {
  id: 'quest',
  flags: {[FLAG_LOCKED]: false, flag_f049_aim_data_published: false, flag_f049_test_pane_resolved: false},
  install(G){
    const q = () => G.state.ext.quest;
    G.on('reset', () => { G.state.ext.quest = {stage: 'none', mode: null}; });

    G.on('quest:accept', () => {
      if (q().stage !== 'none') return;
      q().stage = 'active'; G.setMsg('quest.msg.accepted');
    });
    G.on('quest:verify', () => {
      const block = verifyBlock(q().stage, phaseAt(G.spec, G.state.clock.tMin).phase);
      if (block) return G.setMsg(block);
      q().stage = 'verified'; G.setMsg('quest.msg.verified');
    });
    G.on('quest:turnin', ({mode} = {}) => {
      if (q().stage !== 'verified' || !['seal', 'publish', 'both'].includes(mode)) return;
      q().stage = 'done'; q().mode = mode;
      if (mode !== 'publish') G.setFlag(FLAG_LOCKED);                       // publishing alone leaves the fourth mast free
      if (mode !== 'seal') G.setFlag('flag_f049_aim_data_published');
      G.setFlag('flag_f049_test_pane_resolved');
      G.setMsg({seal: 'quest.msg.resolvedSeal', publish: 'quest.msg.resolvedPublish', both: 'quest.msg.resolvedBoth'}[mode]);
    });

    // Tracker panel: re-rendered only when what it shows changes.
    const panel = G.panel('quest');
    let sig = '';
    G.on('tick', ({phase}) => {
      const {stage, mode} = q(), n = stage === 'active' ? minsToNoon(G.spec, G.state.clock.tMin) : 0;
      const s = [G.i18n.getLang(), stage, mode, phase.phase, n, G.getFlag(FLAG_LOCKED)].join('|');
      if (s === sig) return;
      sig = s;
      const t = G.t, lines = [
        '<b>' + t('quest.title') + '</b>',
        stage === 'done' ? t('quest.done.' + mode) : t('quest.stage.' + stage),
        t({none: 'quest.pane.none', active: 'quest.pane.unverified', verified: 'quest.pane.verified', done: 'quest.pane.handedIn'}[stage])];
      if (stage === 'active') lines.push(n === 0 ? t('quest.window.now') : t('quest.window.wait', {n}));
      if (stage === 'done') lines.push(t('quest.reading'));
      if (new URLSearchParams(location.search).has('debug')) lines.push('<span style="font-size:11px;color:#9a9388">' + t('quest.flag', {name: FLAG_LOCKED, v: G.getFlag(FLAG_LOCKED)}) + '</span>');
      panel.innerHTML = lines.join('<br>');
    });
  }
};
