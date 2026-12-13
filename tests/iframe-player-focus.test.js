const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'playback', 'ui-player.js'), 'utf8');

// Opens the embedded player and returns what is needed to move the focus.
function open(deps) {
    const timers = [];
    const document = {activeElement: null, addEventListener() {}, removeEventListener() {}};
    function $(markup) {
        const node = {
            focus() { document.activeElement = node; },
            blur() { document.activeElement = null; }
        };
        const element = {0: node, markup};
        ['attr', 'on', 'off', 'append', 'remove', 'addClass', 'removeClass'].forEach((name) => {
            element[name] = () => element;
        });
        made.push(element);
        return element;
    }
    const made = [];
    let controller = null;
    const window = {document, focus() {}};
    vm.runInNewContext(source, {
        window, $, console, Promise,
        setTimeout: () => 0,
        clearTimeout() {},
        setInterval: (run) => timers.push(run),
        clearInterval: (id) => { timers[id - 1] = null; },
        Lampa: {Controller: {add: (name, value) => { controller = value; }, toggle() {}}}
    });
    let left = 0;
    const player = window.LampaYaniPlayer.create({}, Object.assign({goBack: () => { left += 1; }}, deps));
    player.activity = {loader() {}, toggle() {}};
    player.create();
    player.start();
    const find = (name) => made.find((element) => element.markup.indexOf('class="' + name + '"') >= 0)[0];
    return {
        player, document, frame: find('yani-player__iframe'), screen: find('yani-player'),
        tick: () => timers.forEach((run) => { if (run) run(); }),
        running: () => timers.filter(Boolean).length,
        back: () => controller.back(),
        left: () => left
    };
}

// webOS: a click inside the page takes the focus, the screen takes it back.
const webos = open({reclaimFocus: true});
webos.frame.focus();
webos.tick();
assert.strictEqual(webos.document.activeElement, webos.screen, 'the focus must leave the embedded page on webOS');

// Focus that is not in the frame is left alone.
const other = {};
webos.document.activeElement = other;
webos.tick();
assert.strictEqual(webos.document.activeElement, other);

// Starting again must not add a second timer; Back stops the only one.
webos.player.start();
assert.strictEqual(webos.running(), 1);
webos.back();
assert.strictEqual(webos.running(), 0, 'Back must stop the focus check');
assert.strictEqual(webos.left(), 1);

const destroyed = open({reclaimFocus: true});
destroyed.player.destroy();
assert.strictEqual(destroyed.running(), 0, 'destroy must stop the focus check');

// Android hands the keys to the page and must keep them there.
const android = open({handOverFocus: true, reclaimFocus: true});
assert.strictEqual(android.running(), 0);
assert.strictEqual(android.document.activeElement, android.frame);

// Other platforms keep their behaviour.
assert.strictEqual(open({}).running(), 0);

assert.match(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8'), /reclaimFocus: LampaYaniUiUtils\.usesEmbeddedRemote\(\)/);

console.log('iframe player focus tests passed');
