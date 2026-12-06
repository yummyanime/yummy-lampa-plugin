const assert = require('assert');
const fs = require('fs');

const detail = fs.readFileSync('src/screens/ui-detail.js', 'utf8');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

// The top of the title page is one block with label/value rows, as on the site.
assert.match(detail, /var summary = \$\('<div class="yani-detail__summary"><\/div>'\)/);
assert.match(detail, /function createDetailRow\(label, content\)/);
assert.match(detail, /createDetailRow\(t\('genres'\), createDetailGenres\(genres\)\)/);
assert.match(detail, /createDetailRow\(t\('detail_type'\)/);
assert.match(detail, /createDetailRow\(season \? t\('detail_season'\) : t\('detail_year'\)/);
assert.match(detail, /summary\.append\(actions\);\s*info\.append\(summary\);/);
// Ratings come right after the names, before the rows.
assert.ok(detail.indexOf("summary.append(createDetailRatings(") < detail.indexOf("var rows = $('<div class=\"yani-detail__credits\">"), 'ratings follow the names');
['ru', 'en', 'uk'].forEach((language) => {
    assert.match(i18n, new RegExp('messages\\.' + language + '\\.detail_type = '));
    assert.match(i18n, new RegExp('messages\\.' + language + '\\.detail_year = '));
});
// A #333 block, a little see-through so Lampa's own backdrop shows behind it.
assert.match(css, /\.yani-detail__summary \{[^}]*border-radius: \.6em;[^}]*background: rgba\(51,51,51,\.86\);/);
assert.match(css, /\.yani-detail__list-dock \{[^}]*background: rgba\(51,51,51,\.86\);/);
// Credits read as plain coral links, like the studio and director on the site.
assert.match(css, /\.yani-detail__credit \{[^}]*color: #f66;/);
// The summary line no longer tucks under the year with a negative margin.
assert.doesNotMatch(css, /\.yani-detail__episode-summary \{[^}]*margin: -/);

// The Lampa button shows a longer label only while it has focus.
assert.match(detail, /yani-detail__button-label-long[^;]*t\('open_lampa_search_long'\)/);
assert.match(css, /\.yani-detail__button-label-long \{ display: none; \}/);
assert.match(css, /\.yani-detail__button--lampa\.focus \.yani-detail__button-label-long \{ display: inline; \}/);
['ru', 'en', 'uk'].forEach((language) => assert.match(i18n, new RegExp('messages\\.' + language + '\\.open_lampa_search_long = ')));

// The season is shown with the year when it is known ("Fall 2023").
assert.match(detail, /t\('season_' \+ Number\(data\.yani_season\)\)/);
assert.match(fs.readFileSync('src/cards/ui-card-model.js', 'utf8'), /yani_season: Number\(item\.season\) \|\| 0/);
['ru', 'en', 'uk'].forEach((language) => {
    assert.match(i18n, new RegExp('messages\\.' + language + '\\.detail_season = '));
    [1, 2, 3, 4].forEach((number) => assert.match(i18n, new RegExp('messages\\.' + language + '\\.season_' + number + ' = ')));
});

console.log('detail summary contract checks passed');
