const fs = require('fs');
const base = 'https://yummyplayer.me/api/v1/media';
async function get(path) {
    const res = await fetch(base + path, {signal: AbortSignal.timeout(8000)});
    if (!res.ok) throw new Error('YummyPlayer HTTP ' + res.status);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error('Invalid YummyPlayer response');
    return rows;
}

async function update() {
    const queue = (await get('')).filter(row => row.updated_at && Number.isSafeInteger(row.yummy_id))
        .sort((a, b) => b.updated_at - a.updated_at).slice(0, 24);
    const titles = {};
    async function worker() {
        while (queue.length) {
            const id = queue.shift().yummy_id;
            const rows = await get('/' + id + '/episodes');
            const episodes = rows.filter(row => row.status === 'ready' &&
                row.player === 'https://yummyplayer.me/player/' + id + '/' + row.episode)
                .map(row => String(row.episode));
            if (episodes.length) titles[id] = episodes;
        }
    }
    await Promise.all([worker(), worker()]);
    if (!Object.keys(titles).length) throw new Error('No ready YummyPlayer episodes');
    fs.writeFileSync('status/yummyplayer.json', JSON.stringify({updated: Date.now(), titles}) + '\n');
    console.log('Ready titles:', Object.keys(titles).length, '27233:', titles[27233]);
}
update().catch(error => { console.error(error); process.exitCode = 1; });
