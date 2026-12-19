const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const window = {};
window.window = window;
const context = vm.createContext(window);
vm.runInContext(fs.readFileSync('src/screens/ui-news.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('src/screens/ui-reviews.js', 'utf8'), context);
const Reviews = window.LampaYaniReviews;

const rows = Reviews.list({response: {reviews: [
    {review_id: 424, anime_id: 10661, create_date: 1716044912, author: {nickname: 'ofuser'},
        rating: {average: 10, category: {'Сюжет ': 8, 'Музыка': 10, '': 3}}, likes: {likes: 25, dislikes: 9, vote: 1},
        text_html: '<p>Мир <b>магии</b></p><p><img src="https://i.imgur.com/a.jpeg" /></p><p>Конец</p>'},
    {anime_id: 1}
]}});
assert.strictEqual(rows.length, 1, 'a row without an id cannot be opened');
assert.strictEqual(rows[0].author, 'ofuser');
assert.strictEqual(rows[0].score, 10);
assert.strictEqual(rows[0].categories.map((item) => item.name + item.score).join(), 'Сюжет8,Музыка10');
assert.strictEqual([rows[0].likes, rows[0].dislikes, rows[0].vote].join(), '25,9,1');
assert.strictEqual(Reviews.excerpt(rows[0]), 'Мир магии Конец', 'no markup or pictures in the excerpt');
assert.strictEqual(Reviews.list({response: [{review_id: 1}]}).length, 1, 'user reviews come as a plain array');
assert.strictEqual(Reviews.excerpt(Reviews.normalizeReview({review_id: 1, text_preview: '<p>Начало. true</p>'})), 'Начало.');

const long = 'Предложение номер один. '.repeat(80).trim();
const parts = Reviews.splitText(long, 600);
assert.ok(parts.length > 1 && parts.every((part) => part.length <= 600 && part.endsWith('.')));
assert.strictEqual(parts.join(' '), long, 'nothing is lost when a paragraph is cut');
assert.strictEqual(Reviews.splitText('а'.repeat(1500), 600).join('').length, 1500);

const ui = fs.readFileSync('src/ui.js', 'utf8');
assert.match(ui, /Lampa\.Component\.add\('yani_review', Review\)/);
assert.match(fs.readFileSync('src/screens/ui-detail.js', 'utf8'), /info\.append\(reviews, comments\)/, 'reviews stand before comments');
assert.match(fs.readFileSync('src/core/api.js', 'utf8'), /'\/reviews\/' \+ encodeURIComponent\(id\) \+ '\/vote'/);
console.log('reviews tests passed');
