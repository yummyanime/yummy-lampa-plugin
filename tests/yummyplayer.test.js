const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
async function check() {
    const window = {LampaYaniConfig: {yummyPlayerUrl: 'https://pages.example/recent.json'}};
    let direct = false;
    let reads = 0;
    const fetch = async url => {
        if (url === window.LampaYaniConfig.yummyPlayerUrl) {
            reads++;
            return {ok: true, json: async () => ({updated: Date.now(), titles: {27233: ['1', '2']}})};
        }
        if (direct) return {ok: true, json: async () => []};
        throw new Error('CORS');
    };
    const ctx = vm.createContext({window, fetch, setTimeout, clearTimeout, console});
    for (const path of ['src/core/api.js', 'src/playback/embedded-remote.js']) {
        vm.runInContext(fs.readFileSync(path, 'utf8'), ctx);
    }
    const episodes = window.LampaYaniApi.yummyPlayerEpisodes;
    const videos = window.LampaYaniEmbeddedRemote.yummyVideos(27233, await episodes(27233));
    assert.strictEqual(videos.length, 2);
    assert.strictEqual(videos[0].iframe_url, 'https://yummyplayer.me/player/27233/1');
    assert.strictEqual((await episodes(99)).length, 0);
    assert.strictEqual(reads, 1);
    await assert.rejects(window.LampaYaniApi.checkYummyPlayerEpisodes(), /CORS/);
    direct = true;
    assert.strictEqual(await window.LampaYaniApi.checkYummyPlayerEpisodes(), 0);

    assert.strictEqual((await episodes(100)).length, 0);
    window.LampaYaniConfig.yummySnapshot = {updated: Date.now(), titles: {21797: ['1', '8']}};
    ctx.fetch = () => { throw new Error('Cached title must not wait for API'); };
    assert.strictEqual((await episodes(21797)).length, 2);
    console.log('YummyPlayer fallback passed');
}
check().catch(error => { console.error(error); process.exitCode = 1; });
