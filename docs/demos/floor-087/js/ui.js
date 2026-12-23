// 雙語介面：開始畫面、提示、對話、地點與設定對話框。
// MIT. ai_assisted: true, human_reviewed: false
import { PLACES, VIEWS } from './places.js';

const $ = (s, r = document) => r.querySelector(s);
const TEXT = {
  zh: {
    title: '銀蝕大地與\n摺鋼聖殿', tag: 'SAO 100 Floors・第 87 層・場景展示（機制原型）', doc: '第 87 層：銀蝕大地與摺鋼聖殿・場景展示（機制原型）',
    lead: '從銀棲鎮的轉移門出發，走過石橋與銀蝕平原，到摺鋼聖殿門前，再繞到後方的無垢之庭。其他地點隔著斷谷，從地點選單前往。',
    loading: '載入場景', enter: '進入第 87 層', back: '返回百層', places: '前往地點', settings: '設定', close: '關閉', frames: '概念構圖', next: '按 E 繼續', nextTouch: '點一下繼續',
    resume: '點擊畫面繼續', resumeSub: '滑鼠控制視角，Esc 釋放', tJump: '跳', tRun: '疾跑', use: '查看', talk: '交談', leaveView: '回到原地',
    legal: 'AI 協作，場景文字經層主審閱。非官方、非營利同人作品，《刀劍神域》原作版權歸川原礫／KADOKAWA／SAO Project 所有。內容 CC BY-SA 4.0，程式碼 MIT。',
    credits: '場景與程式：第 87 層 @momo4091，由 AI（Claude）協助製作。轉移門、任務佈告欄、鐵匠、鎮民、桐人模型、闡釋者佩劍、音效與背景音樂：SAO 100 Floors 貢獻者，CC BY-SA 4.0（creativecommons.org/licenses/by-sa/4.0），檔案未修改。跑步動作源自 CMU Graphics Lab Motion Capture Database（mocap.cs.cmu.edu，NSF EIA-0196217）。石材、屋瓦、木材貼圖：Poly Haven，CC0。',
    quality: '畫質', auto: '自動', high: '高', medium: '中', low: '低', qualityNote: '更換後重新載入頁面', look: '視角靈敏度', invert: '上下反轉', fov: '視野角度', sfx: '音效音量', music: '音樂音量', mute: '靜音', bob: '行走晃動', quiet: '減少動態效果', view: '人稱', first: '第一人稱', third: '第三人稱', lang: '語言', on: '開', off: '關',
    fail: '場景載入失敗。請重新整理頁面；如果仍然失敗，請換用支援 WebGL2 的瀏覽器。', lost: '顯示卡連線中斷，請重新整理頁面。', avatar: '第三人稱模型載入失敗，維持第一人稱。', avatarLoading: '正在載入第三人稱模型…',
    how: [['WASD', '移動（預設跑步）'], ['Shift', '疾跑'], ['Q', '慢走'], ['空白鍵', '跳躍'], ['滑鼠', '轉動視角'], ['E', '查看、交談'], ['M', '前往其他地點'], ['V', '切換第一／第三人稱']],
    howTouch: [['畫面左側', '拖曳移動，輕推慢走'], ['畫面右側', '拖曳轉動視角'], ['按鈕', '跳躍、疾跑、查看']]
  },
  en: {
    title: 'Silver Erosion &\nThe Folded Sanctum', tag: 'SAO 100 Floors · Floor 87 · Scene showcase (Prototype)', doc: 'Floor 87: Silver Erosion & The Folded Sanctum · Scene showcase (Prototype)',
    lead: 'Start at the Teleport Gate in Silver Roost, cross the viaduct and the silver plain, reach the sanctum door, then circle round to the Immaculate Court. The other places lie across the canyons: reach them from the Places menu.',
    loading: 'Loading the floor', enter: 'Enter Floor 87', back: 'All floors', places: 'Places', settings: 'Settings', close: 'Close', frames: 'Concept framings', next: 'Press E to continue', nextTouch: 'Tap to continue',
    resume: 'Click to continue', resumeSub: 'The mouse turns the view. Esc releases it.', tJump: 'Jump', tRun: 'Sprint', use: 'Look at', talk: 'Talk', leaveView: 'Back to where I was',
    legal: 'AI-assisted; scene texts reviewed by the floor keeper. Unofficial, non-commercial fan work. Sword Art Online belongs to Reki Kawahara / KADOKAWA / SAO Project. Content CC BY-SA 4.0, code MIT.',
    credits: 'Scene and code: Floor 87, @momo4091, made with AI (Claude). Teleport gate, quest board, blacksmith, townsfolk, Kirito model, Elucidator sword, sound effects and music: SAO 100 Floors contributors, CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0), files unmodified. Run motion based on the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, NSF EIA-0196217). Stone, roof tile and wood textures: Poly Haven, CC0.',
    quality: 'Quality', auto: 'Auto', high: 'High', medium: 'Medium', low: 'Low', qualityNote: 'Reloads the page', look: 'Look speed', invert: 'Invert vertical', fov: 'Field of view', sfx: 'Effects volume', music: 'Music volume', mute: 'Mute', bob: 'Head bob', quiet: 'Reduce motion', view: 'Camera', first: 'First person', third: 'Third person', lang: 'Language', on: 'On', off: 'Off',
    fail: 'The scene could not load. Reload the page; if it still fails, use a browser with WebGL2.', lost: 'The graphics device was lost. Please reload the page.', avatar: 'The third-person model could not load. Staying in first person.', avatarLoading: 'Loading the third-person model…',
    how: [['WASD', 'Move (runs by default)'], ['Shift', 'Sprint'], ['Q', 'Walk slowly'], ['Space', 'Jump'], ['Mouse', 'Look around'], ['E', 'Look at, talk'], ['M', 'Go to another place'], ['V', 'First / third person']],
    howTouch: [['Left side', 'Drag to move; push lightly to walk'], ['Right side', 'Drag to look around'], ['Buttons', 'Jump, sprint, look at']]
  }
};
const KEY = 'floor-087:settings';
export const DEFAULTS = { lang: 'zh', quality: 'auto', look: 100, invert: false, fov: 68, sfx: 80, music: 45, mute: false, bob: true, quiet: false };
export function loadPrefs(params) {
  let p = { ...DEFAULTS };
  try { p = { ...p, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* 無痕模式或資料損壞時用預設值 */ }
  const n = (k, a, b) => { p[k] = Number.isFinite(+p[k]) ? Math.min(b, Math.max(a, +p[k])) : DEFAULTS[k]; };
  n('look', 20, 250); n('fov', 50, 95); n('sfx', 0, 100); n('music', 0, 100);
  if (!['auto', 'high', 'medium', 'low'].includes(p.quality)) p.quality = 'auto';
  const l = params.get('lang');
  p.lang = l === 'en' || l === 'zh' ? l : p.lang === 'en' ? 'en' : 'zh';
  return p;
}
const save = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* 無法儲存時只影響本次 */ } };

export function createUi({ prefs, coarse, signal, onPlace, onView, onChange, onOpen, onClose }) {
  const t = (k) => TEXT[prefs.lang][k] ?? k, L = (o) => o[prefs.lang];
  const start = $('#start'), enter = $('#enter'), use = $('#use'), talk = $('#talk'), keys = $('#keys'), zone = $('#zone'), set = $('#set');
  const dlg = { places: $('#dlg-places'), settings: $('#dlg-settings') };
  let loaded = false, lastZone = null, lastUse = null, third = false, back = null, failed = null, noteT = 0;
  const el = (tag, text, attr = {}) => { const e = document.createElement(tag); if (text != null) e.textContent = text; for (const k in attr) e.setAttribute(k, attr[k]); return e; };

  function settings() {
    set.replaceChildren();
    const row = (label, note, ...ctl) => { const r = el('div', null, { class: 'row' }), h = el('div', label); if (note) h.append(el('small', note)); r.append(h, ...ctl); set.append(r); };
    const seg = (k, opts, cur, fn) => { const s = el('div', null, { class: 'seg', role: 'group' }); for (const [v, l] of opts) { const x = el('button', l, { type: 'button', 'aria-pressed': String(cur === v) }); x.onclick = () => { fn(v); settings(); }; s.append(x); } return s; };
    const put = (k, v) => { prefs[k] = v; save(prefs); onChange(k, v); };
    const range = (k, a, z, unit) => { const w = el('div', null, { class: 'rng' }), i = el('input', null, { type: 'range', min: a, max: z, value: prefs[k], 'aria-label': t(k) }), o = el('output', prefs[k] + unit); i.oninput = () => { o.textContent = i.value + unit; put(k, i.valueAsNumber); }; w.append(i, o); return w; };
    const sw = (k) => { const x = el('button', t(prefs[k] ? 'on' : 'off'), { type: 'button', class: 'sw', role: 'switch', 'aria-checked': String(!!prefs[k]), 'aria-label': t(k) }); x.onclick = () => { put(k, !prefs[k]); x.setAttribute('aria-checked', String(prefs[k])); x.textContent = t(prefs[k] ? 'on' : 'off'); }; return x; };
    row(t('lang'), null, seg('lang', [['zh', '中文'], ['en', 'English']], prefs.lang, (v) => { put('lang', v); relabel(); }));
    row(t('view'), null, seg('view', [[false, t('first')], [true, t('third')]], third, (v) => onChange('third', v)));
    row(t('quality'), t('qualityNote'), seg('quality', ['auto', 'high', 'medium', 'low'].map((q) => [q, t(q)]), prefs.quality, (v) => put('quality', v)));
    row(t('fov'), null, range('fov', 50, 95, '°'));
    row(t('look'), null, range('look', 20, 250, '%'));
    row(t('invert'), null, sw('invert'));
    row(t('sfx'), null, range('sfx', 0, 100, '%'));
    row(t('music'), null, range('music', 0, 100, '%'));
    row(t('mute'), null, sw('mute'));
    row(t('bob'), null, sw('bob'));
    row(t('quiet'), null, sw('quiet'));
  }

  function relabel() {
    document.documentElement.lang = prefs.lang === 'en' ? 'en' : 'zh-Hant';
    document.title = t('doc');
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t === 'next' && coarse ? 'nextTouch' : e.dataset.t); });
    document.querySelectorAll('[data-t-title]').forEach((e) => { e.title = t(e.dataset.tTitle); e.setAttribute('aria-label', t(e.dataset.tTitle)); });
    if (loaded) $('span', enter).textContent = t('enter');
    $('#lang').textContent = prefs.lang === 'en' ? '中文' : 'EN';
    $('#view').setAttribute('aria-label', t('doc'));
    const how = t(coarse ? 'howTouch' : 'how'), dl = $('#howto');
    dl.replaceChildren(...how.flatMap(([k, d]) => { const dt = el('dt'); coarse ? dt.append(k) : dt.append(el('kbd', k)); return [dt, el('dd', d)]; }));
    keys.replaceChildren(...how.slice(0, 7).map(([k, d]) => { const s = el('span'); s.append(el('kbd', k), d); return s; }));
    $('#place-list').replaceChildren(...PLACES.map((p) => { const li = el('li'), x = el('button', null, { type: 'button' }); x.append(el('b', L(p.name)), el('small', L(p.note))); x.onclick = () => { dlg.places.close(); onPlace(p); }; li.append(x); return li; }));
    $('#view-list').replaceChildren(...VIEWS.map((v) => { const x = el('button', L(v.name), { type: 'button' }); x.onclick = () => { dlg.places.close(); onView(v); }; return x; }));
    $('#credits').textContent = t('credits');
    settings();
    const z = lastZone, u = lastUse;
    lastZone = lastUse = null;
    if (z) api.zone(z);
    api.prompt(u);
    if (back) $('b', $('#resume')).textContent = t(back);
    if (failed) $('#err').textContent = t(failed);
  }

  const api = {
    t, L,
    progress(p) { enter.style.setProperty('--p', p.toFixed(3)); if (!loaded) $('span', enter).textContent = `${t('loading')} ${Math.round(p * 100)}%`; },
    ready(fn) { loaded = true; enter.disabled = false; $('span', enter).textContent = t('enter'); enter.addEventListener('click', fn, { signal, once: true }); enter.focus({ preventScroll: true }); },
    hideStart() { start.classList.add('gone'); setTimeout(() => { start.hidden = true; }, 750); document.body.classList.remove('loading'); },
    error(k) { const e = $('#err'); failed = k; e.hidden = false; e.textContent = t(k); start.hidden = false; start.classList.remove('gone'); enter.disabled = true; },
    zone(z) { if (z === lastZone) return; lastZone = z; $('b', zone).textContent = L(z); $('small', zone).textContent = prefs.lang === 'en' ? 'Floor 87' : '第 87 層'; },
    prompt(p) { const k = p ? `${p.verb}${p.name}` : null; if (k === lastUse?.k && lastUse) return; if (!p) { lastUse = null; use.hidden = true; return; } lastUse = { ...p, k }; use.hidden = false; $('span', use).textContent = `${L(p.verbs)}　${L(p.names)}`; },
    talk(name, text) { if (!text) { talk.hidden = true; return; } talk.hidden = false; $('small', talk).hidden = !name; $('b', talk).textContent = name; $('p', talk).textContent = text; },
    get talking() { return !talk.hidden; },
    /** view：構圖模式的按鈕文字鍵（leaveView 或 enter） */
    resume(on, view) { back = view ?? null; const r = $('#resume'); r.hidden = !on; $('b', r).textContent = t(view ?? 'resume'); $('small', r).hidden = !!view; r.style.top = view ? 'auto' : ''; r.style.bottom = view ? 'calc(var(--b) + 6px)' : ''; r.style.transform = view ? 'translateX(-50%)' : ''; },
    keysOff() { keys.classList.add('off'); },
    fade(on) { $('#fade').classList.toggle('on', on); },
    open(k) { if (dlg.places.open || dlg.settings.open) return; onOpen(); dlg[k].showModal(); dlg[k].scrollTop = 0; },
    get modal() { return dlg.places.open || dlg.settings.open; },
    third(v) { third = v; document.body.classList.toggle('third', v); settings(); },
    note(k, ms = 3500) { clearTimeout(noteT); this.talk('', t(k)); noteT = setTimeout(() => { if (!talk.hidden && $('b', talk).textContent === '') talk.hidden = true; }, ms); }
  };
  for (const d of Object.values(dlg)) {
    d.addEventListener('close', onClose, { signal });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }, { signal });
  }
  document.querySelectorAll('[data-act]').forEach((e) => e.addEventListener('click', () => api.open(e.dataset.act), { signal }));
  $('#lang').addEventListener('click', () => { prefs.lang = prefs.lang === 'en' ? 'zh' : 'en'; save(prefs); relabel(); if (!loaded) api.progress(+enter.style.getPropertyValue('--p') || 0); }, { signal });
  relabel();
  return api;
}
