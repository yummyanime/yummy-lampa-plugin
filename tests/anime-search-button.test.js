const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.62.11: "Search anime" in the header of Lampa's Anime category.

let listener = null;
const header = [];
const opened = [];
function $() {
    const element = {
        attrs: {}, children: [],
        attr(value) { Object.assign(this.attrs, value); return this; },
        append(child) { this.children.push(child); return this; },
        text() { return this; },
        remove() { header.splice(header.indexOf(this), 1); }
    };
    return element;
}
const Lampa = {
    Listener: {follow: (name, fn) => { if (name === 'activity') listener = fn; }},
    Head: {addElement: (element, action) => { element.action = action; header.push(element); return element; }},
    Search: {open: (params) => opened.push(params)},
    Storage: {get: (key, fallback) => fallback}
};
const window = {Lampa};
window.window = window;
vm.runInNewContext(fs.readFileSync('src/home/lampa-anime-search.js', 'utf8'), {window, Lampa, $});

const source = {title: 'YummyAnime'};
window.LampaYaniAnimeSearch.create({t: (key) => key, source: () => source}).start();
listener({type: 'start', object: {component: 'category', url: 'movie'}});
assert.strictEqual(header.length, 0, 'not in the film category');
listener({type: 'start', object: {component: 'category', url: 'anime'}});
listener({type: 'start', object: {component: 'category', url: 'anime'}});
assert.strictEqual(header.length, 1, 'one button in the Anime category');
header[0].action();
assert.strictEqual(opened[0].sources.length, 1);
assert.strictEqual(opened[0].sources[0], source, 'the search asks YummyAnime alone');
listener({type: 'start', object: {component: 'full'}});
assert.strictEqual(header.length, 0, 'gone once another screen comes to the front');
listener({type: 'start', object: {component: 'category_full', url: 'anime'}});
assert.strictEqual(header.length, 1, 'back with the category');

const search = fs.readFileSync('src/screens/ui-search.js', 'utf8');
assert.match(search, /lampa\.Search\.addSource\(source\(\)\)/, 'the global search keeps the same source');
console.log('anime search button tests passed');
