const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// After the text input closes, the remote must work on the page again. Lampa
// itself returns control to its settings window; when that window was never
// opened, the name of the closed keyboard stays current.
function run(after, callback) {
    let controller = 'content';
    let submit;
    const restored = [];
    const timers = [];
    const context = {
        setTimeout: (task) => { timers.push(task); },
        document: {},
        Lampa: {
            Noty: {show() {}},
            Input: {edit(params, done) { controller = 'keybord'; submit = done; }}
        },
        LampaYaniNavigation: {
            captureSnapshot: () => ({}),
            restoreSnapshot: (snapshot) => { controller = snapshot.controller; restored.push(snapshot.controller); }
        }
    };
    context.window = context;
    vm.runInNewContext(fs.readFileSync('src/ui/ui-dialogs.js', 'utf8'), context);
    const dialogs = context.LampaYaniDialogs.create({t: (key) => key, currentControllerName: () => controller});
    dialogs.input({title: 'x'}, (value) => { if (callback) callback(value, dialogs); });
    controller = after;
    submit('text');
    while (timers.length) timers.shift()();
    return {controller, restored: restored.length};
}

assert.deepStrictEqual(run('keybord'), {controller: 'content', restored: 1}, 'the closed keyboard gives control back');
assert.deepStrictEqual(run('settings_component'), {controller: 'content', restored: 1});
assert.deepStrictEqual(run('content'), {controller: 'content', restored: 0}, 'nothing to restore');
// A callback that asks for the next value keeps the new keyboard.
let asked = false;
const chained = run('content', (value, dialogs) => {
    if (asked) return;
    asked = true;
    dialogs.input({title: 'next'}, () => {});
});
assert.deepStrictEqual(chained, {controller: 'keybord', restored: 0}, 'the next input is not closed');

console.log('input focus return tests passed');
