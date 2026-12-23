// The SAO menu window as floor 24 uses it (part of S36): the shared window of docs/shared/aincrad-ui (round icons on the
// left, a white panel on the right) with stable ids, the icons of each tab, the close button, and panels a floor already
// has (a map, a skill book, a journal) hosted in the window while their tab is open. The pages themselves stay with the floor.
// Names come from `rail` and `floor` and are written with textContent; the icon is only a key of the shared symbols.
import { createMenu, symbol } from '../aincrad-ui/menu.js';

/**
 * @param {HTMLDialogElement} dialog
 * @param {object} config
 * @param {Array<[string,string,string,string]>} config.rail  [id, name, English name, icon] for each tab
 * @param {string} [config.floor]   shown in the footer, e.g. '24F'
 * @param {(event:object)=>void} config.send  receives {id:'ui.back'} from the close button
 * @param {(id:string)=>void} config.visit    a tab was clicked
 * @param {object} [config.hosts]   {home: hidden parking node, [tab]: node shown as that tab's page}
 */
export function createMenuFrame(dialog, {rail, floor = '', send, visit, hosts = {}}) {
  const sheet = createMenu(dialog,Object.fromEntries(rail.map(([id]) => [id,['','']])),'');
  const buttons = dialog.querySelector('nav').children, body = dialog.querySelector('#body-panel');
  body.id = 'menuBody';
  // The window opens with focus in the page, so Tab reaches its first control and not the rail.
  body.tabIndex = -1;
  body.setAttribute('autofocus','');
  body.style.outline = 'none';
  dialog.querySelector('footer').lastElementChild.before(floor);
  dialog.querySelector('#heading').id = 'menuTitle';
  dialog.setAttribute('aria-labelledby','menuTitle');
  dialog.querySelector('.back').id = 'menuBack';
  dialog.querySelector('[data-action=close]').id = 'menuClose';
  rail.forEach(([id,name,,icon],i) => {
    const art = document.createElement('template');
    art.innerHTML = symbol(icon);
    buttons[i].firstElementChild.replaceWith(art.content.firstElementChild);
    buttons[i].id = 'rail-'+id;
    buttons[i].setAttribute('aria-label',name);
    buttons[i].lastElementChild.textContent = name;
  });
  // A click on the rail goes to that page; the close button ends whatever panel is open.
  const onClick = e => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'close') send({id:'ui.back'});
    else if (rail.some(([id]) => id === action)) visit(action);
  };
  dialog.addEventListener('click',onClick);
  // Hosted panels are parked in hosts.home and mounted in the panel while their page is on.
  function mount(id) {
    for (const [name,host] of Object.entries(hosts)) if (name !== 'home') hosts.home?.append(host);
    if (hosts[id]) body.replaceChildren(hosts[id]);
  }
  let at = '';
  return {
    sheet, body,
    get at() { return at; },
    /** Shows tab `id` ('' for none). Returns true when the tab has just changed, so the floor redraws its page. */
    show(id) {
      if (!id) { at = ''; return false; }
      if (id === at) return false;
      at = id;
      mount('');
      sheet.render({id,heading:rail.find(r => r[0] === id).slice(1,3),html:'',info:''});
      mount(id);
      return true;
    },
    /** Parks the hosted panels again and empties the dialog. The dialog itself belongs to the floor. */
    dispose() {
      dialog.removeEventListener('click',onClick);
      mount('');
      at = '';
      dialog.replaceChildren();
      dialog.classList.remove('ac-menu','solo','changing');
      dialog.removeAttribute('aria-labelledby');
      delete dialog.dataset.page;
    }
  };
}
