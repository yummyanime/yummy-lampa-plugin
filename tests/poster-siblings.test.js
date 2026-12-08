const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// A failed YummyAnime poster is retried in its other sizes and formats
// before any outside service is asked.
const source = fs.readFileSync(path.join(__dirname, '../src/cards/ui-media.js'), 'utf8');
const sandbox = {window: {}, console};
sandbox.window.window = sandbox.window;
vm.runInNewContext(source, sandbox);
const siblings = sandbox.window.LampaYaniMedia.posterSiblings;

assert.strictEqual(siblings('//static.yani.tv/posters/big/1636668991.webp').join(' '), [
    'https://static.yani.tv/posters/medium/1636668991.webp',
    'https://static.yani.tv/posters/full/1636668991.jpg'
].join(' '));
assert.strictEqual(siblings('https://static.yani.tv/posters/mega/5.avif?v=2').join(' '), [
    'https://static.yani.tv/posters/medium/5.webp',
    'https://static.yani.tv/posters/full/5.jpg',
    'https://static.yani.tv/posters/big/5.webp'
].join(' '));
assert.strictEqual(siblings('https://image.tmdb.org/t/p/w300/abc.jpg').length, 0);
assert.strictEqual(siblings('').length, 0);

// Outside lookups use the id names the API really has.
assert.match(source, /ids\.myanimelist_id/);
assert.match(source, /ids\.shikimori_id/);

console.log('poster siblings tests passed');
