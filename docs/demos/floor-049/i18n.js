// Floor 049 i18n: zh-Hant / en key-value strings. Setting files (environment.yaml, boss.md ...) are NOT translated.
import core from './strings/core.js';
import dialogue from './strings/dialogue.js';
import quest from './strings/quest.js';
import boss from './strings/boss.js';
import hollow from './strings/hollow.js';
import audio from './strings/audio.js';

/** One file per owner; every key in strings/<ns>.js must start with "<ns>.". */
export const STRINGS = {core, dialogue, quest, boss, hollow, audio};
export const LANGS = ['zh', 'en'];
export const STORE_KEY = 'f049_lang';

const DICT = Object.fromEntries(LANGS.map(l => [l, Object.assign({}, ...Object.values(STRINGS).map(s => s[l]))]));
const listeners = [];

function pick(){
  try{ const v = localStorage.getItem(STORE_KEY); if (LANGS.includes(v)) return v; }catch(e){ /* storage blocked: fall through */ }
  return (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';
}
let lang = pick();

export const getLang = () => lang;
export const has = key => key in DICT[lang];

/** t("ns.key", {name: value}) fills {name}. A missing key returns the key itself so it is visible. */
export function t(key, params){
  const s = DICT[lang][key];
  if (s === undefined) return key;
  return s.replace(/\{(\w+)\}/g, (m, k) => params && k in params ? params[k] : m);
}

/** Fill every [data-i18n] (textContent) and [data-i18n-html] (trusted markup from strings/) under root. */
export function applyDom(root = document){
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  if (root === document){
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
    document.title = t('core.title');
    document.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('active', b.dataset.lang === lang));
  }
}

export function setLang(l){
  if (!LANGS.includes(l) || l === lang) return;
  lang = l;
  try{ localStorage.setItem(STORE_KEY, l); }catch(e){ /* storage blocked: choice lasts for this page only */ }
  applyDom();
  listeners.forEach(f => f(l));
}
export const onChange = f => listeners.push(f);

export function initLangToggle(){
  document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => setLang(b.dataset.lang));
}
