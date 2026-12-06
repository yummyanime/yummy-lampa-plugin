const assert = require('assert');
const fs = require('fs');

const homeScreen = fs.readFileSync('src/home/ui-home.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

// Focus keeps the active section on the root (used for the active panel);
// there is no context header above the sections any more.
assert.match(homeScreen, /var syncSectionFromFocus = function \(\) \{\};/);
assert.match(homeScreen, /class="yani-home" data-yani-section="explore"/);
assert.match(homeScreen, /syncSectionFromFocus = function \(button\) \{\s*if \(!button \|\| !button\.length\) return;\s*setActiveSection\(String\(button\.data\('yani-home-group'\) \|\| 'explore'\)\);\s*\};/);
assert.match(homeScreen, /syncSectionFromFocus\(\$\(target\)\)/);
assert.match(homeScreen, /html\.attr\('data-yani-section', activeGroup\)/);
assert.doesNotMatch(homeScreen, /yani-home-(title|poster|insight-title|insight-meta)'/);
assert.match(css, /\.yani-home\[data-yani-section="library"\] \.yani-home__panel--active/);
assert.doesNotMatch(css, /data-yani-context=/);

console.log('dashboard context header contract checks passed');
