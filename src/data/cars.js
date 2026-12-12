// Car roster. Dimensions in metres (real-world sizes), performance tuned for arcade racing.
// shape: body profile family used by the procedural modeller.
export const CARS = [
  {
    id: 'clio', make: 'Renault', model: 'Clio', shape: 'hatch', tag: 'Nimble city hatch — your first ride.',
    L: 4.05, W: 1.80, H: 1.44, wb: 2.58, wheelR: 0.31, price: 0,
    color: '#b3122e', rim: '#c9ccd1', top: 182, accel: 9.8, grip: 0.86, nitro: 1.0, mass: 1150,
  },
  {
    id: 'i20', make: 'Hyundai', model: 'i20', shape: 'hatch', tag: 'Sharp lines, light on its feet.',
    L: 4.04, W: 1.775, H: 1.45, wb: 2.58, wheelR: 0.31, price: 6000,
    color: '#1f4fa8', rim: '#2b2e33', top: 188, accel: 9.4, grip: 0.87, nitro: 1.0, mass: 1130,
  },
  {
    id: 'corolla', make: 'Toyota', model: 'Corolla Sedan', shape: 'sedan', tag: 'Smooth, steady, never lets you down.',
    L: 4.63, W: 1.78, H: 1.435, wb: 2.70, wheelR: 0.32, price: 11000,
    color: '#e8e9ec', rim: '#b9bcc2', top: 198, accel: 9.1, grip: 0.88, nitro: 1.05, mass: 1300,
  },
  {
    id: 'megane', make: 'Renault', model: 'Megane Sedan', shape: 'sedan', tag: 'Long-legged motorway cruiser.',
    L: 4.63, W: 1.81, H: 1.44, wb: 2.71, wheelR: 0.32, price: 12000,
    color: '#3a3d43', rim: '#1d1f22', top: 202, accel: 9.0, grip: 0.87, nitro: 1.05, mass: 1320,
  },
  {
    id: 'chr', make: 'Toyota', model: 'C-HR', shape: 'coupesuv', tag: 'Coupé-crossover with attitude.',
    L: 4.36, W: 1.83, H: 1.56, wb: 2.64, wheelR: 0.34, price: 16000,
    color: '#0f6a8a', rim: '#25282c', twoTone: '#111316', top: 196, accel: 8.6, grip: 0.86, nitro: 1.1, mass: 1450,
  },
  {
    id: 'tucson', make: 'Hyundai', model: 'Tucson', shape: 'suv', tag: 'Parametric grille, big presence.',
    L: 4.50, W: 1.865, H: 1.65, wb: 2.68, wheelR: 0.36, price: 20000,
    color: '#4c5a52', rim: '#8e939a', top: 200, accel: 8.4, grip: 0.84, nitro: 1.1, mass: 1600,
  },
  {
    id: 't10x', make: 'Togg', model: 'T10X', shape: 'suv', tag: 'Türkiye\'s own electric SUV. Instant torque.',
    L: 4.60, W: 1.89, H: 1.68, wb: 2.89, wheelR: 0.37, price: 26000,
    color: '#2b6b78', rim: '#1b1d20', twoTone: '#0d0f11', top: 205, accel: 7.4, grip: 0.86, nitro: 1.15, mass: 1900, ev: true,
  },
  {
    id: 't10f', make: 'Togg', model: 'T10F', shape: 'fastback', tag: 'Electric fastback, slippery and quick.',
    L: 4.80, W: 1.88, H: 1.50, wb: 2.90, wheelR: 0.35, price: 30000,
    color: '#7a1f26', rim: '#1b1d20', top: 215, accel: 6.9, grip: 0.89, nitro: 1.15, mass: 1850, ev: true,
  },
  {
    id: 'ioniq5', make: 'Hyundai', model: 'IONIQ 5', shape: 'boxy', tag: 'Pixel-light retro-future EV.',
    L: 4.635, W: 1.89, H: 1.605, wb: 3.00, wheelR: 0.36, price: 32000,
    color: '#a7adae', rim: '#d3d6da', top: 210, accel: 6.6, grip: 0.87, nitro: 1.15, mass: 2000, ev: true,
  },
  {
    id: 'ioniq6', make: 'Hyundai', model: 'IONIQ 6', shape: 'streamliner', tag: 'Streamliner. Cuts through the air.',
    L: 4.855, W: 1.88, H: 1.495, wb: 2.95, wheelR: 0.35, price: 36000,
    color: '#56697a', rim: '#c4c8cc', top: 222, accel: 6.2, grip: 0.9, nitro: 1.2, mass: 1950, ev: true,
  },
  {
    id: 'apex', make: 'Shifty', model: 'Apex GT', shape: 'supercar', tag: 'Mid-engine house special. Pure speed.',
    L: 4.52, W: 1.96, H: 1.19, wb: 2.68, wheelR: 0.35, price: 55000,
    color: '#ff5a1f', rim: '#151618', top: 290, accel: 3.6, grip: 0.97, nitro: 1.3, mass: 1450,
  },
  {
    id: 'fairy', make: 'Shifty', model: 'Fairy GT', shape: 'gt', tag: 'Pearl pink with rose-gold fairies. A gift for someone special.',
    L: 4.58, W: 1.93, H: 1.26, wb: 2.70, wheelR: 0.35, price: 0, gift: true, livery: 'fairy', plate: '34 PERİ',
    color: '#f7a8cf', rim: '#e7b59a', top: 280, accel: 3.9, grip: 0.95, nitro: 1.3, mass: 1480,
  },
  {
    id: 'luna', make: 'Shifty', model: 'Luna R', shape: 'gt', tag: 'Lavender pearl, golden crescent, stained-glass wings.',
    L: 4.72, W: 1.95, H: 1.18, wb: 2.78, wheelR: 0.355, price: 0, gift: true, livery: 'luna', plate: '34 LUNA',
    color: '#c9b4f0', rim: '#d9b76a', top: 292, accel: 3.7, grip: 0.96, nitro: 1.35, mass: 1460, longHood: true,
  },
];

export const CAR_BY_ID = Object.fromEntries(CARS.map((c) => [c.id, c]));

export const PAINTS = [
  '#e8e9ec', '#14161a', '#8e959c', '#b3122e', '#ff5a1f', '#ffc21a',
  '#1f8a4c', '#0f6a8a', '#1f4fa8', '#3b2a8a', '#f7a8cf', '#c9b4f0',
];
export const RIMS = ['#c9ccd1', '#2b2e33', '#151618', '#e7b59a', '#d9b76a', '#ff5a1f'];

export const UPGRADES = [
  { id: 'engine', name: 'Engine', icon: '⚙️', desc: 'ECU remap, intake & exhaust. More top speed and pull.', cost: [1200, 2400, 4200, 6800, 10000] },
  { id: 'turbo', name: 'Turbo', icon: '🌀', desc: 'Bigger turbo & intercooler. Harder acceleration.', cost: [1500, 2900, 4800, 7500, 11000] },
  { id: 'tires', name: 'Tyres', icon: '🛞', desc: 'Stickier compound. More grip through corners.', cost: [900, 1800, 3200, 5200, 8000] },
  { id: 'susp', name: 'Suspension', icon: '🔩', desc: 'Coilovers & sway bars. Sharper turn-in, less roll.', cost: [1000, 2000, 3600, 5600, 8500] },
  { id: 'nitro', name: 'Nitro', icon: '🔥', desc: 'Bigger NOS bottle. Longer, stronger boost.', cost: [1100, 2200, 3800, 6000, 9000] },
  { id: 'weight', name: 'Weight', icon: '🪶', desc: 'Carbon panels, stripped interior. Lighter = quicker.', cost: [1300, 2600, 4400, 7000, 10500] },
];

// Effective performance after upgrades.
export function perf(car, up = {}) {
  const e = up.engine || 0, t = up.turbo || 0, ti = up.tires || 0, s = up.susp || 0, n = up.nitro || 0, w = up.weight || 0;
  const top = car.top * (1 + 0.035 * e + 0.006 * t + 0.008 * w);
  const accel = car.accel * (1 - 0.03 * e - 0.045 * t - 0.025 * w); // 0-100 seconds, lower is better
  const grip = car.grip * (1 + 0.022 * ti + 0.01 * s + 0.004 * w);
  const handling = car.grip * (1 + 0.012 * ti + 0.028 * s + 0.01 * w);
  const nitro = car.nitro * (1 + 0.09 * n);
  return { top, accel, grip, handling, nitro };
}

// 0..100 scores for the bars
export function scores(p) {
  return {
    speed: Math.min(100, (p.top - 150) / 1.9),
    accel: Math.min(100, (12 - p.accel) * 11),
    handling: Math.min(100, (p.handling - 0.75) * 330),
    nitro: Math.min(100, (p.nitro - 0.8) * 110),
  };
}
