// Whether the shared LINK START opening plays: on a first visit to a tab, not with ?nologin, and not in a test page that asks for none.
// The opening itself is docs/shared/link-start-login.js, imported by the page, not copied. No DOM here.
export const loginKey = 'floor-024.login';

export function shouldPlayLogin({search = '', storage = null, skip = false} = {}) {
  const params = new URLSearchParams(search);
  if (skip || params.has('nologin')) return false;
  if (params.has('login')) return true;
  try { return !storage?.getItem(loginKey); } catch { return true; }
}

export function markLoginPlayed(storage) {
  try { storage?.setItem(loginKey,'1'); } catch {}
}
