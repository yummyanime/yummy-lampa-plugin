const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.62.9: YummyAnime site news.

const window = {};
window.window = window;
vm.runInNewContext(fs.readFileSync('src/screens/ui-news.js', 'utf8'), {window});
const News = window.LampaYaniNews;

const list = News.posts({response: [
    {id: 2, title: 'Kodik &amp; AniLibria', created_at: 100, content_preview: 'Line one\n\nline two', preview_image: '//static.yani.tv/a.avif'},
    {id: 0, title: 'no id'}
]});
assert.strictEqual(list.length, 1);
assert.strictEqual(list[0].title, 'Kodik & AniLibria');
assert.strictEqual(list[0].image, 'https://static.yani.tv/a.avif');
assert.strictEqual(list[0].preview, 'Line one line two');

const blocks = News.contentBlocks('<p style="x"><img src="//static.yani.tv/b.avif" alt="image" /></p><p>Мы <b>исправили</b> вход</p><p></p><p>Спасибо&nbsp;за терпение</p>');
assert.strictEqual(blocks.length, 3);
assert.strictEqual(blocks[0].image, 'https://static.yani.tv/b.avif');
assert.strictEqual(blocks[1].text, 'Мы исправили вход');
assert.strictEqual(blocks[2].text, 'Спасибо за терпение');

const ui = fs.readFileSync('src/ui.js', 'utf8');
assert.match(ui, /Lampa\.Component\.add\('yani_news', News\)/);
assert.match(ui, /LampaYaniApi\.posts\('site_news', limit, offset\)/);
const home = fs.readFileSync('src/home/ui-home.js', 'utf8');
const notifications = fs.readFileSync('src/screens/ui-notifications.js', 'utf8');
assert.doesNotMatch(home, /key: 'news', title: t\('site_news'\)/, 'site news belongs to Notifications, not a dashboard tile');
assert.doesNotMatch(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /\['news', 'site_news'\]/, 'a removed dashboard tile has no visibility setting');
assert.match(notifications, /function setMode\(next, preferred\)/);
assert.match(notifications, /fetchNews\(newsPageSize, offset\)/);
assert.match(notifications, /yani-notifications__mode/);
console.log('news tests passed');
