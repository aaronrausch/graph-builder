# SPEC: Graphs app (working name)

A projector app for a 5th grade classroom, the sister of Volume Builder, for the unit on graphs, data and patterns. A dot walks "over x, up y" to land on its point, two number patterns fill a table and drop onto the grid as ordered pairs, and a line plot's X's even out when the class shares them equally. The teacher drives it from the front of the room. Students never touch it.

*Drafted 2026-12-05 for the teacher to review. No code yet.* Build everything in this spec once it's approved. If something here is impossible or two parts conflict, stop and ask before you change the design.

---

## 0. Decisions for the teacher

These three are yours. The spec is written so either answer works, and the parts that depend on one are marked. Nothing in Phase 1 needs an answer, except that the name goes on the page (it can still change later).

### A. First quadrant only, or four quadrants as a 6th grade setting?

| Option | What it means |
|---|---|
| **First quadrant only** | Matches 5.G.A.1–2 exactly. Every number is 0 or more, the origin is always the bottom-left corner, and the walk only goes right and up. The simplest screen for 5th graders. |
| **Four quadrants as a setting** | Settings gets "Quadrants: 1 or 4". With 4, the origin moves to the middle, numbers run from −10 to 10, and the walk can go left or down (arrows show which way). For 6th grade (6.NS.C.6 and 6.NS.C.8), or an extension. Patterns and Line plot stay first quadrant. Adds about one phase: every mode gets checked both ways, and Find gets a few new rules ("in quadrant II", "a reflection of (3, 5)"). |

Either way, Phase 1 gives each axis its own smallest and largest number, so four quadrants can come later without a rewrite. An answer is needed before Phase 6.

### B. Line plot in this app, or its own app?

| Option | What it means |
|---|---|
| **A sixth mode here** | One bookmark for the whole unit. But it's the only mode without the coordinate grid: its stage is a number line with fractions, its controls are different, and the tab row grows to six. |
| **Its own small app** | A sister app (say "Line Plot Builder") with the same look and code, built after this one. This app stays about the coordinate plane and patterns, with five modes. Section 4.6 moves to its own spec. |

Line plot is Phase 5, after the four grid modes, and lives in its own files. So nothing before Phase 5 depends on this; you can try Phases 1 to 4 first and decide then.

### C. The name

The folder is `graphs-app` for now. The name shows small in the top left, on the Help page, in the web address (for example `aaronrausch.github.io/graph-builder`) and in the browser's saved settings. Some ideas:

| Name | Why |
|---|---|
| **Graph Builder** | A clear sister to Volume Builder. "Graph" is the word students already use, and a line plot is a graph too |
| **Point Walk** | Names the app's signature move: over, then up |
| **Plot Builder** | "Plot" covers plotting points and the line plot, though it can sound like a story's plot |
| **Grid Walk** | Short and friendly, but says less about patterns and data |

My suggestion, if you have no preference: **Graph Builder**. The name is needed before the app goes online; until then it's one line in `js/config.js` and the folder name.

### Smaller choices already made (say if you want any changed)

- **x is orange and y is blue,** everywhere. Volume Builder's height (the up direction) is green, but orange and green are hard to tell apart for color-blind students, and orange and blue stay apart for almost everyone. Orange is the same as Volume Builder's length, which also runs along the floor.
- **Pattern A is orange and Pattern B is blue,** because A's terms become the x numbers and B's terms the y numbers (section 4.2).
- **J turns Story on and off,** as J turns Composite on and off in Volume Builder: the switch beside the tabs has the same key in both apps.
- **Patterns use "add" rules only** (5.OA.B.3's own examples). "Multiply" rules are listed in section 11 for later.
- **Story works in every mode but Find,** as Composite skips Find in Volume Builder.
- **The stage is SVG, not 3D.** Everything is flat, so it stays sharp at any size and needs no 3D library.

---

## 1. Decisions already made

| Topic | Decision |
|---|---|
| Who uses it | The teacher only, on a projector or classroom display |
| Standards | 5.OA.B.3 (two patterns from two rules, ordered pairs from them, graphing the pairs), 5.G.A.1 (the first-quadrant coordinate plane: origin, axes, "over x, up y"), 5.G.A.2 (graphing real-world points and reading them in context), 5.MD.B.2 (line plots of measurements in 1/2, 1/4 and 1/8, and sharing the total out equally; decision B) |
| Hosting | A free GitHub Pages site (public repo), only after the teacher says so |
| Tech | Plain HTML, CSS and JavaScript ES modules. No build step, no framework, no npm needed to run it |
| Stage | One SVG drawing, made and animated by the app's own code. No Three.js, no canvas library, no chart library |
| Grid | First quadrant (decision A), 0 to 10 by default, with bigger grids that count by 2, 5 or 10 (section 3.1) |
| Colors | x orange, y blue, everywhere: the axis, its numbers, its control, its trail in the walk, its number in "(3, 5)" and in the working (section 2.2) |
| Modes | Plot, Patterns, Solve, Find, Missing and Line plot (decision B), plus a Story switch that works in every mode but Find |
| Extras | Keyboard shortcuts, a prediction timer, sounds with a mute button, animation speed, Pause, a Settings window, light and dark, and a Help page |
| Data | Nothing about students is stored. There are no accounts, no analytics and no network calls while the app runs. Settings live in `localStorage` only |
| Checks | Pure math in `js/math.js` and `js/fractions.js`, tested with `node --test` from the first day. `node tools/check.mjs` runs every check in under a minute, before every push (section 8) |
| Code ownership | Claude Code builds all of it. The README is written for a tech novice or intermediate user |

---

## 2. Look and feel

The same design as Volume Builder: dark and glowing by default, with a light "paper" version; the picture centered with small, quiet controls on either side; and the things students read (the grid, the points and the math) the largest and brightest things on screen.

### 2.1 Sleek, smooth, elegant

This is a priority, not polish to add at the end.

- **Nothing jumps.** Every change on screen moves. A point walks to its place, a pair drops onto the grid, X's stack and slide, the grid rescales smoothly when its size changes, and numbers in the right column count up or down to their new value.
- **Animations show the math.** Each one is a picture of the idea, not decoration: the walk is "over x, then up y", the drop shows a pattern's two terms becoming one point, and the share-out shows a total being evened out.
- **One motion language.** One easing curve for moves (cubic-bezier(0.22, 1, 0.36, 1)) and a small set of durations: 150 ms for UI, 250 ms for small changes, and 400 to 600 ms for layout moves. A point lands with a slight settle (one small overshoot), never a bounce.
- **Steady 60 fps**, even with 30 points and their labels on screen.
- **Restraint.** Show only the controls for the current mode. Leave generous space around everything. Quiet hover and press states (a slight tint and a 0.98 press scale). Glow belongs only to the stage; controls and panels stay flat.
- **No layout shift.** Space is saved for lines before they appear.
- **Crisp type.** The fonts are preloaded, so text never flashes in a fallback font.
- **Quiet sound.** Sounds are soft and short, never a game show.
- If the computer's "reduce motion" setting is on, every animation happens instantly.

### 2.2 Colors

Dark by default. A sun or moon button in the top bar (key D) switches to the light "paper" version (`#F7F4EC` background, `#1B2A41` text) for a bright room.

| Token | Hex (dark / light) | Use |
|---|---|---|
| `background` | `#07090F` fading to `#0E1221` / `#F7F4EC` | App background, with a faint glow behind the stage |
| `text` | `#EEF1F8` / `#1B2A41` | Text, full strength for what students read, about 56% for labels |
| `line` | `#FFFFFF` at 11% / `#1B2A41` at 12% | Control outlines, dividers and the grid's fine lines |
| `x` | `#FF9A62` / `#C2410C` | Everything about x: the x-axis and its numbers, the x control's dot, the "over" trail, the x number in every "(3, 5)", Pattern A, and x in Find's rules |
| `y` | `#5CC8FF` / `#0369A1` | The same for y: the y-axis and its numbers, the "up" trail, Pattern B |
| `point` | `#F4F1FF` with a soft violet glow / `#1B2A41` | A plotted point. Never orange, blue or gold, so a point never looks like an x number, a y number or the highlighter |
| `accent` | `#FF5FA2` / `#C2185B` | The dot while it walks, the newest point, the newest row in Patterns, and the missing "?" |
| `highlight` | `#FFD166` | The answer card's fill after a reveal (dark text on it), Find's target pill, and the line through the points after a reveal. Never a text color on the background |
| `good` / `bad` | `#5BE08A` / `#FF8A80` (light: `#15803D` / `#C0392B`) | Find's check and cross, and the timer's last 5 seconds (`bad`) |

Color is never the only signal. The axes carry the letters x and y at their ends, every number sits in its place in "(x, y)", and Find's results have an icon as well as a color.

**Point colors** (key C, and in Settings): a few sets for the points and their glow, such as Pearl (the default above), Mint and Grape. None uses orange, blue or gold. Switching sets, or light and dark, crossfades the whole window in about a quarter second, as in Volume Builder.

**Backgrounds** (Settings): Glow (the default), Plain, Ocean, Dusk and Forest, each with a dark and a light version. Volume Builder's Graph paper is left out, because it would fight with the stage's own grid.

All colors live in `js/config.js` and the top of `css/styles.css`.

### 2.3 Type

- **Font:** Lexend, self-hosted from `/fonts` (the same file and OFL license as Volume Builder), with Verdana as the fallback.
- **Sizes (at a 1920 × 1080 window), the same as Volume Builder where they match:** controls, control labels and the app name are 15 px, and numbers in the fields 24 px. What the class reads: the question 30 px; a line of working 34 px under a 20 px label; a card's number 64 px with a 26 px unit; the grid's axis numbers 26 px and the axis letters 30 px; a point's label "(3, 5)" 30 px; Patterns' table 34 px under 20 px headings; the walk's counting chips 30 px; Find's progress 34 px and its result 30 px; shelf chips 24 px; the line plot's tick labels 26 px and its X's 40 px tall; the timer's time 44 px.
- **Scaling:** every size scales with the window by one unit, min(window width ÷ 1920, window height ÷ 1080), so the screen looks the same at 1280 × 720 and 1024 × 768.
- **Numbers:** tabular figures, so counting numbers don't wobble.
- **Fractions** are always drawn stacked (a small numerator over a bar over a denominator, at about 60% of the line's size each), with mixed numbers as a whole number beside one (1 3/8). They are built from plain digits, so they never depend on the font having ½ or ⅛, and they stay readable from the back of the room.
- **Ordered pairs** always read "(3, 5)": the 3 in the x color, the 5 in the y color, and the brackets and comma in the text color.

### 2.4 Layout and rules

- **Three columns,** as in Volume Builder. The stage is centered. A column on each side, 420 px at 1920 wide and the same width so the stage stays centered. The left column has the current mode's controls, with speed at its bottom. The right column has what the class reads: the question, the answer card, the working, Patterns' table and Find's shelf.
- The mode tabs are centered along the top, with the Story switch and its story menu beside them. Point colors, light/dark, mute, Settings (two sliders) and Help ("?") are in the top right. Pause sits under the stage, only while an animation runs. Solve's stopwatch sits in the page's bottom-right corner, away from the math.
- Everything in a column lines up on the same left and right edges.
- The app name appears once, small, in the top left. No other titles.
- **Very little text.** Buttons have short verb labels ("Plot", "Next", "Reveal", "Check"). No instructions, tips or "This mode will help…" text. The one exception is the question at the top of the right column in Patterns, Solve, Find, Missing and Line plot: one short sentence that tells the class what to find. Story adds an axis title on each axis, and nothing else.
- Icons only where they carry meaning (a speaker for mute, a place's picture in the Map story). No decorative icons.
- Buttons, menus and number fields are 44 px tall at 1920 wide. Type never shrinks to fit, except a math line that's too wide for its column.
- Projectors wash out dim colors, so text, points and axes stay bright. The grid's fine lines are the only thin, dim lines.

### 2.5 Settings and Help

The Settings button (two sliders) opens a window over the app; Escape or a click outside closes it. Two columns, as in Volume Builder:

- **Look:** light or dark, the background, and the point colors.
- **In class:** show or hide Solve's timer; point labels as All, Newest only or Hide; the walk's guides as Keep (thin dashed lines from each axis to the point stay until the next point) or Fade; grid lines Thin, Medium (the default) or Thick; and sounds.
- **Reset settings** puts everything back as it started. The mode stays.

**Help** (the "?" button) opens `help.html` in a new tab: a plain page that reads like a note from one teacher to another, with no names. How it works, each mode, Story, Settings, every keyboard shortcut, a few tips and privacy. It uses the same light or dark as the app.

---

## 3. The stage: the coordinate grid (Plot, Patterns, Solve, Find, Missing)

### 3.1 Grid and axes

- **First quadrant:** the origin at the bottom left, the x-axis along the bottom and the y-axis up the left side. Both axes are bright lines with a small arrowhead at the far end, an x or y in its color beside the arrowhead, and "0" once at the origin.
- **Grid sizes** (a menu in the left column, remembered per mode):

| Size | Axis numbers | Fine lines |
|---|---|---|
| 0 to 10 (the default) | every 1 | every 1 |
| 0 to 12 | every 1 | every 1 |
| 0 to 20 | every 2 | every 1 |
| 0 to 50 | every 5 | every 5 |
| 0 to 100 | every 10 | every 10 |

- On the 50 and 100 grids, points sit on the lines, so their numbers are multiples of 5 or 10. The class reads the scale, not between the lines.
- The grid's squares are square, and the grid fills the stage's height (about 80 px a square on the 10 grid at 1920 × 1080). Axis numbers sit outside the grid, so a point on an axis never covers a number.
- Changing the grid size eases the grid to its new scale (0.5 s), with points gliding to their new places and labels following. Points that no longer fit fade out, and come back if the grid grows again.
- **Patterns and Story** can use other scales, with each axis its own (section 3.5).
- Each axis has its own smallest and largest number in the code (`axis.min`, `axis.max`), so four quadrants (decision A) is a setting, not a rewrite.

### 3.2 Points and labels

- A point is a round dot 22 px across at 1920 wide, in the point color with a soft glow. The newest point is in the accent color until the next one lands.
- Its label, "(3, 5)", sits beside it in a small rounded tag, and tries up-right, up-left, down-right, then down-left, to stay clear of the axes, the other points and their labels. Labels glide to a new spot; they never jump.
- Settings' point labels: All, Newest only, or Hide.
- Up to 30 points can be on the grid at once. Past that, the oldest fades out.

### 3.3 The walk (over x, then up y)

The app's signature animation, used by Plot, Solve's reveal and Missing's reveal:

1. **Start.** A dot in the accent color appears at the origin (0, 0) with a soft pulse.
2. **Over.** It walks right along the x-axis, one grid line at a time, with a soft tick at each line. An orange trail grows behind it, and an orange chip above its head counts the steps: 1, 2, 3 (on a grid that counts by 5: 5, 10, 15).
3. **Up.** It turns and walks straight up, a blue trail and a blue chip counting 1, 2, 3, 4, 5.
4. **Land.** It settles on the point with a small glow ring. The orange 3 and the blue 5 glide from their chips into the label, "(3, 5)", so the class sees the pair is the two walks.
5. **After.** The trails thin into dashed guides from each axis to the point. They stay until the next point (Settings: Keep) or fade out (Fade).

- **Timing at Normal speed:** about 0.25 s a step, and never more than about 4 s for the whole walk; a long walk takes shorter steps. Slow is 2× slower, Fast about 0.4× the time.
- A point on an axis walks only one way: (4, 0) walks over and stops; (0, 6) walks straight up.
- **Pause** (key P, and a button under the stage while it runs) freezes the dot mid-step, sounds included, so the teacher can ask "how much farther?". Play carries on from the same spot. Starting a new walk ends a paused one.

### 3.4 The drop (two terms become one point)

Used by Patterns, Find and Missing's term problems, where the numbers are already known:

1. The x number flies from its place (a table cell or the card) to its spot on the x-axis, and the y number to its spot on the y-axis, each in its color.
2. A guide shoots up from the x number and across from the y number. Where they cross, the dot lands with its settle.
3. The label "(3, 6)" forms beside the dot.

About 1 s at Normal speed. A run of drops (Patterns' Fill) speeds up so that a whole table of 10 takes no more than about 8 s.

### 3.5 Patterns' and Story's scale

In Patterns, by default both axes use the same scale, so a pattern that grows faster looks steeper. The grid grows to fit the largest terms: whole numbers keep a fine line while they're at least 18 px apart, and the axis numbers count by 1, 2, 5 or 10, at most 12 to an axis. When the terms are too big for a line at every whole number, a point can sit between lines, and its label says exactly where. The left column also has "Scale: Same or Fit". Fit gives each axis its own scale, counting by its own rule's "add" when that makes 4 to 12 numbers (B's axis counts 0, 6, 12, 18), and otherwise by 1, 2, 5 or 10. With Story on, Patterns always uses Fit, because hours and dollars aren't measured on one scale. The functions are `sameAxes` and `fitAxis` in `math.js`.

### 3.6 The answer card and working (shared)

The right column reads top to bottom, as in Volume Builder:

1. **The question** (every mode but Plot): one short sentence, such as "What point is this?"
2. **The answer card:** a boxed card with a small label ("Point"), the answer in large type ("(3, 5)"), and a line under it. Before the answer is known the card is dashed and reads "?", with "(x, y)" under it. When the answer arrives, the highlighter fills the card from left to right.
3. **The working:** a few steps, each a small label over one big line of math ("Over" / "3", "Up" / "5").

Numbers count to their new values. Parts that appear later keep their space, so nothing moves. Everything fits at the largest numbers without wrapping; a line still too wide shrinks just enough.

---

## 4. Modes

The tabs are Plot, Patterns, Solve, Find, Missing and Line plot (Line plot pending decision B). Keys 1 to 6 switch between them. The Story switch beside them (key J) turns on a real-world context (section 4.7). Each mode keeps its own points, rules and settings when you switch away and come back. Changing modes crossfades both columns (150 ms) and eases the stage to the new grid.

### 4.1 Plot (explore)

Like Volume Builder's Build: the teacher sets a point and watches it walk there.

- **x and y controls** start at 3 and 5, each with its colored dot. The arrow keys also move them: ← → change x and ↑ ↓ change y. A faint hollow ring on the grid shows where the point would go.
- **Plot** (Space) runs the walk (section 3.3). Clicking a grid crossing sets x and y to it and plots it.
- **Random point** (R): any point on the grid, and about 1 in 5 on an axis, because points like (4, 0) are the ones students most often get wrong.
- **Swap** (S): plots (5, 3) beside (3, 5), with its own walk, so the class sees that order matters. The two labels pulse together.
- **Undo** (Z) takes away the newest point. **Clear** takes away every point.
- **Hide** (H): Nothing or Point. Point puts "?" in the card while the dot walks, so the class names the point from the walk before H shows it.
- **Right column:** no question (Plot is for exploring). The card reads "Point" with "(x, y)" under it. During the walk, "Over" counts 1, 2, 3 in orange and "Up" counts 1 to 5 in blue; when the dot lands the card fills with "(3, 5)".

### 4.2 Patterns (5.OA.B.3)

Two rules fill a table side by side, each pair drops onto the grid as a point, and Reveal shows how the patterns are related.

- **Rules** in the left column: Pattern A "Start 0, add 3" and Pattern B "Start 0, add 6", each with − and + for its start (0 to 20) and its add (1 to 20). A's heading and numbers are orange, B's blue. **Terms:** 3 to 10, default 6.
- **Next** (Space) adds one row: A's term, then B's term, then their pair "(3, 6)" in the third column, and the pair drops onto the grid (section 3.4). The newest row is in the accent color until the next. Before pressing Next, the class can predict the row.
- **Fill** adds the rest of the rows, one after another.
- When the table is full, Space is **Reveal**:
  1. A small chip slides between A and B on every row, one row after another: "× 2" (or "+ 4").
  2. On the grid, steps appear between neighboring points: over 3 in orange, up 6 in blue.
  3. A line through the points fades in, in the highlighter color.
  4. The card fills: "Relationship", "× 2", with "A × 2 = B" under it.
- **The relationship** (`relationship` in `math.js`) is the clearest true one: **times** (every B is k times its A, such as add 3 and add 6 from 0), else **plus** (every B is k more than its A, such as add 2 from 0 and add 2 from 5), else **steps** (the card reads "+2 and +3": A grows by 2 while B grows by 3, which is what the steps on the grid show).
- **Random rules** (R) by a small menu: Times (both start at 0, B's add is 2, 3 or 4 times A's), Plus (the same add, different starts), or Any. Random terms stay at 60 or under, so the Same scale stays readable.
- **Hide** (H): Nothing or Rule B. Rule B shows "?" for B's add in the heading and in the left column (locked), so the class finds the rule from the terms. Reveal shows it.
- **Line** (L) draws or hides the line through the points at any time.
- **Right column:** the question "How does B compare to A?", then the table (A, B, and the pairs; up to 10 rows at 34 px), then the Relationship card.

### 4.3 Solve (predict, then reveal)

- **Ask** (a two-way switch):
  - *Name it* (the default): a point appears on the grid with no label. The question is "What point is this?" and the card reads "?".
  - *Place it:* the card shows the point, such as "(4, 7)", and the question is "Where is (4, 7)?". The teacher can click a crossing to mark the class's guess with a hollow ring.
- **New point** (R) deals a new one. **Difficulty:** 0 to 10, Count by 2 (0 to 20), Count by 5 (0 to 50), or Mixed. About 1 in 5 points sits on an axis.
- **Hide** (H): Numbers (the default; only the point's numbers are hidden) or Everything (the axis numbers hide too, except 0, so the class counts grid lines).
- **Timer:** 15, 30 or 60 seconds (default 30), the same stopwatch as Volume Builder in the page's bottom-right corner: a crown, one segment per second, the time as "0:30", coral for the last 5 seconds with a soft tick, and a chime at zero. It never reveals the answer by itself. T starts and stops it. Settings can hide it.
- **Reveal** (Space): the dot walks from the origin to the point (section 3.3), the working counts "Over" and "Up", and the card fills. In Place it, a wrong guess stays as a coral ring with its own label, so the class can compare (7, 4) with (4, 7).

### 4.4 Find (every point with a property)

Like Volume Builder's Find: the class finds every point that fits a rule, and a found shelf keeps score.

- **Rule** (a menu) and its number n (− and +):

| Rule | Example on the 0 to 10 grid | Points |
|---|---|---|
| x + y = n | x + y = 7 | 8: (0, 7) to (7, 0) |
| y is n more than x | y is 2 more than x | 9: (0, 2) to (8, 10) |
| y is n times x | y is 2 times x | 6: (0, 0) to (5, 10) |
| x × y = n | x × y = 12 | 4: (2, 6), (3, 4), (4, 3), (6, 2) |
| x is n, or y is n | x is 4 | 11: (4, 0) to (4, 10) |
| x and y match | | 11: (0, 0) to (10, 10) |

- The question reads "Find every point where x + y = 7.", with x and y in their colors and the 7 in a highlighter pill.
- The teacher enters a student's point with the x and y controls (or the arrow keys) and presses **Check** (Space), or clicks the crossing the student names, which checks it at once.
  - **Correct and new:** a green check, "(2, 5): 2 + 5 = 7", and a chime. The point drops onto the grid (section 3.4) and stays, and a chip "(2, 5)" glides onto the Found shelf.
  - **Already found:** a dash, "Already found: (2, 5)", and its chip and point pulse.
  - **Wrong:** a coral cross, "(2, 6): 2 + 6 = 8, not 7". The point shows as a coral ring until the next check, so the class sees where it is. Nothing joins the shelf.
- **Progress:** "3 of 8 found", in large type above the result.
- **All found:** when the points lie on a straight line, a line through them fades in, in the highlighter color, so the class sees the rule make a line. (x × y = n makes no line, so it gets none.)
- **Show the rest** adds the missing points to the grid and shelf in outline only.
- **Start over** clears the shelf. **New rule** (R) deals a random rule with 4 to 11 points.
- **Hide** (H): Nothing or How many ("3 of ? found").
- The shelf holds chips three across, in the order found. Clicking a chip pulses its point. If there are more than fit, the shelf scrolls smoothly; it never shrinks the chips.

### 4.5 Missing (a missing coordinate or term)

Like Volume Builder's Missing side: the class is given all but one number and finds it; Reveal counts to it.

- **Missing** (a menu): Coordinate or Term.
- **Coordinate:** a point shows on the grid with the card reading "(3, ?)". The known number's guide runs from its axis to the point (an orange line up from x = 3), so the class reads the other number off the grid. **Which:** x, y (the default) or Random.
  - **Reveal:** the dot walks the known way quickly, then the missing way step by step while the working counts "Up: 1, 2, 3 … 7", and the card fills with "(3, 7)".
- **Term:** Patterns' table with one cell "?", in A or B, such as the fifth term of B. The pairs that are known are already on the grid; the missing one isn't. **Which:** A, B (the default) or Random.
  - **Reveal:** the working skip counts down the column by the rule ("Add 6: 0, 6, 12, 18, 24"), the "?" fills, and the pair drops onto the grid, on the line the other points make.
- **New problem** (R) uses the Solve difficulty. The teacher can also set a problem by hand.
- **Hide** (H): Nothing, Answer or All. Answer runs the reveal but keeps "?" in the card, so the class says it first; All keeps the working folded away too.
- **Right column:** the question names what's missing, in its color ("What is y?", "What is the 5th term of B?"), then the card, then the working.

### 4.6 Line plot (5.MD.B.2) — pending decision B

X's stack over a number line marked in halves, quarters or eighths, then "share it out" evens them out. If decision B makes Line plot its own app, this section moves to that app's spec.

**Stage**

- A number line across the stage, with ticks every 1/2, 1/4 or 1/8 (the left column's "Marks" menu) and stacked fraction labels under them; whole numbers are larger and bolder. The line runs from the smallest value to the largest, rounded out to a whole or a half.
- Above it, a strip of the data as value chips (such as 1/4, 1/2, 3/4, 1 1/8).

**Plot** (Space): one chip after another flies down to its tick, and an X stacks above it with a soft tick. The card counts the X's. After the last one, each stack's count shows faintly under it.

**Ask** (a menu), each a question that Reveal answers:

| Ask | Question | Reveal |
|---|---|---|
| Share it out (the default) | "If we share it all equally, how much does each get?" | The share-out animation below |
| Total | "How much is there in all?" | Each stack shows "3 × 3/4" beside it, then the stacks add up in the working, counted in the line's smallest step: "40 eighths = 5" |
| Most minus least | "How much more is the biggest than the smallest?" | A bracket spans from the smallest X to the biggest and counts the steps between them |

**Share it out.** The heart of 5.MD.B.2's example (beakers of water shared equally):

1. **Total.** The working counts everything in the line's smallest step: "Total: 40 eighths".
2. **Even out.** The X furthest right and the X furthest left slide toward each other along the line. The right one gives just enough that one of them lands on the fair share, and a small chip ("−3/8", "+3/8") travels from one to the other. Then the next furthest pair, and so on, until every X stands in one tall stack at the fair share. Nothing is lost: the total never changes, and it takes at most one move fewer than there are X's (`shareMoves` in `fractions.js`). Never more than about 8 s at Normal speed.
3. **Answer.** The working reads "Share: 40 ÷ 8 = 5 eighths", and the card fills: "Each", "5/8".

Example (a test): 1/4, 1/2, 1/2, 1/2, 3/4, 3/4, 3/4 and 1 make 40 eighths. Shared among 8, each gets 5 eighths, 5/8. It takes 4 moves: the 1 gives 3/8 to the 1/4, then each 3/4 gives 1/8 to a 1/2.

**Data**

- **Random data** (R) by difficulty: Halves, Quarters, Eighths or Mixed, 6 to 12 values. Random sets always have a fair share that lands on a tick.
- The teacher can also click a tick to add an X there, and click an X to take it away. Undo (Z) takes away the last one. If the fair share doesn't land on a tick, the stack ends between ticks and the card shows the exact fraction.
- **Hide** (H): Nothing or Answer, as in Missing.

### 4.7 Story (real-world context)

A switch beside the tabs (key J), with a small menu beside it to pick the story. It works in Plot, Patterns, Solve, Missing and Line plot; Find has no Story version. Each mode remembers its own story.

**What Story changes, and nothing else:**

- Each axis gets a title in its color, such as "Hours" along x and "Dollars" up y. In Line plot, the number line gets a title with its unit, such as "Water in each beaker (liters)".
- Cards and labels add the unit: "(3, 24)" with "3 hours, $24" under it.
- The question uses the story's words ("Where is the library?").
- The axes use the story's own scale: the Map is 0 to 10 blocks, and the others fit their numbers (section 3.5).

**Stories** (data in `js/stories.js`, so a new one is a few lines):

| Story | x | y | Used in | Example |
|---|---|---|---|---|
| Map | Blocks east | Blocks north | Plot, Solve, Missing | Places with small pictures: home, school, library, park, store, pool. "Where is the park?" |
| Earning | Hours | Dollars | Patterns, Plot, Solve, Missing | Hours add 1, dollars add 8. "× 8" reads "$8 an hour" |
| Recipe | Cups of flour | Cups of sugar | Patterns, Missing | Flour add 2, sugar add 1 |
| Growing | Weeks | Height (inches) | Patterns, Plot, Missing | A plant that starts at 3 inches and grows 2 a week |
| Trip | Hours | Miles | Patterns, Plot, Missing | Miles add 50 |
| Beakers, Ribbon, Rain, Bugs | the number line | | Line plot | Liters of water, yards of ribbon, inches of rain, bug lengths in inches |

The Map story's place pictures are simple drawings of the app's own, in the point color, and they carry meaning (which place is where), so they don't break the no-decorative-icons rule.

---

## 5. Number controls (all modes)

- Each number has a row: a label (x, y, Start, Add, Terms, n), a −, a number field and a +, in one rounded control 44 px tall with 24 px numbers at 1920 wide. x and y have a dot in their color before the label.
- Typing changes the value on Enter or a click away. Values are whole numbers within the control's range (0 to the grid's largest for x and y). Anything else shows a short line under the field, such as "Use 0 to 10", and keeps the old value.
- Holding − or + repeats after a short delay, then speeds up.
- A hidden number (Patterns' Rule B, Missing's answer) shows "?" in its field, with − and + locked until Reveal, as in Volume Builder.
- The Line plot's values are added by clicking ticks or by Random data, so it needs no fraction typing.

---

## 6. Keyboard shortcuts

| Key | Action |
|---|---|
| Space | Plot (Plot), Next then Reveal (Patterns), Reveal (Solve, Missing), Check (Find), Plot then Reveal (Line plot) |
| ← → | x down or up by one grid line (Plot, Find, Missing by hand) |
| ↑ ↓ | y up or down by one grid line |
| P | Pause or play a walk, a fill, a reveal or a share-out |
| H | Hide or show, in every mode: the point (Plot), Rule B (Patterns), the axis numbers (Solve), how many (Find), the answer (Missing, Line plot) |
| R | Random point, Random rules, New point, New rule, New problem or Random data |
| S | Swap x and y (Plot) |
| L | The line through the points on or off (Patterns, Find) |
| Z | Undo the newest point (Plot) or X (Line plot) |
| T | Start or stop the timer (Solve) |
| 1 to 6 | Switch mode |
| J | Story on or off |
| G | Guides: keep or fade |
| C | Next point colors (Shift+C goes back) |
| D | Light or dark |
| M | Mute or unmute |
| ? | Show or hide a shortcut sheet |
| Esc | Close a menu, the shortcut sheet or Settings |

Shortcuts do nothing while a number field has the focus, so typing a number never triggers one. Where Volume Builder has a key (Space, P, H, R, T, J, Z, C, D, M, ?, Esc), it does the same kind of thing here, so the teacher's hands already know them. J is the switch beside the tabs in both apps.

---

## 7. Sounds, speed and saved settings

**Sounds** are made with the Web Audio API (no audio files), as in Volume Builder: a soft tick at each step of a walk (at most 12 a second), a soft pop when a point lands, a gentle chime on a reveal and a correct Find, a soft low tone on a wrong Find, a soft tick as each X stacks, a gentle sliding tone while X's even out, and ticks in the timer's last 5 seconds. A speaker button in the top right (and Settings) mutes them. Sound is on by default.

**Speed:** Slow, Normal or Fast, at the bottom of the left column.

**Saved settings** (`localStorage` only): light or dark, the background, point colors, speed, mute, whether the timer shows, point labels, guides, grid line thickness, each mode's grid size, Patterns' scale, the last mode, whether Story is on and each mode's story, and (decision A) quadrants. Nothing else is stored.

---

## 8. Files and checks

```
graphs-app/               (renamed once the name is decided)
  index.html              page shell, import map, font preload
  help.html               the Help page
  .nojekyll               so GitHub Pages serves every folder as is
  .gitignore              .DS_Store and checks/
  css/styles.css
  js/config.js            the name, grid sizes, limits, timings and colors
  js/main.js              starts the app, switches modes, saves settings, keyboard
  js/stage.js             the SVG grid: axes, scale, points, labels, guides, fit
  js/walk.js              the walk and the drop
  js/lineplot.js          the number line, X stacks and the share-out (decision B)
  js/anim.js              the one animation engine, with the clock Pause stops (from Volume Builder)
  js/math.js              pure functions only (below)
  js/fractions.js         pure fraction functions (below)
  js/stories.js           the stories, as data
  js/ui.js                number controls, cards, the working, counting numbers, the highlighter
  js/sound.js             Web Audio sounds and mute (from Volume Builder)
  js/modes/plot.js
  js/modes/patterns.js
  js/modes/solve.js
  js/modes/find.js
  js/modes/missing.js
  js/modes/lineplot.js    (decision B)
  tools/stamp.mjs         versions every CSS and JS address (?v=…) before every push
  tools/check.mjs         the one-command check before every push (below)
  fonts/lexend/           the same woff2 and OFL.txt as Volume Builder
  tests/index.js          loads every test file, so `node --test tests/` works on every Node version
  tests/math.test.js
  tests/fractions.test.js
  tests/stories.test.js   every story has its labels, units and sensible ranges
  LICENSES.md             Lexend (OFL)
  README.md
  screenshot.jpg
```

Copy what Volume Builder already has right (the animation engine, sounds, number controls, cards, highlighter, Settings window, stopwatch, Help page and README) into this repo. Each app stands alone on GitHub Pages; neither loads files from the other. The app makes no requests to other sites, because school networks often block them.

**`math.js`** (no drawing, all tested):

- `formatPoint(x, y)`, which returns "(3, 5)"
- `samePoint(a, b)`: order matters, so (3, 5) and (5, 3) are different
- `walkTimeline(x, y, axes, speed)`: the walk's steps and times, never more than about 4 s at Normal
- `randomPoint(difficulty)`, with about 1 in 5 on an axis
- `patternTerms(start, add, count)`
- `pairsFrom(termsA, termsB)`
- `relationship(termsA, termsB)`: `{ kind: 'times', k }`, `{ kind: 'plus', k }` or `{ kind: 'steps', a, b }`
- `randomRules(kind)`
- `sameAxes(largestX, largestY)` and `fitAxis(largest, add)`: each axis's largest number and how it counts, for Patterns' Same and Fit scales and for Story (section 3.5)
- `findPoints(rule, n, axes)`: every point that fits, sorted by x
- `checkPoint(rule, n, point)`: right or wrong, and the working for the message ("2 + 6 = 8")
- `onALine(points)`
- `missingProblem(kind, which, difficulty)`
- `formatNumber(n)`, with commas

**`fractions.js`:** `toSteps(value, step)` and back, `simplify`, `mixedNumber`, `stacks(values)`, `total(values, step)`, `fairShare(values)`, `shareMoves(values)` and `randomDataSet(difficulty)`.

**`tools/stamp.mjs`** is Volume Builder's script, made simpler (no Three.js in the import map). It gives every CSS and JS address a version, `?v=<time>`, through the import map, so a browser never mixes a new page with old cached files (GitHub Pages lets browsers keep files for 10 minutes). It is in the repo from Phase 1, before anything goes online.

**`tools/check.mjs`** is the one command to run before every push: `node tools/check.mjs`. It needs only Node 22 or later and Chrome, which this Mac has; no npm. In under a minute it:

1. Runs `node --test tests/`.
2. Runs `tools/stamp.mjs`, then checks that every CSS and JS address in `index.html` and `help.html` carries the same version and every module under `js/` is in the import map.
3. Starts a small local server and a headless Chrome of its own (on a free port, with a fresh profile, closed on exit, so a leftover Chrome can never give a false failure), then opens every mode with the largest numbers (`?worst`) at 1920 × 1080, 1280 × 720 and 1024 × 768, and in light at 1920 × 1080. For each: no console errors, no requests to other sites, nothing outside the window or its column, nothing overlapping, and no text under 14 px at 1920 × 1080.
4. Runs each mode's main action once at full speed (`?fast`) and checks it ends with the right answer in the card.
5. Saves a screenshot of each to `checks/` (not committed) and prints one line per check, then "Ready to push" or what failed.

For checks and screenshots, `?mode=`, `?story=1` (or `0`), `?point=3,5`, `?grid=20`, `?theme=`, `?worst`, `?fast` (every animation instant) and `?debug` (exposes the stage as `window.stage`) set up the page.

---

## 9. README.md (for the teacher)

Plain language for a tech novice or intermediate user, with short numbered steps, as in Volume Builder:

1. **What it is:** one sentence, a screenshot and the live address.
2. **Put it online with GitHub Pages:** step by step.
3. **Update it later.**
4. **Try it on your own computer** with `python3 -m http.server`.
5. **Projecting tips:** full screen, light mode in a bright room, Pause to talk.
6. **Add a story:** how to copy one in `js/stories.js` and change its words and numbers.
7. **Keyboard shortcuts** (section 6) and a pointer to the Help page.
8. **Troubleshooting**, including a half-updated page after an update (reload without the saved copy).
9. **What's where:** a short map of the files.

---

## 10. Done when

- [ ] Every mode works using only the mouse, and using only the keyboard, with Story on and off.
- [ ] `node --test tests/` passes, including:
  - `formatPoint(3, 5)` is `"(3, 5)"`, and `samePoint([3, 5], [5, 3])` is false.
  - `patternTerms(0, 3, 6)` is `[0, 3, 6, 9, 12, 15]`.
  - `relationship` of add 3 and add 6 from 0 is times 2; of add 2 from 0 and add 2 from 5 is plus 5; of add 2 from 1 and add 3 from 0 is steps 2 and 3.
  - `findPoints` on the 0 to 10 grid gives 8 points for x + y = 7, 6 for y is 2 times x, 4 for x × y = 12, and 6 for x × y = 12 on the 0 to 12 grid.
  - `fitAxis(30, 6)` with Fit counts by 6.
  - `fairShare` of 1/4, 1/2, 1/2, 1/2, 3/4, 3/4, 3/4, 1 is 5/8, and `shareMoves` of it takes 4 moves, keeps the total at every move and ends with every value at 5/8.
  - `shareMoves` of any random data set takes at most one move fewer than its count.
- [ ] `node tools/check.mjs` passes in under a minute.
- [ ] No walk takes more than about 4 s, and no fill, reveal or share-out more than about 8 s, at Normal speed.
- [ ] Text sizes match section 2.3 at 1920 × 1080 (nothing under 14 px), and the layout holds at 1280 × 720 and 1024 × 768 with the largest numbers.
- [ ] Nothing on screen changes without a transition, except under "reduce motion".
- [ ] The browser's network tab shows no requests to other sites.
- [ ] Typing in a number field never fires a shortcut.
- [ ] Changing a number in the middle of a walk, fill or share-out stops it cleanly, with nothing left half-drawn.
- [ ] 30 points and their labels on the grid hold 60 fps.

---

## 11. Not in this version

- Student devices, accounts, saving class results, or any AI features
- Four quadrants, unless decision A adds them
- "Multiply" pattern rules (easy to add later in `relationship` and the rules controls)
- Points with fractions or decimals; line graphs of data over time; bar graphs
- Story in Find (a good idea for later: "Find every corner 7 blocks from home", which is x + y = 7 on the Map)
- A form for making stories in the app (edit `js/stories.js` instead)
- Languages other than English
