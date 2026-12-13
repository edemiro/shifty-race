import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/cinzel/latin-ext-700.css';
import '@fontsource/cinzel/latin-ext-900.css';
import './style.css';
import * as THREE from 'three';
import { loadAll } from './assets.js';
import { render3D, currencyIcons } from './icons.js';
import * as G from './state.js';
import { World } from './world.js';
import { UI, heroSelect } from './ui.js';
import { unlock, setMusic, setSfx, playMusic } from './audio.js';
import { t } from './i18n.js';

const S = G.load();
// iOS home-screen apps can report a viewport shorter than the screen (leaving a dead strip at the bottom): size the app to the real screen.
function fitApp() {
  let h = window.innerHeight;
  const standalone = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  if (standalone && screen && screen.height) {
    const portrait = innerHeight >= innerWidth;
    const sh = portrait ? Math.max(screen.height, screen.width) : Math.min(screen.height, screen.width);
    if (sh > h && sh - h < 160) h = sh;
  }
  document.documentElement.style.setProperty('--appH', h + 'px');
}
fitApp();
addEventListener('resize', fitApp);
const ui = document.getElementById('ui');
ui.innerHTML = `<div class="loading"><h1>EMBERFORGE</h1><div class="bar xp big"><i style="width:4%"></i></div><p>${t('loading')}</p></div>`;
const bar = ui.querySelector('.bar i');
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('pointerdown', () => { unlock(); if (S.music) playMusic('neon'); }, { passive: true });
setMusic(S.music); setSfx(S.sfx);

const isPhone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 1100);
const quality = () => (S.quality === 'auto' ? (isPhone ? 'med' : 'high') : S.quality);

async function boot() {
  await loadAll((p) => { bar.style.width = `${Math.round(4 + p * 80)}%`; });
  currencyIcons();
  render3D();
  bar.style.width = '96%';
  if (!S.hero) heroSelect((id) => { S.hero = id; S.seenSelect2 = true; G.save(true); start(); });
  else if (!S.seenSelect2) heroSelect((id) => { if (id !== S.hero) G.switchHero(id); S.seenSelect2 = true; G.save(true); start(); }, S.hero);
  else start();
}

function start() {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality() !== 'low', powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = quality() !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const applyPR = () => renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality() === 'high' ? 2 : quality() === 'low' ? 1 : 1.5));
  applyPR();
  const overlay = document.createElement('canvas');
  const world = new World(renderer, overlay);
  const app = new UI(world);
  app.onQuality = () => { applyPR(); app.layout(); };
  world.loadRegion(S.region || 'vale');
  app.layout();
  addEventListener('resize', () => { fitApp(); app.layout(); });
  addEventListener('orientationchange', () => setTimeout(() => { fitApp(); app.layout(); }, 300));
  if (S.giftPending) { const n = S.giftPending; delete S.giftPending; G.save(true); setTimeout(() => app.giftModal(n), 900); }
  let last = performance.now();
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    world.update(dt);
    world.render();
    app.frame();
  };
  requestAnimationFrame(loop);
  setInterval(() => { G.regenHammers(); G.save(true); }, 10000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(true); });
  window.__game = { world, app, G };
}
boot().catch((e) => { ui.innerHTML = `<div class="loading"><h1>EMBERFORGE</h1><p>Failed to load: ${String(e.message || e)}</p></div>`; console.error(e); });

if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
