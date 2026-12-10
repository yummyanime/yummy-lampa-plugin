const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const sandbox = {window: {}, Promise, console};
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/screens/ui-list-import.js'), 'utf8'), sandbox);
const Import = sandbox.window.LampaYaniListImport;

const rate = (id, status, score) => ({status, score, anime: {id}});
const entries = Import.normalizeRates([
    rate(1, 'watching', 0), rate(2, 'completed', 9), rate(3, 'on_hold', 0), rate(4, 'dropped', 3),
    rate(5, 'planned', 0), rate(5, 'planned', 0), {status: 'completed', anime: null}, rate(6, 'unknown', 1)
]);
assert.strictEqual(JSON.stringify(entries.map((e) => [e.id, e.list])), '[[1,0],[2,2],[3,5],[4,3],[5,1]]');

// Titles already listed and titles YummyAnime lacks are left out; no score is
// sent when there is none.
const plan = Import.plan(entries, {1: 101, 2: 102, 3: 103, 4: 104}, {103: true});
assert.strictEqual(JSON.stringify(plan.animes), '[{"id":101,"list":0},{"id":102,"list":2,"rate":9},{"id":104,"list":3,"rate":3}]');
assert.strictEqual(plan.kept, 1);
assert.strictEqual(plan.missing, 1);

const sent = [];
const asked = [];
let finished;
const done = new Promise((resolve) => { finished = resolve; });
const flow = Import.create({
    t: (key) => key,
    fetch: (url) => Promise.resolve({ok: true, json: () => Promise.resolve(
        url.indexOf('anime_rates') > 0 ? [rate(1, 'planned', 0), rate(2, 'completed', 7)] : {id: 9})}),
    authorized: () => true,
    userId: () => Promise.resolve(55),
    userLists: () => Promise.resolve({response: [{anime_id: 101, user: {list: {list: {id: 2}}}}]}),
    catalog: (params) => {
        assert.strictEqual(params.shikimori_ids, '1,2');
        return Promise.resolve({response: [
            {anime_id: 101, remote_ids: {shikimori_id: 1}}, {anime_id: 102, remote_ids: {shikimori_id: 2}}
        ]});
    },
    add: (userId, animes) => { sent.push([userId, JSON.stringify(animes)]); return Promise.resolve(); },
    input: () => {},
    select: (params) => { asked.push(params.items[0].title); assert.strictEqual(sent.length, 0, 'nothing before the confirmation'); params.onSelect(params.items[0]); },
    notify: (message) => finished(message),
    loading: () => {},
    lastNickname: () => '',
    remember: () => {},
    changed: () => {}
});
flow.run('someone');
done.then((message) => {
    assert.strictEqual(message, 'import_done');
    assert.strictEqual(asked.length, 1);
    assert.strictEqual(JSON.stringify(sent), JSON.stringify([[55, '[{"id":102,"list":2,"rate":7}]']]));
    console.log('list import tests passed');
}).catch((error) => {
    console.error(error);
    process.exit(1);
});
