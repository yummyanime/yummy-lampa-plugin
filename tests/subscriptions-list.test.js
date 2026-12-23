const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// The list of new episode subscriptions: where it comes from and how a long
// press on a title unsubscribes.

const api = fs.readFileSync('src/core/api.js', 'utf8');
assert.match(api, /subscriptions: function \(id\) \{\s*return request\('\/users\/' \+ encodeURIComponent\(id\) \+ '\/lists\/6'/, 'the server refuses /lists/subs');
assert.match(fs.readFileSync('src/screens/ui-auth.js', 'utf8'), /openSite\('auth_register', '#register'\)/);

const tile = (next) => {
    const self = {length: 1, 0: {}, removed: 0, next: () => next || {length: 0}, prev: () => ({length: 0}), closest: () => ({length: 1}), remove: () => { self.removed += 1; }};
    return self;
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

(async () => {
    const calls = [];
    const stored = {};
    const notes = [];
    const focused = [];
    let shown = null;
    let built = null;
    let refuse = false;
    const answer = (name) => (...args) => { calls.push(name + ':' + args.join('/')); return refuse ? Promise.reject(new Error('500')) : Promise.resolve({}); };
    const context = {
        console: {error() {}},
        LampaYaniUiUtils: {safeSelectParams: (params) => params},
        LampaYaniApi: {
            subscriptions: () => Promise.resolve({response: [
                {anime_id: 1, title: 'One $& title', subs: [{subscription_id: 11, dubbing: 'A', player: 'Kodik'}, {subscription_id: 12, dubbing: 'B', player: 'Kodik'}]},
                {anime_id: 2, title: 'Two', subs: [{subscription_id: 21, dubbing: 'A', player: 'Kodik'}]}
            ]}),
            removeSubscription: answer('one'),
            removeSubscriptions: answer('all')
        },
        Lampa: {
            Storage: {get: (key, fallback) => key in stored ? stored[key] : fallback, set: (key, value) => { stored[key] = value; }},
            InteractionCategory: function () { this.activity = {loader() {}}; this.build = (data) => { built = data; }; },
            Noty: {show: (text) => notes.push(text)},
            Select: {show: (params) => { shown = params; }},
            Activity: {active: () => ({component: 'yani_subscriptions'})},
            Controller: {enabled: () => ({name: 'content'}), toggle() {}, collectionSet() {}, collectionFocus: (node) => focused.push(node)}
        }
    };
    context.window = context;
    vm.runInNewContext(fs.readFileSync('src/screens/ui-account-lists.js', 'utf8'), context);
    const comp = context.LampaYaniAccountLists.subscriptions({userId: 5}, {
        t: (key) => ({unsubscribe_title: 'Q {title}', unsubscribe_dubbing: 'Off {dubbing}'})[key] || key,
        toCard: (item) => ({yani_id: item.anime_id, title: item.title}),
        cardRender() {},
        cardRenderTarget: (first, card, instance) => ({card, element: instance.tile}),
        cardRenderElement: (element) => element
    });
    comp.create();
    await settle();
    assert.strictEqual(notes.join(), 'unsubscribe_hint', 'the long press is explained');
    comp.create();
    await settle();
    assert.strictEqual(notes.join(), 'unsubscribe_hint', 'only once');
    const [one, two] = Array.from(built.results);
    const press = (card, element) => { const instance = {onMenu: null, render() {}, tile: element}; comp.cardRender({}, card, instance); instance.onMenu(); };

    const neighbor = {length: 1, 0: 'neighbor'};
    const first = tile(neighbor);
    press(one, first);
    assert.strictEqual(shown.title, 'Q One $& title');
    assert.strictEqual(shown.items.map((item) => item.title).join(), 'history_remove_cancel,Off A,Off B,unsubscribe_all_dubbings', 'Cancel is first');
    shown.onSelect(shown.items[0]);
    await settle();
    assert.strictEqual(calls.length, 0, 'Cancel changes nothing');

    shown.onSelect(shown.items[1]);
    await settle();
    assert.strictEqual(calls.join(), 'one:1/11');
    assert.strictEqual(first.removed, 0, 'another dubbing is still subscribed');
    press(one, first);
    assert.strictEqual(shown.items.length, 2, 'one dubbing left needs no "all"');

    refuse = true;
    shown.onSelect(shown.items[1]);
    await settle();
    assert.strictEqual(first.removed, 0, 'a refusal keeps the tile');
    assert.strictEqual(notes.pop(), 'subscription_error');
    refuse = false;
    shown.onSelect(shown.items[1]);
    await settle();
    assert.strictEqual(first.removed, 1);
    assert.strictEqual(focused.join(), 'neighbor');

    two.yani_subscriptions = two.yani_subscriptions.concat({subscription_id: 22, dubbing: 'B', player: 'Kodik'});
    const last = tile();
    press(two, last);
    shown.onSelect(shown.items[3]);
    await settle();
    assert.strictEqual(calls.pop(), 'all:2');
    assert.strictEqual(last.removed, 1);
    assert.strictEqual(notes.pop(), 'subscriptions_empty', 'the last title is gone');
    console.log('subscriptions list checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
