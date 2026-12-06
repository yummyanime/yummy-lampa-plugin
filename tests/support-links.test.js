const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.63.7: where to ask for help (settings page and the account screen).

const source = fs.readFileSync('src/ui/ui-support.js', 'utf8');
const context = {};
context.window = context;
vm.runInNewContext(source, context);
const support = context.LampaYaniSupport;
assert.strictEqual(support.LINKS.discord.url, 'https://discord.gg/y6XzsCwQKU');
assert.strictEqual(support.LINKS.telegram.url, 'https://t.me/YummyAnime_support');

const settings = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
const account = fs.readFileSync('src/screens/ui-account.js', 'utf8');
const build = fs.readFileSync('build.js', 'utf8');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
assert.match(build, /src\/ui\/ui-support\.js/);
assert.match(settings, /yani_support_' \+ key/);
assert.match(settings, /LampaYaniSupport\.open\(key, t\)/);
assert.match(account, /LampaYaniSupport\.choose\(t\)/);
// The support rows sit on the options page, not in the short menu.
assert.doesNotMatch(settings.slice(settings.indexOf("param: {name: 'yani_support_'") - 120, settings.indexOf("param: {name: 'yani_support_'")), /component: 'yani',/);
['ru', 'en', 'uk'].forEach((language) => {
    ['support_title', 'support_help', 'support_discord', 'support_telegram', 'support_description', 'support_scan', 'support_open'].forEach((key) => {
        assert.match(i18n, new RegExp('messages\\.' + language + '\\.' + key + ' = '), language + ' ' + key);
    });
});

console.log('support links checks passed');
