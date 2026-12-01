'use strict';

// Kodik: the player page of an episode lists its preview frames (the
// `thumbnails` array the player uses for scrubbing). The page sends no CORS
// headers, so a browser build of Lampa cannot read it; this route reads it
// and answers the frame links as JSON. The frames themselves are plain
// images on Kodik's CDN that any page may show.
//
//   GET /kodik/thumbnails?url=<player page>  ->  {thumbnails: ["https://…jpg", …]}
//
// Only Kodik player pages are fetched, so this is no open proxy. The links
// are signed for a limited time; answers are kept for a while only.

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const REQUEST_TIMEOUT_MS = Number(process.env.YANI_RESOLVER_SOURCE_TIMEOUT_MS || 15000);
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_LIMIT = 500;
const HOSTS = /^(?:[a-z0-9-]+\.)?(?:kodikplayer\.com|kodik\.info|kodik\.biz|kodik\.cc|aniqit\.com)$/i;
const PAGE_PATH = /^\/(?:seria|season|serial|video|film)\/\d+\/[a-f0-9]{16,64}\//i;

const cache = new Map();

// The page address as given by YummyAnime ("//kodikplayer.com/…"), or ''
// when it is not a Kodik player page.
function playerUrl(value) {
    let text = String(value || '').trim();
    if (text.indexOf('//') === 0) text = `https:${text}`;
    let url;
    try { url = new URL(text); } catch (error) { return ''; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    if (!HOSTS.test(url.hostname) || !PAGE_PATH.test(url.pathname)) return '';
    url.protocol = 'https:';
    url.hash = '';
    return url.toString();
}

// The frame links of a player page, in their own order (thumb001, thumb002 …).
function parseThumbnails(html) {
    const list = /thumbnails\s*=\s*\[([^\]]*)\]/.exec(String(html || ''));
    if (!list) return [];
    const links = [];
    const pattern = /["']((?:https?:)?\/\/[^"'\s]+?\.(?:jpe?g|png|webp))["']/gi;
    let match;
    while ((match = pattern.exec(list[1]))) {
        const link = match[1].indexOf('//') === 0 ? `https:${match[1]}` : match[1];
        if (links.indexOf(link) < 0) links.push(link);
    }
    return links.sort((a, b) => {
        const left = /thumb(\d+)/.exec(a);
        const right = /thumb(\d+)/.exec(b);
        return (left ? Number(left[1]) : 0) - (right ? Number(right[1]) : 0);
    });
}

async function thumbnails(url) {
    const hit = cache.get(url);
    if (hit && Date.now() - hit.time < CACHE_TTL_MS) return hit.links;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        const response = await fetch(url, {headers: {'User-Agent': USER_AGENT, Accept: 'text/html'}, signal: controller.signal, redirect: 'follow'});
        if (!response.ok) throw new Error(`Kodik answered ${response.status}`);
        const links = parseThumbnails(await response.text());
        cache.set(url, {time: Date.now(), links});
        while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
        return links;
    } finally {
        clearTimeout(timer);
    }
}

function createKodikRoute(deps) {
    const sendJson = deps.sendJson;
    const log = deps.log || function () {};
    return function route(request, response, path, params) {
        if (path !== '/kodik/thumbnails') return false;
        const url = playerUrl(params.get('url'));
        if (!url) {
            sendJson(response, 400, {error: 'not a Kodik player page'});
            return true;
        }
        thumbnails(url).then((links) => {
            sendJson(response, 200, {thumbnails: links});
        }).catch((error) => {
            log(`kodik thumbnails failed: ${error.message}`);
            sendJson(response, 502, {error: 'Kodik page is unavailable'});
        });
        return true;
    };
}

module.exports = {createKodikRoute, playerUrl, parseThumbnails};
