// DOM user interface: HUD over the world + the bottom panel with tabs + modals.
import * as G from './state.js';
import { t } from './i18n.js';
import { GRAB_PETS } from './data.js';
import { HEROES, HERO_IDS, SKILLS, SKILL_MAX, SLOTS, SLOT_NAMES, RARITIES, SERIES, REGIONS, CHARMS, PETS, EGGS, PET_STAGES, PET_GEAR, EVOLUTIONS, SKINS, DAILY, expNeed, WINGS, SPECIALS, BOOSTS, UNIQUES, PLAYER_NAMES } from './data.js';
import { wingTexture, HALF } from './world.js';
import { SVG } from './svg.js';
import { Showcase } from './cosmetics.js';
import { ICON, gearIcon, rarityBg, skillIcon, skillIconRound, eggIcon, charmIcon, requestPortraits, onPortrait } from './icons.js';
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
const glowOf = (it) => (G.specialDef(it) ? G.specialDef(it).color : SERIES[it.series].color);
export function itemCard(it, extra = '') {
  return `<div class="item r${it.rarity}${it.special ? ' special' : ''}" data-item="${it.id}" style="--rc:${RARITIES[it.rarity].color};background:${rarityBg(it.rarity)}${it.special ? `;--sc:${glowOf(it)}` : ''}">
    <img src="${itemIcon(it)}" style="${it.slot === 'weapon' ? `filter:drop-shadow(0 0 ${it.special ? 10 : 6}px ${glowOf(it)})` : ''}" alt="">
    ${it.plus ? `<b class="plus">+${it.plus}</b>` : ''}<i class="lv">${it.ilvl}</i>${extra}</div>`;
}

export class UI {
  constructor(world) {
    this.world = world;
    this.tab = 'hero';
    this.expanded = false;
    this.lastForged = [];
    this.root = $('#ui');
    this.build();
    G.onChange((what) => this.onState(what));
    world.on('target', (m) => this.renderTarget(m));
    world.on('levelup', (lvl, evo) => { this.toast(`${t('levelUp')} · ${lvl}`, 'gold'); if (evo) setTimeout(() => this.toast(`${t('evolved')} · ${L(EVOLUTIONS[G.evolutionStage() - 1])}`, 'evo'), 1800); this.refreshTab(); });
    world.on('death', () => { this.deathEl.hidden = false; });
    world.on('respawn', () => { this.deathEl.hidden = true; });
    world.on('auto', (on) => { this.autoBtn.classList.toggle('on', on); this.renderAutoBtn(); });
    world.on('charm', (c) => this.toast(`✦ ${L(c)}`, 'gold'));
    world.on('chest', () => this.refreshWallet());
    world.on('region', (r) => { this.toast(L(r), 'region'); this.drawMinimapBase(); playMusic('neon'); });
    world.on('notice', (n) => this.notice(n));
    onPortrait(() => { clearTimeout(this.portraitT); this.portraitT = setTimeout(() => { if (this.tab === 'pet') this.refreshTab(); if (this.modal.querySelector('.shop') && this.shopTab === 'grab') this.shopModal('grab'); }, 250); });
    setTimeout(() => requestPortraits([...(G.activePet() ? [['pet', G.activePet().def]] : []), ...(G.grabPet() ? [['grab', G.grabPet()]] : []), ...Object.values(PETS).map((p) => ['pet', p]), ...GRAB_PETS.map((p) => ['grab', p])]), 3500);
    world.on('log', (text, color) => this.log(text, color));
    world.on('loot', (it, res) => { this.refreshWallet(); if (res === 'equip' && this.tab === 'hero') this.refreshTab(); else if (this.tab === 'bag' && !this.bagRefreshT) this.bagRefreshT = setTimeout(() => { this.bagRefreshT = null; if (this.tab === 'bag') this.refreshTab(); }, 600); if (it.rarity >= 5) this.notice({ kind: 'kill', html: '', player: G.playerName(), name: { en: 'a Mythic item', tr: 'Mitik bir eşya' }, color: '#ff4d6a', found: true }); });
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
          <div class="target-frame" hidden><span class="tf-name"></span><span class="bar boss"><i></i><em></em></span></div>
          <div class="notices"></div>
        </div>
        <div class="hud-tr">
          <div class="wallet"><span data-w="gold"></span><button data-w="diamonds" data-a="shop"></button><button data-w="bag" data-a="tab:bag"></button></div>
          <div class="hud-tr-row">
            <div class="hud-btns"><button class="hbtn shop" data-a="shop" aria-label="shop">${SVG.gem}</button><button class="hbtn" data-a="bigmap" aria-label="map">${SVG.map}</button><button class="hbtn quest" data-a="quests" aria-label="quests">${SVG.quest}<i class="qdot" hidden></i></button><button class="hbtn" data-a="settings" aria-label="settings">${SVG.gear}</button></div>
            <div class="mm-wrap"><button class="mm-frame" data-a="bigmap" aria-label="map"><canvas class="minimap" width="220" height="220"></canvas><i class="mm-n">N</i></button>
              <button class="mm-mini" data-a="camReset" aria-label="camera">${SVG.cam}</button>
              <span class="mm-label"></span><span class="mm-xy"></span></div>
          </div>
          <button class="qtrack" data-a="quests"></button>
        </div>
        <div class="hud-bl"><button class="range-chip" data-a="cycleRange"></button><button class="auto-btn" data-a="autohunt"><b>⚔</b><span>${t('autoHunt')}</span><small></small></button></div>
        <div class="lootlog"></div>
        <div class="hud-br"><div class="skillbar"></div><button class="atk-btn" data-a="attack" aria-label="attack">${SVG.sword}</button><button class="auto-skill" data-a="autoskill">AUTO</button></div>
        <div class="expbar"><i></i><span></span></div>
        <div class="toasts"></div>
        <div class="death" hidden><div>${t('defeated')}</div><small>${t('respawning')}</small></div>
      </div>
      <div id="panel"><button class="panel-handle" data-a="expand" aria-label="expand">${SVG.expand}</button><div class="panel-body"></div>
        <nav class="tabbar">${['hero', 'bag', 'skills', 'pet'].map((k) => `<button data-tab="${k}"><span class="ti ti-${k}"></span><span>${t(k)}</span><i class="badge" hidden></i></button>`).join('')}</nav>
      </div>
      <div id="modal"></div>`;
    this.worldEl = $('#world'); this.panel = $('#panel'); this.body = $('.panel-body');
    this.heroCard = $('.hero-card'); this.deathEl = $('.death'); this.autoBtn = $('.auto-btn');
    this.skillbar = $('.skillbar'); this.minimap = $('.minimap'); this.modal = $('#modal');
    this.worldEl.prepend(this.world.r.domElement, this.world.overlay);
    this.root.addEventListener('click', (e) => this.click(e));
    // iOS sometimes swallows the click of a short tap (e.g. when the touched node changed under the
    // finger). Remember the button at touchstart and click it ourselves if no click arrived.
    // only if NO click at all arrived since the finger went down (touchend comes before the click, so
    // the check must use time, not the pending-tap object — otherwise every tap fires twice)
    let tap = null, lastClick = 0;
    const TAPPABLE = 'button, [data-a], [data-h], [data-g], [data-go], [data-hero], [data-l], [data-tab], [data-set], .sh-card';
    this.root.addEventListener('click', () => { lastClick = performance.now(); }, true);
    this.root.addEventListener('touchstart', (e) => { const t = e.touches[0]; const b = e.target.closest && e.target.closest(TAPPABLE); tap = e.touches.length === 1 && b ? { b, x: t.clientX, y: t.clientY, t0: performance.now() } : null; }, { passive: true, capture: true });
    this.root.addEventListener('touchmove', (e) => { if (tap) { const t = e.touches[0]; if (Math.hypot(t.clientX - tap.x, t.clientY - tap.y) > 12) tap = null; } }, { passive: true, capture: true });
    this.root.addEventListener('touchcancel', () => { tap = null; }, { passive: true, capture: true });
    this.root.addEventListener('touchend', (e) => {
      const tp = tap; tap = null;
      if (!tp || e.touches.length || performance.now() - tp.t0 > 700) return;
      setTimeout(() => { if (lastClick >= tp.t0) return; if (tp.b.isConnected && !tp.b.disabled) tp.b.click(); }, 450);
    }, { passive: true, capture: true });
    this.renderTabbar();
    this.renderTab();
    this.renderHUD();
  }
  layout() {
    const landscape = innerWidth > innerHeight;
    document.body.classList.toggle('landscape', landscape);
    document.body.classList.toggle('expanded', this.expanded);
    const r = this.worldEl.getBoundingClientRect();
    document.body.classList.toggle('short-world', r.height < 560);
    document.body.classList.toggle('wide-world', r.width >= 500);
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
    shop(tab) { this.shopModal(tab || this.shopTab || 'costume'); sfx('click'); },
    quests() { this.questModal(); sfx('click'); },
    attack() { if (this.world.attackNearest()) sfx('click'); },
    bigmap() { this.bigMap(); sfx('click'); },
    mapWalk(arg) { const [x, z] = arg.split(',').map(Number); this.closeModal(); this.world.walkTo(x, z); },
    mapTp(arg) { const [x, z] = arg.split(',').map(Number); const c = this.tpCost(); const S = G.st(); if (S.gold < c) { this.toast(t('notEnough'), 'bad'); return; } S.gold -= c; G.save(); this.closeModal(); this.world.teleport(x, z); this.refreshWallet(); },
    shopSel(arg) { const [kind, id] = arg.split('~'); this.updateStage(kind, id); sfx('click'); },
    buyOk(arg) { const [kind, id] = arg.split('~'); this.doBuy(kind, id); },
    shopBuyRaw(arg) {
      const [kind, id] = arg.split('~');
      let ok = false;
      if (kind === 'costume') ok = G.buySkin(id);
      else if (kind === 'wing') ok = G.buyWing(id);
      else if (kind === 'weapon') ok = !!G.buySpecial(id);
      else if (kind === 'boost') ok = G.buyBoost(id);
      if (!ok) { this.toast(t('notEnough'), 'bad'); return; }
      sfx('rare');
      if (kind !== 'boost') { this.world.buildHero(); this.world.vfx.pillar(this.world.hero.pos, '#ffd23f', 8, 0.9, 1); }
      this.refreshWallet(); this.refreshTab(); this.shopModal(kind);
    },
    lootToggle(k) { const S = G.st(); S.lootAuto[k] = !S.lootAuto[k]; G.save(); this.refreshTab(); },
    grab(id) { if (!G.st().grab.owned.includes(id)) { this.actions.shopBuy.call(this, 'grab~' + id); return; } if (G.buyGrab(id)) { sfx('rare'); this.world.buildGrab(); this.refreshWallet(); this.refreshTab(); if (this.modal.innerHTML) this.shopModal('grab'); } else this.toast(t('notEnough'), 'bad'); },
    shopBuy(arg) {
      const [kind, id] = arg.split('~'); const S = G.st();
      const def = this.shopDef(kind, id); if (!def) return;
      const owned = kind === 'costume' ? S.skinsOwned.includes(id) : kind === 'wing' ? S.wingsOwned.includes(id) : kind === 'grab' ? S.grab.owned.includes(id) : false;
      if (owned || !def.cost) { this.doBuy(kind, id, true); return; }
      const after = S.diamonds - def.cost;
      this.openModal(`<div class="buybox"><div class="bb-prev">${this.previewOf(kind, def)}</div><h3>${esc(L(def))}</h3><p class="muted small">${this.kindName(kind)}</p>
        <div class="bb-price"><span>${S.lang === 'tr' ? 'Fiyat' : 'Price'}</span><b>${cur('diamond')}${fmt(def.cost)}</b></div>
        <div class="bb-price"><span>${S.lang === 'tr' ? 'Kalan' : 'After'}</span><b class="${after < 0 ? 'bad' : ''}">${cur('diamond')}${fmt(Math.max(0, after))}</b></div>
        <div class="btns"><button class="btn ghost" data-a="shop:${kind}">${S.lang === 'tr' ? 'Vazgeç' : 'Cancel'}</button><button class="btn gold" ${after < 0 ? 'disabled' : ''} data-a="buyOk:${kind}~${id}">${S.lang === 'tr' ? 'Satın al' : 'Buy'}</button></div></div>`, 'pop');
    },
    cycleRange() { const S = G.st(); S.autoRange = S.autoRange === 20 ? 50 : S.autoRange === 50 ? 100 : 20; G.save(); this.renderAutoBtn(); if (this.world.hero && this.world.hero.auto) { this.world.hero.anchor = this.world.hero.pos.clone(); this.world.vfx.ring(this.world.hero.pos, '#ffd23f', Math.min(30, S.autoRange), 0.8); } if (this.tab === 'map') this.refreshTab(); sfx('click'); },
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
    sellWeaker() { const S = G.st(); const weak = S.bag.filter((it) => it.hero === S.hero && !it.special && !G.isBetter(it)); weak.forEach((it) => G.sell(it)); if (weak.length) { sfx('coin'); this.toast(`+${weak.length} ${t('sell')}`, 'gold'); } this.refreshTab(); },
    charm(id) { G.toggleCharm(id); this.world.refreshStats(); this.refreshTab(); },
    learn(arg) { const [id, n] = arg.split('-'); if (G.learnSkill(id, n === 'max' ? 99 : +n)) { sfx('click'); this.renderSkillbar(); this.refreshTab(); } },
    barToggle(id) { const bar = G.H().bar; const i = bar.indexOf(id); if (i >= 0) bar.splice(i, 1); else if (G.skillRank(id) && bar.length < 5) bar.push(id); G.save(); this.renderSkillbar(); this.refreshTab(); },
    resetSkills() { G.resetSkills(); this.renderSkillbar(); this.refreshTab(); },
    switchHero(id) { this.confirmModal(`${t('switchHero')}: ${HEROES[id].name}?`, t('switchNote'), () => { G.switchHero(id); this.world.buildHero(); this.renderHUD(); this.renderSkillbar(); this.refreshTab(); }); },
    skin(id) { if (G.buySkin(id)) { this.world.buildHero(); this.refreshTab(); this.refreshWallet(); sfx('rare'); } else this.toast(t('notEnough'), 'bad'); },
    petSub(arg) { this.petSub = arg; this.refreshTab(); sfx('click'); },
    hatch(id) {
      const e = EGGS.find((x) => x.id === id), S = G.st(), tr = S.lang === 'tr';
      if (e && !(S.pets.eggs[id] > 0) && !this.hatchOk) {
        const p = PETS[e.pet], after = S.diamonds - e.cost;
        this.openModal(`<div class="buybox"><div class="bb-prev"><img class="grab-img" src="${ICON.pet[p.id]}" alt=""></div><h3>${esc(L(p))}</h3><p class="muted small">${esc(tr ? p.perkTr : p.perkEn)}</p>
          <div class="bb-price"><span>${tr ? 'Fiyat' : 'Price'}</span><b>${cur('diamond')}${fmt(e.cost)}</b></div><div class="bb-price"><span>${tr ? 'Kalan' : 'After'}</span><b class="${after < 0 ? 'bad' : ''}">${cur('diamond')}${fmt(Math.max(0, after))}</b></div>
          <div class="btns"><button class="btn ghost" data-a="close">${tr ? 'Vazgeç' : 'Cancel'}</button><button class="btn gold" ${after < 0 ? 'disabled' : ''} data-a="hatchGo:${id}">${tr ? 'Satın al' : 'Buy'}</button></div></div>`, 'pop');
        return;
      }
      this.actions.hatchGo.call(this, id);
    },
    hatchGo(id) { const p = G.hatch(id); if (p) { sfx('hatch'); this.world.buildPet(); this.hatchModal(p); this.refreshTab(); this.refreshWallet(); } else this.toast(t('notEnough'), 'bad'); },
    petActive(id) { G.st().pets.active = id; G.save(); this.world.buildPet(); this.world.refreshStats(); this.refreshTab(); },
    feed() { if (G.feedPet()) { sfx('coin'); this.world.buildPet(); this.refreshTab(); } else this.toast(t('notEnough'), 'bad'); },
    petGear(g) { if (G.upgradePetGear(g)) { sfx('forge'); this.world.refreshStats(); this.refreshTab(); } else this.toast(t('notEnough'), 'bad'); },
    travel(id) { this.closeModal(); this.world.loadRegion(id); G.save(); this.refreshTab(); },
    find() { if (this.world.goFindTarget()) { if (innerWidth <= innerHeight) { this.expanded = true; this.layout(); } } },
    cam(n) { this.world.camPreset(+n); this.refreshTab(); },
    camReset() { this.world.resetCamera(); sfx('click'); },
    range(n) { G.st().autoRange = +n; G.save(); this.refreshTab(); this.renderAutoBtn(); },
    claimMain() { if (G.claimMain()) { sfx('chest'); this.refreshTab(); this.refreshWallet(); if (this.modal.querySelector('.questbox')) this.questModal(); } },
    claimDaily(id) { if (G.claimDaily(id)) { sfx('chest'); this.refreshTab(); this.refreshWallet(); if (this.modal.querySelector('.questbox')) this.questModal(); } },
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
    setTimeout(() => { this.drawMinimap(); this.updateQuestTrack(); }, 0);
  }
  renderAutoBtn() { $('small', this.autoBtn).textContent = this.world.hero && this.world.hero.auto ? 'ON' : ''; const c = $('.range-chip', this.root); if (c) c.textContent = `◎ ${G.st().autoRange}m`; }
  renderSkillbar() {
    const bar = G.H().bar;
    const sks = G.heroSkills();
    this.skillbar.innerHTML = [0, 1, 2, 3, 4].map((i) => { const id = bar[i]; const sk = id && sks.find((s) => s.id === id);
      return sk ? `<button class="sk s${i}" data-i="${i}" data-a="cast:${id}"><img src="${skillIconRound(G.st().hero, sk)}" alt=""><i class="cd"></i><em></em><b class="ring"></b></button>` : `<button class="sk empty s${i}" data-a="tab:skills">${SVG.plus}</button>`; }).join('');
    $('.auto-skill').classList.toggle('on', G.H().auto);
    this.skBtns = [...this.skillbar.querySelectorAll('.sk:not(.empty)')].map((b) => ({ b, id: bar[+b.dataset.i], cd: b.querySelector('.cd'), em: b.querySelector('em') }));
  }
  refreshWallet() {
    const S = G.st();
    G.regenHammers();
    const w = this.root.querySelector('.wallet');
    // build each chip once and only change its number: replacing the nodes under a finger makes
    // iOS drop the tap (the button then seems dead)
    const chip = (k, icon, v) => { const el = w.querySelector(`[data-w=${k}]`); if (!el.firstElementChild) el.innerHTML = `${icon}<span class="v"></span>`; const t = el.querySelector('.v'); const sv = String(v); if (t.textContent !== sv) t.textContent = sv; };
    chip('gold', cur('gold'), fmt(S.gold));
    chip('diamonds', cur('diamond'), fmt(S.diamonds));
    chip('bag', '<i class="bagi">🎒</i>', S.bag.filter((it) => it.hero === S.hero).length);
    const free = G.skillPointsFree();
    $('.sp-dot', this.heroCard).hidden = free <= 0;
    $('.sp-dot', this.heroCard).textContent = free;
    const badge = (tab, on) => { const b = this.root.querySelector(`[data-tab=${tab}] .badge`); if (b) b.hidden = !on; };
    badge('skills', free > 0);
    const [qa, qb] = G.mainQuestProgress();
    badge('quests', (G.mainQuest() && qa >= qb) || DAILY.some((q) => !S.daily.claimed[q.id] && (S.daily.prog[q.stat] || 0) >= q.goal));
  }
  renderTarget(m) {
    const f = $('.target-frame');
    this.target = m;
    f.hidden = !m;
    if (m) { f.classList.toggle('boss', m.kind === 'boss'); f.classList.toggle('unique', m.kind === 'unique'); const gd = m.lvl - G.st().level; $('.tf-name', f).innerHTML = `<span style="color:${gd >= 5 ? '#ff5a5a' : gd >= 2 ? '#ffa24a' : 'inherit'}">Lv${m.lvl}</span> ${esc(L(m.name))}${m.kind === 'elite' ? ' ★' : m.kind === 'boss' ? ' ♛' : m.kind === 'unique' ? ' ☠' : ''}`; if (m.kind === 'boss' || m.kind === 'unique') playMusic('pulse'); }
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
    if (!this.expEl) this.expEl = $('.expbar', this.root);
    const ep = Math.min(1, S.exp / expNeed(S.level));
    this.expEl.firstElementChild.style.width = `${ep * 100}%`;
    if (this.frameN % 10 === 0) this.expEl.lastElementChild.textContent = `Lv ${S.level} · EXP ${(ep * 100).toFixed(2)}%`;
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
    if (this.frameN % 20 === 0) { this.fakeNoticeTick(); this.updateQuestTrack(); }
    if (this.frameN % 20 === 0) { this.refreshWallet(); this.drawMinimap();  }
  }
  drawMinimapBase() { this.mmBase = null; }
  drawMinimap() {
    const c = this.minimap, g = c.getContext('2d'), w = this.world;
    const S = 220, view = 62, sc = (S / 2 - 6) / view;
    const cx = w.hero ? w.hero.pos.x : 0, cz = w.hero ? w.hero.pos.z : 0;
    const P = (x, z) => [S / 2 + (x - cx) * sc, S / 2 + (z - cz) * sc];
    g.clearRect(0, 0, S, S);
    g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = w.region ? w.region.ground[1] : '#333'; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, S, S);
    if (w.pathPts) { g.strokeStyle = w.region.path; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); w.pathPts.forEach((p, i) => { const [x, y] = P(p.x, p.z); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
    if (w.hero && w.hero.auto && w.hero.anchor) { const [x, y] = P(w.hero.anchor.x, w.hero.anchor.z); g.strokeStyle = 'rgba(255,210,63,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, G.st().autoRange * sc, 0, Math.PI * 2); g.stroke(); }
    for (const ch of w.chests) if (ch.obj.visible) { const [x, y] = P(ch.x, ch.z); g.fillStyle = '#ffd23f'; g.fillRect(x - 3, y - 3, 6, 6); }
    for (const m of w.mobs) { if (m.state === 'dead') continue; const [x, y] = P(m.pos.x, m.pos.z); if (x < -10 || y < -10 || x > S + 10 || y > S + 10) continue; g.fillStyle = m.kind === 'unique' ? '#ff6ad5' : m.kind === 'boss' ? '#ff3b6a' : m.kind === 'elite' ? '#ffae2b' : '#ff6a6a'; g.beginPath(); g.arc(x, y, m.kind === 'boss' || m.kind === 'unique' ? 6 : m.kind === 'elite' ? 4 : 2.6, 0, Math.PI * 2); g.fill(); if (m.kind === 'unique') { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); } }
    for (const m of w.mobs) { if (m.kind !== 'unique' || m.state === 'dead') continue; const dx = m.pos.x - cx, dz = m.pos.z - cz, d = Math.hypot(dx, dz); if (d * sc < S / 2 - 8) continue; const x = S / 2 + (dx / d) * (S / 2 - 14), y = S / 2 + (dz / d) * (S / 2 - 14); g.fillStyle = '#ff6ad5'; g.font = '900 18px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('☠', x, y); }
    { const r = w.region; const lab = $('.mm-label', this.root); if (lab && r && lab.dataset.r !== r.id) { lab.dataset.r = r.id; lab.textContent = L(r); } }
    if (w.hero && w.camCtl) { const [x, y] = P(w.hero.pos.x, w.hero.pos.z); const a = Math.atan2(-Math.cos(w.camCtl.yaw), -Math.sin(w.camCtl.yaw)); const gr = g.createRadialGradient(x, y, 4, x, y, 70); gr.addColorStop(0, 'rgba(255,240,190,0.38)'); gr.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 70, a - 0.55, a + 0.55); g.closePath(); g.fill(); }
    { const xy = $('.mm-xy', this.root); if (xy && w.hero) xy.textContent = `${Math.round(w.hero.pos.x)}, ${Math.round(-w.hero.pos.z)}`; }
    if (w.hero) { const [x, y] = P(w.hero.pos.x, w.hero.pos.z); g.fillStyle = '#5fe08a'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5.5, 0, Math.PI * 2); g.fill(); g.stroke(); }
    g.restore();
    g.strokeStyle = 'rgba(255,215,120,0.8)'; g.lineWidth = 3; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.stroke();
  }
  shopDef(kind, id) { return (kind === 'costume' ? SKINS : kind === 'wing' ? WINGS : kind === 'weapon' ? SPECIALS : kind === 'grab' ? GRAB_PETS : BOOSTS).find((x) => x.id === id); }
  kindName(kind) { const tr = G.st().lang === 'tr'; return { costume: tr ? 'Kostüm' : 'Costume', wing: tr ? 'Kanat' : 'Wings', weapon: tr ? 'Özel silah · seviyenle güçlenir' : 'Special weapon · scales with your level', grab: tr ? 'Toplayıcı yoldaş' : 'Collector pet', boost: tr ? 'Takviye' : 'Boost' }[kind]; }
  previewOf(kind, d) {
    if (kind === 'costume') return `<span class="sw-big ${d.rainbow ? 'rainbow' : ''}" style="--t:${d.tint || '#bbb'};--g:${d.glow || '#666'}"></span>`;
    if (kind === 'wing') { this.wingImg ||= {}; if (d.id !== 'none' && !this.wingImg[d.id]) this.wingImg[d.id] = wingTexture(d).image.toDataURL(); return `<span class="wing-pic">${d.id === 'none' ? '∅' : `<img class="flip" src="${this.wingImg[d.id]}" alt=""><img src="${this.wingImg[d.id]}" alt="">`}</span>`; }
    if (kind === 'weapon') return `<span class="wpic"><img src="${ICON.weapon[G.st().hero][d.variant >= 2 ? 1 : 0]}" style="filter:drop-shadow(0 0 12px ${d.color})" alt=""></span>`;
    if (kind === 'grab') return `<img class="grab-img" src="${ICON.grab[d.id]}" alt="" style="filter:drop-shadow(0 0 12px ${d.emissive})">`;
    return `<span class="bpic">${d.icon}</span>`;
  }
  doBuy(kind, id, owned = false) {
    let ok = false;
    if (kind === 'costume') ok = G.buySkin(id);
    else if (kind === 'wing') ok = G.buyWing(id);
    else if (kind === 'weapon') ok = !!G.buySpecial(id);
    else if (kind === 'grab') ok = G.buyGrab(id);
    else if (kind === 'boost') ok = G.buyBoost(id);
    if (!ok) { this.toast(t('notEnough'), 'bad'); return; }
    const d = this.shopDef(kind, id), tr = G.st().lang === 'tr';
    if (kind === 'grab') this.world.buildGrab();
    else if (kind !== 'boost') { this.world.buildHero(); this.world.vfx.pillar(this.world.hero.pos, '#ffd23f', 8, 0.9, 1); }
    this.refreshWallet(); this.refreshTab();
    sfx(owned ? 'click' : 'evolve');
    if (owned) { this.toast(`✓ ${L(d)}`, 'gold'); this.shopModal(kind); return; }
    const msg = kind === 'boost' ? (tr ? 'Etkinleştirildi' : 'Activated') : kind === 'grab' ? (tr ? 'Yanında, eşyaları toplayacak' : 'Now following you and collecting loot') : (tr ? 'Satın alındı ve kuşanıldı' : 'Purchased and equipped');
    this.openModal(`<div class="buybox done"><div class="bb-ok">${SVG.check}</div><div class="bb-prev">${this.previewOf(kind, d)}</div><h3>${esc(L(d))}</h3><p class="good">${msg}</p>
      <div class="btns"><button class="btn ghost" data-a="shop:${kind}">${tr ? 'Mağazaya dön' : 'Back to shop'}</button><button class="btn gold" data-a="close">${tr ? 'Tamam' : 'OK'}</button></div></div>`, 'pop');
  }
  questModal() {
    const tr = G.st().lang === 'tr';
    this.openModal(`<div class="questbox"><div class="bm-head"><h3>📜 ${tr ? 'Görevler' : 'Quests'}</h3><button class="bm-x" data-a="close" aria-label="close">${SVG.close}</button></div>${this.tabQuests()}</div>`, 'quest-ov');
  }
  updateQuestTrack() {
    const el = $('.qtrack', this.root); if (!el) return;
    const S = G.st(), q = G.mainQuest(), tr = S.lang === 'tr';
    const [a, b] = G.mainQuestProgress();
    const ready = (q && a >= b) || DAILY.some((d) => !S.daily.claimed[d.id] && (S.daily.prog[d.stat] || 0) >= d.goal);
    const html = q ? `<b>${tr ? 'Ana görev' : 'Main quest'}${ready ? ' <i>!</i>' : ''}</b><span>${esc(L(q))}</span><em style="--p:${Math.min(100, (a / b) * 100)}%">${Math.min(a, b)}/${b}</em>` : `<b>${tr ? 'Görevler' : 'Quests'}</b>`;
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
    el.classList.toggle('ready', !!ready);
    const dot = $('.hbtn.quest .qdot', this.root); if (dot) dot.hidden = !ready;
  }
  tpCost() { return 20 + G.st().level * 4; }
  bigMap() {
    const w = this.world, S = G.st(), tr = S.lang === 'tr', r = w.region;
    this.openModal(`<div class="bigmap"><div class="bm-head"><div><h3>${esc(L(r))}</h3><span class="muted small">Lv ${r.min}–${r.max}</span></div><button class="bm-x" data-a="close" aria-label="close">${SVG.close}</button></div>
      <div class="bm-regions">${REGIONS.map((x) => { const open = G.regionUnlocked(x), here = x.id === r.id; return `<button class="${here ? 'on' : ''} ${open ? '' : 'locked'}" style="--g:${x.glow}" ${open && !here ? `data-a="travel:${x.id}"` : ''}>${open ? '' : '🔒 '}${esc(L(x))}<small>Lv ${x.min}–${x.max}</small></button>`; }).join('')}</div>
      <div class="bm-wrap"><canvas class="bm" width="760" height="760"></canvas><div class="bm-pop" hidden></div></div>
      <p class="muted small center">${tr ? 'Gitmek istediğin yere dokun · ☠ özel canavar · ♛ boss' : 'Tap where you want to go · ☠ unique · ♛ boss'}</p></div>`, 'map-ov');
    const cv = this.modal.querySelector('.bm'), pop = this.modal.querySelector('.bm-pop');
    const Wm = HALF * 2 + 40, N = cv.width;
    const P = (x, z) => [(x / Wm + 0.5) * N, (z / Wm + 0.5) * N];
    const draw = (mark) => {
      const g = cv.getContext('2d');
      const img = w.ground && w.ground.material.map && w.ground.material.map.image;
      g.fillStyle = r.ground[1]; g.fillRect(0, 0, N, N);
      if (img) g.drawImage(img, 0, 0, N, N);
      const vg = g.createRadialGradient(N / 2, N / 2, N * 0.3, N / 2, N / 2, N * 0.72); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,5,15,0.65)'); g.fillStyle = vg; g.fillRect(0, 0, N, N);
      const [ex0, ez0] = P(-HALF, -HALF), [ex1, ez1] = P(HALF, HALF); g.strokeStyle = 'rgba(255,215,140,0.35)'; g.lineWidth = 3; g.setLineDash([10, 8]); g.strokeRect(ex0, ez0, ex1 - ex0, ez1 - ez0); g.setLineDash([]);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const m of w.mobs) { if (m.state === 'dead' || m.kind === 'unique' || m.kind === 'boss') continue; const [x, y] = P(m.pos.x, m.pos.z); g.fillStyle = m.kind === 'elite' ? '#ffae2b' : 'rgba(255,90,90,0.9)'; g.beginPath(); g.arc(x, y, m.kind === 'elite' ? 5 : 3.2, 0, 6.3); g.fill(); }
      for (const c of w.chests) if (c.obj.visible) { const [x, y] = P(c.x, c.z); g.fillStyle = '#ffd23f'; g.strokeStyle = '#5a3a10'; g.lineWidth = 2; g.fillRect(x - 6, y - 5, 12, 10); g.strokeRect(x - 6, y - 5, 12, 10); }
      const icon = (x, y, ch, col, label, size = 26) => { g.font = `900 ${size}px sans-serif`; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(ch, x, y); g.fillStyle = col; g.fillText(ch, x, y); if (label) { g.font = '800 17px -apple-system, system-ui, sans-serif'; g.lineWidth = 4; g.strokeText(label, x, y + size * 0.85); g.fillText(label, x, y + size * 0.85); } };
      { const [x, y] = P(w.arena.x, w.arena.z); const b = w.mobs.find((m) => m.kind === 'boss'); icon(x, y, '♛', '#ffcf5a', b ? `${L(b.name)} · Lv ${b.lvl}` : ''); }
      { const [x, y] = P(w.entrance.x, w.entrance.z); icon(x, y, '⛩', '#cfe8ff', tr ? 'Giriş' : 'Gate', 22); }
      for (const m of w.mobs) if (m.kind === 'unique' && m.state !== 'dead') { const [x, y] = P(m.pos.x, m.pos.z); icon(x, y, '☠', '#ff6ad5', `${L(m.name)} · Lv ${m.lvl}`); }
      if (w.hero) { const [x, y] = P(w.hero.pos.x, w.hero.pos.z); g.save(); g.translate(x, y); g.rotate(-w.hero.yaw + Math.PI); g.fillStyle = '#5fe08a'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.fill(); g.stroke(); g.restore(); }
      if (mark) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(mark[0], mark[1], 14, 0, 6.3); g.stroke(); g.beginPath(); g.moveTo(mark[0] - 20, mark[1]); g.lineTo(mark[0] + 20, mark[1]); g.moveTo(mark[0], mark[1] - 20); g.lineTo(mark[0], mark[1] + 20); g.stroke(); }
    };
    draw();
    cv.addEventListener('click', (e) => {
      const rc = cv.getBoundingClientRect();
      const px = ((e.clientX - rc.left) / rc.width) * N, py = ((e.clientY - rc.top) / rc.height) * N;
      const x = Math.max(-HALF + 2, Math.min(HALF - 2, (px / N - 0.5) * Wm)), z = Math.max(-HALF + 2, Math.min(HALF - 2, (py / N - 0.5) * Wm));
      draw([px, py]);
      const dist = w.hero ? Math.round(Math.hypot(x - w.hero.pos.x, z - w.hero.pos.z)) : 0;
      pop.hidden = false;
      pop.style.left = `${Math.min(70, Math.max(30, ((e.clientX - rc.left) / rc.width) * 100))}%`; pop.style.top = `${Math.min(80, Math.max(12, ((e.clientY - rc.top) / rc.height) * 100))}%`;
      pop.innerHTML = `<small>${dist} m</small><button class="btn sm" data-a="mapWalk:${x.toFixed(1)},${z.toFixed(1)}">${SVG.walk}${tr ? 'Yürü' : 'Walk'}</button><button class="btn sm gold" data-a="mapTp:${x.toFixed(1)},${z.toFixed(1)}">${SVG.portal}${tr ? 'Işınlan' : 'Teleport'} · ${cur('gold')}${this.tpCost()}</button>`;
    });
  }
  // ---- loot / exp log in a small box at the bottom right
  log(text, color = '#ffe9a0') {
    const box = $('.lootlog', this.root);
    if (!box) return;
    const d = document.createElement('div'); d.style.color = color; d.textContent = text;
    box.appendChild(d);
    while (box.children.length > 5) box.firstChild.remove();
    box.classList.add('on'); clearTimeout(this.logT); this.logT = setTimeout(() => box.classList.remove('on'), 6000);
  }
  // ---- global notices (Silkroad-style), real and from other "players"
  notice(n) {
    const box = $('.notices', this.root);
    if (!box) return;
    const tr = G.st().lang === 'tr';
    const nm = `<b style="color:${n.color || '#ff8ae0'}">${esc(L(n.name))}</b>`;
    let html;
    if (n.kind === 'spawn') html = tr ? `☠ ${nm} ${esc(L(n.region))} bölgesinde belirdi!` : `☠ ${nm} has appeared in ${esc(L(n.region))}!`;
    else if (n.found) html = tr ? `✦ <b class="pl">${esc(n.player)}</b> ${nm} buldu!` : `✦ <b class="pl">${esc(n.player)}</b> found ${nm}!`;
    else if (n.kind === 'kill') html = tr ? `♛ <b class="pl">${esc(n.player)}</b>, ${nm} canavarını öldürdü!` : `♛ <b class="pl">${esc(n.player)}</b> has slain ${nm}!`;
    else html = n.html;
    const d = document.createElement('div'); d.className = `notice ${n.kind}`; d.innerHTML = html;
    box.appendChild(d);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 5200);
    setTimeout(() => d.remove(), 5800);
    if (n.kind === 'kill' && n.player === G.playerName()) sfx('evolve'); else sfx('rare');
  }
  fakeNoticeTick() {
    const now = performance.now();
    if (!this.nextFake) { this.nextFake = now + 25000 + Math.random() * 30000; return; }
    if (now < this.nextFake) return;
    this.nextFake = now + 50000 + Math.random() * 70000;
    const who = PLAYER_NAMES[Math.floor(Math.random() * PLAYER_NAMES.length)];
    const r = REGIONS[Math.floor(Math.random() * REGIONS.length)];
    const tr = G.st().lang === 'tr';
    const roll = Math.random();
    if (roll < 0.65) {
      const u = UNIQUES[r.id][Math.floor(Math.random() * UNIQUES[r.id].length)];
      if (this.world.region && r.id === this.world.region.id) return; // never "steal" a monster that is in your own region
      this.notice({ kind: 'kill', player: who, name: { en: u[1], tr: u[2] }, color: u[4] });
    } else if (roll < 0.85) {
      this.notice({ kind: 'forge', html: `✦ <b class="pl">${esc(who)}</b> ${tr ? 'Mitik bir eşya buldu!' : 'found a Mythic item!'}` });
    } else {
      const sp = SPECIALS[Math.floor(Math.random() * SPECIALS.length)];
      const n = 12 + Math.floor(Math.random() * 10);
      this.notice({ kind: 'forge', html: tr ? `⚔ <b class="pl">${esc(who)}</b>, <b style="color:${sp.color}">${esc(L(sp))}</b> silahını +${n} yaptı!` : `⚔ <b class="pl">${esc(who)}</b> upgraded <b style="color:${sp.color}">${esc(L(sp))}</b> to +${n}!` });
    }
  }
  // ---- gem shop
  shopModal(tab = 'costume') {
    this.shopTab = tab;
    const S = G.st(), h = G.H();
    const tabs = [['costume', t('costumes')], ['wing', t('wings')], ['weapon', t('weapons')], ['grab', S.lang === 'tr' ? 'Toplayıcı' : 'Collector'], ['boost', t('boosts')]];
    const price = (c) => `<span class="price">${cur('diamond')}${fmt(c)}</span>`;
    const AURA = { stars: '✦', frost: '❄', leaf: '❦', flame: '🔥', bubble: '◌', petal: '✿', void: '◉', spark: 'ϟ', gold: '♛', ember: '✹', prism: '◈' };
    let cards = '';
    if (tab === 'costume') cards = SKINS.map((k) => { const own = S.skinsOwned.includes(k.id), on = h.skin === k.id;
      return `<button class="sh-card ${on ? 'on' : ''}" data-k="costume~${k.id}" data-a="shopSel:costume~${k.id}"><span class="sw-big ${k.rainbow ? 'rainbow' : ''}" style="--t:${k.tint || '#bbb'};--g:${k.glow || '#666'}"><i>${AURA[k.aura] || '◇'}</i></span><b>${esc(L(k))}</b>${on ? `<small class="ok">${t('inUse')}</small>` : own ? `<small>${t('use')}</small>` : price(k.cost)}</button>`; }).join('');
    else if (tab === 'wing') { this.wingImg ||= {}; cards = WINGS.map((w) => { const own = S.wingsOwned.includes(w.id), on = (h.wing || 'none') === w.id;
      if (w.id !== 'none' && !this.wingImg[w.id]) this.wingImg[w.id] = wingTexture(w).image.toDataURL();
      return `<button class="sh-card ${on ? 'on' : ''}" data-k="wing~${w.id}" data-a="shopSel:wing~${w.id}"><span class="wing-pic">${w.id === 'none' ? '∅' : `<img class="flip" src="${this.wingImg[w.id]}" alt=""><img src="${this.wingImg[w.id]}" alt="">`}</span><b>${esc(L(w))}</b>${on ? `<small class="ok">${t('inUse')}</small>` : own ? `<small>${t('use')}</small>` : price(w.cost)}</button>`; }).join(''); }
    else if (tab === 'weapon') cards = SPECIALS.map((sp) => { const icon = ICON.weapon[S.hero][sp.variant >= 2 ? 1 : 0];
      const extra = [`+${Math.round((sp.atk - 1) * 100)}% ${t('atk')}`, sp.crit ? `+${Math.round(sp.crit * 100)}% ${t('crit')}` : '', sp.aspd ? `+${Math.round(sp.aspd * 100)}% ${t('aspd')}` : '', sp.lifesteal ? `+${Math.round(sp.lifesteal * 100)}% ${t('lifesteal')}` : ''].filter(Boolean).join(' · ');
      return `<button class="sh-card weapon" data-k="weapon~${sp.id}" data-a="shopSel:weapon~${sp.id}" style="--sc:${sp.color}"><span class="wpic"><img src="${icon}" style="filter:drop-shadow(0 0 10px ${sp.color})" alt=""></span><b style="color:${sp.color}">${esc(L(sp))}</b><small class="muted">${extra}</small>${price(sp.cost)}</button>`; }).join('');
    else if (tab === 'grab') cards = this.grabCards();
    else cards = BOOSTS.map((b) => { const left = b.boost ? G.boostLeft(b.boost) : 0;
      return `<button class="sh-card" data-a="shopBuy:boost~${b.id}"><span class="bpic">${b.icon}</span><b>${esc(L(b))}</b>${left ? `<small class="ok">${Math.ceil(left / 60000)} ${S.lang === 'tr' ? 'dk' : 'min'} ${t('active2')}</small>` : ''}${price(b.cost)}</button>`; }).join('');
    this.openModal(`<div class="shop"><div class="shop-head"><h3>${t('shop')}</h3><span class="gem-bal">${cur('diamond')}${fmt(S.diamonds)}</span></div>
      <div class="seg shop-tabs">${tabs.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-a="shop:${k}">${l}</button>`).join('')}</div>
      ${tab === 'weapon' ? `<p class="muted small">${t('specialNote')} · ${HEROES[S.hero].name}</p>` : tab === 'wing' ? `<p class="muted small">${t('wingNote')}</p>` : ''}
      ${['costume', 'wing', 'weapon'].includes(tab) ? `<div class="stage-wrap"><div class="stage-slot"></div><div class="stage-bar"><div><b class="sb-name"></b><small class="sb-sub"></small></div><button class="btn gold sb-btn"></button></div></div>` : ''}
      <div class="shop-grid">${cards}</div>
      <div class="btns"><button class="btn primary" data-a="close">${t('close')}</button></div></div>`, 'shop-ov');
    if (['costume', 'wing', 'weapon'].includes(tab)) {
      this.showcase ||= new Showcase();
      this.modal.querySelector('.stage-slot').appendChild(this.showcase.canvas);
      this.sel ||= {};
      const cur0 = tab === 'costume' ? h.skin || 'default' : tab === 'wing' ? h.wing || 'none' : (G.specialDef(h.equip.weapon) || SPECIALS[0]).id;
      this.updateStage(tab, this.sel[tab] || cur0);
    }
  }
  updateStage(kind, id) {
    const S = G.st(), h = G.H(), tr = S.lang === 'tr';
    const def = this.shopDef(kind, id); if (!def) return;
    this.sel[kind] = id;
    const owned = kind === 'costume' ? S.skinsOwned.includes(id) : kind === 'wing' ? S.wingsOwned.includes(id) : false;
    const inUse = (kind === 'costume' && (h.skin || 'default') === id) || (kind === 'wing' && (h.wing || 'none') === id) || (kind === 'weapon' && G.specialDef(h.equip.weapon) && G.specialDef(h.equip.weapon).id === id);
    const box = this.modal.querySelector('.stage-wrap'); if (!box) return;
    box.querySelector('.sb-name').textContent = L(def);
    box.querySelector('.sb-sub').textContent = kind === 'weapon' ? t('specialNote') : this.kindName(kind);
    const btn = box.querySelector('.sb-btn');
    btn.disabled = inUse;
    btn.innerHTML = inUse ? `✓ ${t('inUse')}` : owned || !def.cost ? t('use') : `${tr ? 'Satın al' : 'Buy'} · ${cur('diamond')}${fmt(def.cost)}`;
    btn.dataset.a = `shopBuy:${kind}~${id}`;
    this.modal.querySelectorAll('.sh-card[data-k]').forEach((c) => c.classList.toggle('sel', c.dataset.k === `${kind}~${id}`));
    const skin = kind === 'costume' ? def : SKINS.find((x) => x.id === h.skin);
    const wing = kind === 'wing' ? def : WINGS.find((x) => x.id === h.wing);
    const special = kind === 'weapon' ? def : G.specialDef(h.equip.weapon);
    this.showcase.show(S.hero, { skin, wing, special });
  }
  giftModal(n) {
    this.openModal(`<div class="hatch gift"><div class="burst" style="--c:#7fd8ff"></div><img src="${ICON.diamond}" alt=""><h3>${t('gift')}</h3><div class="gift-amt">+${fmt(n)}</div><p class="muted">${t('giftText')}</p>
      <div class="btns"><button class="btn gold" data-a="shop:costume">${t('openShop')}</button><button class="btn ghost" data-a="close">${t('close')}</button></div></div>`, 'pop');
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
    const fn = { forge: this.tabHero, hero: this.tabHero, bag: this.tabBag, skills: this.tabSkills, pet: this.tabPet, map: this.tabMap, quests: this.tabQuests }[this.tab];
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
      <div class="lbl">${t('appearance')}</div>
      <div class="look-row">${(() => { const k = SKINS.find((x) => x.id === G.H().skin) || SKINS[0]; const w = WINGS.find((x) => x.id === (G.H().wing || 'none')) || WINGS[0]; return `<button class="look" data-a="shop:costume"><span class="sw-big ${k.rainbow ? 'rainbow' : ''}" style="--t:${k.tint || '#bbb'};--g:${k.glow || '#666'}"></span><span><small>${t('costumes')}</small><b>${esc(L(k))}</b></span></button><button class="look" data-a="shop:wing"><span class="sw-big" style="--t:${w.c1 || '#555'};--g:${w.c2 || '#333'}"></span><span><small>${t('wings')}</small><b>${esc(L(w))}</b></span></button>`; })()}
        <button class="btn gold shop-cta" data-a="shop:weapon">${cur('diamond')} ${t('shop')}</button></div>
      <div class="lbl">${t('switchHero')} <span class="muted small">${t('switchNote')}</span></div>
      ${['m', 'f'].map((gd) => `<div class="glabel">${gd === 'm' ? '♂ ' + t('male') : '♀ ' + t('female')}</div><div class="heroes">${HERO_IDS.filter((id) => HEROES[id].gender === gd).map((id) => `<button class="hpick ${id === S.hero ? 'on' : ''}" ${id === S.hero ? '' : `data-a="switchHero:${id}"`}><img src="${ICON.hero[id]}" alt=""><b>${HEROES[id].name}</b><small>${L(HEROES[id].cls)}</small></button>`).join('')}</div>`).join('')}
    </div>`;
  }
  // ---- bag
  tabBag() {
    const S = G.st();
    const mine = S.bag.filter((it) => it.hero === S.hero).sort((a, b) => G.itemPower(b) - G.itemPower(a));
    const others = S.bag.length - mine.length;
    return `<div class="bag">
      <div class="row-between"><div class="lbl">${t('gear')} (${mine.length})${others ? ` <span class="muted small">+${others} other heroes</span>` : ''}</div><button class="btn sm" data-a="sellWeaker">${t('sellWeaker')}</button></div>
      <div class="toggles"><button class="tg ${S.lootAuto.equip ? 'on' : ''}" data-a="lootToggle:equip">${S.lang === 'tr' ? 'Daha iyisini oto kuşan' : 'Auto-equip better'}</button><button class="tg ${S.lootAuto.sell ? 'on' : ''}" data-a="lootToggle:sell">${S.lang === 'tr' ? 'Zayıfları oto sat' : 'Auto-sell weaker'}</button></div>
      <div class="grid">${mine.map((it) => itemCard(it, G.isBetter(it) ? '<span class="cmp up">▲</span>' : '').replace('data-item', `data-a="item:${it.id}" data-item`)).join('') || `<p class="muted">${t('empty')}</p>`}</div>
      <div class="lbl">${t('charms')} (${S.charms.equipped.length}/2)</div>
      <div class="charms">${CHARMS.map((c) => { const lvl = S.charms.owned[c.id] || 0; const on = S.charms.equipped.includes(c.id); return `<button class="charm ${lvl ? '' : 'locked'} ${on ? 'on' : ''}" ${lvl ? `data-a="charm:${c.id}"` : ''}><img src="${charmIcon(lvl ? c.color : '#555')}" alt=""><b>${L(c)}</b><small>${lvl ? `Lv${lvl} · +${(c.val * (1 + 0.25 * (lvl - 1)) * 100).toFixed(0)}% ${t(c.stat)}` : L(REGIONS.find((r) => r.id === c.region))}</small></button>`; }).join('')}</div>
      <div class="lbl">${t('materials')}</div>
      <div class="mats"><span>${cur('gold')}${fmt(S.gold)}</span><span>${cur('diamond')}${fmt(S.diamonds)}</span><span>${cur('iron')}${fmt(S.iron)}</span><span>${cur('ore')}${fmt(S.ore)}</span></div>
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
  grabCards() {
    const S = G.st();
    return GRAB_PETS.map((g) => { const own = S.grab.owned.includes(g.id), on = S.grab.active === g.id;
      return `<button class="sh-card grabc ${on ? 'on' : ''}" data-a="grab:${g.id}" style="--sc:${g.emissive}"><img class="grab-img" src="${ICON.grab[g.id]}" alt="" style="filter:drop-shadow(0 0 10px ${g.emissive})"><b>${esc(L(g))}</b><small class="muted">${g.radius}m${g.gold ? ` · +${Math.round(g.gold * 100)}% ${S.lang === 'tr' ? 'altın' : 'gold'}` : ''}</small>${on ? `<small class="ok">${t('active')}</small>` : own ? `<small>${t('use')}</small>` : `<span class="price">${cur('diamond')}${fmt(g.cost)}</span>`}</button>`; }).join('');
  }
  tabPet() {
    const S = G.st(), tr = S.lang === 'tr', sub = this.petSub || 'battle';
    const head = `<div class="seg pet-sub"><button class="${sub === 'battle' ? 'on' : ''}" data-a="petSub:battle">⚔ ${tr ? 'Saldırı yoldaşı' : 'Battle pet'}</button><button class="${sub === 'grab' ? 'on' : ''}" data-a="petSub:grab">🎒 ${tr ? 'Toplayıcı' : 'Collector'}</button></div>`;
    if (sub === 'grab') return `<div class="pets">${head}<p class="muted small">${tr ? 'Toplayıcılar yere düşen eşyaları çantana getirir. Seviyeleri yoktur, elmasla alınır.' : 'Collectors bring dropped loot to your bag. They have no levels and are bought with gems.'}</p><div class="shop-grid grab-row">${this.grabCards()}</div></div>`;
    const ap = G.activePet();
    let top = `<p class="muted center">${t('noPet')}</p>`;
    if (ap) {
      const d = ap.data, stg = G.petStage(d.lvl), need = G.petExpNeed(d.lvl), ex = d.exp || 0;
      top = `<div class="pet-hero" style="--pc:${ap.def.emissive}"><img class="pet-big" src="${ICON.pet[ap.id]}" alt="">
        <div class="ph-info"><div class="h-name">${esc(L(ap.def))}</div><div class="muted small">${esc(L(stg))} · ${t('level')} ${d.lvl}/100</div>
          <div class="bar xp big"><i style="width:${Math.min(100, (ex / need) * 100)}%"></i><em>${fmt(ex)} / ${fmt(need)} EXP</em></div>
          <div class="ph-stats"><span>${t('atk')} <b>${fmt(G.petAtk(ap))}</b></span><span>✦ ${esc(tr ? ap.def.perkTr : ap.def.perkEn)}</span></div>
          <div class="muted small">${tr ? 'Öldürdüğün canavarlardan TP alıp seviye atlar.' : 'Gains EXP from every monster you slay.'}</div></div></div>`;
    }
    const owned = Object.keys(S.pets.owned);
    const mine = owned.length > 1 ? `<div class="lbl">${tr ? 'Yoldaşlarım' : 'My pets'}</div><div class="pet-row">${owned.map((id) => `<button class="pcard ${S.pets.active === id ? 'on' : ''}" ${S.pets.active === id ? '' : `data-a="petActive:${id}"`}><img src="${ICON.pet[id]}" alt=""><b>${esc(L(PETS[id]))}</b><small>Lv ${S.pets.owned[id].lvl}${S.pets.active === id ? ` · ${t('active')}` : ''}</small></button>`).join('')}</div>` : '';
    const fresh = EGGS.filter((e) => !S.pets.owned[e.pet]);
    const shop = fresh.length ? `<div class="lbl">${tr ? 'Yeni yoldaş' : 'New pets'}</div><div class="pet-row">${fresh.map((e) => { const p = PETS[e.pet], free = (S.pets.eggs[e.id] || 0) > 0; return `<button class="pcard" data-a="hatch:${e.id}"><img src="${ICON.pet[p.id]}" alt=""><b>${esc(L(p))}</b><small>${free ? t('free') : `${cur('diamond')}${e.cost}`}</small></button>`; }).join('')}</div>` : '';
    return `<div class="pets">${head}${top}${mine}${shop}</div>`;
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
      <div class="row-between"><span class="muted small">${t('autoRange')}</span><div class="seg">${[20, 50, 100].map((r) => `<button class="${S.autoRange === r ? 'on' : ''}" data-a="range:${r}">${r}m</button>`).join('')}</div></div>
      <div class="lbl">☠ ${t('uniques')}</div>
      <div class="uniq">${(this.world.uniques || []).map((u) => { const m = u.mob; const alive = m && m.state !== 'dead'; const left = Math.max(0, Math.ceil(u.at - this.world.t)); return `<div class="uq ${alive ? 'alive' : ''}" style="--c:${u.def[4]}"><b>${esc(S.lang === 'tr' ? u.def[2] : u.def[1])}</b><small>Lv ${(curR ? curR.min : 1) + u.def[3]}</small><span>${alive ? '● ' + (S.lang === 'tr' ? 'Dolaşıyor' : 'Roaming') : `⏳ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</span></div>`; }).join('')}</div>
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
      <div class="set"><span>${t('playerName')}</span><input class="pname" maxlength="16" value="${esc(S.playerName || '')}" placeholder="${esc(HEROES[S.hero].name)}"></div>
      <div class="set"><span>${t('language')}</span>${seg('lang', [['en', 'English'], ['tr', 'Türkçe']])}</div>
      <div class="set"><span>${t('music')}</span>${seg('music', [[true, 'On'], [false, 'Off']])}</div>
      <div class="set"><span>${t('sound')}</span>${seg('sfx', [[true, 'On'], [false, 'Off']])}</div>
      <div class="set"><span>${t('graphics')}<br><small class="muted">${S.lang === 'tr' ? 'Değişiklik oyunu yeniden açınca tam uygulanır' : 'Fully applies after reopening the game'}</small></span>${seg('quality', [['auto', 'Auto'], ['low', 'Low'], ['high', 'High']])}</div>
      <div class="set"><span>FPS<br><small class="muted">${S.lang === 'tr' ? '30 = serin & pil dostu · 60 = daha akıcı' : '30 = cooler & saves battery · 60 = smoother'}</small></span>${seg('fps', [['auto', 'Auto'], ['30', '30'], ['60', '60']])}</div>
      <div class="set"><span>${S.lang === 'tr' ? 'Tam ekran düzeltmesi' : 'Full-screen fix'}<br><small class="muted">${S.lang === 'tr' ? 'Altta boş şerit kalırsa dene' : 'Try if a strip stays empty at the bottom'}</small></span>${seg('fullfix', [[true, 'On'], [false, 'Off']])}</div>
      <div class="set"><span>${t('resetProgress')}</span><button class="btn sm" data-reset>${t('resetProgress')}</button></div>
      <p class="small muted diag">${window.__viewportInfo ? esc(window.__viewportInfo()) : ''}</p>
      <p class="credits small muted">${t('credits')}: characters, monsters & props — KayKit by Kay Lousberg (CC0). Fox model — PixelMannen (CC0), rig/animation by tomkranis (CC-BY 4.0). Music & sound synthesised in-game.</p>
      <div class="btns"><button class="btn primary" data-a="close">${t('close')}</button></div>`);
    const pn = this.modal.querySelector('.pname');
    if (pn) pn.addEventListener('change', () => { S.playerName = pn.value.replace(/[<>]/g, '').slice(0, 16); G.save(true); });
    this.modal.querySelector('.mbox').addEventListener('click', (e) => {
      const s = e.target.closest('[data-set]');
      if (s) {
        const [k, v] = s.dataset.set.split(':');
        S[k] = v === 'true' ? true : v === 'false' ? false : v;
        if (k === 'music') { setMusic(S.music); if (S.music) playMusic('neon'); }
        if (k === 'sfx') setSfx(S.sfx);
        if (k === 'quality') this.onQuality && this.onQuality();
        if (k === 'fullfix') { window.__applyFullFix && window.__applyFullFix(); setTimeout(() => this.layout(), 50); }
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
let showcase0 = null;
const stageShow = (el, heroId, opts) => { showcase0 ||= new Showcase(); el.appendChild(showcase0.canvas); showcase0.sway = true; showcase0.swayT = 0; showcase0.show(heroId, opts); };
const embers = () => `<div class="embers">${Array.from({ length: 18 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${4 + (i % 5)}s;--l:${(i * 0.7) % 5}s;--s:${2 + (i % 3)}px"></i>`).join('')}</div>`;
// ------------------------------------------------------------------ title screen (returning players)
export function titleScreen(onStart, onHero) {
  const root = $('#ui'), S = G.st();
  const render = () => {
    const tr = S.lang === 'tr', d = HEROES[S.hero], h = S.heroes[S.hero];
    root.innerHTML = `<div class="title-scr">${embers()}<div class="ts-inner">
      <div class="logo"><h1>EJDER YOLU</h1><p>${tr ? 'Altı diyarın efsanesi' : 'Dragon Road · Legend of six realms'}</p></div>
      <div class="ts-stage"><div class="ts-slot"></div><div class="ts-name"><small style="color:${d.color}">${esc(L(d.cls))}</small><b>${esc(G.playerName())}</b><span>${t('level')} ${S.level}</span></div></div>
      <button class="btn gold big ts-go" data-go>${tr ? 'OYUNA BAŞLA' : 'ENTER THE REALM'} ▶</button>
      <div class="ts-row"><button class="btn ghost sm" data-hero>${tr ? 'Kahraman değiştir' : 'Change hero'}</button>
        <div class="seg">${[['en', 'EN'], ['tr', 'TR']].map(([v, l]) => `<button class="${S.lang === v ? 'on' : ''}" data-l="${v}">${l}</button>`).join('')}</div></div>
      <p class="ts-foot">v15 · Ejder Yolu</p></div></div>`;
    stageShow(root.querySelector('.ts-slot'), S.hero, { skin: SKINS.find((x) => x.id === h.skin), wing: WINGS.find((x) => x.id === h.wing), special: G.specialDef(h.equip.weapon) });
  };
  render();
  root.onclick = (e) => {
    const l = e.target.closest('[data-l]'); if (l) { S.lang = l.dataset.l; G.save(true); render(); return; }
    if (e.target.closest('[data-hero]')) { root.onclick = null; onHero(); return; }
    if (e.target.closest('[data-go]')) { root.onclick = null; sfx('evolve'); onStart(); }
  };
}
// ------------------------------------------------------------------ hero select (first launch / change hero)
export function heroSelect(onPick, current = null) {
  const root = $('#ui');
  let pick = current || 'rowan';
  let gender = HEROES[pick].gender;
  const render = () => {
    const list = HERO_IDS.filter((id) => HEROES[id].gender === gender);
    const d = HEROES[pick];
    root.innerHTML = `<div class="select title-scr">${embers()}<div class="ts-inner">
      <div class="logo small"><h1>EJDER YOLU</h1><p>${current ? t('newHeroes') : t('chooseHero')}</p></div>
      <div class="gender seg">${[['m', '♂ ' + t('male')], ['f', '♀ ' + t('female')]].map(([g, l]) => `<button class="${g === gender ? 'on' : ''}" data-g="${g}">${l}</button>`).join('')}</div>
      <div class="ts-stage"><div class="ts-slot"></div><div class="ts-name"><small style="color:${d.color}">${esc(L(d.cls))}</small><b>${d.name}</b><span>${esc(L(d.desc))}</span></div></div>
      <div class="sel-skills">${SKILLS[pick].slice(0, 5).map((s) => `<img src="${skillIconRound(pick, s)}" alt="" title="${esc(L(s.name))}">`).join('')}</div>
      <div class="heroes">${list.map((id) => `<button class="hpick ${id === pick ? 'on' : ''}" data-h="${id}"><img src="${ICON.hero[id]}" alt=""><b>${HEROES[id].name}</b><small>${L(HEROES[id].cls)}</small></button>`).join('')}</div>
      <div class="ts-row"><div class="seg">${[['en', 'EN'], ['tr', 'TR']].map(([v, l]) => `<button class="${G.st().lang === v ? 'on' : ''}" data-l="${v}">${l}</button>`).join('')}</div>
      <button class="btn gold big ts-go" data-go>${current && pick === current ? t('keep') : t('start')} ▶</button></div></div></div>`;
    stageShow(root.querySelector('.ts-slot'), pick, {});
  };
  render();
  root.onclick = (e) => {
    const g = e.target.closest('[data-g]'); if (g && g.dataset.g !== gender) { gender = g.dataset.g; const same = HERO_IDS.find((id) => HEROES[id].gender === gender && HEROES[id].kit === HEROES[pick].kit); pick = same || HERO_IDS.find((id) => HEROES[id].gender === gender); sfx('click'); render(); }
    const h = e.target.closest('[data-h]'); if (h) { pick = h.dataset.h; sfx('click'); render(); }
    const l = e.target.closest('[data-l]'); if (l) { G.st().lang = l.dataset.l; render(); }
    if (e.target.closest('[data-go]')) { root.onclick = null; onPick(pick); }
  };
}
