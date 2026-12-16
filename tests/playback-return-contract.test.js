const assert = require('assert');
const fs = require('fs');

const ui = fs.readFileSync('src/ui.js', 'utf8');
const playbackLaunch = fs.readFileSync('src/playback/ui-playback-launch.js', 'utf8');
const settingsSource = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
const externalPlayer = fs.readFileSync('src/playback/ui-external-player.js', 'utf8');
const watcher = fs.readFileSync('src/playback/ui-playback-watcher.js', 'utf8');
const detail = fs.readFileSync('src/screens/ui-detail.js', 'utf8');
const menu = fs.readFileSync('src/playback/ui-playback-menu.js', 'utf8');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
const sources = ui + '\n' + menu;
assert.match(detail, /beginPlaybackNavigation\(button, scroll\.render\(\)\);[\s\S]{0,100}openTitlePlaybackOptions\(data\)/);
assert.match(menu, /function showPlaybackSelect\(params\)[\s\S]{0,1200}if \(settled\) return;[\s\S]{0,200}restorePlaybackInteraction\(\)/);
assert.match(menu, /function loadVideosForPlayback/);
assert.match(playbackLaunch, /function openEmbeddedEpisode/);
assert.doesNotMatch(ui, /function restoreExternalFocus\(\)[\s\S]{0,300}if \(playbackReturnState\.active\) \{\s*cancelExternalRestore\(\)/,
    'an active YummyTV return session must be restored, not cancelled');
assert.match(menu, /function chooseEpisode[\s\S]{0,2400}showEpisodeList\(card, group, videos, allVideos, resetItems, flags \|\| \{\}, alternatives\)/);
assert.match(menu, /function showEpisodeList[\s\S]{0,1800}showPlaybackSelect\(\{/);
assert.match(menu, /function openVideos[\s\S]{0,9500}showPlaybackSelect\(\{/);
assert.match(menu, /function showDirectPlaybackOptions[\s\S]{0,2600}showPlaybackSelect\(\{/);
assert.match(menu, /androidExternalPlayerAvailable/);
assert.match(menu, /if \(items\.length === 1\)/);
assert.match(menu, /function openTitlePlaybackOptions[\s\S]{0,900}showPlaybackSelect\(\{/);
const actionsStart = menu.indexOf('function showYummyActions(card, originElement, originCollection)');
const actionsEnd = menu.indexOf('\n        function openVideos', actionsStart);
const actionsSource = menu.slice(actionsStart, actionsEnd);
assert.ok(actionsStart >= 0 && actionsEnd > actionsStart, 'showYummyActions must exist');
assert.match(actionsSource, /beginPlaybackNavigation\(originElement, originCollection\);[\s\S]{0,100}openVideos\(card\)/);

assert.match(externalPlayer, /function prepareExternalRestore\(\)[\s\S]{0,500}var origin = playbackReturnSnapshot\(\)/);
assert.match(externalPlayer, /function cancelExternalRestore\(\)[\s\S]{0,300}externalRestoreState\.pending = false/);
assert.match(externalPlayer, /function openExternalUri[\s\S]{0,1500}cancelExternalRestore\(\);[\s\S]{0,50}return false/);
assert.match(externalPlayer, /function openAndroidAppUri[\s\S]{0,1200}cancelExternalRestore\(\);[\s\S]{0,50}return false/);
assert.match(externalPlayer, /externalRestoreState\.controller = origin\.controller/);
assert.match(externalPlayer, /externalRestoreState\.session = playbackReturnState\.session/);
assert.match(externalPlayer, /if \(!playbackReturnState\.active \|\| playbackReturnState\.session !== externalRestoreState\.session\)/);
assert.match(externalPlayer, /var snapshot = \{/);
assert.match(externalPlayer, /cancelExternalRestore\(\);\s*restorePlaybackInteraction\(snapshot/);
assert.match(externalPlayer, /restorePlaybackInteraction\(snapshot, \{timeout: 2400, interval: 120\}\)/);
assert.match(menu, /function restorePlaybackInteraction\(snapshot, options\)[\s\S]{0,500}var deadline = Date\.now\(\) \+ timeout/);
assert.match(menu, /if \(Date\.now\(\) < deadline\) restore\(interval, true\)/);
assert.match(menu, /activeController === expectedController && activeFocus && focusInCollection/);
assert.match(playbackLaunch, /Lampa\.Player\.callback\(function \(\) \{[\s\S]{0,700}restorePlaybackInteraction\(null, \{timeout: 2400, interval: 120\}\)/);
assert.match(playbackLaunch, /finishPlaybackBrowserReturn\(context\);[\s\S]{0,100}restorePlaybackInteraction/);
assert.match(menu, /function finishPlaybackBrowserReturn\(context\)/);
assert.match(menu, /activity\.component === 'yani_playback_browser'/);
assert.match(watcher, /state\.playerDestroyHandler = function \(event\)[\s\S]{0,700}!state\.advanced && !state\.recovering[\s\S]{0,260}restorePlaybackInteraction\(null, \{timeout: 2400, interval: 120\}\)/,
    'the title focus must start restoring on player destroy without waiting for the late callback');
['Lampa.Android.openPlayer', 'Android.openPlayer', 'AndroidJS.openPlayer'].forEach((bridge) => {
    const start = externalPlayer.indexOf("tryExternalOpen('" + bridge + "'");
    assert.ok(start >= 0, bridge + ' bridge must exist');
    assert.match(externalPlayer.slice(start, start + 500), /prepareExternalRestore\(\)/,
        bridge + ' must preserve focus before launching an external player');
});
assert.match(externalPlayer, /externalRestoreState\.departed/);
assert.match(externalPlayer, /function restoreExternalFocus\(\)[\s\S]{0,140}if \(!externalRestoreState\.departed\) return/,
    'focus must only be restored after a real lifecycle return, except for the bounded legacy fallback');
assert.match(externalPlayer, /externalRestoreState\.departed = true;\s*restoreExternalFocus\(\);[\s\S]{0,50}\}, 4100\)/,
    'older WebViews retain one delayed fallback');
assert.match(externalPlayer, /function externalPlaylistWindow[\s\S]{0,900}playlist\.slice\(start, start \+ limit\)/,
    'external-player payloads must contain a bounded playlist window');
assert.match(playbackLaunch, /Lampa\.Player\.callback\(function \(\) \{[\s\S]{0,120}flushPlaybackProgress\(true, context\)/);
assert.match(playbackLaunch, /playbackReturnState\.session !== session/,
    'a callback from the closing episode must not restore focus over the next player');
assert.match(settingsSource, /param: \{name: 'yani_yummytv_enabled', type: 'trigger', default: false\}/);
assert.match(externalPlayer, /Storage\.get\('yani_yummytv_enabled', false\)/);
assert.match(sources, /var beginPlaybackNavigation = playbackMenu\.beginPlaybackNavigation|function beginPlaybackNavigation/);

const settingsStart = settingsSource.indexOf("settingsSectionParam('yani_home_sections_title'");
const noticeIndex = settingsSource.indexOf("param: {name: 'yani_repo_notice', type: 'title'}");
assert.ok(settingsStart >= 0 && noticeIndex > settingsStart, 'repository notice must remain at the bottom of settings');
assert.ok(!settingsSource.slice(noticeIndex, noticeIndex + 250).includes('onChange'), 'repository notice must not be actionable');
['ru', 'en', 'uk'].forEach((language) => {
    assert.match(i18n, new RegExp(`messages\\.${language}\\.repo_notice\\s*=`));
});

console.log('playback return contract checks passed');
