import { CARS } from './data/cars.js';

const KEY = 'shifty-race-save-v1';
const defaults = () => ({
  credits: 5000,
  owned: ['clio', 'fairy', 'luna'],
  selected: 'clio',
  cars: {}, // id -> { up:{}, paint, rim }
  best: {}, // districtId -> ms
  wins: 0,
  races: 0,
  district: 'pendik',
  time: 'sunset',
  settings: { camera: 0, tilt: false, sound: true, quality: 'auto' },
});

let state = null;
export function load() {
  if (state) return state;
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { s = null; }
  state = Object.assign(defaults(), s || {});
  state.settings = Object.assign(defaults().settings, state.settings || {});
  for (const c of CARS) if (c.gift && !state.owned.includes(c.id)) state.owned.push(c.id);
  return state;
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode etc. */ }
}
export function carState(id) {
  const s = load();
  if (!s.cars[id]) s.cars[id] = { up: {}, paint: null, rim: null, livery: true };
  return s.cars[id];
}
