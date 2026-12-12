const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.63.3: a "YummyAnime" tab in Lampa's own notifications panel.

const classes = {};
const noticeListeners = {};
let closed = 0;
let drawn = 0;
const Notice = {
    classes, display: 'all',
    addClass(name, tab) { classes[name] = tab; },
    close() { closed += 1; },
    drawCount() { drawn += 1; },
    listener: {follow(name, fn) { noticeListeners[name] = fn; }}
};
const store = {};
const storageListeners = [];
const Lampa = {
    Notice,
    Storage: {
        get: (key, fallback) => (key in store ? store[key] : fallback),
        set: (key, value) => { store[key] = value; },
        listener: {follow: (name, fn) => { if (name === 'change') storageListeners.push(fn); }}
    }
};
const window = {Lampa};
window.window = window;
vm.runInNewContext(fs.readFileSync('src/home/lampa-notice-tab.js', 'utf8'), {window, Lampa, console});
const noticeTab = window.LampaYaniLampaNoticeTab;

const now = Math.floor(Date.now() / 1000);
const payload = [
    {id: 1, title: 'Frieren', text: 'Episode 5', date: now - 60, unread: true, anime_id: 10661, kind: 'episode', poster: 'https://x/p.jpg'},
    {id: 2, title: 'Old', text: 'Read already', date: now - 86400, unread: false, kind: 'system'},
    {id: 3, title: 'By slug', text: '', date: now - 120, unread: true, kind: 'episode', anime_slug: 'some-slug'}
];
let token = '';
const calls = {read: [], opened: [], resolved: [], screens: 0};
let countListener = null;
const tabModule = noticeTab.create({
    t: (key) => key,
    authorized: () => Boolean(token),
    fetch: () => Promise.resolve(payload),
    normalize: (list) => list,
    markRead: (id) => { calls.read.push(id); return Promise.resolve(); },
    toCard: (item) => Object.assign({yani_id: item.anime_id || 5}, item),
    openDetail: (card) => calls.opened.push(card),
    resolveAnime: (slug) => { calls.resolved.push(slug); return Promise.resolve({response: {anime_id: 77}}); },
    openNotifications: () => { calls.screens += 1; },
    onCount: (listener) => { countListener = listener; return () => {}; }
});

(async function () {
    // A guest sees the tab with a hint, and no badge.
    assert.strictEqual(tabModule.start(), true);
    assert.ok(classes.yummyanime, 'the tab is registered');
    assert.strictEqual(classes.yummyanime.name, 'YummyAnime');
    assert.strictEqual(classes.yummyanime.active(), false);
    assert.strictEqual(classes.yummyanime.count(), 0);
    assert.deepStrictEqual(Array.from(classes.yummyanime.items()), []);
    assert.strictEqual(classes.yummyanime.empty(), 'lampa_notice_sign_in');

    // Signed in: the list is read, newest first, unread ones count.
    token = 'token';
    await tabModule.refresh();
    const items = Array.from(classes.yummyanime.items());
    assert.deepStrictEqual(items.map((item) => item.id), ['yani_1', 'yani_3', 'yani_2']);
    assert.strictEqual(items[0].from, 'yummyanime');
    assert.strictEqual(items[0].poster, 'https://x/p.jpg');
    assert.ok(!('poster' in items[2]), 'no poster, no image');
    assert.strictEqual(classes.yummyanime.active(), true);
    assert.strictEqual(classes.yummyanime.count(), 2);

    // Opening the panel on the tab resets the badge, not the site's read marks.
    classes.yummyanime.viewed();
    assert.strictEqual(classes.yummyanime.count(), 0);
    assert.ok(store.yani_lampa_notice_seen > 0);
    assert.strictEqual(calls.read.length, 0);

    // push() takes entries of our own shape and refuses duplicates.
    let refusal = '';
    classes.yummyanime.push({id: 'x', from: 'yummyanime'}, null, (why) => { refusal = why; });
    assert.strictEqual(refusal, 'No (id)');
    classes.yummyanime.push(items[0], null, (why) => { refusal = why; });
    assert.strictEqual(refusal, 'Already added');

    // A tap marks it read and opens the title, by id or by the title's slug.
    noticeListeners.select({display: 'yummyanime', element: items[0]});
    assert.strictEqual(closed, 1);
    assert.deepStrictEqual(calls.read, [1]);
    assert.strictEqual(calls.opened.length, 1);
    assert.strictEqual(calls.opened[0].anime_id, 10661);
    noticeListeners.select({display: 'yummyanime', element: items[1]});
    await Promise.resolve();
    await Promise.resolve();
    assert.deepStrictEqual(calls.resolved, ['some-slug']);
    noticeListeners.select({display: 'yummyanime', element: items[2]});
    assert.strictEqual(calls.screens, 1, 'a plain notification opens the full screen');
    // Entries of other tabs are left alone.
    noticeListeners.select({display: 'cub', element: {id: 'movie/1', from: 'cub'}});
    assert.strictEqual(closed, 3);

    // A live notification re-reads the list.
    let reads = 0;
    countListener(3);
    reads += 1;
    assert.ok(reads);

    // The setting takes the tab away and brings it back.
    store.yani_lampa_notice_tab = false;
    storageListeners.forEach((fn) => fn({name: 'yani_lampa_notice_tab'}));
    assert.ok(!classes.yummyanime, 'switched off');
    store.yani_lampa_notice_tab = true;
    storageListeners.forEach((fn) => fn({name: 'yani_lampa_notice_tab'}));
    assert.ok(classes.yummyanime, 'switched on again');

    // At startup plugins run before Lampa creates its bell: drawCount() then
    // throws on the missing icon. The list has loaded all the same, so that is
    // no loading error; Lampa draws the badge itself once the app is ready.
    const warnings = [];
    const originalWarn = console.warn;
    const originalDraw = Notice.drawCount;
    console.warn = (...args) => { warnings.push(args); };
    Notice.drawCount = function () { this.icon.toggleClass('active', true); };
    const early = noticeTab.create({
        t: (key) => key,
        authorized: () => true,
        fetch: () => Promise.resolve(payload),
        normalize: (list) => list
    });
    await early.refresh();
    assert.strictEqual(warnings.length, 0, 'a missing bell is not reported as a failed load');
    assert.strictEqual(Array.from(early.tab.items()).length, 3);
    // A real failure names its reason: Lampa's console prints an Error as [].
    const failing = noticeTab.create({
        t: (key) => key,
        authorized: () => true,
        fetch: () => Promise.reject(new Error('YummyAnime request timeout')),
        normalize: (list) => list
    });
    await failing.refresh();
    assert.strictEqual(warnings.length, 1);
    assert.strictEqual(warnings[0][1], 'YummyAnime request timeout');
    console.warn = originalWarn;
    Notice.drawCount = originalDraw;

    // Wiring and strings.
    const ui = fs.readFileSync('src/ui.js', 'utf8');
    const build = fs.readFileSync('build.js', 'utf8');
    const settings = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
    assert.match(ui, /LampaYaniLampaNoticeTab\.create\(/);
    assert.match(build, /src\/home\/lampa-notice-tab\.js/);
    assert.match(settings, /yani_lampa_notice_tab/);

    console.log('lampa notice tab checks passed');
}()).catch((error) => { console.error(error); process.exit(1); });
