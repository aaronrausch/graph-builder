// One animation engine for everything: one easing curve, the durations in
// config.js, and tweens that can be cancelled cleanly. A single frame loop
// runs the tweens first, then anything that draws.
//
// play() runs a whole animation (a walk, a drop, a fill, a share-out) as a
// function of time on the playback clock, which Pause stops mid-step.

import { EASE } from './config.js';

// cubic-bezier(x1, y1, x2, y2) as a function of time 0..1, like CSS.
export function bezier([x1, y1, x2, y2]) {
  const cx = 3 * x1; const bx = 3 * (x2 - x1) - cx; const ax = 1 - cx - bx;
  const cy = 3 * y1; const by = 3 * (y2 - y1) - cy; const ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-6) break;
      const d = slopeX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    // Fall back to bisection if Newton wandered off
    if (t < 0 || t > 1 || Math.abs(sampleX(t) - x) > 1e-4) {
      let lo = 0; let hi = 1; t = x;
      for (let i = 0; i < 30; i++) {
        if (sampleX(t) < x) lo = t; else hi = t;
        t = (lo + hi) / 2;
      }
    }
    return sampleY(t);
  };
}

export const ease = bezier(EASE);
// A landing with one small overshoot, never a bounce
export const settle = (t) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const s = 1.9;
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};
export const clamp01 = (t) => Math.min(1, Math.max(0, t));
export const lerp = (a, b, t) => a + (b - a) * t;
// Progress 0..1 of t through [t0, t1], eased
export const span = (t, t0, t1, easing = ease) => (t1 <= t0 ? (t >= t1 ? 1 : 0) : easing(clamp01((t - t0) / (t1 - t0))));

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
// `?fast` (for checks) makes every animation instant, as "reduce motion" does
let instant = false;
export const setInstant = (on) => { instant = on; };
export const reducedMotion = () => instant || motionQuery.matches;

// The animation clock: real time, except that a frame that stalls (the
// browser starting its audio on the first click takes about 130 ms) only
// moves it MAX_STEP. Everything in motion then pauses for an instant instead
// of jumping ahead. The Solve stopwatch keeps real time.
const MAX_STEP = 50;
let skipped = 0;
let lastReal = null;
export const clockNow = () => performance.now() - skipped;

// The playback clock: walks, drops, fills and share-outs run on it, so Pause
// stops them mid-step. Everything else keeps the real clock.
let pausedAt = null;
let pausedFor = 0;
export const playback = {
  get paused() { return pausedAt !== null; },
  now(t = clockNow()) { return (pausedAt ?? t) - pausedFor; },
  pause() {
    if (pausedAt === null) pausedAt = clockNow();
  },
  resume() {
    if (pausedAt === null) return;
    pausedFor += clockNow() - pausedAt;
    pausedAt = null;
  },
};

const tweens = new Set();
const drawers = new Set();
let running = false;

function frame(real) {
  if (lastReal !== null && real - lastReal > MAX_STEP) skipped += real - lastReal - MAX_STEP;
  lastReal = real;
  const now = real - skipped;
  for (const t of [...tweens]) t.step(t.play ? playback.now(now) : now);
  for (const draw of [...drawers]) draw(now);
  requestAnimationFrame(frame);
}

function start() {
  if (running) return;
  running = true;
  requestAnimationFrame(frame);
}

// Runs fn(now) on every frame, after the tweens. Returns stop().
export function onFrame(fn) {
  drawers.add(fn);
  start();
  return () => drawers.delete(fn);
}

// Animates from 0 to 1 over `duration` ms, calling update(easedProgress).
// Returns { cancel(), finish(), done }. A cancelled tween stops where it is.
// With play, it runs on the playback clock and holds still while paused.
export function tween(duration, update, { easing = ease, onDone, play = false } = {}) {
  let startTime = null;
  let finished = false;
  const handle = {
    play,
    get done() { return finished; },
    cancel() {
      finished = true;
      tweens.delete(handle);
    },
    finish() {
      if (finished) return;
      handle.cancel();
      update(1);
      onDone?.();
    },
    step(now) {
      if (finished) return;
      if (startTime === null) startTime = now;
      const t = duration > 0 ? (now - startTime) / duration : 1;
      if (t >= 1) handle.finish();
      else update(easing(t));
    },
  };
  if (duration <= 0 || reducedMotion()) {
    handle.finish();
    return handle;
  }
  tweens.add(handle);
  start();
  return handle;
}

// ---------- Playback: animations that Pause can stop ----------

const plays = new Set();
const playListeners = new Set();
let lastState = '';

function notify() {
  if (!plays.size && playback.paused) playback.resume();
  const state = { running: plays.size > 0, paused: playback.paused };
  const text = JSON.stringify(state);
  if (text === lastState) return;
  lastState = text;
  for (const fn of playListeners) fn(state);
}

// fn({ running, paused }) whenever an animation starts, ends, pauses or plays
export function onPlay(fn) {
  playListeners.add(fn);
  fn({ running: plays.size > 0, paused: playback.paused });
}

export function togglePause() {
  if (!plays.size) return;
  if (playback.paused) playback.resume();
  else playback.pause();
  notify();
}
export const isPlaying = () => plays.size > 0;

// Runs render(t, done) every frame for `seconds` on the playback clock, with
// t in seconds. render must draw everything from t alone, so the animation
// can be paused, skipped to the end, or shown at once (reduce motion, ?fast).
// Returns { cancel(), finish(), done: Promise<boolean> }: cancel leaves it as
// it is (the caller tidies up), finish draws the end at once.
export function play(seconds, render, { onDone } = {}) {
  if (playback.paused) playback.resume(); // a new animation ends a paused one
  let startTime = null;
  let finished = false;
  let stop = null;
  let resolve;
  const done = new Promise((r) => { resolve = r; });
  const end = () => {
    finished = true;
    stop?.();
    plays.delete(handle);
  };
  const handle = {
    done,
    get running() { return !finished; },
    cancel() {
      if (finished) return;
      end();
      notify();
      resolve(false);
    },
    finish() {
      if (finished) return;
      end();
      render(seconds, true);
      onDone?.();
      notify();
      resolve(true);
    },
  };
  if (seconds <= 0 || reducedMotion()) {
    handle.finish();
    return handle;
  }
  plays.add(handle);
  let lastT = -1;
  stop = onFrame((now) => {
    if (finished) return;
    const p = playback.now(now);
    if (startTime === null) startTime = p;
    const t = (p - startTime) / 1000;
    if (t >= seconds) handle.finish();
    else if (t !== lastT) {
      lastT = t;
      render(t, false);
    }
  });
  notify();
  return handle;
}

// Calls fire() once when t passes `at` (for sounds at a step), given the
// last t seen. Returns the new last t.
export function passed(last, t, at) {
  return last < at && t >= at;
}
