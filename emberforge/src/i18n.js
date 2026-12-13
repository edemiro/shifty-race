import { st } from './state.js';
const D = {
  forge: ['Forge', 'Demirhane'], hero: ['Hero', 'Kahraman'], bag: ['Bag', 'Çanta'], skills: ['Skills', 'Yetenekler'], pet: ['Pet', 'Yoldaş'], map: ['Map', 'Harita'], quests: ['Quests', 'Görevler'],
  forgeLv: ['Forge Lv', 'Ocak Sv'], upgrade: ['Upgrade', 'Geliştir'], hammers: ['Hammers', 'Çekiç'], nextIn: ['next in', 'sonraki'], tapToForge: ['TAP TO FORGE', 'DÖVMEK İÇİN DOKUN'],
  auto: ['Auto', 'Oto'], autoSell: ['Auto-sell weaker', 'Zayıfları oto sat'], autoForge: ['Auto forge', 'Oto dövme'], equip: ['Equip', 'Kuşan'], sell: ['Sell', 'Sat'], equipped: ['Equipped', 'Kuşanıldı'],
  better: ['Better', 'Daha iyi'], worse: ['Weaker', 'Daha zayıf'], power: ['Power', 'Güç'], level: ['Level', 'Seviye'], exp: ['EXP', 'TP'],
  atk: ['Attack', 'Saldırı'], hp: ['Health', 'Can'], def: ['Defense', 'Savunma'], crit: ['Crit', 'Kritik'], aspd: ['Attack speed', 'Saldırı hızı'], lifesteal: ['Lifesteal', 'Can çalma'], regen: ['Regen', 'Yenilenme'],
  evolution: ['Evolution', 'Evrim'], skins: ['Skins', 'Görünümler'], switchHero: ['Switch hero', 'Kahraman değiştir'], switchNote: ['Level & EXP stay. Skills reset, points refunded.', 'Seviye ve TP korunur. Yetenekler sıfırlanır, puanlar iade edilir.'],
  gear: ['Gear', 'Ekipman'], charms: ['Charms', 'Tılsımlar'], materials: ['Materials', 'Malzemeler'], sellWeaker: ['Sell all weaker', 'Zayıfların hepsini sat'], empty: ['Empty', 'Boş'],
  points: ['Skill points', 'Yetenek puanı'], rank: ['Rank', 'Kademe'], unlocksAt: ['Unlocks at Lv', 'Açılır: Sv'], bar: ['Skill bar (auto order)', 'Yetenek çubuğu (oto sıra)'], autoCast: ['Auto-cast skills', 'Yetenekleri oto kullan'], reset: ['Reset (free)', 'Sıfırla (ücretsiz)'],
  hatch: ['Hatch', 'Çatlat'], free: ['FREE', 'ÜCRETSİZ'], feed: ['Feed', 'Besle'], active: ['Active', 'Aktif'], setActive: ['Take along', 'Yanına al'], eggs: ['Eggs', 'Yumurtalar'], myPets: ['My pets', 'Yoldaşlarım'], noPet: ['Hatch an egg to get your first companion!', 'İlk yoldaşın için bir yumurta çatlat!'],
  regions: ['Regions', 'Bölgeler'], travel: ['Travel', 'Git'], here: ['You are here', 'Buradasın'], locked: ['Locked', 'Kilitli'], findTarget: ['Find target', 'Hedef bul'], camera: ['Camera', 'Kamera'], near: ['Near', 'Yakın'], wide: ['Wide', 'Geniş'], far: ['Far', 'Uzak'], autoRange: ['Auto-hunt range', 'Oto av menzili'], bossDown: ['Boss defeated', 'Boss yenildi'],
  main: ['Main quest', 'Ana görev'], daily: ['Daily quests', 'Günlük görevler'], claim: ['Claim', 'Al'], done: ['Done', 'Tamam'], allDone: ['All main quests complete!', 'Tüm ana görevler tamam!'],
  settings: ['Settings', 'Ayarlar'], language: ['Language', 'Dil'], music: ['Music', 'Müzik'], sound: ['Sound', 'Ses'], graphics: ['Graphics', 'Grafik'], resetProgress: ['Reset progress', 'İlerlemeyi sıfırla'], tapAgain: ['Tap again to reset', 'Sıfırlamak için tekrar dokun'], credits: ['Credits', 'Emeği geçenler'],
  chooseHero: ['Choose your hero', 'Kahramanını seç'], start: ['Start adventure', 'Maceraya başla'], defeated: ['Defeated', 'Yenildin'], respawning: ['Respawning…', 'Yeniden doğuyor…'],
  levelUp: ['LEVEL UP', 'SEVİYE ATLADIN'], evolved: ['EVOLVED', 'EVRİMLEŞTİ'], newItem: ['New item', 'Yeni eşya'], compare: ['vs equipped', 'kuşanılana göre'], max: ['Max', 'Maks'],
  autoHunt: ['AUTO', 'OTO'], loading: ['Loading the world…', 'Dünya yükleniyor…'], target: ['Target', 'Hedef'], stage: ['Stage', 'Evre'], stars: ['Stars', 'Yıldız'],
  setBonus: ['Set bonus', 'Set bonusu'], close: ['Close', 'Kapat'], details: ['Details', 'Detay'], unequip: ['Unequip', 'Çıkar'], perk: ['Perk', 'Yetenek'], notEnough: ['Not enough', 'Yetersiz'],
  install: ['Install app', 'Uygulamayı yükle'], installHow: ['In Safari tap Share → Add to Home Screen', 'Safari’de Paylaş → Ana Ekrana Ekle’ye dokun'], buy: ['Buy', 'Satın al'], owned: ['Owned', 'Sahip'], use: ['Use', 'Kullan'], inUse: ['In use', 'Kullanımda'],
};
export function t(k) { const v = D[k]; if (!v) return k; return st() && st().lang === 'tr' ? v[1] : v[0]; }
