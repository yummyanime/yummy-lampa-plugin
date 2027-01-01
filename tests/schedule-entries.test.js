const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// Which episodes of a title stand in the schedule, by the rule of the site.

const context = {console, setTimeout, clearTimeout};
context.window = context;
vm.runInNewContext(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), context);
const now = Date.UTC(2026, 11, 30, 12);
const day = 86400000;
const at = (offset) => (now + offset * day) / 1000;
const entries = (episodes) => context.LampaYaniUiUtils.scheduleEntries({episodes}, now)
    .map((entry) => [Math.round((entry.timestamp - now) / day * 10) / 10, entry.episode, entry.aired, entry.late].join(' ')).join(', ');

assert.strictEqual(entries({aired: 5, count: 12, prev_date: at(-3), next_date: at(4)}), '-3 5 true false, 4 6 false false');
// The finale stays in its day once its time has come, and is not episode 13.
assert.strictEqual(entries({aired: 12, count: 12, prev_date: at(-6), next_date: at(1)}), '-6 12 true false, 1 12 false false');
assert.strictEqual(entries({aired: 12, count: 12, prev_date: at(-7.5), next_date: at(-0.5)}), '-7.5 12 true false, -0.5 12 true true');
// One date in both fields is one episode.
assert.strictEqual(entries({aired: 3, count: 12, prev_date: at(-1), next_date: at(-1)}), '-1 3 true false');
// A premiere not counted yet; an old placeholder; a "previous" date ahead.
assert.strictEqual(entries({aired: 0, count: 12, prev_date: 0, next_date: at(-1)}), '-1 1 true true');
assert.strictEqual(entries({aired: 0, count: 0, prev_date: at(-300), next_date: 0}), '');
assert.strictEqual(entries({aired: 1, count: 12, prev_date: at(2), next_date: at(2)}), '2 2 false false');
assert.strictEqual(entries(null), '');

// 1 January 00:00 UTC without an episode out means "some time that year".
const year = Date.UTC(2027, 0, 1) / 1000;
const on = (episodes, time) => context.LampaYaniUiUtils.scheduleEntries({episodes}, time).map((entry) => entry.timestamp / 1000 + ' ' + entry.episode).join();
const newYear = year * 1000 + 3600000;
[now, newYear].forEach((time) => assert.strictEqual(on({aired: 0, count: 0, prev_date: 0, next_date: year}, time), ''));
assert.strictEqual(on({aired: 0, count: 0, prev_date: year, next_date: year + 777600}, newYear), (year + 777600) + ' 1', 'the real date stays');
assert.strictEqual(on({aired: 0, count: 12, prev_date: 0, next_date: year + 1500}, newYear), (year + 1500) + ' 1', 'a premiere with a time');
assert.strictEqual(on({aired: 4, count: 12, prev_date: year - 604800, next_date: year}, now), (year - 604800) + ' 4,' + year + ' 5', 'a running title');
['src/screens/ui-recommendations.js', 'src/screens/ui-updates.js'].forEach((file) => {
    assert.match(fs.readFileSync(file, 'utf8'), /LampaYaniUiUtils\.releaseDates\(episodes\)/);
});

// Three weeks from the Monday of the last one, as on the site, or five.
const schedule = fs.readFileSync('src/screens/ui-schedule.js', 'utf8');
assert.match(schedule, /rangeStart\.setDate\(rangeStart\.getDate\(\) - 7\);/);
assert.match(schedule, /offset < weekCount\(\) \* 7; offset\+\+/);
assert.match(schedule, /return Number\(value\) === 5 \? 5 : 3;/);
assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /name: 'yani_schedule_weeks',[\s\S]{0,160}default: '3'/);

console.log('schedule entries checks passed');
