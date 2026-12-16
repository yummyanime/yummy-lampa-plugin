const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// After the last released episode: a finished title without a rating asks
// for one, an ongoing title without a subscription offers new-episode
// notifications. Once per title, never over the player, signed-in only.
// Another dubbing with a later episode is offered once per episode, to anyone.

const storage = {};
const timers = [];
const context = {console: {log() {}, info() {}, warn() {}, error() {}}, Promise, Date, setTimeout: (fn) => timers.push(fn)};
context.window = context;
context.Lampa = {Storage: {get: (key, fallback) => (key in storage ? storage[key] : fallback), set: (key, value) => { storage[key] = value; }}, Noty: {show() {}}};
vm.createContext(context);
vm.runInContext(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('src/playback/ui-translation-badges.js', 'utf8'), context);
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
const alternativeEpisode = video(12, {video_id: 412});
const alternative = AfterWatch.alternativeFor({title: 'AniLibria'}, video(11), {
    videos: [video(11)],
    alternatives: [{title: 'AniBaza · CVH', group: {title: 'AniBaza'}, videos: [alternativeEpisode]}]
});
assert.strictEqual(alternative.video, alternativeEpisode, 'finds a later episode in another dubbing');
assert.strictEqual(AfterWatch.questionFor(ongoing, video(11), 12, true, alternative), 'alternative');
assert.strictEqual(AfterWatch.alternativeFor({title: 'AniLibria'}, video(11), {
    videos: [video(11)],
    alternatives: [{title: 'AniBaza', group: {title: 'AniBaza'}, videos: [video(13)]}]
}), null, 'an episode further on is not offered: it would skip episode 12');
const short = {title: 'Dream Cast', group: {title: 'Dream Cast'}, videos: [video(12)]};
const long = {title: 'AniBaza', group: {title: 'AniBaza'}, videos: [video(10), video(11), video(12)]};
const sameTeam = {title: 'АниЛибрия · Kodik', group: {title: 'АниЛибрия'}, videos: [video(12)]};
assert.strictEqual(AfterWatch.alternativeFor({title: 'AniLibria'}, video(11), {videos: [video(11)], alternatives: [short, long]}).entry, long,
    'the dubbing with more episodes before the first in the list');
assert.strictEqual(AfterWatch.alternativeFor({title: 'AniLibria'}, video(11), {videos: [video(11)], alternatives: [short, long, sameTeam]}).entry, sameTeam,
    'the same team on another player comes first');

const current = {title: 'AniDub', player: 'Kodik'};
const otherPlayer = {group: {title: 'AniDub Online', player: 'CVH'}, videos: [video(12)]};
const samePlayer = {group: {title: 'Dream Cast', player: 'Kodik'}, videos: [video(12)]};
const options = {videos: [video(11)], alternatives: [samePlayer, otherPlayer]};
const playerId = group => group.player;
assert.strictEqual(AfterWatch.alternativeFor(current, video(11), options).entry, otherPlayer);
assert.strictEqual(AfterWatch.alternativeFor(current, video(11), options, playerId).entry, samePlayer);
assert.strictEqual(AfterWatch.alternativeFor(current, video(11), {alternatives: [otherPlayer]}, playerId).entry, otherPlayer);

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

    const alternativeTitle = {yani_id: 5, title: 'Другая озвучка', yani_status: {alias: 'ongoing'}};
    const alternativeVideo = video(12, {video_id: 512});
    const alternativeContext = {
        videos: [video(11)],
        alternatives: [{title: 'AniBaza · CVH', group: {title: 'AniBaza'}, videos: [alternativeVideo], launch: (picked) => calls.push('watch:' + picked.video_id)}]
    };
    assert.strictEqual(prompts.episodeProgress(alternativeTitle, {title: 'AniLibria'}, video(11), 12, true, alternativeContext), 'alternative');
    flush();
    assert.strictEqual(shown.length, 3, 'a single alternative prompt replaces the generic subscription prompt');
    assert.strictEqual(shown[2].items[1].subscribe, true, 'waiting also offers a subscription');
    shown[2].onSelect(shown[2].items[0]);
    assert.strictEqual(calls[2], 'watch:512');

    assert.strictEqual(prompts.episodeProgress(alternativeTitle, {title: 'AniLibria'}, video(11), 12, true, alternativeContext), '', 'offered once per episode');
    const laterContext = {videos: [video(12)], alternatives: [{title: 'AniBaza · CVH', group: {}, videos: [video(13)], launch() {}}]};
    assert.strictEqual(prompts.episodeProgress(alternativeTitle, {title: 'AniLibria'}, video(12), 13, true, laterContext), 'alternative', 'offered again after the next episode');
    flush();
    assert.strictEqual(prompts.episodeProgress(alternativeTitle, {title: 'AniLibria'}, video(13), 13, true, {videos: [video(13)]}), 'subscribe', 'the offer does not use up the question of the title');
    flush();

    storage.yani_after_watch_prompts = false;
    assert.strictEqual(prompts.episodeProgress({yani_id: 3, yani_status: {alias: 'released'}}, null, video(1), 1, true), '', 'the setting turns it off');
    storage.yani_after_watch_prompts = true;
    const anonymous = AfterWatch.create({api, authorized: () => false, playerOpen: () => false, showSelect: (params) => shown.push(params)});
    assert.strictEqual(anonymous.episodeProgress({yani_id: 4, yani_status: {alias: 'released'}}, null, video(1), 1, true), '', 'signed-in viewers only');

    const guestTitle = {yani_id: 6, title: 'Гость', yani_status: {alias: 'ongoing'}};
    assert.strictEqual(anonymous.episodeProgress(guestTitle, {title: 'AniLibria'}, video(11), 12, true, alternativeContext), 'alternative', 'no account is needed to switch dubbing');
    flush();
    assert.ok(!shown[shown.length - 1].items.some((item) => item.subscribe), 'no subscription without an account');
    assert.strictEqual(prompts.episodeProgress({yani_id: 7, yani_status: {alias: 'ongoing'}}, {title: 'AniDub'}, video(11, {video_id: ''}), 12, true, alternativeContext), 'alternative');
    flush();
    assert.ok(!shown[shown.length - 1].items.some((item) => item.subscribe), 'no subscription for an episode without a YummyAnime id');

    const history = fs.readFileSync('src/playback/ui-playback-history.js', 'utf8');
    assert.match(history, /onEpisodeProgress\(context\.card, context\.group, video, aired, episodeFinished\(position, duration, video\.watched\), context\)/);
    assert.match(fs.readFileSync('src/ui.js', 'utf8'), /onEpisodeProgress: function \(card, group, video, aired, finished, context\) \{ return afterWatch\.episodeProgress/);
    assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /name: 'yani_after_watch_prompts', type: 'trigger', default: true/);
    assert.match(fs.readFileSync('build.js', 'utf8'), /src\/playback\/ui-after-watch\.js/);
    console.log('After-watch prompt checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
