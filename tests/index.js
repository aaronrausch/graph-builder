// Lets `node --test tests/` work on every Node version.
// Node 20 searches the folder for *.test.js files itself. Node 22 and later
// run the folder as a module instead, which loads this file and the tests below.
import './math.test.js';
import './fractions.test.js';
import './stories.test.js';
