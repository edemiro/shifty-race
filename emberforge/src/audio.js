// Synthesised SFX + two original electronic-fantasy music loops (no samples, no licences needed).
let ctx = null, master = null, musicBus = null, sfxBus = null;
let musicOn = true, sfxOn = true;
let seq = null;

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.32 : 0; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? 0.55 : 0; sfxBus.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export function setMusic(on) { musicOn = on; if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, ctx.currentTime, 0.2); }
export function setSfx(on) { sfxOn = on; if (sfxBus) sfxBus.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.05); }

let noiseBuf = null;
function noise() {
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; return s;
}
function env(g, t, a, d, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(type, f0, f1, dur, vol, dest = sfxBus, t = ctx.currentTime) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, 0.005, dur, vol); o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
function burst(fType, freq, dur, vol, q = 1, dest = sfxBus, t = ctx.currentTime) {
  const s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = fType; f.frequency.value = freq; f.Q.value = q;
  env(g, t, 0.003, dur, vol); s.connect(f).connect(g).connect(dest); s.start(t); s.stop(t + dur + 0.05);
}
export function sfx(name) {
  if (!ctx || !sfxOn) return;
  switch (name) {
    case 'hit': burst('bandpass', 1400, 0.08, 0.35, 1.2); tone('triangle', 220, 120, 0.08, 0.15); break;
    case 'crit': burst('bandpass', 2200, 0.12, 0.45, 1.5); tone('square', 660, 220, 0.12, 0.12); break;
    case 'kill': tone('sine', 520, 1040, 0.12, 0.12); tone('sine', 780, 1560, 0.16, 0.08, sfxBus, ctx.currentTime + 0.06); break;
    case 'cast': burst('highpass', 3000, 0.25, 0.18, 0.7); tone('sawtooth', 300, 900, 0.22, 0.06); break;
    case 'boom': burst('lowpass', 300, 0.6, 0.6, 0.8); tone('sine', 90, 40, 0.5, 0.4); break;
    case 'levelup': [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, 0, 0.25, 0.16, sfxBus, ctx.currentTime + i * 0.08)); break;
    case 'evolve': [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone('sawtooth', f, 0, 0.35, 0.1, sfxBus, ctx.currentTime + i * 0.1)); burst('highpass', 5000, 1.2, 0.15, 0.5); break;
    case 'charge': tone('sawtooth', 120, 900, 1.6, 0.08); break;
    case 'forge': burst('bandpass', 3200, 0.18, 0.5, 4); tone('square', 1800, 1400, 0.15, 0.06); tone('sine', 110, 70, 0.2, 0.3); break;
    case 'rare': [880, 1175, 1568].forEach((f, i) => tone('triangle', f, 0, 0.3, 0.12, sfxBus, ctx.currentTime + i * 0.07)); break;
    case 'chest': [659, 880, 1319].forEach((f, i) => tone('sine', f, 0, 0.3, 0.14, sfxBus, ctx.currentTime + i * 0.09)); break;
    case 'coin': tone('square', 1320, 1760, 0.08, 0.06); break;
    case 'click': tone('sine', 900, 700, 0.04, 0.08); break;
    case 'death': tone('sawtooth', 300, 60, 0.9, 0.15); break;
    case 'hatch': burst('bandpass', 1800, 0.3, 0.4, 2); [523, 784, 1047].forEach((f, i) => tone('triangle', f, 0, 0.3, 0.14, sfxBus, ctx.currentTime + 0.2 + i * 0.1)); break;
    default: break;
  }
}

// ------------------------------------------------------------------ music sequencer
const TRACKS = {
  neon: { bpm: 112, root: 50, prog: [[0, 3, 7, 10], [-4, 0, 3, 7], [-2, 2, 5, 9], [-5, -1, 2, 5]], arp: [0, 7, 12, 15, 12, 7, 3, 7] },
  pulse: { bpm: 136, root: 45, prog: [[0, 3, 7, 12], [1, 5, 8, 13], [-2, 3, 7, 10], [-4, 0, 3, 8]], arp: [0, 12, 7, 12, 3, 12, 7, 15] },
};
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export function playMusic(name = 'neon') {
  if (!ctx) return;
  if (seq && seq.name === name) return;
  stopMusic();
  const T = TRACKS[name];
  const spb = 60 / T.bpm / 4; // 16th note
  const delay = ctx.createDelay(); delay.delayTime.value = spb * 3;
  const fb = ctx.createGain(); fb.gain.value = 0.28;
  const wet = ctx.createGain(); wet.gain.value = 0.35;
  delay.connect(fb).connect(delay); delay.connect(wet).connect(musicBus);
  let step = 0, next = ctx.currentTime + 0.1;
  seq = { name, timer: null };
  const schedule = () => {
    while (next < ctx.currentTime + 0.25) {
      const bar = Math.floor(step / 16) % T.prog.length;
      const chord = T.prog[bar];
      const s = step % 16;
      // kick on 1 & 3 (+ syncopation), snare on 2 & 4, hats on 8ths
      if (s % 4 === 0) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, next); o.frequency.exponentialRampToValueAtTime(42, next + 0.15); env(g, next, 0.002, 0.22, 0.55); o.connect(g).connect(musicBus); o.start(next); o.stop(next + 0.3); }
      if (s === 4 || s === 12) burst('bandpass', 1800, 0.14, 0.22, 0.8, musicBus, next);
      if (s % 2 === 0) burst('highpass', 8000, 0.03, s % 4 === 2 ? 0.08 : 0.04, 1, musicBus, next);
      // bass
      if (s % 4 === 0 || s === 6 || s === 14) { const f = mtof(T.root - 12 + chord[0]); const o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(900, next); fl.frequency.exponentialRampToValueAtTime(180, next + spb * 2); env(g, next, 0.005, spb * 2.2, 0.2); o.connect(fl).connect(g).connect(musicBus); o.start(next); o.stop(next + spb * 3); }
      // pad on bar start
      if (s === 0) for (const n of chord) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = mtof(T.root + 12 + n); g.gain.setValueAtTime(0.0001, next); g.gain.linearRampToValueAtTime(0.035, next + 0.3); g.gain.linearRampToValueAtTime(0.0001, next + spb * 16); o.connect(g).connect(musicBus); o.connect(g); o.start(next); o.stop(next + spb * 16 + 0.1); }
      // arpeggio lead
      if (s % 2 === 0) { const n = T.root + 24 + chord[0] + T.arp[(s / 2) % T.arp.length]; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = mtof(n); env(g, next, 0.004, spb * 1.2, 0.035); o.connect(g); g.connect(musicBus); g.connect(delay); o.start(next); o.stop(next + spb * 1.5); }
      step++; next += spb;
    }
  };
  seq.timer = setInterval(schedule, 60);
  schedule();
}
export function stopMusic() { if (seq) { clearInterval(seq.timer); seq = null; } }
