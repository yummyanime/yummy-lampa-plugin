const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const source = fs.readFileSync('src/playback/ui-playback-menu.js', 'utf8');
const ui = fs.readFileSync('src/ui.js', 'utf8');
const settingsSource = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
const build = fs.readFileSync('build.js', 'utf8');

assert.match(build, /src\/playback\/ui-playback-menu\.js/);
assert.match(ui, /LampaYaniPlaybackMenu\.create/);
assert.match(ui, /var openVideos = playbackMenu\.openVideos/);
assert.match(ui, /var showPlaybackSelect = playbackMenu\.showPlaybackSelect/);
assert.match(ui, /var beginPlaybackNavigation = playbackMenu\.beginPlaybackNavigation/);
assert.doesNotMatch(ui, /function openVideos\(/);
assert.doesNotMatch(ui, /function showPlaybackSelect\(/);
assert.doesNotMatch(ui, /function beginPlaybackNavigation\(/);
assert.doesNotMatch(ui, /function showYummyActions\(/);
assert.doesNotMatch(ui, /function chooseEpisode\(/);
assert.match(source, /function showPlaybackSelect\(params\)/);
assert.match(source, /function openVideos\(card, resume\)/);
assert.match(source, /function chooseEpisode\(card, group, allVideos, alternatives\)/);
assert.match(source, /androidExternalPlayerAvailable/);
assert.doesNotMatch(source, /internalPlayerAvailable|canInternal/,
    'the playback picker must keep the internal option available for CVH');
assert.match(source, /Tizen \/ browsers/);
assert.match(ui, /androidExternalPlayerAvailable: function \(\) \{ return externalPlayerAvailable\(\); \}/);
assert.match(source, /t\(webOsPlayer \? 'watch_webos_player' : 'watch_external_player'\)/, 'webOS must name its own player');
assert.match(ui, /registerAndroidDirectVideoTube\(\);/);
assert.match(ui, /function isAndroidPlatform\(\)/);
assert.match(ui, /if \(!externalPlayerAvailable\(\)\) return 'internal'/);
assert.match(settingsSource, /yani_playback_target_locked/);
assert.match(settingsSource, /external: t\(webOsTarget \? 'playback_target_webos' : 'playback_target_external'\)/);
assert.match(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), /function isAndroidPlatform\(\)/);

const context = {
    window: {
        Lampa: {
            Select: {show: function () {}},
            Controller: {
                toggle: function () {},
                collectionSet: function () {},
                collectionFocus: function () {}
            },
            Noty: {show: function () {}},
            Loading: {start: function () {}, stop: function () {}}
        },
        LampaYaniUiUtils: {
            videoData: function (video) { return video && video.data || {}; },
            normalizeVideoUrl: function (url) { return url || ''; },
            videoHost: function () { return ''; },
            yummyTvDetailsUrl: function () { return ''; },
            isEpisodeFinished: function (position, duration, flags) {
                return Boolean(flags && flags.finished) || Number(duration) > 0 && Number(position) / Number(duration) >= 0.9;
            }
        },
        LampaYaniEpisode: {
            valueOf: function (video) { return video && video.number; },
            number: function (value) { return Number(value); }
        },
        LampaYaniApi: {},
        LampaYaniAuth: {token: function () { return ''; }}
    },
    document: {
        querySelector: function () { return null; },
        documentElement: {contains: function () { return false; }}
    },
    $: function () {
        return {length: 0, closest: function () { return {length: 0}; }};
    },
    setTimeout: function (fn) { fn(); },
    console: console,
    Object: Object,
    Array: Array,
    String: String,
    Number: Number,
    Boolean: Boolean,
    Math: Math,
    Date: Date,
    Promise: Promise,
    isFinite: isFinite,
    parseFloat: parseFloat
};
context.window.LampaYani = {};
context.Lampa = context.window.Lampa;
const stubs = context.window.LampaYaniUiUtils;
vm.runInNewContext(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('src/playback/ui-translation-badges.js', 'utf8'), context);
context.LampaYaniUiUtils = Object.assign(context.window.LampaYaniUiUtils, stubs);
context.LampaYaniEpisode = context.window.LampaYaniEpisode;
vm.runInNewContext(source, context);

let shown;
const api = context.window.LampaYaniPlaybackMenu.create({
    t: function (key) { return key; },
    showYummySelect: function (params) { shown = params; return true; },
    currentControllerName: function () { return 'content'; }
});

assert.strictEqual(api.playerKey({player: 'Kodik'}), 'kodik');
assert.strictEqual(api.videoSourceUrl({iframe_url: 'https://example/a.m3u8'}), 'https://example/a.m3u8');
var episodes = [];
for (var episode = 1; episode <= 12; episode++) {
    episodes.push({
        number: String(episode),
        video_id: 'episode-' + episode,
        iframe_url: 'https://cdn.example/' + episode,
        quality: episode % 3 === 0 ? '1080p' : episode % 2 === 0 ? '720p' : '360p',
        data: {dubbing: 'Studio', player: 'CVH', player_id: 'cvh'}
    });
}
var grouped = api.groupVideos(episodes);
assert.strictEqual(Object.keys(grouped).length, 1, 'quality changes must not split one dubbing/source into multiple groups');
assert.strictEqual(grouped[Object.keys(grouped)[0]].videos.length, 12, 'all episodes must stay in the selected dubbing/source group');
assert.strictEqual(grouped[Object.keys(grouped)[0]].episodeCount, 12, 'voice metadata must expose the unique episode count');
assert.strictEqual(grouped[Object.keys(grouped)[0]].latestEpisode, '12', 'voice metadata must expose the latest episode for its own source');
var unevenSources = api.groupVideos([
    {number: '12', iframe_url: 'https://kodik.example/12', date: 120, data: {dubbing: 'Studio', player: 'Kodik', player_id: 'kodik'}},
    {number: '11', iframe_url: 'https://cvh.example/11', date: 110, data: {dubbing: 'Studio', player: 'CVH', player_id: 'cvh'}}
]);
assert.strictEqual(Object.keys(unevenSources).length, 2, 'the same dubbing on different sources must remain separate');
assert.strictEqual(unevenSources['voice|studio|kodik'].latestEpisode, '12', 'Kodik must report only its own latest episode');
assert.strictEqual(unevenSources['voice|studio|cvh'].latestEpisode, '11', 'CVH must not inherit the latest episode from Kodik');
const team = context.LampaYaniUiUtils.translationKey;
const badgeSource = fs.readFileSync('src/playback/ui-translation-badges.js', 'utf8');
const catalog = {window: {}};
vm.runInNewContext(badgeSource.replace('var entries = [', 'var entries = window.teams = ['), catalog);
assert.ok(catalog.window.teams.length);
for (const entry of catalog.window.teams) {
    for (const alias of entry.aliases) {
        assert.strictEqual(team(alias), 'voice|' + entry.id, alias);
        assert.strictEqual(team('Субтитры ' + alias), 'subtitles|' + entry.id, alias);
    }
}
assert.strictEqual(team('Озвучка: Ani-DUB'), team('АниДаб'));
assert.strictEqual(team('Студийная Банда'), team('StudioBand'));
assert.strictEqual(team('Дубляж ReAnimedia'), team('ReAnimedia (Dub)'));
assert.strictEqual(team('Субтитри JAM'), team('JAM.Subtitles'));
assert.notStrictEqual(team('Дубляж ReAnimedia'), team('Озвучка ReAnimedia'));
assert.strictEqual(team('AniDUB'), team('AniDUB Online'));
assert.notStrictEqual(team('StudioBand'), team('StudioBand Junior'));
const aniDubGroups = api.groupVideos(['AniDub', 'AniDub Online', 'АниДаб'].map((dubbing, index) => ({
    number: String(index + 1), iframe_url: 'https://kodik.example/' + index, data: {dubbing, player: 'Kodik'}
})));
assert.strictEqual(Object.keys(aniDubGroups).length, 1);
assert.strictEqual(Object.values(aniDubGroups)[0].episodeCount, 3);
assert.notStrictEqual(team('AniStar'), team('AniStar & DEEP'));
assert.notStrictEqual(team('JAM'), team('JAM.Subtitles'));
var jamAliases = api.groupVideos([
    {number: '1', iframe_url: 'https://kodik.example/1', data: {dubbing: 'JAM', player: 'Kodik', player_id: 'kodik'}},
    {number: '2', iframe_url: 'https://kodik.example/2', data: {dubbing: 'Озвучка JAM CLUB', player: 'Kodik', player_id: 'kodik'}}
]);
assert.strictEqual(Object.keys(jamAliases).length, 1, 'JAM and JAM CLUB from one source must be one dubbing');
assert.strictEqual(jamAliases['voice|jam-club|kodik'].episodeCount, 2, 'the JAM alias group must retain every episode');
var jamBoundaries = api.groupVideos([
    {number: '1', iframe_url: 'https://kodik.example/1', data: {dubbing: 'JAM', player: 'Kodik', player_id: 'kodik'}},
    {number: '1', iframe_url: 'https://cvh.example/1', data: {dubbing: 'JAM CLUB', player: 'CVH', player_id: 'cvh'}},
    {number: '1', iframe_url: 'https://kodik.example/sub-1', data: {dubbing: 'Субтитры JAM CLUB', player: 'Kodik', player_id: 'kodik'}}
]);
assert.strictEqual(Object.keys(jamBoundaries).length, 3, 'JAM aliases must not merge different sources or subtitles');
assert.match(source, /function applySavedPlaybackPosition\(card, video\)/);
assert.match(source, /Episode\.same\(Episode\.valueOf\(video\), playback && playback\.number\)/,
    'switching a voice or source must only carry progress to the same episode');
assert.strictEqual(api.playbackReturnState.active, false);
api.beginPlaybackNavigation();
assert.strictEqual(api.playbackReturnState.active, true);
assert.ok(api.playbackReturnState.session > 0);
api.setPlaybackBrowserReturn({element: {}, collection: {}, latestEpisode: 12});
assert.strictEqual(api.playbackReturnState.browser, true);
assert.strictEqual(api.finishPlaybackBrowserReturn({selected: {number: 11, duration: 100, watched: {end_time: 100}}}), false,
    'a finished episode before the latest one must return to the browser');
assert.strictEqual(api.finishPlaybackBrowserReturn({selected: {number: 12, duration: 100, watched: {end_time: 50}}}), false,
    'an unfinished latest episode must return to the browser');
assert.strictEqual(api.finishPlaybackBrowserReturn({selected: {number: 12, duration: 100, watched: {end_time: 100}}}), true,
    'a finished latest episode must return to the title');
assert.strictEqual(api.playbackReturnState.browser, false);
api.clearPlaybackReturn();
assert.strictEqual(api.playbackReturnState.active, false);

api.beginPlaybackNavigation();
var firstSession = api.playbackReturnState.session;
var selected = false;
api.showPlaybackSelect({
    title: 'choose',
    items: [{title: 'one'}],
    onSelect: function () { selected = true; }
});
shown.onSelect({title: 'one'});
shown.onBack();
assert.strictEqual(selected, true);
assert.strictEqual(api.playbackReturnState.active, true);
assert.strictEqual(api.playbackReturnState.session, firstSession);

console.log('playback menu module contract checks passed');
