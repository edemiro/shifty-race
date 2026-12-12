// Stylised Istanbul map (SVG) with district dots.
import { DISTRICTS } from '../data/districts.js';

const LON0 = 28.18, LON1 = 29.72, LAT0 = 40.76, LAT1 = 41.3;
const W = 1000, H = 520;
const P = (lat, lon) => [((lon - LON0) / (LON1 - LON0)) * W, ((LAT1 - lat) / (LAT1 - LAT0)) * H];
const path = (pts, close = true) => pts.map(([la, lo], i) => `${i ? 'L' : 'M'}${P(la, lo).map((v) => v.toFixed(1)).join(' ')}`).join(' ') + (close ? ' Z' : '');

// European landmass (rough): Marmara coast in the south, Black Sea in the north, Bosphorus to the east
const EU = [
  [41.3, 28.18], [41.3, 28.62], [41.27, 28.85], [41.25, 29.03], [41.23, 29.09], [41.2, 29.07], [41.17, 29.06], [41.12, 29.06],
  [41.08, 29.045], [41.05, 29.02], [41.035, 29.005], [41.02, 28.985], [41.012, 28.98], [41.005, 28.975], [41.0, 28.94],
  [40.995, 28.9], [40.975, 28.87], [40.965, 28.82], [40.975, 28.76], [40.98, 28.72], [40.99, 28.66], [41.005, 28.6],
  [41.02, 28.55], [41.04, 28.45], [41.065, 28.32], [41.075, 28.18],
];
const AS = [
  [41.3, 29.12], [41.24, 29.13], [41.2, 29.1], [41.17, 29.085], [41.12, 29.08], [41.08, 29.065], [41.05, 29.04], [41.03, 29.025],
  [41.015, 29.015], [41.0, 29.02], [40.985, 29.025], [40.97, 29.05], [40.955, 29.08], [40.93, 29.12], [40.905, 29.16],
  [40.885, 29.2], [40.875, 29.25], [40.86, 29.28], [40.82, 29.3], [40.8, 29.36], [40.79, 29.5], [40.78, 29.72],
  [41.3, 29.72],
];
const BLACKSEA_AS = [[41.3, 29.12], [41.3, 29.72], [41.2, 29.72], [41.18, 29.6], [41.2, 29.4], [41.23, 29.25], [41.25, 29.15]];
const ISLANDS = [[40.875, 29.12, 9], [40.86, 29.09, 6], [40.88, 29.06, 4], [40.89, 29.04, 3]];
const LAKES = [[41.01, 28.77, 26, 16], [41.05, 28.575, 22, 26]];
const HORN = [[41.02, 28.975], [41.03, 28.96], [41.045, 28.945], [41.05, 28.935]];

export function istanbulSVG(selected, best = {}) {
  const dots = DISTRICTS.map((d) => {
    const [x, y] = P(d.lat, d.lon);
    const sel = d.id === selected;
    return `<g class="mapdot" data-id="${d.id}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})">
      <circle r="${sel ? 15 : 9}" fill="${d.hue}" opacity="${sel ? 0.35 : 0}"/>
      <circle r="${sel ? 8 : 6}" fill="${sel ? '#fff' : d.hue}" stroke="${sel ? d.hue : 'rgba(0,0,0,.45)'}" stroke-width="${sel ? 4 : 1.5}"/>
      ${best[d.id] ? '<circle r="2.4" fill="#ffd25a"/>' : ''}
      <circle r="22" fill="transparent"/>
      ${sel ? `<text y="-20" text-anchor="middle" font-size="17" font-weight="800" fill="#fff" style="paint-order:stroke" stroke="rgba(0,0,0,.6)" stroke-width="4">${d.name}</text>` : ''}
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
    <defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#123a5a"/><stop offset="1" stop-color="#0d2a44"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#sea)"/>
    <path d="${path(EU)}" fill="#26303a" stroke="#3b4856" stroke-width="2"/>
    <path d="${path(AS)}" fill="#29313b" stroke="#3b4856" stroke-width="2"/>
    <path d="${path(BLACKSEA_AS)}" fill="url(#sea)"/>
    <path d="${path(HORN, false)}" stroke="#123a5a" stroke-width="7" fill="none" stroke-linecap="round"/>
    ${LAKES.map(([la, lo, rx, ry]) => { const [x, y] = P(la, lo); return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#123a5a"/>`; }).join('')}
    ${ISLANDS.map(([la, lo, r]) => { const [x, y] = P(la, lo); return `<circle cx="${x}" cy="${y}" r="${r}" fill="#26303a" stroke="#3b4856"/>`; }).join('')}
    <text x="${P(41.27, 28.9)[0]}" y="${P(41.27, 28.9)[1]}" fill="#4f7799" font-size="15" font-weight="800" letter-spacing="4">BLACK SEA</text>
    <text x="${P(40.86, 28.62)[0]}" y="${P(40.86, 28.62)[1]}" fill="#4f7799" font-size="15" font-weight="800" letter-spacing="4">SEA OF MARMARA</text>
    <text x="${P(41.16, 28.25)[0]}" y="${P(41.16, 28.25)[1]}" fill="#6a7c8f" font-size="12" font-weight="800" letter-spacing="3">EUROPE</text>
    <text x="${P(41.1, 29.45)[0]}" y="${P(41.1, 29.45)[1]}" fill="#6a7c8f" font-size="12" font-weight="800" letter-spacing="3">ASIA</text>
    ${dots}
  </svg>`;
}
