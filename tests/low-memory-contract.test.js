const assert = require('assert');
const fs = require('fs');

const media = fs.readFileSync('src/cards/ui-media.js', 'utf8');
const ui = fs.readFileSync('src/ui.js', 'utf8');
const card = fs.readFileSync('src/cards/ui-standard-card.js', 'utf8');
const api = fs.readFileSync('src/core/api.js', 'utf8');
const build = fs.readFileSync('build.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

assert.doesNotMatch(media, /new Image\s*\(/, 'catalog cards must not decode a duplicate hidden poster');
assert.match(media, /var maxActive = 2;/, 'fallback poster requests must be concurrency-limited');
assert.match(media, /return values\.slice\(0, 2\);/, 'fallback poster aliases must be bounded');
assert.match(media, /loading', lowMemory \? 'lazy' : 'eager'/, 'low-memory devices keep lazy posters; TVs decode them eagerly');
assert.match(media, /attr\('decoding', 'async'\)/, 'poster decoding must stay outside the remote-input path');
assert.match(media, /CSS\.supports\('content-visibility', 'auto'\)/, 'lazy card rendering must be feature-detected for older TV WebViews');
assert.match(media, /render\.addClass\('yani-card--lazy-render'\)/, 'supported clients must mark cards for native off-screen rendering');
assert.match(css, /\.yani-card--lazy-render \.card__view\s*\{[\s\S]{0,180}content-visibility:\s*auto/,
    'off-screen poster subtrees must skip rendering without removing cards from Navigator');
assert.match(css, /contain-intrinsic-size: auto 0px;/, 'posters not drawn yet must be as high as drawn ones, or scrolling overshoots');
assert.match(css, /\.yani-card--lazy-render\.focus \.card__view[\s\S]{0,180}content-visibility:\s*visible/,
    'a focused card must render immediately');
assert.match(media, /Lampa\.Listener\.follow\('activity', function \(event\) \{\s*if \(event && event\.type === 'start'\) setTimeout\(refreshLazyRender, 0\);/,
    'coming back to a screen sets the lazy-render class again, so visible posters are drawn without moving focus');
const catalogControls = fs.readFileSync('src/screens/ui-catalog-controls.js', 'utf8');
const navigationScope = fs.readFileSync('src/ui/ui-navigation.js', 'utf8');
assert.match(catalogControls, /cardFocusHost\.addEventListener\('hover:focus', onCardFocus, true\)/,
    'Lampa\'s hover:focus does not bubble: the catalog must listen in the capture phase to remember the opened card');
assert.match(catalogControls, /function onCardFocus\(event\)[\s\S]*?lastCatalogCard = card;\s*comp\.last = card;/);
assert.match(navigationScope, /captureHost\.addEventListener\('hover:focus', onCapturedFocus, true\)/,
    'focus scopes remember cards Lampa focuses itself');
assert.match(media, /function refreshLazyRender\(\)[\s\S]*?cards\.removeClass\('yani-card--lazy-render'\);[\s\S]*?cards\.addClass\('yani-card--lazy-render'\)/);
assert.match(media, /apply\(card && \(card\.poster \|\| card\.img\)/, 'catalog cards must force the plugin poster over Lampa\'s copy');
assert.match(api, /var pendingRequests = \{\};/, 'identical in-flight API requests must be deduplicated');
assert.match(card, /queries\.slice\(0, 2\)/, 'native Lampa matching must use a bounded title set');
assert.doesNotMatch(card, /return !source && !Array\.isArray\(ids\);/, 'missing metadata must not classify every title as anime');
assert.doesNotMatch(build, /src\/ui-detail-sections\.js/, 'unused duplicate detail sections must stay out of the bundle');
const rootLoader = fs.readFileSync('index.js', 'utf8');
assert.doesNotMatch(rootLoader, /src\//, 'the root loader must not fetch sources, which are not published');
assert.match(rootLoader, /tag\.src = base \+ 'stable\/index\.js';/, 'the root loader must load the production build');
assert.match(rootLoader, /window\.plugin_yummy_anime_loader/, 'the root loader must not use the flag that stops the build from starting');
assert.doesNotMatch(rootLoader, /plugin_yummy_anime_ready = true/);
assert.doesNotMatch(ui, /function Legacy[A-Z]/, 'dead legacy screen implementations must stay out of the main UI bundle');
['formatStatusDate', 'formatScheduleDay', 'formatScheduleTime', 'formatScheduleDateTime', 'formatEpisode'].forEach((name) => {
    assert.doesNotMatch(ui, new RegExp(`function ${name}\\(`), `${name} belongs to the extracted screen module`);
});
assert.doesNotMatch(css, /\.view--yummyanime__icon svg\s*\{\s*display:\s*none/, 'YummyAnime button logo must remain visible');
assert.match(css, /min-width: 3\.72em/, 'YummyAnime Lampa button must be 20% wider than the previous square');
assert.doesNotMatch(css, /\.full-start__buttons[\s\S]{0,500}min-height:\s*0\s*!important/, 'YummyAnime button must retain Lampa native height');
assert.doesNotMatch(css, /\.full-start__buttons[\s\S]{0,500}padding:\s*0\s+0\.72em/, 'YummyAnime button must retain Lampa native vertical padding');
assert.match(css, /\.full-start__rate \.yani-full-rating-label/, 'native Lampa rating must render YA as brand-colored text');

console.log('low-memory contract tests passed');
