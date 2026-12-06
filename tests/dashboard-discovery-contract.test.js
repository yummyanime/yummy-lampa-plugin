const assert = require('assert');
const fs = require('fs');

const ui = fs.readFileSync('src/ui.js', 'utf8');
const homeScreen = fs.readFileSync('src/home/ui-home.js', 'utf8');
const settingsSource = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

['new_releases', 'top_rated', 'collections'].forEach((key) => {
    assert.match(homeScreen, new RegExp(`key: '${key}'[^\\n]+group: 'discover'`));
    assert.match(settingsSource, new RegExp(`\\['${key}', '${key}'\\]`), `${key} must keep an independent visibility setting`);
});
assert.match(homeScreen, /key: 'personal_feed'[^\n]+group: 'library'/);
assert.match(settingsSource, /\['personal_feed', 'personal_feed'\]/);
assert.match(homeScreen, /item\.group === 'discover'/);
assert.match(homeScreen, /yani-home__discover-title/);
assert.match(homeScreen, /\.text\(t\('discover'\)\)/);
assert.match(homeScreen, /discoverItems\.append\(button\)/);
assert.doesNotMatch(homeScreen, /yani-home__discover-preview|renderDiscoveryPreviews/);
assert.doesNotMatch(css, /yani-home__discover-preview/);
assert.match(css, /\.yani-home__discover\s*\{[\s\S]{0,200}grid-column: span 12/);
// The tiles share the whole width whatever their number (three today, not a fixed four).
assert.match(css, /\.yani-home__discover-items\s*\{[\s\S]{0,260}grid-auto-flow: column;[\s\S]{0,60}grid-auto-columns: minmax\(0, 1fr\)/);
assert.match(css, /@media \(max-width: 700px\)[\s\S]{0,1800}\.yani-home__discover-items \{ grid-auto-flow: row; grid-template-columns: repeat\(2/);

console.log('dashboard discovery contract checks passed');
