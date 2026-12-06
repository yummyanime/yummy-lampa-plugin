const assert = require('assert');
const fs = require('fs');

const ui = fs.readFileSync('src/ui.js', 'utf8');
const homeScreen = fs.readFileSync('src/home/ui-home.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

assert.match(homeScreen, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)/);
assert.match(homeScreen, /var lightHome = reducedMotion \|\| Boolean\(window\.LampaYaniUiUtils/);
assert.match(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), /info\.deviceMemory\) <= 2[\s\S]*info\.hardwareConcurrency\) <= 2/, 'weak devices are still detected');
assert.match(homeScreen, /yani-home--reduced-motion/);
assert.match(homeScreen, /yani-home--motion/);
assert.match(css, /@keyframes yani-home-reveal/);
// No decorative background layer: waves, glows and pulses were removed.
assert.doesNotMatch(homeScreen, /yani-home__(waves|wave--|ambient|pulse--)/);
assert.doesNotMatch(css, /@keyframes yani-home-(wave-draw|pulse) /);
assert.doesNotMatch(homeScreen, /yani-home__(intro-orbit|discover-mark)/);
assert.ok(homeScreen.indexOf("key: 'user_lists'") < homeScreen.indexOf("key: 'top_rated'"), 'My Lists must be dashboard item 6');
assert.ok(homeScreen.indexOf("key: 'account'") < homeScreen.indexOf("key: 'notifications'"), 'Account must lead the combined profile card');
assert.doesNotMatch(homeScreen, /\{key: 'status', title:/);
assert.match(homeScreen, /key: 'notifications'.*authorized: true/);
assert.doesNotMatch(css, /\.yani-home__item(\.focus)?::before/);
assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);

console.log('home motion contract checks passed');
