const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// YummyAnime stores opening and ending marks on each video. They are used
// first, then the marks of another dubbing of the same cut, then AniSkip.

const context = {console, setTimeout, clearTimeout, Promise};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('src/playback/ui-translation-badges.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('src/core/episode.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('src/playback/aniskip.js', 'utf8'), context);
const skip = context.LampaYaniAniSkip;
const plain = (value) => JSON.parse(JSON.stringify(value));

const marked = {number: '3', video_id: 1, duration: 1420, skips: {opening: {time: 83, length: 89}, ending: {time: 1349, length: 71}}};
assert.deepStrictEqual(plain(skip.fromVideo(marked, 1420)), {op: {start: 83, end: 172}, ed: {start: 1349, end: 1420}});

// An opening at the very start is valid; an empty or impossible mark is not.
assert.deepStrictEqual(plain(skip.fromVideo({skips: {opening: {time: 0, length: 89}}}, 1400)), {op: {start: 0, end: 89}});
assert.deepStrictEqual(plain(skip.fromVideo({skips: {opening: {time: 0, length: 0}, ending: null}}, 1400)), {});
assert.deepStrictEqual(plain(skip.fromVideo({skips: {ending: {time: 1500, length: 90}}}, 1400)), {}, 'a mark past the end of the file belongs to another cut');
assert.deepStrictEqual(plain(skip.fromVideo({}, 1400)), {});

// Borrowed only from the same episode with the same runtime.
const unmarked = {number: '3', video_id: 2, duration: 1421};
const pool = [
    unmarked,
    {number: '4', video_id: 3, duration: 1421, skips: {opening: {time: 10, length: 80}}},
    {number: '3', video_id: 4, duration: 1500, skips: {opening: {time: 20, length: 80}}},
    marked
];
assert.deepStrictEqual(plain(skip.borrowed(unmarked, pool, 1421)), {op: {start: 83, end: 172}, ed: {start: 1349, end: 1420}});
assert.deepStrictEqual(plain(skip.borrowed({number: '3', video_id: 5, duration: 1480}, pool, 1480)), {}, 'a different cut lends nothing');

function track(dubbing, time, length = 90) {
    return {number: '3', duration: 1421, data: {dubbing}, skips: {opening: {time, length}}};
}
const early = track('Team A', 10);
const later = track('Team B', 70);
const close = track('Team C', 73);
assert.deepStrictEqual(plain(skip.borrowed(unmarked, [early, later, close])), {op: {start: 70, end: 160}});
assert.deepStrictEqual(plain(skip.borrowed(unmarked, [early, track('TEAM-A', 10), later])), {}, 'duplicate providers do not form a majority');
assert.deepStrictEqual(plain(skip.borrowed(unmarked, [later, track('Team C', 71, 95)])), {}, 'both boundaries must agree');
assert.deepStrictEqual(plain(skip.borrowed(unmarked, [early, later, close, track('D', 10)])), {}, 'no tie breaker by array order');

assert.deepStrictEqual(plain(skip.borrowed(unmarked, [later, close, track('D', 76), early])), {}, 'overlapping pairs are not three votes');

const copies = [track('Team B', 73), later, track('Team B', 76)];
for (const first of copies) {
    const reordered = [first, ...copies.filter(item => item !== first)];
    assert.deepStrictEqual(plain(skip.borrowed(unmarked, reordered)), {}, 'conflicting copies are ignored in any order');
}
for (const pair of [copies.slice(0, 2), copies.slice(0, 2).reverse()]) {
    assert.strictEqual(skip.borrowed(unmarked, pair).op.end, 160, 'prefer the earlier end of the opening');
}

// Own marks win; AniSkip only fills the gaps.
assert.deepStrictEqual(
    plain(skip.merge({op: {start: 1, end: 2}}, {op: {start: 5, end: 6}, ed: {start: 7, end: 8}})),
    {op: {start: 1, end: 2}, ed: {start: 7, end: 8}}
);

const watcher = fs.readFileSync('src/playback/ui-playback-watcher.js', 'utf8');
assert.match(watcher, /function resolveSkipIntervals\(context, mode, length\)/);
assert.match(watcher, /var own = tagSource\(skip\.fromVideo \? skip\.fromVideo\(selected, length\) : \{\}, 'own'\);/);
// Every mark remembers its source, and the trust setting decides which ones
// skip on their own: with "own", AniSkip and borrowed marks become a button.
assert.match(watcher, /tagSource\(skip\.borrowed\(selected, pool, length\), 'borrowed'\)/);
assert.match(watcher, /tagSource\(aniskip, 'aniskip'\)/);
assert.match(watcher, /segment\.prompt = mode === 'suggest' \|\| !trustedSegment\(trust, segment\);/);
assert.match(watcher, /if \(trust === 'own'\) return segment\.source === 'own';/);
assert.match(watcher, /if \(state\.skipPrompt \|\| segment\.prompt\) \{/, 'a prompted mark is never skipped automatically');
assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /name: 'yani_skip_trust',\s*type: 'select',\s*values: \{all: t\('skip_trust_all'\), own: t\('skip_trust_own'\)\},\s*default: 'all'/);
// The marks are drawn as bands on Lampa's timeline and removed with the player.
assert.match(watcher, /querySelector\('\.player-panel__timeline-segments'\) \|\| root\.querySelector\('\.player-panel__timeline'\)/);
assert.match(watcher, /player-panel__timeline-segment player-panel__timeline-segment--skip yani-skip-mark yani-skip-mark--/);
assert.match(watcher, /destroySkipPrompt\(\);\s*removeSkipMarks\(\);/);
assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /name: 'yani_skip_marks', type: 'trigger', default: true/);
assert.match(watcher, /if \(complete\(intervals\) \|\| !malId \|\| !episode\) return intervals;[\s\S]{0,400}sources\.community\(malId, episode, length, report\)/,
    'AniSkip is asked only when YummyAnime marks are incomplete');
assert.match(fs.readFileSync('src/ui.js', 'utf8'), /loadTitleVideos: function \(card\) \{ return card && card\.yani_id \? videoData\.list\(card\.yani_id\)/);

console.log('YummyAnime skip mark checks passed');
