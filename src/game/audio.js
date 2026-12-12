// Small WebAudio synth: engine, tyre squeal, nitro whoosh, impacts, beeps.
let ctx = null;
let master = null;
let enabled = true;

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.55 : 0;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function setSound(on) {
  enabled = on;
  if (master) master.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.05);
}
function noiseBuffer() {
  const b = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

export function beep(freq = 660, dur = 0.18, vol = 0.35) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'square'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(master);
  o.start(); o.stop(ctx.currentTime + dur + 0.02);
}
export function thump(vol = 0.5) {
  if (!ctx) return;
  const s = ctx.createBufferSource(); s.buffer = noiseBuffer();
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
  s.connect(f).connect(g).connect(master); s.start(); s.stop(ctx.currentTime + 0.3);
}

export class EngineSound {
  constructor(ev) {
    this.ok = !!ctx;
    if (!this.ok) return;
    this.ev = ev;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(master);
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 900; this.filter.Q.value = 2;
    this.filter.connect(this.out);
    this.o1 = ctx.createOscillator(); this.o1.type = ev ? 'sine' : 'sawtooth';
    this.o2 = ctx.createOscillator(); this.o2.type = ev ? 'triangle' : 'square';
    const g2 = ctx.createGain(); g2.gain.value = ev ? 0.25 : 0.35;
    this.o1.connect(this.filter); this.o2.connect(g2).connect(this.filter);
    this.o1.start(); this.o2.start();
    // tyre squeal
    this.sq = ctx.createBufferSource(); this.sq.buffer = noiseBuffer(); this.sq.loop = true;
    this.sqF = ctx.createBiquadFilter(); this.sqF.type = 'bandpass'; this.sqF.frequency.value = 1800; this.sqF.Q.value = 6;
    this.sqG = ctx.createGain(); this.sqG.gain.value = 0;
    this.sq.connect(this.sqF).connect(this.sqG).connect(master); this.sq.start();
    // nitro
    this.ni = ctx.createBufferSource(); this.ni.buffer = noiseBuffer(); this.ni.loop = true;
    this.niF = ctx.createBiquadFilter(); this.niF.type = 'highpass'; this.niF.frequency.value = 2500;
    this.niG = ctx.createGain(); this.niG.gain.value = 0;
    this.ni.connect(this.niF).connect(this.niG).connect(master); this.ni.start();
  }
  update(rpm01, throttle, slip, nitro, speed01) {
    if (!this.ok) return;
    const t = ctx.currentTime;
    if (this.ev) {
      const f = 180 + speed01 * 900;
      this.o1.frequency.setTargetAtTime(f, t, 0.05);
      this.o2.frequency.setTargetAtTime(f * 1.5, t, 0.05);
      this.filter.frequency.setTargetAtTime(1200 + speed01 * 2500, t, 0.05);
      this.out.gain.setTargetAtTime(0.05 + throttle * 0.06 + speed01 * 0.05, t, 0.08);
    } else {
      const f = 38 + rpm01 * 150;
      this.o1.frequency.setTargetAtTime(f, t, 0.03);
      this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03);
      this.filter.frequency.setTargetAtTime(500 + rpm01 * 1600 + throttle * 600, t, 0.05);
      this.out.gain.setTargetAtTime(0.1 + throttle * 0.12 + rpm01 * 0.05, t, 0.06);
    }
    this.sqG.gain.setTargetAtTime(Math.min(0.22, slip * 0.3), t, 0.05);
    this.niG.gain.setTargetAtTime(nitro ? 0.12 : 0, t, 0.08);
  }
  stop() {
    if (!this.ok) return;
    const t = ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.1); this.sqG.gain.setTargetAtTime(0, t, 0.05); this.niG.gain.setTargetAtTime(0, t, 0.05);
    setTimeout(() => { try { this.o1.stop(); this.o2.stop(); this.sq.stop(); this.ni.stop(); } catch { /* */ } }, 400);
  }
}
