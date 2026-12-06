const assert = require('assert');
const fs = require('fs');

const homeScreen = fs.readFileSync('src/home/ui-home.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

// The home screen has no showcase block on top: its three counters repeated the
// tile badges and its title followed focus. The counts live on the tiles.
assert.doesNotMatch(homeScreen, /intro|Intro/);
assert.doesNotMatch(css, /yani-home__intro/);
assert.match(homeScreen, /setCount\(homeButtons\.schedule, schedule\.today\)/);
assert.match(homeScreen, /setCount\(homeButtons\.continue_watching, personal\.continue_count\)/);
assert.match(homeScreen, /setPreview\(homeButtons\.schedule, schedule\.preview\.title/);
assert.match(homeScreen, /setPreview\(homeButtons\.new_translations, translation\.title/);

console.log('dashboard summary contract checks passed');
