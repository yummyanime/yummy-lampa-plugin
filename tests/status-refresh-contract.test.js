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
console.log('status refresh tests passed');
