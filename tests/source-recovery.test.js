'use strict';
const assert = require('assert');
global.window = {LampaYaniEpisode: {same: (a, b) => a === b, valueOf: v => v.number}};
require('../src/ui/ui-utils.js');
require('../src/playback/ui-translation-badges.js');
require('../src/playback/ui-playback-launch.js');
let dialog, played, restored = 0;
const api = window.LampaYaniPlaybackLaunch.create({
    sourceId: group => group.player,
    videoSourceUrl: video => video.url,
    showPlaybackSelect: params => { dialog = params; },
    restorePlaybackInteraction: () => restored++
});
function option(player, title, number, unavailable) {
    return {title, group: {player, title}, videos: [{number, url: player, yani_unavailable: unavailable}],
        launch: video => { played = video; }};
}
const context = {
    group: {player: 'kodik', title: 'A'},
    selected: {number: 3, watched: {end_time: 43}},
    alternatives: [option('kodik', 'B', 3), option('cvh', 'A', 4), option('vk', 'A', 3, true),
        option('cvh', 'B', 3), option('alloha', 'A', 3)]
};
api.offerRecovery(context);
assert.deepStrictEqual(dialog.items.map(item => item.title), ['stream_retry', 'stream_other', 'history_remove_cancel']);
dialog.onSelect(dialog.items[1]);
assert.deepStrictEqual(dialog.items.map(item => item.title), ['A', 'B']);
assert.strictEqual(played, undefined);
dialog.onSelect(dialog.items[0]);
assert.strictEqual(played.url, 'alloha');
assert.strictEqual(played.watched.end_time, 43);
api.offerRecovery({...context, alternatives: []});
assert.strictEqual(dialog.items.length, 2);
dialog.onSelect(dialog.items[1]);
assert.strictEqual(restored, 1);
console.log('Source recovery passed');
