const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const source = fs.readFileSync('src/playback/ui-playback-browser.js', 'utf8');
const badgesSource = fs.readFileSync('src/playback/ui-translation-badges.js', 'utf8');
const menu = fs.readFileSync('src/playback/ui-playback-menu.js', 'utf8');
const build = fs.readFileSync('build.js', 'utf8');
const ui = fs.readFileSync('src/ui.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

assert.match(build, /src\/playback\/ui-playback-browser\.js/);
assert.ok(build.indexOf('src/playback/ui-translation-badges.js') < build.indexOf('src/playback/ui-playback-browser.js'),
    'translation badge assets must load before the playback browser');
assert.match(source, /LampaYaniTranslationBadges\.create\(titleText, kind\)/);
assert.match(badgesSource, /yani_translation_team_badges/);
assert.match(badgesSource, /function enabled\(\)/);
assert.match(source, /function voiceMeta\(voice\)/);
assert.match(source, /function singleAvailableVoice\(source\)/,
    'a source with one selectable translation must select it automatically');
assert.match(source, /selectedVoice = singleAvailableVoice\(key\)/,
    'changing source must keep its sole translation selectable');
assert.match(source, /function playbackDensity\(\)/);
assert.match(source, /yani-playback-browser--compact/);
assert.match(source, /translation-meta--primary/);
assert.match(source, /translation-meta--secondary/);
assert.match(source, /back_to_title/);
assert.match(source, /latestEpisode: latestEpisode/);
// The remote starts on the episode last watched, then the chosen dubbing,
// then the chosen source - never on the "back to title" button.
assert.match(source, /function initialTarget\(\) \{[\s\S]*?episode\[data-episode-key=[\s\S]*?translation\.active[\s\S]*?source\.active/);
assert.match(source, /var target = last && content\[0\]\.contains\(last\) \? last : initialTarget\(\);/);
assert.match(source, /if \(target\) focusWhenShown\(target, 0\);/,
    'the first focus is repeated once the page has its layout');
assert.match(source, /if \(moves !== startMoves\) return;/, 'a deferred focus never undoes a press of the remote');
// "Back to title" sits alone above empty space: Up from the sources reaches it
// explicitly, Down from it returns to the chosen source, and a dubbing of the
// first row goes up to the sources, not past them.
assert.match(source, /if \(titleButton && !\$\(last\)\.hasClass\('yani-playback-browser__title-button'\)\) return focusElement\(titleButton\);/);
assert.match(source, /if \(\$\(last\)\.hasClass\('yani-playback-browser__title-button'\)\) \{\s*return focusElement\(content\.find\('\.yani-playback-browser__source\.active'\)/);
assert.match(source, /if \(\$\(last\)\.hasClass\('yani-playback-browser__title-button'\) && from && !\$\(from\)\.hasClass\('yani-playback-browser__source'\)\)/);
// Returning from the player repaints the progress bars.
assert.match(source, /toggle: function \(\) \{\s*\/\/[^\n]*\n\s*if \(!last \|\| !content\[0\]\.contains\(last\)\) followResume\(\);\s*refreshProgress\(\);/);
// Loaded frames are added in place: a full re-render lost the focus.
assert.ok(!/episodeThumbnails\(malId\)\.then\(function \(images\) \{[^}]*render\(\)/.test(source));
assert.match(source, /Lampa\.Layer\.update\(html\)/, 'the scroll gets its height even when the first toggle came too early');
assert.match(ui, /LampaYaniPlaybackBrowser\.create\(\{\s*t: t,[\s\S]*?getPlayback: function \(id\) \{ return getPlayback\(id\); \}/);
assert.match(ui, /Lampa\.Component\.add\('yani_playback_browser', playbackBrowser\.Component\)/);
assert.ok(menu.indexOf('openPlaybackBrowser({') < menu.indexOf('showPlaybackSelect({\n                    title: t(\'choose_voice\')'),
    'the single-screen browser must run before the legacy voice picker');
assert.match(menu, /voice\.sourceId = sourceId/);
assert.match(menu, /voice\.kind = window\.LampaYaniUiUtils/);
assert.match(menu, /voice\.episodes = browserEpisodes\(voice\.group\)/);
assert.match(menu, /function playbackAlternatives\(selected\)/);
assert.match(menu, /alternatives: playbackAlternatives\(item\)/);
assert.match(menu, /launchVideo\(card, resumeVoice\.group, resumePlaylist, resumeVideo, \{\s*alternatives: playbackAlternatives\(resumeVoice\)/,
    'continuing from the saved place must offer other dubbings too');
assert.ok(menu.indexOf('voice.episodes = browserEpisodes(voice.group)') < menu.indexOf('if (resume) {'),
    'the episodes of every dubbing must be ready before a resumed launch');
assert.match(css, /\.yani-playback-browser__sources/);
assert.match(css, /--yani-source-color/);
assert.match(css, /\.yani-playback-browser__source--azure/);
assert.match(css, /\.yani-playback-browser__translations/);
assert.match(css, /\.yani-playback-browser__episodes/);
assert.match(css, /\.yani-playback-browser__episode-progress/);
assert.match(css, /\.yani-playback-browser__episode--series/);
assert.match(css, /\.yani-playback-browser__episode-preview/);
assert.match(css, /body\.yani-light \.yani-playback-browser__episodes/);
assert.match(css, /episode\.focus \.yani-playback-browser__episode-preview \{ opacity: \.46;/,
    'episode preview must remain visible while the card has focus');
assert.match(css, /\.yani-playback-browser__translation-meta--primary/);
assert.match(css, /\.yani-playback-browser__translation-meta--secondary/);
assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /yani_translation_team_badges/);
assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /yani_playback_density/);
assert.match(fs.readFileSync('src/core/i18n.js', 'utf8'), /translation_team_badges_description/);
assert.match(fs.readFileSync('src/core/i18n.js', 'utf8'), /playback_density_description/);
assert.match(source, /LampaYaniApi\.episodeThumbnails/);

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
vm.runInNewContext(badgesSource, context);
vm.runInNewContext(source, context);
const browser = context.LampaYaniPlaybackBrowser.create({t: function (key) { return key; }});
const badges = context.LampaYaniTranslationBadges;

assert.strictEqual(browser.sourceColorClass('vk'), 'yani-playback-browser__source--azure');
assert.strictEqual(browser.sourceColorClass('kodik'), 'yani-playback-browser__source--lime');
assert.strictEqual(browser.sourceColorClass('yummyplayer'), 'yani-playback-browser__source--coral');
assert.strictEqual(browser.sourceColorClass('future-source'), browser.sourceColorClass('future-source'));
assert.match(browser.sourceColorClass('future-source'), /^yani-playback-browser__source--tone-[0-7]$/);
// A scroll without minus() grows with its content and never moves, so the
// remote's focus walks off the screen in long translation lists.
assert.match(source, /new Lampa\.Scroll\([^)]*\);\s*(?:\/\/[^\n]*\n\s*)*scroll\.minus\(\);/);
// The page moves only as far as the focused element needs, not to centre it.
assert.match(source, /if \(Math\.abs\(next - current\) > 1\) scroll\.wheel\(next - current\);/);
assert.ok(!/scroll\.update\(\$\(element\), true\);\s*\}/.test(source.replace(/if \(!body[\s\S]*?return;\s*\}/, '')),
    'focus no longer centres the page on every press');
assert.match(css, /\.yani-playback-browser__episode-progress \{ position: absolute; z-index: 2;/,
    'the progress bar is drawn above the preview shade');
assert.match(css, /\.yani-playback-browser__source\.focus[\s\S]*outline: \.16em solid #ef6470/,
    'the focused source, dubbing or episode must have a clear red focus ring');
assert.match(css, /\.yani-playback-browser__range\.focus[\s\S]*outline: \.14em solid #ef6470/,
    'the focused episode range must have a clear focus ring');
assert.match(source, /function wrapEpisode\(direction\)[\s\S]*?neighbour\.offsetTop === last\.offsetTop\) return false;/,
    'left and right wrap only between episode rows; inside a row the navigator moves as before');
assert.match(source, /if \(firstEpisodeRow\(last\)\) \{\s*var range = content\.find\('\.yani-playback-browser__range\.active'\)\[0\];\s*if \(range\) return focusElement\(range\);/,
    'up from any episode of the top row goes to the active range, also from the right side of the grid');
assert.match(source, /function firstEpisodeRow\(element\)[\s\S]*?first\.offsetTop === element\.offsetTop;/);
assert.match(source, /left: function \(\) \{\s*moves \+= 1;\s*if \(wrapEpisode\(-1\)\) return;\s*if \(Navigator\.canmove\('left'\)\)/,
    'left at the start of an episode row goes to the row above before falling back to the menu');
assert.match(source, /right: function \(\) \{ moves \+= 1; if \(!wrapEpisode\(1\)\) Navigator\.move\('right'\); \}/,
    'right at the end of an episode row goes to the first episode of the next row');

assert.strictEqual(badges.resolve('Озвучка AniLibria'.replace('Озвучка ', ''), 'voices').id, 'anilibria');
assert.strictEqual(badges.resolve('Студийная Банда', 'voices').id, 'studio-band');
assert.strictEqual(badges.resolve('AniLiberty', 'voices').id, 'aniliberty');
assert.strictEqual(badges.resolve('AnimeVostorg', 'voices').id, 'animevost');
assert.strictEqual(badges.resolve('AniBaza', 'voices').id, 'anibaza');
assert.match(badges.resolve('AniJoy', 'voices').logo, /^data:image\/webp;base64,/);
assert.match(badges.resolve('FumoDub', 'voices').logo, /^data:image\/webp;base64,/);
assert.strictEqual(badges.resolve('SHIZA Project', 'voices').id, 'shiza-project');
assert.strictEqual(badges.resolve('FSG YakuSub Studio', 'subtitles').id, 'yakusub');
assert.strictEqual(badges.resolve('New Voice Team', 'voices').initials, 'NV');
assert.strictEqual(badges.resolve('New Voice Team', 'voices').colors[0], badges.resolve('New Voice Team', 'voices').colors[0]);
assert.strictEqual(badges.resolve('New Voice Team', 'voices').logo, '');

assert.strictEqual(browser.episodeProgress({watched: {end_time: 300}, duration: 1200}, null).percent, 25);
assert.strictEqual(browser.episodeProgress({watched: {completed: true}}, null).percent, 100);
assert.strictEqual(browser.episodeProgress({number: 4, watched: {end_time: 30}, duration: 1000}, {number: 4, time: 500, duration: 1000}).percent, 50);
// Episodes finished or half watched in any dubbing, from the local history.
const historyMarks = {number: 7, time: 10, duration: 1000, finished_episodes: {'2': true}, half_watched_episodes: {'2': true, '3': true}};
assert.strictEqual(browser.episodeProgress({number: 2}, historyMarks).finished, true);
assert.strictEqual(browser.episodeProgress({number: 2}, historyMarks).percent, 100);
assert.strictEqual(browser.episodeProgress({number: 3}, historyMarks).percent, 50);
// Episode 5 lies before episode 7, which the viewer reached: watched.
assert.strictEqual(browser.episodeProgress({number: 5}, historyMarks).percent, 100);
assert.strictEqual(browser.episodeProgress({number: 7}, historyMarks).finished, false, 'the reached episode keeps its own progress');
assert.strictEqual(browser.episodeProgress({number: 8}, historyMarks).percent, 0, 'later episodes are not guessed');
assert.strictEqual(browser.episodeProgress({number: 4}, {number: 2, max_episode: 9}).finished, true, 'the furthest episode counts too');
assert.strictEqual(browser.episodeProgress({number: 4, watched: {end_time: 100}, duration: 1000}, {number: 9}).percent, 10,
    'known partial progress is shown as it is');
assert.strictEqual(browser.episodeProgress({number: 3}, null).percent, 0, 'without history nothing is guessed');
// The internal player's own timeline.
assert.strictEqual(browser.episodeProgress({number: 5, duration: 1000}, null, {percent: 40, time: 400, duration: 1000}).percent, 40);
assert.strictEqual(browser.episodeThumbnail({number: 4}, {'4': 'https://img.example/4.jpg'}), 'https://img.example/4.jpg');
assert.strictEqual(browser.episodeThumbnail({number: 4, data: {thumbnail: 'https://img.example/fallback.jpg'}}, {}), 'https://img.example/fallback.jpg');
// Another source's frame of the same episode fills in when MyAnimeList has none.
assert.strictEqual(browser.episodeThumbnail({number: 4}, {}, {'4': 'https://img.example/shared.jpg'}), 'https://img.example/shared.jpg');
assert.strictEqual(browser.episodeThumbnail({number: 5}, {}, {'4': 'https://img.example/shared.jpg'}), '');
// Without any frame the title's banner fills the card.
assert.strictEqual(browser.episodeThumbnail({number: 5}, {}, {}, 'https://img.example/banner.jpg'), 'https://img.example/banner.jpg');
assert.strictEqual(browser.episodeThumbnail({number: 4}, {}, {'4': 'https://img.example/shared.jpg'}, 'https://img.example/banner.jpg'), 'https://img.example/shared.jpg');
assert.strictEqual(browser.titleBanner({yani_poster_full: 'https://img.example/full.jpg', poster: 'https://img.example/small.jpg'}), 'https://img.example/full.jpg');
assert.strictEqual(browser.titleBanner({backdrop_path: 'https://img.example/wide.jpg', poster: 'https://img.example/small.jpg'}), 'https://img.example/wide.jpg');
assert.strictEqual(browser.titleBanner({poster: 'https://img.example/small.jpg'}), 'https://img.example/small.jpg');
assert.strictEqual(browser.titleBanner(null), '');
assert.match(source, /var banner = titleBanner\(card\);/);
assert.match(source, /episodeThumbnail\(item\.data\('yaniVideo'\), thumbnails, frames, banner\)/, 'loaded frames replace the banner');
assert.match(css, /\.yani-playback-browser__episode-preview--banner \{ object-position: center 25%; \}/);
// YummyAnime keeps the MyAnimeList id as remote_ids.myanimelist_id.
assert.match(source, /var malId = remote\.myanimelist_id \|\| remote\.mal_id/);
assert.match(fs.readFileSync('src/ui.js', 'utf8').match(/function episodeMarks[\s\S]*?\n    \}/)[0], /remote\.myanimelist_id/,
    'filler marks need the same id');
context.LampaYaniEpisode = {
    valueOf: function (video) { return video.number; },
    number: function (value) { return Number(value); }
};
assert.strictEqual(browser.latestAvailableEpisode([
    {episodes: [{number: '11'}, {number: '12'}]},
    {episodes: [{number: '12.5'}, {number: '13', yani_unavailable: true}]}
]), 12.5);

// Watched marks and progress reset are reached from the header and by a long press.
assert.match(source, /item\.on\('hover:long', function \(\) \{ openProgress\(video, item\); \}\)/);
assert.match(source, /openProgress\(null, manageButton\)/);
assert.match(menu, /onProgress: function \(video, returnMeta\) \{\s*setPlaybackBrowserReturn\(returnMeta\);\s*showProgressActions\(card, videos, video\);/);
assert.strictEqual(browser.episodeProgress({number: 5}, {number: 7, max_episode: 7, cleared_episodes: {'5': true}}).percent, 0,
    'a reset episode is not taken for watched because a later one was reached');
// Filler and recap marks on the episode cards.
assert.strictEqual(browser.flagLabel({'4': {filler: true, recap: true}}, {number: '4'}), 'episode_filler · episode_recap');
assert.strictEqual(browser.flagLabel({'4': {filler: true}}, {number: '5'}), '');
assert.match(fs.readFileSync('src/ui.js', 'utf8'), /LampaYaniPlaybackBrowser\.create\(\{[\s\S]{0,400}episodeFlags: function \(card\) \{ return episodeFlagsFor\(card\); \}/);
assert.match(css, /\.yani-playback-browser__episode-flag/);
// Long lists are split into ranges; the resume episode picks the first shown.
const numbered = (from, to) => Array.from({length: to - from + 1}, (_, index) => ({number: String(from + index)}));
assert.strictEqual(browser.episodeRanges(numbered(1, 48)).length, 0, 'a short list stays whole');
const ranges = browser.episodeRanges(numbered(1, 60));
assert.strictEqual(ranges.map((range) => range.from + '-' + range.to).join(), '1-24,25-48,49-60');
assert.strictEqual(browser.episodeRanges(numbered(1, 1150)).length, 12, 'a very long title has wider ranges');
assert.strictEqual(browser.rangeIndexOf(ranges, '25'), 1);
assert.strictEqual(browser.episodeRanges(numbered(1, 59).concat({number: '21-22'}))[2].to, '59', 'a joined episode at the end does not name the range');
// Borders follow the numbers, also with gaps and joined episodes.
const label = (range) => range.from + '-' + range.to;
const gaps = browser.episodeRanges(numbered(1, 56).concat(numbered(59, 220), numbered(223, 300), [{number: '57-58'}, {number: '221-222'}]));
assert.strictEqual(gaps.map(label).join(), '1-50,51-100,101-150,151-200,201-250,251-300');
assert.strictEqual(gaps[1].items[6].number, '57-58', 'a joined episode stands in its own place');
assert.strictEqual(gaps.reduce((sum, range) => sum + range.items.length, 0), 298, 'no episode is lost');
assert.strictEqual(browser.episodeRanges(Array.from({length: 60}, (_, index) => ({number: 'OVA ' + index}))).length, 0);
assert.strictEqual(browser.rangeIndexOf(ranges, 60), 2);
assert.strictEqual(browser.rangeIndexOf(ranges, 900), 2, 'past the last episode of this dubbing');
assert.strictEqual(browser.rangeIndexOf(ranges, null), 0);
assert.strictEqual(browser.rangeIndexOf(browser.episodeRanges(numbered(100, 160)), 3), 0);
assert.match(source, /if \(nextRange\(\)\) return;/);
assert.match(css, /\.yani-playback-browser__range\.focus/);

// "All / Unwatched" filter: one setting for every title, offered once a
// series has a watched episode, shown first in the row of the ranges.
assert.match(source, /storage\.get\('yani_playback_filter', 'all'\) === 'unwatched'/);
assert.match(source, /episodes\.filter\(function \(video\) \{ return !episodeFinished\(video\); \}\)/);
assert.match(source, /all\.some\(episodeFinished\)\) \? renderFilter\(\) : null/);
assert.match(source, /episodeRanges\(shownEpisodes\(\)\)/);
assert.ok(!/episodeRanges\(voiceEpisodes\(\)\)/.test(source), 'ranges follow the filter');
assert.match(source, /t\('episodes_all_watched'\)/);
// Two buttons, the chosen one marked apart from the "active" range.
assert.match(source, /\['all', 'unwatched'\]\.map\([\s\S]{0,260}toggleClass\('yani-playback-browser__filter--on', episodeFilter\(\) === value\)/);
assert.match(css, /\.yani-playback-browser__range\.active, \.yani-playback-browser__filter--on \{/);

// Section headings carry the title page's marks; "(Дубляж)" becomes a tag.
assert.match(source, /yani-playback-browser__kind-title"><\/h2>'\)\.append\(KIND_ICONS\[kind\] \|\| ''\)/);
assert.match(source, /if \(named\.tag\) heading\.append\(\$\('<span class="yani-playback-browser__dub-tag"><\/span>'\)\.text\(named\.tag\)\);/);
assert.match(css, /\.yani-playback-browser__dub-tag \{/);

// Choosing YummyPlayer warns that it is still in testing.
assert.match(source, /if \(\/yummyplayer\/i\.test\(key\) && window\.Lampa && Lampa\.Noty\) Lampa\.Noty\.show\(t\('yummyplayer_beta_notice'\)\);/);

assert.strictEqual(browser.open({card: {yani_id: 42, title: 'Test'}, voices: []}), true);
assert.strictEqual(pushed.length, 1);
assert.strictEqual(pushed[0].component, 'yani_playback_browser');
assert.strictEqual(pushed[0].playbackBrowser.card.yani_id, 42);

console.log('playback browser contract tests passed');

// A dubbing that skips an episode says which others have it, its own team first.
const dub = (title, numbers, source) => ({title: title, sourceId: source, kind: 'voices',
    episodes: numbers.map((number) => ({number: number}))});
const gappy = dub('AniDUB', [1, 2, 3, 5], 'kodik');
const otherTeam = dub('AniLiberty', [1, 4, 6], 'kodik');
const sameTeam = dub('AniDUB', [4], 'vk');
const all = [gappy, otherTeam, sameTeam];
assert.strictEqual(browser.missingEpisodes(all, gappy).join(), '4', 'only gaps inside its own episodes');
assert.strictEqual(browser.voicesWith(all, gappy, 4).map((voice) => voice.sourceId).join(), 'vk,kodik');
console.log('missing episode checks passed');

// "Go to episode": the exact number, then a joined episode that covers it.
const joined = [{number: '1'}, {number: '02'}, {number: '6.5'}, {number: '221-222'}, {number: '222'}];
const jump = (entered) => (browser.findEpisode(joined, entered) || {}).number;
assert.strictEqual(jump('2'), '02');
assert.strictEqual(jump('6.5'), '6.5');
assert.strictEqual(jump('221'), '221-222');
assert.strictEqual(jump('222'), '222');
['', '3', 'abc', '-1'].forEach((entered) => assert.strictEqual(browser.findEpisode(joined, entered), null));
console.log('go to episode checks passed');
