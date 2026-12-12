const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.64.14: the screen a viewer photographs for support, and the error log on it.

const stored = {yani_a: 'false', yani_b: 'x', yani_server: 'https://my.server/secret'};
const printed = [];
const context = {console: {error: (...parts) => printed.push(parts), warn() {}}, innerWidth: 1280, innerHeight: 720};
context.window = context;
context.navigator = {userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4606.128 Safari/537.36'};
context.Lampa = {Manifest: {app_version: '3.5.3'}, Platform: {get: () => 'webos'}, Storage: {get: (name, standard) => name in stored ? stored[name] : standard}};
context.LampaYaniConfig = {version: '1.2.3', build: {type: 'test', hash: 'abc'}};
vm.runInNewContext(fs.readFileSync('src/core/error-log.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('src/screens/ui-support-report.js', 'utf8'), context);

const log = context.LampaYaniErrorLog;
const own = log.console;
own.error('Someone else failed');
assert.strictEqual(log.entries().length, 0, 'only the plugin\'s own lines');
own.error('[YummyAnime Status]', new Error('no answer'));
own.error('[YummyAnime Status]', new Error('no answer'));
assert.strictEqual(printed.length, 3, 'the console still gets every line');
assert.strictEqual(log.entries().length, 1);
assert.strictEqual(log.entries()[0].text, 'Status: no answer');
assert.strictEqual(log.entries()[0].count, 2);
const token = 'eyJhbGciOiJIUzI1NiJ9abcdefghijklmnopqrstuv';
const cleaned = log.clean('GET https://cdn.example/a?token=' + token + ' me@mail.com http://192.168.1.5:8790/x ' + token);
['token=', token, 'me@mail.com', '192.168'].forEach((secret) => assert.ok(!cleaned.includes(secret), cleaned));
assert.strictEqual(log.clean('https://api.yani.tv/anime/5?x=1 https://my.server/resolve?u=1'), 'api.yani.tv/anime/5 […]', 'own servers are not named');
for (let index = 0; index < 40; index += 1) own.error('[YummyAnime] fault ' + index);
assert.ok(log.entries().length <= 12);
assert.strictEqual(log.entries()[0].text, 'fault 39', 'newest first');

const report = context.LampaYaniSupportReport.create({
    t: (name) => name,
    authorized: () => true,
    pendingChanges: () => 2,
    playbackHistory: () => ({1: {title: 'Old', number: 1, updated_at: 1}, 2: {title: 'New', number: 4, voice: 'DEEP', updated_at: 2}}),
    valueText: () => 'value',
    settings: () => [
        {param: {name: 'yani_a', type: 'trigger', default: true}, field: {name: 'A'}},
        {param: {name: 'yani_b', type: 'select', default: 'x'}, field: {name: 'B'}},
        {param: {name: 'yani_server', type: 'input', default: ''}, field: {name: 'Server'}}
    ]
});
assert.strictEqual(report.changedSettings().map((row) => row[0]).join(), 'A', 'typed values are never shown');
const rows = report.deviceRows().map((row) => row.join(' = ')).join('\n');
assert.match(rows, /1\.2\.3 · test · abc/);
assert.match(rows, /3\.5\.3 · webos/);
assert.match(rows, /webOS · Chrome 94/);
assert.match(rows, /report_waiting = 2/);
assert.match(rows, /New · episode 4 · DEEP/);

const settings = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
assert.match(settings, /name: 'yani_support_report', type: 'button'/);
assert.match(fs.readFileSync('src/ui.js', 'utf8'), /Component\.add\('yani_support_report', supportReport\.Component\)/);
const build = fs.readFileSync('build.js', 'utf8');
assert.match(build, /console = window\.LampaYaniErrorLog\.console;/);
assert.ok(build.indexOf('src/core/error-log.js') < build.indexOf('src/core/api.js'), 'the log starts before anything can fail');
assert.match(fs.readFileSync('src/screens/ui-support-report.js', 'utf8'), /scroll\.minus\(\)/);
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
['ru', 'en', 'uk'].forEach((language) => {
    ['support_report', 'support_report_description', 'report_hint', 'report_device', 'report_settings', 'report_errors', 'report_no_errors'].forEach((key) => {
        assert.ok(i18n.includes('messages.' + language + '.' + key + ' = '), language + ' ' + key);
    });
});
console.log('support report checks passed');
