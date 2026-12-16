const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// A clock the test moves by hand.
let now = 1000000;
let timers = [];
function setTimeoutStub(run, delay) {
    const timer = {run, at: now + (delay || 0)};
    timers.push(timer);
    return timer;
}
function clearTimeoutStub(timer) { timers = timers.filter((item) => item !== timer); }
function pass(ms) {
    const until = now + ms;
    for (;;) {
        const due = timers.filter((item) => item.at <= until).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        timers = timers.filter((item) => item !== due);
        now = Math.max(now, due.at);
        due.run();
    }
    now = until;
}
const window = {};
vm.runInNewContext(read('src/playback/embedded-remote.js'), {
    window, setTimeout: setTimeoutStub, clearTimeout: clearTimeoutStub, Date: {now: () => now}
});
const Remote = window.LampaYaniEmbeddedRemote;

// Which pages can be driven.
assert.strictEqual(Remote.kindOf('https://kodikplayer.com/season/1/abc/720p?episode=1'), 'kodik');
assert.strictEqual(Remote.kindOf('//kodik.info/seria/1/abc/720p'), 'kodik');
assert.strictEqual(Remote.kindOf('https://alloha.yani.tv/?token=1'), 'alloha');
assert.strictEqual(Remote.kindOf('https://yummyanime.github.io/yummy-lampa-plugin/embed/alloha.html?url=x'), 'alloha');
assert.strictEqual(Remote.kindOf('//ru.yummyani.me/iframeCVH.html?dubbing_code=AniLibria&anime_id=55749&episode=4'), 'cvh');
assert.strictEqual(Remote.kindOf('https://evil.example/iframeCVH.html?x=yummyani.me'), '');
assert.strictEqual(Remote.kindOf('https://video.sibnet.ru/shell.php?videoid=1'), '');
assert.strictEqual(Remote.kindOf('https://evil.example/?u=https://kodikplayer.com/'), '');
assert.strictEqual(Remote.create({kind: ''}), null);

assert.strictEqual(Remote.clock(65), '1:05');
assert.strictEqual(Remote.clock(3725), '1:02:05');

function start(kind, resume) {
    timers = [];
    const log = {sent: [], progress: [], ended: 0, view: null};
    const remote = Remote.create({
        kind,
        send: (message) => log.sent.push(typeof message === 'string' ? message : JSON.stringify(message)),
        view: (view) => { log.view = view; },
        progress: (position, duration, final) => log.progress.push([position, duration, final].join()),
        ended: () => { log.ended += 1; }
    });
    remote.open({resume});
    return {remote, log};
}
const kodik = (name, value) => ({key: 'kodik_player_' + name, value});
const alloha = (event, time) => JSON.stringify({event, time});

{
    const player = 'https://yummyplayer.me/player/3/1';
    const row = {episode: '1', status: 'ready', player};
    assert.strictEqual(Remote.kindOf(player), 'yummyplayer');
    const videos = Remote.yummyVideos(3, [row, row, {...row, status: 'processing'},
        {...row, player: player.replace('.me/', '.me.example/')}, {...row, episode: '2'}]);
    assert.strictEqual(videos.length, 1);
    assert.strictEqual(videos[0].data.player, 'YummyPlayer');
    assert.strictEqual(Remote.yummyVideos(4, [row]).length, 0);
    // The page talks to Lampa only when told its origin; file:// pages get "*".
    assert.strictEqual(Remote.pageUrl(player, 0, 'http://lampa.mx'), player + '?parent_origin=http%3A%2F%2Flampa.mx');
    assert.strictEqual(Remote.pageUrl(player, 312.7, 'null'), player + '?parent_origin=*&start_from=312');
    assert.strictEqual(Remote.pageUrl(player + '?parent_origin=x', 5, ''), player + '?parent_origin=*');
    assert.strictEqual(Remote.kindOf(Remote.pageUrl(player, 0, 'https://a.b')), 'yummyplayer');
    assert.strictEqual(Remote.pageUrl('https://kodikplayer.com/seria/1/a/720p', 300, 'http://lampa.mx'), 'https://kodikplayer.com/seria/1/a/720p');
    const {remote, log} = start('yummyplayer', 300);
    pass(1100);
    assert.strictEqual(log.sent.pop(), '{"type":"playback.play"}');
    remote.receive({type: 'duration', data: {duration: 1400}});
    remote.receive({type: 'play'});
    remote.receive({type: 'time', data: {time: 1}});
    assert.strictEqual(log.sent.pop(), '{"type":"playback.seek","data":{"to":300}}');
    remote.receive({type: 'seeked', data: {time: 301}});
    remote.controls.enter();
    assert.strictEqual(log.sent.pop(), '{"type":"playback.pause"}');
    remote.receive({type: 'ended'});
    assert.strictEqual(log.ended, 1);
    remote.destroy();
}

// CVH: the page of the YummyAnime site.
{
    const cvh = (name, value) => ({key: 'player_' + name, value});
    const {remote, log} = start('cvh', 300);
    pass(1100);
    assert.strictEqual(log.sent.pop(), '{"method":"play"}');
    remote.receive(cvh('duration_update', 1435));
    remote.receive(cvh('play'));
    remote.receive(cvh('time_update', 1));
    assert.strictEqual(log.sent.pop(), '{"method":"seek","seconds":300}');
    remote.receive(cvh('time_update', 301));
    remote.controls.enter();
    assert.strictEqual(log.sent.pop(), '{"method":"pause"}');
    remote.receive(cvh('pause'));
    assert.strictEqual(log.progress.pop(), '301,1435,true');
    remote.receive(cvh('video_ended'));
    assert.strictEqual(log.ended, 1);
}

// Kodik: asked to play until it does, then left alone.
{
    const {remote, log} = start('kodik');
    pass(2600);
    assert.strictEqual(log.sent.length, 2);
    assert.strictEqual(log.sent[0], '{"key":"kodik_player_api","value":{"method":"play"}}');
    remote.receive(kodik('duration_update', 1400));
    remote.receive(kodik('play'));
    remote.receive(kodik('time_update', 3));
    pass(10000);
    assert.strictEqual(log.sent.length, 2, 'a playing page must not be asked again');

    // OK pauses and plays.
    remote.controls.enter();
    assert.match(log.sent.pop(), /"pause"/);
    remote.receive(kodik('pause'));
    remote.controls.enter();
    assert.match(log.sent.pop(), /"play"/);

    // Presses add up into one seek.
    const before = log.sent.length;
    remote.controls.right();
    remote.controls.right();
    remote.controls.right();
    assert.strictEqual(log.view.position, 33);
    assert.strictEqual(log.view.visible, true);
    pass(500);
    assert.strictEqual(log.sent.length, before + 1);
    assert.match(log.sent[before], /"method":"seek","seconds":33/);

    // The old position that arrives late neither moves the bar nor is saved.
    log.progress = [];
    remote.receive(kodik('time_update', 4));
    assert.strictEqual(log.view.position, 33);
    assert.strictEqual(log.progress.length, 0);
    remote.receive(kodik('time_update', 34));
    assert.strictEqual(log.progress.join('|'), '34,1400,false');

    // The end is reported once, with the whole episode watched.
    log.progress = [];
    remote.receive(kodik('video_ended'));
    remote.receive(kodik('video_ended'));
    assert.strictEqual(log.ended, 1);
    assert.strictEqual(log.progress.join('|'), '1400,1400,true');

    // The next episode in the same frame ignores the previous page's last words.
    log.progress = [];
    remote.open({replaced: true});
    remote.receive(kodik('time_update', 1399));
    assert.strictEqual(log.progress.length, 0);
    pass(1100);
    remote.receive(kodik('time_update', 1));
    assert.strictEqual(log.progress.join('|'), '1,0,false');
}

// Resume: the first seconds must not replace the saved position.
{
    const {remote, log} = start('alloha', 600);
    remote.receive(alloha('timeupdate', 1));
    assert.ok(log.sent.indexOf('{"api":"seek","value":600}') >= 0);
    assert.strictEqual(log.progress.length, 0);
    remote.destroy();
    assert.strictEqual(log.progress.join('|'), '600,0,true', 'closing during the seek keeps the saved position');
    remote.receive(alloha('timeupdate', 2));
    assert.strictEqual(log.progress.length, 1, 'a closed player reports nothing');
    assert.strictEqual(timers.length, 0, 'no timer may outlive the player');
}

// Alloha drops an early seek: it is repeated, and nothing is saved meanwhile.
{
    const {remote, log} = start('alloha', 600);
    const seeks = () => log.sent.filter((message) => /seek/.test(message)).length;
    remote.receive(alloha('timeupdate', 1));
    pass(1000);
    remote.receive(alloha('timeupdate', 2));
    assert.strictEqual(seeks(), 1);
    pass(1500);
    remote.receive(alloha('timeupdate', 3));
    assert.strictEqual(seeks(), 2);
    assert.strictEqual(log.progress.length, 0);
    remote.receive(alloha('timeupdate', 601));
    pass(5000);
    remote.receive(alloha('timeupdate', 606));
    assert.strictEqual(seeks(), 2, 'no more seeks once the player got there');
    assert.strictEqual(log.progress[0], '601,0,false');
}

// The page that restored a position of its own is not moved.
{
    const {remote, log} = start('alloha', 600);
    remote.receive(alloha('timeupdate', 605));
    assert.ok(!log.sent.some((message) => /seek/.test(message)));
}

// Alloha has no end event: it pauses on the last second.
{
    const {remote, log} = start('alloha');
    remote.receive(alloha('play', 0));
    remote.receive(alloha('timeupdate', 2));
    assert.ok(log.sent.indexOf('{"api":"duration"}') >= 0);
    remote.receive(alloha('duration', 1560.04));
    remote.receive(alloha('pause', 700));
    assert.strictEqual(log.ended, 0);
    remote.receive(alloha('pause', 1560.04));
    assert.strictEqual(log.ended, 1);
    remote.receive('not json');
    remote.receive('{broken');
    remote.receive(null);
}

// Autoplay refused by the TV: the viewer is told to press OK.
{
    const {remote, log} = start('kodik');
    pass(31000);
    assert.strictEqual(log.view.hint, 'start');
    assert.strictEqual(log.view.playing, false);
    const sent = log.sent.length;
    remote.controls.enter();
    assert.strictEqual(log.sent.length, sent + 1);
    assert.match(log.sent[sent], /"play"/);
}

// Only webOS and Tizen: everywhere else the embedded player works as before.
const player = read('src/playback/ui-player.js');
const launch = read('src/playback/ui-playback-launch.js');
const ui = read('src/ui.js');
assert.match(ui, /reclaimFocus: LampaYaniUiUtils\.usesEmbeddedRemote\(\)/);
assert.match(player, /if \(!reclaimFocus \|\| !api\) return;/, 'the remote control starts on TVs with a key Back only');
assert.match(launch, /if \(!usesEmbeddedRemote\(\) \|\| !card \|\| !selected\) return;/,
    'progress and auto-next of the embedded player are for webOS and Tizen only');
assert.match(player, /event\.source !== iframe\[0\]\.contentWindow\) return;/, 'messages of other frames must be ignored');
assert.match(launch, /openEmbeddedEpisode\(card, group, selected, embedded\.pageUrl\(url, resumePosition\(selected\), pageOrigin\(\)\)\)/,
    'YummyPlayer must be told the origin of Lampa');
assert.match(launch, /remote\.pageUrl\(url, resumePosition\(video\), pageOrigin\(\)\)/, 'the next episode in the frame too');

// The bridge passes on only known messages, between its own frame and Lampa.
const bridge = read('embed/alloha.html');
assert.match(bridge, /event\.source === frame\.contentWindow && event\.origin === target\.origin/);
assert.match(bridge, /COMMANDS = \['play', 'pause', 'seek', 'duration'\]/);
assert.match(bridge, /postMessage\(JSON\.stringify\(command\), target\.origin\)/);

console.log('Embedded player remote control tests passed');
