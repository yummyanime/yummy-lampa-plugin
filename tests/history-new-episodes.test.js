const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// An ongoing title in the watch history counts the released episodes past
// the furthest one watched; finished titles and caught-up ones count none.

const context = {console, Promise};
context.window = context;
context.Lampa = {Storage: {get: (key, fallback) => fallback, set: () => {}}};
vm.createContext(context);
vm.runInContext(fs.readFileSync('src/core/episode.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('src/home/ui-home-sections.js', 'utf8'), context);
const sections = context.LampaYaniHomeSections;

const entries = [
    // Ongoing, episode 5 watched to the end, 8 out: 6 is offered, 3 are new.
    {anime_id: 1, video_id: 11, number: '5', time: 1430, duration: 1440, updated_at: 3000},
    // Ongoing, halfway through 3 of 3: nothing new.
    {anime_id: 2, video_id: 21, number: '3', time: 600, duration: 1440, updated_at: 2000},
    // Finished title, episode 2 of 12 halfway: not "new".
    {anime_id: 3, video_id: 31, number: '2', time: 600, duration: 1440, updated_at: 1000}
];
const ceilings = {1: 8, 2: 3, 3: 12};
const titles = {1: {ongoing: true}, 2: {ongoing: true}, 3: {ongoing: false}};
const result = Array.from(sections.continueWatchingEntries(entries, {}, ceilings, titles));
const fresh = result.map((entry) => entry.anime_id + ':' + (entry.new_episodes || 0)).join(',');
assert.strictEqual(fresh, '1:3,2:0,3:0');

const history = fs.readFileSync('src/playback/ui-playback-history.js', 'utf8');
assert.match(history, /if \(fresh\) label \+= ' · ' \+ t\('new_episodes_count'\)\.replace\('\{count\}', fresh\);/);

console.log('watch history new episode checks passed');
