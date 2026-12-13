// Save data, derived stats and economy rules.
import { SPECIALS, WINGS, BOOSTS, GRAB_PETS } from './data.js';
import { HEROES, HERO_IDS, SKILLS, SKILL_MAX, SLOTS, RARITIES, SERIES, seriesFor, CHARMS, PETS, EGGS, PET_STAGES, EVOLUTIONS, SKINS, DAILY, MAIN_QUESTS, REGIONS, expNeed, MAX_LEVEL, WEAPON_NAMES, SLOT_NAMES } from './data.js';

const KEY = 'emberforge-save-v1';
let S = null;
const listeners = new Set();
export const onChange = (f) => listeners.add(f);
export const emit = (what) => { for (const f of listeners) f(what); };

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function heroBlank() { return { skills: {}, bar: [], auto: true, skin: 'default', wing: 'none', equip: {} }; }
function fresh() {
  const heroes = {};
  for (const id of HERO_IDS) heroes[id] = heroBlank();
  return {
    v: 1, lang: 'en', music: true, sfx: true, quality: 'auto', fps: 'auto',
    hero: null, level: 0, exp: 0, heroes, bag: [], nextId: 1,
    gold: 300, diamonds: 30, iron: 0, ore: 0, hammers: 20, hammerT: Date.now(),
    forge: { lvl: 1, auto: false, autoSell: true, pity: 0 },
    pets: { owned: {}, active: null, eggs: { amber: 1 }, skin: {} },
    charms: { owned: {}, equipped: [] },
    region: 'vale', bossKilled: {}, chests: {},
    daily: { day: today(), prog: {}, claimed: {} },
    quest: 0, stats: { kills: 0, forges: 0, elites: 0, casts: 0, chests: 0, upgrades: 0, bosses: 0, loot: 0 },
    grab: { owned: ['apprentice'], active: 'apprentice' }, lootAuto: { equip: true, sell: true },
    camera: 1, autoRange: 20, skinsOwned: ['default'], evoSeen: 0, played: 0,
    wingsOwned: ['none'], boosts: {}, gifts: {}, playerName: '', seenSelect2: true, uniqueKills: 0,
  };
}
export function load() {
  if (S) return S;
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { raw = null; }
  S = Object.assign(fresh(), raw || {});
  for (const id of HERO_IDS) S.heroes[id] = Object.assign(heroBlank(), S.heroes[id] || {});
  if (S.daily.day !== today()) S.daily = { day: today(), prog: {}, claimed: {} };
  if (![20, 50, 100].includes(S.autoRange)) S.autoRange = 20;
  if (!S.fps) S.fps = 'auto';
  if (!S.grab || !S.grab.owned) S.grab = { owned: ['apprentice'], active: 'apprentice' };
  if (!S.lootAuto) S.lootAuto = { equip: true, sell: !!(S.forge && S.forge.autoSell) };
  S.stats.loot ||= 0;
  if (!raw) S.gifts.launch = true; // brand-new saves get the gift via the welcome flow below
  if (raw && raw.seenSelect2 === undefined) S.seenSelect2 = false; // existing players see the new 8-hero select once
  // one-time founder gift: plenty of gems to try the new shop
  if (!S.gifts.founder) { S.gifts.founder = true; S.diamonds += 100000; S.giftPending = 100000; }
  regenHammers();
  return S;
}
let saveT = 0;
export function save(now = false) {
  const t = performance.now();
  if (!now && t - saveT < 1500) { clearTimeout(save._t); save._t = setTimeout(() => save(true), 1600); return; }
  saveT = t;
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage unavailable */ }
}
export function resetAll() { try { localStorage.removeItem(KEY); } catch { /* */ } S = null; }
export const st = () => S;
export const L = (o) => (o ? o[S.lang] || o.en : '');

// ------------------------------------------------------------------ hammers
export const hammerCap = () => 40 + S.forge.lvl * 2;
const HAMMER_EVERY = 45000;
export function regenHammers() {
  const now = Date.now();
  if (S.hammers >= hammerCap()) { S.hammerT = now; return; }
  const n = Math.floor((now - S.hammerT) / HAMMER_EVERY);
  if (n > 0) { S.hammers = Math.min(hammerCap(), S.hammers + n); S.hammerT += n * HAMMER_EVERY; }
}
export const nextHammerIn = () => Math.max(0, HAMMER_EVERY - (Date.now() - S.hammerT));

// ------------------------------------------------------------------ progression
export const heroDef = () => HEROES[S.hero];
export const playerName = () => (S.playerName || '').trim() || HEROES[S.hero].name;
export const H = () => S.heroes[S.hero];
export const levelCap = MAX_LEVEL;
export function skillPointsTotal() { return S.level; }
export function skillPointsSpent(h = H()) { return Object.values(h.skills).reduce((a, b) => a + b, 0); }
export const skillPointsFree = () => skillPointsTotal() - skillPointsSpent();
export function evolutionStage() { let s = 0; for (const e of EVOLUTIONS) if (S.level >= e.lvl) s++; return s; }

export function addExp(x) {
  if (S.level >= MAX_LEVEL) return 0;
  S.exp += x;
  let ups = 0;
  while (S.level < MAX_LEVEL && S.exp >= expNeed(S.level)) { S.exp -= expNeed(S.level); S.level++; ups++; }
  if (ups) emit('levelup');
  return ups;
}
const KMUL = { normal: [1, 1], elite: [3, 3], boss: [12, 15], unique: [22, 25] };
export const monsterExp = (lvl, kind) => (1 + 0.07 * lvl) * KMUL[kind][0];
export const monsterGold = (lvl, kind) => Math.round((2 + 1.3 * lvl) * KMUL[kind][1]);
// Level gap rules (Silkroad-like): higher monsters hit harder, shrug off your blows and give more EXP.
export function levelGap(mobLvl) {
  const d = mobLvl - S.level;
  if (d > 0) return { d, dealt: Math.max(0.3, 1 - 0.07 * d), taken: Math.min(3.2, 1 + 0.14 * d + 0.012 * d * d), miss: Math.min(0.45, 0.045 * d), exp: Math.min(2, 1 + 0.08 * d) };
  return { d, dealt: Math.min(1.25, 1 - 0.02 * d), taken: Math.max(0.55, 1 + 0.045 * d), miss: 0, exp: Math.max(0.1, 1 + 0.09 * d) };
}
export const boostOn = (k) => (S.boosts[k] || 0) > Date.now();
export const boostLeft = (k) => Math.max(0, (S.boosts[k] || 0) - Date.now());
export function monsterStats(lvl, kind) {
  const hp = 30 + 14 * lvl + 0.55 * lvl * lvl;
  const atk = 2 + 1.6 * lvl + 0.025 * lvl * lvl;
  const m = kind === 'boss' ? [12, 2.2] : kind === 'unique' ? [26, 2.7] : kind === 'elite' ? [3, 1.5] : [1, 1];
  return { hp: Math.round(hp * m[0]), atk: atk * m[1], def: 2 + lvl * 1.2 };
}

// ------------------------------------------------------------------ items
let rnd = Math.random;
const rarityName = (r) => L(RARITIES[r]);
export const specialDef = (it) => it && it.special && SPECIALS.find((x) => x.id === it.special);
export function itemName(it) {
  const sp = specialDef(it);
  if (sp) return `${L(sp)} ★`;
  const s = SERIES[it.series];
  if (it.slot === 'weapon') return `${L(s)} ${(WEAPON_NAMES[it.hero][S.lang] || WEAPON_NAMES[it.hero].en)[it.variant]}`;
  return `${L(s)} ${L(SLOT_NAMES[it.slot])}`;
}
function specialBase(sp, ilvl) {
  const b = { atk: (6 + 2.6 * ilvl) * RARITIES[5].mult * sp.atk, crit: 0.05 + (sp.crit || 0) };
  if (sp.aspd) b.aspd = sp.aspd;
  if (sp.lifesteal) b.lifesteal = sp.lifesteal;
  return b;
}
export function itemStats(it) {
  const k = 1 + 0.06 * it.plus;
  const o = {};
  const sp = specialDef(it);
  const base = sp ? specialBase(sp, Math.max(it.ilvl, S.level + 5)) : it.base;
  for (const [a, v] of Object.entries(base)) o[a] = v * k;
  return o;
}
// ------------------------------------------------------------------ gem shop
export function buySpecial(id) {
  const sp = SPECIALS.find((x) => x.id === id);
  if (!sp || S.diamonds < sp.cost) return null;
  S.diamonds -= sp.cost;
  const it = { id: S.nextId++, hero: S.hero, slot: 'weapon', rarity: 5, series: SERIES.indexOf(seriesFor(Math.max(1, S.level))), ilvl: Math.max(1, S.level) + 5, plus: 0, base: {}, variant: sp.variant, special: sp.id };
  S.bag.push(it);
  equip(it);
  save(true); emit('wallet');
  return it;
}
export function buyWing(id) {
  const w = WINGS.find((x) => x.id === id);
  if (!w) return false;
  if (!S.wingsOwned.includes(id)) { if (S.diamonds < w.cost) return false; S.diamonds -= w.cost; S.wingsOwned.push(id); }
  H().wing = id; save(true); emit('wallet');
  return true;
}
// loot picked up (by the hero or the collector pet)
export function pickup(it) {
  S.stats.loot = (S.stats.loot || 0) + 1; dailyAdd('loot');
  let res = 'bag';
  if (it.hero === S.hero && S.lootAuto.equip && isBetter(it)) { S.bag.push(it); equip(it); res = 'equip'; }
  else if (it.hero === S.hero && S.lootAuto.sell && !isBetter(it) && it.rarity < 4) { S.gold += sellPrice(it); res = 'sold'; }
  else S.bag.push(it);
  save(); emit('wallet');
  return res;
}
export const grabPet = () => GRAB_PETS.find((g) => g.id === S.grab.active) || null;
export function buyGrab(id) {
  const g = GRAB_PETS.find((x) => x.id === id);
  if (!g) return false;
  if (!S.grab.owned.includes(id)) { if (S.diamonds < g.cost) return false; S.diamonds -= g.cost; S.grab.owned.push(id); }
  S.grab.active = S.grab.active === id && S.grab.owned.includes(id) && arguments[1] === 'toggle' ? null : id;
  save(true); emit('wallet');
  return true;
}
export function buyBoost(id) {
  const b = BOOSTS.find((x) => x.id === id);
  if (!b || S.diamonds < b.cost) return false;
  S.diamonds -= b.cost;
  if (b.boost) S.boosts[b.boost] = Math.max(Date.now(), S.boosts[b.boost] || 0) + b.mins * 60000;
  if (b.give) for (const [k, v] of Object.entries(b.give)) { if (k === 'goldLv') S.gold += v * Math.max(1, S.level); else S[k] = (S[k] || 0) + v; }
  save(true); emit('wallet');
  return true;
}
export function itemPower(it) {
  const s = itemStats(it);
  return Math.round((s.atk || 0) * 3 + (s.hp || 0) * 0.3 + (s.def || 0) * 2 + (s.crit || 0) * 400 + (s.aspd || 0) * 300 + (s.lifesteal || 0) * 500);
}
function rollRarity(boost = 0) {
  const fl = 1 + Math.floor(S.level / 12) + (boostOn('luck') ? 2 : 0);
  const w = [60, 26, 10, 3.2, 0.7, 0.1].map((x, i) => x * (i === 0 ? Math.max(0.2, 1 - 0.035 * (fl - 1)) : 1 + 0.13 * (fl - 1) * i * 0.5));
  if (boost) for (let i = 0; i < boost; i++) w[i] = 0;
  if (boostOn('luck')) for (let i = 3; i < w.length; i++) w[i] *= 2.5;
  const tot = w.reduce((a, b) => a + b, 0);
  let r = rnd() * tot;
  for (let i = 0; i < w.length; i++) { if ((r -= w[i]) <= 0) return i; }
  return 0;
}
export function makeItem(heroId, opts = {}) {
  const slot = opts.slot || SLOTS[Math.floor(rnd() * SLOTS.length)];
  const rarity = opts.rarity ?? rollRarity(opts.minRarity || 0);
  const ilvl = Math.max(1, opts.ilvl ?? Math.max(1, S.level));
  const series = SERIES.indexOf(seriesFor(ilvl));
  const rm = RARITIES[rarity].mult * (0.9 + rnd() * 0.2);
  const b = {};
  switch (slot) {
    case 'weapon': b.atk = (6 + 2.6 * ilvl) * rm; if (rarity >= 2) b.crit = 0.01 * rarity; break;
    case 'helm': b.hp = (20 + 9 * ilvl) * rm; b.def = (1 + 0.35 * ilvl) * rm; break;
    case 'armor': b.hp = (35 + 14 * ilvl) * rm; b.def = (2 + 0.6 * ilvl) * rm; break;
    case 'gloves': b.atk = (2 + 0.9 * ilvl) * rm; b.crit = 0.008 * rm; break;
    case 'boots': b.hp = (15 + 7 * ilvl) * rm; b.aspd = 0.018 * rm; break;
    case 'ring': b.atk = (3 + 1.2 * ilvl) * rm; b.crit = 0.012 * rm; if (rarity >= 3) b.lifesteal = 0.006 * rarity; break;
  }
  const variant = Math.min(3, Math.floor(series / 2) + (rarity >= 4 ? 1 : 0));
  return { id: S.nextId++, hero: heroId, slot, rarity, series, ilvl, plus: 0, base: b, variant };
}
export const sellPrice = (it) => Math.round(10 + itemPower(it) * 0.25);
export function upgradeCost(it) {
  const n = it.plus;
  return { gold: Math.round((40 + 8 * it.ilvl) * Math.pow(1.18, n) * Math.sqrt(RARITIES[it.rarity].mult)), iron: 5 + n * 3 };
}
export const MAX_PLUS = 25;

// ------------------------------------------------------------------ forge
export const forgeMulti = () => (S.forge.lvl >= 7 ? 5 : S.forge.lvl >= 4 ? 3 : S.forge.lvl >= 2 ? 2 : 1);
export const forgeUpCost = () => ({ gold: Math.round(500 * Math.pow(1.6, S.forge.lvl - 1)), ore: 10 * S.forge.lvl });
export function forgeOnce() {
  const n = Math.min(forgeMulti(), S.hammers);
  if (n <= 0) return [];
  S.hammers -= n;
  if (S.hammers < hammerCap() && S.hammers + n >= hammerCap()) S.hammerT = Date.now();
  const out = [];
  for (let i = 0; i < n; i++) {
    S.forge.pity++;
    const guaranteed = S.forge.pity >= 12;
    const it = makeItem(S.hero, guaranteed ? { minRarity: 3 } : {});
    if (it.rarity >= 3) S.forge.pity = 0;
    out.push(it);
    S.iron += 1 + Math.floor(rnd() * 3) + Math.floor(S.forge.lvl / 3);
    S.stats.forges++; dailyAdd('forges');
  }
  save();
  return out;
}
export function equipped(slot, heroId = S.hero) { return S.heroes[heroId].equip[slot] || null; }
export function equip(it) {
  const h = S.heroes[it.hero];
  const old = h.equip[it.slot];
  h.equip[it.slot] = it;
  S.bag = S.bag.filter((b) => b.id !== it.id);
  if (old) S.bag.push(old);
  save(); emit('gear');
}
export function sell(it) {
  S.gold += sellPrice(it);
  S.bag = S.bag.filter((b) => b.id !== it.id);
  save(); emit('bag');
}
export function isBetter(it) {
  const cur = equipped(it.slot, it.hero);
  return !cur || itemPower(it) > itemPower(cur);
}
export function upgradeItem(it, times = 1) {
  let done = 0;
  while (done < times && it.plus < MAX_PLUS) {
    const c = upgradeCost(it);
    if (S.gold < c.gold || S.iron < c.iron) break;
    S.gold -= c.gold; S.iron -= c.iron; it.plus++; done++;
    S.stats.upgrades++; dailyAdd('upgrades');
  }
  if (done) { save(); emit('gear'); }
  return done;
}

// ------------------------------------------------------------------ derived hero stats
export function heroStats(heroId = S.hero, buffs = {}) {
  const d = HEROES[heroId];
  const h = S.heroes[heroId];
  const lv = S.level;
  let hp = d.base.hp * (1 + 0.06 * lv) + 12 * lv;
  let atk = d.base.atk * (1 + 0.055 * lv) + 1.6 * lv;
  let def = d.base.def + 0.5 * lv;
  let crit = d.base.crit, aspd = d.aspd, lifesteal = 0, regen = 0.02;
  const series = {};
  for (const s of SLOTS) {
    const it = h.equip[s];
    if (!it) continue;
    const t = itemStats(it);
    hp += t.hp || 0; atk += t.atk || 0; def += t.def || 0; crit += t.crit || 0; aspd += t.aspd || 0; lifesteal += t.lifesteal || 0;
    series[it.series] = (series[it.series] || 0) + 1;
  }
  let pct = { hp: 0, atk: 0, def: 0 };
  const setBonus = Math.max(0, ...Object.values(series));
  if (setBonus >= 3) pct.atk += 0.08;
  if (setBonus >= 6) { pct.atk += 0.12; pct.hp += 0.2; pct.def += 0.2; }
  const evo = evolutionStage();
  pct.hp += evo * 0.05; pct.atk += evo * 0.05; pct.def += evo * 0.05;
  if (h.skin && h.skin !== 'default') { pct.atk += 0.03; pct.hp += 0.03; }
  for (const id of S.charms.equipped) {
    const c = CHARMS.find((x) => x.id === id);
    if (!c) continue;
    const lvl = S.charms.owned[id] || 1;
    const v = c.val * (1 + 0.25 * (lvl - 1));
    if (c.stat === 'hp' || c.stat === 'atk' || c.stat === 'def') pct[c.stat] += v;
    else if (c.stat === 'crit') crit += v; else if (c.stat === 'aspd') aspd += v; else if (c.stat === 'lifesteal') lifesteal += v; else if (c.stat === 'regen') regen += v;
  }
  const pet = activePet();
  if (pet) {
    if (pet.def.perk === 'crit') crit += 0.12 * (1 + petGearLvl(pet, 'charm') * 0.05);
  }
  if (buffs.atk) pct.atk += buffs.atk;
  if (buffs.def) pct.def += buffs.def;
  if (buffs.crit) crit += buffs.crit;
  if (buffs.aspd) aspd += buffs.aspd;
  hp *= 1 + pct.hp; atk *= 1 + pct.atk; def *= 1 + pct.def;
  const power = Math.round(atk * 3 + hp * 0.3 + def * 2 + crit * 400 + (aspd - 1) * 300);
  return { hp: Math.round(hp), atk, def, crit: Math.min(0.75, crit), aspd: Math.min(2.2, aspd), lifesteal, regen, power, setBonus };
}

// ------------------------------------------------------------------ skills
export const heroSkills = (heroId = S.hero) => SKILLS[heroId];
export const skillRank = (id) => H().skills[id] || 0;
export function learnSkill(id, n = 1) {
  const sk = heroSkills().find((s) => s.id === id);
  let done = 0;
  while (done < n && skillPointsFree() > 0 && skillRank(id) < SKILL_MAX && S.level >= sk.unlock) { H().skills[id] = skillRank(id) + 1; done++; }
  if (done) {
    const bar = H().bar;
    if (!bar.includes(id) && bar.length < 5) bar.push(id);
    save(); emit('skills');
  }
  return done;
}
export function resetSkills() { H().skills = {}; H().bar = []; save(); emit('skills'); }
export const skillDamageMult = (sk, rank) => sk.pow * (1 + 0.08 * (rank - 1));
export const skillCooldown = (sk, rank) => sk.cd * (1 - 0.01 * (rank - 1));

// ------------------------------------------------------------------ hero switching / skins
export function switchHero(id) {
  if (S.hero === id) return;
  // skills reset, points come back (points derive from level)
  if (S.hero) { S.heroes[S.hero].skills = {}; S.heroes[S.hero].bar = []; }
  S.hero = id;
  S.heroes[id].skills = {}; S.heroes[id].bar = [];
  save(true); emit('hero');
}
export function buySkin(id) {
  const sk = SKINS.find((s) => s.id === id);
  if (S.skinsOwned.includes(id)) { H().skin = id; save(); emit('hero'); return true; }
  if (S.diamonds < sk.cost) return false;
  S.diamonds -= sk.cost; S.skinsOwned.push(id); H().skin = id; save(); emit('hero');
  return true;
}

// ------------------------------------------------------------------ pets
export function activePet() {
  const id = S.pets.active;
  if (!id || !S.pets.owned[id]) return null;
  return { id, def: PETS[id], data: S.pets.owned[id] };
}
export const petStage = (lvl) => PET_STAGES.filter((s) => lvl >= s.lvl).pop();
export const petExpNeed = (lvl) => Math.round(expNeed(lvl) * 0.6 + 4);
export const petGearLvl = (pet, g) => (pet.data.gear && pet.data.gear[g]) || 0;
export const petGearCost = (lvl) => Math.round(150 * Math.pow(1.22, lvl));
export function petAtk(pet) {
  const hs = heroStats(S.hero);
  return hs.atk * (0.15 + 0.004 * pet.data.lvl) * (1 + 0.06 * petGearLvl(pet, 'claw'));
}
export function hatch(eggId) {
  const egg = EGGS.find((e) => e.id === eggId);
  const free = (S.pets.eggs[eggId] || 0) > 0;
  if (!free && S.diamonds < egg.cost) return null;
  if (free) S.pets.eggs[eggId]--; else S.diamonds -= egg.cost;
  const p = S.pets.owned[egg.pet];
  if (p) { p.stars = (p.stars || 1) + 1; p.exp += petExpNeed(p.lvl) * 0.5; }
  else S.pets.owned[egg.pet] = { lvl: 1, exp: 0, stars: 1, gear: { claw: 0, hide: 0, charm: 0 } };
  if (!S.pets.active) S.pets.active = egg.pet;
  save(true); emit('pet');
  return egg.pet;
}
export function addPetExp(x) {
  const pet = activePet();
  if (!pet) return false;
  const d = pet.data;
  if (d.lvl >= 100) return false;
  d.exp += x;
  let up = false;
  const before = petStage(d.lvl);
  while (d.lvl < 100 && d.exp >= petExpNeed(d.lvl)) { d.exp -= petExpNeed(d.lvl); d.lvl++; up = true; }
  if (up) emit(petStage(d.lvl) !== before ? 'petevolve' : 'petlevel');
  return up;
}
export function upgradePetGear(g) {
  const pet = activePet();
  if (!pet) return false;
  const lvl = petGearLvl(pet, g);
  const c = petGearCost(lvl);
  if (S.gold < c || lvl >= 50) return false;
  S.gold -= c; pet.data.gear[g] = lvl + 1; save(); emit('pet');
  return true;
}
export function feedPet() {
  const pet = activePet();
  if (!pet) return false;
  const cost = Math.round(60 + pet.data.lvl * 25);
  if (S.gold < cost) return false;
  S.gold -= cost; addPetExp(petExpNeed(pet.data.lvl) * 0.25); save(); emit('pet');
  return true;
}

// ------------------------------------------------------------------ charms
export function addCharm(id) { S.charms.owned[id] = (S.charms.owned[id] || 0) + 1; if (S.charms.equipped.length < 2 && !S.charms.equipped.includes(id)) S.charms.equipped.push(id); save(); emit('bag'); }
export function toggleCharm(id) {
  const e = S.charms.equipped;
  if (e.includes(id)) S.charms.equipped = e.filter((x) => x !== id);
  else { if (e.length >= 2) e.shift(); e.push(id); }
  save(); emit('bag');
}

// ------------------------------------------------------------------ quests
export function dailyAdd(stat, n = 1) {
  if (S.daily.day !== today()) S.daily = { day: today(), prog: {}, claimed: {} };
  S.daily.prog[stat] = (S.daily.prog[stat] || 0) + n;
}
export function claimDaily(id) {
  const q = DAILY.find((x) => x.id === id);
  if (S.daily.claimed[id] || (S.daily.prog[q.stat] || 0) < q.goal) return false;
  S.daily.claimed[id] = true; grant(q.reward); save(); emit('quest');
  return true;
}
export function mainQuest() { return MAIN_QUESTS[S.quest] || null; }
export function mainQuestProgress() {
  const q = mainQuest();
  if (!q) return [1, 1];
  switch (q.type) {
    case 'level': return [S.level, q.goal];
    case 'forges': return [S.stats.forges, q.goal];
    case 'loot': return [S.stats.loot || 0, q.goal];
    case 'pets': return [Object.keys(S.pets.owned).length, q.goal];
    case 'boss': return [S.bossKilled[q.goal] ? 1 : 0, 1];
    case 'rarity': return [Math.max(0, ...Object.values(H().equip).filter(Boolean).map((i) => i.rarity)) >= q.goal ? 1 : 0, 1];
    case 'petlvl': return [Math.max(0, ...Object.values(S.pets.owned).map((p) => p.lvl)), q.goal];
    default: return [0, 1];
  }
}
export function claimMain() {
  const [a, b] = mainQuestProgress();
  if (a < b || !mainQuest()) return false;
  grant(mainQuest().reward); S.quest++; save(); emit('quest');
  return true;
}
export function grant(r) {
  for (const [k, v] of Object.entries(r)) {
    if (k === 'hammers') S.hammers = Math.min(hammerCap() + 60, S.hammers + v);
    else S[k] = (S[k] || 0) + v;
  }
  emit('wallet');
}
export const regionUnlocked = (r) => S.level + 1 >= r.min || r.min === 1;
export const regionById = (id) => REGIONS.find((r) => r.id === id);
