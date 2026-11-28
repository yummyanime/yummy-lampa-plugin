'use strict';

// Russian dubbing sites as extra sources for the Lampa plugin.
//
// These sites have no API and send no CORS headers, so a browser build of
// Lampa cannot read them. This module reads their public pages instead: the
// site's own search form, the title page, the player page and the playlist.
// The plugin asks `/sources/find` which sites have a title and plays
// `/sources/play/...` URLs. A stream that the CDN serves with CORS and without
// header checks is handed over by redirect; one that needs a Referer or the
// same User-Agent as the page request is proxied through `/sources/p`.
//
// Only hosts listed in SITES are ever fetched, and proxied links are signed,
// so the service is not an open proxy.

const {URL} = require('url');
const {Readable} = require('stream');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const REQUEST_TIMEOUT_MS = Number(process.env.YANI_SOURCES_TIMEOUT_MS || 12000);
const FIND_TTL_MS = 30 * 60 * 1000;
const PAGE_TTL_MS = 20 * 60 * 1000;
const CANDIDATES_PER_SITE = 5;
const QUERIES_PER_SITE = 2;

// ---------------------------------------------------------------- matching

const NUMBER_WORDS = {
    'ноль': 0, 'один': 1, 'одна': 1, 'два': 2, 'две': 2, 'три': 3, 'четыре': 4, 'пять': 5, 'шесть': 6,
    'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10, 'one': 1, 'two': 2, 'three': 3, 'four': 4,
    'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10
};
const NUMBER_MARKERS = {'номер': true, 'no': true, 'nr': true, 'number': true};
const LETTERS = 'a-zа-я0-9\\u3041-\\u3096\\u309d-\\u309f\\u30a1-\\u30fa\\u30fc-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uac00-\\ud7af';
const NOT_LETTERS = new RegExp('[^' + LETTERS + ']+', 'gi');
const HAS_LETTER = new RegExp('[a-zа-я\\u3041-\\u30ff\\u3400-\\u9fff\\uac00-\\ud7af]', 'i');

// The same comparison the plugin uses (src/ui/ui-utils.js normalizeMatchTitle):
// case, "ё", punctuation and the ways of writing a number do not matter.
function normalize(value) {
    let text = String(value || '').replace(/№/g, ' ');
    if (typeof text.normalize === 'function') text = text.normalize('NFKC');
    const words = text.toLowerCase().replace(/ё/g, 'е').replace(NOT_LETTERS, ' ').trim().split(' ')
        .map((word) => (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, word) ? String(NUMBER_WORDS[word]) : word));
    const result = words.filter((word, index) => !(NUMBER_MARKERS[word] && /^\d+$/.test(words[index + 1] || ''))).join(' ');
    return HAS_LETTER.test(result) ? result : '';
}

function decodeEntities(value) {
    return String(value || '')
        .replace(/&#(\d+);/g, (match, code) => String.fromCharCode(Number(code)))
        .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, '\'').replace(/&laquo;/g, '«').replace(/&raquo;/g, '»')
        .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

function stripTags(value) {
    return decodeEntities(String(value || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

// "Ru (2 сезон) [1-10 из 10] / Romaji смотреть аниме онлайн" -> ["Ru 2", "Romaji"].
// A first season is the plain name and a later one gets its number, the way
// YummyAnime names them ("Провожающая в последний путь Фрирен 2").
function splitNames(value) {
    return stripTags(value)
        .replace(/\s+(?:смотреть|аниме смотреть)(?:\s.*)?$/i, '')
        .replace(/[«»]/g, '')
        .split(/\s+\/\s+/)
        .map((part) => part
            .replace(/\s*\[[^\]]*\]\s*/g, ' ')
            .replace(/\s*\((\d+)\s*сезон\)/i, (match, number) => (Number(number) > 1 ? ` ${number}` : ''))
            .replace(/^\s*аниме\s+/i, '')
            .trim())
        .filter(Boolean);
}

// The same words in another order: "Фрирен: провожающая в последний путь"
// and "Провожающая в последний путь Фрирен".
function wordBag(value) {
    return normalize(value).split(' ').filter(Boolean).sort().join(' ');
}

/**
 * The candidate pages that are this title: a name in common (the same words
 * in any order), and the same year (one year apart at most) whenever both
 * sides know it. Several left is a tie, and a tie is no match: a guess would
 * put another season's episodes under this title.
 */
function pickCandidate(candidates, names, year) {
    const wanted = names.map(wordBag).filter(Boolean);
    const matching = candidates.filter((candidate) => {
        if (year && candidate.year && Math.abs(candidate.year - year) > 1) return false;
        return candidate.names.some((name) => {
            const bag = wordBag(name);
            return bag && wanted.includes(bag);
        });
    });
    if (matching.length <= 1) return matching[0] || null;
    const sameYear = year ? matching.filter((candidate) => candidate.year === year) : [];
    return sameYear.length === 1 ? sameYear[0] : null;
}

// ---------------------------------------------------------------- network

function hostAllowed(site, url) {
    let host;
    try { host = new URL(url).hostname.toLowerCase(); } catch (error) { return false; }
    return site.hosts.some((pattern) => pattern.test(host));
}

async function fetchFrom(site, url, options = {}) {
    if (!hostAllowed(site, url)) throw new Error(`${site.id}: host is not allowed: ${url}`);
    const headers = Object.assign({'User-Agent': USER_AGENT, Accept: '*/*'}, options.headers || {});
    if (options.referer) headers.Referer = options.referer;
    if (options.range) headers.Range = options.range;
    const init = {method: options.method || 'GET', headers, redirect: 'follow', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)};
    if (options.body) {
        init.body = options.body;
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
    const response = await fetch(url, init);
    if (!hostAllowed(site, response.url || url)) throw new Error(`${site.id}: redirected to a host that is not allowed`);
    return response;
}

async function fetchText(site, url, options) {
    const response = await fetchFrom(site, url, options);
    if (!response.ok) throw new Error(`${site.id}: HTTP ${response.status} for ${url}`);
    return response.text();
}

// DataLife Engine search, which all of these sites run.
async function dleSearch(site, base, query, linkPattern) {
    const body = new URLSearchParams({do: 'search', subaction: 'search', story: query}).toString();
    const html = await fetchText(site, `${base}/index.php?do=search`, {method: 'POST', body, referer: `${base}/`});
    const links = [];
    for (const match of html.matchAll(linkPattern)) {
        const link = decodeEntities(match[0]);
        if (!links.includes(link)) links.push(link);
    }
    return links;
}

const pageCache = new Map();

// Title pages are read for the search and again to play an episode; the
// episode list a page yields is kept for a while.
function cached(key, ttl, load) {
    const entry = pageCache.get(key);
    if (entry && Date.now() - entry.at < ttl) return entry.value;
    const value = Promise.resolve().then(load);
    pageCache.set(key, {at: Date.now(), value});
    value.catch(() => pageCache.delete(key));
    if (pageCache.size > 400) pageCache.delete(pageCache.keys().next().value);
    return value;
}

function firstMatch(text, pattern) {
    const match = String(text || '').match(pattern);
    return match ? match[1] : '';
}

function yearOf(value) {
    const year = Number(value);
    return year > 1900 && year < 2100 ? year : 0;
}

// ---------------------------------------------------------------- sites

const ANIDUB = 'https://online.anidub.com';
const AMEDIA = 'https://amd.online';
const SAMEBAND = 'https://sameband.studio';
const ANIMEBESST = ['https://anime1.best', 'https://ab2.animebesst.org'];

const anidub = {
    id: 'anidub',
    label: 'AniDub',
    // The player host rotates (player26.ladonyvesna2005.info), the CDN too.
    hosts: [/^online\.anidub\.com$/, /^player\d*\.ladonyvesna2005\.info$/, /\.anivids\.link$/],
    proxied: true,
    async search(query) {
        return dleSearch(this, ANIDUB, query, /https:\/\/online\.anidub\.com\/\d{1,7}-[a-z0-9_-]+\.html/gi);
    },
    async describe(url) {
        const html = await fetchText(this, url);
        const names = splitNames(firstMatch(html, /<meta property="og:title" content="([^"]+)"/))
            .concat(splitNames(firstMatch(html, /<h1[^>]*>([\s\S]*?)<\/h1>/)));
        return {url, names, year: yearOf(firstMatch(html, /xfsearch\/year\/(\d{4})/)), html};
    },
    async episodes(url) {
        return cached(`anidub:${url}`, PAGE_TTL_MS, async () => {
            const html = (await this.describe(url)).html;
            const player = html.match(/<iframe[^>]+src="(https?:\/\/[\w.-]+(?::\d+)?)\/index\.php\?v=\/(s\d{1,4}\/[A-Za-z0-9]{8,64})/);
            if (!player) return {list: []};
            const host = player[1];
            let playlist = '';
            try { playlist = await fetchText(this, `${host}/index.php?v=/${player[2]}&playlist`, {referer: `${ANIDUB}/`}); } catch (error) { playlist = ''; }
            const list = [];
            for (const match of playlist.matchAll(/"link"\s*:\s*"([^"]+)"[\s\S]{0,400}?"label"\s*:\s*"(\d+)\s*сери/g)) {
                const hash = match[1].split('\\/').join('/').replace(/^\//, '');
                const number = Number(match[2]);
                if (number > 0 && /^s\d{1,4}\/[A-Za-z0-9]{8,64}$/.test(hash) && !list.some((item) => item.number === number)) list.push({number, ref: hash});
            }
            if (!list.length) list.push({number: 1, ref: player[2]});
            return {host, list};
        });
    },
    async stream(url, number) {
        const title = await this.episodes(url);
        const episode = title.list.find((item) => item.number === number);
        if (!episode) return null;
        const headers = {Referer: `${title.host}/`, Origin: title.host};
        // CDN nodes are picked at random per request and some never answer;
        // the master is asked again until it names another node.
        let master = '';
        for (let attempt = 0; attempt < 4; attempt += 1) {
            master = await fetchText(this, `${title.host}/vid.php?v=/${episode.ref}`, {headers});
            if (!/\/\/cdn1\.anivids\.link\//.test(master)) break;
        }
        return {url: `${title.host}/vid.php?v=/${episode.ref}`, text: master, headers};
    }
};

const amedia = {
    id: 'amedia',
    label: 'Amedia',
    hosts: [/^amd\.online$/, /^aser\.pro$/],
    proxied: false,
    async search(query) {
        const links = await dleSearch(this, AMEDIA, query, /https:\/\/amd\.online\/\d{1,7}-[a-z0-9_-]+\.html/gi);
        return links.filter((link) => !/\/episode\//.test(link));
    },
    async describe(url) {
        const html = await fetchText(this, url);
        const names = splitNames(firstMatch(html, /<h1[^>]*>([\s\S]*?)<\/h1>/))
            .concat(splitNames(firstMatch(html, /<meta property="og:title" content="([^"]+)"/)));
        // The first year link is the title's own; later ones belong to the
        // related titles listed further down the page.
        return {url, names, year: yearOf(firstMatch(html, /amd\.online\/anime\/god\/(\d{4})\//)), html};
    },
    async episodes(url) {
        return cached(`amedia:${url}`, PAGE_TTL_MS, async () => {
            const html = (await this.describe(url)).html;
            const list = [];
            for (const match of html.matchAll(/data-vid="(\d+)"\s+data-vlnk="\s*https:\/\/aser\.pro\/vod\/(\d+)\s*"/g)) {
                const number = Number(match[1]);
                if (number > 0 && !list.some((item) => item.number === number)) list.push({number, ref: match[2]});
            }
            if (!list.length) {
                const single = firstMatch(html, /<iframe[^>]+src="https:\/\/aser\.pro\/vod\/(\d+)"/);
                if (single) list.push({number: 1, ref: single});
            }
            return {list};
        });
    },
    async stream(url, number) {
        const episode = (await this.episodes(url)).list.find((item) => item.number === number);
        if (!episode) return null;
        const vod = await fetchText(this, `https://aser.pro/vod/${episode.ref}`, {referer: `${AMEDIA}/`});
        const master = firstMatch(vod, /file:\s*"(https:\/\/[^"]+\.m3u8[^"]*)"/);
        return master ? {url: master, direct: true} : null;
    }
};

const sameband = {
    id: 'sameband',
    label: 'SameBand',
    hosts: [/^sameband\.studio$/],
    proxied: true,
    async search(query) {
        return dleSearch(this, SAMEBAND, query, /https:\/\/sameband\.studio\/anime\/\d{1,7}-[a-z0-9_-]+\.html/gi);
    },
    async describe(url) {
        const html = await fetchText(this, url, {referer: `${SAMEBAND}/`});
        const names = splitNames(firstMatch(html, /<h1[^>]*>([\s\S]*?)<\/h1>/))
            .concat(splitNames(firstMatch(html, /<meta property="og:title" content="([^"]+)"/)));
        // The release date in the info block: "29 сентября 2023".
        const year = yearOf(firstMatch(html, />\s*\d{1,2}\s+[а-яё]+\s+((?:19|20)\d{2})\s*<\/div>/i));
        return {url, names, year, html};
    },
    async episodes(url) {
        return cached(`sameband:${url}`, PAGE_TTL_MS, async () => {
            const html = (await this.describe(url)).html;
            const player = firstMatch(html, /<iframe[^>]+src\s*=\s*["']([^"']*\/v\/play\/[^"']+)["']/i);
            if (!player) return {list: []};
            const playerUrl = absoluteSameband(player);
            const playerHtml = await fetchText(this, playerUrl, {referer: url});
            const listPath = firstMatch(playerHtml, /file\s*:\s*["']([^"']+_list\.txt[^"']*)["']/);
            if (!listPath) return {list: []};
            let items = [];
            try { items = JSON.parse((await fetchText(this, absoluteSameband(listPath), {referer: playerUrl})).trim()); } catch (error) { items = []; }
            const list = [];
            (Array.isArray(items) ? items : []).forEach((item, index) => {
                const label = stripTags(item && item.title);
                const found = label.match(/сери[яи]\s*(\d+)/i) || label.match(/(\d+)\s*сери/i);
                const number = found ? Number(found[1]) : index + 1;
                const qualities = {};
                for (const entry of String(item && item.file || '').matchAll(/\[(\d{3,4})p?\]\s*(.+?)(?=\s*,\s*\[\d{3,4}p?\]|\s*$)/g)) {
                    qualities[entry[1]] = absoluteSameband(entry[2]);
                }
                if (number > 0 && Object.keys(qualities).length && !list.some((known) => known.number === number)) list.push({number, ref: qualities});
            });
            return {list};
        });
    },
    async stream(url, number) {
        const episode = (await this.episodes(url)).list.find((item) => item.number === number);
        if (!episode) return null;
        // One playlist per quality: they are listed in a master of our own so
        // the player can switch between them.
        const heights = Object.keys(episode.ref).map(Number).sort((a, b) => a - b);
        const text = ['#EXTM3U'].concat(...heights.map((height) => [
            `#EXT-X-STREAM-INF:BANDWIDTH=${height * 3000},RESOLUTION=${Math.round(height * 16 / 9)}x${height}`,
            episode.ref[height]
        ])).join('\n');
        return {url: `${SAMEBAND}/`, text, headers: {Referer: `${SAMEBAND}/`}};
    }
};

function absoluteSameband(path) {
    const value = String(path || '').trim();
    const url = /^https?:\/\//i.test(value) ? value : value.startsWith('//') ? `https:${value}`
        : `${SAMEBAND}${value.startsWith('/') ? '' : '/'}${value}`;
    return url.replace(/ /g, '%20');
}

const animebesst = {
    id: 'animebesst',
    label: 'Animebesst',
    hosts: [/^anime1\.best$/, /^ab\d*\.animebesst\.org$/, /^plus\d*\.aff1best\.org$/],
    proxied: false,
    async search(query) {
        let lastError;
        for (const base of ANIMEBESST) {
            try {
                return await dleSearch(this, base, query, /https:\/\/(?:anime1\.best|ab\d*\.animebesst\.org)\/anime1-online\/\d{1,7}-[a-z0-9._-]+\.html/gi);
            } catch (error) { lastError = error; }
        }
        throw lastError;
    },
    async describe(url) {
        const html = await fetchText(this, url);
        const names = splitNames(firstMatch(html, /<meta property="og:title" content="([^"]+)"/))
            .concat(splitNames(firstMatch(html, /<h1[^>]*>([\s\S]*?)<\/h1>/)));
        return {url, names, year: 0, html};
    },
    async episodes(url) {
        return cached(`animebesst:${url}`, PAGE_TTL_MS, async () => {
            const html = (await this.describe(url)).html;
            let entries = [];
            try { entries = JSON.parse(firstMatch(html, /var videoList\s*=\s*(\[[\s\S]*?\])\s*;/) || '[]'); } catch (error) { entries = []; }
            const list = [];
            entries.forEach((entry) => {
                const range = String(entry && entry.id || '').match(/^\s*(\d{1,4})(?:\s*-\s*(\d{1,4}))?/);
                const link = String(entry && entry.link || '').replace(/^\/\//, 'https://');
                if (!range || !/^https:\/\/[a-z0-9.-]+\/vod\/\d+$/i.test(link)) return;
                const from = Number(range[1]);
                const to = Number(range[2] || range[1]);
                for (let number = from; number <= to && number - from < 50; number += 1) {
                    if (number > 0 && !list.some((item) => item.number === number)) list.push({number, ref: link});
                }
            });
            return {list};
        });
    },
    async stream(url, number) {
        const episode = (await this.episodes(url)).list.find((item) => item.number === number);
        if (!episode) return null;
        const player = await fetchText(this, episode.ref, {referer: `${new URL(url).origin}/`});
        const master = firstMatch(player, /\bfile\s*:\s*["'](https:\/\/[^"'\s]+\.m3u8[^"'\s]*)["']/);
        return master ? {url: master, direct: true} : null;
    }
};

// AnimeON, a Ukrainian catalogue with a public JSON API. One title carries
// many Ukrainian dubbings, each on one or more players. Only Ashdi is played
// here: it gives the stream address openly in its page. Moon hides it in an
// encrypted script and Fenix behind an access token, and neither is worked
// around. Ashdi refuses some countries ("Змініть країну перегляду"); the
// lookup tries one episode first and offers nothing when the server is in
// such a country, so the list never shows dubbings that cannot play.
const ANIMEON = 'https://animeon.club';
const ASHDI_REGION_STUB = /Змініть країну|в цій країні/;
const ANIMEON_LIST = /^https:\/\/animeon\.club\/api\/player\/(\d{1,9})\/episodes\?playerId=(\d{1,9})&translationId=(\d{1,9})$/;

const animeon = {
    id: 'animeon',
    label: 'AnimeOn',
    hosts: [/^animeon\.club$/, /^(?:[a-z0-9-]+\.)*ashdi\.vip$/],
    proxied: true,
    proxyReferer: 'https://ashdi.vip/',
    async json(url) {
        return JSON.parse(await fetchText(this, url, {headers: {Accept: 'application/json'}, referer: `${ANIMEON}/`}));
    },
    // AnimeON titles are Ukrainian; its search also knows the English and
    // romaji names. The MyAnimeList id settles which result is this title.
    async findTitle(names, mal) {
        const queries = names.filter((name) => /[a-z]/i.test(name) && !/[а-яёіїєґ]/i.test(name)).slice(0, QUERIES_PER_SITE);
        for (const query of queries) {
            let results = [];
            try { results = (await this.json(`${ANIMEON}/api/anime/search?text=${encodeURIComponent(query)}`)).result || []; } catch (error) { continue; }
            const found = results.find((item) => Number(item && item.malId) === mal);
            if (found) return found;
        }
        return null;
    },
    async episodes(listUrl) {
        return cached(`animeon:${listUrl}`, PAGE_TTL_MS, async () => {
            const data = await this.json(`${listUrl}&take=500&skip=0`);
            const list = [];
            (data.episodes || []).forEach((item) => {
                const number = Number(item && item.episode);
                if (number > 0 && Number(item.id) > 0 && !list.some((known) => known.number === number)) list.push({number, ref: Number(item.id)});
            });
            return {list: list.sort((a, b) => a.number - b.number)};
        });
    },
    async ashdiPage(episodeId) {
        const video = await this.json(`${ANIMEON}/api/player/${episodeId}/episode`);
        const url = String(video && video.videoUrl || '');
        if (!/^https:\/\/ashdi\.vip\/vod\/\d{1,12}(?:\?[^#\s]*)?$/.test(url)) return null;
        return fetchText(this, url, {referer: `${ANIMEON}/`});
    },
    async findAll(names, year, mal) {
        if (!mal) return [];
        const title = await this.findTitle(names, mal);
        if (!title) return [];
        const data = await this.json(`${ANIMEON}/api/player/${Number(title.id)}/translations`);
        const offers = [];
        (data.translations || []).forEach((item) => {
            const translation = item && item.translation || {};
            const ashdi = (item.player || []).find((player) => String(player && player.name).toLowerCase() === 'ashdi');
            if (!ashdi || !(Number(translation.id) > 0)) return;
            offers.push({dubbing: String(translation.name || '').trim() || 'AnimeOn',
                page: `${ANIMEON}/api/player/${Number(title.id)}/episodes?playerId=${Number(ashdi.id)}&translationId=${Number(translation.id)}`});
        });
        const found = [];
        for (const offer of offers) {
            const episodes = (await this.episodes(offer.page).catch(() => ({list: []}))).list;
            if (episodes.length) found.push(Object.assign(offer, {episodes: episodes.map((item) => item.number)}));
        }
        if (!found.length) return [];
        // One page tells whether Ashdi serves this country at all.
        const sample = (await this.episodes(found[0].page)).list[0];
        const page = sample ? await this.ashdiPage(sample.ref).catch(() => null) : null;
        if (!page || ASHDI_REGION_STUB.test(page)) return [];
        return found.map((offer) => ({id: this.id, label: this.label, player: this.label, dubbing: offer.dubbing, page: offer.page, episodes: offer.episodes}));
    },
    async stream(listUrl, number) {
        if (!ANIMEON_LIST.test(listUrl)) return null;
        const episode = (await this.episodes(listUrl)).list.find((item) => item.number === number);
        if (!episode) return null;
        const page = await this.ashdiPage(episode.ref);
        if (!page) return null;
        if (ASHDI_REGION_STUB.test(page)) throw new Error('Ashdi does not serve the country this server is in');
        const master = firstMatch(page, /\bfile\s*:\s*['"](https:\/\/[^'"\s]+\.m3u8[^'"\s]*)['"]/);
        if (!master) return null;
        return {url: master, text: await fetchText(this, master, {referer: this.proxyReferer}), headers: {}};
    }
};

const SITES = [anidub, amedia, sameband, animebesst, animeon];
const SITE_BY_ID = new Map(SITES.map((site) => [site.id, site]));

// ---------------------------------------------------------------- lookup

const findCache = new Map();

async function findOnSite(site, names, year) {
    const queries = [];
    if (names[0]) queries.push(names[0]);
    const latin = names.find((name) => /[a-z]/i.test(name) && !/[а-яё]/i.test(name));
    if (latin && !queries.includes(latin)) queries.push(latin);
    const seen = new Set();
    for (const query of queries.slice(0, QUERIES_PER_SITE)) {
        let links = [];
        try { links = await site.search(query); } catch (error) { continue; }
        const fresh = links.filter((link) => !seen.has(link)).slice(0, CANDIDATES_PER_SITE);
        fresh.forEach((link) => seen.add(link));
        const candidates = (await Promise.all(fresh.map((link) => site.describe(link).catch(() => null)))).filter(Boolean);
        const picked = pickCandidate(candidates, names, year);
        if (picked) {
            const episodes = (await site.episodes(picked.url)).list.map((item) => item.number).sort((a, b) => a - b);
            return episodes.length ? {id: site.id, label: site.label, page: picked.url, episodes} : null;
        }
    }
    return null;
}

async function find(names, year, siteIds, mal) {
    const sites = SITES.filter((site) => !siteIds.length || siteIds.includes(site.id));
    const key = JSON.stringify([names, year, mal || 0, sites.map((site) => site.id)]);
    const entry = findCache.get(key);
    if (entry && Date.now() - entry.at < FIND_TTL_MS) return entry.value;
    // A site with several dubbings per title (AnimeON) answers with a list.
    const value = Promise.all(sites.map((site) => (site.findAll ? site.findAll(names, year, mal) : findOnSite(site, names, year)).catch(() => null)))
        .then((found) => [].concat(...found.map((item) => (Array.isArray(item) ? item : [item]))).filter(Boolean));
    findCache.set(key, {at: Date.now(), value});
    value.catch(() => findCache.delete(key));
    if (findCache.size > 300) findCache.delete(findCache.keys().next().value);
    return value;
}

// ---------------------------------------------------------------- routes

function createSourceRoutes(tools) {
    const {encodeTarget, decodeTarget, signedTarget, verifiedTarget, playbackBase, sendJson, rewritePlaylist, absolute, log} = tools;

    // `origin` is the page the upstream expects as Referer (AniDub's rotating
    // player host). It is checked against the site's own pattern on use.
    function proxiedLink(request, site, value, baseUrl, origin) {
        const tail = origin ? `&o=${encodeURIComponent(origin)}` : '';
        return `${playbackBase(request)}/sources/p/${site.id}?${signedTarget(absolute(value, baseUrl))}${tail}`;
    }

    function sendPlaylist(response, text) {
        response.writeHead(200, {
            'Content-Type': 'application/vnd.apple.mpegurl',
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-store',
            'Content-Length': Buffer.byteLength(text)
        });
        response.end(text);
    }

    async function handleFind(request, response, query) {
        const names = query.getAll('name').map((name) => String(name).trim()).filter(Boolean).slice(0, 8);
        if (!names.length) return sendJson(response, 400, {error: 'name is required'});
        const year = yearOf(query.get('year'));
        const siteIds = String(query.get('sites') || '').split(',').map((id) => id.trim()).filter((id) => SITE_BY_ID.has(id));
        const mal = Number(query.get('mal')) > 0 ? Number(query.get('mal')) : 0;
        const found = await find(names, year, siteIds, mal);
        return sendJson(response, 200, {
            sources: found.map((item) => ({
                id: item.id,
                label: item.label,
                player: item.player || item.label,
                dubbing: item.dubbing || item.label,
                episodes: item.episodes,
                // The plugin appends "<episode>/index.m3u8".
                play: `/sources/play/${item.id}/${encodeTarget(item.page)}/`
            }))
        });
    }

    async function handlePlay(request, response, path) {
        const match = path.match(/^\/sources\/play\/([a-z]+)\/([A-Za-z0-9_-]+)\/(\d{1,4})\/index\.m3u8$/);
        const site = match && SITE_BY_ID.get(match[1]);
        if (!site) return sendJson(response, 404, {error: 'unknown source'});
        const page = decodeTarget(match[2]);
        if (!hostAllowed(site, page)) return sendJson(response, 400, {error: 'invalid title page'});
        const stream = await site.stream(page, Number(match[3]));
        if (!stream) return sendJson(response, 404, {error: 'episode not found'});
        if (stream.direct) {
            // The CDN answers with CORS and checks no headers: the player
            // fetches it itself and no bytes pass through this service.
            response.writeHead(302, {Location: stream.url, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store'});
            return response.end();
        }
        const origin = stream.headers && stream.headers.Origin || '';
        const text = rewritePlaylist(stream.text, stream.url, (value, baseUrl) => proxiedLink(request, site, value, baseUrl, origin));
        return sendPlaylist(response, text);
    }

    async function handleProxy(request, response, path, query) {
        const site = SITE_BY_ID.get(path.slice('/sources/p/'.length));
        if (!site || !site.proxied) return sendJson(response, 404, {error: 'unknown source'});
        const target = verifiedTarget(query.get('u'), query.get('s'));
        if (!target) return sendJson(response, 403, {error: 'invalid stream signature'});
        const headers = {};
        let origin = '';
        if (site.id === 'anidub') {
            origin = /^https:\/\/player\d*\.ladonyvesna2005\.info$/.test(query.get('o') || '') ? query.get('o') : '';
            if (origin) { headers.Referer = `${origin}/`; headers.Origin = origin; }
        } else {
            headers.Referer = site.proxyReferer || `${SAMEBAND}/`;
        }
        const upstream = await fetchFrom(site, target, {headers, range: request.headers.range});
        const contentType = upstream.headers.get('content-type') || '';
        if (/mpegurl/i.test(contentType) || /\.m3u8(?:[?#]|$)/i.test(target)) {
            const text = await upstream.text();
            if (/^#EXTM3U/.test(text.trim())) {
                return sendPlaylist(response, rewritePlaylist(text, target, (value, baseUrl) => proxiedLink(request, site, value, baseUrl, origin)));
            }
            response.writeHead(upstream.status, {'Content-Type': contentType || 'text/plain', 'Access-Control-Allow-Origin': '*'});
            return response.end(text);
        }
        const out = {'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store'};
        ['content-type', 'content-length', 'content-range', 'accept-ranges'].forEach((name) => {
            const value = upstream.headers.get(name);
            if (value) out[name] = value;
        });
        response.writeHead(upstream.status, out);
        if (!upstream.body) return response.end();
        // A player that seeks or stops drops the connection; the upstream
        // download stops with it instead of running to the end.
        const body = Readable.fromWeb(upstream.body);
        response.on('close', () => body.destroy());
        body.on('error', () => response.end());
        body.pipe(response);
    }

    // Returns true when the request was one of the source routes.
    return function route(request, response, path, query) {
        let handler = null;
        if (path === '/sources/find') handler = () => handleFind(request, response, query);
        else if (path.startsWith('/sources/play/')) handler = () => handlePlay(request, response, path);
        else if (path.startsWith('/sources/p/')) handler = () => handleProxy(request, response, path, query);
        if (!handler) return false;
        handler().catch((error) => {
            log(`sources: ${error.message}`);
            if (!response.headersSent) sendJson(response, 502, {error: error.message});
            else response.end();
        });
        return true;
    };
}

module.exports = {
    createSourceRoutes,
    find,
    normalize,
    splitNames,
    pickCandidate,
    SITES
};
