const assert = require('assert');
const fs = require('fs');

// The title's QR code sits at the very end of the title page.

const detail = fs.readFileSync('src/screens/ui-detail.js', 'utf8');
const config = fs.readFileSync('src/core/config.js', 'utf8');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

assert.match(config, /titleLinkUrl: 'https:\/\/yani\.tv\/a'/);
assert.match(detail, /info\.append\(reviews, comments, createPhoneLink\(data\)\);\s*html\.append\(posterColumn, info\);/);
const block = detail.slice(detail.indexOf('function createPhoneLink('), detail.indexOf('function createDetailEpisodeSummary('));
assert.match(block, /LampaYaniConfig\.titleLinkUrl \+ cardData\.yani_id/);
assert.match(block, /LampaYaniSupport\.show\(\{url: url, title: 'open_on_phone'\}, t\)/);
assert.doesNotMatch(block, /LampaYaniApi/, 'the code costs no API request');
assert.match(css, /\.yani-detail__phone-qr \{[^}]*background: #fff;/);
['ru', 'en', 'uk'].forEach((language) => {
    assert.match(i18n, new RegExp('messages\\.' + language + '\\.open_on_phone = '));
});

console.log('title phone link checks passed');
