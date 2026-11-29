// Tumbleworks sound — tiny WebAudio synth, no audio files.
// Every effect is an oscillator (or filtered noise) started on demand,
// so the game ships with zero assets and works fully offline.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(m) { muted = m; }

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  gain.gain.setValueAtTime(vol || 0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol, cutoff) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const t = ac.currentTime;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filt = ac.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = cutoff || 900;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol || 0.2, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filt).connect(gain).connect(ac.destination);
  src.start(t);
}

export function playThud(strength) {
  const s = Math.min(1, strength / 900);
  if (s < 0.15) return;
  tone(90 + s * 40, 0.12, 'sine', 0.10 + s * 0.14, 45);
  noiseBurst(0.06, 0.05 + s * 0.08, 500);
}

export function playClick() { tone(660, 0.05, 'square', 0.05); }

export function playSpawn() { tone(420, 0.09, 'triangle', 0.08, 640); }

export function playBoom() {
  noiseBurst(0.5, 0.5, 420);
  tone(70, 0.5, 'sine', 0.4, 28);
  tone(140, 0.25, 'sawtooth', 0.12, 40);
}

export function playWin() {
  [523, 659, 784, 1047].forEach((f, i) => {
    setTimeout(() => tone(f, 0.22, 'triangle', 0.14), i * 110);
  });
}

export function playPop() { tone(300, 0.07, 'sine', 0.1, 900); }
