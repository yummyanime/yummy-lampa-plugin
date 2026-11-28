const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// The Android player reports back through Lampa's timeline handler. A normal
// end is exactly 100 / 0 / 0; Back near the end is an ordinary position. Each
// launch has a hash of its own, so a late result of an earlier launch changes
// nothing.

const context = {console: {log() {}, info() {}, warn() {}, error() {}}, Promise, Date, setTimeout, clearTimeout};
context.window = context;
context.Lampa = {Storage: {get: (key, fallback) => fallback}};
vm.createContext(context);
vm.runInContext(fs.readFileSync('src/playback/ui-playback-launch.js', 'utf8'), context);
const Launch = context.window.LampaYaniPlaybackLaunch;
assert.ok(Launch && Launch.create, 'the launch module is loaded');

const progress = [];
let watcherContext = null;
const deps = new Proxy({
    t: (key) => key,
    playbackWatcherApi: {context: () => watcherContext, setContext() {}, beginEpisodeSwitch() {}},
    updatePlaybackProgress: (ctx, position, duration, remote) => progress.push([ctx.selected.number, position, duration, remote])
}, {get: (target, name) => (name in target ? target[name] : function () { return null; })});
const launch = Launch.create(deps);

const result = launch.externalPlayerResult;
assert.deepStrictEqual(JSON.parse(JSON.stringify(result(100, 0, 0, 1420))), {position: 1420, duration: 1420, finished: true}, 'a natural end');
assert.strictEqual(result(100, 1415, 1420, 1420).finished, false, 'Back near the end is a position, not an end');
assert.strictEqual(result(37, 520, 1420, 1420).position, 520);
assert.strictEqual(result(0, 0, 0, 1420), null, 'zeros without the 100 say nothing');
assert.strictEqual(result(NaN, 1, 2, 0), null);
assert.strictEqual(result(100, 0, 0, 0).duration, 24 * 60, 'an unknown length still counts as finished');

const episodeOne = {card: {yani_id: 7}, selected: {number: '1', duration: 1420}};
const episodeTwo = {card: {yani_id: 7}, selected: {number: '2', duration: 1400}};
const first = launch.externalResultTimeline(episodeOne, {time: 300});
assert.strictEqual(first.time, 300, 'the start position goes to the player');
const second = launch.externalResultTimeline(episodeTwo, {time: 0});
assert.notStrictEqual(first.hash, second.hash, 'every launch has its own hash');

first.handler(100, 0, 0);
assert.strictEqual(progress.length, 0, 'a late result of an earlier launch is ignored');
second.handler(100, 0, 0);
assert.deepStrictEqual(progress[0], ['2', 1400, 1400, true], 'the current launch records its end');
second.handler(50, 700, 1400);
assert.strictEqual(progress.length, 1, 'one launch reports once');

const ext = fs.readFileSync('src/playback/ui-external-player.js', 'utf8');
assert.match(ext, /Lampa\.Timeline\.update\(\{hash: options\.timeline\.hash, time: options\.timeline\.time/, 'the start position is stored before the player opens');
assert.match(ext, /payload\.timeline = options\.timeline;/);
const launchSource = fs.readFileSync('src/playback/ui-playback-launch.js', 'utf8');
assert.match(launchSource, /timeline: externalResultTimeline\(playbackWatcherApi\.context\(\), current\)/);
assert.match(fs.readFileSync('src/ui.js', 'utf8'), /updatePlaybackProgress: function \(context, position, duration, remote\) \{ return updatePlaybackProgress\(context, position, duration, remote\); \},/);
console.log('External player result checks passed');
