import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORIES, STORY_NAMES, storiesFor, storyWords } from '../js/stories.js';
import { MODES } from '../js/config.js';
import { patternTerms } from '../js/math.js';

test('every story has its words, units and sensible ranges', () => {
  for (const name of STORY_NAMES) {
    const story = STORIES[name];
    assert.ok(story.name, name);
    assert.ok(story.modes.length > 0, name);
    for (const mode of story.modes) assert.ok(MODES.includes(mode), `${name}: ${mode}`);
    if (story.modes.includes('lineplot')) {
      assert.ok(story.line.title && story.line.unit.length === 2 && story.line.things && story.line.thing, name);
      continue;
    }
    for (const axis of ['x', 'y']) {
      assert.ok(story[axis].title, `${name} ${axis} title`);
      assert.equal(typeof story[axis].say(3), 'string');
    }
    if (story.axes) {
      for (const axis of ['x', 'y']) {
        const a = story.axes[axis];
        assert.ok(a.min === 0 && a.max > 0 && a.line > 0 && a.label > 0, `${name} ${axis} axis`);
      }
    }
    const { a, b } = story.rules;
    assert.ok(a.add > 0 && b.add > 0);
    assert.ok(Math.max(...patternTerms(b.start, b.add, 10)) <= 1000);
  }
  for (const place of STORIES.map.places) {
    assert.ok(place.at[0] >= 0 && place.at[0] <= 10 && place.at[1] >= 0 && place.at[1] <= 10);
  }
});

test('every mode but Find has a story', () => {
  for (const mode of MODES) {
    if (mode === 'find') assert.equal(storiesFor(mode).length, 0);
    else assert.ok(storiesFor(mode).length > 0, mode);
  }
});

test('story words', () => {
  assert.equal(storyWords(STORIES.earning, [3, 24]), '3 hours, $24');
  assert.equal(storyWords(STORIES.map, [3, 7]), 'The park: 3 blocks east, 7 blocks north');
  assert.equal(storyWords(STORIES.trip, [1, 50]), '1 hour, 50 miles');
});
