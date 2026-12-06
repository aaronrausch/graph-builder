# Graphs app (working name): build plan

Drafted 2026-12-05 from `SPEC.md`. `SPEC.md` stays the source of truth; this file tracks how we get there.

## Status

| Phase | State |
|---|---|
| Spec and plan | Drafted 2026-12-05, waiting for your review and the three decisions at the top of `SPEC.md` |
| 1. The grid and Plot | Not started |
| 2. Patterns | Not started |
| 3. Solve and Missing | Not started |
| 4. Find | Not started |
| 5. Line plot | Not started (decision B) |
| 6. Story and polish | Not started |
| 7. Go live | Only with your OK |

## Before Phase 1

- Your review of `SPEC.md` and this plan. Anything you change gets a dated note in the spec, as in Volume Builder.
- **Decision C (the name)** is good to have now, since it goes on the page, but it can change any time before Phase 7.
- **Decision B (Line plot)** is needed before Phase 5. **Decision A (quadrants)** is needed before Phase 6.

---

## How we work (lessons from Volume Builder, built in from the start)

| Lesson | What we do here |
|---|---|
| A live page once loaded new HTML with old cached CSS and JS, and looked broken | `tools/stamp.mjs` is in the repo from Phase 1, and `tools/check.mjs` runs it before every push, so every file address carries the same version |
| Checks lived in a scratchpad script that only Claude could run | `node tools/check.mjs` is one command in the repo: tests, stamp, and a headless Chrome pass at three window sizes, in under a minute (SPEC §8). It grows by a few lines with each mode |
| A leftover headless Chrome from a crashed run gave false failures | `check.mjs` starts its own Chrome on a free port with a fresh profile, and always closes it |
| Long test runs cost time | Each phase's check is a minute or two of targeted checks, plus `check.mjs`. The full "Done when" pass happens once, in Phase 6 |
| The first layout was rejected after it was built on | Phase 1 starts with a still picture of the screen for your OK before anything moves |
| The first readable sizes came after a redesign | Volume Builder's final sizes (30 px question, 64 px card, 34 px working, side colors) are the starting point, not a later fix |
| Commits had to be re-signed before the first push to keep your email private | This repo's own git settings sign every commit `Claude <noreply@anthropic.com>` from the first commit |
| Pushing changes a live page your class may be using | Nothing goes online before Phase 7, and after that, nothing is pushed without your OK |
| The app's browser pane reports "reduce motion", so animations look instant there | Motion, timing and frame rate are checked in headless Chrome on the GPU; screenshots of still moments in the browser pane |
| Pure math caught real bugs early (the hidden-cube count) | `math.js` and `fractions.js` have `node --test` tests from the first day, including every example in SPEC §10 |

**Reused from Volume Builder** (copied in, so each app stands alone): the animation engine with its Pause clock, sounds, number controls with hold-to-repeat, cards and the highlighter, shrink-to-fit lines, the Settings window, the stopwatch, the shortcut sheet, the Help page's layout, the README's GitHub Pages steps, Lexend, and `stamp.mjs`.

---

## Phases

Each phase ends with a check that I show you before starting the next one. Each phase ends with a local commit.

### Phase 1: The grid and Plot

- **First, a still picture** of the Plot screen and the Patterns screen with the largest numbers, at 1920 × 1080 in dark and light, for your OK on the look before anything moves.
- The folder from SPEC §8: `.nojekyll`, `.gitignore`, `LICENSES.md`, `fonts/lexend/` from Volume Builder.
- `tools/stamp.mjs` (Volume Builder's, without Three.js) and the first `tools/check.mjs` (tests, stamp, layout, console, network and text size at three sizes, screenshots to `checks/`).
- `js/config.js`, and `js/math.js` with the point functions (`formatPoint`, `samePoint`, `walkTimeline`, `randomPoint`, `formatNumber`) and their tests.
- `index.html` and `css/styles.css`: three columns, the top bar, light and dark, the scale unit. Tabs appear as their modes are built.
- `js/anim.js` and the shared parts of `js/ui.js` from Volume Builder.
- `js/stage.js`: the SVG grid and axes in their colors, the five grid sizes with an eased rescale, points, and labels that find a clear spot.
- `js/walk.js`: the walk (counting chips, trails that thin into guides, the label built from the two counts), with Pause and speed.
- Plot mode, complete: x and y controls and arrow keys, the hollow ring, click to plot, Random point, Swap, Undo, Clear and Hide. Soft tick and pop sounds with mute, the shortcut sheet, and saved settings.
- **Check (shown to you):**
  - The approved still picture, then Plot at 1920 × 1080, 1280 × 720 and 1024 × 768, dark and light.
  - A frame strip of the walk to (3, 5), to (4, 0) (over only) and of Swap to (5, 3).
  - `node tools/check.mjs` passing, with its time.
  - A local address so you can try Plot yourself.

### Phase 2: Patterns

- Rule controls (start and add for A and B, terms), the table in the right column, Next, Fill, and the drop (SPEC §3.4).
- Reveal: the "× 2" chips row by row, the over-and-up steps between points, the line, and the Relationship card.
- `patternTerms`, `pairsFrom`, `relationship`, `randomRules`, `sameAxes` and `fitAxis`, with tests for times, plus and steps.
- Scale (Same or Fit), Random rules (Times, Plus, Any), Hide Rule B, and Line (L).
- `check.mjs` adds Patterns with the largest table (10 rows, both rules add 20 from 20).
- **Check (shown to you):** a full Next, Fill and Reveal for add 3 and add 6 (times 2), add 2 from 0 and from 5 (plus 5), and add 2 from 1 with add 3 from 0 (steps); the 10-row table at 1024 × 768; Same and Fit side by side.

### Phase 3: Solve and Missing

- Solve: Name it and Place it, the difficulty menu, the guess ring, Hide Numbers or Everything, the stopwatch, and Reveal by the walk.
- Missing: Coordinate (x, y or random) and Term (A, B or random), each reveal, New problem and Hide.
- `missingProblem` with tests, and a test that about 1 in 5 random points sits on an axis.
- **Check (shown to you):** each before and after Reveal; Place it with a swapped guess left as a coral ring; the timer's last 5 seconds; a keyboard-only run through both modes.

### Phase 4: Find

- The six rules with n, `findPoints`, `checkPoint` and `onALine` with tests (every SPEC §10 count).
- Check by controls, arrow keys or a click on the grid; right and new, already found, and wrong (with the coral ring).
- The shelf, "3 of 8 found", Show the rest, Start over, New rule, Hide How many, and the line when every point is found.
- **Check (shown to you):** x + y = 7 found to "8 of 8" with the line fading in; a repeat and a wrong point; x × y = 12 with no line; "x is 4" with 11 points and their labels in a column; a full shelf scrolling.

### Phase 5: Line plot (decision B)

**If it stays in this app:**

- `js/fractions.js` with tests (the beaker example in SPEC §4.6 and random sets).
- The number line with stacked fraction labels, the data strip, Plot (X's stacking), Ask (Share it out, Total, Most minus least), the share-out, Random data, clicking ticks, and Hide.
- **Check (shown to you):** a frame strip of the beaker example sharing out to 5/8 in 4 moves; 12 values in eighths at 1024 × 768; Total's working.

**If it becomes its own app:** this phase is skipped here. After Phase 7, the line plot app gets its own short spec and plan, reusing this app's look and code, and Line plot's stories move with it.

### Phase 6: Story and polish

- `js/stories.js` (Map, Earning, Recipe, Growing, Trip, and the line plot stories) with tests, the Story switch (J) and its menu, axis titles, units in cards and labels, each mode's story questions, and the Map's place pictures.
- Settings (Look and In class), point colors, backgrounds, the Help page, and the README with a screenshot.
- Four quadrants, if decision A adds them (or a Phase 6b of its own, if it's large).
- One pass through SPEC §10: `check.mjs`, plus frame times with 30 points, walk and reveal times across sizes, and changes in the middle of an animation.
- **Check (shown to you):** Story in each mode, Settings, the Help page in dark and light, and every §10 item ticked with proof.

### Phase 7: Go live (only with your OK)

- The name settled; the folder renamed to match.
- A public repo on your GitHub account with Pages on (deploy from `main`, root), set up like `volume-builder`.
- `node tools/check.mjs` passes just before the push.
- After the push: the live site in a clean browser, every mode loads, and every request stays on `aaronrausch.github.io`.
- From then on, every push needs your OK and runs `check.mjs` first.

---

## Assumptions (gaps in the spec, not conflicts)

I'll build these unless you say otherwise.

- **Tabs** appear as their modes are built, so the app never shows an empty mode.
- **Grid size** starts at 0 to 10 in every mode; Solve and Missing follow their difficulty.
- **Space in Patterns** is Next until the table is full, then Reveal. Changing a rule clears the table.
- **Clicking the grid** picks the nearest crossing within half a square.
- **Find's wrong point** stays as a coral ring until the next check.
- **After a reveal,** R deals a new one and the timer refills (as in Volume Builder's Solve).
- **Story** is off when the app first opens.
- **Line plot's** smallest value can be 0, and the line can run past 3 when the data does.

## How I'll test

- `node --test tests/` for all the math, after every change to `math.js` or `fractions.js`.
- `node tools/check.mjs` at the end of every phase and before every push.
- The browser pane for still screenshots; headless Chrome on the GPU for anything that moves.
- This Mac is faster than most classroom laptops, so I'll aim well under the 60 fps budget here. A quick try on the classroom computer is the real test.

## Risks I'm watching

| Risk | How it's handled |
|---|---|
| Patterns' table with big terms in a 420 px column | Proven with the largest numbers in the Phase 1 still picture, before any building |
| The Same scale gets cramped when one pattern grows fast | Fit scale; Random rules keep terms at 60 or under |
| Point labels crowd each other (Find's "x is 4" puts 11 points in a column; Plot can hold 30) | Labels try four spots; Settings has "Newest only"; checked in Phase 4 |
| The share-out is too long or hard to follow | At most one move fewer than the X's, at most about 8 s, frame strip shown in Phase 5 |
| Story adds too much text | Only axis titles, units and the one question; checked at 1024 × 768 |
| Line plot doesn't sit well beside four grid modes | Its own files and a late phase, so it can still move out (decision B) |
| School laptops are slower than this Mac | SVG with few elements; 30 points measured in Phase 6 |

## Git

This folder is a local git repo from the first draft. Its own git settings sign every commit `Claude <noreply@anthropic.com>`, so your email never reaches the public history and nothing needs re-signing before Phase 7. There's a commit at the end of each phase. Nothing is pushed before Phase 7.
