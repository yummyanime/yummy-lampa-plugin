const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Tiles of feeds (New translations and the like) get the title's ratings,
// type/status/year and the account's list, without losing the feed's own data.
const root = path.join(__dirname, '..');
const sandbox = {window: {}, console, Promise, setTimeout};
sandbox.window.window = sandbox.window;
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/cards/ui-card-enrich.js'), 'utf8'), sandbox);
const api = sandbox.window.LampaYaniCardEnrich.create({decorate() {}, detail() {}, toCard: (x) => x});

assert.strictEqual(api.needsTitle({yani_id: 1}), true);
assert.strictEqual(api.needsTitle({yani_id: 1, yani_ratings: [{key: 'yummy', value: 8}], yani_type: {}, yani_status: {}}), false);
assert.strictEqual(api.needsTitle({yani_id: 1, yani_ratings: [{key: 'yummy', value: 0}], yani_type: {}, yani_status: {}}), true);

const card = {yani_id: 5, yani_update_label: '4 · Dubbing', yani_update_date: 100, yani_ratings: []};
assert.strictEqual(api.fill(card, {yani_ratings: [{key: 'yummy', value: 8}], yani_type: {shortname: 'TV'}, yani_update_label: 'other', yani_year: 2026}), true);
assert.strictEqual(card.yani_update_label, '4 · Dubbing', 'the feed label stays');
assert.strictEqual(card.yani_year, 2026);
assert.strictEqual(card.yani_ratings.length, 1);

assert.strictEqual(JSON.stringify(api.listOf({user: {list: {list: {id: 0}, is_fav: false}}})), JSON.stringify({id: 0, fav: false}));
assert.strictEqual(JSON.stringify(api.listOf({user: {list: {list: null, is_fav: true}}})), JSON.stringify({id: null, fav: true}));
assert.strictEqual(api.listOf({user: {}}), null);

const bind = fs.readFileSync(path.join(root, 'src/cards/ui-card-bind.js'), 'utf8');
assert.match(bind, /enrich\(rendered, card\)/);
assert.match(fs.readFileSync(path.join(root, 'build.js'), 'utf8'), /'src\/cards\/ui-card-enrich\.js'/);

console.log('card enrich tests passed');
