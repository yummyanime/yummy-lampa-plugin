const assert = require('assert');
const fs = require('fs');

// The policy lives in its own module; ui.js only registers it.
const ui = fs.readFileSync('src/ui.js', 'utf8') + '\n' + fs.readFileSync('src/screens/ui-policy.js', 'utf8');
const settingsSource = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');

assert.match(ui, /Lampa\.Component\.add\('yani_policy', UsagePolicy\)/);
assert.match(settingsSource, /param: \{name: 'yani_usage_policy', type: 'button'\}/);
assert.match(ui, /function closeUsagePolicy\(/);
assert.match(ui, /yani-policy-layer/);
assert.match(ui, /function showUsagePolicy\(\)[\s\S]*Lampa\.Controller\.toggle\('yani_policy'\)/);
assert.doesNotMatch(ui, /function showUsagePolicy\(\)[\s\S]{0,500}Activity\.push/);
assert.doesNotMatch(ui, /scheduleUsagePolicy/);
assert.doesNotMatch(ui, /yani_usage_policy_revision/);
assert.match(fs.readFileSync('style.css', 'utf8'), /\.yani-policy-layer/);
assert.match(i18n, /messages\.ru\.usage_policy_legal/);
assert.match(i18n, /messages\.en\.usage_policy_legal/);
assert.match(i18n, /messages\.uk\.usage_policy_legal/);
assert.match(i18n, /Устанавливая и включая расширение/);

// The policy is told in sections: what the extension keeps, what it sends to
// whom, age ratings, deleting data and YummyAnime's own privacy policy.
const sections = ['about', 'data', 'services', 'age', 'delete', 'responsibility', 'privacy'];
['ru', 'en', 'uk'].forEach((language) => {
    sections.forEach((name) => {
        assert.match(i18n, new RegExp(`messages\\.${language}\\.usage_policy_${name}_title = '`), `${language} ${name} title`);
    });
    assert.match(i18n, new RegExp(`messages\\.${language}\\.usage_policy_privacy = '[^']*\\{site\\}pages/privacy'`), `${language} privacy link`);
});
assert.match(ui, /function usagePolicySections\(\)/);
assert.strictEqual((ui.match(/renderUsagePolicySections\(content\);/g) || []).length, 2, 'the page and the dialog show the same sections');
assert.match(ui, /yani-policy__section selector/, 'section headings are focusable for the remote');
assert.match(ui, /scrollIntoView\(\{block: 'nearest'\}\)/, 'the dialog scrolls to the focused section');
// A remote reads the text page by page: Down/Up scroll the dialog itself
// (headings alone skipped long paragraphs on TVs), Close comes at the end.
assert.match(ui, /function createReader\(viewport, root, accept, scrollBy, focus\)/);
assert.match(ui, /up: function \(\) \{ reader\.up\(\); \},\s*down: function \(\) \{ reader\.down\(\); \}/);
assert.match(ui, /box\.scrollTop = before \+ delta;/);
assert.match(fs.readFileSync('style.css', 'utf8'), /\.yani-policy-layer \.yani-policy \{ margin: 0; max-height: calc\(100vh - 4em\); overflow-y: auto; \}/);

// The {site} placeholder resolves to the site of the extension language.
const vm = require('vm');
const context = {window: {}};
context.Lampa = context.window.Lampa = {Storage: {get: (key, fallback) => (key === 'yani_language' ? 'en' : fallback), set() {}}};
vm.runInNewContext(i18n, context);
assert.strictEqual(context.window.LampaYaniI18n.t('usage_policy_privacy').slice(-36), 'https://en.yummyani.me/pages/privacy');

console.log('usage policy contract tests passed');
