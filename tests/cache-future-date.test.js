const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// One rule for saved copies: 0 <= age < ttl. A copy dated in the future
// (clock set back after saving) must count as stale, not fresh for days.
const sandbox = {window: {}};
vm.runInNewContext(read('src/core/config.js'), sandbox);
const isFresh = sandbox.window.LampaYaniConfig.isFresh;

const now = 1765000000000;
assert.strictEqual(isFresh(now - 1000, 60000, now), true, 'recent copy is fresh');
assert.strictEqual(isFresh(now, 60000, now), true, 'copy saved this moment is fresh');
assert.strictEqual(isFresh(now - 60000, 60000, now), false, 'ttl boundary is stale');
assert.strictEqual(isFresh(now + 1000, 60000, now), false, 'future-dated copy is stale');
assert.strictEqual(isFresh(now + 3 * 86400000, 60000, now), false, 'copy from days ahead is stale');
assert.strictEqual(isFresh(0, 60000, now), false, 'no date is stale');
assert.strictEqual(isFresh(undefined, 60000, now), false, 'missing date is stale');
assert.strictEqual(isFresh(String(now - 1000), 60000, now), true, 'stored string date works');

// The persisted caches go through the helper, not their own subtraction.
const api = read('src/core/api.js');
const ui = read('src/ui.js');
const sections = read('src/home/ui-home-sections.js');
assert.match(api, /config\.isFresh\(cached\.time, cacheTtl\)/);
assert.doesNotMatch(api, /Date\.now\(\) - cached\.time/);
assert.doesNotMatch(ui, /Date\.now\(\) - (Number\()?(cached\.updated_at|updatedAt)/);
assert.match(sections, /LampaYaniConfig\.isFresh\(item\.at, CEILING_CACHE_TTL\)/);

console.log('cache future date tests passed');
