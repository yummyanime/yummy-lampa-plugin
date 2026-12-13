(function (window) {
    'use strict';

    // The LG system player. Lampa starts it (quality choice, prerolls and
    // player events stay Lampa's), but describes every video as Matroska and
    // drops the reason when no player app opens. The one launch request that
    // carries our episode is therefore corrected on its way to the TV: the
    // real media type, the player app this webOS version has, and an answer
    // when nothing opened.

    var MANAGER = 'luna://com.webos.applicationManager';
    // webOS 6 and later, 3-5, 1-2.
    var APPS = ['com.webos.app.mediadiscovery', 'com.webos.app.photovideo', 'com.webos.app.smartshare'];
    var TYPES = {
        m3u8: 'application/vnd.apple.mpegurl',
        mpd: 'application/dash+xml',
        mp4: 'video/mp4',
        m4v: 'video/mp4',
        webm: 'video/webm',
        mkv: 'video/x-matroska'
    };
    var DLNA = 'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000';
    var STATUS_TIMEOUT = 1500;
    var LAUNCH_TIMEOUT = 6000;
    var SAVED = 'yani_webos_player_last';
    var release = null;

    function service() {
        var webOS = window.webOS;
        return webOS && webOS.service && typeof webOS.service.request === 'function' ? webOS.service : null;
    }

    // Kodik addresses end in "720.mp4:hls:manifest.m3u8": the last one counts.
    function extension(url, hint) {
        var path = String(url || '').split(/[?#]/)[0];
        var match = /\.([a-z0-9]{2,4})$/i.exec(path);
        var found = match ? match[1].toLowerCase() : '';
        if (TYPES[found]) return found;
        hint = String(hint || '').toLowerCase();
        return TYPES[hint] ? hint : 'mp4';
    }

    function mimeType(url, hint) {
        return TYPES[extension(url, hint)];
    }

    function fileName(title) {
        return String(title || '').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'YummyAnime';
    }

    // What the support screen shows after a launch; no address is kept.
    function remember(app, url, result) {
        try {
            window.Lampa.Storage.set(SAVED, {app: app.replace('com.webos.app.', ''), type: extension(url), result: result, time: Date.now()});
        } catch (ignore) { /* the report is optional */ }
    }

    function last() {
        var saved = window.LampaYaniStorage ? window.LampaYaniStorage.read(SAVED, null) : null;
        return saved && saved.app ? saved : null;
    }

    // Player apps found on this TV first. A TV that does not tell is asked to
    // open them in turn all the same.
    function installedFirst(send, done) {
        var waiting = APPS.length;
        var found = {};
        var finished = false;
        function finish() {
            if (finished) return;
            finished = true;
            done(APPS.filter(function (id) { return found[id]; }).concat(APPS.filter(function (id) { return !found[id]; })));
        }
        function answered() {
            waiting -= 1;
            if (!waiting) finish();
        }
        setTimeout(finish, STATUS_TIMEOUT);
        APPS.forEach(function (id) {
            try {
                send(MANAGER, {
                    method: 'getAppLoadStatus',
                    parameters: {appId: id},
                    onSuccess: function (answer) { found[id] = Boolean(answer && answer.exist); answered(); },
                    onFailure: answered
                });
            } catch (error) { answered(); }
        });
    }

    function open(send, payload, options) {
        installedFirst(send, function (apps) {
            var errors = [];
            function attempt(index) {
                var id = apps[index];
                if (!id) {
                    var reason = errors.join(', ');
                    remember(apps[0], payload.fullPath, reason);
                    console.warn('[YummyAnime webOS player] Not opened:', reason);
                    options.failed(reason);
                    return;
                }
                var answered = false;
                function settle(error) {
                    if (answered) return;
                    answered = true;
                    if (error) {
                        errors.push(id.replace('com.webos.app.', '') + ' ' + error);
                        attempt(index + 1);
                        return;
                    }
                    remember(id, payload.fullPath, '');
                    if (options.opened) options.opened(id);
                }
                // Silence is not a refusal: the player may be on screen already.
                setTimeout(function () { settle(''); }, LAUNCH_TIMEOUT);
                try {
                    send(MANAGER, {
                        method: 'launch',
                        parameters: {id: id, params: {payload: [payload]}},
                        onSuccess: function () { settle(''); },
                        onFailure: function (error) {
                            settle('[' + (error && error.errorCode || '?') + '] ' + (error && error.errorText || ''));
                        }
                    });
                } catch (error) {
                    settle(String(error && error.message || error));
                }
            }
            attempt(0);
        });
    }

    /**
     * Takes over Lampa's next launch of the LG player when it carries one of
     * `urls`. Returns false when this page cannot launch TV apps at all.
     */
    function prepare(options) {
        var target = service();
        if (!target) return false;
        if (release) release();
        var original = target.request;
        function send(uri, request) { return original.call(target, uri, request); }
        function restore() {
            if (target.request === intercept) target.request = original;
            if (release === restore) release = null;
        }
        function intercept(uri, request) {
            var parameters = request && request.method === 'launch' && request.parameters;
            var list = parameters && APPS.indexOf(parameters.id) >= 0 && parameters.params && parameters.params.payload;
            var sent = list && list[0];
            if (!sent) return send(uri, request);
            restore();
            if (options.urls.indexOf(sent.fullPath) < 0) return send(uri, request);
            var payload = {};
            Object.keys(sent).forEach(function (key) { payload[key] = sent[key]; });
            payload.dlnaInfo = {};
            Object.keys(sent.dlnaInfo || {}).forEach(function (key) { payload.dlnaInfo[key] = sent.dlnaInfo[key]; });
            payload.dlnaInfo.protocolInfo = 'http-get:*:' + mimeType(sent.fullPath, options.extension) + ':' + DLNA;
            payload.fullPath = sent.fullPath.split('#')[0];
            payload.fileName = fileName(sent.fileName);
            open(send, payload, options);
            return undefined;
        }
        try { target.request = intercept; } catch (ignore) { /* read-only: Lampa's own launch stays */ }
        release = restore;
        return true;
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.WebOsPlayer = window.LampaYaniWebOsPlayer = {
        prepare: prepare,
        mimeType: mimeType,
        fileName: fileName,
        last: last
    };
}(window));
