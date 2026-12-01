(function (window) {
    'use strict';

    // Episode frames from Kodik. The player page of an episode lists its
    // preview frames (the `thumbnails` array it uses for scrubbing); the
    // frames are ordinary images, but the page itself sends no CORS headers.
    // It is read natively on Android, otherwise through the self-hosted
    // resolver (/kodik/thumbnails) or the viewer's own CORS proxy. Without
    // any of them there are no Kodik frames.

    var CACHE_TTL = 30 * 60 * 1000;
    var CACHE_LIMIT = 300;
    var HOSTS = /^(?:[a-z0-9-]+\.)?(?:kodikplayer\.com|kodik\.info|kodik\.biz|kodik\.cc|aniqit\.com)$/i;
    var PAGE_PATH = /^\/(?:seria|season|serial|video|film)\/\d+\/[a-f0-9]{16,64}\//i;
    var cache = {};
    var cacheKeys = [];

    function timeout() {
        return Number((window.LampaYaniConfig && LampaYaniConfig.requestTimeout) || 15000);
    }

    // The player page as an https address, or '' when it is not Kodik's.
    function playerUrl(value) {
        var text = String(value || '').trim();
        if (text.indexOf('//') === 0) text = 'https:' + text;
        var match = /^https?:\/\/([^/?#]+)(\/[^?#]*)?/i.exec(text);
        if (!match || !HOSTS.test(match[1]) || !PAGE_PATH.test(match[2] || '')) return '';
        return text.replace(/^http:/i, 'https:').replace(/#.*$/, '');
    }

    function videoPage(video) {
        var data = video && video.data || {};
        return playerUrl(video && (video.iframe_url || video.iframeUrl || video.url) || data.iframe_url || '');
    }

    // The frame links listed by a player page, thumb001 first.
    function parseThumbnails(html) {
        var list = /thumbnails\s*=\s*\[([^\]]*)\]/.exec(String(html || ''));
        if (!list) return [];
        var links = [];
        var pattern = /["']((?:https?:)?\/\/[^"'\s]+?\.(?:jpe?g|png|webp))["']/gi;
        var match;
        while ((match = pattern.exec(list[1]))) {
            var link = match[1].indexOf('//') === 0 ? 'https:' + match[1] : match[1];
            if (links.indexOf(link) < 0) links.push(link);
        }
        return links.sort(function (a, b) {
            var left = /thumb(\d+)/.exec(a);
            var right = /thumb(\d+)/.exec(b);
            return (left ? Number(left[1]) : 0) - (right ? Number(right[1]) : 0);
        });
    }

    function isAndroid() {
        return !!(window.AndroidJS || window.Android) ||
            !!(window.Lampa && Lampa.Platform && Lampa.Platform.is && Lampa.Platform.is('android'));
    }

    // How a player page can be read here: 'android', 'resolver', 'proxy' or ''.
    function transport() {
        if (isAndroid() && window.Lampa && Lampa.Reguest) return 'android';
        if (window.LampaYaniResolver && LampaYaniResolver.enabled && LampaYaniResolver.enabled()) return 'resolver';
        if (window.LampaYaniCorsProxy && LampaYaniCorsProxy.enabled()) return 'proxy';
        return '';
    }

    function nativeText(url) {
        return new Promise(function (resolve, reject) {
            var network = new Lampa.Reguest();
            if (network.timeout) network.timeout(timeout());
            network.native(url, function (value) {
                resolve(typeof value === 'string' ? value : JSON.stringify(value || ''));
            }, function (error) {
                reject(new Error(String(error && (error.status || error.message) || 'Kodik page request failed')));
            }, false, {dataType: 'text', timeout: timeout()});
        });
    }

    function browserText(url) {
        var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timer = setTimeout(function () { if (controller) controller.abort(); }, timeout());
        var options = {method: 'GET', credentials: 'omit'};
        if (controller) options.signal = controller.signal;
        return fetch(url, options).then(function (response) {
            clearTimeout(timer);
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.text();
        }, function (error) {
            clearTimeout(timer);
            throw error;
        });
    }

    function load(page, way) {
        if (way === 'android') return nativeText(page).then(parseThumbnails);
        if (way === 'proxy') return browserText(LampaYaniCorsProxy.wrap(page)).then(parseThumbnails);
        return LampaYaniResolver.requestJson(LampaYaniResolver.baseUrl() + '/kodik/thumbnails?url=' + encodeURIComponent(page))
            .then(function (payload) { return Array.isArray(payload && payload.thumbnails) ? payload.thumbnails : []; });
    }

    function remember(key, value) {
        delete cache[key];
        cache[key] = {time: Date.now(), value: value};
        cacheKeys = cacheKeys.filter(function (item) { return item !== key; });
        cacheKeys.push(key);
        while (cacheKeys.length > CACHE_LIMIT) delete cache[cacheKeys.shift()];
        return value;
    }

    /**
     * The first frame of a Kodik episode, or '' when the video is not on
     * Kodik, the page cannot be read here or lists no frames. Never rejects.
     */
    function frame(video) {
        var page = videoPage(video);
        var way = transport();
        if (!page || !way) return Promise.resolve('');
        var hit = cache[page];
        if (hit && Date.now() - hit.time < CACHE_TTL) return Promise.resolve(hit.value);
        return load(page, way).then(function (links) {
            return remember(page, links[0] || '');
        }).catch(function (error) {
            console.warn('[YummyAnime] Kodik frames are unavailable', error && error.message || error);
            return '';
        });
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.KodikFrames = window.LampaYaniKodikFrames = {
        frame: frame,
        playerUrl: playerUrl,
        videoPage: videoPage,
        parseThumbnails: parseThumbnails,
        transport: transport,
        available: function () { return Boolean(transport()); }
    };
}(window));
