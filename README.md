# Graph Builder

Graph Builder is a projector tool for teaching the coordinate grid, number patterns and line plots in 5th grade. Points walk to their places, two patterns become pairs on a grid, and X's even out on a number line, while the math fills in beside them.

**Use it now:** [aaronrausch.github.io/graph-builder](https://aaronrausch.github.io/graph-builder/)

![Graph Builder: the patterns "start 0, add 3" and "start 0, add 6" in a table, their pairs on the grid with steps and a line through them, and the relationship "× 2" in the card](screenshot.jpg)

**The six modes**

- **Plot:** set x and y, and the dot walks there: over x, then up y. Swap plots (5, 3) beside (3, 5), so the class sees that order matters.
- **Patterns:** two rules, such as "start 0, add 3" and "start 0, add 6", fill a table side by side, and each pair drops onto the grid. Reveal shows how they are related ("× 2").
- **Solve:** the class names a point, or says where a point goes, and then you reveal it. There is an optional timer.
- **Find:** find every point that fits a rule, such as x + y = 7.
- **Missing:** one number is missing, from a point or from a pattern. Find it.
- **Line plot:** X's stack over a number line in halves, quarters or eighths. Share it out, add it up, or find most minus least. Use random data, or type in your class's own (up to 30 values, like `1/2, 3/4, 1 1/4`).

**Story**, the switch beside the modes, gives the numbers a real-world meaning: a map of a town, earning money, a recipe, a growing plant or a trip for the grid, and beakers, ribbon, rain or bugs for the line plot.

**Help:** the "?" button at the top right opens a plain help page with every keyboard shortcut. It's also at [aaronrausch.github.io/graph-builder/help.html](https://aaronrausch.github.io/graph-builder/help.html).

---

## Put it online with GitHub Pages

GitHub Pages hosts the app for free, so it opens from a web address on any computer. You only do this once.

1. Go to [github.com](https://github.com) and sign in (or click **Sign up** to make a free account).
2. Click the **+** at the top right, then **New repository**. (A repository is just a folder of files on GitHub.)
3. Name it `graph-builder`, choose **Public**, and click **Create repository**.
4. On the next page, click the link **uploading an existing file**.
5. On your computer, open the `graph-builder` folder, select everything inside it, and drag it all onto the GitHub page. Folders upload too.
   - On a Mac, press **Command + Shift + .** (period) in Finder first. This shows a hidden file named `.nojekyll`, so it gets uploaded too. If it gets left out, the site still works.
   - Leave out the `checks` folder if you see one. It only holds pictures from the check tool.
6. Wait for every file to finish loading, then click **Commit changes** at the bottom. (A commit saves your changes.)
7. Click **Settings** at the top of the repository, then **Pages** on the left.
8. Under **Build and deployment**, set **Source** to **Deploy from a branch**. Set the branch to **main** and the folder to **/ (root)**, then click **Save**.
9. Wait a minute or two, then refresh the page. A line at the top says **Your site is live at…** with the address. It looks like `https://your-name.github.io/graph-builder/`.
10. Click **Visit site**, then bookmark it.

## Update it later

1. Open your repository on github.com.
2. Click **Add file**, then **Upload files**.
3. Drag in the changed files. Files with the same name replace the old ones.
   - Keep the folders: to replace `js/stories.js`, drag in the whole `js` folder, or open the `js` folder on GitHub first and upload `stories.js` there.
   - Always upload `index.html` and `help.html` too. They carry the version number that tells browsers to load the new files (see **What's where**).
4. Click **Commit changes**.

The site updates in a minute or two. If you still see the old version, hold **Shift** and click the browser's reload button.

## Try it on your own computer

Double-clicking `index.html` shows a blank page, because browsers block the app's code when it is opened straight from a file. Run a tiny local web server instead.

**Mac**

1. Open **Terminal** (press Command + Space, type `Terminal`, press Return).
2. Type `cd ` (with a space after it), drag the `graph-builder` folder into the Terminal window, and press Return.
3. Type `python3 -m http.server` and press Return. If your Mac offers to install developer tools, click **Install**, wait for it to finish, and try this step again.
4. In your browser, go to `http://localhost:8000`.
5. When you're done, click the Terminal window and press **Control + C** to stop the server.

**Windows:** install Python from [python.org](https://www.python.org/downloads/) first. Then do the same steps in **Command Prompt**, typing `py -m http.server` in step 3.

This works without the internet, so it is also a backup if the school network blocks GitHub.

## Projecting tips

- **Full screen gives the biggest picture.** Press **F11** on Windows, or **Control + Command + F** on a Mac.
- Everything scales to fit the window. It is designed for 1920 × 1080 and also works at 1280 × 720 and 1024 × 768.
- In a bright room, press **D** for light mode. Press **C** to try other point colors.
- Press **P** (or the Pause button under the grid) to stop a walk, a fill or a share-out partway and talk about it, and **P** again to go on.
- **Slow**, at the bottom left, gives the class time to count along with a walk.
- The button with two sliders at the top right opens **Settings**: light or dark, a background, point colors, the grid's **Quadrants** (first only, or all four with 0 in the middle), point labels (every point, only the newest, or none), whether guides stay or fade, thin, medium or thick grid lines, Solve's timer and the sounds.
- The app remembers your choices (mode, speed, colors, story, Settings) in this browser on this computer. Line plot data you type in is not saved.
- **A link with your class's line plot data:** put the values in the address, separated by commas, and bookmark it, like `https://your-name.github.io/graph-builder/?mode=lineplot&data=1/2,3/4,3/4,1-1/4`. Write a mixed number with a dash (`1-1/4`). Add `&ask=total` or `&ask=spread` to start on Total or Most minus least.

## Add a story

The stories live in `js/stories.js`. Open it in any text editor, or on GitHub: click the file, then the pencil icon, edit, and click **Commit changes**.

1. Find a story that is close to what you want. For the grid, Earning is a good one to copy:

   ```js
   earning: {
     name: 'Earning',
     modes: ['patterns', 'plot', 'solve', 'missing'],
     x: { title: 'Hours', say: words('hour', 'hours'), short: 'hours' },
     y: { title: 'Dollars', say: (n) => `$${n}`, short: 'dollars' },
     rules: { a: { start: 0, add: 1 }, b: { start: 0, add: 8 } },
     rate: (k) => `$${k} an hour`,
   },
   ```

2. Copy the whole story, from its name down to the `},` that closes it, and paste the copy just below it.
3. Change the copy's first word (`earning`) to a new one-word name, such as `allowance`. It must be different from every other story's.
4. Change its words and numbers:
   - `name`: what the story menu shows.
   - `modes`: the modes that offer it (`'plot'`, `'patterns'`, `'solve'`, `'missing'`).
   - `x` and `y`: each axis's title, how a number reads (`words('week', 'weeks')` makes "1 week" and "3 weeks"), and a short name for headings.
   - `rules`: Pattern A and Pattern B's start and add, for Patterns and Missing.
   - `rate` (you can leave it out): how the relationship reads in Patterns, such as "$8 an hour".
5. For the line plot, copy Beakers instead and change its title, unit and words.
6. Save, then open the app and pick the new story from the small arrow beside **Story**. If the app shows a blank page, a comma or quote mark is probably missing: compare your copy with the one above it.

If you can, run `node --test tests/` afterward. It checks that every story has what it needs.

## Keyboard shortcuts

Press **?** in the app to see these on screen. The Help page lists them too.

| Key | What it does |
|---|---|
| Space | Plot, Next, Reveal or Check |
| 1 to 6 | Plot, Patterns, Solve, Find, Missing, Line plot |
| ← → | x down or up by one line |
| ↑ ↓ | y up or down by one line |
| P | Pause or play |
| H | Hide or show, in every mode |
| R | Random point, rules, data, or a new problem |
| S | Swap x and y (Plot) |
| L | The line through the points (Patterns, Find) |
| Z | Undo the newest point or X |
| T | Start or stop the timer (Solve) |
| J | Story on or off |
| G | Guides: keep or fade |
| C | Next point colors (Shift + C goes back) |
| D | Light or dark |
| M | Sound on or off |
| ? | Show or hide the shortcut sheet |
| Esc | Close a menu, the shortcut sheet or Settings |

Shortcuts do nothing while you are typing in a box, so typing never sets one off. In a number box, press **Enter** to use the number, then **Esc** to leave the box, and **Space** plots again. In Line plot's **Type data** box, **Enter** uses the values and leaves the box for you.

## Troubleshooting

- **Blank screen:** if you opened `index.html` by double-clicking, use the web address or a local server instead (see above). Otherwise, update your browser. Chrome, Edge, Safari and Firefox all work.
- **No sound:** check that the speaker button at the top right isn't muted (or press **M**). Click once anywhere on the page, because browsers block sound until you click. Then check the computer's volume.
- **The school network blocks `github.io`:** ask your tech team to allow your site's address, or run it from your laptop (see **Try it on your own computer**).
- **A walk or a reveal seems stuck:** it may be paused. Press **P**, or click the play button under the grid.
- **The grid goes below 0 when you don't want it to:** open Settings and set **Quadrants** to **First only**.
- **You changed a file but nothing changed:** wait two minutes, then reload without the saved copy: **Command + Option + R** in Safari, **Command + Shift + R** in Chrome or Edge on a Mac, **Ctrl + Shift + R** on Windows.
- **The page looks half-updated** (odd buttons, old looks): the browser kept some old files. Reload without the saved copy (the keys are just above). If that doesn't do it, open the app in a private window. To keep this from happening, upload `index.html` and `help.html` with every update, after running the stamp tool (see **What's where**).
- **Settings look wrong and you want to start fresh:** open Settings and click **Reset settings**.

## What's where

For anyone changing the app later:

```
index.html            the page: top bar, left controls, stage, right column, Settings
help.html             the Help page, with every keyboard shortcut
css/styles.css        every color, size and animation timing on the page
js/config.js          names, timings, grid sizes and colors (start here)
js/stories.js         the stories' words and numbers (add one here)
js/main.js            starts the app, switches modes, keyboard shortcuts, saved settings
js/stage.js           the grid: its scale, points, labels, guides, lines and steps
js/walk.js            the walk (over x, then up y) and the drop (two terms become a point)
js/anim.js            easing, timing and the clock that Pause stops
js/math.js            the grid math (points, patterns, Find's rules, Missing), with no drawing
js/fractions.js       the line plot math (stacks, totals, the fair share, reading typed data), with no drawing
js/ui.js              number boxes, cards and the working on the right
js/sound.js           every sound (made in code, no audio files)
js/modes/             one file per mode, plus shared.js for what several modes use
tests/                checks for math.js, fractions.js and stories.js (run: node --test tests/)
tools/stamp.mjs       gives every file a fresh version, so browsers never mix old and new
tools/check.mjs       the one check to run before an update (see below)
fonts/lexend/         the Lexend font
SPEC.md, PLAN.md      the full design and the build plan
LICENSES.md           the license for Lexend
```

**Before each update**, if you have [Node](https://nodejs.org) 22 or later and Chrome, run this in the `graph-builder` folder:

```bash
node tools/check.mjs
```

In about a minute it runs the tests, stamps every file with a fresh version, opens every mode in its own hidden copy of Chrome at three screen sizes, checks the answers, the layout and the animation times, and saves pictures in `checks/`. It ends with **Ready to push**, or a list of what to fix. If you only want the fresh version, `node tools/stamp.mjs` does just that.

The app loads nothing from other websites and sends nothing anywhere, so it keeps working on school networks that block other sites.
