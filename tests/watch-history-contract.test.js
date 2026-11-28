const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const api = fs.readFileSync('src/core/api.js', 'utf8');
const ui = fs.readFileSync('src/ui.js', 'utf8');
const homeScreen = fs.readFileSync('src/home/ui-home.js', 'utf8');
const model = fs.readFileSync('src/cards/ui-card-model.js', 'utf8');
const historySource = fs.readFileSync('src/playback/ui-playback-history.js', 'utf8');
const menuSource = fs.readFileSync('src/playback/ui-playback-menu.js', 'utf8');
const sectionsSource = fs.readFileSync('src/home/ui-home-sections.js', 'utf8');
const capturedWarnings = [];
const context = {
    window: {},
    console: {
        log() {},
        info() {},
        warn: (...args) => capturedWarnings.push(args.join(' ')),
        error() {}
    }
};

vm.runInNewContext(fs.readFileSync('src/core/episode.js', 'utf8'), context);
vm.runInNewContext(sectionsSource, context);
const history = context.window.LampaYaniHomeSections;
const lastWatchTokens = history.lastWatchTokens({
    42: {video_id: 4207, time: 91.8, updated_at: 1700000000000},
    43: {video_id: 4302, time: 10, updated_at: 1700000100000}
}, 8);
assert.deepStrictEqual(Array.from(lastWatchTokens), ['4302:10:1700000100', '4207:91:1700000000']);

assert.match(api, /lastWatches: function \(watches, control\)/);
assert.match(api, /\/video\/last-watches/);
assert.match(api, /watchHistory: function \(limit, offset, control\)/);
assert.match(api, /\/video\/watch-history\?limit=/);
assert.match(api, /auth: true,[\s\S]{0,40}cache: false/);
assert.match(ui, /fetchRemote: LampaYaniApi\.watchHistory/);
assert.match(menuSource, /var playback = card\.yani_resume \|\| getPlayback\(card\.yani_id\)/);
assert.match(menuSource, /String\(video\.video_id \|\| video\.id \|\| ''\) === String\(playback\.video_id\)/);
assert.match(historySource, /hover:enter\.yaniHistory click\.yaniHistory/);
assert.match(historySource, /function renderHistoryProgress|renderHistoryProgress\(rendered, playback\)/);
assert.match(ui, /function openContinueWatching\(\)/);
assert.match(ui, /mode: 'continue'/);
assert.match(historySource, /duration: Math\.max\(0, Number\(video\.duration \|\| 0\)\)/);
// A title leaves Continue Watching only when its last released episode has been
// watched. Which user list it sits in says nothing about whether there are
// unwatched episodes left, so the queue must not consult the lists at all.
assert.ok(!/fetchExcluded/.test(homeScreen), 'the queue must not filter by user lists');
assert.ok(!/loadContinueWatchingExclusions/.test(homeScreen), 'the user-list filter must be gone');
assert.match(homeScreen, /function applyPlaybackSnapshot\(remoteEntries\)/);
assert.match(homeScreen, /setPreview\(homeButtons\.continue_watching, '', ''\)/, 'empty continue queue must clear the dashboard title');
assert.match(homeScreen, /LampaYaniHomeSections\.fetchHistoryRange\(LampaYaniApi\.watchHistory, 300, 100, control\)/);
assert.doesNotMatch(homeScreen, /var recentWatches = LampaYaniHomeSections\.lastWatchTokens/,
    'dashboard history refresh must discover titles watched on other devices');
assert.match(sectionsSource, /function lastWatchTokens\(saved, limit\)/);
assert.match(homeScreen, /readHomePlaybackSnapshot\(playbackUserKey\)/);
assert.match(homeScreen, /cacheHomePlaybackSnapshot\(playbackUserKey, result\[0\]\)/);
assert.match(homeScreen, /importRemoteEntries\(remoteEntries\)/);
assert.match(ui, /importRemote: importRemoteEntries/);
assert.match(historySource, /function pullRemoteProgress/);
assert.match(historySource, /function importVideosProgress/);
assert.match(sectionsSource, /function importRemoteIntoLocal/);
assert.match(ui, /homePlaybackCacheLifetime = 300000/);
assert.ok(!/yani_continue_excluded_/.test(homeScreen), 'the user-list exclusion cache must be gone with the filter');
assert.ok(!/\[2, 3\]\.forEach\(function \(listId\)/.test(homeScreen), 'membership of the completed or dropped list must not decide the queue');
assert.match(model, /window\.LampaYaniUiUtils\.posterSources/, 'poster URLs must go through the shared picker');
assert.match(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), /value\.huge/, 'large remote history posters must be supported');
assert.match(ui, /LampaYaniPlaybackHistory\.create/);
assert.match(ui, /historyCardRender: bindHistoryCardRender/);
// Pages are as large as the API allows (limit 0..100): a 300-record batch is
// three requests, not ten.
assert.match(sectionsSource, /var HISTORY_PAGE_MAX = 100;/);
assert.match(sectionsSource, /var limit = HISTORY_PAGE_MAX;/);
assert.match(sectionsSource, /var continueBatch = 300/);
assert.match(sectionsSource, /fetchHistoryBatch\(deps\.fetchRemote, offset, continueBatch, limit\)/);
assert.match(sectionsSource, /Math\.min\(HISTORY_PAGE_MAX, Number\(pageSize \|\| HISTORY_PAGE_MAX\)\)/);
assert.match(sectionsSource, /remoteFailed \? 'history_load_error' : 'history_empty'/);
// The list is drawn from what history already knows - every entry carries a
// title and a poster - and the badges that need a request per title are filled
// in after it is on screen. Enriching first meant a round trip per title, three
// at a time, with nothing visible until the last one came back.
assert.match(sectionsSource, /historyCard\(entry, deps, false, null\)/,
    'cards must be built without going to the network');
assert.match(sectionsSource, /function enrichCards\(cards\)/, 'badges must be filled in separately');
assert.match(sectionsSource, /self\.build\([\s\S]{0,200}enrichCards\(ready\)/,
    'enrichment must start only after the list is drawn');
assert.match(sectionsSource, /rails\.mapLimit\(pending, 6, mapper\)/,
    'background enrichment may run wider than the old three-at-a-time crawl');
assert.match(historySource, /playback\.last_watched_episode \|\| playback\.number/);
assert.match(ui, /yani_home_playback_snapshot_v2/);

const remote = history.normalizeRemoteHistory({response: [{
    anime_id: 42,
    video_id: 4207,
    date: 1720000000,
    end_time: 333,
    duration: 1440,
    title: 'Example',
    episode: 7,
    ep_title: 'Seventh',
    dub_title: 'Dub',
    player_title: 'Kodika',
    poster: {huge: 'https://img.example/poster.jpg'}
}]});

assert.strictEqual(remote.length, 1);
assert.strictEqual(remote[0].anime_id, 42);
assert.strictEqual(remote[0].video_id, 4207);
assert.strictEqual(remote[0].number, '7');
assert.strictEqual(remote[0].time, 333);
assert.strictEqual(remote[0].updated_at, 1720000000000);
assert.strictEqual(remote[0].poster, 'https://img.example/poster.jpg');

const nested = history.normalizeRemoteHistory({response: [{
    anime: {id: 55, title: 'Nested'},
    video: {id: 5501},
    watched: {end_time: 210, duration: 1400, date: 1720000100},
    episode: 4
}]});
assert.strictEqual(nested[0].anime_id, 55);
assert.strictEqual(nested[0].video_id, 5501);
assert.strictEqual(nested[0].time, 210);
assert.strictEqual(nested[0].number, '4');
// Current YummyAnime history rows may omit video_id and carry the episode
// number only in ep_title. They must still join local history and remain
// resumable.
const currentApi = history.normalizeRemoteHistory({response: [{
    anime_id: 56,
    date: 1720000200,
    end_time: 120,
    duration: 1400,
    title: 'Current shape',
    ep_title: '12',
    poster: {huge: 'https://img.example/current.jpg'}
}]});
assert.strictEqual(currentApi[0].video_id, '');
assert.strictEqual(currentApi[0].number, '12');
assert.strictEqual(currentApi[0].episode_title, '');
const currentMerged = history.mergeHistory({
    57: {number: '3', time: 60, duration: 1400, updated_at: 1720000300000, title: 'Local only'}
}, currentApi);
assert.deepStrictEqual(
    Array.from(history.continueWatchingEntries(currentMerged, {}, {}))
        .map((entry) => Number(entry.anime_id))
        .sort((left, right) => left - right),
    [56, 57],
    'Continue Watching must combine current API rows with local-only history'
);

const imported = history.importRemoteIntoLocal({
    42: {video_id: 4207, number: '7', time: 120, updated_at: 1710000000000, title: 'Stored'}
}, remote);
assert.strictEqual(imported.imported, 1);
assert.strictEqual(imported.history[42].time, 333, 'newer remote progress must be written into local storage');
assert.strictEqual(imported.history[42].title, 'Example');
const kept = history.importRemoteIntoLocal(imported.history, [{
    anime_id: 42, video_id: 4207, number: '7', time: 10, updated_at: 1700000000000
}]);
assert.strictEqual(kept.imported, 0, 'older remote progress must not overwrite newer local progress');

const merged = history.mergeHistory({
    42: {
        video_id: 4207,
        number: '7',
        time: 120,
        updated_at: 1710000000000,
        card: {anime_id: 42, title: 'Stored title'}
    },
    99: {video_id: 9901, number: '1', time: 15, updated_at: 1700000000000}
}, remote);

assert.strictEqual(merged.length, 2, 'matching local and remote video records must be deduplicated');
assert.strictEqual(merged[0].video_id, 4207);
assert.strictEqual(merged[0].time, 333, 'newer remote progress must win');
assert.strictEqual(merged[0].card.title, 'Stored title', 'local card metadata must survive a server merge');

const continuing = history.continueWatchingEntries([
    {anime_id: 42, video_id: 4207, number: '7', time: 333, duration: 1440, updated_at: 10},
    {anime_id: 42, video_id: 4208, number: '8', time: 45, duration: 1440, updated_at: 20},
    {anime_id: 77, video_id: 7701, number: '1', time: 1390, duration: 1440, updated_at: 30},
    {anime_id: 88, video_id: 8801, number: '2', time: 0, duration: 0, updated_at: 40}
]);
// The queue holds titles, not episodes. Finishing episode 5 of 12 means the
// viewer is ready for episode 6, so the title stays and moves forward; it only
// leaves once its last released episode has been watched.
assert.strictEqual(continuing.length, 3, 'continue watching keeps one entry per title');
assert.strictEqual(continuing[0].anime_id, 88, 'a selected but not started episode remains a continue target');
// Ordered by recency, so the advanced title sits between the two others.
assert.strictEqual(continuing[1].anime_id, 77, 'a finished episode advances its title instead of dropping it');
assert.strictEqual(continuing[1].number, '2', 'the advanced title points at the next episode');
assert.strictEqual(continuing[1].resume_next, true, 'the advanced entry is marked as a fresh episode');
assert.strictEqual(continuing[2].video_id, 4208, 'the latest unfinished episode wins for a title');

// With the episode count known, the last one ends the title for good.
assert.strictEqual(
    history.continueWatchingEntries([
        {anime_id: 77, video_id: 7701, number: '12', time: 1390, duration: 1440, updated_at: 30}
    ], {}, {'77': 12}).length,
    0,
    'a title whose last released episode is watched leaves the queue'
);
assert.strictEqual(
    history.continueWatchingEntries([
        {anime_id: 55, video_id: 5501, number: '1', time: 1390, duration: 1440, updated_at: 30}
    ], {}, {'55': 1}).length,
    0,
    'a single-episode title does not offer a second episode'
);
assert.strictEqual(history.isContinueEntry({anime_id: 77, video_id: 7701, time: 1390, duration: 1440}), false, 'nearly completed episodes are hidden');
assert.strictEqual(history.isContinueEntry({anime_id: 77, video_id: 7701, time: 1080, duration: 1440}), true, '75 percent remains resumable');
assert.strictEqual(history.isContinueEntry({anime_id: 77, video_id: 7701, time: 0, duration: 1440}), true, 'a just-started episode remains resumable');
assert.strictEqual(history.isContinueEntry({anime_id: 77, video_id: 7701, time: 1079, duration: 1440}), true, 'progress below 95 percent remains resumable');
assert.deepStrictEqual(
    Array.from(history.continueWatchingEntries([
        {anime_id: 42, video_id: 4208, number: '8', time: 45, duration: 1440, updated_at: 20},
        {anime_id: 88, video_id: 8801, number: '2', time: 45, duration: 1440, updated_at: 40}
    ], {'42': true})).map((entry) => entry.anime_id),
    [88],
    'completed or dropped titles must be removed after merging local and remote progress'
);
assert.strictEqual(
    history.continueWatchingEntries([
        {anime_id: 77, video_id: 7701, number: '1', time: 1390, duration: 1440, updated_at: 30}
    ], {'77': true})[0].anime_id,
    77,
    'the last watched title stays in continue watching when filters would empty the list'
);

// Continue Watching must stand on its own from the account: a title watched on
// another device has no local record here, so if the remote entries did not
// reach the queue the section would be empty on a fresh install.
const remoteOnly = history.normalizeRemoteHistory(
    JSON.parse(fs.readFileSync('tests/fixtures/yani-api/history-progress.json', 'utf8')).watch_history
);
assert.strictEqual(remoteOnly.length, 2, 'both account records must survive normalization');
const remoteQueue = history.continueWatchingEntries(history.mergeHistory({}, remoteOnly), {}, {});
assert.strictEqual(remoteQueue.length, 2, 'unfinished account records must appear without any local history');
assert.strictEqual(
    remoteQueue.map((entry) => entry.anime_id).sort().join(','),
    '10001,10002',
    'both titles from the account belong in the queue'
);

// The only thing that ends a title is having watched its last released episode.
const finishedRemote = history.continueWatchingEntries(
    history.mergeHistory({}, [{anime_id: 10003, video_id: 1, number: '3', time: 1400, duration: 1440, updated_at: 5}]),
    {},
    {'10003': 3}
);
assert.strictEqual(finishedRemote.length, 0, 'a fully watched account title stays out of the queue');

// The watch history screen keeps finished titles, marked, in date order with
// the titles still in progress.
const fullHistory = history.continueWatchingEntries(
    history.mergeHistory({}, [
        {anime_id: 10003, video_id: 1, number: '3', time: 1400, duration: 1440, updated_at: 5},
        {anime_id: 10004, video_id: 2, number: '2', time: 300, duration: 1440, updated_at: 4}
    ]),
    {},
    {'10003': 3, '10004': 12},
    {},
    {includeFinished: true}
);
assert.strictEqual(fullHistory.map((entry) => String(entry.anime_id)).join(','), '10003,10004');
assert.strictEqual(fullHistory[0].title_finished, true, 'the finished title is marked');
assert.ok(!fullHistory[1].title_finished, 'the title in progress is not');
assert.match(ui, /function openWatchHistory\(\) \{[\s\S]{0,300}mode: 'continue'/, 'the account page opens the same watch history');
assert.match(ui, /function openContinueWatching\(\) \{\s*openWatchHistory\(\);/, 'the dashboard tile opens the watch history');
assert.match(fs.readFileSync('src/home/ui-home-sections.js', 'utf8'), /continueWatchingEntries\(entries, shownTitles, known\.ceilings, known\.titles, \{includeFinished: true\}\)/);
assert.match(fs.readFileSync('src/playback/ui-playback-history.js', 'utf8'), /if \(playback\.title_finished\) \{\s*label = t\('title_watched'\);/);

// An ongoing title whose newest episode was just watched is not finished: it
// stays, waiting for the next episode, instead of vanishing until it airs.
const nextAirs = Date.now() + 7 * 24 * 60 * 60 * 1000;
const caughtUp = history.continueWatchingEntries(
    history.mergeHistory({}, [{anime_id: 10004, video_id: 2, number: '5', time: 1440, duration: 1440, updated_at: 6}]),
    {},
    {'10004': 5},
    {'10004': {ongoing: true, next_date: nextAirs}}
);
assert.strictEqual(caughtUp.length, 1, 'a caught-up ongoing title stays in the queue');
assert.strictEqual(caughtUp[0].awaiting_next, true);
assert.strictEqual(caughtUp[0].next_episode, 6);
assert.strictEqual(caughtUp[0].next_date, nextAirs);
assert.strictEqual(String(caughtUp[0].number), '5', 'the card still points at the episode that was watched');

const releasedTitle = history.continueWatchingEntries(
    history.mergeHistory({}, [{anime_id: 10005, video_id: 3, number: '12', time: 1440, duration: 1440, updated_at: 7}]),
    {},
    {'10005': 12},
    {'10005': {ongoing: false, next_date: 0}}
);
assert.strictEqual(releasedTitle.length, 0, 'a finished title leaves the queue for the watch history');

// Continue Watching made the viewer wait through ten history requests chained
// one after another, plus one episode-count request per finished title on every
// single open. Pages after the first are independent, and an episode count does
// not change between openings.
const sectionsFile = fs.readFileSync('src/home/ui-home-sections.js', 'utf8');
assert.match(sectionsFile, /function cachedCeilings\(ids\)/, 'episode counts must be remembered between openings');
assert.match(sectionsFile, /function rememberCeilings\(counts, titles\)/, 'resolved counts must be written back');
assert.match(sectionsFile, /typeof item\.ongoing === 'boolean'/,
    'counts cached before the release status was kept must be fetched again, not read as finished titles');
assert.match(sectionsFile, /var ids = known\.missing;/, 'only unknown counts may be requested');

let pageCalls = 0;
let concurrent = 0;
let peak = 0;
function countingPage(size, offset) {
    pageCalls += 1;
    concurrent += 1;
    peak = Math.max(peak, concurrent);
    const items = offset < 90 ? Array.from({length: size}, (unused, index) => ({anime_id: offset + index + 1, episode: 1})) : [];
    return new Promise((resolve) => setTimeout(() => { concurrent -= 1; resolve({response: items}); }, 5));
}
history.fetchHistoryRange(countingPage, 90, 30).then((entries) => {
    assert.strictEqual(entries.length, 90, 'every page must be collected');
    assert.ok(peak > 1, 'pages after the first must be fetched together, not chained');
    // A section that shows less than the account holds has to be explainable. Three
// silent paths led to an empty result - no token, a response shape the parser
// does not know, and records without an anime id - so each says so in the
// console. Nothing is shown to the viewer.
assert.match(sectionsFile, /Not signed in: only this device/, 'a missing token must be visible in the log');
assert.match(sectionsFile, /function warnUnrecognizedHistory\(payload, offset\)/, 'an unrecognised response shape must be reported');
assert.match(sectionsFile, /account records without an anime id/, 'dropped records must be counted');

capturedWarnings.length = 0;
const shapeChanged = history.normalizeRemoteHistory({response: [{title: 'No id here', episode: 3}, {anime_id: 7, episode: 1}]});
assert.strictEqual(shapeChanged.length, 1, 'the usable record must still come through');
assert.ok(
    capturedWarnings.some((line) => line.indexOf('Dropped 1 of 2') >= 0),
    'the discarded record must be reported: ' + capturedWarnings.join(' | ')
);

console.log('Watch history contract checks passed');
});


// A tile in Continue Watching or the watch history opens the title page;
// playback starts from there, not straight from the queue.
const historyModule = fs.readFileSync('src/playback/ui-playback-history.js', 'utf8');
assert.match(historyModule, /var openHistoryEntry = function \(\) \{\s*if \(openYummyDetail\) openYummyDetail\(card, false\);/,
    'a history tile must open the title page');
assert.match(fs.readFileSync('src/ui.js', 'utf8'),
    /openVideos: function \(card, resume\) \{ return openVideos\(card, resume\); \},\s*openYummyDetail: function \(card, notifyFallback\)/,
    'the history module must be given the title page opener');

// The title page states where the viewer stopped, in figures.
const detailModule = fs.readFileSync('src/screens/ui-detail.js', 'utf8');
assert.match(detailModule, /function resumeItem\(\)/);
assert.match(detailModule, /text: t\('episode'\) \+ ' ' \+ number \+ ' · ' \+ Math\.round\(time \/ duration \* 100\) \+ '%'/,
    'an unfinished episode shows its number and percentage');
assert.match(detailModule, /var resume = resumeItem\(\);\s*if \(resume\) items\.push\(resume\);/);
console.log('Watch history navigation checks passed');

// "Continue" on the title page goes straight to the episode in progress, with
// its dubbing and source, next to Watch which keeps the full choice.
assert.match(detailModule, /function continueTarget\(cardData\)/);
assert.match(detailModule, /openVideos\(Object\.assign\(\{\}, data, \{yani_resume: target\.resume\}\), true\);/,
    'Continue resumes through the playback menu with the chosen episode');
assert.match(detailModule, /if \(!\(time > 0\) \|\| !aired \|\| next > aired\) return null;/,
    'a next episode that has not aired yet is not offered');
assert.match(detailModule, /continueButton\.detach\(\);/, 'without a target the button is taken out, not hidden');
assert.match(detailModule, /if \(detailFocus\.target\(\) === continueButton\[0\]\) detailFocus\.remember\(button\[0\]\);/,
    'focus remembered on a removed Continue button moves to Watch');
assert.match(detailModule, /comp\.start = function \(\) \{\s*refreshDetailWatchState\(\);\s*refreshContinueButton\(\);/,
    'the button is refreshed when the title page is shown again');
assert.match(fs.readFileSync('src/ui.js', 'utf8'), /openTitlePlaybackOptions: openTitlePlaybackOptions,\s*openVideos: openVideos,/);
console.log('Continue button checks passed');
