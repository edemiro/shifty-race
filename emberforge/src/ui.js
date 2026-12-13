// DOM user interface: HUD over the world + the bottom panel with tabs + modals.
import * as G from './state.js';
import { t } from './i18n.js';
import { HEROES, HERO_IDS, SKILLS, SKILL_MAX, SLOTS, SLOT_NAMES, RARITIES, SERIES, REGIONS, CHARMS, PETS, EGGS, PET_STAGES, PET_GEAR, EVOLUTIONS, SKINS, DAILY, expNeed } from './data.js';
import { ICON, gearIcon, rarityBg, skillIcon, eggIcon, charmIcon } from './icons.js';
import { sfx, setMusic, setSfx, playMusic } from './audio.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = G.L;
export const fmt = (n) => { n = Math.floor(n); if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B'; if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'; if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K'; return n.toLocaleString('en-US'); };
const pct = (v) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;
const statLine = (k, v) => (['crit', 'aspd', 'lifesteal', 'regen'].includes(k) ? `+${pct(v)}` : `+${fmt(v)}`);
const cur = (k) => `<img class="ci" src="${ICON[k]}" alt="">`;

function itemIcon(it) {
  return it.slot === 'weapon' ? ICON.weapon[it.hero][it.variant >= 2 ? 1 : 0] : gearIcon(it.slot, it.series);
}
export function itemCard(it, extra = '') {
  return `<div class="item r${it.rarity}" data-item="${it.id}" style="background:${rarityBg(it.rarity)}">
    <img src="${itemIcon(it)}" style="${it.slot === 'weapon' ? `filter:drop-shadow(0 0 6px ${SERIES[it.series].color})` : ''}" alt="">
    ${it.plus ? `<b class="plus">+${it.plus}</b>` : ''}<i class="lv">${it.ilvl}</i>${extra}</div>`;
}

export class UI {
  constructor(world) {
    this.world = world;
    this.tab = 'forge';
    this.expanded = false;
    this.lastForged = [];
    this.root = $('#ui');
    this.build();
    G.onChange((what) => this.onState(what));
    world.on('target', (m) => this.renderTarget(m));
    world.on('levelup', (lvl, evo) => { this.toast(`${t('levelUp')} · ${lvl}`, 'gold'); if (evo) setTimeout(() => this.toast(`${t('evolved')} · ${L(EVOLUTIONS[G.evolutionStage() - 1])}`, 'evo'), 1800); this.refreshTab(); });
    world.on('death', () => { this.deathEl.hidden = false; });
    world.on('respawn', () => { this.deathEl.hidden = true; });
    world.on('auto', (on) => this.autoBtn.classList.toggle('on', on));
    world.on('charm', (c) => this.toast(`✦ ${L(c)}`, 'gold'));
    world.on('chest', () => this.refreshWallet());
    world.on('region', (r) => { this.toast(L(r), 'region'); this.drawMinimapBase(); playMusic('neon'); });
    world.on('kill', (m) => { if (m.kind === 'boss') { this.toast(`${L(m.name)} ✓`, 'gold'); playMusic('neon'); } if (this.tab === 'quests') this.refreshTab(); });
  }
  // --------------------------------------------------------------- layout
  build() {
    this.root.innerHTML = `
      <div id="world">
        <div class="hud-tl">
          <button class="hero-card" data-a="tab:hero">
            <img class="portrait" alt=""><span class="lvb"></span>
            <span class="hc-main"><span class="hc-name"></span><span class="bar hp"><i></i><em></em></span><span class="bar xp"><i></i></span></span>
            <span class="sp-dot" hidden></span>
          </button>
        </div>
        <div class="hud-tr">
          <div class="wallet"><span data-w="gold"></span><span data-w="diamonds"></span><span data-w="hammers"></span></div>
          <div class="hud-tr-row"><button class="icon-btn" data-a="settings">⚙</button><button class="icon-btn" data-a="expand">⤢</button><canvas class="minimap" width="220" height="220"></canvas></div>
        </div>
        <div class="target-frame" hidden><span class="tf-name"></span><span class="bar boss"><i></i><em></em></span></div>
        <div class="hud-bl"><button class="auto-btn" data-a="autohunt"><b>⚔</b><span>${t('autoHunt')}</span><small></small></button></div>
        <div class="hud-br"><div class="skillbar"></div><button class="auto-skill" data-a="autoskill">AUTO</button></div>
        <div class="toasts"></div>
        <div class="death" hidden><div>${t('defeated')}</div><small>${t('respawning')}</small></div>
      </div>
      <div id="panel"><div class="panel-body"></div>
        <nav class="tabbar">${['forge', 'hero', 'bag', 'skills', 'pet', 'map', 'quests'].map((k) => `<button data-tab="${k}"><span class="ti ti-${k}"></span><span>${t(k)}</span><i class="badge" hidden></i></button>`).join('')}</nav>
      </div>
      <div id="modal"></div>`;
    this.worldEl = $('#world'); this.panel = $('#panel'); this.body = $('.panel-body');
    this.heroCard = $('.hero-card'); this.deathEl = $('.death'); this.autoBtn = $('.auto-btn');
    this.skillbar = $('.skillbar'); this.minimap = $('.minimap'); this.modal = $('#modal');
    this.worldEl.prepend(this.world.r.domElement, this.world.overlay);
    this.root.addEventListener('click', (e) => this.click(e));
    this.renderTabbar();
    this.renderTab();
    this.renderHUD();
  }
  layout() {
    const landscape = innerWidth > innerHeight;
    document.body.classList.toggle('landscape', landscape);
    document.body.classList.toggle('expanded', this.expanded);
    const r = this.worldEl.getBoundingClientRect();
    this.world.r.setSize(r.width, r.height, false);
    this.world.r.domElement.style.width = r.width + 'px'; this.world.r.domElement.style.height = r.height + 'px';
    this.world.resize(r.width, r.height);
  }
  // --------------------------------------------------------------- events
  click(e) {
    const tb = e.target.closest('[data-tab]');
    if (tb) { this.tab = tb.dataset.tab; if (this.expanded) { this.expanded = false; this.layout(); } this.renderTabbar(); this.renderTab(); sfx('click'); return; }
    const a = e.target.closest('[data-a]');
    if (!a) return;
    const [act, arg] = a.dataset.a.split(':');
    const fn = this.actions[act];
    if (fn) { fn.call(this, arg, a, e); }
  }
  actions = {
    tab(arg) { this.tab = arg; if (this.expanded) { this.expanded = false; this.layout(); } this.renderTabbar(); this.renderTab(); },
    expand() { this.expanded = !this.expanded; this.layout(); },
    settings() { this.settingsModal(); },
    autohunt() { this.world.toggleAuto(); sfx('click'); },
    autoskill() { const h = G.H(); h.auto = !h.auto; G.save(); this.renderSkillbar(); sfx('click'); },
    cast(id) { const sk = G.heroSkills().find((s) => s.id === id); if (sk) this.world.castSkill(sk, true); },
    forge() { this.doForge(); },
    forgeUp() { const c = G.forgeUpCost(); const S = G.st(); if (S.gold >= c.gold && S.ore >= c.ore) { S.gold -= c.gold; S.ore -= c.ore; S.forge.lvl++; G.save(); sfx('levelup'); this.toast(`${t('forgeLv')} ${S.forge.lvl}`, 'gold'); this.refreshTab(); } else this.toast(t('notEnough'), 'bad'); },
    autoForge() { G.st().forge.auto = !G.st().forge.auto; G.save(); this.refreshTab(); },
    autoSell() { G.st().forge.autoSell = !G.st().forge.autoSell; G.save(); this.refreshTab(); },
    item(id) { const it = this.findItem(+id); if (it) this.itemModal(it); },
    equip(id) { const it = this.findItem(+id); if (it) { G.equip(it); sfx('click'); this.closeModal(); this.world.buildHero(); this.refreshTab(); } },
    sell(id) { const it = this.findItem(+id); if (it) { G.sell(it); sfx('coin'); this.closeModal(); this.lastForged = this.lastForged.filter((x) => x.id !== it.id); this.refreshTab(); } },
    up(arg) { const [id, n] = arg.split('-'); const it = this.findItem(+id); if (it) { const d = G.upgradeItem(it, n === 'max' ? 99 : +n); if (d) { sfx('forge'); this.world.refreshStats(); this.itemModal(it); this.refreshTab(); } else this.toast(t('notEnough'), 'bad'); } },
    sellWeaker() { const S = G.st(); const weak = S.bag.filter((it) => it.hero === S.hero && !G.isBetter(it)); weak.forEach((it) => G.sell(it)); if (weak.length) { sfx('coin'); this.toast(`+${weak.length} ${t('sell')}`, 'gold'); } this.refreshTab(); },
    charm(id) { G.toggleCharm(id); this.world.refreshStats(); this.refreshTab(); },
    learn(arg) { const [id, n] = arg.split('-'); if (G.learnSkill(id, n === 'max' ? 99 : +n)) { sfx('click'); this.renderSkillbar(); this.refreshTab(); } },
    barToggle(id) { const bar = G.H().bar; const i = bar.indexOf(id); if (i >= 0) bar.splice(i, 1); else if (G.skillRank(id) && bar.length < 5) bar.push(id); G.save(); this.renderSkillbar(); this.refreshTab(); },
    resetSkills() { G.resetSkills(); this.renderSkillbar(); this.refreshTab(); },
    switchHero(id) { this.confirmModal(`${t('switchHero')}: ${HEROES[id].name}?`, t('switchNote'), () => { G.switchHero(id); this.world.buildHero(); this.renderHUD(); this.renderSkillbar(); this.refreshTab(); }); },
    skin(id) { if (G.buySkin(id)) { this.world.buildHero(); this.refreshTab(); this.refreshWallet(); sfx('rare'); } else this.toast(t('notEnough'), 'bad'); },
    hatch(id) { const p = G.hatch(id); if (p) { sfx('hatch'); this.world.buildPet(); this.hatchModal(p); this.refreshTab(); this.refreshWallet(); } else this.toast(t('notEnough'), 'bad'); },
    petActive(id) { G.st().pets.active = id; G.save(); this.world.buildPet(); this.world.refreshStats(); this.refreshTab(); },
    feed() { if (G.feedPet()) { sfx('coin'); this.world.buildPet(); this.refreshTab(); } else this.toast(t('notEnough'), 'bad'); },
    petGear(g) { if (G.upgradePetGear(g)) { sfx('forge'); this.world.refreshStats(); this.refreshTab(); } else this.toast(t('notEnough'), 'bad'); },
    travel(id) { this.world.loadRegion(id); G.save(); this.refreshTab(); },
    find() { if (this.world.goFindTarget()) { if (innerWidth <= innerHeight) { this.expanded = true; this.layout(); } } },
    cam(n) { G.st().camera = +n; G.save(); this.refreshTab(); },
    range(n) { G.st().autoRange = +n; G.save(); this.refreshTab(); this.renderAutoBtn(); },
    claimMain() { if (G.claimMain()) { sfx('chest'); this.refreshTab(); this.refreshWallet(); } },
    claimDaily(id) { if (G.claimDaily(id)) { sfx('chest'); this.refreshTab(); this.refreshWallet(); } },
    close() { this.closeModal(); },
  };
  findItem(id) {
    const S = G.st();
    for (const it of S.bag) if (it.id === id) return it;
    for (const it of this.lastForged) if (it.id === id) return it;
    for (const hid of HERO_IDS) for (const s of SLOTS) { const it = S.heroes[hid].equip[s]; if (it && it.id === id) return it; }
    return null;
  }
  onState(what) {
    if (what === 'levelup' || what === 'wallet') this.refreshWallet();
    if (what === 'petevolve') { this.world.buildPet(); this.toast(`${t('evolved')} · ${L(G.activePet().def)}`, 'evo'); }
    if (what === 'petlevel' && this.tab === 'pet') this.refreshTab();
  }
  // --------------------------------------------------------------- HUD
  renderHUD() {
    const S = G.st();
    $('.portrait', this.heroCard).src = ICON.hero[S.hero];
    $('.hc-name', this.heroCard).textContent = HEROES[S.hero].name;
    this.renderSkillbar();
    this.renderAutoBtn();
    this.refreshWallet();
  }
  renderAutoBtn() { $('small', this.autoBtn).textContent = `${G.st().autoRange}m`; }
  renderSkillbar() {
    const bar = G.H().bar;
    const sks = G.heroSkills();
    this.skillbar.innerHTML = bar.map((id) => { const sk = sks.find((s) => s.id === id); return `<button class="sk" data-a="cast:${id}"><img src="${skillIcon(G.st().hero, sk)}" alt=""><i class="cd"></i><em></em></button>`; }).join('')
      || `<button class="sk empty" data-a="tab:skills">+</button>`;
    $('.auto-skill').classList.toggle('on', G.H().auto);
    this.skBtns = [...this.skillbar.querySelectorAll('.sk:not(.empty)')].map((b, i) => ({ b, id: bar[i], cd: b.querySelector('.cd'), em: b.querySelector('em') }));
  }
  refreshWallet() {
    const S = G.st();
    G.regenHammers();
    const w = this.root.querySelector('.wallet');
    w.querySelector('[data-w=gold]').innerHTML = `${cur('gold')}${fmt(S.gold)}`;
    w.querySelector('[data-w=diamonds]').innerHTML = `${cur('diamond')}${fmt(S.diamonds)}`;
    w.querySelector('[data-w=hammers]').innerHTML = `${cur('hammer')}${S.hammers}`;
    const free = G.skillPointsFree();
    $('.sp-dot', this.heroCard).hidden = free <= 0;
    $('.sp-dot', this.heroCard).textContent = free;
    const badge = (tab, on) => { const b = this.root.querySelector(`[data-tab=${tab}] .badge`); if (b) b.hidden = !on; };
    badge('skills', free > 0);
    const [qa, qb] = G.mainQuestProgress();
    badge('quests', (G.mainQuest() && qa >= qb) || DAILY.some((q) => !S.daily.claimed[q.id] && (S.daily.prog[q.stat] || 0) >= q.goal));
    badge('forge', S.hammers >= G.hammerCap());
  }
  renderTarget(m) {
    const f = $('.target-frame');
    this.target = m;
    f.hidden = !m;
    if (m) { f.classList.toggle('boss', m.kind === 'boss'); $('.tf-name', f).textContent = `Lv${m.lvl} ${L(m.name)}${m.kind === 'elite' ? ' ★' : m.kind === 'boss' ? ' ♛' : ''}`; if (m.kind === 'boss') playMusic('pulse'); }
  }
  frame() {
    const h = this.world.hero;
    if (!h) return;
    const S = G.st();
    const hp = this.heroCard.querySelector('.hp');
    hp.firstElementChild.style.width = `${(h.hp / h.maxHp) * 100}%`;
    hp.lastElementChild.textContent = `${fmt(h.hp)} / ${fmt(h.maxHp)}`;
    this.heroCard.querySelector('.xp i').style.width = `${Math.min(100, (S.exp / expNeed(S.level)) * 100)}%`;
    this.heroCard.querySelector('.lvb').textContent = S.level;
    if (this.target) {
      const m = this.target;
      const f = $('.target-frame');
      f.querySelector('.bar i').style.width = `${Math.max(0, m.hp / m.maxHp) * 100}%`;
      f.querySelector('.bar em').textContent = `${fmt(Math.max(0, m.hp))} / ${fmt(m.maxHp)}`;
      if (m.state === 'dead') this.renderTarget(null);
    }
    if (this.skBtns) for (const s of this.skBtns) {
      const left = (h.cds[s.id] || 0) - this.world.t;
      const sk = G.heroSkills().find((x) => x.id === s.id);
      const total = G.skillCooldown(sk, Math.max(1, G.skillRank(s.id)));
      if (left > 0) { s.cd.style.background = `conic-gradient(rgba(0,0,0,0.65) ${(left / total) * 360}deg, transparent 0)`; s.em.textContent = Math.ceil(left); }
      else if (s.em.textContent) { s.cd.style.background = 'none'; s.em.textContent = ''; }
    }
    this.frameN = (this.frameN || 0) + 1;
    if (this.frameN % 20 === 0) { this.refreshWallet(); this.drawMinimap(); if (this.tab === 'forge') this.updateForgeTimer(); if (S.forge.auto && this.tab !== 'skip') this.autoForgeTick(); }
  }
  drawMinimapBase() { this.mmBase = null; }
  drawMinimap() {
    const c = this.minimap, g = c.getContext('2d'), w = this.world;
    const S = 220, half = 75, sc = (S / 2 - 8) / half;
    const P = (x, z) => [S / 2 + x * sc, S / 2 + z * sc];
    g.clearRect(0, 0, S, S);
    g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = w.region ? w.region.ground[1] : '#333'; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, S, S);
    if (w.pathPts) { g.strokeStyle = w.region.path; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); w.pathPts.forEach((p, i) => { const [x, y] = P(p.x, p.z); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
    if (w.hero && w.hero.auto && w.hero.anchor) { const [x, y] = P(w.hero.anchor.x, w.hero.anchor.z); g.strokeStyle = 'rgba(255,210,63,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, G.st().autoRange * sc, 0, Math.PI * 2); g.stroke(); }
    for (const ch of w.chests) if (ch.obj.visible) { const [x, y] = P(ch.x, ch.z); g.fillStyle = '#ffd23f'; g.fillRect(x - 3, y - 3, 6, 6); }
    for (const m of w.mobs) { if (m.state === 'dead') continue; const [x, y] = P(m.pos.x, m.pos.z); g.fillStyle = m.kind === 'boss' ? '#ff3b6a' : m.kind === 'elite' ? '#ffae2b' : '#ff6a6a'; g.beginPath(); g.arc(x, y, m.kind === 'boss' ? 6 : m.kind === 'elite' ? 4 : 2.6, 0, Math.PI * 2); g.fill(); }
    if (w.hero) { const [x, y] = P(w.hero.pos.x, w.hero.pos.z); g.fillStyle = '#5fe08a'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5.5, 0, Math.PI * 2); g.fill(); g.stroke(); }
    g.restore();
    g.strokeStyle = 'rgba(255,215,120,0.8)'; g.lineWidth = 3; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.stroke();
  }
  toast(text, kind = '') {
    const box = $('.toasts');
    const d = document.createElement('div'); d.className = `toast ${kind}`; d.textContent = text;
    box.appendChild(d);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => d.remove(), kind === 'evo' ? 3200 : 2200);
  }
  // --------------------------------------------------------------- tabs
  renderTabbar() { for (const b of this.root.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === this.tab); }
  refreshTab() { const y = this.body.scrollTop; this.renderTab(); this.body.scrollTop = y; this.refreshWallet(); }
  renderTab() {
    const fn = { forge: this.tabForge, hero: this.tabHero, bag: this.tabBag, skills: this.tabSkills, pet: this.tabPet, map: this.tabMap, quests: this.tabQuests }[this.tab];
    this.body.innerHTML = fn.call(this);
    this.body.className = `panel-body tab-${this.tab}`;
  }
  // ---- forge
  tabForge() {
    const S = G.st();
    const up = G.forgeUpCost();
    const cap = G.hammerCap();
    const eq = SLOTS.map((s) => { const it = G.equipped(s); return it ? itemCard(it) : `<div class="item empty"><img src="${s === 'weapon' ? ICON.weapon[S.hero][0] : gearIcon(s, 0)}" alt=""></div>`; }).join('');
    return `<div class="forge">
      <div class="forge-top">
        <div class="fl"><b>${t('forgeLv')} ${S.forge.lvl}</b><span>×${G.forgeMulti()} ${t('hammers').toLowerCase()} · ${t('power')} ${fmt(G.heroStats().power)}</span></div>
        <button class="btn gold sm" data-a="forgeUp">${t('upgrade')} ${cur('gold')}${fmt(up.gold)} ${cur('ore')}${up.ore}</button>
      </div>
      <button class="anvil" data-a="forge"><img src="${ICON.anvil}" alt=""><span class="hammers">${cur('hammer')} ${S.hammers}/${cap}</span><span class="tap">${t('tapToForge')}</span><small class="timer"></small></button>
      <div class="toggles"><button class="tg ${S.forge.auto ? 'on' : ''}" data-a="autoForge">${t('autoForge')}</button><button class="tg ${S.forge.autoSell ? 'on' : ''}" data-a="autoSell">${t('autoSell')}</button><span class="iron">${cur('iron')}${fmt(S.iron)} ${cur('ore')}${fmt(S.ore)}</span></div>
      ${this.lastForged.length ? `<div class="forged">${this.lastForged.map((it) => itemCard(it, `<span class="cmp ${G.isBetter(it) ? 'up' : 'down'}">${G.isBetter(it) ? '▲' : '▼'}</span>`).replace('data-item', 'data-a="item:' + it.id + '" data-item')).join('')}</div>` : ''}
      <div class="lbl">${t('equipped')}</div>
      <div class="eq-row">${eq.replace(/data-item="(\d+)"/g, 'data-a="item:$1"')}</div>
    </div>`;
  }
  updateForgeTimer() {
    const el = this.body.querySelector('.timer');
    if (!el) return;
    const S = G.st();
    if (S.hammers >= G.hammerCap()) { el.textContent = 'MAX'; return; }
    const s = Math.ceil(G.nextHammerIn() / 1000);
    el.textContent = `+1 ${t('nextIn')} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const hm = this.body.querySelector('.hammers'); if (hm) hm.innerHTML = `${cur('hammer')} ${S.hammers}/${G.hammerCap()}`;
  }
  doForge(auto = false) {
    const S = G.st();
    const items = G.forgeOnce();
    if (!items.length) { if (!auto) this.toast(t('notEnough') + ' 🔨', 'bad'); return; }
    sfx('forge');
    const anvil = this.body.querySelector('.anvil');
    if (anvil) { anvil.classList.remove('hit'); void anvil.offsetWidth; anvil.classList.add('hit'); }
    const best = items.reduce((a, b) => (G.itemPower(b) > G.itemPower(a) ? b : a));
    if (best.rarity >= 3) sfx('rare');
    let equippedAny = false;
    for (const it of items) {
      if (G.isBetter(it) && (S.forge.auto || S.forge.autoSell || auto)) { S.bag.push(it); G.equip(it); equippedAny = true; }
      else if (!G.isBetter(it) && S.forge.autoSell) { S.gold += G.sellPrice(it); }
      else S.bag.push(it);
    }
    if (equippedAny) { this.world.buildHero(); this.toast(`${t('equipped')} ✓`, 'gold'); }
    this.lastForged = items.filter((it) => S.bag.includes(it));
    G.save();
    if (this.tab === 'forge') this.refreshTab();
    if (!S.forge.autoSell && !S.forge.auto && items.length === 1 && this.lastForged.length) this.itemModal(items[0], true);
  }
  autoForgeTick() { const S = G.st(); if (S.hammers > 0) this.doForge(true); }
  // ---- item modal
  itemModal(it, fresh = false) {
    const S = G.st();
    const cur0 = G.equipped(it.slot, it.hero);
    const isEq = cur0 && cur0.id === it.id;
    const st1 = G.itemStats(it), st0 = cur0 && !isEq ? G.itemStats(cur0) : null;
    const keys = [...new Set([...Object.keys(st1), ...Object.keys(st0 || {})])];
    const rows = keys.map((k) => { const v = st1[k] || 0, o = st0 ? st0[k] || 0 : null; const d = o === null ? '' : v - o; return `<div class="srow"><span>${t(k)}</span><b>${statLine(k, v)}</b>${o === null ? '' : `<em class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${statLine(k, Math.abs(d)).slice(1)}</em>`}</div>`; }).join('');
    const c = G.upgradeCost(it);
    const owner = it.hero === S.hero;
    this.openModal(`<div class="item-modal">
      <div class="im-head">${itemCard(it)}<div><div class="im-name" style="color:${RARITIES[it.rarity].color}">${esc(G.itemName(it))}${it.plus ? ` +${it.plus}` : ''}</div>
        <div class="im-sub">${L(RARITIES[it.rarity])} · ${L(SLOT_NAMES[it.slot])} · Lv ${it.ilvl} · ${HEROES[it.hero].name}</div>
        <div class="im-sub">${t('power')} <b>${fmt(G.itemPower(it))}</b>${cur0 && !isEq ? ` <span class="${G.itemPower(it) >= G.itemPower(cur0) ? 'up' : 'down'}">${t('compare')}: ${fmt(G.itemPower(cur0))}</span>` : ''}</div></div></div>
      <div class="stats">${rows}</div>
      ${it.plus < G.MAX_PLUS ? `<div class="upg"><span>${t('upgrade')} +${it.plus}→+${it.plus + 1}: ${cur('gold')}${fmt(c.gold)} ${cur('iron')}${c.iron}</span><div><button class="btn sm" data-a="up:${it.id}-1">+1</button><button class="btn sm" data-a="up:${it.id}-5">+5</button><button class="btn sm" data-a="up:${it.id}-max">${t('max')}</button></div></div>` : ''}
      <div class="btns">${isEq ? `<span class="tagok">${t('equipped')} ✓</span>` : owner ? `<button class="btn primary" data-a="equip:${it.id}">${t('equip')}</button>` : ''}${isEq ? '' : `<button class="btn" data-a="sell:${it.id}">${t('sell')} ${cur('gold')}${fmt(G.sellPrice(it))}</button>`}<button class="btn ghost" data-a="close">${t('close')}</button></div>
    </div>`, fresh ? 'pop' : '');
  }
  openModal(html, cls = '') {
    this.modal.innerHTML = `<div class="ov ${cls}"><div class="mbox">${html}</div></div>`;
    this.modal.firstElementChild.addEventListener('click', (e) => { if (e.target.classList.contains('ov')) this.closeModal(); });
  }
  closeModal() { this.modal.innerHTML = ''; }
  confirmModal(title, text, ok) {
    this.openModal(`<h3>${esc(title)}</h3><p class="muted">${esc(text)}</p><div class="btns"><button class="btn primary" data-ok>OK</button><button class="btn ghost" data-a="close">${t('close')}</button></div>`);
    this.modal.querySelector('[data-ok]').onclick = () => { this.closeModal(); ok(); };
  }
  // ---- hero
  tabHero() {
    const S = G.st(), d = HEROES[S.hero], s = G.heroStats(), stage = G.evolutionStage();
    const statRows = [['atk', fmt(s.atk)], ['hp', fmt(s.hp)], ['def', fmt(s.def)], ['crit', pct(s.crit)], ['aspd', s.aspd.toFixed(2)], ['lifesteal', pct(s.lifesteal)]].map(([k, v]) => `<div class="srow"><span>${t(k)}</span><b>${v}</b></div>`).join('');
    const eq = SLOTS.map((sl) => { const it = G.equipped(sl); return it ? itemCard(it).replace('data-item', `data-a="item:${it.id}" data-item`) : `<div class="item empty"><img src="${sl === 'weapon' ? ICON.weapon[S.hero][0] : gearIcon(sl, 0)}" alt=""><i class="lv">${L(SLOT_NAMES[sl])}</i></div>`; }).join('');
    return `<div class="herotab">
      <div class="h-top"><img class="h-full" src="${ICON.heroFull[S.hero]}" alt="">
        <div class="h-info"><div class="h-cls" style="color:${d.color}">${L(d.cls)}</div><div class="h-name">${d.name}</div>
          <div class="h-lv">${t('level')} ${S.level} · ${t('power')} <b>${fmt(s.power)}</b></div>
          <div class="bar xp big"><i style="width:${Math.min(100, (S.exp / expNeed(S.level)) * 100)}%"></i><em>${fmt(S.exp)} / ${fmt(expNeed(S.level))} ${t('exp')}</em></div>
          <div class="stats two">${statRows}</div>${s.setBonus >= 3 ? `<div class="muted small">✦ ${t('setBonus')} (${s.setBonus}/6)</div>` : ''}</div></div>
      <div class="lbl">${t('gear')}</div><div class="eq-row">${eq}</div>
      <div class="lbl">${t('evolution')}</div>
      <div class="evo">${EVOLUTIONS.map((e, i) => `<div class="evo-s ${i < stage ? 'on' : ''}"><b>${['✦', '♜', '❂', '♛'][i]}</b><span>${L(e)}</span><small>Lv ${e.lvl}</small></div>`).join('')}</div>
      <div class="lbl">${t('skins')}</div>
      <div class="skins">${SKINS.map((k) => { const own = S.skinsOwned.includes(k.id); const on = G.H().skin === k.id; return `<button class="skin ${on ? 'on' : ''}" data-a="skin:${k.id}" style="--c:${k.glow || '#888'}"><span class="sw"></span><b>${L(k)}</b><small>${on ? t('inUse') : own ? t('use') : `${cur('diamond')}${k.cost}`}</small></button>`; }).join('')}</div>
      <div class="lbl">${t('switchHero')} <span class="muted small">${t('switchNote')}</span></div>
      <div class="heroes">${HERO_IDS.map((id) => `<button class="hpick ${id === S.hero ? 'on' : ''}" ${id === S.hero ? '' : `data-a="switchHero:${id}"`}><img src="${ICON.hero[id]}" alt=""><b>${HEROES[id].name}</b><small>${L(HEROES[id].cls)}</small></button>`).join('')}</div>
    </div>`;
  }
  // ---- bag
  tabBag() {
    const S = G.st();
    const mine = S.bag.filter((it) => it.hero === S.hero).sort((a, b) => G.itemPower(b) - G.itemPower(a));
    const others = S.bag.length - mine.length;
    return `<div class="bag">
      <div class="row-between"><div class="lbl">${t('gear')} (${mine.length})${others ? ` <span class="muted small">+${others} other heroes</span>` : ''}</div><button class="btn sm" data-a="sellWeaker">${t('sellWeaker')}</button></div>
      <div class="grid">${mine.map((it) => itemCard(it, G.isBetter(it) ? '<span class="cmp up">▲</span>' : '').replace('data-item', `data-a="item:${it.id}" data-item`)).join('') || `<p class="muted">${t('empty')}</p>`}</div>
      <div class="lbl">${t('charms')} (${S.charms.equipped.length}/2)</div>
      <div class="charms">${CHARMS.map((c) => { const lvl = S.charms.owned[c.id] || 0; const on = S.charms.equipped.includes(c.id); return `<button class="charm ${lvl ? '' : 'locked'} ${on ? 'on' : ''}" ${lvl ? `data-a="charm:${c.id}"` : ''}><img src="${charmIcon(lvl ? c.color : '#555')}" alt=""><b>${L(c)}</b><small>${lvl ? `Lv${lvl} · +${(c.val * (1 + 0.25 * (lvl - 1)) * 100).toFixed(0)}% ${t(c.stat)}` : L(REGIONS.find((r) => r.id === c.region))}</small></button>`; }).join('')}</div>
      <div class="lbl">${t('materials')}</div>
      <div class="mats"><span>${cur('gold')}${fmt(S.gold)}</span><span>${cur('diamond')}${fmt(S.diamonds)}</span><span>${cur('iron')}${fmt(S.iron)}</span><span>${cur('ore')}${fmt(S.ore)}</span><span>${cur('hammer')}${S.hammers}</span></div>
    </div>`;
  }
  // ---- skills
  tabSkills() {
    const S = G.st(), h = G.H();
    const free = G.skillPointsFree();
    const kindTxt = (sk) => {
      const r = Math.max(1, G.skillRank(sk.id));
      const dmg = Math.round(G.skillDamageMult(sk, r) * 100);
      switch (sk.kind) {
        case 'buff': return `+${Math.round(sk.pow * (1 + 0.03 * (r - 1)) * 100)}% ${t(sk.stat)} · ${sk.dur}s`;
        case 'heal': return `${t('hp')} +${Math.round(sk.pow * (1 + 0.03 * (r - 1)) * 100)}%`;
        case 'shield': return `🛡 ${Math.round(sk.pow * (1 + 0.03 * (r - 1)) * 100)}% ${t('hp')}`;
        case 'multishot': return `${sk.count}× ${dmg}%`;
        case 'rain': return `${sk.hits}× ${dmg}% AoE`;
        case 'nova': case 'meteor': case 'wave': return `${dmg}% AoE`;
        default: return `${dmg}%`;
      }
    };
    return `<div class="skills">
      <div class="row-between"><div class="pts">${t('points')}: <b>${free}</b></div><div><button class="tg ${h.auto ? 'on' : ''}" data-a="autoskill">${t('autoCast')}</button> <button class="btn sm ghost" data-a="resetSkills">${t('reset')}</button></div></div>
      <div class="lbl">${t('bar')}</div>
      <div class="barslots">${[0, 1, 2, 3, 4].map((i) => { const id = h.bar[i]; const sk = id && G.heroSkills().find((s) => s.id === id); return sk ? `<button class="bslot" data-a="barToggle:${id}"><img src="${skillIcon(S.hero, sk)}" alt=""><i>${i + 1}</i></button>` : '<div class="bslot empty"></div>'; }).join('')}</div>
      <div class="sklist">${SKILLS[S.hero].map((sk) => {
        const r = G.skillRank(sk.id); const locked = S.level < sk.unlock; const inBar = h.bar.includes(sk.id);
        return `<div class="skrow ${locked ? 'locked' : ''}"><button class="skicon ${inBar ? 'inbar' : ''}" ${r ? `data-a="barToggle:${sk.id}"` : ''}><img src="${skillIcon(S.hero, sk)}" alt=""></button>
          <div class="skinfo"><b>${L(sk.name)}</b><span>${locked ? `${t('unlocksAt')} ${sk.unlock}` : `${t('rank')} ${r}/${SKILL_MAX} · ${kindTxt(sk)} · CD ${G.skillCooldown(sk, Math.max(1, r)).toFixed(1)}s`}</span>
          <span class="pips">${Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.ceil((r / SKILL_MAX) * 10) ? 'on' : ''}"></i>`).join('')}</span></div>
          ${locked ? '<span class="lock">🔒</span>' : `<div class="skbtns"><button class="btn sm" ${free > 0 && r < SKILL_MAX ? '' : 'disabled'} data-a="learn:${sk.id}-1">+1</button><button class="btn sm" ${free > 0 && r < SKILL_MAX ? '' : 'disabled'} data-a="learn:${sk.id}-max">${t('max')}</button></div>`}</div>`;
      }).join('')}</div></div>`;
  }
  // ---- pet
  tabPet() {
    const S = G.st();
    const ap = G.activePet();
    let top = `<p class="muted center">${t('noPet')}</p>`;
    if (ap) {
      const d = ap.data, stg = G.petStage(d.lvl);
      const need = G.petExpNeed(d.lvl);
      top = `<div class="pet-top"><img src="${ICON.pet[ap.id]}" alt="" class="pet-img" style="filter:drop-shadow(0 0 12px ${ap.def.emissive})">
        <div><div class="h-name">${L(ap.def)}</div><div class="muted">${L(stg)} · Lv ${d.lvl}/100 · ${'★'.repeat(Math.min(5, d.stars || 1))}</div>
        <div class="bar xp big"><i style="width:${(d.exp / need) * 100}%"></i><em>${fmt(d.exp)} / ${fmt(need)}</em></div>
        <div class="small">${t('perk')}: ${S.lang === 'tr' ? ap.def.perkTr : ap.def.perkEn}</div>
        <div class="small muted">${t('atk')} ${fmt(G.petAtk(ap))}</div>
        <button class="btn sm gold" data-a="feed">${t('feed')} ${cur('gold')}${fmt(60 + d.lvl * 25)}</button></div></div>
        <div class="stages">${PET_STAGES.map((s) => `<span class="${d.lvl >= s.lvl ? 'on' : ''}">${L(s)}<small>Lv${s.lvl}</small></span>`).join('')}</div>
        <div class="pet-gear">${PET_GEAR.map((g) => { const lv = G.petGearLvl(ap, g.id); return `<button class="pg" data-a="petGear:${g.id}"><b>${L(g)}</b><span>Lv ${lv}</span><small>${cur('gold')}${fmt(G.petGearCost(lv))}</small></button>`; }).join('')}</div>`;
    }
    const owned = Object.keys(S.pets.owned);
    return `<div class="pets">${top}
      ${owned.length > 1 ? `<div class="lbl">${t('myPets')}</div><div class="petlist">${owned.map((id) => `<button class="hpick ${id === S.pets.active ? 'on' : ''}" data-a="petActive:${id}"><img src="${ICON.pet[id]}" alt=""><b>${L(PETS[id])}</b><small>Lv ${S.pets.owned[id].lvl}</small></button>`).join('')}</div>` : ''}
      <div class="lbl">${t('eggs')}</div>
      <div class="eggs">${EGGS.map((e) => { const free = (S.pets.eggs[e.id] || 0) > 0; return `<button class="egg" data-a="hatch:${e.id}"><img src="${eggIcon(e.color)}" alt=""><b>${L(e)}</b><small>${free ? t('free') : `${cur('diamond')}${e.cost}`}</small></button>`; }).join('')}</div>
    </div>`;
  }
  hatchModal(petId) {
    const p = PETS[petId];
    this.openModal(`<div class="hatch"><div class="burst" style="--c:${p.emissive}"></div><img src="${ICON.pet[petId]}" alt=""><h3>${L(p)}</h3><p class="muted">${G.st().lang === 'tr' ? p.perkTr : p.perkEn}</p><div class="btns"><button class="btn primary" data-a="close">OK</button></div></div>`, 'pop');
  }
  // ---- map
  tabMap() {
    const S = G.st();
    const curR = this.world.region;
    return `<div class="map">
      <div class="row-between"><button class="btn primary" data-a="find">🎯 ${t('findTarget')}</button>
        <div class="seg">${[t('near'), t('wide'), t('far')].map((n, i) => `<button class="${S.camera === i ? 'on' : ''}" data-a="cam:${i}">${n}</button>`).join('')}</div></div>
      <div class="row-between"><span class="muted small">${t('autoRange')}</span><div class="seg">${[12, 20, 30].map((r) => `<button class="${S.autoRange === r ? 'on' : ''}" data-a="range:${r}">${r}m</button>`).join('')}</div></div>
      <div class="lbl">${t('regions')}</div>
      <div class="regions">${REGIONS.map((r) => { const open = G.regionUnlocked(r); const here = curR && curR.id === r.id; return `<button class="region ${here ? 'here' : ''} ${open ? '' : 'locked'}" ${open && !here ? `data-a="travel:${r.id}"` : ''} style="--g1:${r.ground[0]};--g2:${r.ground[2]};--glow:${r.glow}">
        <b>${L(r)}</b><span>Lv ${r.min}–${r.max}</span><small>${here ? t('here') : open ? (S.bossKilled[r.id] ? `✓ ${t('bossDown')}` : t('travel')) : `🔒 ${t('locked')}`}</small></button>`; }).join('')}</div>
    </div>`;
  }
  // ---- quests
  tabQuests() {
    const S = G.st();
    const q = G.mainQuest();
    const [a, b] = G.mainQuestProgress();
    const rew = (r) => Object.entries(r).map(([k, v]) => `${cur(k === 'diamonds' ? 'diamond' : k === 'hammers' ? 'hammer' : k)}${fmt(v)}`).join(' ');
    return `<div class="quests">
      <div class="lbl">${t('main')}</div>
      ${q ? `<div class="quest main"><div><b>${L(q)}</b><div class="bar xp"><i style="width:${Math.min(100, (a / b) * 100)}%"></i></div><small>${Math.min(a, b)}/${b} · ${rew(q.reward)}</small></div><button class="btn ${a >= b ? 'gold' : ''} sm" ${a >= b ? '' : 'disabled'} data-a="claimMain">${t('claim')}</button></div>` : `<p class="muted">${t('allDone')}</p>`}
      <div class="lbl">${t('daily')}</div>
      ${DAILY.map((d) => { const p = Math.min(d.goal, S.daily.prog[d.stat] || 0); const c = S.daily.claimed[d.id]; return `<div class="quest"><div><b>${L(d)}</b><div class="bar xp"><i style="width:${(p / d.goal) * 100}%"></i></div><small>${p}/${d.goal} · ${rew(d.reward)}</small></div>${c ? `<span class="tagok">${t('done')} ✓</span>` : `<button class="btn sm ${p >= d.goal ? 'gold' : ''}" ${p >= d.goal ? '' : 'disabled'} data-a="claimDaily:${d.id}">${t('claim')}</button>`}</div>`; }).join('')}
    </div>`;
  }
  // ---- settings
  settingsModal() {
    const S = G.st();
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(S[key]) === String(v) ? 'on' : ''}" data-set="${key}:${v}">${l}</button>`).join('')}</div>`;
    this.openModal(`<h3>${t('settings')}</h3>
      <div class="set"><span>${t('language')}</span>${seg('lang', [['en', 'English'], ['tr', 'Türkçe']])}</div>
      <div class="set"><span>${t('music')}</span>${seg('music', [[true, 'On'], [false, 'Off']])}</div>
      <div class="set"><span>${t('sound')}</span>${seg('sfx', [[true, 'On'], [false, 'Off']])}</div>
      <div class="set"><span>${t('graphics')}</span>${seg('quality', [['auto', 'Auto'], ['low', 'Low'], ['high', 'High']])}</div>
      <div class="set"><span>${t('resetProgress')}</span><button class="btn sm" data-reset>${t('resetProgress')}</button></div>
      <p class="credits small muted">${t('credits')}: characters, monsters & props — KayKit by Kay Lousberg (CC0). Fox model — PixelMannen (CC0), rig/animation by tomkranis (CC-BY 4.0). Music & sound synthesised in-game.</p>
      <div class="btns"><button class="btn primary" data-a="close">${t('close')}</button></div>`);
    this.modal.querySelector('.mbox').addEventListener('click', (e) => {
      const s = e.target.closest('[data-set]');
      if (s) {
        const [k, v] = s.dataset.set.split(':');
        S[k] = v === 'true' ? true : v === 'false' ? false : v;
        if (k === 'music') { setMusic(S.music); if (S.music) playMusic('neon'); }
        if (k === 'sfx') setSfx(S.sfx);
        if (k === 'quality') this.onQuality && this.onQuality();
        G.save(true);
        if (k === 'lang') { this.build(); this.layout(); }
        this.settingsModal();
      }
      const r = e.target.closest('[data-reset]');
      if (r) { if (r.dataset.armed) { G.resetAll(); location.reload(); } else { r.dataset.armed = 1; r.textContent = t('tapAgain'); r.classList.add('danger'); } }
    });
  }
}

// ------------------------------------------------------------------ hero select (first launch)
export function heroSelect(onPick) {
  const root = $('#ui');
  let pick = 'rowan';
  const render = () => {
    root.innerHTML = `<div class="select">
      <div class="sel-title"><h1>EMBERFORGE</h1><p>${t('chooseHero')}</p></div>
      <div class="sel-hero"><img src="${ICON.heroFull[pick]}" alt=""><div class="sel-info"><div class="h-cls" style="color:${HEROES[pick].color}">${L(HEROES[pick].cls)}</div><div class="h-name">${HEROES[pick].name}</div><p>${L(HEROES[pick].desc)}</p>
        <div class="sel-skills">${SKILLS[pick].slice(0, 5).map((s) => `<img src="${skillIcon(pick, s)}" alt="" title="${esc(L(s.name))}">`).join('')}</div></div></div>
      <div class="heroes">${HERO_IDS.map((id) => `<button class="hpick ${id === pick ? 'on' : ''}" data-h="${id}"><img src="${ICON.hero[id]}" alt=""><b>${HEROES[id].name}</b><small>${L(HEROES[id].cls)}</small></button>`).join('')}</div>
      <div class="sel-bottom"><div class="seg">${[['en', 'English'], ['tr', 'Türkçe']].map(([v, l]) => `<button class="${G.st().lang === v ? 'on' : ''}" data-l="${v}">${l}</button>`).join('')}</div>
      <button class="btn primary big" data-go>${t('start')} ▶</button></div></div>`;
  };
  render();
  root.onclick = (e) => {
    const h = e.target.closest('[data-h]'); if (h) { pick = h.dataset.h; sfx('click'); render(); }
    const l = e.target.closest('[data-l]'); if (l) { G.st().lang = l.dataset.l; render(); }
    if (e.target.closest('[data-go]')) { root.onclick = null; onPick(pick); }
  };
}
