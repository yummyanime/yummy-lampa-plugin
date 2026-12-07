const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// Spoilers in comments stay hidden until the comment is selected, and replies
// come as one tree.
const ui = fs.readFileSync('src/screens/ui-comments.js', 'utf8');
const wiring = fs.readFileSync('src/ui.js', 'utf8');
const detail = fs.readFileSync('src/screens/ui-detail.js', 'utf8');

const tag = ui.match(/var SPOILER_TAG = [^\n]+\n/)[0];
const hide = ui.match(/function hideSpoilers\(text\) \{[\s\S]*?\n        \}\n/)[0];
const has = ui.match(/function hasSpoiler\(text\) \{[\s\S]*?\n        \}\n/)[0];
const clean = ui.match(/function cleanCommentText\(text\) \{[\s\S]*?\n        \}\n/)[0];
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
const placeholder = i18n.match(/messages\.en\.spoiler_hidden = '([^']*)';/)[1];
const context = {
    String: String,
    t: function (key) { return {spoiler_hidden: placeholder, spoiler_label: 'hidden'}[key] || key; }
};
vm.runInNewContext(tag + has + hide + clean + 'this.hideSpoilers = hideSpoilers; this.hasSpoiler = hasSpoiler; this.cleanCommentText = cleanCommentText;', context);

// The placeholder must survive the tag cleanup that follows it: square
// brackets would be stripped as one more forum tag.
['ru', 'en', 'uk'].forEach(function (lang) {
    assert.ok(!/[[\]]/.test(i18n.match(new RegExp('messages\\.' + lang + "\\.spoiler_hidden = '([^']*)';"))[1]), lang + ' placeholder has no brackets');
});
assert.strictEqual(context.cleanCommentText(context.hideSpoilers('когда [спойлер="Спойлер"]сатока умрет[/спойлер]?')), 'когда «spoiler: hidden» ?');

function squash(text) { return text.replace(/\s+/g, ' ').trim().replace(/«/g, '[').replace(/»/g, ']'); }

assert.strictEqual(squash(context.hideSpoilers('Чую 10 серия [спойлер="Спойлер!"] Появится люцифер [/спойлер] ага')),
    'Чую 10 серия [spoiler: hidden] ага', 'a generic label is not shown');
assert.strictEqual(squash(context.hideSpoilers('[спойлер="Гаджо умер но выжил?. !"] текст [/спойлер]')),
    '[spoiler: Гаджо умер но выжил]', 'an author hint is kept as the label');
assert.strictEqual(squash(context.hideSpoilers('[спойлер="Спойлер"]рыдала [спойлер="их поцелуя"] [/спойлер] [/спойлер] конец')),
    '[spoiler: hidden] конец', 'nested spoilers are hidden as one');
assert.strictEqual(squash(context.hideSpoilers('[Спойлер ] хахах')), '[spoiler: hidden]', 'an unclosed tag hides the rest');
assert.strictEqual(squash(context.hideSpoilers('a [spoiler]b[/spoiler] c')), 'a [spoiler: hidden] c');
assert.strictEqual(squash(context.hideSpoilers('без спойлеров')), 'без спойлеров');
assert.strictEqual(context.hasSpoiler('x [спойлер=\"a\"]y[/спойлер]'), true);
assert.strictEqual(context.hasSpoiler('просто спойлер словом'), false);
assert.strictEqual(context.hasSpoiler('x [spoiler]y'), true, 'the shared regex is reset between calls');

assert.match(ui, /var hide = spoilersHidden\(\) && !revealedSpoilers\[spoilerKey\(comment\)\];/);
assert.match(ui, /if \(item\.spoiler && revealSpoiler\(item\.comment\)\)/, 'the first OK in a list opens the spoiler');
assert.match(detail, /if \(item\.spoiler && revealCommentSpoiler\(comment\)\) \{/, 'the first OK on the title page opens it in place');
assert.match(wiring, /revealCommentSpoiler: revealSpoiler,/);

// Reply tree: YummyAnime keeps a thread on one level and links replies by
// [ник] mentions, so the conversation is rebuilt from them.
assert.match(ui, /renderCommentList\(t\('replies_title'\), replyTree\(comment, comments\)/);
const treeSource = ui.match(/var REPLY_TREE_DEPTH = \d+;[\s\S]*?function replyTree\(root, replies\) \{[\s\S]*?\n        \}\n/)[0];
const treeContext = {Object: Object, Number: Number, Math: Math, String: String};
vm.runInNewContext(treeSource + 'this.replyTree = replyTree;', treeContext);
// The thread of 26053 as the server returns it: newest first.
const thread = treeContext.replyTree({id: 1, name: 'AkaneForever'}, [
    {id: 1020188, time: 50, name: 'Lusjo', text: '[ник]kiiyo_no_ocha_[/ник] какое название такой и финал'},
    {id: 1020177, time: 40, name: 'Lusjo', text: '[ник]AkaneForever[/ник] в старости.'},
    {id: 1019418, time: 30, name: 'AkaneForever', text: '[ник]kiiyo_no_ocha_[/ник] не нравится мне такой финал'},
    {id: 1019318, time: 20, name: 'kiiyo_no_ocha_', text: '[ник]AkaneForever[/ник] Ну она не умрет'},
    {id: 1019309, time: 10, name: 'Redrosepunk', text: '[ник]AkaneForever[/ник] насколько помню она не умрёт'}
]);
assert.strictEqual(thread.map(function (item) { return item.id + ':' + item._yani_depth; }).join(' '),
    '1019309:1 1019318:1 1019418:2 1020188:2 1020177:1',
    'answers to kiiyo_no_ocha_ sit under that reply, answers to the author at the top');
// The depth has a floor at the top and a ceiling below.
const chain = [];
for (let i = 0; i < 7; i++) chain.push({id: i + 2, time: i, name: 'u' + i, text: i ? '[ник]u' + (i - 1) + '[/ник] x' : 'first'});
assert.strictEqual(treeContext.replyTree({id: 1, name: 'root'}, chain).map(function (item) { return item._yani_depth; }).join(''), '1234444');
// Mentioning someone who has not written in the thread keeps the reply on top.
assert.strictEqual(treeContext.replyTree({name: 'root'}, [{id: 5, time: 1, name: 'a', text: '[ник]ghost[/ник] hi'}])[0]._yani_depth, 1);
assert.match(ui, /var branch = depth > 1 \? new Array\(depth\)\.join\('│ '\) \+ '↳ ' : depth === 1 \? '↳ ' : '';/);
console.log('comment spoiler tests passed');
