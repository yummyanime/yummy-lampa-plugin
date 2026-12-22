const assert = require('assert');
const fs = require('fs');

const ui = fs.readFileSync('src/ui.js', 'utf8');
const playbackLaunch = fs.readFileSync('src/playback/ui-playback-launch.js', 'utf8');
const settingsSource = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');

assert.match(ui, /var PLAYBACK_SOURCE_IDS = \['kodik', 'vk', 'alloha', 'cvh', 'sibnet', 'aksor', 'aniliberty', 'animevost', 'yummyplayer', 'anidub', 'amedia', 'sameband', 'animebesst', 'animeon']/);
assert.match(ui, /function isPlaybackSourceEnabled\(sourceId\)/);
assert.match(ui, /function playbackSourceId\(group\)/);
// "Плеер Yummy" from YummyAnime is YummyPlayer: one source, one toggle.
assert.match(ui, /function playbackSourceId\(group\) \{[\s\S]{0,300}yummy\(\\s\|\$\)\/\.test\(String\(group\.player[\s\S]{0,80}return 'yummyplayer'/);
// YummyPlayer episodes come only with YummyAnime's own videos.
assert.doesNotMatch(ui, /yummyPlayerEpisodes|yummyVideos|hasYummyVideos/);
// The team picked in the list is the dubbing YummyPlayer starts with.
assert.match(playbackLaunch, /function yummyPlayerOptions\(card, voices, group\)[\s\S]{0,700}\(team \? \[team\] : \[\]\)\.concat\(own \? \[own\] : \[\], voices/);
assert.match(playbackLaunch, /yummyPlayerOptions\(card, voices, group\)/);
assert.match(settingsSource, /yani_display_sources_title/);
assert.match(ui, /vk: 'VK'/);
assert.match(playbackLaunch, /isVkPlaybackSource\(url, group\)[\s\S]{0,200}vk_stream_unavailable/);
assert.match(ui, /if \(sourceId === 'cvh'\) \{[\s\S]{0,160}return isAndroidPlatform\(\)/);
assert.match(playbackLaunch, /isCvhPlaybackSource\(url, group\)[\s\S]{0,260}cvh_stream_unavailable/);
assert.match(i18n, /messages\.ru\.vk_stream_unavailable/);
assert.match(i18n, /messages\.en\.vk_stream_unavailable/);
assert.match(i18n, /messages\.uk\.vk_stream_unavailable/);
assert.match(i18n, /messages\.ru\.cvh_stream_unavailable/);
assert.match(i18n, /messages\.en\.cvh_stream_unavailable/);
assert.match(i18n, /messages\.uk\.cvh_stream_unavailable/);
assert.doesNotMatch(i18n, /cvh_internal_android_unavailable/);
assert.match(playbackLaunch, /function registerAndroidDirectVideoTube\(\)/);
assert.match(playbackLaunch, /Lampa\.PlayerVideo\.registerTube\(tube\)/);
assert.match(settingsSource, /sibnet: 'sibnet_source_description'/);
assert.match(i18n, /messages\.ru\.sibnet_source_description/);
assert.match(i18n, /messages\.en\.sibnet_source_description/);
assert.match(i18n, /messages\.uk\.sibnet_source_description/);
assert.doesNotMatch(ui, /name: 'yani_api_check'/);
assert.doesNotMatch(ui, /name: 'yani_api_settings_title'/);
assert.doesNotMatch(ui, /values: \{last: t\('player_last'\), ask: t\('player_ask'\), lampa: t\('watch_internal_lampa'\)/);

['ru', 'en', 'uk'].forEach((language) => {
    ['display_sources', 'display_sources_description', 'source_visibility_description', 'no_enabled_sources'].forEach((key) => {
        assert.match(i18n, new RegExp('messages\\.' + language + '\\.' + key + '\\s*='));
    });
});

console.log('source visibility contract checks passed');
