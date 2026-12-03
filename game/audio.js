// audio.js — tiny sounds, made with WebAudio. No audio files, no network.
// One clear job: short beeps for a good word, a miss, a fever, and the end.
let ctx = null;
let muted = false;
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }
function tone(freq, dur, type, vol, when = 0) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  } catch (e) { /* sound is optional; the game plays fine silent */ }
}
export function soundGood() { tone(660, 0.12, "sine", 0.12); tone(880, 0.16, "sine", 0.10, 0.08); }
export function soundBad() { tone(180, 0.18, "square", 0.05); }
export function soundFever() { tone(523, 0.1, "triangle", 0.12); tone(659, 0.1, "triangle", 0.12, 0.09); tone(784, 0.2, "triangle", 0.12, 0.18); }
export function soundTick() { tone(1200, 0.05, "sine", 0.05); }
export function soundEnd() { tone(523, 0.15, "sine", 0.12); tone(392, 0.15, "sine", 0.12, 0.14); tone(330, 0.3, "sine", 0.12, 0.28); }
