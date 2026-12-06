// Every sound is made with the Web Audio API, so the app has no audio files.
// Sounds are soft and short, never a game show. Browsers only allow sound
// after the first click or key press, so the audio starts then (unlock).

import { MAX_CLICKS_PER_SECOND } from './config.js';

const VOLUME = 0.9;
let ctx = null;
let master = null;
let muted = false;
let paused = false; // Pause holds the sounds too (a sliding tone stops mid-note)

function audio() {
  if (!ctx) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    ctx = new Context();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended' && !paused) ctx.resume();
  return ctx;
}

// Starts the audio on the first click or key press.
export function unlock() {
  const start = () => audio();
  addEventListener('pointerdown', start, { once: true, capture: true });
  addEventListener('keydown', start, { once: true, capture: true });
}

export function setMuted(on) {
  muted = on;
  if (master) master.gain.setTargetAtTime(on ? 0 : VOLUME, ctx.currentTime, 0.02);
}

export function setPaused(on) {
  paused = on;
  if (!ctx) return;
  if (on) ctx.suspend();
  else ctx.resume();
}

// While true (?fast checks, reduce motion jumps), sounds stay quiet
let quiet = false;
export const setQuiet = (on) => { quiet = on; };

// One short note: a quick fade in, then a smooth fall to silence.
function note({ type = 'sine', freq, to, dur, gain, attack = 0.005, delay = 0 }) {
  const c = audio();
  if (!c || muted || quiet) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// A soft tick at each step of a walk, or as an X stacks. Never more than
// MAX_CLICKS_PER_SECOND, so a fast walk never turns into a buzz. up: a
// slightly higher tick (the walk's "up" steps).
let lastClick = -1;
export function click(up = false) {
  const c = audio();
  if (!c || muted || quiet) return;
  if (c.currentTime - lastClick < 1 / MAX_CLICKS_PER_SECOND) return;
  lastClick = c.currentTime;
  const f = (up ? 1500 : 1250) + Math.random() * 120;
  note({ freq: f, to: f * 0.72, dur: 0.06, gain: 0.07, attack: 0.002 });
  note({ type: 'triangle', freq: f / 2, dur: 0.045, gain: 0.025, attack: 0.002 });
}

// A soft pop when a point lands
export function pop() {
  note({ freq: 520, to: 880, dur: 0.12, gain: 0.11, attack: 0.004 });
  note({ type: 'triangle', freq: 1040, to: 1300, dur: 0.07, gain: 0.025, attack: 0.002 });
}

// A gentle chime on a reveal or a correct answer
export function chime() {
  [659.25, 987.77, 1318.51].forEach((freq, i) => {
    note({ freq, dur: 1.2, gain: 0.07 - i * 0.017, attack: 0.012, delay: i * 0.07 });
  });
}

// A soft low tone for a wrong answer
export function low() {
  note({ type: 'triangle', freq: 196, to: 174.6, dur: 0.38, gain: 0.08, attack: 0.02 });
}

// A tick in the last seconds of the timer
export function tick() {
  note({ freq: 1900, dur: 0.035, gain: 0.05, attack: 0.001 });
}

// A gentle sliding tone while X's even out, for ms milliseconds, rising or
// falling. Returns stop(), which fades it out early.
export function slide(ms, up = true) {
  const c = audio();
  if (!c || muted || quiet) return () => {};
  const t0 = c.currentTime;
  const dur = Math.max(0.12, ms / 1000);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(0.035, t0 + Math.min(0.08, dur / 3));
  g.gain.linearRampToValueAtTime(0, t0 + dur);
  g.connect(master);
  const osc = c.createOscillator();
  osc.type = 'sine';
  const [a, b] = up ? [392, 523.25] : [523.25, 392];
  osc.frequency.setValueAtTime(a, t0);
  osc.frequency.exponentialRampToValueAtTime(b, t0 + dur);
  osc.connect(g);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    const now = c.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setTargetAtTime(0, now, 0.04);
    try { osc.stop(now + 0.25); } catch { /* already stopped */ }
  };
}
