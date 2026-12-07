const assert = require('assert');
const fs = require('fs');

// Template look check. The extension's own screens follow the YummyAnime site
// (en.yummyani.me): plain blocks, even corners, a soft dark shadow, no glows.
// Screens join CLEANED as they are brought to that look; each listed prefix
// must stay free of the patterns below.
const CLEANED = ['yani-home', 'yani-detail', 'yani-settings', 'yani-playback-browser', 'yani-translation-badge', 'yani-notification', 'yani-notifications', 'yani-account', 'yani-personal', 'yani-catalog', 'yani-schedule', 'yani-genre', 'yani-genres', 'yani-tile', 'yani-collection', 'yani-collections', 'yani-policy', 'yani-poster-viewer', 'yani-status', 'yani-section-state', 'yani-home__service', 'yani-auth', 'yani-user-list', 'yani-user-lists', 'yani-account-list', 'yani-card-media', 'yani-card-update', 'yani-card-list', 'yani-card-playback', 'yani-card-history', 'yani-card--fresh', 'yani-card-recommendation'];

// Comments are blanked out (newlines kept) so line numbers stay true.
const css = fs.readFileSync('style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
const rules = [];
const rulePattern = /([^{}]+)\{([^{}]*)\}/g;
let match;
while ((match = rulePattern.exec(css))) {
    const lead = match[1].match(/^\s*/)[0].length;
    rules.push({
        selector: match[1].trim().replace(/\s+/g, ' '),
        body: match[2],
        line: css.slice(0, match.index + lead).split('\n').length
    });
}

const patterns = [
    // A different radius on every corner ("blob" cards) or percentage radii.
    {name: 'uneven corners', test: (body) => {
        const value = (body.match(/border-radius:\s*([^;]+)/) || [])[1];
        if (!value) return false;
        if (/\//.test(value) || /%\s+[0-9]/.test(value)) return true;
        const parts = value.trim().split(/\s+/);
        return parts.length > 1 && new Set(parts).size > 1 && !/^0$/.test(parts[parts.length - 1]);
    }},
    {name: 'gradient background', test: (body) => /gradient\(/.test(body)},
    // Halos: a blurred shadow with no offset, or a spread ring around a dot.
    {name: 'glow shadow', test: (body) => /box-shadow:[^;]*\b0 0 [0-9.]+em rgba|box-shadow:[^;]*\b0 0 0 [0-9.]+em rgba/.test(body)},
    {name: 'glass blur', test: (body) => /backdrop-filter:\s*(?!none)/.test(body)}
];

const found = [];
CLEANED.forEach((prefix) => {
    const own = new RegExp('\\.' + prefix + '(__|--|\\b)');
    rules.filter((rule) => own.test(rule.selector)).forEach((rule) => {
        patterns.forEach((pattern) => {
            if (pattern.test(rule.body)) found.push('style.css:' + rule.line + ' ' + pattern.name + ' in ' + rule.selector.slice(0, 90));
        });
    });
});
assert.deepStrictEqual(found, [], 'template patterns left:\n' + found.join('\n'));

// The home screen draws no decoration layers.
const home = fs.readFileSync('src/home/ui-home.js', 'utf8');
assert.doesNotMatch(home, /yani-home__(waves|ambient|pulse|section-rail|intro|explore-art|tile-art|discover-mark|library-pulse-wave|service-hub-orbit|panel-chapter)/);

console.log('design pattern checks passed');
