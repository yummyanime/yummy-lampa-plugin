'use strict';

// Aksor: the player's API hands out a DASH manifest on its CDN, and the CDN
// answers the manifest and every segment only when the request carries the
// player's page as Referer (anything else gets a scrambled body with status
// 203). A browser cannot set that header, so Lampa's internal player loads
// forever; this route fetches the files with it.
//
// Paths mirror the CDN's own layout, so the manifest's relative segment
// templates resolve back to this route without rewriting it:
//   /aksor/<video hash>/<quality key>/manifest.mpd
//   /aksor/<video hash>/<quality key>/<segment>.m4s
// Only the hash comes from the caller; the CDN address is always the one
// Aksor's API gives for it, so this is no open proxy.

const {Readable} = require('stream');

const PLAYER = 'https://player.aksor.tv';
const REFERER = `${PLAYER}/`;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const REQUEST_TIMEOUT_MS = Number(process.env.YANI_RESOLVER_SOURCE_TIMEOUT_MS || 15000);
const VIDEO_TTL_MS = 30 * 60 * 1000;
const PATH = /^\/aksor\/([a-f0-9]{16,64})\/(q360|q480|q720|q1080|q2k|q4k)\/([A-Za-z0-9_.$-]{1,120})$/i;
const FILE = /\.(?:mpd|m4s|mp4)$/i;

const videos = new Map();

// The quality links of one video, from Aksor's API, kept for a while: a
// player asks for hundreds of segments of the same video.
function videoLinks(hash) {
    const entry = videos.get(hash);
    if (entry && Date.now() - entry.at < VIDEO_TTL_MS) return entry.value;
    const value = fetch(`${PLAYER}/api/video/${hash}`, {
        headers: {'User-Agent': USER_AGENT, Accept: 'application/json', Referer: `${PLAYER}/video/${hash}`},
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    }).then((response) => {
        if (!response.ok) throw new Error(`aksor: HTTP ${response.status} for video ${hash}`);
        return response.json();
    }).then((payload) => (payload && payload.qualities) || {});
    videos.set(hash, {at: Date.now(), value});
    value.catch(() => videos.delete(hash));
    if (videos.size > 500) videos.delete(videos.keys().next().value);
    return value;
}

function createAksorRoute(tools) {
    const {sendJson, log} = tools;

    async function handle(request, response, match) {
        const [, hash, quality, file] = match;
        if (!FILE.test(file)) return sendJson(response, 400, {error: 'unsupported file'});
        const links = await videoLinks(hash.toLowerCase());
        const manifest = String(links[quality.toLowerCase()] || '').trim().replace(/ /g, '%20');
        if (!/^https:\/\//i.test(manifest)) return sendJson(response, 404, {error: 'quality not found'});
        const target = /\.mpd$/i.test(file) ? manifest : new URL(file, manifest).toString();
        if (new URL(target).host !== new URL(manifest).host) return sendJson(response, 400, {error: 'invalid file'});

        const headers = {'User-Agent': USER_AGENT, Accept: '*/*', Referer: REFERER};
        if (request.headers.range) headers.Range = request.headers.range;
        const upstream = await fetch(target, {headers, redirect: 'follow', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)});
        // 203 is the CDN refusing the request with a scrambled body.
        if (upstream.status === 203) return sendJson(response, 502, {error: 'aksor CDN refused the request'});
        const out = {'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store'};
        ['content-length', 'content-range', 'accept-ranges'].forEach((name) => {
            const value = upstream.headers.get(name);
            if (value) out[name] = value;
        });
        out['Content-Type'] = /\.mpd$/i.test(file) ? 'application/dash+xml' : (upstream.headers.get('content-type') || 'video/mp4');
        response.writeHead(upstream.status, out);
        if (!upstream.body) return response.end();
        // A player that seeks or stops drops the connection; the upstream
        // download stops with it.
        const body = Readable.fromWeb(upstream.body);
        response.on('close', () => body.destroy());
        body.on('error', () => response.end());
        return body.pipe(response);
    }

    // Returns true when the request was an Aksor route.
    return function route(request, response, path) {
        const match = path.match(PATH);
        if (!match) return false;
        handle(request, response, match).catch((error) => {
            log(`aksor: ${error.message}`);
            if (!response.headersSent) sendJson(response, 502, {error: error.message});
            else response.end();
        });
        return true;
    };
}

module.exports = {createAksorRoute, PATH};
