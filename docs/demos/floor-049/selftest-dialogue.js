// ?selftest=1 : time-of-day rules of the dialogue (features/dialogue.js). Wire in selftest.js: import + selftestDialogue(ok) next to selftestCamera(ok).
import {NPC_IDS, view} from './features/dialogue.js';
import {FALLBACK} from './world-data.js';
import {phaseAt} from './world-engine.js';
import * as I18N from './i18n.js';

const PH = ['long_dusk_first', 'direct_noon', 'long_dusk_second', 'full_night'];

export function selftestDialogue(ok){
  const T = I18N.STRINGS.dialogue;
  const has = k => k in T.zh && k in T.en;
  ok('[dialogue] 對話時段 = 世界四相位', PH.every(p => FALLBACK.phases.some(q => q.phase === p)) && FALLBACK.phases.length === 4);
  ok('[dialogue] 四人 × 四時段開場句都有中英文案', NPC_IDS.every(n => PH.every(p => has(view(n, 'hub', 'none', p).t))));
  ok('[dialogue] 四人每時段的各節點、選項都有中英文案', NPC_IDS.every(n => PH.every(p => {
    const seen = new Set(), todo = ['hub'];
    while (todo.length){
      const id = todo.pop(); if (seen.has(id)) continue; seen.add(id);
      const v = view(n, id, 'none', p); if (!has(v.t)) return false;
      for (const c of v.ch){ if (!has(c.l)) return false; if (c.go) todo.push(c.go); }
    }
    return true;
  })));
  ok('[dialogue] 四人開場句各時段互不相同', NPC_IDS.every(n => new Set(PH.map(p => view(n, 'hub', 'none', p).t)).size === 4));
  ok('[dialogue] 裴妮的燈只在正照答，其餘時段各自岔開', view('penny', 'lamp', 'none', 'direct_noon').t === 'dialogue.penny.t.lamp'
    && PH.filter(p => p !== 'direct_noon').every(p => { const t = view('penny', 'lamp', 'none', p).t; return t !== 'dialogue.penny.t.lamp' && has(t); }));
  ok('[dialogue] 話題「燈」每個時段都在選單裡（岔開，不是消失）', PH.every(p => view('penny', 'hub', 'none', p).ch.some(c => c.go === 'lamp')));
  ok('[dialogue] 沒給時段時行為不變', view('penny', 'lamp', 'none').t === 'dialogue.penny.t.lamp' && view('vela', 'hub', 'none').t === 'dialogue.vela.hub');
  ok('[dialogue] 其他三人的話題不受時段影響', ['vela', 'oren', 'marrie'].every(n => PH.every(p => view(n, 'colour', 'none', p).t === view(n, 'colour', 'none').t)));
  const mq = p => view('marrie', 'q_none', 'none', p);
  ok('[dialogue] 試片只在長昏（後）能接，其他時段岔開且有文案', mq('long_dusk_second').ch.some(c => c.act === 'quest:accept')
    && PH.filter(p => p !== 'long_dusk_second').every(p => !mq(p).ch.some(c => c.act) && has(mq(p).t) && mq(p).t.endsWith(p)));
  ok('[dialogue] 試片的選項每個時段都在選單裡；交付不受時段限制', PH.every(p => view('marrie', 'hub', 'none', p).ch.some(c => c.go === 'q_none')
    && view('marrie', 'q_verified', 'verified', p).ch.every(c => c.act === 'quest:turnin')) && mq().ch.some(c => c.act === 'quest:accept'));
  const b = FALLBACK.phases[0].min;   // first boundary: the phase flips on one exact minute, never twice
  ok('[dialogue] 時段邊界是單點切換（無遲滯、不來回）', phaseAt(FALLBACK, b - 0.01).phase === PH[0] && phaseAt(FALLBACK, b).phase === PH[1] && phaseAt(FALLBACK, b + 0.01).phase === PH[1]);
}
