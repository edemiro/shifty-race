// Procedurally painted textures: fairy / luna liveries, licence plates, body detail lines.
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function sparkle(g, x, y, r, color, alpha = 1) {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.22;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
  const glow = g.createRadialGradient(x, y, 0, x, y, r * 0.9);
  glow.addColorStop(0, 'rgba(255,255,255,0.9)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.beginPath(); g.arc(x, y, r * 0.9, 0, Math.PI * 2); g.fill();
  g.restore();
}
function star5(g, x, y, r, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i / 10) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}

// A wing as a closed bezier blob from root (0,0) to tip direction.
function wingPath(g, len, wid, curl) {
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(len * 0.25, -wid * 1.1, len * 0.85, -wid * (0.9 + curl), len, -wid * 0.15);
  g.bezierCurveTo(len * 0.95, wid * 0.35, len * 0.45, wid * 0.55, 0, 0);
  g.closePath();
}

// Original fairy figure in flight, facing right, centred on (0,0), height ~ 1 unit * s
function drawFairy(g, s, palette) {
  const { wingA, wingB, edge, body, hair, skin } = palette;
  g.save();
  g.scale(s, s);
  g.lineJoin = 'round';
  // wings (back pair then front pair)
  const wings = [
    { x: -0.05, y: -0.12, rot: -2.35, len: 0.62, wid: 0.2, curl: 0.25, a: 0.75 },
    { x: -0.05, y: -0.08, rot: -2.95, len: 0.5, wid: 0.16, curl: 0.1, a: 0.75 },
    { x: 0.0, y: -0.12, rot: -1.75, len: 0.66, wid: 0.22, curl: 0.3, a: 0.92 },
    { x: 0.0, y: -0.08, rot: -0.95, len: 0.48, wid: 0.17, curl: 0.15, a: 0.92 },
  ];
  for (const w of wings) {
    g.save();
    g.translate(w.x, w.y);
    g.rotate(w.rot);
    const gr = g.createLinearGradient(0, 0, w.len, 0);
    gr.addColorStop(0, wingA);
    gr.addColorStop(1, wingB);
    g.globalAlpha = w.a;
    wingPath(g, w.len, w.wid, w.curl);
    g.fillStyle = gr; g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 0.012; g.strokeStyle = edge; g.stroke();
    // veins
    g.lineWidth = 0.006;
    g.beginPath(); g.moveTo(0.02, 0); g.quadraticCurveTo(w.len * 0.5, -w.wid * 0.5, w.len * 0.92, -w.wid * 0.2); g.stroke();
    g.beginPath(); g.moveTo(0.04, 0); g.quadraticCurveTo(w.len * 0.5, w.wid * 0.05, w.len * 0.7, w.wid * 0.15); g.stroke();
    g.restore();
  }
  // trailing dress / body (leaning forward, flying right)
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(0.06, -0.2);
  g.bezierCurveTo(0.14, -0.05, 0.12, 0.08, 0.02, 0.2);
  g.bezierCurveTo(-0.1, 0.32, -0.32, 0.36, -0.46, 0.3);
  g.bezierCurveTo(-0.3, 0.24, -0.18, 0.18, -0.12, 0.05);
  g.bezierCurveTo(-0.08, -0.06, -0.03, -0.16, 0.06, -0.2);
  g.fill();
  g.lineWidth = 0.01; g.strokeStyle = edge; g.stroke();
  // dress ruffle highlights
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.008;
  g.beginPath(); g.moveTo(-0.1, 0.12); g.quadraticCurveTo(-0.25, 0.25, -0.42, 0.29); g.stroke();
  // legs trailing
  g.strokeStyle = skin; g.lineWidth = 0.028; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-0.36, 0.31); g.quadraticCurveTo(-0.5, 0.36, -0.6, 0.33); g.stroke();
  g.beginPath(); g.moveTo(-0.3, 0.3); g.quadraticCurveTo(-0.42, 0.4, -0.55, 0.42); g.stroke();
  // arm reaching forward with wand
  g.lineWidth = 0.024;
  g.beginPath(); g.moveTo(0.07, -0.13); g.quadraticCurveTo(0.2, -0.16, 0.31, -0.24); g.stroke();
  g.strokeStyle = edge; g.lineWidth = 0.012;
  g.beginPath(); g.moveTo(0.3, -0.24); g.lineTo(0.42, -0.33); g.stroke();
  g.fillStyle = '#fff6d6';
  star5(g, 0.45, -0.355, 0.055, -0.4); g.fill();
  g.strokeStyle = edge; g.lineWidth = 0.008; g.stroke();
  // head + hair flowing back
  g.fillStyle = hair;
  g.beginPath();
  g.moveTo(0.05, -0.33);
  g.bezierCurveTo(-0.05, -0.38, -0.2, -0.3, -0.3, -0.36);
  g.bezierCurveTo(-0.2, -0.24, -0.06, -0.24, 0.02, -0.23);
  g.fill();
  g.fillStyle = skin;
  g.beginPath(); g.arc(0.075, -0.29, 0.058, 0, Math.PI * 2); g.fill();
  g.fillStyle = hair;
  g.beginPath(); g.arc(0.065, -0.315, 0.05, Math.PI * 0.95, Math.PI * 2.05); g.fill();
  // tiny crown
  g.fillStyle = '#ffe2a8';
  g.beginPath(); g.moveTo(0.03, -0.355); g.lineTo(0.05, -0.39); g.lineTo(0.065, -0.36); g.lineTo(0.08, -0.395); g.lineTo(0.1, -0.355); g.closePath(); g.fill();
  g.restore();
}

// sparkle trail swirl from wand backwards
function trail(g, x0, y0, x1, y1, n, rnd, colors) {
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t + Math.sin(t * 9) * 26 * (1 - t);
    const y = y0 + (y1 - y0) * t + Math.cos(t * 7) * 18;
    const r = 4 + rnd() * 10 * (1 - t * 0.6);
    sparkle(g, x, y, r, colors[i % colors.length], 0.95 - t * 0.5);
  }
}
function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function flower(g, x, y, r, petal, center) {
  g.save(); g.translate(x, y);
  g.fillStyle = petal;
  for (let i = 0; i < 5; i++) {
    g.rotate((Math.PI * 2) / 5);
    g.beginPath(); g.ellipse(0, -r * 0.6, r * 0.38, r * 0.62, 0, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = center; g.beginPath(); g.arc(0, 0, r * 0.3, 0, Math.PI * 2); g.fill();
  g.restore();
}

// ------------------------------------------------------------------ FAIRY GT
function fairySide() {
  const [c, g] = canvas(1024, 512);
  const rnd = mulberry(7);
  // flowing ribbon swoosh along the door
  const rib = g.createLinearGradient(0, 0, 1024, 0);
  rib.addColorStop(0, 'rgba(255,255,255,0)');
  rib.addColorStop(0.3, 'rgba(255,236,246,0.85)');
  rib.addColorStop(1, 'rgba(231,164,140,0.9)');
  g.strokeStyle = rib; g.lineWidth = 7;
  g.beginPath(); g.moveTo(10, 400); g.bezierCurveTo(300, 330, 520, 470, 1010, 300); g.stroke();
  g.lineWidth = 3; g.strokeStyle = 'rgba(231,170,140,0.9)';
  g.beginPath(); g.moveTo(40, 430); g.bezierCurveTo(330, 360, 560, 495, 1010, 335); g.stroke();
  // flowers along the ribbon
  for (let i = 0; i < 7; i++) {
    const t = 0.1 + i * 0.12;
    flower(g, 40 + t * 950, 410 - Math.sin(t * 5) * 40 + (rnd() - 0.5) * 30, 10 + rnd() * 9, i % 2 ? '#ffffff' : '#ffd1e6', '#e7a98a');
  }
  g.save();
  g.translate(600, 250);
  drawFairy(g, 380, { wingA: 'rgba(255,255,255,0.95)', wingB: 'rgba(255,170,215,0.7)', edge: '#d9997a', body: '#fff0f7', hair: '#e8b07a', skin: '#ffe3d3' });
  g.restore();
  trail(g, 770, 115, 120, 260, 26, rnd, ['#fffbe8', '#ffd4ea', '#ffe8b8']);
  for (let i = 0; i < 40; i++) sparkle(g, rnd() * 1024, rnd() * 512, 2 + rnd() * 5, '#ffffff', 0.5 + rnd() * 0.5);
  return tex(c);
}
function fairyHood() {
  const [c, g] = canvas(1024, 1024);
  const rnd = mulberry(11);
  g.translate(512, 560);
  // symmetric pair of big wings (as seen from above)
  for (const sx of [-1, 1]) {
    g.save(); g.scale(sx, 1);
    for (const w of [{ rot: -0.55, len: 430, wid: 170, a: 0.85 }, { rot: 0.35, len: 330, wid: 120, a: 0.8 }]) {
      g.save(); g.rotate(w.rot); g.globalAlpha = w.a;
      const gr = g.createLinearGradient(0, 0, w.len, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,160,210,0.55)');
      wingPath(g, w.len, w.wid, 0.2); g.fillStyle = gr; g.fill();
      g.globalAlpha = 1; g.lineWidth = 6; g.strokeStyle = '#dca07e'; g.stroke();
      g.lineWidth = 3; g.beginPath(); g.moveTo(10, 0); g.quadraticCurveTo(w.len * 0.5, -w.wid * 0.5, w.len * 0.9, -w.wid * 0.2); g.stroke();
      g.restore();
    }
    g.restore();
  }
  g.fillStyle = '#fff6e2'; star5(g, 0, -10, 70); g.fill(); g.lineWidth = 6; g.strokeStyle = '#dca07e'; g.stroke();
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 70; i++) sparkle(g, rnd() * 1024, rnd() * 1024, 3 + rnd() * 9, i % 3 ? '#ffffff' : '#ffe0f0', 0.6 + rnd() * 0.4);
  return tex(c);
}

// ------------------------------------------------------------------ LUNA R
function stainedWing(g, len, wid, rot, rnd) {
  g.save(); g.rotate(rot);
  wingPath(g, len, wid, 0.25);
  g.save(); g.clip();
  const cols = ['#9fd8ff', '#c8a8ff', '#ff9fd2', '#8ff0d8', '#ffd98a', '#a7b8ff'];
  // voronoi-ish glass cells
  const pts = [];
  for (let i = 0; i < 16; i++) pts.push([rnd() * len, (rnd() - 0.6) * wid * 1.8]);
  const step = Math.max(2, len / 140);
  for (let x = 0; x < len; x += step) {
    for (let y = -wid * 1.2; y < wid * 0.7; y += step) {
      let best = 0, bd = 1e9, second = 1e9;
      for (let k = 0; k < pts.length; k++) {
        const d = (pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2;
        if (d < bd) { second = bd; bd = d; best = k; } else if (d < second) second = d;
      }
      const edge = Math.sqrt(second) - Math.sqrt(bd) < step * 1.4;
      g.fillStyle = edge ? '#c99a3e' : cols[best % cols.length];
      g.globalAlpha = edge ? 1 : 0.82;
      g.fillRect(x, y, step + 0.5, step + 0.5);
    }
  }
  g.restore();
  g.globalAlpha = 1;
  wingPath(g, len, wid, 0.25);
  g.lineWidth = Math.max(3, len / 90); g.strokeStyle = '#d4a548'; g.stroke();
  g.restore();
}
function crescent(g, x, y, r, rot = 0.5) {
  g.save(); g.translate(x, y); g.rotate(rot);
  const gr = g.createLinearGradient(-r, -r, r, r);
  gr.addColorStop(0, '#fff1b8'); gr.addColorStop(0.5, '#e8bf5c'); gr.addColorStop(1, '#b8862c');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.arc(r * 0.38, -r * 0.18, r * 0.84, 0, Math.PI * 2, true);
  g.fill('evenodd');
  g.restore();
}
function lunaSide() {
  const [c, g] = canvas(1024, 512);
  const rnd = mulberry(23);
  // gold pin-stripe
  g.strokeStyle = '#d4a548'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, 420); g.bezierCurveTo(350, 380, 650, 440, 1024, 360); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.moveTo(0, 432); g.bezierCurveTo(350, 392, 650, 452, 1024, 372); g.stroke();
  g.save(); g.translate(560, 250);
  stainedWing(g, 300, 110, -2.5, rnd);
  stainedWing(g, 330, 120, -1.65, rnd);
  stainedWing(g, 220, 80, -3.0, rnd);
  stainedWing(g, 230, 85, -0.95, rnd);
  g.restore();
  crescent(g, 600, 245, 92, 0.3);
  for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? '#fff3c4' : '#ffffff'; star5(g, rnd() * 1024, rnd() * 360, 4 + rnd() * 9, rnd()); g.fill(); }
  for (let i = 0; i < 30; i++) sparkle(g, rnd() * 1024, rnd() * 512, 2 + rnd() * 5, '#ffffff', 0.5 + rnd() * 0.5);
  return tex(c);
}
function lunaHood() {
  const [c, g] = canvas(1024, 1024);
  const rnd = mulberry(5);
  g.translate(512, 600);
  stainedWing(g, 400, 150, -0.6, rnd);
  stainedWing(g, 290, 100, 0.25, rnd);
  g.scale(-1, 1);
  stainedWing(g, 400, 150, -0.6, rnd);
  stainedWing(g, 290, 100, 0.25, rnd);
  g.setTransform(1, 0, 0, 1, 0, 0);
  crescent(g, 512, 520, 120, -0.4);
  for (let i = 0; i < 40; i++) { g.fillStyle = '#fff3c4'; star5(g, rnd() * 1024, rnd() * 1024, 5 + rnd() * 10, rnd()); g.fill(); }
  return tex(c);
}

const cache = {};
export function liveryTextures(kind) {
  if (cache[kind]) return cache[kind];
  if (kind === 'fairy') cache[kind] = { side: fairySide(), hood: fairyHood() };
  else if (kind === 'luna') cache[kind] = { side: lunaSide(), hood: lunaHood() };
  return cache[kind];
}

// Turkish-style plate: blue TR band + black characters
export function plateTexture(text) {
  const [c, g] = canvas(512, 112);
  g.fillStyle = '#f4f5f2'; g.fillRect(0, 0, 512, 112);
  g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(3, 3, 506, 106);
  g.fillStyle = '#1a47b8'; g.fillRect(6, 6, 58, 100);
  g.fillStyle = '#fff'; g.font = 'bold 30px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('TR', 35, 92);
  g.fillStyle = '#111'; g.font = 'bold 78px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 290, 60);
  return tex(c);
}

// Body detail map (white base with door gaps / skirt line) — multiplied with the paint.
export function detailTexture(opts) {
  const [c, g] = canvas(1024, 512);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 512);
  const { doors = [], vSides = [[0.16, 0.39], [0.61, 0.84]], cladding = 0 } = opts;
  for (const [v0, v1] of vSides) {
    const y0 = v0 * 512, y1 = v1 * 512;
    g.strokeStyle = 'rgba(20,20,24,0.75)'; g.lineWidth = 2.2;
    for (const u of doors) { g.beginPath(); g.moveTo(u * 1024, y0 + 10); g.lineTo(u * 1024, y1); g.stroke(); }
    if (cladding) {
      // lower black cladding band (SUVs) on the side nearest the ground
      const low = v0 < 0.5 ? y0 : y1;
      const h = cladding * 512;
      g.fillStyle = '#222428';
      g.fillRect(0, v0 < 0.5 ? low - h * 0.2 : low - h * 0.8, 1024, h);
    }
  }
  // bottom (underside) darker
  g.fillStyle = '#2a2a2a'; g.fillRect(0, 0, 1024, 0.07 * 512); g.fillRect(0, 0.93 * 512, 1024, 0.07 * 512);
  return tex(c);
}

export function radialTexture(inner = 'rgba(0,0,0,0.75)', outer = 'rgba(0,0,0,0)', size = 128) {
  const [c, g] = canvas(size, size);
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner); gr.addColorStop(0.55, inner.replace(/[\d.]+\)$/, (m) => `${parseFloat(m) * 0.6})`)); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = tex(c, false);
  return t;
}
