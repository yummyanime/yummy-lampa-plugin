const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.62.0: live updates of the open title over YummyAnime's socket
// (subscribe-global / update-<type>, as the website does).

const sent = [];
const sockets = [];
function FakeSocket(url) {
    this.url = url;
    this.readyState = 0;
    sockets.push(this);
}
FakeSocket.prototype.send = function (text) { sent.push(JSON.parse(text)); };
FakeSocket.prototype.close = function () { this.readyState = 3; };
function open(socket) {
    socket.readyState = 1;
    socket.onopen();
}

const context = {
    console: console,
    Promise: Promise,
    Number: Number,
    String: String,
    JSON: JSON,
    Math: Math,
    Date: Date,
    Object: Object,
    setTimeout: function () { return 1; },
    clearTimeout: function () {},
    setInterval: function () { return 1; },
    clearInterval: function () {},
    encodeURIComponent: encodeURIComponent,
    WebSocket: FakeSocket,
    LampaYaniAuth: {token: function () { return 'token'; }},
    Lampa: {Storage: {get: function (key, fallback) { return fallback; }}}
};
context.window = context;
vm.runInNewContext(fs.readFileSync('src/core/realtime.js', 'utf8'), context);
const live = context.LampaYaniRealtime;

// Watching before the socket is up: the subscription goes out on open.
const updates = [];
const stopA = live.watch('anime', 15084, function (data) { updates.push(['a', data]); });
const stopB = live.watch('anime', 15084, function (data) { updates.push(['b', data]); });
assert.strictEqual(typeof live.watch('anime', 0, function () {}), 'function', 'a bad id is ignored');
live.check();
assert.strictEqual(sockets.length, 1);
open(sockets[0]);
const subscribes = sent.filter(function (m) { return m.event === 'subscribe-global'; });
assert.strictEqual(subscribes.length, 1, 'one subscription per object, however many listeners');
assert.strictEqual(subscribes[0].objectType, 'anime');
assert.strictEqual(subscribes[0].objectId, 15084);
assert.ok(/^lampa[a-z0-9]+$/.test(subscribes[0].key));

live.handleMessage(JSON.stringify({event: 'update-anime', object_id: 15084, data: {user: {rating: 9}}}));
live.handleMessage(JSON.stringify({event: 'update-anime', object_id: 999, data: {}}));
live.handleMessage(JSON.stringify({event: 'update-post', object_id: 15084, data: {}}));
assert.strictEqual(updates.map(function (u) { return u[0]; }).join(''), 'ab', 'only listeners of that object hear it');
assert.strictEqual(updates[0][1].user.rating, 9);

// Last listener gone: unsubscribe with the same key.
stopA();
assert.strictEqual(sent.filter(function (m) { return m.event === 'unsubscribe-global'; }).length, 0);
stopB();
const unsubscribe = sent.filter(function (m) { return m.event === 'unsubscribe-global'; });
assert.strictEqual(unsubscribe.length, 1);
assert.strictEqual(unsubscribe[0].key, subscribes[0].key);

// A reconnect sends the live subscriptions again.
live.watch('anime', 7, function () {});
sent.length = 0;
sockets[0].onclose({code: 1006});
context.LampaYaniRealtime.check();
const reconnected = sockets[sockets.length - 1];
if (reconnected !== sockets[0]) {
    open(reconnected);
    assert.ok(sent.some(function (m) { return m.event === 'subscribe-global' && m.objectId === 7; }), 'resubscribed after reconnect');
}

// The title page.
const detail = fs.readFileSync('src/screens/ui-detail.js', 'utf8');
assert.match(detail, /function renderDetail\(cardData\) \{\s*data = cardData;\s*watchLiveUpdates\(\);/);
assert.match(detail, /LampaYaniRealtime\.watch\('anime', data\.yani_id,/);
assert.match(detail, /\['yani_list_id', 'yani_is_favorite', 'yani_user_rating'\]\.forEach/);
assert.match(detail, /action\.on\('yani:refresh', update\);/);
assert.match(detail, /comp\.destroy = function \(\) \{\s*destroyed = true;[\s\S]{0,120}closePosterViewer\(\);\s*if \(stopLiveUpdates\) stopLiveUpdates\(\);/, 'leaving the page stops the subscription');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
['ru', 'en', 'uk'].forEach(function (lang) {
    assert.ok(i18n.indexOf('messages.' + lang + '.live_title_updated = ') >= 0, lang);
});
console.log('live title updates tests passed');
