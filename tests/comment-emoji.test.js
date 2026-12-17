const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const context = {Lampa: {Storage: {get: () => false}}};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ui-utils.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'ui-comments.js'), 'utf8'), context);
const comments = context.window.LampaYaniComments.create({t: (key) => key, locale: () => 'ru', select: () => {}, snapshot: () => ({})});

// The site's pack and Twemoji.
const pack = comments.emojify('ну :popcorn: и :unknown:');
assert.ok(pack.includes('src="https://en.yummyani.me/assets/Popcorn.avif"'), pack);
assert.ok(pack.includes(':unknown:'), pack);
const smile = comments.emojify('ok 😁');
assert.ok(smile.includes('/img/twitter/64/1f601.png"'), smile);
const heart = comments.emojify('❤');
assert.ok(heart.includes('/64/2764.png"') && heart.includes('2764-fe0f.png'), heart);

// Comment text is escaped before it reaches Lampa's HTML.
const item = comments.commentItem({name: '<b>x</b>', text: '<img src=x onerror=alert(1)> :love:', time: 0, likes: 2, vote: 1});
assert.ok(!item.title.includes('<b>') && !item.title.includes('<img src=x'), item.title);
assert.ok(item.title.includes('Love.avif'), item.title);
assert.strictEqual(item.yani_html, true);
assert.ok(item.subtitle.includes('/1f44d.png'), item.subtitle);

// Other Select items are escaped, and handlers get the item they built.
const utils = context.window.LampaYaniUiUtils;
let got = null;
const source = {title: '<i>t</i>', id: 7};
const safe = utils.safeSelectParams({title: 'a<b', items: [source, {title: '<u>', yani_html: true}], onSelect: (item) => { got = item; }});
assert.strictEqual(safe.title, 'a&lt;b');
assert.strictEqual(safe.items[0].title, '&lt;i&gt;t&lt;/i&gt;');
assert.strictEqual(safe.items[1].title, '<u>');
safe.onSelect(safe.items[0]);
assert.strictEqual(got, source);

// Own comment and own vote are marked.
context.LampaYaniAuth = {token: () => 'x', get: () => ({user_id: 5})};
const mineItem = comments.commentItem({name: 'me', user_id: 5, text: 'hi', time: 0, vote: -1});
assert.ok(mineItem.title.includes('yani-comment-you') && mineItem.title.includes('yani-comment-mark'), mineItem.title);
const other = comments.commentItem({name: 'x', user_id: 6, text: 'hi', time: 0});
assert.ok(!other.title.includes('yani-comment-you') && !other.title.includes('yani-comment-mark'), other.title);

console.log('comment emoji checks passed');
