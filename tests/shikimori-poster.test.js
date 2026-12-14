const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// The spare poster from Shikimori: its address is a path on Shikimori's host,
// and a title without a poster comes with a stub that must not be shown.

function load(image) {
    const asked = [];
    const context = {console, Promise, setTimeout, clearTimeout, Date};
    context.window = context;
    context.fetch = (url) => {
        asked.push(url);
        const answer = url.startsWith('https://shikimori.io/') ? {id: 5, image: {original: image}}
            : {data: {Page: {media: [{coverImage: {large: 'https://anilist.example/5.jpg'}}]}}};
        if (url.includes('jikan')) return Promise.reject(new Error('offline'));
        return Promise.resolve({ok: true, status: 200, json: () => Promise.resolve(answer), text: () => Promise.resolve(JSON.stringify(answer))});
    };
    vm.createContext(context);
    ['src/ui/ui-utils.js', 'src/cards/ui-media.js'].forEach((file) => vm.runInContext(fs.readFileSync(file, 'utf8'), context));
    return {asked, find: () => context.LampaYaniMedia.findAlternativePoster({yani_id: 1, title: 'Title', yani_remote_ids: {shikimori_id: 5}})};
}

(async () => {
    let run = load('/system/animes/original/5.jpg?17');
    assert.strictEqual(await run.find(), 'https://shikimori.io/system/animes/original/5.jpg?17');
    assert.strictEqual(run.asked[0], 'https://shikimori.io/api/animes/5.json');

    run = load('/assets/globals/missing_original.jpg');
    assert.strictEqual(await run.find(), 'https://anilist.example/5.jpg', 'the stub gives way to the next source');

    run = load('https://cdn.example/5.jpg');
    assert.strictEqual(await run.find(), 'https://cdn.example/5.jpg');
    console.log('shikimori poster checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
