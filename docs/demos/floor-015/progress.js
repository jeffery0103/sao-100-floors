// AI-assisted. Keep dev progress in this tab across world / arena navigation.
export const SAVE_KEY = 'sao_save_state';
const DEV_KEY = 'floor-015:dev:progress';
export const devMode = new URLSearchParams(globalThis.location?.search).get('dev') === '1';

export function readProgress() {
  // A fresh trial can read the original snapshot, but never writes it back.
  if (devMode) return sessionStorage.getItem(DEV_KEY) ?? localStorage.getItem(SAVE_KEY);
  return localStorage.getItem(SAVE_KEY);
}

export function writeProgress(save) {
  const raw = JSON.stringify(save);
  if (devMode) sessionStorage.setItem(DEV_KEY, raw);
  else localStorage.setItem(SAVE_KEY, raw);
}

export function floorQuery(lang) {
  const params = new URLSearchParams();
  if (lang === 'en') params.set('lang', 'en');
  if (devMode) params.set('dev', '1');
  return params.size ? '?' + params : '';
}
