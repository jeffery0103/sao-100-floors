// 系統選單（FR-13，接入索引 S02）。外框用共用選單 createMenu，內容由上而下：繼續與重新開始、按鍵操作、五項設定（音量、靜音、減少閃爍、花瓣密度、語言）。
// 偏好存在 localStorage 的 f093.demo.prefs.v1；?dev=1 的檢查不寫入，避免污染玩家的設定。
import { createMenu, symbol, paintVolume } from '../../../shared/aincrad-ui/menu.js';
import { LANGS } from './i18n.mjs';

export const PREFS_KEY = 'f093.demo.prefs.v1';
export const DEFAULT_PREFS = { volume: 70, muted: false, reduceFlicker: 'auto', density: 'mid', lang: null };

// 只收認得的欄位與合理的值，其餘用預設
export function cleanPrefs(o) {
  const p = { ...DEFAULT_PREFS }; if (!o || typeof o !== 'object') return p;
  if (Number.isFinite(o.volume)) p.volume = Math.max(0, Math.min(100, o.volume));
  if (typeof o.muted === 'boolean') p.muted = o.muted;
  if (['auto', true, false].includes(o.reduceFlicker)) p.reduceFlicker = o.reduceFlicker;
  if (['low', 'mid', 'high'].includes(o.density)) p.density = o.density;
  if (typeof o.lang === 'string' && Object.hasOwn(LANGS, o.lang)) p.lang = o.lang;
  return p;
}
export function loadPrefs() {
  try { return { ...cleanPrefs(JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')), storage: true }; }
  catch { return { ...DEFAULT_PREFS, storage: false }; }
}
export function savePrefs(prefs, dev) {
  if (dev || !prefs.storage) return;
  const { storage, ...keep } = prefs;
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(keep)); } catch { prefs.storage = false; }
}

// canResume()：戰鬥進行中；canRestart()：已經開始過（標題畫面不能重來）；onRestart()：選單關閉後重新開始
// apply(key)：偏好改了之後呼叫，由 game.mjs 把它套到音訊、天空、花瓣與文字上
export function createSettings({ dialog, t, prefs, apply, skills, canResume, canRestart, onRestart, onOpen, onClose }) {
  const menu = createMenu(dialog, { settings: [t('menu.heading'), t('menu.headingEn')] }, '93');
  const choice = (key, list) => {
    const pos = Math.max(0, list.findIndex(([v]) => v === prefs[key]));
    return `<div class="ac-choice" role="group" aria-label="${t('settings.' + (key === 'reduceFlicker' ? 'flicker' : key === 'density' ? 'petals' : 'lang'))}" style="--choice:${pos};--choices:${list.length}">${list.map(([v, label]) => `<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${prefs[key] === v}">${label}</button>`).join('')}</div>`;
  };
  const KEYS = ['move', 'dodge', 'attack', 'guard', 'switch'];
  const keys = () => [...KEYS.map(k => [t('help.' + k), t('help.' + k + 'Keys')]),
    [t('help.skills'), Object.entries(skills).sort((a, b) => a[1].key - b[1].key).map(([id, k]) => `<span><kbd>${k.key}</kbd> ${t('skill.' + id)}</span>`).join(' ')], [t('help.other'), t('help.otherKeys')]];
  const actions = () => (canRestart() ? `<div class="sys-row">${canResume() ? `<button type="button" class="primary" data-action="resume">${t('menu.resume')}</button>` : ''}<button type="button" data-action="restart">${t('menu.restart')}</button></div>` : '');
  const html = () => `${actions()}<h3>${t('menu.keys')}</h3><table class="sys-keys"><tbody>${keys().map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody></table>
  <h3>${t('settings.heading')}</h3><section class="ac-settings" aria-label="${t('settings.heading')}">
    <div class="ac-audio"><button type="button" class="ac-line" role="switch" aria-checked="${!!prefs.muted}" data-set="muted">${symbol('muted')}${t('settings.mute')}<i class="ac-switch" aria-hidden="true"></i></button>
    <label class="ac-line">${symbol('effects')}${t('settings.volume')}<input type="range" aria-label="${t('settings.volume')}" min="0" max="100" value="${prefs.volume}" data-level="volume" style="--fill:${prefs.volume}%"><output>${prefs.volume}%</output></label></div>
    <div class="ac-line">${symbol('quiet')}${t('settings.flicker')}${choice('reduceFlicker', [['auto', t('settings.flickerAuto')], [true, t('settings.flickerOn')], [false, t('settings.flickerOff')]])}</div>
    <p class="hint">${t('settings.flickerHint')}</p>
    <div class="ac-line">${symbol('quality')}${t('settings.petals')}${choice('density', [['low', t('settings.petalsLow')], ['mid', t('settings.petalsMid')], ['high', t('settings.petalsHigh')]])}</div>
    <div class="ac-line">${symbol('help')}${t('settings.lang')}${choice('lang', Object.keys(LANGS).map(k => [k, k === 'en' ? 'English' : '繁體中文']))}</div>
    ${prefs.storage ? '' : `<p class="hint">${t('settings.noStorage')}</p>`}
  </section>`;
  const render = () => menu.render({ id: 'settings', heading: [t('menu.heading'), t('menu.headingEn')], html: html(), nav: false, animate: false });
  const parse = v => (v === 'true' ? true : v === 'false' ? false : v);
  dialog.addEventListener('click', e => {
    const b = e.target.closest('[data-set], [data-action]'); if (!b) return;
    const act = b.dataset.action;
    if (act === 'close' || act === 'resume') return dialog.close();
    if (act === 'restart') { if (dialog.open) { dialog.close(); onRestart(); } return; }
    const key = b.dataset.set; if (!key) return;
    prefs[key] = key === 'muted' ? !prefs.muted : parse(b.dataset.v);
    apply(key); render();
    dialog.querySelector(`[data-set="${key}"]${key === 'muted' ? '' : `[data-v="${b.dataset.v}"]`}`)?.focus();
  });
  dialog.addEventListener('input', e => { if (e.target.dataset.level !== 'volume') return; paintVolume(e.target); prefs.volume = Number(e.target.value); apply('volume', true); });
  dialog.addEventListener('change', e => { if (e.target.dataset.level === 'volume') apply('volume'); });
  dialog.addEventListener('close', () => onClose?.());
  return {
    get open() { return dialog.open; },
    show() { render(); onOpen?.(); dialog.showModal(); dialog.querySelector('[data-action=resume]')?.focus(); },
    close() { dialog.close(); },
  };
}
