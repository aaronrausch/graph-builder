// The stories: real-world words and numbers for each mode, as data.
// To add one, copy a story below, give it a new key, and change its words
// and numbers. tests/stories.test.js checks that every story has what it needs.
//
// x and y: the axis title, how a number reads with its unit (say(3) is
//   "3 hours"), a short name for headings ("hours"), and many: how a
//   question counts it ("How many cups of sugar …"; short if left out).
// axes: the story's own scale, first quadrant. Leave it out to fit the numbers.
// rules: Pattern A (x) and Pattern B (y), for Patterns and Missing.
// rate: how the relationship reads ("$8 an hour").
// modes: where the story shows in the story menu.

const plural = (n, one, many) => (Math.abs(n) === 1 ? one : many);
const words = (one, many) => (n) => `${n} ${plural(n, one, many)}`;

export const STORIES = {
  map: {
    name: 'Map',
    modes: ['plot', 'solve', 'missing'],
    x: { title: 'Blocks east', say: words('block east', 'blocks east'), short: 'blocks east' },
    y: { title: 'Blocks north', say: words('block north', 'blocks north'), short: 'blocks north' },
    axes: { x: { min: 0, max: 10, line: 1, label: 1 }, y: { min: 0, max: 10, line: 1, label: 1 } },
    // Places on the map, each with a small picture of its own (see placeIcon in stage.js)
    places: [
      { name: 'home', icon: 'home', at: [2, 3] },
      { name: 'school', icon: 'school', at: [7, 8] },
      { name: 'library', icon: 'library', at: [5, 2] },
      { name: 'park', icon: 'park', at: [3, 7] },
      { name: 'store', icon: 'store', at: [8, 4] },
      { name: 'pool', icon: 'pool', at: [9, 1] },
    ],
    rules: { a: { start: 0, add: 1 }, b: { start: 0, add: 2 } },
  },
  earning: {
    name: 'Earning',
    modes: ['patterns', 'plot', 'solve', 'missing'],
    x: { title: 'Hours', say: words('hour', 'hours'), short: 'hours' },
    y: { title: 'Dollars', say: (n) => `$${n}`, short: 'dollars' },
    rules: { a: { start: 0, add: 1 }, b: { start: 0, add: 8 } },
    rate: (k) => `$${k} an hour`,
  },
  recipe: {
    name: 'Recipe',
    modes: ['patterns', 'missing'],
    x: { title: 'Cups of flour', say: words('cup of flour', 'cups of flour'), short: 'flour', many: 'cups of flour' },
    y: { title: 'Cups of sugar', say: words('cup of sugar', 'cups of sugar'), short: 'sugar', many: 'cups of sugar' },
    rules: { a: { start: 0, add: 2 }, b: { start: 0, add: 1 } },
    rate: (k, kind) => (kind === 'divide' ? `1 cup of sugar for every ${k} of flour` : `${k} cups of sugar for each cup of flour`),
  },
  growing: {
    name: 'Growing',
    modes: ['patterns', 'plot', 'missing'],
    x: { title: 'Weeks', say: words('week', 'weeks'), short: 'weeks' },
    y: { title: 'Height (inches)', say: words('inch', 'inches'), short: 'inches' },
    rules: { a: { start: 0, add: 1 }, b: { start: 3, add: 2 } },
  },
  trip: {
    name: 'Trip',
    modes: ['patterns', 'plot', 'missing'],
    x: { title: 'Hours', say: words('hour', 'hours'), short: 'hours' },
    y: { title: 'Miles', say: words('mile', 'miles'), short: 'miles' },
    rules: { a: { start: 0, add: 1 }, b: { start: 0, add: 50 } },
    rate: (k) => `${k} miles an hour`,
  },

  // Line plot stories: the number line's title and unit
  beakers: {
    name: 'Beakers',
    modes: ['lineplot'],
    line: { title: 'Water in each beaker (liters)', unit: ['liter', 'liters'], things: 'beakers', thing: 'beaker', what: 'the water' },
  },
  ribbon: {
    name: 'Ribbon',
    modes: ['lineplot'],
    line: { title: 'Length of each ribbon (yards)', unit: ['yard', 'yards'], things: 'ribbons', thing: 'ribbon', what: 'the ribbon' },
  },
  rain: {
    name: 'Rain',
    modes: ['lineplot'],
    line: { title: 'Rain each day (inches)', unit: ['inch', 'inches'], things: 'days', thing: 'day', what: 'the rain' },
  },
  bugs: {
    name: 'Bugs',
    modes: ['lineplot'],
    line: { title: 'Length of each bug (inches)', unit: ['inch', 'inches'], things: 'bugs', thing: 'bug', what: 'the length' },
  },
};

export const STORY_NAMES = Object.keys(STORIES);

// The stories a mode offers, in menu order
export const storiesFor = (mode) => STORY_NAMES.filter((name) => STORIES[name].modes.includes(mode));

// The words under a point in a card: "3 hours, $24"
export function storyWords(story, [x, y]) {
  if (!story?.x) return '';
  const place = story.places?.find((p) => p.at[0] === x && p.at[1] === y);
  const where = `${story.x.say(x)}, ${story.y.say(y)}`;
  return place ? `The ${place.name}: ${where}` : where;
}

export const placeAt = (story, [x, y]) => story?.places?.find((p) => p.at[0] === x && p.at[1] === y) ?? null;
