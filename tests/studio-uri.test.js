const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const api = fs.readFileSync(path.join(root, 'src/core/api.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src/ui.js'), 'utf8');
const catalog = fs.readFileSync(path.join(root, 'src/screens/ui-catalog.js'), 'utf8');

// The studio endpoint wants the slug; the deprecated `url` field is the
// website path and gave 404 when sent as is.
const source = api.match(/function studioSlug\(studio\) \{[\s\S]*?\n    \}/);
assert.ok(source, 'studioSlug helper exists');
const studioSlug = new Function(source[0] + '\nreturn studioSlug;')();

assert.strictEqual(studioSlug({id: 19, title: 'Madhouse', uri: 'madhouse', url: '/catalog/studio/madhouse'}), 'madhouse');
assert.strictEqual(studioSlug({url: '/catalog/studio/madhouse'}), 'madhouse');
assert.strictEqual(studioSlug({url: '/catalog/studio/madhouse/?x=1'}), 'madhouse');
assert.strictEqual(studioSlug('satelight'), 'satelight');
assert.strictEqual(studioSlug({}), '');
assert.strictEqual(studioSlug(null), '');

assert.match(api, /'\/anime\/studio\/' \+ encodeURIComponent\(slug\)/);
assert.match(catalog, /LampaYaniApi\.studio\(context\)/);
assert.match(ui, /LampaYaniApi\.studio\(subject\)/);
assert.doesNotMatch(catalog + ui, /LampaYaniApi\.studio\([a-z]+\.url\)/);

console.log('studio-uri tests passed');
