// Owner: quest builder. Scene "white-lamp-hollow": the village at the pillar feet (stones 4-5), plus a "ridge" stop where
// Vela, Marrie and Penny live. Enter from the valley walk (button or E) once stopped between stones 4 and 5 (shadowBand(spec)).
import {cycleMin, shadowBand} from '../world-engine.js';
import {BLEND_MIN} from '../daycycle.js';
import {makeHollowScene3D} from '../scenes/hollow3d.js';

export const inHollow = (spec, m) => { const [from, to] = shadowBand(spec); return m >= from && m <= to; };
const CAST = {hollow: ['oren'], ridge: ['vela', 'marrie', 'penny']};
const SCENE = 'white-lamp-hollow';

function btn(label, fn, extra){
  const b = document.createElement('button');
  b.textContent = label; b.onclick = fn;
  if (extra) b.style.cssText = extra;
  return b;
}

export default {
  id: 'hollow',
  flags: {},
  install(G){
    const ext = () => G.state.ext.hollow;
    G.on('reset', () => { G.state.ext.hollow = {place: 'hollow', talking: false}; });
    G.on('dialogue:opened', () => { ext().talking = true; });
    G.on('dialogue:closed', () => { ext().talking = false; });

    const scene = {
      id: SCENE,
      pauseClock: false,
      enter(G){ ext().place = 'hollow'; G.setMsg('hollow.msg.enter'); },
      update(G){ scene.pauseClock = ext().talking; }   // the light cycle waits while someone is talking
    };
    G.registerScene(scene);
    G.registerScene3D(makeHollowScene3D());

    // ---- Controls panel (hollow scene only). ----
    const panel = G.panel('hollow', SCENE);
    let sig = '';
    const go = place => { ext().place = place; G.setMsg(place === 'ridge' ? 'hollow.msg.up' : 'hollow.msg.down'); };
    G.on('tick', ({phase}) => {
      if (G.state.scene !== SCENE) return;
      const s = [G.i18n.getLang(), ext().place, G.state.ext.quest.stage, phase.phase, G.state.clock.speed].join('|');
      if (s === sig) return;
      sig = s;
      const place = ext().place, t = G.t;
      panel.textContent = '';
      const head = document.createElement('div');
      head.innerHTML = '<b>' + t('hollow.title') + '</b>・' + t('hollow.place.' + place) + '<br>' +
        '<span style="color:#b9b2a3">' + t('hollow.scene.' + place + '.' + phase.phase) + '</span>';
      panel.appendChild(head);
      const row = document.createElement('div'); row.style.margin = '8px 0';
      CAST[place].forEach(id => row.appendChild(btn(t('hollow.btn.talk', {name: t('dialogue.' + id + '.name')}), () => G.emit('dialogue:open', {npc: id}))));
      if (place === 'hollow'){
        row.appendChild(btn(t('hollow.btn.verify'), () => G.emit('quest:verify')));
        row.appendChild(btn(t('hollow.btn.up'), () => go('ridge')));
        row.appendChild(btn(t('hollow.btn.leave'), () => G.setScene('valley')));
      } else row.appendChild(btn(t('hollow.btn.down'), () => go('hollow')));
      panel.appendChild(row);
      const time = document.createElement('div');
      time.appendChild(document.createTextNode(t('hollow.time.speed')));
      [60, 300, 1].forEach(v => { const b = btn(t('core.speed.' + v), () => { G.state.clock.speed = v; }); b.classList.toggle('active', G.state.clock.speed === v); time.appendChild(b); });
      time.appendChild(document.createElement('br'));
      time.appendChild(document.createTextNode(t('hollow.time.skip')));
      G.spec.phases.forEach((ph, i) => time.appendChild(btn(t('hollow.btn.skip', {phase: t('core.phase.' + ph.phase)}),
        () => G.setClock(Math.floor(G.state.clock.tMin / cycleMin(G.spec)) * cycleMin(G.spec) + G.spec.phases.slice(0, i).reduce((a, q) => a + q.min, 0) + BLEND_MIN))));   // land on the plateau, not on the half-blended boundary
      panel.appendChild(time);
    });

    // ---- Gate panel (valley scene only): the way in. ----
    const gate = G.panel('hollow-gate', 'valley');
    let gsig = '';
    const enter = () => {
      const pl = G.state.player;
      if (G.state.scene === 'valley' && inHollow(G.spec, pl.metres) && !pl.moving) G.setScene(SCENE, {from: 'valley'});
    };
    G.on('key', e => { if ((e.key === 'e' || e.key === 'E') && !e.ctrlKey && !e.metaKey) enter(); });
    G.on('tick', () => {
      if (G.state.scene !== 'valley') return;
      const pl = G.state.player, state = !inHollow(G.spec, pl.metres) ? 'far' : pl.moving ? 'moving' : 'ready';
      const s = [G.i18n.getLang(), state, state === 'far' ? Math.round(pl.metres) : ''].join('|');
      if (s === gsig) return;
      gsig = s;
      gate.textContent = '';
      const d = document.createElement('div');
      d.innerHTML = '<b>' + G.t('hollow.gate.title') + '</b><br>' + G.t('hollow.gate.' + state, {m: Math.round(pl.metres)});
      gate.appendChild(d);
      if (state === 'ready') gate.appendChild(btn(G.t('hollow.btn.enter'), enter));
    });
  }
};
