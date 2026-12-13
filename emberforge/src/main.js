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
import { UI, heroSelect, titleScreen } from './ui.js';
import { unlock, setMusic, setSfx, playMusic } from './audio.js';
import { t } from './i18n.js';

const S = G.load();
// iOS home-screen apps sometimes start with a viewport shorter than the screen (dead strip at the bottom).
// Hiding and re-showing the full-height root makes WebKit measure the viewport again.
const isStandalone = () => navigator.standalone === true || !!(window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches));
function remeasure() {
  if (!isStandalone()) return;
  const el = document.getElementById('ui');
  if (!el) return;
  el.style.display = 'none'; void el.offsetHeight; void document.documentElement.offsetHeight;
  el.style.display = '';
  void el.offsetHeight;
}
// physical screen height, only when the reported screen clearly is this display
function screenH() {
  const sw = (window.screen && screen.width) || 0, sh = (window.screen && screen.height) || 0;
  const portrait = innerHeight >= innerWidth;
  const w = portrait ? Math.min(sw, sh) : Math.max(sw, sh), h = portrait ? Math.max(sw, sh) : Math.min(sw, sh);
  return Math.abs(w - innerWidth) <= 2 && h >= innerHeight ? h : 0;
}
function applyFullFix() {
  const root = document.documentElement, h = screenH();
  const on = !!S.fullfix && isStandalone() && h > 0;
  root.classList.toggle('fullfix', on);
  if (on) root.style.setProperty('--scrH', h + 'px'); else root.style.removeProperty('--scrH');
}
window.__viewportInfo = () => {
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:0;left:0;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);visibility:hidden';
  document.body.appendChild(p); const cs = getComputedStyle(p); const st = parseFloat(cs.paddingTop), sb = parseFloat(cs.paddingBottom); p.remove();
  const vv = window.visualViewport;
  return `vp ${innerWidth}×${innerHeight} · vv ${vv ? Math.round(vv.height) : '-'} · scr ${screen.width}×${screen.height} · dpr ${devicePixelRatio} · st ${st} sb ${sb} · app ${isStandalone() ? 'yes' : 'no'} · ui ${Math.round(document.getElementById('ui').getBoundingClientRect().height)}`;
};
window.__applyFullFix = applyFullFix;
applyFullFix();
remeasure();
const ui = document.getElementById('ui');
ui.innerHTML = `<div class="loading"><h1>EJDER YOLU</h1><p class="sub">DRAGON ROAD</p><div class="bar xp big"><i style="width:4%"></i></div><p>${t('loading')}</p></div>`;
const bar = ui.querySelector('.bar i');
document.addEventListener('gesturestart', (e) => e.preventDefault());
// iOS: after the keyboard (player name) or a viewport change the document can stay scrolled by a few
// dozen px. The fixed UI is still drawn in place but taps land that far off — the top looks dead.
const unscroll = () => { if (window.scrollY || window.scrollX || document.documentElement.scrollTop || document.body.scrollTop || (window.visualViewport && visualViewport.offsetTop > 0.5)) { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } };
addEventListener('scroll', unscroll, { passive: true });
document.addEventListener('focusout', () => setTimeout(unscroll, 60));
if (window.visualViewport) { visualViewport.addEventListener('scroll', unscroll); visualViewport.addEventListener('resize', () => setTimeout(unscroll, 60)); }
setInterval(unscroll, 1000);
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
  else {
    const title = () => titleScreen(() => start(), () => heroSelect((id) => { if (id !== S.hero) G.switchHero(id); G.save(true); title(); }, S.hero));
    title();
  }
}

function start() {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality() !== 'low', powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = quality() !== 'low';
  renderer.shadowMap.type = quality() === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  const applyPR = () => renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality() === 'high' ? 2 : quality() === 'low' ? 1 : 1.35));
  applyPR();
  const overlay = document.createElement('canvas');
  const world = new World(renderer, overlay);
  world.setTier(quality());
  world.setupPost(quality() !== 'low');
  const app = new UI(world);
  app.onQuality = () => { applyPR(); app.layout(); };
  world.loadRegion(S.region || 'vale');
  app.layout();
  const refit = () => { remeasure(); applyFullFix(); app.layout(); };
  addEventListener('resize', refit);
  addEventListener('orientationchange', () => setTimeout(refit, 300));
  addEventListener('pageshow', refit);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(refit, 120); });
  if (window.visualViewport) visualViewport.addEventListener('resize', refit);
  for (const ms of [60, 400, 1200, 3000]) setTimeout(refit, ms);
  if (S.giftPending) { const n = S.giftPending; delete S.giftPending; G.save(true); setTimeout(() => app.giftModal(n), 900); }
  // frame cap: phones default to 30 fps (half the GPU work and heat); 60 can be picked in settings
  const frameGap = () => { const f = S.fps || 'auto'; return f === '60' || f === 60 || (f === 'auto' && !isPhone) ? 0 : 1 / 30; };
  let last = performance.now(), acc = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    acc += Math.max(0, (now - last) / 1000); last = now;
    const gap = frameGap();
    if (gap && acc < gap - 0.006) return;
    const dt = Math.min(0.05, acc); acc = 0;
    world.update(dt);
    world.render();
    app.frame();
  };
  requestAnimationFrame(loop);
  setInterval(() => { G.regenHammers(); G.save(true); }, 10000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(true); });
  window.__game = { world, app, G };
}
boot().catch((e) => { ui.innerHTML = `<div class="loading"><h1>EJDER YOLU</h1><p>Failed to load: ${String(e.message || e)}</p></div>`; console.error(e); });

if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
