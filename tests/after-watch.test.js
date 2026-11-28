const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// After the last released episode: a finished title without a rating asks
// for one, an ongoing title without a subscription offers new-episode
// notifications. Once per title, never over the player, signed-in only.

const storage = {};
const timers = [];
const context = {console: {log() {}, info() {}, warn() {}, error() {}}, Promise, Date, setTimeout: (fn) => timers.push(fn)};
context.window = context;
context.Lampa = {Storage: {get: (key, fallback) => (key in storage ? storage[key] : fallback), set: (key, value) => { storage[key] = value; }}, Noty: {show() {}}};
vm.createContext(context);
vm.runInContext(fs.readFileSync('src/core/episode.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('src/playback/ui-after-watch.js', 'utf8'), context);
const AfterWatch = context.LampaYaniAfterWatch;
const flush = () => { while (timers.length) timers.shift()(); };

const finishedTitle = {yani_id: 1, title: 'Фрирен', yani_status: {alias: 'released'}};
const ongoing = {yani_id: 2, title: 'Онгоинг', yani_status: {alias: 'ongoing'}};
const video = (number, extra) => Object.assign({video_id: 100 + number, number: String(number)}, extra || {});

assert.strictEqual(AfterWatch.questionFor(finishedTitle, video(28), 28, true), 'rate');
assert.strictEqual(AfterWatch.questionFor(finishedTitle, video(27), 28, true), '', 'not the last episode');
assert.strictEqual(AfterWatch.questionFor(finishedTitle, video(28), 28, false), '', 'not finished yet');
assert.strictEqual(AfterWatch.questionFor(Object.assign({yani_user_rating: 8}, finishedTitle), video(28), 28, true), '', 'already rated');
assert.strictEqual(AfterWatch.questionFor(finishedTitle, video(28), 0, true), '', 'unknown episode count asks nothing');
assert.strictEqual(AfterWatch.questionFor(ongoing, video(10), 10, true), 'subscribe');
assert.strictEqual(AfterWatch.questionFor(ongoing, video(10, {subscribed: true}), 10, true), '', 'already subscribed');
assert.strictEqual(AfterWatch.questionFor(ongoing, video(10, {video_id: ''}), 10, true), '', 'no video id, nothing to subscribe to');

(async () => {
    const shown = [];
    const calls = [];
    let playerOpen = true;
    let destroyListener = null;
    context.Lampa.Player = {listener: {follow: (name, fn) => { if (name === 'destroy') destroyListener = fn; }}};
    const api = {
        rate: (id, value) => { calls.push('rate:' + id + ':' + value); return Promise.resolve(); },
        subscribeVideo: (id) => { calls.push('subscribe:' + id); return Promise.resolve(); }
    };
    const prompts = AfterWatch.create({api, t: (key) => key, authorized: () => true, playerOpen: () => playerOpen, showSelect: (params) => shown.push(params)});

    assert.strictEqual(prompts.episodeProgress(finishedTitle, {title: 'AniDub'}, video(28), 28, true), 'rate');
    flush();
    assert.strictEqual(shown.length, 0, 'nothing is shown while the player is open');
    playerOpen = false;
    destroyListener();
    flush();
    assert.strictEqual(shown.length, 1, 'the question appears once the player closes');
    assert.strictEqual(shown[0].items.length, 11, 'ten marks and "not now"');
    shown[0].onSelect(shown[0].items[1]);
    await Promise.resolve();
    assert.strictEqual(calls.join(','), 'rate:1:9');

    assert.strictEqual(prompts.episodeProgress(finishedTitle, null, video(28), 28, true), '', 'asked once per title');

    assert.strictEqual(prompts.episodeProgress(ongoing, {title: 'AniLibria'}, video(10), 10, true), 'subscribe');
    flush();
    assert.strictEqual(shown.length, 2);
    shown[1].onSelect(shown[1].items[0]);
    await Promise.resolve();
    assert.strictEqual(calls[1], 'subscribe:110');

    storage.yani_after_watch_prompts = false;
    assert.strictEqual(prompts.episodeProgress({yani_id: 3, yani_status: {alias: 'released'}}, null, video(1), 1, true), '', 'the setting turns it off');
    storage.yani_after_watch_prompts = true;
    const anonymous = AfterWatch.create({api, authorized: () => false, playerOpen: () => false, showSelect: (params) => shown.push(params)});
    assert.strictEqual(anonymous.episodeProgress({yani_id: 4, yani_status: {alias: 'released'}}, null, video(1), 1, true), '', 'signed-in viewers only');

    const history = fs.readFileSync('src/playback/ui-playback-history.js', 'utf8');
    assert.match(history, /onEpisodeProgress\(context\.card, context\.group, video, aired, episodeFinished\(position, duration, video\.watched\)\)/);
    assert.match(fs.readFileSync('src/ui.js', 'utf8'), /onEpisodeProgress: function \(card, group, video, aired, finished\) \{ return afterWatch\.episodeProgress/);
    assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /name: 'yani_after_watch_prompts', type: 'trigger', default: true/);
    assert.match(fs.readFileSync('build.js', 'utf8'), /src\/playback\/ui-after-watch\.js/);
    console.log('After-watch prompt checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
