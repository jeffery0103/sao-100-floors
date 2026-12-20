// 主程式的最上層介面：啟動畫面、系統選單、轉移門（試驗用）、錯誤畫面與提示。
// 雛形先自己畫；之後可換成共用系統選單 aincrad-ui 的 createMenu。

const $ = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  for (const k of kids) el.append(k);
  return el;
};

export function createShellUi({ root }) {
  const splash = $('div', { class: 'shell-splash', role: 'status' }, $('div', { class: 'ring' }), $('p', { class: 'msg' }, '主程式啟動中…'));
  const menu = $('div', { class: 'shell-menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': '系統選單', hidden: '' });
  const toast = $('div', { class: 'shell-toast', 'aria-live': 'polite' });
  const menuBtn = $('button', { class: 'shell-menu-btn', type: 'button', 'aria-label': '系統選單' }, '☰');
  root.append(splash, menu, toast, menuBtn);

  let toastTimer = 0;
  let menuOpen = false;
  let handlers = {};

  const showToast = (text, ms = 2200) => {
    toast.textContent = text;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('on'), ms);
  };

  function renderMenu(state) {
    menu.replaceChildren(
      $('h2', {}, '系統選單'),
      $('p', { class: 'sub' }, `目前：${state.where}　遊戲不暫停`),
      $('button', { type: 'button', class: 'primary', on: { click: () => handlers.onResume?.() } }, '返回遊戲'),
      ...(state.destinations.length ? [
        $('h3', {}, '轉移門（試驗用，只在開發旗標下出現）'),
        $('div', { class: 'dest' }, ...state.destinations.map((d) =>
          $('button', { type: 'button', ...(d.current ? { disabled: '' } : {}), on: { click: () => handlers.onTravel?.(d) } }, d.title))),
      ] : []),
      $('h3', {}, 'Esc 規則（對照試驗）'),
      $('div', { class: 'dest' },
        ...[['rfc0004', 'RFC-0004：Esc 只解鎖'], ['menu-once', '試驗：失鎖開一次選單']].map(([id, label]) =>
          $('button', { type: 'button', class: state.escMode === id ? 'on' : '', on: { click: () => handlers.onEscMode?.(id) } }, label))),
      $('h3', {}, '其他'),
      $('div', { class: 'dest' },
        $('a', { href: state.legacyUrl, target: '_blank', rel: 'noopener' }, '用原本的單層網址開啟'),
        $('span', { class: 'note' }, state.saveNote)),
    );
  }

  menuBtn.addEventListener('click', () => (menuOpen ? handlers.onResume?.() : handlers.onMenu?.('button')));

  return {
    setHandlers(h) { handlers = h; },
    splash(text) { splash.hidden = false; splash.querySelector('.msg').textContent = text; },
    hideSplash() { splash.hidden = true; },
    error(text, actions = []) {
      splash.hidden = false;
      splash.querySelector('.msg').replaceChildren(
        $('span', {}, text),
        ...actions.map(([label, fn]) => $('button', { type: 'button', on: { click: fn } }, label)));
      splash.querySelector('.ring').hidden = true;
    },
    clearError() { splash.querySelector('.ring').hidden = false; },
    openMenu(state) { renderMenu(state); menu.hidden = false; menuOpen = true; menu.querySelector('.primary')?.focus(); },
    closeMenu() { menu.hidden = true; menuOpen = false; },
    get menuOpen() { return menuOpen; },
    toast: showToast,
  };
}
