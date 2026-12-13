// Emberline Tactics — programmatic WebAudio sound effects.
// No audio files: every sound is a small oscillator envelope. The context
// is created on the first user gesture (browsers block sound before that),
// and M toggles mute. Silent until unlocked: the game never needs sound.

let ctx = null;
let muted = false;

function ensureCtx() {
  if (ctx === null) {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ensureCtx();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function blip(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ac = ensureCtx();
  if (ac === null) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  amp.gain.setValueAtTime(gain, ac.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(amp);
  amp.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

export function playSelect() { blip(660, 0.06, 'sine', 0.08); }
export function playMove() { blip(440, 0.09, 'sine', 0.1, 620); }
export function playHit() { blip(140, 0.16, 'triangle', 0.22, 70); }
export function playKill() { blip(180, 0.25, 'sawtooth', 0.14, 50); }
export function playMiss() { blip(320, 0.14, 'sine', 0.08, 180); }
export function playHeal() { blip(520, 0.18, 'sine', 0.09, 780); }
export function playBump() { blip(110, 0.08, 'square', 0.06); }
export function playWin() {
  if (muted) return;
  const ac = ensureCtx();
  if (ac === null) return;
  [523, 659, 784, 1047].forEach((freq, i) => {
    window.setTimeout(() => blip(freq, 0.28, 'sine', 0.12), i * 120);
  });
}
export function playLose() { blip(220, 0.5, 'sine', 0.1, 110); }
