const fs = require('fs');
const path = require('path');

// Builds id-map/id-map.json: which TMDB card belongs to which YummyAnime title.
//
//   node scripts/update-id-map.js            collect everything anew (minutes)
//   node scripts/update-id-map.js --manual   only apply id-map/overrides.json
//
// Source: Wikidata (CC0) by the MyAnimeList and Kinopoisk ids YummyAnime knows.
// Do not add sources without a free licence.
//
// titles: {"<YummyAnime id>": "t1429 m372058 i0388629"}
//   t = TMDB series, m = TMDB film, i = IMDb (without "tt").
// manual: the same from overrides.json; it wins, and "" means "search by title".

const ROOT = path.join(__dirname, '..');
const TARGET = path.join(ROOT, 'id-map', 'id-map.json');
const OVERRIDES = path.join(ROOT, 'id-map', 'overrides.json');
const YUMMY = 'https://api.yani.tv';
const WIKIDATA = 'https://query.wikidata.org/sparql';
// Wikidata asks automated clients to name themselves.
const USER_AGENT = process.env.ID_MAP_USER_AGENT || 'anime-id-map/1.0';
const ATTEMPTS = 5;
const SERIES = ['tv', 'short-tv', 'ona'];
// Fewer titles than this share of the previous table means a source failed.
const MIN_SHARE = 0.9;

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const chunks = (list, size) => Array.from({length: Math.ceil(list.length / size)}, (value, index) => list.slice(index * size, (index + 1) * size));
const unique = (list) => Array.from(new Set(list));

async function getJson(url, options) {
    for (let attempt = 1; ; attempt += 1) {
        let pause = attempt * 3000;
        try {
            const response = await fetch(url, Object.assign({signal: AbortSignal.timeout(90000)}, options, {
                headers: Object.assign({'User-Agent': USER_AGENT, Accept: 'application/json'}, options && options.headers)
            }));
            if (response.ok) return await response.json();
            pause = Math.max(pause, (Number(response.headers.get('retry-after')) || 0) * 1000);
            throw new Error('HTTP ' + response.status);
        } catch (error) {
            if (attempt >= ATTEMPTS) throw new Error(new URL(url).host + ': ' + error.message);
            await delay(pause);
        }
    }
}

async function yummyTitles() {
    const titles = [];
    for (let offset = 0; ; offset += 100) {
        const page = (await getJson(YUMMY + '/anime?sort=id&limit=100&offset=' + offset)).response;
        if (!Array.isArray(page)) throw new Error('Unexpected YummyAnime answer');
        if (!page.length) return titles;
        page.forEach((item) => {
            const ids = item.remote_ids || {};
            titles.push({
                id: item.anime_id,
                type: String(item.type && item.type.alias || ''),
                // Shikimori uses MyAnimeList's numbers.
                mal: Number(ids.myanimelist_id || ids.shikimori_id) || 0,
                kp: Number(ids.kp_id) || 0
            });
        });
        await delay(150);
    }
}

// {key: {movie: [], tv: [], imdb: []}}
async function wikidataIds(keys, size, pattern) {
    const found = {};
    for (const part of chunks(keys, size)) {
        const query = 'SELECT ?key ?movie ?tv ?imdb WHERE { VALUES ?key { ' + part.join(' ') + ' } ' + pattern +
            ' OPTIONAL { ?item wdt:P4947 ?movie. } OPTIONAL { ?item wdt:P4983 ?tv. } OPTIONAL { ?item wdt:P345 ?imdb. } }';
        const answer = await getJson(WIKIDATA, {
            method: 'POST',
            headers: {'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json'},
            body: 'query=' + encodeURIComponent(query)
        });
        collectIds(answer.results.bindings, found);
        await delay(1000);
    }
    return found;
}

function collectIds(rows, found) {
    const patterns = {movie: /^[1-9]\d*$/, tv: /^[1-9]\d*$/, imdb: /^tt\d+$/};
    rows.forEach((row) => {
        const entry = found[row.key.value] = found[row.key.value] || {movie: [], tv: [], imdb: []};
        Object.keys(patterns).forEach((name) => {
            const value = row[name] && row[name].value;
            if (value && patterns[name].test(value) && !entry[name].includes(value)) entry[name].push(value);
        });
    });
    return found;
}

const tokens = (prefix, ids) => ids.slice(0, 2).map((id) => prefix + id);
const hasCard = (entry) => Boolean(entry && (entry.movie.length || entry.tv.length));

// A MyAnimeList id is one title, a Kinopoisk id may cover all seasons.
function exactIds(title, byMal, byKp) {
    const mal = byMal[title.mal];
    const kp = byKp[title.kp];
    const entry = hasCard(mal) ? mal : hasCard(kp) ? kp : mal || kp;
    if (!entry) return '';
    const series = SERIES.includes(title.type);
    const own = series ? entry.tv : entry.movie;
    const cards = series ? tokens('t', entry.tv).concat(tokens('m', entry.movie)) : tokens('m', entry.movie).concat(tokens('t', entry.tv));
    const imdb = own.length ? [] : unique((mal ? mal.imdb : []).concat(kp ? kp.imdb : [])).slice(0, 1).map((id) => 'i' + id.slice(2));
    return cards.concat(imdb).join(' ');
}

// The plugin trusts these without a check, so a typo must fail the build.
function manualIds(overrides) {
    const result = {};
    Object.keys(overrides).forEach((id) => {
        const entry = overrides[id] || {};
        const kinds = ['movie', 'tv', 'search'].filter((name) => entry[name] !== undefined);
        const valid = /^[1-9]\d*$/.test(id) && kinds.length === 1 &&
            (kinds[0] === 'search' ? entry.search === true : Number.isInteger(entry[kinds[0]]) && entry[kinds[0]] > 0);
        if (!valid) throw new Error('id-map/overrides.json: "' + id + '" needs exactly one of "tv", "movie" (a TMDB number) or "search": true');
        result[id] = kinds[0] === 'search' ? '' : (kinds[0] === 'tv' ? 't' : 'm') + entry[kinds[0]];
    });
    return result;
}

function readJson(file, fallback) {
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
}

function write(table) {
    // One title per line keeps the diffs of the committed copy readable.
    const lines = (map) => '{\n' + Object.keys(map).sort((a, b) => a - b).map((id) => JSON.stringify(id) + ':' + JSON.stringify(map[id])).join(',\n') + '\n}';
    const text = '{"version":1,"generated_at":' + JSON.stringify(table.generated_at) + ',"manual":' + lines(table.manual) + ',"titles":' + lines(table.titles) + '}\n';
    fs.writeFileSync(TARGET + '.tmp', text);
    fs.renameSync(TARGET + '.tmp', TARGET);
}

async function collect(previous) {
    const titles = await yummyTitles();
    console.log('YummyAnime titles: ' + titles.length);
    const quoted = (name) => unique(titles.map((title) => title[name]).filter(Boolean)).map((id) => '"' + id + '"');
    const byMal = await wikidataIds(quoted('mal'), 400, '?item wdt:P4086 ?key.');
    const byKp = await wikidataIds(quoted('kp'), 400, '?item wdt:P2603 ?key.');
    const result = {};
    titles.forEach((title) => {
        const value = exactIds(title, byMal, byKp);
        if (value) result[title.id] = value;
    });
    const total = Object.keys(result).length;
    console.log('Matched by ids: ' + total);
    const before = Object.keys(previous).length;
    if (!total || total < before * MIN_SHARE) throw new Error('Only ' + total + ' titles matched, ' + before + ' before');
    return result;
}

async function main(manualOnly) {
    const previous = readJson(TARGET, {titles: {}, generated_at: ''});
    const manual = manualIds(readJson(OVERRIDES, {}));
    const titles = manualOnly ? previous.titles : await collect(previous.titles || {});
    write({generated_at: manualOnly ? previous.generated_at : new Date().toISOString(), manual, titles});
    console.log('Created ' + path.relative(ROOT, TARGET) + ': ' + Object.keys(titles).length + ' titles, ' + Object.keys(manual).length + ' set by hand');
}

if (require.main === module) {
    main(process.argv.includes('--manual')).catch((error) => {
        console.error('The id table was not updated: ' + error.message);
        process.exitCode = 1;
    });
}

module.exports = {collectIds, exactIds, manualIds};
