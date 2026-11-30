// Tiny synthesized sounds for Emberfall Vale. No audio files are shipped:
// every effect is a short WebAudio oscillator blip created on demand, so
// the game stays fully offline and the dossier stays small. M toggles mute.
export function createAudio() {
  let ctx = null;
  let muted = false;
  function ensure() {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function blip(freq, dur, type = 'sine', vol = 0.08, slide = 0) {
    if (muted) return;
    const c = ensure(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, c.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), c.currentTime + dur);
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start(); o.stop(c.currentTime + dur);
  }
  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    gather() { blip(520, 0.09, 'triangle', 0.07, 180); },
    chop() { blip(180, 0.08, 'square', 0.05, -60); },
    craft() { blip(392, 0.12, 'triangle', 0.08, 220); blip(587, 0.14, 'triangle', 0.06, 120); },
    eat() { blip(660, 0.08, 'sine', 0.07, -120); },
    hurt() { blip(140, 0.18, 'sawtooth', 0.09, -70); },
    wolf() { blip(220, 0.3, 'sawtooth', 0.05, -110); },
    win() { [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.22, 'triangle', 0.08), i * 130)); },
    dawn() { blip(440, 0.25, 'sine', 0.05, 220); },
  };
}
