const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const source = fs.readFileSync('src/playback/ui-playback-browser.js', 'utf8');
const menu = fs.readFileSync('src/playback/ui-playback-menu.js', 'utf8');
const build = fs.readFileSync('build.js', 'utf8');
const ui = fs.readFileSync('src/ui.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

assert.match(build, /src\/playback\/ui-playback-browser\.js/);
assert.match(ui, /LampaYaniPlaybackBrowser\.create\(\{t: t\}\)/);
assert.match(ui, /Lampa\.Component\.add\('yani_playback_browser', playbackBrowser\.Component\)/);
assert.ok(menu.indexOf('openPlaybackBrowser({') < menu.indexOf('showPlaybackSelect({\n                    title: t(\'choose_voice\')'),
    'the single-screen browser must run before the legacy voice picker');
assert.match(menu, /voice\.sourceId = sourceId/);
assert.match(menu, /voice\.kind = window\.LampaYaniUiUtils/);
assert.match(menu, /voice\.episodes = browserEpisodes\(voice\.group\)/);
assert.match(css, /\.yani-playback-browser__sources/);
assert.match(css, /\.yani-playback-browser__translations/);
assert.match(css, /\.yani-playback-browser__episodes/);
assert.match(css, /\.yani-playback-browser__episode-progress/);

const pushed = [];
const context = {
    window: null,
    Lampa: {
        Activity: {push: function (activity) { pushed.push(activity); }},
        Component: {}
    },
    console: console,
    Number: Number,
    String: String,
    Boolean: Boolean,
    Math: Math,
    Date: Date,
    Object: Object,
    Array: Array,
    encodeURIComponent: encodeURIComponent
};
context.window = context;
vm.runInNewContext(source, context);
const browser = context.LampaYaniPlaybackBrowser.create({t: function (key) { return key; }});

assert.strictEqual(browser.episodeProgress({watched: {end_time: 300}, duration: 1200}, null).percent, 25);
assert.strictEqual(browser.episodeProgress({watched: {completed: true}}, null).percent, 100);
assert.strictEqual(browser.episodeProgress({number: 4, watched: {end_time: 30}, duration: 1000}, {number: 4, time: 500, duration: 1000}).percent, 50);

assert.strictEqual(browser.open({card: {yani_id: 42, title: 'Test'}, voices: []}), true);
assert.strictEqual(pushed.length, 1);
assert.strictEqual(pushed[0].component, 'yani_playback_browser');
assert.strictEqual(pushed[0].playbackBrowser.card.yani_id, 42);

console.log('playback browser contract tests passed');
