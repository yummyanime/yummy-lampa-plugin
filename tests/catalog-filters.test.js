const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'ui-catalog-filters.js'), 'utf8');
const context = {window: {}, Date};
vm.runInNewContext(source, context);

const filters = context.window.LampaYaniCatalogFilters;
const t = key => key === 'catalog_filter_older' ? 'Before {year}' : key;
const definitions = filters.definitions(t, 2026);
assert.strictEqual(definitions.length, 5);
assert.deepStrictEqual(Array.from(definitions, field => field.key), ['type', 'status', 'year', 'season', 'age']);

let params = {limit: 30, sort: 'top', offset: 90};

// 0.65.15: the viewer's own lists can be left out, once signed in.
const lists = filters.definitions(t, 2026, true)[5];
assert.strictEqual(lists.key, 'lists');
const without = filters.apply({types: 'tv', offset: 60}, lists, '0,2,3');
assert.strictEqual(without.exclude_list, '0,2,3');
assert.strictEqual(without.offset, 0);
assert.strictEqual(filters.selected(lists, without).key, 'started');
assert.strictEqual(filters.activeCount(without), 2);
assert.notStrictEqual(filters.signature(without), filters.signature({types: 'tv'}));
assert.strictEqual('exclude_list' in filters.apply(without, lists, ''), false);
assert.strictEqual('exclude_list' in filters.clear(without), false);
params = filters.apply(params, definitions[0], 'tv');
assert.strictEqual(params.types, 'tv');
assert.strictEqual(params.offset, 0);
params = filters.apply(params, definitions[1], 'ongoing');
assert.strictEqual(params.status, 'ongoing');
params = filters.apply(params, definitions[2], {from_year: 2024, to_year: 2026});
assert.strictEqual(params.from_year, 2024);
assert.strictEqual(params.to_year, 2026);
params = filters.apply(params, definitions[3], '1');
assert.strictEqual(params.season, '1');
assert.strictEqual(filters.selected(definitions[3], params).key, 'winter');
assert.strictEqual(filters.activeCount(params), 4);
assert.strictEqual(filters.selected(definitions[2], params).key, 'last3');
assert.strictEqual(filters.signature(params), 'tv-ongoing-2024-2026-1');

// Single years: from next year down to 1960, then everything older.
const years = definitions[2].values;
const oneYear = years.find(item => item.title === '2024');
const single = filters.apply(params, definitions[2], oneYear.value);
assert.strictEqual(single.from_year, 2024);
assert.strictEqual(single.to_year, 2024);
assert.strictEqual(single.season, '1', 'the season stays');
assert.strictEqual(filters.selected(definitions[2], single).title, '2024');
assert.strictEqual(filters.activeCount(single), 4);
assert.strictEqual(years.filter(item => /^\d{4}$/.test(item.title)).map(item => item.title).join(), Array.from({length: 68}, (value, index) => 2027 - index).join());
assert.strictEqual(years[years.length - 1].value.to_year, 1959);
assert.strictEqual(years[years.length - 1].title, 'Before 1960');
assert.strictEqual(new Set(years.map(item => item.key)).size, years.length);

params = filters.apply(params, definitions[0], '');
params = filters.apply(params, definitions[1], '');
params = filters.apply(params, definitions[2], null);
params = filters.apply(params, definitions[3], '');
assert.strictEqual(filters.selected(definitions[3], params).key, 'all');
assert.strictEqual(filters.activeCount(params), 0);
assert.strictEqual(Object.prototype.hasOwnProperty.call(params, 'types'), false);
assert.strictEqual(Object.prototype.hasOwnProperty.call(params, 'season'), false);
assert.strictEqual(Object.prototype.hasOwnProperty.call(params, 'status'), false);
assert.strictEqual(Object.prototype.hasOwnProperty.call(params, 'from_year'), false);
assert.strictEqual(Object.prototype.hasOwnProperty.call(params, 'to_year'), false);

const cleared = filters.clear({limit: 30, types: 'movie', status: 'released', season: '4', from_year: 2020, to_year: 2026, offset: 90});
assert.strictEqual(filters.activeCount(cleared), 0);
assert.strictEqual(cleared.limit, 30);
assert.strictEqual(cleared.offset, 0);

// Age rating: the API takes several of its values separated by commas.
const age = definitions[4];
assert.strictEqual(age.values.map(item => item.value).join('|'), '|1,2|1,2,3|1,2,3,4');
const teen = filters.apply({limit: 30, offset: 60}, age, '1,2,3');
assert.strictEqual(teen.min_age, '1,2,3');
assert.strictEqual(teen.offset, 0);
assert.strictEqual(filters.selected(age, teen).key, 'teen');
assert.strictEqual(filters.activeCount(teen), 1);
assert.strictEqual(filters.signature(teen), 'all-all-any-any-all-age123');
assert.strictEqual('min_age' in filters.apply(teen, age, ''), false);
assert.strictEqual('min_age' in filters.clear(teen), false);

console.log('Catalog filters tests passed');
