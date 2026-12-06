// Solve (predict, then reveal): Name it shows a point with no label and asks
// what it is; Place it shows the point and asks where it is. Reveal walks
// there. Solve also has the stopwatch.

import { DEFAULTS, TIMER_TICKS, DIFFICULTY } from '../config.js';
import { onFrame, reducedMotion } from '../anim.js';
import { h, segmented, button, group, field, select, pair, prompt } from '../ui.js';
import { randomPoint, randomPointOn, gridAxes, samePoint } from '../math.js';
import { storyWords } from '../stories.js';
import { walk } from '../walk.js';
import * as sound from '../sound.js';
import { storyAxes, pointCard, walkWorking, nextOf } from './shared.js';

export function createSolveMode(ctx) {
  const { stage, layer, controls, out, timer } = ctx;
  let ask = 'name';         // 'name' (Name it) or 'place' (Place it)
  let difficulty = DEFAULTS.difficulty;
  let hide = 'numbers';     // 'numbers' or 'everything'
  let grid = DIFFICULTY[difficulty].grid;
  let point = [4, 7];
  let place = null;         // the Map story's place at the point
  let guess = null;         // Place it: the class's guess
  let revealed = false;
  let current = null;

  if (ctx.worst) {
    difficulty = 'five';
    grid = '50';
    point = ctx.quadrants() === 4 ? [-50, -50] : [50, 50];
  }

  // ---------- Left column ----------

  const askSeg = segmented([['name', 'Name it'], ['place', 'Place it']], ask, (v) => setAsk(v), { label: 'Ask' });
  const diffMenu = select(Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]), difficulty, (v) => {
    difficulty = v;
    newPoint();
  }, { label: 'Difficulty' });
  const diffField = field('Difficulty', diffMenu);
  const primary = button('Reveal', () => main(), { primary: true, title: 'Reveal (Space)' });
  const hideSeg = segmented([['numbers', 'Numbers'], ['everything', 'Everything']], hide, (v) => setHide(v), { label: 'Hide', title: 'Hide (H)' });
  const startBtn = h('button', { class: 'btn timer-btn', title: 'Start or stop the timer (T)', 'aria-pressed': 'false' }, 'Start');
  const lengthSeg = timer.controls(startBtn);
  const timerField = field('Timer', h('div', { class: 'row' }, lengthSeg.el, startBtn));
  timerField.classList.add('timer-field');

  controls.append(
    field('Ask', askSeg),
    diffField,
    group(
      button('New point', () => newPoint(), { title: 'New point (R)' }),
      primary,
    ),
    field('Hide', hideSeg),
    timerField,
  );

  // ---------- Right column ----------

  const question = prompt();
  const answer = pointCard('Point');
  const working = walkWorking();
  out.append(question, answer, working.el);

  // ---------- The grid ----------

  function axes() {
    const story = ctx.story();
    if (story?.x) return storyAxes(story);
    return gridAxes(grid, ctx.quadrants());
  }

  const guessRing = layer.ring('guess');

  function showQuestion() {
    const story = ctx.story();
    const [x, y] = point;
    if (ask === 'name') {
      if (place) question.replaceChildren(`What point is the ${place.name} at?`);
      else if (story?.x) question.replaceChildren(`What point is this? Name the ${story.x.short} and the ${story.y.short}.`);
      else question.replaceChildren('What point is this?');
    } else if (place) {
      question.replaceChildren(`Where is the ${place.name}?`);
    } else if (story?.x) {
      question.replaceChildren('Where is ', storyWords(story, point), '?');
    } else {
      question.replaceChildren('Where is ', pair(x, y), '?');
    }
  }

  function showCard() {
    const story = ctx.story();
    if (revealed) {
      answer.showPoint(point, { story });
      return;
    }
    if (ask === 'place') {
      // The card gives the point; the class finds where it is
      answer.showPoint(point, { story });
      answer.setOn(false);
    } else {
      answer.showPoint(null);
    }
  }

  function showButtons() {
    primary.textContent = revealed ? 'Next point' : 'Reveal';
    primary.title = revealed ? 'Next point (Space)' : 'Reveal (Space)';
  }

  // The point on the grid before Reveal: Name it shows it with no numbers
  function showProblem() {
    layer.clear({ fade: false });
    layer.setGuides([]);
    guessRing.set(null);
    guess = null;
    const story = ctx.story();
    if (story?.places) {
      // Name it: every place shows, the one asked about lit. Place it: that
      // place stays off the map until Reveal.
      const list = ask === 'place' ? story.places.filter((pl) => !samePoint(pl.at, point)) : story.places;
      layer.setPlaces(list, { on: (pl) => ask === 'name' && samePoint(pl.at, point) });
    } else {
      layer.setPlaces(null);
    }
    if (ask === 'name') layer.add(point, { label: false, newest: true });
    stage.setNumbersHidden(hide === 'everything');
    working.show(false);
    showQuestion();
    showCard();
    showButtons();
  }

  // ---------- Actions ----------

  function stop() {
    if (current?.running) current.finish();
    current = null;
  }

  function newPoint() {
    stop();
    const story = ctx.story();
    if (story?.places) {
      const others = story.places.filter((pl) => !samePoint(pl.at, point));
      place = others[Math.floor(Math.random() * others.length)];
      point = [...place.at];
    } else if (story?.x) {
      place = null;
      point = randomPointOn(storyAxes(story), { avoid: point });
    } else {
      place = null;
      const next = randomPoint(difficulty, { quadrants: ctx.quadrants(), avoid: point });
      point = next.point;
      grid = next.grid;
    }
    revealed = false;
    ctx.syncStage(true);
    showProblem();
  }

  function reveal() {
    if (revealed) return;
    stop();
    revealed = true;
    showButtons();
    stage.setNumbersHidden(false);
    const story = ctx.story();
    const old = layer.find(point);
    if (old) layer.remove(old, { fade: false });
    // A wrong guess stays as a coral ring with its own label
    if (guess && !samePoint(guess, point)) {
      layer.add(guess, { kind: 'wrong', newest: false, keep: true, fade: false });
    }
    guessRing.set(null);
    working.set({ x: 0, y: 0 }, { target: point });
    working.show(true);
    current = walk(stage, layer, point, {
      speed: ctx.speed(),
      fadeGuides: ctx.fadeGuides(),
      onProgress: (v) => working.set(v, { target: point }),
      onLand: () => {
        answer.showPoint(point, { story });
        if (story?.places) layer.setPlaces(story.places, { on: (pl) => samePoint(pl.at, point) });
        sound.chime();
      },
    });
  }

  function main() {
    if (revealed) newPoint();
    else reveal();
  }

  function setAsk(v) {
    ask = v;
    if (askSeg.value !== v) askSeg.set(v);
    stop();
    revealed = false;
    showProblem();
    pickMode();
  }

  function setHide(v) {
    hide = v;
    if (hideSeg.value !== v) hideSeg.set(v);
    if (!revealed) stage.setNumbersHidden(hide === 'everything');
  }

  // Place it: the teacher clicks the crossing the class names, and a ring marks it
  function pickMode() {
    if (ctx.name !== document.body.dataset.mode) return;
    if (ask !== 'place') {
      stage.setPicker(null);
      return;
    }
    stage.setPicker({
      pick: (p) => {
        if (revealed) return;
        guess = p;
        guessRing.set(p, 'guess');
        sound.click(true);
      },
    });
  }

  function storyChanged() {
    const story = ctx.story();
    diffField.classList.toggle('is-off', Boolean(story));
    if (story?.places) {
      place = story.places[0];
      point = [...place.at];
    } else {
      place = null;
      if (story?.x) point = randomPointOn(storyAxes(story), { avoid: point });
    }
  }

  storyChanged();

  return {
    axes,
    enter() {
      ctx.syncStage(true);
      if (!revealed) showProblem();
      else stage.setNumbersHidden(false);
      pickMode();
    },
    leave() {
      stop();
      if (timer.running) timer.stop();
    },
    onStory() {
      stop();
      storyChanged();
      revealed = false;
      ctx.syncStage(true);
      showProblem();
    },
    onQuadrants() {
      stop();
      const four = ctx.quadrants() === 4;
      if (!four && (point[0] < 0 || point[1] < 0)) point = point.map(Math.abs);
      revealed = false;
      if (ctx.name === document.body.dataset.mode) {
        ctx.syncStage(true);
        showProblem();
      }
    },
    keys: {
      ' ': () => main(),
      r: () => newPoint(),
      h: () => setHide(nextOf(['numbers', 'everything'], hide)),
      t: () => timer.toggle(),
    },
  };
}

const SVG_NS = 'http://www.w3.org/2000/svg';
// One segment per second around the dial, with a small gap between them
function segmentPath(i, n) {
  const cx = 100; const cy = 118; const r = 78;
  const gap = n > 40 ? 1.2 : 2.4;
  const a0 = ((i / n) * 360 + gap / 2 - 90) * (Math.PI / 180);
  const a1 = (((i + 1) / n) * 360 - gap / 2 - 90) * (Math.PI / 180);
  const p = (a) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M${p(a0)}A${r} ${r} 0 0 1 ${p(a1)}`;
}
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Solve's stopwatch: a crown, one segment per second, the time as "0:30",
// the warning color for the last 5 seconds with a soft tick, and a chime at
// zero. It never reveals the answer by itself.
export function createTimer(el) {
  const buttons = [];
  const lengthSegs = [];
  const segs = el.querySelector('.timer-segs');
  const track = el.querySelector('.timer-track');
  const num = el.querySelector('.timer-num');
  let length = DEFAULTS.timer;
  let paths = [];
  let startedAt = 0;
  let lastSecond = null;
  let stopFrames = null;

  function makeSegments() {
    const make = (i) => {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', segmentPath(i, length));
      return path;
    };
    paths = Array.from({ length }, (_, i) => make(i));
    segs.replaceChildren(...paths);
    track.replaceChildren(...Array.from({ length }, (_, i) => make(i)));
  }
  function paint(left) {
    const gone = length - left;
    paths.forEach((path, i) => {
      const fade = reducedMotion() ? (i < Math.floor(gone + 1e-6) ? 0 : 1) : Math.min(1, Math.max(0, i + 1 - gone));
      path.style.opacity = fade >= 1 ? '' : String(fade);
    });
    const second = Math.ceil(left - 1e-6);
    num.textContent = clock(second);
    el.classList.toggle('is-ending', stopFrames !== null && second <= TIMER_TICKS && second > 0);
    return second;
  }
  function setState(state) {
    el.classList.toggle('is-running', state === 'running');
    el.classList.toggle('is-done', state === 'done');
    if (state !== 'running') el.classList.remove('is-ending');
    for (const button of buttons) {
      button.textContent = state === 'running' ? 'Stop' : 'Start';
      button.setAttribute('aria-pressed', String(state === 'running'));
    }
  }
  function frame() {
    const left = Math.max(0, length - (performance.now() - startedAt) / 1000);
    const second = paint(left);
    if (second !== lastSecond) {
      lastSecond = second;
      if (second >= 1 && second <= TIMER_TICKS) sound.tick();
    }
    if (left <= 0) {
      stopFrames?.();
      stopFrames = null;
      setState('done');
      sound.chime();
    }
  }
  function start() {
    startedAt = performance.now();
    lastSecond = length;
    setState('running');
    stopFrames = onFrame(frame);
  }
  function stop() {
    stopFrames?.();
    stopFrames = null;
    setState('idle');
    paint(length);
  }
  function toggle() {
    if (stopFrames) stop();
    else start();
  }
  makeSegments();
  stop();
  function setLength(seconds) {
    length = seconds;
    for (const seg of lengthSegs) if (seg.value !== String(seconds)) seg.set(String(seconds));
    makeSegments();
    stop();
  }
  return {
    toggle,
    stop,
    setLength,
    get running() { return stopFrames !== null; },
    // A Start button and a 15 / 30 / 60 choice
    controls(button) {
      buttons.push(button);
      button.addEventListener('click', () => toggle());
      const seg = segmented([['15', '15 s'], ['30', '30 s'], ['60', '60 s']], String(length), (value) => setLength(Number(value)), { label: 'Timer length' });
      lengthSegs.push(seg);
      setState(stopFrames ? 'running' : 'idle');
      return seg;
    },
  };
}
