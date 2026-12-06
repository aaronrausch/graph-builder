// Pieces several modes share: the grid menu, the x and y controls, story
// scales, and the answer card for a point.

import { GRID_NAMES, GRIDS } from '../config.js';
import { h, stepper, numberRow, select, card, pair, workRow, counter, segmented, field } from '../ui.js';
import { gridAxes, fitAxis, formatNumber, MINUS } from '../math.js';
import { storyWords } from '../stories.js';

// "0 to 10", or "−10 to 10" with four quadrants
export function gridLabel(size, quadrants = 1) {
  const a = GRIDS[size][quadrants === 4 ? 'four' : 'one'];
  return `${a.min < 0 ? `${MINUS}${formatNumber(-a.min)}` : '0'} to ${formatNumber(a.max)}`;
}

export function gridMenu(value, quadrants, onChange) {
  const el = select(GRID_NAMES.map((g) => [g, gridLabel(g, quadrants)]), value, onChange, { label: 'Grid' });
  el.setQuadrants = (q, v = el.value) => el.setOptions(GRID_NAMES.map((g) => [g, gridLabel(g, q)]), v);
  return el;
}

// A story's own scale: the Map's, or one that fits ten terms of its rules
export function storyAxes(story) {
  if (story.axes) return { x: { ...story.axes.x }, y: { ...story.axes.y } };
  const { a, b } = story.rules;
  return { x: fitAxis(a.start + 9 * a.add, a.add), y: fitAxis(b.start + 9 * b.add, b.add) };
}

// The axes a grid mode uses: its story's, or its grid size's
export function modeAxes(ctx, size = ctx.grid()) {
  const story = ctx.story();
  if (story?.x) return storyAxes(story);
  return gridAxes(size, ctx.quadrants());
}

// x and y number controls, each with its colored dot. They count by the
// grid's lines and stay on the grid.
export function xyControls({ x, y, onChange }) {
  const sx = stepper({ name: 'x', value: x, min: 0, max: 10, onChange: (v) => onChange?.([v, sy.value], 'x') });
  const sy = stepper({ name: 'y', value: y, min: 0, max: 10, onChange: (v) => onChange?.([sx.value, v], 'y') });
  return {
    el: h('div', { class: 'group' }, numberRow('x', sx, { dot: 'x' }), numberRow('y', sy, { dot: 'y' })),
    sx,
    sy,
    get value() { return [sx.value, sy.value]; },
    set([nx, ny]) {
      sx.set(nx);
      sy.set(ny);
    },
    setAxes(axes) {
      sx.setRange(axes.x.min, axes.x.max, axes.x.line);
      sy.setRange(axes.y.min, axes.y.max, axes.y.line);
    },
    // The arrow keys: one grid line at a time. Returns the new point, or null at the edge.
    nudge(dx, dy) {
      const changed = (dx && sx.stepBy(dx)) || (dy && sy.stepBy(dy));
      return changed ? [sx.value, sy.value] : null;
    },
  };
}

// The answer card for a point: "Point", then "(3, 5)", then "(x, y)" or the
// story's words under it.
export function pointCard(label = 'Point') {
  const c = card({ label });
  const letters = () => h('span', {}, '(', h('span', { class: 'n x' }, 'x'), ', ', h('span', { class: 'n y' }, 'y'), ')');
  c.showPoint = (p, { story = null, hidden = false, values = null } = {}) => {
    if (!p || hidden) {
      c.setValue('?');
      c.setSub(letters());
      c.setOn(false);
      return;
    }
    const [vx, vy] = values ?? p;
    c.setValue(pair(vx, vy));
    c.setSub(story?.x && vx != null && vy != null ? storyWords(story, p) : letters());
    c.setOn(vx != null && vy != null);
  };
  c.empty = () => c.showPoint(null);
  c.empty();
  return c;
}

// "Over" and "Up" counting in their colors ("Left" and "Down" for negative walks)
export function walkWorking() {
  const over = counter(0, { axis: 'x' });
  const up = counter(0, { axis: 'y' });
  const rowX = workRow('Over', over);
  const rowY = workRow('Up', up);
  const el = h('div', { class: 'work-list' }, rowX, rowY);
  return {
    el,
    rowX,
    rowY,
    show(on = true) {
      rowX.setShown(on);
      rowY.setShown(on);
    },
    set({ x, y }, { masked = false, target = null } = {}) {
      rowX.setLabel(target && target[0] < 0 ? 'Left' : 'Over');
      rowY.setLabel(target && target[1] < 0 ? 'Down' : 'Up');
      if (masked) {
        over.textContent = '?';
        up.textContent = '?';
        return;
      }
      // "Left 3" and "Down 2": the word gives the direction, so the count stays positive
      over.set(target && target[0] < 0 ? Math.abs(x) : x, false);
      up.set(target && target[1] < 0 ? Math.abs(y) : y, false);
    },
  };
}

export function hideControl(options, value, onChange) {
  const seg = segmented(options, value, onChange, { label: 'Hide', title: 'Hide (H)' });
  return { seg, el: field('Hide', seg) };
}

// The next option in a list (H cycles through Hide's choices)
export const nextOf = (list, value) => list[(list.indexOf(value) + 1) % list.length];
