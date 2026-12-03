const assert = require('assert');
const fs = require('fs');

// 0.62.5: the schedule can show only the viewer's own titles; the choice is kept.

const schedule = fs.readFileSync('src/screens/ui-schedule.js', 'utf8');
const ui = fs.readFileSync('src/ui.js', 'utf8');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

assert.match(schedule, /SCOPE_KEY = 'yani_schedule_scope'/);
assert.match(schedule, /Lampa\.Storage\.get\(SCOPE_KEY, 'all'\) === 'mine'/, 'the choice is read when the page opens');
assert.match(schedule, /Lampa\.Storage\.set\(SCOPE_KEY, value\)/, 'the choice is saved');
assert.strictEqual(schedule.split('Lampa.Storage.set(SCOPE_KEY').length, 2, 'a failed list request must not change the saved choice');
assert.match(schedule, /items = visibleItems\(currentItems\);/, 'every rendering, background updates included, is filtered');
assert.match(schedule, /hasClass\('yani-schedule__scope-button'\) && focusSelectedChip\(\)/);
assert.match(css, /\.yani-schedule__scope-button\.focus/);
['ru', 'en', 'uk'].forEach((lang) => {
    ['schedule_all', 'schedule_mine', 'schedule_mine_empty', 'schedule_mine_error'].forEach((key) => {
        assert.ok(i18n.indexOf('messages.' + lang + '.' + key + ' = ') >= 0, lang + '.' + key);
    });
});

// Which titles are "mine".
const source = ui.match(/function loadMyTitleIds\(fresh\) \{[\s\S]*?\n    \}/)[0];
function load(token, items) {
    return new Function('playbackHistory', 'LampaYaniAuth', 'resolveUserListsUserId', 'loadUserListsSnapshot', 'accountListDefinitions', 'filterAccountListItems',
        'var userListsSnapshot; ' + source + '; return loadMyTitleIds(true);')(
        () => ({5: {}, 7: {}}),
        {token: () => token},
        () => Promise.resolve(1),
        () => Promise.resolve(items),
        () => [{id: 0, key: 'watching'}, {id: 3, key: 'dropped'}],
        (definition, list) => list.filter((item) => item.list === definition.id)
    );
}
Promise.all([load('', []), load('token', [{anime_id: 9, list: 0}, {anime_id: 7, list: 3}])]).then(([guest, member]) => {
    assert.strictEqual(Object.keys(guest).join(), '5,7', 'without an account: the local history');
    assert.strictEqual(Object.keys(member).join(), '5,9', 'lists and history without dropped titles');
    console.log('schedule scope tests passed');
}).catch((error) => { console.error(error); process.exit(1); });
