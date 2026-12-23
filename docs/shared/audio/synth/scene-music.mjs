// 依場景切換合成樂譜：場景判斷（含防抖）與一次性短曲（勝利、失敗）。不碰 DOM、不依賴 three.js。
// 樓層自己決定「場景種類」與「種類對應哪首曲子」，本模組只負責何時切換。
import { createScorePlayer, secondsOf } from './score-player.mjs';

export const CHOOSER_DEFAULTS = Object.freeze({ engage: 0.5, calm: 4, linger: 3 });

/**
 * 場景判斷器。每幀以 `choose(state, dt)` 取得目前種類。
 * state：{ fighting, inTown, boss, duel, zone }；boss 為 0 或階段數字，duel 為布林。
 * - 戰鬥要持續 `engage` 秒才算（路過沉睡的怪不切曲），最後一隻怪離開後再維持 `calm` 秒。
 * - 離開城鎮後維持城鎮曲 `linger` 秒（反覆跨越城門不會重播）。
 * - zoneKinds 把樓層的區域名稱對到種類（例如 { harbor: 'harbor', 'main-town': 'town' }），其餘為 field。
 */
export function createSceneChooser({ engage = CHOOSER_DEFAULTS.engage, calm = CHOOSER_DEFAULTS.calm, linger = CHOOSER_DEFAULTS.linger, zoneKinds = {} } = {}) {
  let now = 'field', sinceFight = Infinity, held = 0, sinceTown = Infinity;
  return ({ fighting = false, inTown = false, zone = null, boss = 0, duel = false } = {}, dt = 0) => {
    const zoneKind = zone == null ? null : zoneKinds[zone] ?? null, town = inTown || zoneKind === 'town';
    sinceFight = fighting ? 0 : sinceFight + dt;
    held = fighting ? held + dt : 0;
    sinceTown = town ? 0 : sinceTown + dt;
    if (boss) now = 'boss' + boss;
    else if (duel) now = 'duel';
    else if ((fighting && (held >= engage || now === 'fight')) || (now === 'fight' && sinceFight < calm)) now = 'fight';
    else if (town || (now === 'town' && sinceTown < linger)) now = 'town';
    else now = zoneKind ?? 'field';
    return now;
  };
}

/**
 * 場景配樂：判斷器＋播放器＋一次性短曲。
 * @param {() => AudioContext|null} line
 * @param {Record<string, object>} scores 樂譜表，可陸續補上
 * @param {{ trackOf: (kind: string, state: object) => string, fades?: Record<string, number>, defaultFade?: number,
 *           chooser?: object, out?: (context: AudioContext) => AudioNode }} options
 */
export function createSceneMusic(line, scores, { trackOf, fades = {}, defaultFade = 2, chooser = {}, out } = {}) {
  if (typeof trackOf !== 'function') throw new TypeError('trackOf 必須是函式');
  const player = createScorePlayer(line, scores, { out }), choose = createSceneChooser(chooser);
  let started = false, cue = null, playing = null, kind = null;
  return {
    /** 使用者第一次操作後呼叫（瀏覽器在此之前不允許出聲）。 */
    start() { started = true; },
    /** 在 `after` 秒後插播不循環短曲 `id`，播完回到場景曲。 */
    cue(id, after = 0) {
      if (!scores[id]) return false;
      cue = { id, wait: after, left: secondsOf(scores[id]) + 1 };
      return true;
    },
    /** 每幀呼叫。回傳此刻應播放的曲目 id（未 start 或無 context 時仍會更新判斷）。 */
    update(state = {}, dt = 0) {
      kind = choose(state, dt);
      let next = trackOf(kind, state);
      if (cue) {
        if (cue.wait > 0) cue.wait -= dt;
        else { next = cue.id; if ((cue.left -= dt) <= 0) cue = null; }
      }
      if (started && line() && next !== playing && scores[next]) {
        player.play(next, { fade: fades[next] ?? defaultFade });
        playing = next;
      }
      player.update();
      return next;
    },
    get kind() { return kind; },
    get playing() { return playing; },
    stop(fade = 0.5) { player.stop(fade); playing = null; },
  };
}
