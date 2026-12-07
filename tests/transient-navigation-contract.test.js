const assert = require('assert');
const fs = require('fs');

// The select/input helpers live in ui-dialogs.js; ui.js wires them.
const ui = fs.readFileSync('src/ui.js', 'utf8') + '\n' + fs.readFileSync('src/ui/ui-dialogs.js', 'utf8');
const trailers = fs.readFileSync('src/playback/ui-trailers.js', 'utf8');
const detail = fs.readFileSync('src/screens/ui-detail.js', 'utf8');
const menu = fs.readFileSync('src/playback/ui-playback-menu.js', 'utf8');
const comments = fs.readFileSync('src/screens/ui-comments.js', 'utf8');
const sources = ui + '\n' + comments + '\n' + trailers + '\n' + detail + '\n' + menu;

assert.match(ui, /function transientNavigationSnapshot\(\)[\s\S]{0,500}LampaYaniNavigation\.captureSnapshot\(\)[\s\S]{0,200}currentControllerName\(\) \|\| 'content'/);
assert.match(ui, /function restoreTransientInteraction\(snapshot\)[\s\S]{0,500}LampaYaniNavigation\.restoreSnapshot\(snapshot\)/);
assert.match(ui, /function showYummySelect\(params, snapshot\)[\s\S]{0,1200}restoreAfterClose\(\)/);
assert.match(ui, /function showYummySelect\(params, snapshot\)[\s\S]{0,1600}params\.onSelect = function \(item\)[\s\S]{0,500}restoreAfterClose\(\)/);
assert.match(menu, /params\.yaniRestore = false/);
assert.match(ui, /function openGenres\(\)[\s\S]{0,250}component: 'yani_genres'/);
assert.match(ui, /function showYummyInput\(params, callback\)[\s\S]{0,1500}restoreTransientInteraction\(navigation\)/);

const directSelectCalls = ui.match(/Lampa\.Select\.show\(/g) || [];
assert.strictEqual(directSelectCalls.length, 1, 'temporary lists must go through showYummySelect');

[
    'showYummyActions',
    'openUserReviews',
    'loadDetailCollections',
    'legacyOpenTrailers',
    'renderCommentList'
].forEach((name) => {
    const start = sources.indexOf('function ' + name);
    assert.ok(start >= 0, name + ' must exist');
    assert.ok(sources.slice(start, start + 7000).includes('showYummySelect('), name + ' must use restorable Select');
});

console.log('transient navigation contract checks passed');
