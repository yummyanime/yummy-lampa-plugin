const assert = require('assert');
const fs = require('fs');

// The select/input helpers live in ui-dialogs.js; ui.js wires them.
const ui = fs.readFileSync('src/ui.js', 'utf8') + '\n' + fs.readFileSync('src/ui/ui-dialogs.js', 'utf8');
const homeScreen = fs.readFileSync('src/home/ui-home.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

// The home screen has no side rail of section dots any more; Up/Down still
// move between the five dashboard sections in order.
assert.doesNotMatch(homeScreen, /section-rail|sectionRail|isRailFocus|railCollection|focusSectionRail|yaniHomeRail/);
assert.doesNotMatch(css, /section-rail/);
assert.match(homeScreen, /button\.data\('yani-home-group', item\.group \|\| 'explore'\)/);
assert.match(homeScreen, /function setActiveSection\(group\)/);
assert.match(homeScreen, /setActiveSection\(String\(button\.data\('yani-home-group'\)/);
assert.match(homeScreen, /\{key: 'explore', title: t\('dashboard_browse'\)\}/);
assert.match(homeScreen, /\{key: 'service', title: t\('dashboard_service'\)\}/);
assert.match(homeScreen, /var homeCollection = function \(\) \{ return scroll\.render\(\); \};/);
assert.match(homeScreen, /homeCollection = function \(\) \{\s*return scroll\.render\(\);/);
assert.doesNotMatch(homeScreen, /function homeCollection\(\)/);
assert.match(homeScreen, /moveHomeVertical = function \(direction\) \{\s*if \(!last\) return false;/);
assert.match(homeScreen, /if \(!moveHomeVertical\('up'\)\) Lampa\.Controller\.toggle\('head'\)/);
assert.match(homeScreen, /if \(Navigator\.canmove\('left'\)\) Navigator\.move\('left'\);\s*else Lampa\.Controller\.toggle\('menu'\)/);
assert.match(homeScreen, /noteHomeNavigation\(\);\s*if \(Navigator\.canmove\('right'\)\) Navigator\.move\('right'\);\s*\}/);
assert.match(ui, /Lampa\.Controller\.collectionSet\(collection\)/);

console.log('dashboard section navigation contract checks passed');
