const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// The Status tile: the screen when the hourly copy answers, otherwise the link.

const source = fs.readFileSync('src/screens/ui-status.js', 'utf8');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
const config = fs.readFileSync('src/core/config.js', 'utf8');
const api = fs.readFileSync('src/core/api.js', 'utf8');

assert.match(config, /statusSnapshotUrl: 'https:\/\/andrewcodeman\.github\.io\/lampa_yani\/status\/status\.json'/);
assert.match(config, /statusUrl: 'https:\/\/yummystatus\.me\/'/);
assert.ok(source.indexOf('if (manual) reportRefresh(data);') >= 0);
assert.ok(source.indexOf('if (refreshing) return;') >= 0, 'repeated presses wait for the request');
['ru', 'en', 'uk'].forEach((lang) => ['status_refreshed', 'status_snapshot_same', 'snapshot_notice', 'domain_old'].forEach((key) => {
    assert.ok(i18n.indexOf('messages.' + lang + '.' + key + ' = ') >= 0, lang + '.' + key);
}));

// The screen always carries the code of the live page.
assert.match(source, /block\.append\(ring, info, siteCode\(\)\)/);
assert.match(source, /Lampa\.Utils\.qrcode\(url, qr/);

// api.status() itself, with the clock and the answer under control.
const body = /status: (function \(\) \{\s+return fetchWithRetry[\s\S]+?\n {8}\})/.exec(api)[1];
const maxAge = eval(/STATUS_MAX_AGE = ([\d *]+);/.exec(api)[1]);
function status(answer) {
    return vm.runInNewContext('(' + body + ')', {
        config: {statusSnapshotUrl: 'x'}, STATUS_WAIT: 1, STATUS_MAX_AGE: maxAge, Date, Error,
        fetchWithRetry: () => Promise.resolve({ok: answer !== null, status: 404, json: () => answer})
    })();
}
const snapshot = (age) => ({generated_at: new Date(Date.now() - age).toISOString(), default_period: '3hour', periods: {'3hour': {}}});
const refused = (promise) => promise.then(() => false, () => true);

function press(answer, options) {
    options = options || {};
    const seen = {pushed: 0, link: '', asked: 0};
    let active = {};
    const context = {
        window: {}, console: {warn() {}, error() {}}, Promise, setTimeout, clearTimeout,
        Lampa: {
            Activity: {active: () => active, push: (page) => { seen.pushed += 1; assert.strictEqual(page.component, 'yani_status'); assert.ok(!page.data); }},
            Controller: {enabled: () => ({name: 'content'})}
        },
        LampaYaniConfig: {statusUrl: 'https://yummystatus.me/'},
        LampaYaniApi: {status: () => { seen.asked += 1; return answer(); }},
        LampaYaniSupport: {show: (link) => { seen.link = link.url; }}
    };
    vm.runInNewContext(source, context);
    context.window.LampaYaniStatus.open((key) => key);
    context.window.LampaYaniStatus.open((key) => key);
    if (options.leave) active = {};
    return new Promise((resolve) => setTimeout(() => resolve(seen), 20));
}

(async function () {
    assert.ok((await status(snapshot(60 * 60 * 1000))).periods);
    assert.ok(await refused(status(snapshot(maxAge + 1000))), 'an old copy is not shown');
    assert.ok(await refused(status({generated_at: 'x', default_period: '3hour', periods: {'3hour': {}}})));
    assert.ok(await refused(status({})));
    assert.ok(await refused(status(null)), 'HTTP 404');

    const good = await press(() => Promise.resolve(snapshot(0)));
    assert.strictEqual([good.pushed, good.link, good.asked].join(), '1,,1', 'one screen for two quick presses');
    const bad = await press(() => Promise.reject(new Error('down')));
    assert.strictEqual([bad.pushed, bad.link].join(), '0,https://yummystatus.me/');
    const left = await press(() => Promise.resolve(snapshot(0)), {leave: true});
    assert.strictEqual([left.pushed, left.link].join(), '0,', 'nothing opens over another screen');
    console.log('status open tests passed');
}()).catch((error) => { console.error(error); process.exit(1); });
