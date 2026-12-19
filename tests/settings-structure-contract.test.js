const assert = require('assert');
const fs = require('fs');

const ui = fs.readFileSync('src/ui.js', 'utf8');
const settingsSource = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
const externalPlayer = fs.readFileSync('src/playback/ui-external-player.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

const settingsOrder = [
    "name: 'yani_settings_entry_guard'",
    "settingsSectionParam('yani_account_title'",
    "name: 'yani_account_state'",
    "settingsSectionParam('yani_interface_title'",
    "settingsSectionParam('yani_playback_title'",
    "settingsSectionParam('yani_display_sources_title'",
    "settingsSectionParam('yani_playback_services_title'",
    "settingsSectionParam('yani_lampa_card_title'",
    "settingsSectionParam('yani_home_sections_title'",
    "settingsSectionParam('yani_about_title'",
    "name: 'yani_about'",
    "name: 'yani_usage_policy'",
    "name: 'yani_repo_notice'"
].map((marker) => settingsSource.indexOf(marker));

assert.ok(settingsOrder.every((position) => position >= 0), 'every settings section must be registered');
assert.deepStrictEqual(settingsOrder, settingsOrder.slice().sort((left, right) => left - right),
    'settings sections must follow the intended TV-friendly order');
assert.match(ui, /EXPERIMENTAL_PLAYBACK_SOURCE_IDS = \['alloha', 'cvh', 'yummyplayer'\]/,
    'Alloha and CVH must be treated as experimental sources');
assert.match(ui, /if \(sourceId === 'cvh'\) \{[\s\S]{0,240}return isAndroidPlatform\(\) \|\| \(isWebOsPlatform\(\) && !fromFile\)/,
    'CVH must default to enabled on Android and on WebOS outside the file:// LG app');
assert.doesNotMatch(ui, /sourceId === 'yummyplayer'\) return/,
    'YummyPlayer must stay off by default on every platform');
assert.match(ui, /return EXPERIMENTAL_PLAYBACK_SOURCE_IDS\.indexOf\(sourceId\) < 0/,
    'other experimental sources must retain their safe disabled default');
assert.match(settingsSource, /name: storageKey, type: 'trigger', default: playbackSourceDefaultEnabled\(sourceId\)/,
    'source switches must use their safe defaults');
assert.match(settingsSource, /experimental && triggerSettingEnabled\(value, storageKey, false\)[\s\S]{0,300}source_external_support_warning/,
    'enabling an experimental source must show a compatibility warning');
assert.match(settingsSource, /if \(isAndroidTvPlatform\(\)\) \{[\s\S]{0,260}name: 'yani_yummytv_enabled', type: 'trigger', default: false/,
    'the disabled-by-default YummyTV setting must only be registered on Android TV');
assert.match(externalPlayer, /function yummyTvEnabled\(\) \{[\s\S]{0,100}if \(!isAndroidTvPlatform\(\)\) return false/,
    'stored YummyTV state must stay inactive outside Android TV');
assert.match(settingsSource, /function settingsSectionParam\(name, label, tone, first, description, component\)/,
    'settings section headers must share one non-interactive decorator');
assert.match(settingsSource, /name: 'yani_settings_entry_guard', type: 'button'[\s\S]{0,240}onChange: function \(\) \{ return false; \}/,
    'the first focus target must absorb repeated OK presses without opening another screen');
// 0.63.5: the menu keeps the account and a few everyday options; the rest is a page of its own.
assert.match(settingsSource, /name: 'yani_open_options', type: 'button'/);
// The options page is a screen of its own (component yani_settings), not a Lampa settings folder.
assert.match(settingsSource, /component: 'yani_settings'/);
assert.match(settingsSource, /function pageEntries\(/);
assert.ok(settingsSource.indexOf("name: 'yani_auto_next'") < settingsSource.indexOf("name: 'yani_open_options'"));
const menuParams = [...settingsSource.matchAll(/component: 'yani',\s*param: \{\s*name: '([a-z_]+)'/g)].map((m) => m[1]);
assert.deepStrictEqual(menuParams.sort(), ['yani_account_state', 'yani_aniskip', 'yani_auto_next', 'yani_auto_sync_progress', 'yani_language',
    'yani_menu_usage_policy', 'yani_menu_version', 'yani_open_options', 'yani_playback_target', 'yani_playback_target_locked', 'yani_settings_entry_guard'].sort(), 'the menu keeps only the essentials');
assert.match(css, /\.settings-param\.yani-settings-entry-guard\.focus/,
    'the inert entry guard must still have a clear TV focus state');
// Groups share one flat header (coral line); they no longer carry a colour each.
assert.doesNotMatch(css, /yani-settings-section--account/);
assert.match(css, /\.yani-settings-section\s*\{[\s\S]{0,180}margin-top:/,
    'settings groups must have a visible vertical separator');

assert.match(settingsSource, /yummyplayer: 'yummyplayer_beta_notice'/,
    'switching YummyPlayer on must say that it is still in development');

console.log('settings structure contract tests passed');
