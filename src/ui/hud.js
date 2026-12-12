// In-race HUD: position, lap, timer, minimap, speedometer, touch controls.
import { LAPS } from '../game/race.js';

const ICON = {
  left: '<svg viewBox="0 0 24 24"><path d="M15.5 4 7 12l8.5 8z"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M8.5 4 17 12l-8.5 8z"/></svg>',
  gas: '<svg viewBox="0 0 24 24"><path d="M12 3 4 13h5v8h6v-8h5z"/></svg>',
  brake: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
};
export const fmt = (t) => {
  if (!isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
};
const ord = (n) => (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

export class Hud {
  constructor(root, input, { onPause, onCamera, tilt }) {
    this.root = root;
    this.input = input;
    this.onPause = onPause;
    this.onCamera = onCamera;
    this.tilt = tilt;
  }
  setup(race) {
    const el = document.createElement('div');
    el.className = 'hud';
    el.innerHTML = `
      <div class="hud-tl">
        <div class="hud-box"><div class="k">POS</div><div class="v" data-pos>-<small>/6</small></div></div>
        <div class="hud-box"><div class="k">LAP</div><div class="v" data-lap>1<small>/${LAPS}</small></div></div>
        <div class="hud-box"><div class="k">TIME</div><div class="v" data-time>0:00.00</div></div>
      </div>
      <div class="hud-tr">
        <button class="cam-btn" data-cam aria-label="Camera">🎥</button>
        <button class="pause-btn" data-pause aria-label="Pause">II</button>
        <canvas class="minimap" data-map width="300" height="300"></canvas>
      </div>
      <div class="speedo"><canvas data-speedo width="340" height="208"></canvas></div>
      ${this.tilt ? '<div class="tilt-hint">TILT TO STEER</div>' : `<div class="ctl left">
        <button class="pad" data-k="left">${ICON.left}</button>
        <button class="pad" data-k="right">${ICON.right}</button>
      </div>`}
      <div class="ctl right">
        <button class="pad brake" data-k="brake">${ICON.brake}</button>
        <div class="right-col">
          <button class="pad nitro" data-k="nitro"><canvas class="ring" data-ring width="140" height="140"></canvas>NOS</button>
          <button class="pad gas" data-k="gas">${ICON.gas}</button>
        </div>
      </div>
      <div data-toast></div>`;
    this.root.appendChild(el);
    this.el = el;
    for (const b of el.querySelectorAll('[data-k]')) this.input.bindPad(b, b.dataset.k);
    el.querySelector('[data-pause]').addEventListener('click', () => this.onPause());
    el.querySelector('[data-cam]').addEventListener('click', () => this.onCamera());
    this.posEl = el.querySelector('[data-pos]');
    this.lapEl = el.querySelector('[data-lap]');
    this.timeEl = el.querySelector('[data-time]');
    this.toastEl = el.querySelector('[data-toast]');
    this.map = el.querySelector('[data-map]').getContext('2d');
    this.speedo = el.querySelector('[data-speedo]').getContext('2d');
    this.ring = el.querySelector('[data-ring]').getContext('2d');
    // precompute minimap path
    const S = race.track.S;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const s of S) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z); }
    const sc = 250 / Math.max(maxX - minX, maxZ - minZ);
    const ox = 150 - ((minX + maxX) / 2) * sc, oz = 150 - ((minZ + maxZ) / 2) * sc;
    // screen mapping so that "up" on the minimap ≈ the direction you start driving
    this.mm = (x, z) => [ox + x * sc, oz + z * sc];
    const path = new Path2D();
    S.forEach((s, i) => { const [a, b] = this.mm(s.x, s.z); if (i === 0) path.moveTo(a, b); else path.lineTo(a, b); });
    path.closePath();
    this.path = path;
    this.lastPos = 0;
  }
  toast(text, cls = '') {
    const d = document.createElement('div');
    d.className = `toast pop ${cls}`;
    d.textContent = text;
    this.toastEl.innerHTML = '';
    this.toastEl.appendChild(d);
    clearTimeout(this._tt);
    this._tt = setTimeout(() => { d.remove(); }, cls === 'small' ? 1400 : 900);
  }
  update(race) {
    const pl = race.player;
    const order = race.standings();
    const pos = order.indexOf(pl) + 1;
    if (pos !== this.lastPos) { this.posEl.innerHTML = `${pos}<small>${ord(pos)} /6</small>`; this.lastPos = pos; }
    const lap = Math.min(LAPS, Math.max(1, pl.lap + 1));
    this.lapEl.innerHTML = `${lap}<small>/${LAPS}</small>`;
    this.timeEl.textContent = fmt(race.raceTime);
    // minimap
    const g = this.map;
    g.clearRect(0, 0, 300, 300);
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 16; g.stroke(this.path);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 5; g.stroke(this.path);
    const s0 = race.track.S[0];
    const [sx, sy] = this.mm(s0.x, s0.z);
    g.fillStyle = '#fff'; g.fillRect(sx - 6, sy - 6, 12, 12);
    for (const c of race.cars) {
      const [x, y] = this.mm(c.x, c.z);
      g.beginPath(); g.arc(x, y, c.isPlayer ? 10 : 7, 0, Math.PI * 2);
      g.fillStyle = c.isPlayer ? '#ff5a1f' : '#9ec5ff';
      g.fill();
      if (c.isPlayer) { g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
    }
    // speedometer
    const sp = Math.abs(pl.v) * 3.6;
    const top = pl.p.top * 1.12;
    const k = this.speedo;
    k.clearRect(0, 0, 340, 208);
    const cx = 170, cy = 180, r = 150, a0 = Math.PI * 1.08, a1 = Math.PI * 1.92;
    k.lineCap = 'round';
    k.lineWidth = 14; k.strokeStyle = 'rgba(255,255,255,0.12)';
    k.beginPath(); k.arc(cx, cy, r, a0, a1); k.stroke();
    const f = Math.min(1, sp / top);
    const grd = k.createLinearGradient(20, 0, 320, 0);
    grd.addColorStop(0, '#ffb11f'); grd.addColorStop(1, pl.boosting ? '#3fa3ff' : '#ff2d55');
    k.strokeStyle = grd;
    k.beginPath(); k.arc(cx, cy, r, a0, a0 + (a1 - a0) * f); k.stroke();
    k.fillStyle = '#fff'; k.textAlign = 'center';
    k.font = 'italic 900 78px -apple-system, Helvetica, Arial';
    k.shadowColor = 'rgba(0,0,0,0.6)'; k.shadowBlur = 12;
    k.fillText(String(Math.round(sp)), cx, cy - 22);
    k.shadowBlur = 0;
    k.font = '800 20px -apple-system, Helvetica, Arial'; k.fillStyle = 'rgba(255,255,255,0.7)';
    k.fillText('KM/H', cx, cy + 6);
    // nitro ring on button
    const q = this.ring;
    q.clearRect(0, 0, 140, 140);
    q.lineWidth = 9; q.strokeStyle = 'rgba(255,255,255,0.15)';
    q.beginPath(); q.arc(70, 70, 62, 0, Math.PI * 2); q.stroke();
    q.strokeStyle = pl.nitro > 0.98 ? '#7fd0ff' : '#3fa3ff'; q.lineCap = 'round';
    q.beginPath(); q.arc(70, 70, 62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pl.nitro); q.stroke();
  }
  dispose() { if (this.el) this.el.remove(); this.input.reset(); }
}
