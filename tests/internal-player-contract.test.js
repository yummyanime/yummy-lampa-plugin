const assert = require('assert');
const fs = require('fs');

const source = fs.readFileSync('src/ui.js', 'utf8');
const playbackLaunch = fs.readFileSync('src/playback/ui-playback-launch.js', 'utf8');
const settingsSource = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
const watcher = fs.readFileSync('src/playback/ui-playback-watcher.js', 'utf8');
const streamResolver = fs.readFileSync('src/playback/stream-resolver.js', 'utf8');
const menu = fs.readFileSync('src/playback/ui-playback-menu.js', 'utf8');
const start = playbackLaunch.indexOf('function playInternalDirectVideo');
const end = playbackLaunch.indexOf('* Plays a stream in the LG system player', start);
const internalPlayback = playbackLaunch.slice(start, end > start ? end : start + 4000);

assert.ok(start >= 0, 'internal playback implementation must exist');
assert.ok(internalPlayback.includes("Lampa.Player.runas('lampa')"), 'internal playback must force the Lampa engine');
assert.ok(
    internalPlayback.indexOf("Lampa.Player.runas('lampa')") < internalPlayback.indexOf('Lampa.Player.play(native.current)'),
    'the Lampa engine must be selected before playback starts'
);
assert.ok(playbackLaunch.includes('LampaYaniUiUtils.internalPlayerItem'), 'internal playback must preserve normalized stream metadata');
assert.match(playbackLaunch, /function internalPlayerExtensionHint/);
assert.match(playbackLaunch, /function internalPlayerExtensionHint[\s\S]{0,260}isVkPlaybackSource/,
    'Android VK playback should receive an HLS or MP4 extension hint');
assert.match(playbackLaunch, /function internalPlayerExtensionHint[\s\S]{0,360}isCvhPlaybackSource/,
    'Android CVH playback should receive an MP4 extension hint');
assert.match(playbackLaunch, /extensionHint: extensionHint/);
assert.match(playbackLaunch, /extension: extensionHint/);
assert.match(playbackLaunch, /extensionHint === 'm3u8' \? 'application\/vnd\.apple\.mpegurl'/);
assert.doesNotMatch(playbackLaunch, /function internalPlayerQuality/,
    'the internal player must not cap the source quality');
assert.doesNotMatch(playbackLaunch, /function internalPlayerSourceUrl/,
    'the internal player must not replace the selected stream with a lower-quality URL');
assert.match(playbackLaunch, /function registerAndroidDirectVideoTube\(\)/);
assert.match(playbackLaunch, /Lampa\.PlayerVideo\.registerTube\(tube\)/,
    'CVH and VK playback must use Lampa\'s supported custom video-tube API');
assert.match(playbackLaunch, /okcdn\\\.ru[\s\S]{0,140}yani\\\.\(\?:mp4\|m3u8\)/,
    'the adapter must only claim resolver-confirmed OK CDN MP4 or HLS URLs');
assert.match(source, /registerAndroidDirectVideoTube\(\);/,
    'the Android direct-video adapter must be registered during plugin startup');
const tubeStart = source.indexOf('function registerAndroidDirectVideoTube');
const tubeEnd = source.indexOf('\n    function internalPlayerPlaylistItem', tubeStart);
const tubeSource = source.slice(tubeStart, tubeEnd);
assert.doesNotMatch(tubeSource, /crossorigin\s*=/i,
    'the direct video element must not enable CORS mode because the CDN omits ACAO');
assert.doesNotMatch(menu, /internalPlayerAvailable|canInternal/,
    'CVH must not be hidden from the internal-player picker');
assert.match(playbackLaunch, /function resolveInternalStream\(video\) \{[\s\S]{0,120}if \(url && isExternalPlayableUrl\(url, video\)\) return Promise\.resolve\(url\);/,
    'resolved streams without a filename extension must remain playable in the internal playlist');
assert.ok(playbackLaunch.includes('isExternalPlayableUrl(current && current.url, current && current.source)'), 'the internal player must accept a resolver-confirmed CVH stream');
assert.match(playbackLaunch, /isCvhPlaybackSource\(url, group\)[\s\S]{0,260}cvh_stream_unavailable/,
    'a failed CVH resolution must show a source-specific error');
assert.match(playbackLaunch, /isCvhPlaybackSource\(url, group\) && Number\(error && error\.status\) !== 403\)/,
    'a CVH refusal must fall through to the embedded page of the site');
assert.ok(!playbackLaunch.includes("playInternalPlayer(current, playlist) || openExternalPlayer(current, playlist, card)"), 'internal mode must not silently fall back to an external player');
assert.doesNotMatch(source, /yani_player_preference', 'last'\) === 'lampa'\) return 'internal'/);
assert.match(source, /function migrateLegacyPlayerPreference/);
assert.match(source, /yani_source_/);
assert.match(settingsSource, /display_sources/);
assert.match(settingsSource, /yani_playback_target_locked/);
assert.match(settingsSource, /player_preference_non_android/);
// Android and webOS both have a player to hand a stream to; every other
// platform keeps the internal one.
assert.match(source, /function externalPlayerAvailable\(\) \{\s*return isAndroidPlatform\(\) \|\| isWebOsPlatform\(\);/);
assert.match(source, /if \(!externalPlayerAvailable\(\)\) return 'internal'/);
assert.match(settingsSource, /if \(externalPlayerAvailable\(\)\) \{[\s\S]{0,120}addParam\(\{[\s\S]{0,400}yani_playback_target/);
// The LG system player is launched by Lampa itself and reads only
// `timeline.time` as the start position.
assert.match(playbackLaunch, /function openWebOsPlayer\(current, playlist, card\)/);
assert.match(playbackLaunch, /Lampa\.Player\.runas\('webos'\);\s*Lampa\.Player\.play\(item\);/);
assert.match(playbackLaunch, /item\.timeline = \{[\s\S]{0,240}time: time,/, 'the webOS player must start where the viewer stopped');
assert.match(playbackLaunch, /if \(isWebOsPlatform\(\)\) return openWebOsPlayer\(current, playlist, card\);/);
// VK links are signed for the requesting User-Agent; CVH links asked for by
// the TV's page are served to media players too (checked 2026-12-13).
assert.match(playbackLaunch, /!isCvhPlaybackSource\(origin \|\| current\.url, group\) && isVkPlaybackSource\(origin \|\| current\.url, group\)[\s\S]{0,160}playInternalPlayer\(current, playlist\)/,
    'only VK must stay in the internal player on webOS');
assert.match(menu, /isPlaybackSourceEnabled\(playbackSourceId\(voice\.group\)\)/);
assert.match(menu, /t\('source'\)/);
assert.match(menu, /t\('no_enabled_sources'\)/);

console.log('internal-player contract tests passed');

// The built-in engine is always the one used for internal playback: letting a
// stream with headers fall through to the globally configured player was what
// broke CVH and VK, whose headers are optional. What a stream that genuinely
// needs its headers gets is a warning, decided by a flag the resolver sets.
assert.match(playbackLaunch, /Lampa\.Player\.runas\('lampa'\);\s*Lampa\.Player\.play\(native\.current\);/,
    'internal playback must always use the built-in engine');
assert.match(playbackLaunch, /function needsRequestHeaders\(item\)[\s\S]{0,400}yani_stream_headers_required/,
    'the requirement must come from the resolver flag, not from the mere presence of headers');
assert.match(watcher, /listener\.follow\('error', state\.playerErrorHandler\)/,
    'the internal player must observe fatal stream errors');
assert.match(watcher, /function recoverInternalPlayback\(/,
    'an interrupted signed stream must have a recovery path');
assert.match(watcher, /LampaYaniStreamResolver\.resolve\(origin, \{force: true, preferredQuality: preferredQuality\}\)/,
    'recovery must bypass a stale signed-stream cache');
assert.match(watcher, /function activeStreamQuality\(context, state\)/,
    'recovery must detect the quality that is actually playing');
assert.match(streamResolver, /preferredQuality && qualities\[preferredQuality\]/,
    'CVH failover must keep the selected quality when it is still available');
assert.match(watcher, /INTERNAL_PLAYBACK_RECOVERY_LIMIT = 3/,
    'signed streams should receive the same bounded three-attempt recovery budget as YummyTV');
assert.match(watcher, /state\.recoveryAttempts >= INTERNAL_PLAYBACK_RECOVERY_LIMIT/,
    'fatal-error recovery must stop after the shared attempt budget is exhausted');
assert.match(watcher, /state\.recoveryAttempts >= INTERNAL_PLAYBACK_RECOVERY_LIMIT\) return offerAnotherSource\(generation, context, state\)/,
    'the CVH stall watchdog must use the same bounded recovery budget');
// Lampa's internal player resumes only from `timeline.time` and ignores the
// playlist item's `time`, so a refreshed stream restarted the episode from zero
// on every recovery. The relaunched watcher must seek back itself.
assert.match(watcher, /context\.selected\.yani_resume_seek = Math\.floor\(position\);/,
    'recovery must remember where the interrupted stream stopped');
assert.match(watcher, /resumeSeek: Number\(context\.selected && context\.selected\.yani_resume_seek \|\| 0\)/,
    'the relaunched watcher must pick the resume position up');
assert.match(watcher, /if \(state\.resumeSeek > 0 && duration > 0\) \{[\s\S]{0,1000}video\.currentTime = resumeTo;/,
    'the relaunched watcher must seek the recovered stream back');
const seekAt = watcher.indexOf('if (state.resumeSeek > 0 && duration > 0)');
const storeAt = watcher.indexOf('storeObservedPlayback(generation, context, state, {current: position, duration: duration}, finalState);');
assert.ok(seekAt > 0 && storeAt > seekAt, 'the seek must happen before the restart is recorded as progress');
// The same seek resumes an episode opened from the title card: Lampa would
// otherwise start it from zero. A finished episode is watched again from the
// start; a recovered stream always returns to where it broke.
assert.match(playbackLaunch, /selected\.yani_resume_seek = Math\.max\(0, Math\.floor\(Number\(selected\.watched && selected\.watched\.end_time \|\| 0\)\)\);/,
    'a deliberate launch must resume from the saved position');
assert.match(watcher, /var nearEnd = state\.resumeKind !== 'recovery' && state\.resumeSeek >= duration \* 0\.9;/,
    'a finished episode must not resume at its end');
assert.match(watcher, /if \(!nearEnd && resumeTo > 10 && position < resumeTo - 5\)/);
// The per-outage budget refills after healthy playback, so a stream that keeps
// failing needs an overall cap or it is refreshed forever.
assert.match(watcher, /INTERNAL_PLAYBACK_RECOVERY_TOTAL_LIMIT = 8/, 'recoveries per episode must be capped');
assert.match(watcher, /yani_internal_recovery_total \|\| 0\) >= INTERNAL_PLAYBACK_RECOVERY_TOTAL_LIMIT\) return offerAnotherSource\(generation, context, state\);/,
    'the overall cap must stop further recoveries');
assert.match(playbackLaunch, /if \(!options\.recovery\) \{[\s\S]{0,200}yani_internal_recovery_total = 0;/,
    'a deliberate launch must start with a clean recovery state');
assert.match(watcher, /INTERNAL_PLAYBACK_RECOVERY_READY_SECONDS = 3/,
    'successful advancing playback should be confirmed before the retry budget is reset');
assert.match(watcher, /context\.selected\.yani_internal_recovery = 0/,
    'a recovered stream must receive a fresh budget for a later unrelated interruption');
assert.match(watcher, /CVH_STARTUP_STALL_MS = 18000/,
    'CVH playback must detect a stream that never starts');
assert.match(watcher, /CVH_PLAYBACK_STALL_MS = 15000/,
    'CVH playback must detect a stream that stops advancing');
assert.match(watcher, /isCvhPlaybackSource\(videoResolverUrl\(context\.selected\), context\.group\)/,
    'the stall watchdog must be limited to CVH');
assert.match(watcher, /startupStalled \|\| playbackStalled[\s\S]{0,240}recoverInternalPlayback/,
    'a detected CVH stall must use the bounded recovery path');
assert.match(watcher, /watched\.end_time = Math\.floor\(position\)/,
    'recovery must resume from the last observed position');
assert.ok(!/function needsRequestHeaders\(item\)[\s\S]{0,400}Object\.keys\(headers\)/.test(playbackLaunch),
    'the presence of headers alone must not count as a requirement');

// A stream that breaks off in its last two seconds has ended: the next
// episode starts instead of a recovery of the finished one.
assert.match(watcher, /var END_ERROR_SECONDS = 2;/);
assert.match(watcher, /function recoverInternalPlayback\([\s\S]{0,320}endedWithError\(generation, context, state, event\)\) return;[\s\S]{0,200}INTERNAL_PLAYBACK_RECOVERY_LIMIT/,
    'the end of the episode is checked before a recovery is counted');

{
    const launchSource = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'playback', 'ui-playback-launch.js'), 'utf8');
    const playerSource = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'playback', 'ui-player.js'), 'utf8');
    // CVH's player script needs `??`: old TV browsers get a message, not a black page.
    assert.match(launchSource, /new Function\('var a = null; return a \?\? 1;'\)/);
    assert.match(launchSource, /error\.name === 'SyntaxError'/);
    // The site's page refuses frames of file:// pages (the LG webOS app).
    assert.match(launchSource, /window\.location\.protocol === 'file:'\) return \(cvhPageSupport = false\)/);
    // The player covers Lampa's notices, so it closes before the message.
    assert.match(playerSource, /close\(\);\s*if \(failed\) failed\(\);\s*else Lampa\.Noty\.show\(t\('cvh_page_silent'\)\)/);
    assert.match(launchSource, /!cvhPagePlayable\(\)\) \{\s*return failed\('cvh_device_unsupported'\)/);
    assert.match(playerSource, /if \(remoteKind === 'cvh'\) watchSilence\(\);/);
    assert.match(playerSource, /Lampa\.Noty\.show\(t\('cvh_page_silent'\)\)/);
    assert.match(playerSource, /function onPageMessage[\s\S]{0,200}stopSilenceWatch\(\);/);
}
