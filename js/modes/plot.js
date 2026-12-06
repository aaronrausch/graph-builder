// Plot: the teacher sets a point and watches it walk there, over x, then up y.

import { DEFAULTS, GRID_NAMES } from '../config.js';
import { h, button, row, group, field, ICONS } from '../ui.js';
import { randomPointOn, samePoint, onGrid } from '../math.js';
import { placeAt } from '../stories.js';
import { walk } from '../walk.js';
import { gridMenu, modeAxes, xyControls, pointCard, walkWorking, hideControl, nextOf } from './shared.js';

export function createPlotMode(ctx) {
  const { stage, layer, controls, out, params } = ctx;
  let current = null;   // the walk running now
  let hide = 'none';    // Hide: 'none' or 'point'
  let shown = null;     // the point the card shows

  // ?grid=20 and ?point=3,5 set Plot up, for checks
  if (GRID_NAMES.includes(params.get('grid'))) ctx.setGrid(params.get('grid'));
  if (ctx.worst) ctx.setGrid('100');
  const startPoint = params.get('point')?.split(',').map(Number);
  let start = startPoint?.length === 2 && startPoint.every(Number.isFinite) ? startPoint : DEFAULTS.point;
  if (ctx.worst) start = ctx.quadrants() === 4 ? [-100, -100] : [100, 100];

  // ---------- Left column ----------

  const xy = xyControls({
    x: start[0],
    y: start[1],
    onChange: () => {
      stop();
      showRing();
    },
  });
  const grid = gridMenu(ctx.grid(), ctx.quadrants(), (size) => {
    ctx.setGrid(size);
    stop();
    fitAxes();
  });
  const hideCtl = hideControl([['none', 'Nothing'], ['point', 'Point']], hide, (v) => setHide(v));
  const undoBtn = button('Undo the newest point', () => undo(), { icon: ICONS.undo, title: 'Undo the newest point (Z)' });
  controls.append(
    xy.el,
    field('Grid', grid),
    group(
      row(button('Random point', () => randomPoint(), { title: 'Random point (R)' }), button('Swap', () => swap(), { title: 'Swap x and y (S)' })),
      button('Plot', () => plot(), { primary: true, title: 'Plot (Space)' }),
      h('div', { class: 'row' }, undoBtn, button('Clear', () => clear())),
      hideCtl.el,
    ),
  );

  // ---------- Right column ----------

  const answer = pointCard('Point');
  const working = walkWorking();
  out.append(answer, working.el);

  // ---------- Stage ----------

  const preview = layer.ring('preview');
  function showRing() {
    const p = xy.value;
    preview.set(onGrid(p, stage.axes) && !layer.find(p) ? p : null);
  }

  function axes() {
    return modeAxes(ctx);
  }

  function fitAxes(animate = true) {
    const a = axes();
    xy.setAxes(a);
    ctx.syncStage(animate);
    const story = ctx.story();
    layer.setPlaces(story?.places ?? null, { on: (pl) => layer.points.some((p) => samePoint(p, pl.at)) });
    grid.hidden = Boolean(story);
    grid.parentElement.classList.toggle('is-off', Boolean(story));
    showRing();
    updateUndo();
  }

  function updateUndo() {
    undoBtn.disabled = layer.points.length === 0;
  }

  function stop() {
    if (current?.running) current.finish();
    current = null;
  }

  // Plot the point in the controls: the walk, with the working counting along
  function plot(p = xy.value, { after } = {}) {
    stop();
    const existing = layer.find(p);
    if (existing) layer.remove(existing, { fade: false });
    preview.set(null);
    const story = ctx.story();
    const masked = hide === 'point';
    answer.showPoint(null);
    working.set({ x: 0, y: 0 }, { masked, target: p });
    working.show(true);
    shown = p;
    current = walk(stage, layer, p, {
      speed: ctx.speed(),
      fadeGuides: ctx.fadeGuides(),
      label: !masked,
      sub: '',
      onProgress: (v) => working.set(v, { masked, target: p }),
      onLand: () => {
        answer.showPoint(p, { story, hidden: masked });
        layer.lightPlace((pl) => layer.points.some((q) => samePoint(q, pl.at)) || samePoint(pl.at, p));
        updateUndo();
      },
    });
    current.done.then((finished) => {
      if (finished) after?.();
      showRing();
    });
  }

  function randomPoint() {
    const p = randomPointOn(stage.axes, { avoid: xy.value });
    xy.set(p);
    plot(p);
  }

  // Swap: (5, 3) beside (3, 5), so the class sees that order matters
  function swap() {
    const [x, y] = xy.value;
    if (!layer.find([x, y])) layer.add([x, y], { fade: true, newest: false });
    if (x === y) {
      layer.pulse(layer.find([x, y]));
      return;
    }
    xy.set([y, x]);
    plot([y, x], {
      after: () => {
        const both = [layer.find([x, y]), layer.find([y, x])].filter(Boolean);
        layer.pulse(both);
        for (const pt of both) {
          if (!pt.label) continue;
          pt.label.g.classList.remove('is-pulse');
          void pt.label.g.getBoundingClientRect();
        }
      },
    });
  }

  function undo() {
    stop();
    const pt = layer.newest ?? layer.points.at(-1);
    if (!pt) return;
    layer.remove(pt);
    const next = layer.points.at(-1) ?? null;
    layer.markNewest(next);
    layer.setGuides(next ? [{ at: [next.x, next.y], axis: 'x' }, { at: [next.x, next.y], axis: 'y' }] : []);
    shown = next ? [next.x, next.y] : null;
    answer.showPoint(shown, { story: ctx.story(), hidden: hide === 'point' });
    if (shown) working.set({ x: shown[0], y: shown[1] }, { masked: hide === 'point', target: shown });
    else working.show(false);
    showRing();
    updateUndo();
  }

  function clear() {
    stop();
    layer.clear();
    shown = null;
    answer.showPoint(null);
    working.show(false);
    layer.lightPlace(() => false);
    showRing();
    updateUndo();
  }

  // Hide: Point puts "?" in the card while the dot walks, so the class names
  // the point from the walk; showing it again fills the card.
  function setHide(v) {
    hide = v;
    if (hideCtl.seg.value !== v) hideCtl.seg.set(v);
    const pt = shown ? layer.find(shown) : null;
    if (pt) layer.setLabelShown(pt, v !== 'point');
    if (current?.running) return;
    answer.showPoint(shown, { story: ctx.story(), hidden: v === 'point' });
    if (shown) working.set({ x: shown[0], y: shown[1] }, { masked: v === 'point', target: shown });
  }

  stage.onResize(() => showRing());
  working.show(false);

  return {
    axes,
    enter() {
      fitAxes(true);
      stage.setPicker({
        hover: (p) => preview.set(p && !layer.find(p) ? p : (onGrid(xy.value, stage.axes) && !layer.find(xy.value) ? xy.value : null)),
        pick: (p) => {
          xy.set(p);
          plot(p);
        },
      });
    },
    leave() {
      stop();
    },
    onStory() {
      stop();
      layer.clear({ fade: true });
      shown = null;
      answer.showPoint(null);
      working.show(false);
      fitAxes();
    },
    onQuadrants() {
      grid.setQuadrants(ctx.quadrants());
      stop();
      if (ctx.name === document.body.dataset.mode) fitAxes();
      else xy.setAxes(axes());
    },
    keys: {
      ' ': () => plot(),
      r: () => randomPoint(),
      s: () => swap(),
      z: () => undo(),
      h: () => setHide(nextOf(['none', 'point'], hide)),
      arrow: (dx, dy) => {
        if (xy.nudge(dx, dy)) {
          stop();
          showRing();
        }
      },
    },
    get placeAt() { return placeAt; },
  };
}
