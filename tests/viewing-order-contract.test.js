const assert = require('assert');
const fs = require('fs');

const detail = fs.readFileSync('src/screens/ui-detail.js', 'utf8');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

// Viewing order follows the site: type, relation and year in one line, the
// viewer's own list marks, the page's own title marked, a count with a switch
// that hides OVA/ONA/specials, and the community rating as a pill.
assert.match(detail, /mediaTypeLabels\(entry\.type\)/);
assert.match(detail, /\[type && type\.short, relation, related\.release_date\]/);
assert.match(detail, /'— ' \+ meta/);
assert.match(detail, /entry\.user && entry\.user\.list/);
assert.match(detail, /state\.is_fav/);
assert.match(detail, /yani-detail__order-item--current/);
assert.match(detail, /Number\(entry\.anime_id\) === Number\(data\.yani_id\)/);
assert.match(detail, /ova: true, ona: true, special: true/);
assert.match(detail, /yani_order_hide_extras/);
assert.match(detail, /createViewingOrder\(data, deps, \{\s*listIcon: detailListIcon,/);
assert.match(detail, /announcement/);
// Two decimals, as the site shows them (8.56), and no "YA" prefix in the pill.
assert.match(detail, /value\.toFixed\(2\)/);
['ru', 'en', 'uk'].forEach((language) => {
    assert.match(i18n, new RegExp('messages\\.' + language + '\\.order_total = '));
    assert.match(i18n, new RegExp('messages\\.' + language + '\\.order_hide_extras = '));
});
assert.match(css, /\.yani-detail__order-item--hidden \{ display: none; \}/);
assert.match(css, /\.yani-detail__order-item--current \.yani-detail__order-name \{ color: #3cce7b; \}/);
assert.match(css, /\.yani-detail__order-rating\.yani-rating--high \{ background: #3cce7b;/);
assert.match(css, /\.yani-detail__order \{[^}]*border-radius: \.6em;/);

const bind = require('vm').runInNewContext('(' + detail.match(/function bindOrderAction[\s\S]*?\n        }/)[0] + ')');
let activate, calls = 0;
bind({on(events, fn) { activate = type => fn({type}); }}, 'order', () => calls++);
activate('click');
activate('hover:enter');
assert.strictEqual(calls, 1);
activate('hover:enter');
activate('click');
assert.strictEqual(calls, 2);
activate('hover:enter');
activate('hover:enter');
assert.strictEqual(calls, 4);

console.log('viewing order contract checks passed');
