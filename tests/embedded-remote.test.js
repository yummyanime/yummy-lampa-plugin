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

function start(kind, resume, extra) {
    timers = [];
    const log = {sent: [], progress: [], ended: 0, view: null};
    const remote = Remote.create({
        ...extra,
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
    // YummyAnime's own YummyPlayer episodes replace the extra list.
    assert.strictEqual(Remote.hasYummyVideos([{iframe_url: 'https://kodikplayer.com/seria/1/a/720p'}]), false);
    assert.strictEqual(Remote.hasYummyVideos([{iframe_url: player + '?default_audio=7&parent_origin=*'}]), true);
    assert.strictEqual(Remote.hasYummyVideos(null), false);
    // Their team choice survives; our origin and position replace theirs.
    assert.strictEqual(Remote.pageUrl(player + '?default_audio=7&hide=audioSelector&parent_origin=*', 400, 'http://lampa.mx'),
        player + '?default_audio=7&hide=audioSelector&parent_origin=http%3A%2F%2Flampa.mx&start_from=400');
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
    assert.deepStrictEqual(log.sent.splice(0).slice(-2), ['{"type":"playback.seek","data":{"to":300}}',
        '{"type":"features.set","data":{"autoSkip":false}}']);
    remote.receive({type: 'seeked', data: {time: 301}});
    remote.controls.enter();
    assert.strictEqual(log.sent.pop(), '{"type":"playback.pause"}');
    remote.receive({type: 'ended'});
    assert.strictEqual(log.ended, 1);
    remote.destroy();
}

// YummyPlayer: the dubbing of the viewer's choice, keys for the others and
// openings skipped by the viewer's own setting.
{
    const chosen = [];
    let mode = 'suggest';
    const audios = [
        {active: true, alias: 'original', label: null, language: 'ja'},
        {active: false, alias: 'a1', label: 'AniDUB', language: 'ru'},
        {active: false, alias: 'a2', label: 'AniLibria', language: 'ru'}
    ];
    const {remote, log} = start('yummyplayer', 0, {
        audio: (list) => { assert.strictEqual(list.length, 3); return 'a2'; },
        audioChosen: (value) => chosen.push(value.label),
        skipMode: () => mode,
        quality: () => '720',
        qualityChosen: (value) => chosen.push('q' + value),
        hideChrome: true
    });
    remote.receive({type: 'audios', data: {audios}});
    assert.ok(!log.sent.some((item) => /setAudio/.test(item)), 'the page switches dubbings only once it plays');
    remote.receive({type: 'time', data: {time: 1}});
    assert.deepStrictEqual(log.sent.splice(0).slice(-3), ['{"type":"features.set","data":{"autoSkip":false}}',
        '{"type":"ui.setChromeVisible","data":{"visible":false}}', '{"type":"source.setAudio","data":{"audio":"a2"}}']);
    remote.receive({type: 'audio', data: {alias: 'a2', label: 'AniLibria'}});
    assert.deepStrictEqual(chosen, [], 'the automatic choice is not the viewer\'s');
    assert.strictEqual(log.view.hint, 'keys_extras');
    remote.controls.down();
    assert.strictEqual(log.sent.pop(), '{"type":"source.setAudio","data":{"audio":"original"}}');
    remote.controls.down();
    assert.strictEqual(log.sent.pop(), '{"type":"source.setAudio","data":{"audio":"a1"}}');
    assert.deepStrictEqual([log.view.hint, log.view.label], ['audio', 'AniDUB']);
    remote.receive({type: 'audio', data: {alias: 'a1', label: 'AniDUB'}});
    assert.deepStrictEqual(chosen, ['AniDUB']);
    // Quality: the saved 720 (or the next lower height) once the list arrives,
    // then up goes round auto and the heights, best first.
    remote.receive({type: 'quality', data: {auto: true, available: [480, 1080, 720], height: 480}});
    assert.strictEqual(log.sent.pop(), '{"type":"source.setQuality","data":{"height":720}}');
    remote.receive({type: 'quality', data: {auto: false, available: [480, 1080, 720], height: 720}});
    assert.ok(!log.sent.some((item) => /setQuality/.test(item)), 'chosen only once per episode');
    remote.controls.up();
    assert.strictEqual(log.sent.pop(), '{"type":"source.setQuality","data":{"height":480}}');
    remote.controls.up();
    assert.strictEqual(log.sent.pop(), '{"type":"source.setQuality","data":{"height":"auto"}}');
    assert.deepStrictEqual([log.view.hint, log.view.label], ['quality', '']);
    remote.controls.up();
    assert.strictEqual(log.sent.pop(), '{"type":"source.setQuality","data":{"height":1080}}');
    assert.deepStrictEqual(chosen.slice(-3), ['q480', 'qauto', 'q1080']);
    // Suggest: OK skips while the opening plays, and pauses again after it.
    remote.receive({type: 'segment', data: {action: 'entered', kind: 'opening', start: 21, end: 110}});
    assert.strictEqual(log.view.hint, 'skip');
    remote.controls.enter();
    assert.strictEqual(log.sent.pop(), '{"type":"playback.skipSegment"}');
    remote.controls.enter();
    assert.strictEqual(log.sent.pop(), '{"type":"playback.pause"}');
    remote.receive({type: 'segment', data: {action: 'entered', kind: 'ending', start: 1400, end: 1419}});
    remote.receive({type: 'segment', data: {action: 'exited', kind: 'ending', start: 1400, end: 1419}});
    remote.controls.enter();
    assert.strictEqual(log.sent.pop(), '{"type":"playback.play"}', 'the hint ends with the segment');
    // Openings only: skipped at once, the ending is left alone.
    mode = 'op';
    log.sent.length = 0;
    remote.receive({type: 'segment', data: {action: 'entered', kind: 'opening', start: 21, end: 110}});
    assert.deepStrictEqual(log.sent.splice(0), ['{"type":"playback.skipSegment"}']);
    remote.receive({type: 'segment', data: {action: 'entered', kind: 'ending', start: 1400, end: 1419}});
    assert.deepStrictEqual(log.sent.splice(0), []);
    mode = 'off';
    remote.receive({type: 'segment', data: {action: 'entered', kind: 'opening', start: 21, end: 110}});
    assert.deepStrictEqual(log.sent.splice(0), []);
    remote.destroy();
}
// Delay of the skip settings: a countdown on the panel, OK skips at once,
// leaving the opening (a seek) cancels it.
{
    let delay = 3;
    const {remote, log} = start('yummyplayer', 0, {skipMode: () => 'op_ed', skipDelay: () => delay});
    remote.receive({type: 'segment', data: {action: 'entered', kind: 'opening', start: 21, end: 110}});
    assert.deepStrictEqual([log.view.hint, log.view.label], ['skip_in', '3']);
    assert.ok(!log.sent.some((item) => /skipSegment/.test(item)), 'not at once');
    pass(1000);
    assert.strictEqual(log.view.label, '2');
    pass(2000);
    assert.strictEqual(log.sent.pop(), '{"type":"playback.skipSegment"}');
    remote.receive({type: 'segment', data: {action: 'entered', kind: 'ending', start: 1400, end: 1419}});
    remote.controls.enter();
    assert.strictEqual(log.sent.pop(), '{"type":"playback.skipSegment"}', 'OK skips at once');
    pass(5000);
    assert.ok(!log.sent.some((item) => /skipSegment/.test(item)), 'and only once');
    remote.receive({type: 'segment', data: {action: 'entered', kind: 'opening', start: 21, end: 110}});
    remote.receive({type: 'segment', data: {action: 'exited', kind: 'opening', start: 21, end: 110}});
    pass(5000);
    assert.ok(!log.sent.some((item) => /skipSegment/.test(item)), 'a seek out cancels it');
    delay = 0;
    remote.receive({type: 'segment', data: {action: 'entered', kind: 'opening', start: 21, end: 110}});
    assert.strictEqual(log.sent.pop(), '{"type":"playback.skipSegment"}');
    remote.destroy();
}
assert.match(read('src/playback/ui-playback-launch.js'), /Lampa\.Storage\.get\(kind === 'ending' \? 'yani_skip_ed_delay' : 'yani_skip_op_delay', 0\)/);

// Other pages get none of these commands.
{
    const {remote, log} = start('kodik', 0, {audio: () => 'x', skipMode: () => 'op_ed', hideChrome: true});
    remote.receive(kodik('time_update', 2));
    remote.controls.up();
    assert.ok(!log.sent.some((item) => /audio|skip|features|chrome/i.test(item)));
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

// The keys go to the remote on webOS and Tizen only. YummyPlayer is also
// listened to elsewhere (position, next episode, dubbing), keys untouched.
const player = read('src/playback/ui-player.js');
const launch = read('src/playback/ui-playback-launch.js');
const ui = read('src/ui.js');
assert.match(ui, /reclaimFocus: LampaYaniUiUtils\.usesEmbeddedRemote\(\)/);
assert.match(player, /if \(!reclaimFocus && kind !== 'yummyplayer'\) return;/, 'the remote control starts on TVs with a key Back only');
assert.match(player, /if \(remote && reclaimFocus\) \{\s*Object\.keys\(remote\.controls\)/, 'keys are taken only on TVs with a key Back');
assert.match(player, /view: reclaimFocus \? drawPanel : null/, 'no panel over a page that keeps its own controls');
assert.match(launch, /if \(\(!usesEmbeddedRemote\(\) && !yummy\) \|\| !card \|\| !selected\) return;/,
    'progress and auto-next of the embedded player are for webOS and Tizen, and YummyPlayer');
assert.match(launch, /var voices = preferredVoices\(card\);\s*rememberPlayback\(card, group, selected\);/,
    'the dubbing is read before this launch writes YummyPlayer over it');
assert.match(ui, /preferredVoices: preferredVoices,\s*yummyAudioMemory: yummyAudioMemory/);

// The dubbing to start with, by the team-name key.
{
    const audios = [{alias: 'original', label: null}, {alias: 'a1', label: 'AniDUB'}, {alias: 'a2', label: 'AniLibria'}];
    assert.strictEqual(Remote.pickAudio(audios, ['JAM', 'anilibria', 'AniDUB']), 'a2');
    assert.strictEqual(Remote.pickAudio(audios, ['original']), 'original');
    assert.strictEqual(Remote.pickAudio(audios, ['JAM', '']), '');
    assert.strictEqual(Remote.pickAudio(audios, ['Anidub TV'], (value) => String(value || '').toLowerCase().replace(/ tv$/, '')), 'a1');
    assert.strictEqual(Remote.pickAudio(null, ['AniDUB']), '');
}
assert.match(player, /event\.source !== iframe\[0\]\.contentWindow\) return;/, 'messages of other frames must be ignored');
assert.match(launch, /openEmbeddedEpisode\(card, group, selected, embedded\.pageUrl\(url, resumePosition\(selected\), pageOrigin\(\)\), options\.alternatives\)/,
    'YummyPlayer must be told the origin of Lampa');
assert.match(launch, /remote\.pageUrl\(url, resumePosition\(video\), pageOrigin\(\)\)/, 'the next episode in the frame too');

// The bridge passes on only known messages, between its own frame and Lampa.
const bridge = read('embed/alloha.html');
assert.match(bridge, /event\.source === frame\.contentWindow && event\.origin === target\.origin/);
assert.match(bridge, /COMMANDS = \['play', 'pause', 'seek', 'duration'\]/);
assert.match(bridge, /postMessage\(JSON\.stringify\(command\), target\.origin\)/);

// YummyPlayer switches to the next episode inside its page once it has
// listed it; an unlisted episode (or another page) loads the page again.
{
    assert.strictEqual(JSON.stringify(Remote.episodeOf('https://yummyplayer.me/player/27233/5?parent_origin=x')), '{"title":"27233","episode":"5"}');
    assert.strictEqual(Remote.episodeOf('https://kodik.info/seria/1'), null);
    const {remote, log} = start('yummyplayer', 0);
    assert.strictEqual(remote.switchEpisode('6', 0), false, 'no list yet');
    remote.receive({type: 'episodes', data: {episodes: [{id: '5'}, {id: '6'}]}});
    assert.strictEqual(remote.switchEpisode('7', 0), false, 'not in the list');
    assert.strictEqual(remote.switchEpisode('6', 120), true);
    assert.strictEqual(log.sent.pop(), '{"type":"episodes.select","data":{"id":"6"}}');
    const kodikRemote = start('kodik', 0).remote;
    kodikRemote.receive(JSON.stringify({key: 'kodik_player_episodes', value: [{id: '6'}]}));
    assert.strictEqual(kodikRemote.switchEpisode('6', 0), false);
}
const playerSource = fs.readFileSync('src/playback/ui-player.js', 'utf8');
assert.match(playerSource, /if \(target && shown && target\.title === shown\.title && remote\.switchEpisode\(target\.episode, next\.resume\)\) return;\s*remote\.open\(\{resume: next\.resume, replaced: true\}\);\s*iframe\.attr\('src', next\.url\);/);

// YummyPlayer that never starts the episode (or reports an error) closes
// once and lets the viewer pick another source; other pages only show a hint.
{
    let failed = 0;
    const {remote} = start('yummyplayer', 0, {failed: () => { failed += 1; }});
    pass(40000);
    assert.strictEqual(failed, 1);
    remote.receive(JSON.stringify({type: 'error', data: {}}));
    assert.strictEqual(failed, 1);
}
{
    let failed = 0;
    const {remote} = start('yummyplayer', 0, {failed: () => { failed += 1; }});
    remote.receive({type: 'error', data: {message: 'x'}});
    assert.strictEqual(failed, 1);
}
{
    let failed = 0;
    start('kodik', 0, {failed: () => { failed += 1; }});
    pass(40000);
    assert.strictEqual(failed, 0);
}

console.log('Embedded player remote control tests passed');
