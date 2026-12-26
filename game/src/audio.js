// Tiny WebAudio synth: soft plucks, chimes and a gentle pad. No audio files.
let ctx = null, muted = false, padTimer = 0;
export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
}
export function toggleMute() { muted = !muted; return muted; }
function tone(freq, dur = 0.18, type = 'sine', vol = 0.12, when = 0, slide = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.05);
}
export const sfx = {
  step: () => tone(180 + Math.random() * 60, 0.07, 'triangle', 0.025),
  coin: () => { tone(988, 0.12, 'sine', 0.1); tone(1319, 0.22, 'sine', 0.1, 0.07); },
  shard: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'sine', 0.11, i * 0.09)),
  talk: () => tone(660, 0.1, 'triangle', 0.07),
  quest: () => [392, 523, 659].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, i * 0.1)),
  splash: () => tone(320, 0.3, 'sine', 0.06, 0, -180),
  bell: () => { tone(880, 1.2, 'sine', 0.12); tone(1320, 0.9, 'sine', 0.05, 0.02); },
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.5, 'triangle', 0.12, i * 0.16)),
};
const SCALE = [262, 294, 330, 392, 440, 523, 587];
export function ambientTick(now) {
  if (!ctx || muted || now - padTimer < 3400) return;
  padTimer = now;
  const f = SCALE[Math.floor(Math.random() * SCALE.length)];
  tone(f, 2.6, 'sine', 0.028); tone(f * 1.5, 2.6, 'sine', 0.016, 0.4);
}
