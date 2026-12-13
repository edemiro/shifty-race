// Static game data: heroes, skills, items, regions, monsters, pets, quests.

export const HEROES = {
  rowan: {
    id: 'rowan', name: 'Rowan', cls: { en: 'Swordmaster', tr: 'Kılıç Ustası' }, model: 'Knight', color: '#ff6a3d', element: 'fire',
    desc: { en: 'Fearless frontliner. Fire blade, high damage.', tr: 'Korkusuz ön saf. Ateş kılıcı, yüksek hasar.' },
    melee: true, reach: 2.1, aspd: 1.05, base: { hp: 130, atk: 13, def: 6, crit: 0.08 },
    weapons: [{ main: ['1H_Sword', 'Round_Shield'] }, { main: ['1H_Sword', 'Badge_Shield'] }, { main: ['1H_Sword', 'Spike_Shield'] }, { main: ['2H_Sword'] }],
    hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword'],
    attacks: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal'], attacks2H: ['2H_Melee_Attack_Chop', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Spin'],
    idle: 'Idle', run: 'Running_A', weaponIcon: '1H_Sword',
  },
  lyra: {
    id: 'lyra', name: 'Lyra', cls: { en: 'Ranger', tr: 'Okçu' }, model: 'Rogue_Hooded', color: '#5fd0ff', element: 'frost',
    desc: { en: 'Deadly at range. Frost bolts and crits.', tr: 'Uzaktan ölümcül. Buz okları ve kritik vuruş.' },
    melee: false, reach: 11, aspd: 1.0, base: { hp: 100, atk: 14, def: 4, crit: 0.16 },
    weapons: [{ main: ['1H_Crossbow', 'Knife_Offhand'] }, { main: ['1H_Crossbow', 'Knife_Offhand'] }, { main: ['2H_Crossbow'] }, { main: ['2H_Crossbow'] }],
    hide: ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'],
    attacks: ['1H_Ranged_Shoot'], attacks2H: ['2H_Ranged_Shoot'], idle: 'Idle', run: 'Running_A', weaponIcon: '2H_Crossbow', projectile: 'bolt',
  },
  garrick: {
    id: 'garrick', name: 'Garrick', cls: { en: 'Warden', tr: 'Muhafız' }, model: 'Barbarian', color: '#ffc23d', element: 'storm',
    desc: { en: 'Unbreakable guardian. Shield, quakes, thunder.', tr: 'Yıkılmaz muhafız. Kalkan, deprem, gök gürültüsü.' },
    melee: true, reach: 2.2, aspd: 0.92, base: { hp: 175, atk: 11, def: 11, crit: 0.06 },
    weapons: [{ main: ['1H_Axe', 'Barbarian_Round_Shield'] }, { main: ['1H_Axe', 'Barbarian_Round_Shield'] }, { main: ['2H_Axe'] }, { main: ['2H_Axe'] }],
    hide: ['1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe', 'Mug'],
    attacks: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Stab'], attacks2H: ['2H_Melee_Attack_Chop', '2H_Melee_Attack_Spin'], idle: 'Idle', run: 'Running_A', weaponIcon: '1H_Axe',
  },
  selene: {
    id: 'selene', name: 'Selene', cls: { en: 'Arcanist', tr: 'Büyücü' }, model: 'Mage', color: '#c08bff', element: 'arcane',
    desc: { en: 'Star magic. Huge area damage, healing.', tr: 'Yıldız büyüsü. Büyük alan hasarı, iyileştirme.' },
    melee: false, reach: 10, aspd: 0.95, base: { hp: 95, atk: 15, def: 4, crit: 0.1 },
    weapons: [{ main: ['1H_Wand', 'Spellbook_open'] }, { main: ['1H_Wand', 'Spellbook_open'] }, { main: ['2H_Staff'] }, { main: ['2H_Staff'] }],
    hide: ['Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff'],
    attacks: ['Spellcast_Shoot'], attacks2H: ['Spellcast_Shoot'], idle: 'Idle', run: 'Running_A', weaponIcon: '2H_Staff', projectile: 'orb',
  },
};
export const HERO_IDS = Object.keys(HEROES);

// Skill kinds: strike, wave, nova, rain, projectile, multishot, meteor, dash, buff, heal, shield
const S = (id, en, tr, kind, lvl, cd, pow, extra = {}) => ({ id, name: { en, tr }, kind, unlock: lvl, cd, pow, ...extra });
export const SKILLS = {
  rowan: [
    S('ember_slash', 'Ember Slash', 'Kor Kesiği', 'strike', 1, 5, 2.2),
    S('flame_wave', 'Flame Wave', 'Alev Dalgası', 'wave', 3, 8, 1.8),
    S('blood_pact', 'Blood Pact', 'Kan Andı', 'heal', 6, 18, 0.18),
    S('sunder', 'Sunder', 'Parçala', 'strike', 10, 9, 3.2),
    S('ashfall', 'Ashfall', 'Kül Yağmuru', 'rain', 15, 14, 1.5, { hits: 3 }),
    S('crimson_oath', 'Crimson Oath', 'Kızıl Yemin', 'buff', 25, 24, 0.3, { stat: 'atk', dur: 8 }),
    S('solar_crown', 'Solar Crown', 'Güneş Tacı', 'nova', 35, 16, 2.6),
    S('phoenix_dash', 'Phoenix Dash', 'Anka Atılışı', 'dash', 55, 12, 3.0),
    S('dawnbreaker', 'Dawnbreaker', 'Şafak Kıran', 'meteor', 80, 30, 6.0),
  ],
  lyra: [
    S('frost_bolt', 'Frost Bolt', 'Buz Oku', 'projectile', 1, 4, 2.0),
    S('triple_shot', 'Triple Shot', 'Üçlü Atış', 'multishot', 3, 7, 1.2, { count: 3 }),
    S('moon_ward', 'Moon Ward', 'Ay Kalkanı', 'shield', 6, 20, 0.25),
    S('blizzard', 'Blizzard', 'Tipi', 'rain', 10, 13, 1.4, { hits: 3 }),
    S('crescent_arrow', 'Crescent Arrow', 'Hilal Oku', 'projectile', 15, 9, 3.0),
    S('hunters_mark', "Hunter's Mark", 'Avcı İşareti', 'buff', 25, 22, 0.2, { stat: 'crit', dur: 8 }),
    S('star_volley', 'Star Volley', 'Yıldız Yağmuru', 'multishot', 35, 14, 1.1, { count: 6 }),
    S('glacial_spike', 'Glacial Spike', 'Buzul Mızrağı', 'meteor', 55, 18, 4.5),
    S('moonfall', 'Moonfall', 'Ay Düşüşü', 'nova', 80, 28, 5.2),
  ],
  garrick: [
    S('shield_bash', 'Shield Bash', 'Kalkan Darbesi', 'strike', 1, 5, 1.8),
    S('earthquake', 'Earthquake', 'Deprem', 'nova', 3, 9, 1.6),
    S('iron_skin', 'Iron Skin', 'Demir Deri', 'buff', 6, 20, 0.5, { stat: 'def', dur: 10 }),
    S('sky_spear', 'Sky Spear', 'Gök Mızrağı', 'projectile', 10, 8, 2.6),
    S('war_cry', 'War Cry', 'Savaş Çığlığı', 'buff', 15, 22, 0.25, { stat: 'atk', dur: 8 }),
    S('fault_line', 'Fault Line', 'Fay Hattı', 'wave', 25, 12, 2.6),
    S('thunder_clap', 'Thunder Clap', 'Gök Gürler', 'nova', 35, 15, 3.0),
    S('steel_soul', 'Steel Soul', 'Çelik Ruh', 'shield', 55, 24, 0.4),
    S('titan_fall', 'Titan Fall', 'Titan Düşüşü', 'meteor', 80, 30, 6.0),
  ],
  selene: [
    S('arcane_orb', 'Arcane Orb', 'Gizem Küresi', 'projectile', 1, 4, 2.1),
    S('starburst', 'Starburst', 'Yıldız Patlaması', 'nova', 3, 8, 1.7),
    S('renewal', 'Renewal', 'Yenilenme', 'heal', 6, 16, 0.25),
    S('vortex', 'Vortex', 'Girdap', 'rain', 10, 12, 1.6, { hits: 3 }),
    S('meteor', 'Meteor', 'Meteor', 'meteor', 15, 14, 3.8),
    S('dream_veil', 'Dream Veil', 'Rüya Peçesi', 'shield', 25, 22, 0.3),
    S('comet_lance', 'Comet Lance', 'Kuyruklu Mızrak', 'projectile', 35, 10, 4.2),
    S('eclipse', 'Eclipse', 'Tutulma', 'nova', 55, 20, 4.5),
    S('supernova', 'Supernova', 'Süpernova', 'meteor', 80, 30, 7.0),
  ],
};
export const SKILL_MAX = 20;
export const ELEMENT_COLORS = { fire: ['#ffb347', '#ff4d1a'], frost: ['#c9f1ff', '#3aa0ff'], storm: ['#fff3a0', '#ffb000'], arcane: ['#f1c8ff', '#8a3dff'] };

export const SLOTS = ['weapon', 'helm', 'armor', 'gloves', 'boots', 'ring'];
export const SLOT_NAMES = {
  weapon: { en: 'Weapon', tr: 'Silah' }, helm: { en: 'Helm', tr: 'Miğfer' }, armor: { en: 'Armor', tr: 'Zırh' },
  gloves: { en: 'Gloves', tr: 'Eldiven' }, boots: { en: 'Boots', tr: 'Çizme' }, ring: { en: 'Ring', tr: 'Yüzük' },
};
export const RARITIES = [
  { id: 'common', en: 'Common', tr: 'Sıradan', color: '#a3a9b5', mult: 1 },
  { id: 'uncommon', en: 'Uncommon', tr: 'Nadir Olmayan', color: '#5fd06a', mult: 1.35 },
  { id: 'rare', en: 'Rare', tr: 'Nadir', color: '#4aa3ff', mult: 1.8 },
  { id: 'epic', en: 'Epic', tr: 'Destansı', color: '#b26bff', mult: 2.45 },
  { id: 'legendary', en: 'Legendary', tr: 'Efsanevi', color: '#ffae2b', mult: 3.3 },
  { id: 'mythic', en: 'Mythic', tr: 'Mitik', color: '#ff4d6a', mult: 4.5 },
];
export const SERIES = [
  { id: 'wanderer', lvl: 0, en: 'Wanderer', tr: 'Gezgin', color: '#b9a27a' },
  { id: 'emerald', lvl: 20, en: 'Emerald', tr: 'Zümrüt', color: '#39d98a' },
  { id: 'frost', lvl: 40, en: 'Frostbound', tr: 'Kırağı', color: '#7fd8ff' },
  { id: 'volcanic', lvl: 60, en: 'Volcanic', tr: 'Volkan', color: '#ff6a2a' },
  { id: 'solar', lvl: 80, en: 'Solar', tr: 'Güneş', color: '#ffd23f' },
  { id: 'dragon', lvl: 100, en: 'Dragon', tr: 'Ejder', color: '#ff3d6e' },
  { id: 'opal', lvl: 120, en: 'Opal', tr: 'Opal', color: '#e6c8ff' },
];
export const seriesFor = (lvl) => SERIES.filter((s) => lvl >= s.lvl).pop();

export const WEAPON_NAMES = {
  rowan: { en: ['Blade', 'Longsword', 'Saber', 'Greatsword'], tr: ['Kılıç', 'Uzun Kılıç', 'Pala', 'Büyük Kılıç'] },
  lyra: { en: ['Crossbow', 'Repeater', 'Longbow', 'Arbalest'], tr: ['Arbalet', 'Seri Arbalet', 'Uzun Yay', 'Ağır Arbalet'] },
  garrick: { en: ['Axe', 'Hatchet', 'War Axe', 'Greataxe'], tr: ['Balta', 'Nacak', 'Savaş Baltası', 'Büyük Balta'] },
  selene: { en: ['Wand', 'Scepter', 'Staff', 'Archstaff'], tr: ['Değnek', 'Asa', 'Değnek Asa', 'Büyük Asa'] },
};

// Regions: 20 levels each. tint = monster tint, glow = elite/boss emissive
export const REGIONS = [
  { id: 'vale', min: 1, max: 20, en: 'Verdant Vale', tr: 'Yeşil Vadi', ground: ['#6f9a45', '#5f8a3b', '#86ad55'], path: '#b59a6a', sky: 'day', fog: '#bcd3e6',
    props: { trees: ['tree_single_A', 'tree_single_B', 'trees_A_medium', 'trees_A_small'], rocks: ['rock_single_A', 'rock_single_B'], extra: ['building_home_A_blue', 'building_home_B_red', 'building_windmill_yellow', 'building_well_blue', 'tent', 'barrel', 'crate_A_big', 'fence_wood_straight', 'sack', 'wheelbarrow'] },
    mobs: [['Skeleton_Minion', 'Bone Minion', 'Kemik Uşak'], ['Skeleton_Rogue', 'Grave Rogue', 'Mezar Haydudu'], ['Skeleton_Warrior', 'Rattle Warrior', 'Takırtı Savaşçı'], ['Skeleton_Mage', 'Hex Mage', 'Lanet Büyücü']],
    boss: ['Skeleton_Warrior', 'Bone King', 'Kemik Kral'], tint: '#ffffff', glow: '#ffd36a' },
  { id: 'jade', min: 21, max: 40, en: 'Jade Forest', tr: 'Yeşim Ormanı', ground: ['#3f6b35', '#355d2e', '#4d7c3d'], path: '#7a6a48', sky: 'day', fog: '#9fc0a8',
    props: { trees: ['trees_A_large', 'trees_B_large', 'trees_B_medium', 'tree_single_B'], rocks: ['rock_single_C', 'rock_single_D', 'hill_single_A'], extra: ['building_watermill_yellow', 'building_mine_red', 'resource_lumber', 'tent', 'waterplant_A'] },
    mobs: [['Skeleton_Minion', 'Mossbone', 'Yosun Kemik'], ['Skeleton_Rogue', 'Thorn Stalker', 'Diken Avcısı'], ['Skeleton_Warrior', 'Root Warden', 'Kök Bekçisi'], ['Skeleton_Mage', 'Sap Witch', 'Özsu Cadısı']],
    boss: ['Skeleton_Warrior', 'Elder Root', 'Kadim Kök'], tint: '#b8f0a0', glow: '#7dff8a' },
  { id: 'frost', min: 41, max: 60, en: 'Frost Peaks', tr: 'Kırağı Dağları', ground: ['#e9f1f7', '#d6e3ee', '#f6fbff'], path: '#a9bccb', sky: 'cold', fog: '#d9e6f2',
    props: { trees: ['trees_B_large', 'trees_B_medium', 'tree_pine_yellow_large'], rocks: ['rock_single_E', 'rock_single_A', 'mountain_B'], extra: ['building_tower_A_green', 'tent', 'crate_A_big', 'barrel'] },
    mobs: [['Skeleton_Minion', 'Frostbone', 'Buz Kemik'], ['Skeleton_Rogue', 'Rime Stalker', 'Kırağı Avcısı'], ['Skeleton_Warrior', 'Glacier Guard', 'Buzul Muhafız'], ['Skeleton_Mage', 'Frost Witch', 'Ayaz Cadısı']],
    boss: ['Skeleton_Warrior', 'Ymir Lich', 'Ymir Liç'], tint: '#a9dcff', glow: '#7fd8ff' },
  { id: 'ember', min: 61, max: 80, en: 'Ember Wastes', tr: 'Kor Çorakları', ground: ['#3e3330', '#312927', '#4c3d37'], path: '#6a4532', sky: 'ember', fog: '#5a2c22',
    props: { trees: ['tree_dead_large', 'tree_dead_medium'], rocks: ['rock_single_B', 'rock_single_D', 'mountain_A', 'mountain_C'], extra: ['torch_lit', 'pillar', 'skull', 'ribcage', 'post_skull'] },
    mobs: [['Skeleton_Minion', 'Cinderling', 'Kor Uşak'], ['Skeleton_Rogue', 'Ash Reaver', 'Kül Yağmacı'], ['Skeleton_Warrior', 'Magma Knight', 'Magma Şövalye'], ['Skeleton_Mage', 'Flame Hexer', 'Alev Büyücü']],
    boss: ['Skeleton_Warrior', 'Ifrit Lord', 'İfrit Lordu'], tint: '#ffb08a', glow: '#ff5a1f' },
  { id: 'sun', min: 81, max: 100, en: 'Sunscorch Ruins', tr: 'Güneş Harabeleri', ground: ['#d9b97a', '#cba866', '#e6c98d'], path: '#b8925a', sky: 'hot', fog: '#ead2a0',
    props: { trees: ['tree_pine_orange_large', 'tree_dead_medium'], rocks: ['rock_single_C', 'rock_single_E', 'hill_single_B'], extra: ['pillar_decorated', 'pillar', 'crypt', 'banner_patternA_red', 'barrel_large', 'crates_stacked'] },
    mobs: [['Skeleton_Minion', 'Dune Minion', 'Kum Uşak'], ['Skeleton_Rogue', 'Sand Reaver', 'Kum Yağmacı'], ['Skeleton_Warrior', 'Sun Templar', 'Güneş Tapınakçısı'], ['Skeleton_Mage', 'Mirage Mage', 'Serap Büyücü']],
    boss: ['Skeleton_Warrior', 'Pharaoh Rex', 'Firavun Reks'], tint: '#ffe2a0', glow: '#ffd23f' },
  { id: 'shadow', min: 101, max: 120, en: 'Shadow Necropolis', tr: 'Gölge Nekropolü', ground: ['#423d50', '#383345', '#4d475e'], path: '#5e4c78', sky: 'night', fog: '#2e2648',
    props: { trees: ['tree_dead_large', 'tree_dead_medium', 'tree_pine_orange_large'], rocks: ['rock_single_D', 'gravestone', 'grave_A'], extra: ['crypt', 'lantern_standing', 'shrine_candles', 'post_skull', 'fence_broken', 'pumpkin_orange_jackolantern', 'arch_gate', 'candle_triple'] },
    mobs: [['Skeleton_Minion', 'Void Minion', 'Boşluk Uşak'], ['Skeleton_Rogue', 'Night Stalker', 'Gece Avcısı'], ['Skeleton_Warrior', 'Grave Champion', 'Mezar Şampiyonu'], ['Skeleton_Mage', 'Shadow Archon', 'Gölge Arkon']],
    boss: ['Skeleton_Warrior', 'The Hollow King', 'Boş Kral'], tint: '#c9a6ff', glow: '#a86bff' },
];
export const regionForLevel = (l) => REGIONS.find((r) => l <= r.max) || REGIONS[REGIONS.length - 1];

export const MOB_GEAR = {
  Skeleton_Minion: { r: 'Skeleton_Blade' },
  Skeleton_Rogue: { r: 'Skeleton_Crossbow', ranged: 8 },
  Skeleton_Warrior: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Small_A' },
  Skeleton_Mage: { r: 'Skeleton_Staff', ranged: 9, magic: true },
};

// Charms: special loot, 2 per region
export const CHARMS = [
  { id: 'vale_seal', region: 'vale', en: 'Meadow Seal', tr: 'Çayır Mührü', stat: 'hp', val: 0.06, color: '#7bd26a' },
  { id: 'bone_charm', region: 'vale', en: 'Bone Charm', tr: 'Kemik Tılsım', stat: 'atk', val: 0.05, color: '#e9e2cf' },
  { id: 'jade_leaf', region: 'jade', en: 'Jade Leaf', tr: 'Yeşim Yaprak', stat: 'regen', val: 0.01, color: '#3ee08a' },
  { id: 'thorn_ring', region: 'jade', en: 'Thorn Loop', tr: 'Diken Halka', stat: 'crit', val: 0.04, color: '#6bbf4a' },
  { id: 'frost_tear', region: 'frost', en: 'Frost Tear', tr: 'Ayaz Gözyaşı', stat: 'def', val: 0.1, color: '#9fe3ff' },
  { id: 'rime_fang', region: 'frost', en: 'Rime Fang', tr: 'Kırağı Diş', stat: 'atk', val: 0.07, color: '#cdeeff' },
  { id: 'ember_heart', region: 'ember', en: 'Ember Heart', tr: 'Kor Yürek', stat: 'atk', val: 0.09, color: '#ff6a2a' },
  { id: 'ash_crown', region: 'ember', en: 'Ash Circlet', tr: 'Kül Taç', stat: 'aspd', val: 0.06, color: '#ff9a5a' },
  { id: 'sun_disc', region: 'sun', en: 'Sun Disc', tr: 'Güneş Diski', stat: 'crit', val: 0.06, color: '#ffd23f' },
  { id: 'dune_eye', region: 'sun', en: 'Dune Eye', tr: 'Kum Gözü', stat: 'hp', val: 0.12, color: '#e6c98d' },
  { id: 'void_shard', region: 'shadow', en: 'Void Shard', tr: 'Boşluk Kristali', stat: 'atk', val: 0.12, color: '#a86bff' },
  { id: 'hollow_mask', region: 'shadow', en: 'Hollow Mask', tr: 'Boş Maske', stat: 'lifesteal', val: 0.04, color: '#d6c2ff' },
];

export const PETS = {
  ember_fox: { id: 'ember_fox', egg: 'amber', en: 'Ember Fox', tr: 'Kor Tilki', tint: '#ffffff', emissive: '#ff5a1f', scale: 1, perk: 'burn', perkEn: 'Assist hits burn for 2× damage', perkTr: 'Yardım saldırıları 2× yakar' },
  frost_wolf: { id: 'frost_wolf', egg: 'frost', en: 'Frost Wolf', tr: 'Ayaz Kurt', tint: '#dfefff', emissive: '#7fd8ff', scale: 1.15, perk: 'guard', perkEn: '−12% damage taken', perkTr: 'Alınan hasar −%12' },
  shadow_cat: { id: 'shadow_cat', egg: 'shadow', en: 'Shadow Panther', tr: 'Gölge Panter', tint: '#3a3346', emissive: '#a86bff', scale: 1.05, perk: 'crit', perkEn: '+12% crit chance', perkTr: '+%12 kritik şansı' },
  star_drake: { id: 'star_drake', egg: 'star', en: 'Star Drake', tr: 'Yıldız Ejder', tint: '#b48cff', emissive: '#ffd23f', scale: 1.1, perk: 'nova', perkEn: 'Every 5th assist: 4× star burst', perkTr: 'Her 5. yardım: 4× yıldız patlaması', wings: true },
};
export const EGGS = [
  { id: 'amber', pet: 'ember_fox', en: 'Amber Egg', tr: 'Kehribar Yumurta', color: '#ff9a3d', cost: 0 },
  { id: 'frost', pet: 'frost_wolf', en: 'Frost Egg', tr: 'Buz Yumurta', color: '#7fd8ff', cost: 60 },
  { id: 'shadow', pet: 'shadow_cat', en: 'Shadow Egg', tr: 'Gölge Yumurta', color: '#8a5bd6', cost: 120 },
  { id: 'star', pet: 'star_drake', en: 'Star Egg', tr: 'Yıldız Yumurta', color: '#ffd23f', cost: 200 },
];
export const PET_STAGES = [
  { lvl: 1, en: 'Cub', tr: 'Yavru', scale: 0.62 },
  { lvl: 25, en: 'Scout', tr: 'Gözcü', scale: 0.8 },
  { lvl: 50, en: 'Guardian', tr: 'Muhafız', scale: 1.0 },
  { lvl: 75, en: 'Legend', tr: 'Efsane', scale: 1.25 },
];
export const PET_GEAR = [
  { id: 'claw', en: 'Claw', tr: 'Pençe', stat: 'atk' },
  { id: 'hide', en: 'Hide Armor', tr: 'Post Zırh', stat: 'hp' },
  { id: 'charm', en: 'Charm', tr: 'Tılsım', stat: 'perk' },
];

export const EVOLUTIONS = [
  { lvl: 10, en: 'Vanguard', tr: 'Öncü' },
  { lvl: 40, en: 'Commander', tr: 'Kumandan' },
  { lvl: 80, en: 'Winged', tr: 'Kanatlı' },
  { lvl: 120, en: 'Sovereign', tr: 'Hükümdar' },
];
export const SKINS = [
  { id: 'default', en: 'Classic', tr: 'Klasik', tint: null, cost: 0 },
  { id: 'crescent', en: 'Night Crescent', tr: 'Gece Hilali', tint: '#8f9cff', glow: '#b8c4ff', cost: 80 },
  { id: 'crystal', en: 'Ice Crystal', tr: 'Buz Kristali', tint: '#bfefff', glow: '#7fd8ff', cost: 120 },
  { id: 'phoenix', en: 'Phoenix Fire', tr: 'Anka Ateşi', tint: '#ffb27a', glow: '#ff6a2a', cost: 160 },
];

export const DAILY = [
  { id: 'slay', en: 'Slay 40 monsters', tr: '40 canavar avla', goal: 40, stat: 'kills', reward: { gold: 600, diamonds: 5 } },
  { id: 'forge', en: 'Forge 15 times', tr: '15 kez döv', goal: 15, stat: 'forges', reward: { gold: 400, hammers: 10 } },
  { id: 'elite', en: 'Defeat 3 elites', tr: '3 seçkin yen', goal: 3, stat: 'elites', reward: { diamonds: 8 } },
  { id: 'skills', en: 'Cast 30 skills', tr: '30 yetenek kullan', goal: 30, stat: 'casts', reward: { gold: 500 } },
  { id: 'chest', en: 'Open 2 chests', tr: '2 sandık aç', goal: 2, stat: 'chests', reward: { ore: 30, diamonds: 3 } },
  { id: 'upgrade', en: 'Upgrade gear 5 times', tr: '5 kez ekipman geliştir', goal: 5, stat: 'upgrades', reward: { iron: 80 } },
];
export const MAIN_QUESTS = [
  { en: 'Reach level 3', tr: '3. seviyeye ulaş', type: 'level', goal: 3, reward: { gold: 300, hammers: 10 } },
  { en: 'Forge 5 items', tr: '5 eşya döv', type: 'forges', goal: 5, reward: { gold: 300 } },
  { en: 'Hatch your first egg', tr: 'İlk yumurtanı çatlat', type: 'pets', goal: 1, reward: { diamonds: 20 } },
  { en: 'Reach level 10 — evolve!', tr: '10. seviye — evrimleş!', type: 'level', goal: 10, reward: { diamonds: 30 } },
  { en: 'Defeat the Bone King', tr: 'Kemik Kral’ı yen', type: 'boss', goal: 'vale', reward: { diamonds: 40, gold: 2000 } },
  { en: 'Enter the Jade Forest', tr: 'Yeşim Ormanı’na gir', type: 'level', goal: 21, reward: { gold: 3000 } },
  { en: 'Equip an Epic item', tr: 'Destansı bir eşya kuşan', type: 'rarity', goal: 3, reward: { diamonds: 30 } },
  { en: 'Defeat Elder Root', tr: 'Kadim Kök’ü yen', type: 'boss', goal: 'jade', reward: { diamonds: 60, gold: 6000 } },
  { en: 'Reach level 40 — Commander', tr: '40. seviye — Kumandan', type: 'level', goal: 40, reward: { diamonds: 80 } },
  { en: 'Defeat the Ymir Lich', tr: 'Ymir Liç’i yen', type: 'boss', goal: 'frost', reward: { diamonds: 80, gold: 15000 } },
  { en: 'Raise a pet to Guardian', tr: 'Bir yoldaşı Muhafız yap', type: 'petlvl', goal: 50, reward: { diamonds: 100 } },
  { en: 'Defeat the Ifrit Lord', tr: 'İfrit Lordu’nu yen', type: 'boss', goal: 'ember', reward: { diamonds: 120, gold: 40000 } },
  { en: 'Reach level 80 — Winged', tr: '80. seviye — Kanatlı', type: 'level', goal: 80, reward: { diamonds: 150 } },
  { en: 'Defeat Pharaoh Rex', tr: 'Firavun Reks’i yen', type: 'boss', goal: 'sun', reward: { diamonds: 150, gold: 90000 } },
  { en: 'Defeat The Hollow King', tr: 'Boş Kral’ı yen', type: 'boss', goal: 'shadow', reward: { diamonds: 300 } },
  { en: 'Reach level 120 — Sovereign', tr: '120. seviye — Hükümdar', type: 'level', goal: 120, reward: { diamonds: 500 } },
];

export const MAX_LEVEL = 120;
// EXP needed to go from level L to L+1 (L starts at 0). Tuned so level 100 takes ~720k EXP total.
export const expNeed = (L) => Math.round(6 + 3.5 * L + 0.5 * L * L + 0.02195 * L * L * L);
