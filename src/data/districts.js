// All 39 districts of Istanbul. lat/lon are approximate district centres (for the map screen).
// theme drives the scenery generator; landmarks are placed in the skyline / beside the road.
export const THEMES = {
  bosphorus: { label: 'Bosphorus shore', sea: true, ground: '#59614c', build: 'mixed', trees: 0.35, sky: 'clear' },
  marmara: { label: 'Marmara coast', sea: true, ground: '#6b6a55', build: 'apart', trees: 0.25, sky: 'haze' },
  blacksea: { label: 'Black Sea coast', sea: true, ground: '#4d5e3c', build: 'villa', trees: 0.8, sky: 'clear' },
  historic: { label: 'Historic peninsula', sea: false, ground: '#6e655a', build: 'old', trees: 0.2, sky: 'haze' },
  downtown: { label: 'Business district', sea: false, ground: '#5d6066', build: 'tower', trees: 0.15, sky: 'clear' },
  urban: { label: 'Dense city streets', sea: false, ground: '#686660', build: 'apart', trees: 0.15, sky: 'haze' },
  suburb: { label: 'New suburbs', sea: false, ground: '#6a6b5c', build: 'block', trees: 0.3, sky: 'clear' },
  forest: { label: 'Forest roads', sea: false, ground: '#3f5233', build: 'villa', trees: 1.0, sky: 'clear' },
  rural: { label: 'Countryside', sea: false, ground: '#7a7a4e', build: 'villa', trees: 0.45, sky: 'clear' },
  industrial: { label: 'Docks & industry', sea: true, ground: '#5f6064', build: 'ware', trees: 0.1, sky: 'haze' },
  lake: { label: 'Lakeside', sea: true, ground: '#5d6a4c', build: 'apart', trees: 0.35, sky: 'clear' },
  island: { label: 'Island roads', sea: true, ground: '#55613f', build: 'mansion', trees: 0.7, sky: 'clear' },
};

// landmark ids understood by render/landmarks.js
export const DISTRICTS = [
  // ---------------- European side (25) ----------------
  { id: 'arnavutkoy', name: 'Arnavutköy', side: 'EU', lat: 41.18, lon: 28.74, theme: 'rural', lm: ['airport'], lmName: 'Istanbul Airport tower', road: 'Hadımköy Road', hue: '#9bb06a' },
  { id: 'avcilar', name: 'Avcılar', side: 'EU', lat: 40.98, lon: 28.72, theme: 'lake', lm: ['lakeShore'], lmName: 'Küçükçekmece Lake', road: 'Marmara Avenue', hue: '#6aa3b0' },
  { id: 'bagcilar', name: 'Bağcılar', side: 'EU', lat: 41.04, lon: 28.85, theme: 'urban', lm: ['mosque'], lmName: 'Neighbourhood mosque', road: 'Mahmutbey Road', hue: '#c79a6c' },
  { id: 'bahcelievler', name: 'Bahçelievler', side: 'EU', lat: 41.00, lon: 28.86, theme: 'urban', lm: ['mosque'], lmName: 'Şirinevler square', road: 'Adnan Kahveci Blvd', hue: '#c9a27b' },
  { id: 'bakirkoy', name: 'Bakırköy', side: 'EU', lat: 40.98, lon: 28.87, theme: 'marmara', lm: ['marina', 'islands'], lmName: 'Ataköy Marina', road: 'Kennedy Avenue', hue: '#5f9ec9' },
  { id: 'basaksehir', name: 'Başakşehir', side: 'EU', lat: 41.09, lon: 28.80, theme: 'suburb', lm: ['stadium'], lmName: 'Olympic Stadium', road: 'Olympic Blvd', hue: '#8fae7e' },
  { id: 'bayrampasa', name: 'Bayrampaşa', side: 'EU', lat: 41.04, lon: 28.91, theme: 'urban', lm: ['mosque'], lmName: 'Old bazaar streets', road: 'Abdi İpekçi Avenue', hue: '#b89778' },
  { id: 'besiktas', name: 'Beşiktaş', side: 'EU', lat: 41.04, lon: 29.01, theme: 'bosphorus', lm: ['bridge', 'ortakoy'], lmName: '15 July Martyrs Bridge', road: 'Çırağan Avenue', hue: '#4a8fd6' },
  { id: 'beylikduzu', name: 'Beylikdüzü', side: 'EU', lat: 40.99, lon: 28.64, theme: 'marmara', lm: ['highrise'], lmName: 'Seaside high-rises', road: 'Yakuplu Coast Road', hue: '#6fb2c2' },
  { id: 'beyoglu', name: 'Beyoğlu', side: 'EU', lat: 41.03, lon: 28.98, theme: 'historic', lm: ['galata'], lmName: 'Galata Tower', road: 'Kemeraltı Street', hue: '#d98b5a' },
  { id: 'buyukcekmece', name: 'Büyükçekmece', side: 'EU', lat: 41.02, lon: 28.58, theme: 'lake', lm: ['sinanBridge'], lmName: 'Mimar Sinan Bridge', road: 'Lakeside Road', hue: '#6ab0a0' },
  { id: 'catalca', name: 'Çatalca', side: 'EU', lat: 41.14, lon: 28.46, theme: 'rural', lm: ['farm'], lmName: 'Rolling fields', road: 'Village Road', hue: '#b4b062' },
  { id: 'esenler', name: 'Esenler', side: 'EU', lat: 41.04, lon: 28.88, theme: 'urban', lm: ['terminal'], lmName: 'Bus Terminal', road: 'Otogar Road', hue: '#c08a6a' },
  { id: 'esenyurt', name: 'Esenyurt', side: 'EU', lat: 41.03, lon: 28.67, theme: 'suburb', lm: ['highrise'], lmName: 'Tower blocks', road: 'Doğan Araslı Blvd', hue: '#a7a090' },
  { id: 'eyupsultan', name: 'Eyüpsultan', side: 'EU', lat: 41.05, lon: 28.93, theme: 'historic', lm: ['mosque', 'goldenHorn'], lmName: 'Golden Horn & Pierre Loti', road: 'Golden Horn Road', hue: '#c7a35a' },
  { id: 'fatih', name: 'Fatih', side: 'EU', lat: 41.01, lon: 28.95, theme: 'historic', lm: ['grandMosque', 'aqueduct', 'walls'], lmName: 'Valens Aqueduct & domes', road: 'Atatürk Blvd', hue: '#d4a25e' },
  { id: 'gaziosmanpasa', name: 'Gaziosmanpaşa', side: 'EU', lat: 41.06, lon: 28.91, theme: 'urban', lm: ['mosque'], lmName: 'Hillside streets', road: 'Salihpaşa Avenue', hue: '#b48d74' },
  { id: 'gungoren', name: 'Güngören', side: 'EU', lat: 41.02, lon: 28.87, theme: 'urban', lm: ['mosque'], lmName: 'Textile quarter', road: 'Fevzi Çakmak Road', hue: '#c39a82' },
  { id: 'kagithane', name: 'Kağıthane', side: 'EU', lat: 41.08, lon: 28.97, theme: 'downtown', lm: ['skyline'], lmName: 'New towers', road: 'Cendere Road', hue: '#8a9ab8' },
  { id: 'kucukcekmece', name: 'Küçükçekmece', side: 'EU', lat: 41.00, lon: 28.78, theme: 'lake', lm: ['lakeShore'], lmName: 'Lake promenade', road: 'Halkalı Road', hue: '#5fa3a8' },
  { id: 'sariyer', name: 'Sarıyer', side: 'EU', lat: 41.17, lon: 29.05, theme: 'bosphorus', lm: ['fsmBridge', 'castle'], lmName: 'Rumeli Fortress', road: 'Bosphorus Coast Road', hue: '#3fa27a' },
  { id: 'silivri', name: 'Silivri', side: 'EU', lat: 41.07, lon: 28.25, theme: 'marmara', lm: ['pier'], lmName: 'Seaside pier', road: 'Coastal Highway', hue: '#79b3cf' },
  { id: 'sultangazi', name: 'Sultangazi', side: 'EU', lat: 41.11, lon: 28.87, theme: 'suburb', lm: ['mosque'], lmName: 'Hilltop blocks', road: 'Cebeci Road', hue: '#a69a7c' },
  { id: 'sisli', name: 'Şişli', side: 'EU', lat: 41.06, lon: 28.99, theme: 'downtown', lm: ['skyline'], lmName: 'Mecidiyeköy towers', road: 'Büyükdere Avenue', hue: '#7e8fb5' },
  { id: 'zeytinburnu', name: 'Zeytinburnu', side: 'EU', lat: 40.99, lon: 28.90, theme: 'marmara', lm: ['walls', 'islands'], lmName: 'Theodosian Walls', road: 'Coast Road', hue: '#6a9ec0' },
  // ---------------- Asian side (14) ----------------
  { id: 'adalar', name: 'Adalar', side: 'AS', lat: 40.87, lon: 29.09, theme: 'island', lm: ['mansions', 'ferry'], lmName: 'Büyükada mansions', road: 'Tour Road', hue: '#4fb08a' },
  { id: 'atasehir', name: 'Ataşehir', side: 'AS', lat: 40.99, lon: 29.11, theme: 'downtown', lm: ['skyline'], lmName: 'Finance Center', road: 'Atatürk Avenue', hue: '#8494c4' },
  { id: 'beykoz', name: 'Beykoz', side: 'AS', lat: 41.13, lon: 29.10, theme: 'bosphorus', lm: ['fsmBridge', 'castle'], lmName: 'Anadolu Fortress & woods', road: 'Beykoz Coast Road', hue: '#3e8f55', forest: true },
  { id: 'cekmekoy', name: 'Çekmeköy', side: 'AS', lat: 41.03, lon: 29.18, theme: 'forest', lm: ['tvTower'], lmName: 'Ömerli forest', road: 'Taşdelen Road', hue: '#4c9a5e' },
  { id: 'kadikoy', name: 'Kadıköy', side: 'AS', lat: 40.99, lon: 29.03, theme: 'marmara', lm: ['haydarpasa', 'ferry', 'maiden'], lmName: 'Moda & Haydarpaşa', road: 'Bağdat Avenue', hue: '#ff8a5c' },
  { id: 'kartal', name: 'Kartal', side: 'AS', lat: 40.89, lon: 29.19, theme: 'marmara', lm: ['highrise', 'islands'], lmName: 'Kartal coast', road: 'Coastal Road', hue: '#5fa6d6' },
  { id: 'maltepe', name: 'Maltepe', side: 'AS', lat: 40.93, lon: 29.13, theme: 'marmara', lm: ['islands', 'park'], lmName: 'Maltepe shore park', road: 'Bağdat Avenue', hue: '#68b0e0' },
  { id: 'pendik', name: 'Pendik', side: 'AS', lat: 40.88, lon: 29.25, theme: 'marmara', lm: ['marina', 'islands'], lmName: 'Pendik Marina', road: 'Erol Kaya Avenue', hue: '#ff6a3d', featured: true },
  { id: 'sancaktepe', name: 'Sancaktepe', side: 'AS', lat: 41.00, lon: 29.23, theme: 'suburb', lm: ['highrise'], lmName: 'Samandıra blocks', road: 'Samandıra Road', hue: '#a3a07a' },
  { id: 'sultanbeyli', name: 'Sultanbeyli', side: 'AS', lat: 40.96, lon: 29.27, theme: 'suburb', lm: ['mosque'], lmName: 'Hillside town', road: 'Fatih Blvd', hue: '#b09c78' },
  { id: 'sile', name: 'Şile', side: 'AS', lat: 41.18, lon: 29.61, theme: 'blacksea', lm: ['lighthouse'], lmName: 'Şile Lighthouse', road: 'Black Sea Road', hue: '#3aa0b8' },
  { id: 'tuzla', name: 'Tuzla', side: 'AS', lat: 40.82, lon: 29.30, theme: 'industrial', lm: ['cranes'], lmName: 'Tuzla Shipyards', road: 'Shipyard Road', hue: '#e0a03a' },
  { id: 'umraniye', name: 'Ümraniye', side: 'AS', lat: 41.02, lon: 29.12, theme: 'downtown', lm: ['tvTower', 'skyline'], lmName: 'Çamlıca view', road: 'Alemdağ Avenue', hue: '#8a90b8' },
  { id: 'uskudar', name: 'Üsküdar', side: 'AS', lat: 41.02, lon: 29.02, theme: 'bosphorus', lm: ['maiden', 'bridge', 'tvTower'], lmName: "Maiden's Tower", road: 'Paşalimanı Avenue', hue: '#e36b7b' },
];

export const DISTRICT_BY_ID = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));

// deterministic string hash → seed
export function seedOf(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
