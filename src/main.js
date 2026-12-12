import './style.css';
import { CARS, CAR_BY_ID, PAINTS, RIMS, UPGRADES, perf, scores } from './data/cars.js';
import { DISTRICTS, DISTRICT_BY_ID, THEMES } from './data/districts.js';
import { load, save, carState } from './save.js';
import { createRenderer, pixelRatioFor, TIMES } from './render/env.js';
import { Showroom } from './render/showroom.js';
import { Race, LAPS } from './game/race.js';
import { Input } from './game/input.js';
import { Hud, fmt } from './ui/hud.js';
import { istanbulSVG } from './ui/istanbulMap.js';
import { unlockAudio, setSound } from './game/audio.js';

const S = load();
const ui = document.getElementById('ui');
const canvas = document.getElementById('gl');
const isPhone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && window.innerWidth < 1100);
const quality = () => (S.settings.quality === 'auto' ? (isPhone ? 'med' : 'high') : S.settings.quality);
let renderer = createRenderer(canvas, quality());
const showroom = new Showroom(renderer);
const input = new Input();
let race = null, hud = null, paused = false;
let screen = 'start';
setSound(S.settings.sound);

const $ = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const credits = () => `<span class="chip"><span class="coin"></span>${S.credits.toLocaleString('en-US')}</span>`;
const h = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clearUI = () => { ui.innerHTML = ''; };
document.addEventListener('pointerdown', () => unlockAudio(), { once: false, passive: true });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

function resize() {
  const w = window.innerWidth, hh = window.innerHeight;
  renderer.setPixelRatio(pixelRatioFor(quality()));
  renderer.setSize(w, hh, false);
  canvas.style.width = w + 'px'; canvas.style.height = hh + 'px';
  showroom.resize(w, hh);
  if (race) race.resize(w, hh);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));
resize();

function currentCarOpts(id) {
  const cs = carState(id);
  return { paint: cs.paint || undefined, rim: cs.rim || undefined, livery: cs.livery !== false };
}
function showSelectedCar(id = S.selected) { showroom.setCar(CAR_BY_ID[id], currentCarOpts(id)); }

// =============================================================== START
function startScreen() {
  screen = 'start';
  showroom.setMode('start');
  showSelectedCar();
  clearUI();
  const car = CAR_BY_ID[S.selected];
  const dist = DISTRICT_BY_ID[S.district];
  const standalone = window.navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  const el = $(`<div class="screen start fade-in">
    <div>
      <h1 class="logo">SHIFTY<br>RACE</h1>
      <div class="logo-sub">Istanbul Street Racing</div>
      <div class="speedline"></div>
    </div>
    <div class="start-menu">
      <button class="btn primary" data-a="quick">Race ${h(dist.name)} <span class="k">▶</span></button>
      <button class="btn" data-a="districts">Districts <span class="k">39</span></button>
      <button class="btn" data-a="garage">Garage <span class="k">${S.owned.length}/${CARS.length}</span></button>
      <button class="btn" data-a="settings">Settings <span class="k">⚙</span></button>
    </div>
    <div class="start-foot">
      ${credits()}
      <span class="chip">🚗 ${h(car.make)} ${h(car.model)}</span>
      <button class="btn small gift" data-a="fairy">🧚 Fairy GT</button>
      <button class="btn small gift" data-a="luna">🌙 Luna R</button>
      ${!standalone && isPhone ? '<button class="btn small" data-a="install">📲 Install app</button>' : ''}
    </div>
  </div>`);
  el.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'quick') startRace(S.district, S.time);
    if (a === 'districts') districtScreen();
    if (a === 'garage') garageScreen();
    if (a === 'settings') settingsDialog();
    if (a === 'fairy' || a === 'luna') { S.selected = a; save(); garageScreen(); }
    if (a === 'install') installDialog();
  });
  ui.appendChild(el);
}

function installDialog() {
  const o = $(`<div class="overlay fade-in"><div class="dialog panel">
    <h3>Install Shifty Race</h3>
    <p class="muted">Play full-screen from your home screen, even offline.</p>
    <div style="text-align:left;margin:14px auto;max-width:360px;line-height:1.7">
      1. Tap <b>Share</b> <span style="display:inline-block;border:1.5px solid #fff;border-radius:4px;padding:0 5px;font-size:12px">⇪</span> in Safari<br>
      2. Choose <b>Add to Home Screen</b><br>
      3. Open <b>Shifty Race</b> from your home screen
    </div>
    <div class="btns"><button class="btn primary" data-x>Got it</button></div>
  </div></div>`);
  o.querySelector('[data-x]').onclick = () => o.remove();
  ui.appendChild(o);
}

// =============================================================== DISTRICTS
function districtScreen() {
  screen = 'districts';
  clearUI();
  let sel = S.district;
  let time = S.time;
  const el = $(`<div class="screen districts fade-in">
    <div class="topbar">
      <div style="display:flex;align-items:center;gap:10px"><button class="back" data-a="back">‹</button><h2 class="title">Choose district</h2></div>
      ${credits()}
    </div>
    <div class="dist-body">
      <div class="panel mapwrap" data-map></div>
      <div class="panel dist-list" data-list></div>
    </div>
    <div class="panel dist-detail" data-detail></div>
  </div>`);
  const mapEl = el.querySelector('[data-map]');
  const listEl = el.querySelector('[data-list]');
  const detEl = el.querySelector('[data-detail]');
  const renderList = () => {
    const item = (d) => `<button class="dist-item ${d.id === sel ? 'sel' : ''}" data-id="${d.id}">
      <span class="sw" style="background:linear-gradient(135deg, ${d.hue}, ${THEMES[d.theme].ground})"></span>
      <span><div class="nm">${h(d.name)}${d.featured ? ' ⭐' : ''}</div><div class="lm">${h(d.lmName)}</div></span>
      <span class="bt">${S.best[d.id] ? fmt(S.best[d.id] / 1000) : ''}</span></button>`;
    listEl.innerHTML = `<div class="side-h">EUROPEAN SIDE · 25</div>${DISTRICTS.filter((d) => d.side === 'EU').map(item).join('')}
      <div class="side-h">ASIAN SIDE · 14</div>${DISTRICTS.filter((d) => d.side === 'AS').map(item).join('')}`;
  };
  const renderDetail = () => {
    const d = DISTRICT_BY_ID[sel];
    detEl.innerHTML = `<div class="info"><div class="nm">${h(d.name)}</div>
      <div class="meta">${h(THEMES[d.theme].label)} · ${h(d.lmName)} · ${h(d.road)} · ${LAPS} laps${S.best[d.id] ? ' · Best ' + fmt(S.best[d.id] / 1000) : ''}</div></div>
      <div class="seg" data-seg>${Object.entries(TIMES).map(([k, t]) => `<button data-t="${k}" class="${k === time ? 'on' : ''}">${t.label}</button>`).join('')}</div>
      <button class="btn primary" data-a="go">Race ▶</button>`;
  };
  const renderMap = () => { mapEl.innerHTML = istanbulSVG(sel, S.best); };
  const select = (id, scroll) => {
    sel = id; renderList(); renderDetail(); renderMap();
    if (scroll) listEl.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  };
  el.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'back') return startScreen();
    if (a === 'go') { S.district = sel; S.time = time; save(); return startRace(sel, time); }
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (t) { time = t; renderDetail(); return; }
    const dot = e.target.closest('.mapdot');
    if (dot) return select(dot.dataset.id, true);
    const it = e.target.closest('.dist-item');
    if (it) return select(it.dataset.id, false);
  });
  ui.appendChild(el);
  select(sel, true);
}

// =============================================================== GARAGE
function garageScreen() {
  screen = 'garage';
  showroom.setMode('garage');
  clearUI();
  let view = S.selected;
  let tab = 'stats';
  let upSel = 'engine';
  const el = $(`<div class="screen garage fade-in">
    <div class="topbar">
      <div style="display:flex;align-items:center;gap:10px"><button class="back" data-a="back">‹</button><h2 class="title">Garage</h2></div>
      <span data-credits>${credits()}</span>
    </div>
    <div class="panel car-list" data-list></div>
    <div class="stage-hint">Drag to rotate</div>
    <div class="panel side">
      <div class="tabs">
        <button data-tab="stats">Stats</button><button data-tab="paint">Paint</button><button data-tab="tune">Tune</button>
      </div>
      <div class="side-body" data-body></div>
    </div>
    <div class="garage-foot" data-foot></div>
  </div>`);
  const listEl = el.querySelector('[data-list]');
  const body = el.querySelector('[data-body]');
  const foot = el.querySelector('[data-foot]');
  const refreshCredits = () => { el.querySelector('[data-credits]').innerHTML = credits(); };
  const statBars = (car, up, preview) => {
    const now = perf(car, up), sc = scores(now);
    let nx = null, ns = null;
    if (preview) { nx = perf(car, preview); ns = scores(nx); }
    const row = (k, label, val, dval) => {
      const a = Math.max(2, sc[k]), b = ns ? Math.max(a, ns[k]) : a;
      return `<div class="stat"><div class="row"><span>${label}</span><span class="v">${val}${dval ? `<span class="d">${dval}</span>` : ''}</span></div>
        <div class="bar">${ns && b > a ? `<i class="gain" style="width:${b}%"></i>` : ''}<i style="width:${a}%"></i></div></div>`;
    };
    const d = (x, y, f, unit, inv) => (ns ? (Math.abs(y - x) > 1e-3 ? `${(inv ? x - y : y - x) > 0 ? '+' : ''}${f(inv ? x - y : y - x)}${unit}` : '') : '');
    return row('speed', 'Top speed', `${Math.round(now.top)} km/h`, nx && d(now.top, nx.top, (v) => Math.round(v), ' km/h'))
      + row('accel', '0–100 km/h', `${now.accel.toFixed(1)} s`, nx && nx.accel < now.accel - 1e-3 ? `−${(now.accel - nx.accel).toFixed(2)} s` : '')
      + row('handling', 'Handling', `${Math.round(sc.handling)}`, ns && Math.round(ns.handling - sc.handling) > 0 ? `+${Math.round(ns.handling - sc.handling)}` : '')
      + row('nitro', 'Nitro', `${Math.round(sc.nitro)}`, ns && Math.round(ns.nitro - sc.nitro) > 0 ? `+${Math.round(ns.nitro - sc.nitro)}` : '');
  };
  const renderList = () => {
    listEl.innerHTML = CARS.map((c) => {
      const own = S.owned.includes(c.id);
      return `<button class="car-item ${c.id === view ? 'sel' : ''}" data-car="${c.id}"><span class="mk">${h(c.make)}</span><span class="md">${h(c.model)}${c.gift ? ' 🎀' : ''}</span>
        <span class="pr ${own ? 'own' : ''}">${own ? (c.id === S.selected ? '● Driving' : 'Owned') : '◎ ' + c.price.toLocaleString('en-US')}</span></button>`;
    }).join('');
  };
  const renderBody = () => {
    const car = CAR_BY_ID[view], cs = carState(view), own = S.owned.includes(view);
    for (const b of el.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
    const head = `<div class="car-head"><div class="mk">${h(car.make)}</div><div class="md">${h(car.model)}</div><div class="tag">${h(car.tag)}</div></div>`;
    if (tab === 'stats') {
      body.innerHTML = head + statBars(car, cs.up) + `<div class="muted" style="font-size:11px;margin-top:8px">${car.ev ? '⚡ Electric · ' : ''}${car.L.toFixed(2)} m long · ${car.W.toFixed(2)} m wide</div>`;
    } else if (tab === 'paint') {
      const paint = cs.paint || car.color, rim = cs.rim || car.rim;
      body.innerHTML = head + `<div class="lbl">Body colour</div>
        <div class="swatches">${[car.color, ...PAINTS.filter((p) => p !== car.color)].slice(0, 12).map((p) => `<button data-paint="${p}" class="${p === paint ? 'on' : ''}" style="background:${p}"></button>`).join('')}</div>
        <div class="lbl">Wheels</div>
        <div class="swatches">${[car.rim, ...RIMS.filter((p) => p !== car.rim)].map((p) => `<button data-rim="${p}" class="${p === rim ? 'on' : ''}" style="background:${p}"></button>`).join('')}</div>
        ${car.livery ? `<div class="lbl">Livery</div><div class="seg" style="margin-top:8px"><button data-liv="1" class="${cs.livery !== false ? 'on' : ''}">${car.livery === 'fairy' ? 'Fairies' : 'Moon & wings'}</button><button data-liv="0" class="${cs.livery === false ? 'on' : ''}">Plain</button></div>` : ''}
        ${own ? '' : '<p class="muted" style="font-size:12px">Preview — buy the car to keep your colours.</p>'}`;
    } else {
      const u = UPGRADES.find((x) => x.id === upSel);
      const lvl = cs.up[upSel] || 0;
      const next = lvl < 5 ? { ...cs.up, [upSel]: lvl + 1 } : null;
      body.innerHTML = `<div class="up-detail"><div class="h">${u.icon} ${u.name} · Stage ${lvl}/5</div><div class="p">${u.desc}</div>
          ${statBars(car, cs.up, next)}
          ${!own ? '<p class="muted" style="font-size:12px;margin:6px 0 0">Buy this car to tune it.</p>' : lvl >= 5 ? '<p style="color:var(--good);font-weight:800;margin:6px 0 0">Maxed out ✓</p>' : `<button class="btn gold" style="width:100%;margin-top:6px" data-buyup ${S.credits < u.cost[lvl] ? 'disabled' : ''}>Install stage ${lvl + 1} · ◎ ${u.cost[lvl].toLocaleString('en-US')}</button>`}
        </div>` + UPGRADES.map((x) => {
        const l = cs.up[x.id] || 0;
        return `<button class="up-row ${x.id === upSel ? 'sel' : ''}" data-up="${x.id}"><span class="up-ico">${x.icon}</span>
          <span class="up-main"><div class="up-name">${x.name}</div><div class="pips">${[0, 1, 2, 3, 4].map((i) => `<b class="${i < l ? 'on' : ''}"></b>`).join('')}</div></span>
          <span class="up-cost">${l >= 5 ? 'MAX' : '◎ ' + x.cost[l].toLocaleString('en-US')}</span></button>`;
      }).join('');
    }
    const price = car.price;
    foot.innerHTML = own
      ? (view === S.selected ? '<button class="btn primary" data-a="race">Race ▶</button>' : '<button class="btn primary" data-a="select">Drive this car</button>')
      : `<button class="btn gold" data-a="buy" ${S.credits < price ? 'disabled' : ''}>Buy · ◎ ${price.toLocaleString('en-US')}</button>`;
  };
  const show = () => showroom.setCar(CAR_BY_ID[view], currentCarOpts(view));
  el.addEventListener('click', (e) => {
    const t = e.target;
    const a = t.closest('[data-a]')?.dataset.a;
    const cs = carState(view);
    if (a === 'back') { showSelectedCar(); return startScreen(); }
    if (a === 'select') { S.selected = view; save(); renderList(); renderBody(); return; }
    if (a === 'race') return startRace(S.district, S.time);
    if (a === 'buy') {
      const car = CAR_BY_ID[view];
      if (S.credits >= car.price) { S.credits -= car.price; S.owned.push(view); S.selected = view; save(); refreshCredits(); renderList(); renderBody(); }
      return;
    }
    const c = t.closest('[data-car]')?.dataset.car;
    if (c) { view = c; renderList(); renderBody(); show(); return; }
    const tb = t.closest('[data-tab]')?.dataset.tab;
    if (tb) { tab = tb; renderBody(); return; }
    const p = t.closest('[data-paint]')?.dataset.paint;
    if (p) { cs.paint = p === CAR_BY_ID[view].color ? null : p; if (S.owned.includes(view)) save(); renderBody(); show(); return; }
    const r = t.closest('[data-rim]')?.dataset.rim;
    if (r) { cs.rim = r === CAR_BY_ID[view].rim ? null : r; if (S.owned.includes(view)) save(); renderBody(); show(); return; }
    const lv = t.closest('[data-liv]')?.dataset.liv;
    if (lv) { cs.livery = lv === '1'; save(); renderBody(); show(); return; }
    const up = t.closest('[data-up]')?.dataset.up;
    if (up) { upSel = up; renderBody(); return; }
    if (t.closest('[data-buyup]')) {
      const u = UPGRADES.find((x) => x.id === upSel), l = cs.up[upSel] || 0;
      if (l < 5 && S.credits >= u.cost[l]) { S.credits -= u.cost[l]; cs.up[upSel] = l + 1; save(); refreshCredits(); renderBody(); if (navigator.vibrate) navigator.vibrate(15); }
    }
  });
  // drag to rotate the car
  let dragX = null;
  canvas.onpointerdown = (e) => { if (screen === 'garage' || screen === 'start') { dragX = e.clientX; showroom.drag = 1; } };
  window.onpointermove = (e) => { if (dragX !== null) { showroom.spin += (e.clientX - dragX) * 0.01; dragX = e.clientX; } };
  window.onpointerup = () => { dragX = null; showroom.drag = 0; };
  ui.appendChild(el);
  renderList(); renderBody(); show();
  listEl.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
}

// =============================================================== SETTINGS
function settingsDialog() {
  const st = S.settings;
  const o = $(`<div class="overlay fade-in"><div class="dialog panel" style="min-width:min(460px,86vw)">
    <h3>Settings</h3>
    <div class="set-row"><div><div class="n">Sound</div><div class="d">Engine, tyres, nitro</div></div><div class="seg"><button data-s="sound:1">On</button><button data-s="sound:0">Off</button></div></div>
    <div class="set-row"><div><div class="n">Steering</div><div class="d">Buttons or tilt your phone</div></div><div class="seg"><button data-s="tilt:0">Buttons</button><button data-s="tilt:1">Tilt</button></div></div>
    <div class="set-row"><div><div class="n">Camera</div><div class="d">Also switchable in race (🎥)</div></div><div class="seg"><button data-s="camera:0">Chase</button><button data-s="camera:1">Far</button><button data-s="camera:2">Bumper</button></div></div>
    <div class="set-row"><div><div class="n">Graphics</div><div class="d">Lower = smoother on older iPhones</div></div><div class="seg"><button data-s="quality:auto">Auto</button><button data-s="quality:low">Low</button><button data-s="quality:med">Med</button><button data-s="quality:high">High</button></div></div>
    <div class="set-row" style="border:0"><div><div class="n">Reset progress</div><div class="d">Credits, cars & upgrades</div></div><button class="btn small" data-reset>Reset</button></div>
    <div class="muted" data-msg style="font-size:12px;min-height:14px;margin-top:8px"></div>
    <div class="btns"><button class="btn primary" data-x>Done</button></div>
  </div></div>`);
  const mark = () => {
    for (const b of o.querySelectorAll('[data-s]')) {
      const [k, v] = b.dataset.s.split(':');
      const cur = k === 'sound' || k === 'tilt' ? (st[k] ? '1' : '0') : String(st[k]);
      b.classList.toggle('on', cur === v);
    }
  };
  o.addEventListener('click', async (e) => {
    const s = e.target.closest('[data-s]')?.dataset.s;
    if (s) {
      const [k, v] = s.split(':');
      if (k === 'sound') { st.sound = v === '1'; setSound(st.sound); }
      if (k === 'tilt') {
        if (v === '1') {
          const ok = await Input.requestTilt();
          st.tilt = !!ok;
          if (!ok) o.querySelector('[data-msg]').textContent = 'Motion access is not available here — open the installed app to use tilt.';
        } else st.tilt = false;
      }
      if (k === 'camera') st.camera = +v;
      if (k === 'quality') { st.quality = v; resize(); }
      save(); mark();
    }
    const rb = e.target.closest('[data-reset]');
    if (rb) {
      if (rb.dataset.armed) { try { localStorage.removeItem('shifty-race-save-v1'); } catch { /* */ } location.reload(); }
      else { rb.dataset.armed = '1'; rb.textContent = 'Tap again to reset'; rb.style.background = '#c0352b'; }
    }
    if (e.target.closest('[data-x]')) { o.remove(); }
  });
  mark();
  ui.appendChild(o);
}

// =============================================================== RACE
function startRace(districtId, time) {
  unlockAudio();
  screen = 'loading';
  clearUI();
  const d = DISTRICT_BY_ID[districtId];
  const ld = $(`<div class="loading"><div style="text-align:center">
    <div class="logo" style="font-size:34px">${h(d.name)}</div>
    <div class="muted" style="margin:8px 0 14px;font-weight:700;letter-spacing:.12em;font-size:12px">${h(d.lmName.toUpperCase())} · ${h(TIMES[time].label.toUpperCase())}</div>
    <div class="bar"><i style="width:30%" data-p></i></div></div></div>`);
  ui.appendChild(ld);
  setTimeout(() => ld.querySelector('[data-p]').style.width = '70%', 30);
  setTimeout(() => {
    const cs = carState(S.selected);
    hud = new Hud(ui, input, { onPause: pauseDialog, onCamera: () => { race.cycleCamera(); save(); }, tilt: S.settings.tilt });
    input.tilt = S.settings.tilt;
    race = new Race({
      renderer, district: d, time, carId: S.selected, carSave: cs, quality: quality(), input, hud, settings: S.settings,
      onFinish: (res) => resultsDialog(res, districtId, time),
    });
    resize();
    ld.remove();
    screen = 'race';
    paused = false;
  }, 80);
}

function endRace() {
  if (race) { race.dispose(); race = null; }
  if (hud) { hud.dispose(); hud = null; }
  paused = false;
}

function pauseDialog() {
  if (!race || paused) return;
  paused = true;
  const o = $(`<div class="overlay fade-in"><div class="dialog panel">
    <h3>Paused</h3><p class="muted">${h(race.district.name)} · ${h(race.district.road)}</p>
    <div class="btns" style="flex-direction:column;align-items:stretch;max-width:260px;margin:16px auto 0">
      <button class="btn primary" data-a="resume">Resume</button>
      <button class="btn" data-a="restart">Restart</button>
      <button class="btn" data-a="quit">Quit to menu</button>
    </div></div></div>`);
  o.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'resume') { o.remove(); paused = false; last = performance.now(); }
    if (a === 'restart') { const id = race.district.id, t = race.time; endRace(); startRace(id, t); }
    if (a === 'quit') { endRace(); startScreen(); }
  });
  ui.appendChild(o);
}

function resultsDialog(res, districtId, time) {
  const me = res.find((r) => r.me);
  const reward = [3000, 2200, 1600, 1100, 800, 600][me.pos - 1] || 500;
  const prevBest = S.best[districtId];
  const ms = Math.round(me.time * 1000);
  const record = !prevBest || ms < prevBest;
  const bonus = record ? 500 : 0;
  S.credits += reward + bonus;
  S.races++;
  if (me.pos === 1) S.wins++;
  if (record) S.best[districtId] = ms;
  save();
  const o = $(`<div class="overlay fade-in"><div class="dialog panel">
    <div class="big-pos" style="color:${me.pos === 1 ? '#ffd25a' : me.pos <= 3 ? '#fff' : '#9aa3b8'}">${me.pos}${me.pos === 1 ? 'st' : me.pos === 2 ? 'nd' : me.pos === 3 ? 'rd' : 'th'}</div>
    <h3 style="margin-top:4px">${me.pos === 1 ? 'Victory!' : me.pos <= 3 ? 'Podium!' : 'Race complete'}</h3>
    <div class="muted">${h(DISTRICT_BY_ID[districtId].name)} · ${fmt(me.time)}${record ? ' · <b style="color:#ffd25a">New record!</b>' : ''}</div>
    <div class="reward"><span class="coin" style="width:18px;height:18px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff1a8,#ffb300 60%,#b86e00)"></span>+${(reward + bonus).toLocaleString('en-US')}</div>
    <table class="res-table">${res.map((r) => `<tr class="${r.me ? 'me' : ''}"><td>${r.pos}</td><td>${h(r.name)}</td><td class="muted">${h(r.car)}</td><td class="t">${fmt(r.time)}</td></tr>`).join('')}</table>
    <div class="btns">
      <button class="btn" data-a="menu">Menu</button>
      <button class="btn" data-a="garage">Garage</button>
      <button class="btn primary" data-a="again">Race again</button>
    </div></div></div>`);
  o.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    endRace();
    if (a === 'menu') startScreen();
    if (a === 'garage') garageScreen();
    if (a === 'again') startRace(districtId, time);
  });
  ui.appendChild(o);
}

// =============================================================== LOOP
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (race && screen === 'race') {
    if (!paused) race.update(dt);
    race.render();
  } else if (screen !== 'loading') {
    showroom.update(dt);
    showroom.render();
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && race && !paused && race.state !== 'done') pauseDialog(); });

startScreen();
requestAnimationFrame(frame);
window.__app = { get race() { return race; }, S, startRace, garageScreen, districtScreen, startScreen };

if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
