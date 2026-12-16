const assert = require('assert');
global.window = global;
global.LampaYaniConfig = {requestTimeout: 1000};
const page = 'https://kodik.example/episode';
let requests = 0;
global.fetch = async url => {
    requests++;
    const reply = text => ({ok: true, text: async () => text});
    if (url === page) return reply(`urlParams = '{}'; videoInfo.type = 'serial'; videoInfo.hash = 'h'; videoInfo.id = '1'; src="/assets/js/app.player_single.js"`);
    if (url.endsWith('.js')) return reply('');
    assert(url.endsWith('/ftor'));
    return reply(JSON.stringify({links: {
        360: [{src: '//cdn.example/low.m3u8'}],
        720: [{src: '//cdn.example/mid.m3u8'}],
        1080: [{src: '//cdn.example/high.m3u8'}]
    }}));
};
require('../src/playback/stream-resolver.js');
(async () => {
    const resolve = global.LampaYaniStreamResolver.resolve;
    assert.strictEqual((await resolve(page)).quality, '1080p');
    const recovered = await resolve(page, {force: true, preferredQuality: '720p'});
    assert.strictEqual(recovered.quality, '720p');
    assert.strictEqual(recovered.url, 'https://cdn.example/mid.m3u8');
    assert.strictEqual((await resolve(page, {preferredQuality: 360})).quality, '360p');
    assert.strictEqual((await resolve(page, {preferredQuality: '480p'})).quality, '1080p');
    assert.strictEqual((await resolve(page)).quality, '1080p');
    assert.strictEqual(requests, 6);
    console.log('Kodik quality passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
