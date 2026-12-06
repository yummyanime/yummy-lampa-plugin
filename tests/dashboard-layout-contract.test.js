const assert = require('assert');
const fs = require('fs');

const ui = fs.readFileSync('src/ui.js', 'utf8');
const homeScreen = fs.readFileSync('src/home/ui-home.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

['catalog', 'genres', 'search'].forEach((key) => {
    assert.match(homeScreen, new RegExp(`key: '${key}'[^\\n]+group: 'explore'`));
});
['schedule', 'new_translations'].forEach((key) => {
    assert.match(homeScreen, new RegExp(`key: '${key}'[^\\n]+group: 'episode_flow'`));
});
['continue_watching', 'user_lists', 'personal_feed'].forEach((key) => {
    assert.match(homeScreen, new RegExp(`key: '${key}'[^\\n]+group: 'library'`));
});
['account', 'notifications'].forEach((key) => {
    assert.match(homeScreen, new RegExp(`key: '${key}'[^\\n]+group: 'service'`));
});
assert.doesNotMatch(homeScreen, /\{key: 'status', title:/);
assert.match(homeScreen, /yani-home__service-hub[^']*selector/);

assert.doesNotMatch(homeScreen, /yani-home__intro/);
assert.match(homeScreen, /yani-home__panel--active/);
// Sections carry no decorative numbers (01-05); the state pill shows only partial/offline.
assert.doesNotMatch(homeScreen, /yani-home__panel-chapter/);
assert.match(homeScreen, /hover:enter click\.yaniHome/);
assert.match(homeScreen, /last && document\.documentElement\.contains\(last\)/);
assert.match(homeScreen, /function sectionKeys\(group\)/);
assert.match(homeScreen, /function focusSection\(group, preferredKey\)/);
assert.match(homeScreen, /function rememberHomeFocus\(element\)/);
assert.match(homeScreen, /rememberHomeFocus\(element\);/);
assert.match(homeScreen, /moveHomeVertical = function \(direction\)/);
assert.match(homeScreen, /Vertical movement follows the five semantic dashboard sections/);
assert.match(homeScreen, /if \(!moveHomeVertical\('up'\)\) Lampa\.Controller\.toggle\('head'\)/);
assert.match(homeScreen, /down: function \(\)[\s\S]{0,500}moveHomeVertical\('down'\)/);
assert.doesNotMatch(homeScreen, /function nearestHorizontal\(/);
assert.doesNotMatch(homeScreen, /down: function \(\)[\s\S]{0,500}movePageDown\(scroll\)/);
assert.match(css, /\.yani-home__panel--explore\s*\{[\s\S]{0,100}grid-column: span 12/);
assert.match(css, /\.yani-home__episode-flow\s*\{[\s\S]{0,180}grid-column: span 8/);
assert.match(css, /\.yani-home__panel--library\s*\{[\s\S]{0,100}grid-column: span 4/);
assert.match(css, /\.yani-home__profile-card\s*\{[\s\S]{0,160}grid-template-columns/);
assert.doesNotMatch(css, /yani-home__panel-chapter/);
assert.match(css, /\.yani-home__chapter-state \{[^}]*display: none/);
assert.match(css, /\.yani-home__chapter-state--partial,\s*\.yani-home__chapter-state--offline \{ display: flex; \}/);
// Blocks and tiles follow the site: #333 block with a 10px-like radius, #414141 tile,
// a plain white focused tile, the same in every section.
assert.match(css, /\.yani-home__panel \{[^}]*border-radius: \.6em;[^}]*background: #333;/);
assert.match(css, /\.yani-home__item \{[^}]*border-radius: \.5em;[^}]*background: #414141;/);
assert.match(css, /\.yani-home__item\.focus \{[^}]*background: #fff;/);
assert.doesNotMatch(css, /\.yani-home__panel--[a-z-]+ \.yani-home__item(\.focus|::before)/);
assert.doesNotMatch(css, /\.yani-home__item::before/);
// Tiles carry no drawn pictures, and icons are plain glyphs in the text colour.
assert.doesNotMatch(homeScreen, /Decoration\(|explore-art|tile-art/);
assert.doesNotMatch(css, /explore-art|tile-art/);
assert.match(css, /\.yani-home__icon \{[^}]*color: inherit;/);
assert.doesNotMatch(css, /\.yani-home__item--[a-z_]+ \.yani-home__icon \{ background/);

// Section headers follow the YummyAnime site: icon, uppercase title, coral line under it.
assert.match(homeScreen, /function sectionIcon\(group\)/);
assert.strictEqual((homeScreen.match(/<span class="yani-home__panel-icon" aria-hidden="true"><\/span>/g) || []).length, 3);
assert.match(css, /\.yani-home__panel-title, \.yani-home__episode-flow-title, \.yani-home__discover-title \{[^}]*text-transform: uppercase/);
assert.match(css, /\.yani-home__panel-head \{[^}]*border-bottom: \.28em solid #f66/);
assert.match(css, /\.yani-home__discover-head \{[^}]*border-bottom: \.28em solid #f66/);

console.log('dashboard layout contract checks passed');
