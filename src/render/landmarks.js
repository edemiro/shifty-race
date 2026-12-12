// Istanbul landmarks built from primitives. Each builder returns a Group with its base at y=0.
import * as THREE from 'three';

const M = {};
function m(key, color, opts = {}) {
  if (!M[key]) M[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05, ...opts });
  return M[key];
}
const stone = () => m('stone', '#cfc3ad');
const stoneDark = () => m('stoneDark', '#a8977d');
const lead = () => m('lead', '#7d8a93', { roughness: 0.5, metalness: 0.5 });
const white = () => m('white', '#eeeeea');
const red = () => m('red', '#b5352a');
const steel = () => m('steel', '#b9c0c6', { roughness: 0.4, metalness: 0.7 });
const glow = () => m('glow', '#fff1c2', { emissive: '#ffd98a', emissiveIntensity: 0 });
export function setLandmarkNight(n) { glow().emissiveIntensity = n * 3; }

const add = (g, geo, mat, x = 0, y = 0, z = 0, ry = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; g.add(o); return o; };

function minaret(g, x, z, h, r = 1.1) {
  add(g, new THREE.CylinderGeometry(r * 0.8, r, h, 10), stone(), x, h / 2, z);
  add(g, new THREE.CylinderGeometry(r * 1.6, r * 1.2, 0.8, 12), stone(), x, h * 0.72, z);
  add(g, new THREE.CylinderGeometry(r * 1.5, r * 1.1, 0.6, 12), stone(), x, h * 0.9, z);
  add(g, new THREE.ConeGeometry(r * 0.95, h * 0.22, 10), lead(), x, h + h * 0.11, z);
  add(g, new THREE.SphereGeometry(0.35, 6, 4), glow(), x, h * 0.9 + 0.6, z);
}
function dome(g, x, y, z, r, mat = lead()) {
  add(g, new THREE.CylinderGeometry(r, r, r * 0.35, 20), stone(), x, y + r * 0.17, z);
  add(g, new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat, x, y + r * 0.35, z);
  add(g, new THREE.CylinderGeometry(0.15, 0.15, r * 0.45, 6), m('gold', '#d9b25a', { metalness: 0.8, roughness: 0.3 }), x, y + r * 1.35 + r * 0.2, z);
}

export const LANDMARKS = {
  mosque(scale = 1, minarets = 2) {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(34, 14, 34), stone(), 0, 7, 0);
    dome(g, 0, 14, 0, 13);
    for (const [x, z] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) dome(g, x, 14, z, 4.5);
    add(g, new THREE.BoxGeometry(30, 8, 14), stone(), 0, 4, 22);
    for (let i = -2; i <= 2; i++) dome(g, i * 6, 8, 22, 2.6);
    const ms = minarets === 6 ? [[-22, -22], [22, -22], [-22, 22], [22, 22], [-26, 32], [26, 32]] : minarets === 4 ? [[-20, -20], [20, -20], [-20, 26], [20, 26]] : [[-20, 18], [20, 18]];
    for (const [x, z] of ms) minaret(g, x, z, 46);
    g.scale.setScalar(scale);
    return g;
  },
  grandMosque() { return LANDMARKS.mosque(1.5, 6); },
  galata() {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(8.5, 9.5, 44, 24), stone(), 0, 22, 0);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; add(g, new THREE.BoxGeometry(1.4, 4, 0.6), m('win', '#3a3328'), Math.cos(a) * 9, 34, Math.sin(a) * 9, -a + Math.PI / 2); }
    add(g, new THREE.CylinderGeometry(10.2, 9, 1.4, 24), stoneDark(), 0, 45, 0);
    add(g, new THREE.CylinderGeometry(8.2, 8.2, 6, 24), stone(), 0, 49, 0);
    add(g, new THREE.ConeGeometry(9, 16, 24), lead(), 0, 60, 0);
    add(g, new THREE.SphereGeometry(0.8, 8, 6), glow(), 0, 47, 0);
    return g;
  },
  maiden() {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(22, 26, 4, 16), m('rock', '#7d766b'), 0, 0, 0);
    add(g, new THREE.BoxGeometry(26, 7, 18), white(), 0, 5, 0);
    add(g, new THREE.BoxGeometry(9, 22, 9), white(), 6, 11, 0);
    add(g, new THREE.CylinderGeometry(3.3, 3.6, 5, 12), white(), 6, 24.5, 0);
    add(g, new THREE.ConeGeometry(3.8, 8, 12), lead(), 6, 31, 0);
    add(g, new THREE.SphereGeometry(0.9, 8, 6), glow(), 6, 25, 0);
    return g;
  },
  bridge(len = 1500, color = '#c9ced3') {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.6 });
    const span = len * 0.62, towerH = 165, deckY = 64;
    for (const x of [-span / 2, span / 2]) {
      for (const z of [-14, 14]) add(g, new THREE.BoxGeometry(6, towerH, 6), mat, x, towerH / 2, z);
      add(g, new THREE.BoxGeometry(6, 8, 34), mat, x, towerH - 6, 0);
      add(g, new THREE.BoxGeometry(6, 6, 34), mat, x, deckY - 8, 0);
      add(g, new THREE.SphereGeometry(1.4, 6, 4), glow(), x, towerH + 2, -14);
    }
    add(g, new THREE.BoxGeometry(len, 4, 32), mat, 0, deckY, 0);
    // main cables (catenary) + hangers
    for (const z of [-15, 15]) {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, x = -len / 2 + t * len;
        let y;
        if (Math.abs(x) <= span / 2) { const u = x / (span / 2); y = deckY + 6 + (towerH - deckY - 6) * u * u; }
        else { const u = (Math.abs(x) - span / 2) / ((len - span) / 2); y = towerH - (towerH - deckY - 2) * u; }
        pts.push(new THREE.Vector3(x, y, z));
      }
      add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.9, 6), mat);
      for (let i = 1; i < 30; i++) {
        const x = -span / 2 + (i / 30) * span, u = x / (span / 2), y = deckY + 6 + (towerH - deckY - 6) * u * u;
        add(g, new THREE.CylinderGeometry(0.15, 0.15, y - deckY, 4), mat, x, (y + deckY) / 2, z);
      }
      // deck lights
      for (let i = 0; i < 24; i++) add(g, new THREE.SphereGeometry(0.8, 6, 4), glow(), -len / 2 + (i / 23) * len, deckY + 3, z);
    }
    return g;
  },
  fsmBridge() { return LANDMARKS.bridge(1500, '#d8dcdf'); },
  ortakoy() {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(18, 13, 18), m('baroque', '#f1ece2'), 0, 6.5, 0);
    dome(g, 0, 13, 0, 8.5);
    minaret(g, -12, 8, 30, 0.8); minaret(g, 12, 8, 30, 0.8);
    return g;
  },
  castle() {
    const g = new THREE.Group();
    const towers = [[0, 0, 13, 34], [70, 30, 11, 28], [-60, 50, 10, 26]];
    for (const [x, z, r, h] of towers) {
      add(g, new THREE.CylinderGeometry(r, r * 1.08, h, 16), stoneDark(), x, h / 2, z);
      add(g, new THREE.ConeGeometry(r * 1.1, h * 0.5, 16), lead(), x, h + h * 0.25, z);
    }
    for (let i = 0; i < towers.length; i++) {
      const a = towers[i], b = towers[(i + 1) % towers.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      add(g, new THREE.BoxGeometry(len, 14, 4), stoneDark(), (a[0] + b[0]) / 2, 7, (a[1] + b[1]) / 2, -Math.atan2(dz, dx));
    }
    return g;
  },
  tvTower() {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(30, 40, 30, 16), m('hill', '#4f6a3c'), 0, 15, 0);
    add(g, new THREE.CylinderGeometry(4, 9, 180, 16), white(), 0, 120, 0);
    add(g, new THREE.CylinderGeometry(13, 10, 18, 16), m('glassT', '#4b6d8c', { roughness: 0.2, metalness: 0.4 }), 0, 190, 0);
    add(g, new THREE.CylinderGeometry(1.2, 2.4, 80, 8), red(), 0, 240, 0);
    add(g, new THREE.SphereGeometry(1.6, 8, 6), m('blink', '#ff3b3b', { emissive: '#ff2020', emissiveIntensity: 2 }), 0, 281, 0);
    return g;
  },
  lighthouse() {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(30, 46, 22, 12), m('rock', '#7d766b'), 0, 11, 0);
    add(g, new THREE.CylinderGeometry(3.4, 4.4, 20, 16), white(), 0, 32, 0);
    add(g, new THREE.CylinderGeometry(4.8, 4.8, 1, 16), m('dark', '#333'), 0, 42.5, 0);
    add(g, new THREE.CylinderGeometry(2.6, 2.6, 4, 16), glow(), 0, 45, 0);
    add(g, new THREE.ConeGeometry(3.4, 3, 16), red(), 0, 48.5, 0);
    add(g, new THREE.BoxGeometry(12, 6, 10), white(), -8, 25, 4);
    return g;
  },
  cranes() {
    const g = new THREE.Group();
    const yel = m('yellow', '#e3a21a', { metalness: 0.4, roughness: 0.5 });
    for (let k = 0; k < 3; k++) {
      const x = k * 90;
      for (const z of [-30, 30]) add(g, new THREE.BoxGeometry(3, 70, 3), yel, x, 35, z);
      add(g, new THREE.BoxGeometry(5, 7, 70), yel, x, 72, 0);
      add(g, new THREE.BoxGeometry(8, 6, 8), red(), x, 66, (k - 1) * 12);
      // ship hull in dock
      add(g, new THREE.BoxGeometry(150, 16, 30), m('hull' + k, ['#a33b2e', '#2c4f7a', '#3d4a3f'][k]), x + 20, 6, 70);
      add(g, new THREE.BoxGeometry(24, 18, 22), white(), x - 30, 21, 70);
    }
    return g;
  },
  airport() {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(4, 7, 70, 12), white(), 0, 35, 0);
    const tulip = new THREE.LatheGeometry([new THREE.Vector2(3, 0), new THREE.Vector2(9, 6), new THREE.Vector2(13, 14), new THREE.Vector2(12, 20), new THREE.Vector2(7, 24)], 16);
    add(g, tulip, m('glassT', '#4b6d8c', { roughness: 0.2, metalness: 0.4 }), 0, 70, 0);
    add(g, new THREE.BoxGeometry(320, 22, 70), m('term', '#dfe3e7', { metalness: 0.3, roughness: 0.4 }), 120, 11, 160);
    // parked plane
    const p = new THREE.Group();
    add(p, new THREE.CylinderGeometry(2.2, 2.2, 40, 12).rotateZ(Math.PI / 2), white());
    add(p, new THREE.BoxGeometry(6, 0.6, 36), white(), 2, -0.5, 0);
    add(p, new THREE.BoxGeometry(3, 8, 0.5), red(), -18, 4, 0);
    p.position.set(-80, 4, 90); g.add(p);
    return g;
  },
  stadium() {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(110, 120, 30, 40, 1, true), m('stad', '#e7e2da', { side: THREE.DoubleSide }), 0, 15, 0);
    const arch = new THREE.TorusGeometry(80, 3, 8, 40, Math.PI);
    add(g, arch, steel(), 0, 20, 0, Math.PI / 2);
    for (let i = 0; i < 8; i++) add(g, new THREE.CylinderGeometry(1, 1, 50, 6), steel(), Math.cos(i) * 115, 25, Math.sin(i) * 115);
    return g;
  },
  terminal() {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(70, 70, 14, 32, 1, true), m('termB', '#c9c2b5', { side: THREE.DoubleSide }), 0, 7, 0);
    add(g, new THREE.TorusGeometry(70, 4, 6, 40), m('roofT', '#8a3a2c'), 0, 15, 0, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) {
      const bus = new THREE.Group();
      add(bus, new THREE.BoxGeometry(2.6, 3.4, 12), m('bus' + (i % 3), ['#e9e9e9', '#d23b2e', '#2c63a8'][i % 3]), 0, 2, 0);
      add(bus, new THREE.BoxGeometry(2.7, 1.1, 11), m('busw', '#1d2630'), 0, 2.6, 0);
      const a = (i / 10) * Math.PI * 2;
      bus.position.set(Math.cos(a) * 50, 0, Math.sin(a) * 50); bus.rotation.y = -a;
      g.add(bus);
    }
    return g;
  },
  sinanBridge() {
    const g = new THREE.Group();
    const arches = 28, len = 640;
    add(g, new THREE.BoxGeometry(len, 4, 9), stone(), 0, 12, 0);
    for (let i = 0; i <= arches; i++) add(g, new THREE.BoxGeometry(5, 12, 10), stoneDark(), -len / 2 + (i / arches) * len, 5, 0);
    return g;
  },
  aqueduct(len = 320) {
    const g = new THREE.Group();
    const h1 = 13, h2 = 11;
    add(g, new THREE.BoxGeometry(len, 3, 7), stone(), 0, h1 + h2 + 1.5, 0);
    add(g, new THREE.BoxGeometry(len, 2, 6.6), stone(), 0, h1, 0);
    const step = 14;
    for (let x = -len / 2; x <= len / 2; x += step) {
      if (Math.abs(x) < 14) continue; // big opening for the road
      add(g, new THREE.BoxGeometry(4, h1, 6.4), stoneDark(), x, h1 / 2, 0);
      add(g, new THREE.BoxGeometry(3.4, h2, 6), stoneDark(), x, h1 + h2 / 2, 0);
    }
    for (const x of [-14, 14]) add(g, new THREE.BoxGeometry(5, h1 + h2, 7), stoneDark(), x, (h1 + h2) / 2, 0);
    return g;
  },
  walls(len = 260) {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(len, 12, 4), stoneDark(), 0, 6, 0);
    for (let x = -len / 2; x <= len / 2; x += 40) {
      add(g, new THREE.BoxGeometry(12, 20, 12), stoneDark(), x, 10, 0);
      for (let k = -2; k <= 2; k++) add(g, new THREE.BoxGeometry(1.4, 1.6, 12.4), stoneDark(), x + k * 2.4, 20.8, 0);
    }
    for (let x = -len / 2; x <= len / 2; x += 3) add(g, new THREE.BoxGeometry(1.3, 1.6, 4.2), stoneDark(), x, 12.8, 0);
    return g;
  },
  haydarpasa() {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(90, 26, 30), m('hp', '#d9c7a8'), 0, 13, 0);
    for (const x of [-38, 38]) {
      add(g, new THREE.CylinderGeometry(7, 7, 34, 12), m('hp', '#d9c7a8'), x, 17, -12);
      add(g, new THREE.ConeGeometry(8, 14, 12), m('hpR', '#5e6d74'), x, 41, -12);
    }
    add(g, new THREE.BoxGeometry(92, 4, 32), m('hpR', '#5e6d74'), 0, 28, 0);
    return g;
  },
  ferry() {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(12, 4, 58), white(), 0, 1.5, 0);
    add(g, new THREE.BoxGeometry(12.2, 1.2, 58.2), m('ferryBand', '#2b2f36'), 0, 0.2, 0);
    add(g, new THREE.BoxGeometry(10, 3, 40), white(), 0, 5, 0);
    add(g, new THREE.BoxGeometry(10.2, 1.2, 40.2), m('ferryWin', '#24303d'), 0, 5.2, 0);
    add(g, new THREE.BoxGeometry(8, 2.5, 20), white(), 0, 7.7, 0);
    add(g, new THREE.CylinderGeometry(1.4, 1.6, 5, 10), m('ferryStack', '#e9e9e9'), 0, 11, 2);
    add(g, new THREE.CylinderGeometry(1.45, 1.45, 1.2, 10), m('ferryTop', '#222'), 0, 13, 2);
    return g;
  },
  marina() {
    const g = new THREE.Group();
    for (let i = 0; i < 14; i++) {
      const b = new THREE.Group();
      add(b, new THREE.BoxGeometry(4, 1.6, 13), white(), 0, 0.6, 0);
      add(b, new THREE.BoxGeometry(3, 1.4, 5), white(), 0, 2, -1);
      add(b, new THREE.CylinderGeometry(0.12, 0.12, 15, 4), steel(), 0, 8, 1);
      b.position.set(i * 7, 0, (i % 2) * 18); g.add(b);
    }
    add(g, new THREE.BoxGeometry(110, 0.8, 3), m('pier', '#8b7b66'), 45, 0.4, 9);
    return g;
  },
  pier() {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(6, 1, 180), m('pier', '#8b7b66'), 0, 1.5, 90);
    for (let z = 0; z <= 180; z += 12) for (const x of [-2.6, 2.6]) add(g, new THREE.CylinderGeometry(0.3, 0.3, 4, 6), m('pierPost', '#5a4a3a'), x, 0, z);
    for (let z = 10; z <= 180; z += 30) add(g, new THREE.SphereGeometry(0.5, 6, 4), glow(), 2.6, 5, z);
    return g;
  },
  mansions() {
    const g = new THREE.Group();
    const cols = ['#f3e3c8', '#e8c9d4', '#cfe0e8', '#f1f1e8', '#e6d2b0'];
    for (let i = 0; i < 6; i++) {
      const h = new THREE.Group();
      add(h, new THREE.BoxGeometry(16, 13, 14), m('mans' + (i % 5), cols[i % 5]), 0, 6.5, 0);
      add(h, new THREE.ConeGeometry(12, 6, 4), m('mansRoof', '#8f4636'), 0, 16, 0, Math.PI / 4);
      add(h, new THREE.CylinderGeometry(2.6, 2.6, 16, 8), m('mans' + (i % 5), cols[i % 5]), 7, 8, 6);
      add(h, new THREE.ConeGeometry(3, 5, 8), m('mansRoof', '#8f4636'), 7, 18.5, 6);
      h.position.set(i * 34, 0, (i % 2) * 22);
      g.add(h);
    }
    return g;
  },
  highrise() {
    const g = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const h = 60 + ((i * 37) % 50);
      add(g, new THREE.BoxGeometry(20, h, 20), m('hr' + (i % 3), ['#d8d2c6', '#c9d0d8', '#e2d9c9'][i % 3]), i * 32, h / 2, (i % 2) * 26);
      add(g, new THREE.BoxGeometry(20.4, h * 0.97, 4), m('hrw', '#46596d', { roughness: 0.25, metalness: 0.3 }), i * 32, h / 2, (i % 2) * 26 + 8.4);
    }
    return g;
  },
  skyline() {
    const g = new THREE.Group();
    const glass = ['#5f7e9b', '#4b6a7e', '#7b8fa3', '#6c7c66', '#8a7b6a'];
    for (let i = 0; i < 12; i++) {
      const h = 90 + ((i * 53) % 150), w = 22 + (i % 3) * 8;
      const x = (i % 6) * 42 + ((i * 13) % 11), z = Math.floor(i / 6) * 50 + ((i * 7) % 13);
      add(g, new THREE.BoxGeometry(w, h, w), m('sk' + (i % 5), glass[i % 5], { roughness: 0.15, metalness: 0.55 }), x, h / 2, z);
      if (i % 4 === 0) add(g, new THREE.CylinderGeometry(0.6, 1.2, 30, 6), steel(), x, h + 15, z);
      add(g, new THREE.SphereGeometry(1, 6, 4), m('blink', '#ff3b3b', { emissive: '#ff2020', emissiveIntensity: 2 }), x, h + 1, z);
    }
    return g;
  },
  islands() {
    const g = new THREE.Group();
    const isl = [[0, 0, 900, 120], [1300, 500, 600, 80], [-1100, 300, 500, 70], [2200, -200, 400, 50]];
    for (const [x, z, r, h] of isl) {
      const geo = new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      geo.scale(1, h / r, 0.55);
      add(g, geo, m('isle', '#4f6040', { flatShading: true }), x, -4, z);
    }
    return g;
  },
  lakeShore() {
    const g = new THREE.Group();
    for (let i = 0; i < 30; i++) add(g, new THREE.ConeGeometry(0.6, 3 + (i % 3), 5), m('reed', '#7d8a4a'), (i % 10) * 6, 1.5, Math.floor(i / 10) * 5);
    return g;
  },
  park() { return new THREE.Group(); },
  farm() {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(24, 10, 14), m('barn', '#8e3b2b'), 0, 5, 0);
    add(g, new THREE.ConeGeometry(15, 7, 4), m('barnRoof', '#5a5a5a'), 0, 13.5, 0, Math.PI / 4).scale.set(1, 1, 0.66);
    add(g, new THREE.CylinderGeometry(4, 4, 18, 12), m('silo', '#c9ccce', { metalness: 0.5 }), 18, 9, 4);
    for (let i = 0; i < 12; i++) add(g, new THREE.CylinderGeometry(1.1, 1.1, 1.6, 10).rotateZ(Math.PI / 2), m('hay', '#d8b860'), -30 + (i % 6) * 8, 1.1, 24 + Math.floor(i / 6) * 9);
    return g;
  },
  goldenHorn() { return LANDMARKS.mosque(0.9, 2); },
};
