const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const sandbox = {window: {}, Promise};
vm.runInNewContext(read('src/playback/filler-skip.js'), sandbox);

let on = true;
const notes = [];
const skip = sandbox.window.LampaYaniFillerSkip.create({
    enabled: () => on,
    load: () => Promise.resolve({3: {filler: true}, 4: {filler: true}, 5: {recap: true}, 7: {filler: true}}),
    number: (video) => Number(video.number),
    notify: (numbers) => notes.push(numbers.join(','))
});
const card = {yani_id: 1};
const videos = [1, 2, 3, 4, 5, 6, 7].map((number) => ({number}));
const numbers = (list) => list.map((video) => video.number).join(' ');

skip.prepare(card).then(() => {
    assert.strictEqual(skip.nextIndex(card, videos, 1), 4, 'two fillers are passed over');
    assert.strictEqual(skip.nextIndex(card, videos, 3), 4, 'a recap is not skipped');
    assert.strictEqual(skip.nextIndex(card, videos, 5), 6, 'only fillers left: play them');
    assert.strictEqual(skip.nextIndex(card, videos, 6), -1);
    assert.strictEqual(numbers(skip.playlist(card, videos, videos[1])), '1 2 5 6');
    assert.strictEqual(numbers(skip.playlist(card, videos, videos[2])), '1 2 3 5 6', 'a filler picked by hand stays');
    skip.announce(card, videos, videos[1], videos[4]);
    skip.announce(card, videos, videos[4], videos[5]);
    assert.strictEqual(notes.join('|'), '3,4');
    on = false;
    assert.strictEqual(skip.nextIndex(card, videos, 1), 2, 'off by default: the very next episode');
    assert.strictEqual(numbers(skip.playlist(card, videos, videos[1])), numbers(videos));

    assert.match(read('src/ui/ui-settings.js'), /name: 'yani_skip_fillers', type: 'trigger', default: false/);
    assert.match(read('build.js'), /'src\/playback\/filler-skip\.js'/);
    assert.match(read('src/playback/ui-playback-watcher.js'), /deps\.fillerSkip\.nextIndex\(context\.card, videos, index\)/);
    assert.match(read('src/playback/ui-playback-launch.js'), /deps\.fillerSkip\.playlist\(card, videos, selected\)/);
    console.log('filler skip tests passed');
}).catch((error) => {
    console.error(error);
    process.exit(1);
});
