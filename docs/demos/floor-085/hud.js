// 小地圖、全層地圖、節點發現與傳送、搖桿
import { FLOOR, NODES, LAKE, RIDGE, ROUTE, rng, inDisc, signedDist } from './data.js';
import { HudLayout } from './hud-layout.js';

const SCALE = 0.5; // px / m
const SIZE = Math.ceil(FLOOR.radius * 2 * SCALE) + 20;
const toPx = (x, y) => [SIZE / 2 + (x - FLOOR.center.x) * SCALE, SIZE / 2 - (y - FLOOR.center.y) * SCALE];

export function paintFloorMap() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  g.fillStyle = '#d7e2c4';
  g.beginPath(); g.arc(SIZE / 2, SIZE / 2, FLOOR.radius * SCALE, 0, 7); g.fill();
  const r = rng(5);
  g.fillStyle = 'rgba(70,120,70,.35)';
  for (let i = 0; i < 2600; i++) {
    const x = FLOOR.center.x + (r() - 0.5) * 1800, y = FLOOR.center.y + (r() - 0.5) * 1800;
    if (!inDisc(x, y, 15) || signedDist(x, y, LAKE) < 6 || signedDist(x, y, RIDGE) < 4) continue;
    const [px, py] = toPx(x, y);
    g.beginPath(); g.moveTo(px, py - 4); g.lineTo(px - 3, py + 2); g.lineTo(px + 3, py + 2); g.fill();
  }
  const poly = (pts, fill, stroke) => {
    g.beginPath(); pts.forEach((p, i) => { const [x, y] = toPx(p.x, p.y); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
    g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = 2; g.stroke();
  };
  poly(RIDGE, '#9aa69e', '#6f7b74');
  poly(LAKE, '#74b9bd', '#2f6a74');
  g.lineJoin = 'round';
  for (const [col, w] of [['#fffdf0', 7], ['#a43d22', 3]]) {
    g.strokeStyle = col; g.lineWidth = w; g.beginPath();
    ROUTE.forEach((p, i) => { const [x, y] = toPx(p.x, p.y); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  }
  g.strokeStyle = '#1e3a34'; g.lineWidth = 3;
  g.beginPath(); g.arc(SIZE / 2, SIZE / 2, FLOOR.radius * SCALE, 0, 7); g.stroke();
  return c;
}

const KEY = 'f085.discovered';
export function loadDiscovered() {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) || '["nidrat"]')); } catch { return new Set(['nidrat']); }
}
export function saveDiscovered(set) { try { localStorage.setItem(KEY, JSON.stringify([...set])); } catch {} }

export class Hud {
  constructor({ onTravel }) {
    this.base = paintFloorMap();
    this.mini = document.getElementById('minimapCanvas');
    this.mg = this.mini.getContext('2d');
    this.big = document.getElementById('bigmap');
    this.overlay = document.getElementById('mapview');
    this.list = document.getElementById('travel');
    this.zone = document.getElementById('zone');
    this.coords = document.getElementById('coords');
    this.toast = document.getElementById('toast');
    this.discovered = loadDiscovered();
    this.onTravel = onTravel;
    this.lastZone = null;
    this.layout = new HudLayout();
    document.getElementById('mapbtn').onclick = () => this.toggleMap();
    document.getElementById('closemap').onclick = () => this.toggleMap(false);
    this.mini.onclick = () => this.toggleMap(true);
  }
  discover(id) {
    if (this.discovered.has(id)) return false;
    this.discovered.add(id); saveDiscovered(this.discovered);
    const n = NODES.find((m) => m.id === id);
    this.flash(`發現　${n.n}．${n.name}`);
    return true;
  }
  flash(text) {
    this.toast.textContent = text; this.toast.classList.add('on');
    this.layout.update(true);
    clearTimeout(this.tt); this.tt = setTimeout(() => this.toast.classList.remove('on'), 2600);
  }
  get open() { return this.overlay.classList.contains('on'); }
  toggleMap(force) {
    const on = force ?? !this.open;
    this.overlay.classList.toggle('on', on);
    if (on) this.drawBig();
  }
  drawBig() {
    const c = this.big, g = c.getContext('2d');
    c.width = c.height = SIZE;
    g.drawImage(this.base, 0, 0);
    g.font = 'bold 15px system-ui, sans-serif';
    for (const n of NODES) {
      const [x, y] = toPx(n.x, n.y), known = this.discovered.has(n.id);
      g.fillStyle = known ? (n.n === 9 ? '#7a1f3d' : '#a43d22') : '#8a8a84';
      g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n.n, x, y + 1);
      g.textAlign = 'left'; g.fillStyle = 'rgba(250,246,232,.92)';
      const label = known ? n.short : '？？？';
      const w = g.measureText(label).width + 10;
      g.fillRect(x + 16, y - 11, w, 22);
      g.fillStyle = '#1e3a34'; g.fillText(label, x + 21, y + 1);
    }
    if (this.player) {
      const [x, y] = toPx(this.player.x, this.player.y);
      g.fillStyle = '#1aa0ff'; g.strokeStyle = '#fff'; g.lineWidth = 3;
      g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.stroke();
    }
    this.list.innerHTML = '';
    for (const n of NODES) {
      const b = document.createElement('button');
      const known = this.discovered.has(n.id);
      b.textContent = `${n.n}　${known ? n.name : '尚未發現'}`;
      b.disabled = !known;
      b.dataset.node = n.id;
      b.onclick = () => { this.toggleMap(false); this.onTravel(n); };
      this.list.appendChild(b);
    }
  }
  update(p, yaw, zoneNode, inZone) {
    this.layout.update();
    this.player = p;
    const g = this.mg, S = this.mini.width, half = S / 2, span = 340 * SCALE; // 顯示約 340 m 寬
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(half, half, half - 2, 0, 7); g.clip();
    g.fillStyle = '#c7d3b4'; g.fillRect(0, 0, S, S);
    const [px, py] = toPx(p.x, p.y);
    g.drawImage(this.base, px - span / 2, py - span / 2, span, span, 0, 0, S, S);
    const k = S / span;
    for (const n of NODES) {
      const [x, y] = toPx(n.x, n.y), dx = (x - px) * k + half, dy = (y - py) * k + half;
      if (Math.hypot(dx - half, dy - half) > half - 8) continue;
      g.fillStyle = this.discovered.has(n.id) ? '#a43d22' : '#8a8a84';
      g.beginPath(); g.arc(dx, dy, 7, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 9px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n.n, dx, dy + 1);
    }
    for (const q of (typeof this.pois === 'function' ? this.pois() : this.pois) || []) { // R25：重要 NPC 與設施；與第 24 層同款的小圓標＋單字
      const [x, y] = toPx(q.x, q.y), dx = (x - px) * k + half, dy = (y - py) * k + half;
      if (Math.hypot(dx - half, dy - half) > half - 8) continue;
      g.beginPath(); g.arc(dx, dy, 9, 0, 7); g.fillStyle = q.color; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0b2530'; g.stroke();
      g.font = 'bold 11px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(11,37,48,.85)'; g.strokeText(q.ch, dx, dy + 1); g.fillStyle = '#fff'; g.fillText(q.ch, dx, dy + 1);
    }
    g.translate(half, half); g.rotate(yaw);
    g.fillStyle = '#1aa0ff'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3; g.beginPath(); g.arc(half, half, half - 2, 0, 7); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 11px system-ui'; g.textAlign = 'center'; g.fillText('N', half, 12);
    const label = inZone ? `${zoneNode.n}．${zoneNode.name}` : `${zoneNode.short} 附近`;
    if (label !== this.lastZone) { this.zone.textContent = label; this.lastZone = label; }
    this.coords.textContent = `X ${p.x.toFixed(0)}　Y ${p.y.toFixed(0)}`;
  }
}

// 觸控搖桿
export function joystick(el, knob) {
  const st = { x: 0, y: 0, id: null };
  const rect = () => el.getBoundingClientRect();
  const move = (e) => {
    const r = rect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
    let dx = (e.clientX - cx) / R, dy = (e.clientY - cy) / R; const L = Math.hypot(dx, dy);
    if (L > 1) { dx /= L; dy /= L; }
    st.x = dx; st.y = dy; knob.style.transform = `translate(${dx * R * 0.6}px, ${dy * R * 0.6}px)`;
  };
  el.addEventListener('pointerdown', (e) => { st.id = e.pointerId; el.setPointerCapture(e.pointerId); move(e); e.stopPropagation(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === st.id) move(e); });
  const end = (e) => { if (e.pointerId !== st.id) return; st.id = null; st.x = st.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  return st;
}
