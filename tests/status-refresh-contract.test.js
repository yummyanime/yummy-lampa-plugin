const assert = require('assert');
const fs = require('fs');

// 0.62.10: the status refresh says what it brought and keeps focus on the button.

const source = fs.readFileSync('src/screens/ui-status.js', 'utf8');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
assert.ok(source.indexOf("text(deps.t('refresh_status')), 'refresh')") >= 0, 'the refresh button has a focus key');
assert.ok(source.indexOf('if (manual) reportRefresh(data);') >= 0);
assert.ok(source.indexOf('if (refreshing) return;') >= 0, 'repeated presses wait for the request');
['ru', 'en', 'uk'].forEach((lang) => ['status_refreshed', 'status_snapshot_same'].forEach((key) => {
    assert.ok(i18n.indexOf('messages.' + lang + '.' + key + ' = ') >= 0, lang + '.' + key);
}));
// The promised interval follows the schedule that publishes the snapshot.
const pages = fs.readFileSync('.github/workflows/pages.yml', 'utf8');
const hours = Number(/cron: '\d+ \*\/(\d+) \* \* \*'/.exec(pages)[1]);
assert.ok(source.indexOf('SNAPSHOT_INTERVAL = ' + hours + ' * 60 * 60 * 1000') >= 0, 'the next snapshot is announced by the real schedule');
const notices = i18n.match(/snapshot_notice(?:: | = )'[^']*'/g);
assert.strictEqual(notices.length, 3);
notices.forEach((notice) => assert.ok(notice.indexOf(' ' + hours + ' ') > 0, notice));
console.log('status refresh tests passed');
