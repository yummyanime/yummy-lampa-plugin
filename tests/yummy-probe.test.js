const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function run(mode, earlyExit) {
    const jobs = new Map(), events = {}, sent = [];
    let frame, controls, listener, sequence = 0;
    function schedule(fn, delay) {
        jobs.set(++sequence, {fn, delay});
        return sequence;
    }
    function tick() {
        for (const [id, job] of Array.from(jobs)) {
            if (job.delay !== 1000) continue;
            jobs.delete(id);
            job.fn();
        }
    }
    function $(markup) {
        const el = {0: {}, on(key, fn) {
            if (el === frame) (events[key] || (events[key] = [])).push(fn);
            return el;
        }};
        for (const key of ['text', 'attr', 'append', 'off', 'remove', 'addClass', 'removeClass']) el[key] = () => el;
        if (markup.startsWith('<iframe')) {
            frame = el;
            el[0].contentWindow = {postMessage: msg => sent.push(msg.type)};
        }
        return el;
    }
    const Lampa = {
        Storage: {get: () => mode},
        Controller: {add(name, value) { controls = value; }, toggle() {}}
    };
    const window = {
        Lampa, document: {}, addEventListener(key, fn) { if (key === 'message') listener = fn; },
        removeEventListener(key) { if (key === 'message') listener = null; }
    };
    const context = {window, Lampa, $, setTimeout: schedule, clearTimeout: id => jobs.delete(id),
        setInterval: fn => schedule(fn, -1), clearInterval: id => jobs.delete(id)};
    for (const name of ['embedded-remote', 'ui-player']) {
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/playback', name + '.js'), 'utf8'), context);
    }
    const api = window.LampaYaniPlayer;
    const player = api.create({}, {handOverFocus: true, sourceUrl: () => 'https://yummyplayer.me/player/3/1'});
    player.activity = {loader() {}, toggle() {}};
    player.create();
    player.start();
    events.load.forEach(fn => fn());
    events.load.forEach(fn => fn());
    if (!earlyExit) {
        tick();
        listener({source: {}, data: {type: 'foreign'}});
        listener({source: frame[0].contentWindow, data: '{"type":"custom.event","data":{"url":"secret"}}'});
    }
    controls.back();
    tick();
    player.destroy();
    assert(!listener);
    assert(!Array.from(jobs.values()).some(job => job.delay === -1));
    const log = api.probeReport().join(' ');
    assert(!/secret|foreign/.test(log));
    if (mode === 'off') assert.strictEqual(log, '');
    else if (!earlyExit) assert(log.includes('custom.event') && log.includes('load+') && log.includes('close'));
    return sent;
}

assert.deepStrictEqual(run('once'), ['playback.play']);
assert.deepStrictEqual(run('once', true), []);
assert.deepStrictEqual(run('silent'), []);
assert.deepStrictEqual(run('normal'), run('off'));
assert(run('normal').includes('playback.play'));
console.log('YummyPlayer probe tests passed');
