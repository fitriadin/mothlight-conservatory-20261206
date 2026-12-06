// audio.js — soft glasshouse sounds, synthesized locally with WebAudio. No files, no network.

let ctx = null;
let master = null;
let ambienceNodes = null;
export let soundOn = true;

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

function tone(freq, dur, type = "sine", gain = 0.12, when = 0) {
  if (!soundOn) return;
  const c = ensureContext();
  if (!c) return;
  const t = c.currentTime + when;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export function playClick() { tone(660, 0.08, "triangle", 0.06); }
export function playPickup() { tone(523, 0.12, "triangle", 0.1); tone(784, 0.16, "triangle", 0.1, 0.07); }
export function playNope() { tone(196, 0.18, "sine", 0.09); tone(165, 0.22, "sine", 0.08, 0.08); }
export function playWater() { tone(392, 0.3, "sine", 0.07); tone(523, 0.3, "sine", 0.06, 0.12); tone(659, 0.35, "sine", 0.06, 0.24); }
export function playPump() { tone(98, 0.5, "sawtooth", 0.05); tone(147, 0.5, "sawtooth", 0.04, 0.1); tone(196, 0.6, "triangle", 0.08, 0.25); }
export function playCreak() { tone(220, 0.35, "sawtooth", 0.04); tone(262, 0.4, "sawtooth", 0.035, 0.15); }
export function playWin() {
  [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.7, "triangle", 0.1, i * 0.14));
}

export function startAmbience() {
  if (!soundOn || ambienceNodes) return;
  const c = ensureContext();
  if (!c) return;
  const g = c.createGain();
  g.gain.value = 0.028;
  g.connect(master);
  const o1 = c.createOscillator(); o1.type = "sine"; o1.frequency.value = 196;
  const o2 = c.createOscillator(); o2.type = "sine"; o2.frequency.value = 294;
  const lfo = c.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = c.createGain(); lfoGain.gain.value = 0.012;
  lfo.connect(lfoGain).connect(g.gain);
  o1.connect(g); o2.connect(g);
  o1.start(); o2.start(); lfo.start();
  ambienceNodes = { g, o1, o2, lfo };
}

export function setSound(on) {
  soundOn = on;
  if (!on && ambienceNodes) {
    try { ambienceNodes.o1.stop(); ambienceNodes.o2.stop(); ambienceNodes.lfo.stop(); } catch { /* already stopped */ }
    ambienceNodes = null;
  }
  if (on) startAmbience();
}
