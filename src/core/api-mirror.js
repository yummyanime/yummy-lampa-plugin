(function (window) {
    'use strict';

    // Where api.yani.tv does not open (a blocked address, a broken DNS), the
    // API is read through YummyAnime's own mirrors instead, one after another.
    //
    // The mirror allows only plain requests from Lampa: its CORS preflight
    // names a single website, so a request with our own headers never leaves
    // the browser. It therefore gets no token, answers as for a guest, and
    // cannot save anything: changes wait in the mutation queue.
    var STORAGE_KEY = 'yani_api_mirror_at';
    var REMEMBER = 24 * 60 * 60 * 1000;
    var REMEMBER_STEP = 60 * 60 * 1000;
    // How long the main address may stay silent before the mirror is asked too.
    var PATIENCE = 6000;
    // The same after a day on which the mirror was needed.
    var SHORT_PATIENCE = 1500;
    var PROBE_INTERVAL = 2 * 60 * 1000;
    var PROBE_TIMEOUT = 5000;

    // Only the signed-in viewer can read these; the mirror has no answer.
    function personal(path) {
        return /^\/(profile|users|video)([\/?]|$)/.test(path);
    }

    function create(deps) {
        var config = deps.config;
        var send = deps.send; // (url, options, canRetry, timeout)
        var now = deps.now || function () { return Date.now(); };
        var active = false;
        var announced = false;
        var probedAt = 0;
        // The mirror that answered last is asked first next time.
        var preferred = 0;

        function mirrors() {
            var list = (config.apiMirrors || []).filter(Boolean);
            return list.slice(preferred).concat(list.slice(0, preferred));
        }

        function mirrorBase() {
            return mirrors()[0] || '';
        }

        function rememberedAt() {
            return Number(window.LampaYaniStorage.read(STORAGE_KEY, 0)) || 0;
        }

        function neededLately() {
            var age = now() - rememberedAt();
            return rememberedAt() > 0 && age >= 0 && age < REMEMBER;
        }

        function mainAnswered() {
            if (!active) return;
            active = false;
            if (deps.onRestored) deps.onRestored();
        }

        // Both are known now: the main address failed and the mirror works.
        function confirmMirror() {
            var first = !announced && !neededLately();
            announced = true;
            if (Math.abs(now() - rememberedAt()) > REMEMBER_STEP) Lampa.Storage.set(STORAGE_KEY, String(now()), true);
            if (first && deps.onMirror) deps.onMirror();
        }

        function askMain(path, options, canRetry, timeout) {
            return send(config.apiBase + path, options, canRetry, timeout).then(function (response) {
                mainAnswered();
                return {response: response, mirror: false};
            });
        }

        function askOneMirror(base, path, options, timeout) {
            return send(base + path, {
                method: 'GET',
                headers: {
                    Accept: 'application/json',
                    'Accept-Language': options.headers && options.headers.Lang || 'ru'
                },
                signal: options.signal
            }, false, timeout).then(function (response) {
                if (!response.ok) throw new Error('YummyAnime mirror: ' + response.status);
                // A check page of a web filter instead of an answer.
                var type = response.headers && response.headers.get && response.headers.get('content-type');
                if (type && type.indexOf('json') < 0) throw new Error('YummyAnime mirror: ' + type);
                return {response: response, mirror: true};
            });
        }

        function askMirror(path, options, timeout) {
            var list = mirrors();
            function next(index, lastError) {
                if (index >= list.length || (options.signal && options.signal.aborted)) return Promise.reject(lastError);
                return askOneMirror(list[index], path, options, timeout).then(function (result) {
                    preferred = Math.max(0, (config.apiMirrors || []).filter(Boolean).indexOf(list[index]));
                    return result;
                }, function (error) {
                    return next(index + 1, error);
                });
            }
            return next(0, new Error('YummyAnime mirror: none'));
        }

        // While the mirror is in use, a small request now and then finds out
        // whether the main address is back, so no screen has to wait for it.
        function probeMain(options) {
            if (now() - probedAt < PROBE_INTERVAL) return;
            probedAt = now();
            askMain('/anime?limit=1', {method: 'GET', headers: options.headers}, false, PROBE_TIMEOUT).catch(confirmMirror);
        }

        // Resolves with {response, mirror}. An error is always the one of the
        // main address, so callers see a failed connection as before.
        function request(path, options, canRetry, timeout) {
            if (!mirrorBase() || (options.method || 'GET') !== 'GET') return askMain(path, options, canRetry, timeout);
            if (personal(path)) {
                return active ? askMain(path, options, false, PROBE_TIMEOUT) : askMain(path, options, canRetry, timeout);
            }
            if (active) {
                probeMain(options);
                return askMirror(path, options, timeout).catch(function () {
                    return askMain(path, options, canRetry, timeout);
                });
            }
            return new Promise(function (resolve, reject) {
                var mirrorAsked = false;
                var mirrorFailed = false;
                var mirrorWorked = false;
                var mainError = null;
                var settled = false;
                var timer = setTimeout(tryMirror, neededLately() ? SHORT_PATIENCE : PATIENCE);

                function cancelled() {
                    return Boolean(options.signal && options.signal.aborted);
                }
                function tryMirror() {
                    if (mirrorAsked || settled) return;
                    mirrorAsked = true;
                    askMirror(path, options, timeout).then(function (result) {
                        mirrorWorked = true;
                        if (settled) return;
                        settled = true;
                        active = true;
                        probedAt = now();
                        if (mainError) confirmMirror();
                        resolve(result);
                    }, function () {
                        mirrorFailed = true;
                        if (mainError && !settled) {
                            settled = true;
                            reject(mainError);
                        }
                    });
                }

                askMain(path, options, canRetry, timeout).then(function (result) {
                    clearTimeout(timer);
                    if (settled) return;
                    settled = true;
                    resolve(result);
                }, function (error) {
                    clearTimeout(timer);
                    mainError = error || new Error('YummyAnime API is unreachable');
                    if (mirrorWorked && !cancelled()) confirmMirror();
                    if (settled) return;
                    if (mirrorFailed || cancelled()) {
                        settled = true;
                        reject(mainError);
                        return;
                    }
                    tryMirror();
                });
            });
        }

        return {
            request: request,
            active: function () { return active; },
            // True when the main address is not to be waited for.
            expected: function () { return active || neededLately(); }
        };
    }

    // The mirror knows no viewer, so the list mark and the rating of a title
    // are taken over from the answer saved for this account.
    function carryViewerMarks(payload, saved) {
        var marks = {};
        var found = false;
        function visit(value, callback) {
            if (!value || typeof value !== 'object') return;
            if (!Array.isArray(value) && value.anime_id) callback(value);
            Object.keys(value).forEach(function (key) { visit(value[key], callback); });
        }
        visit(saved, function (item) {
            if (item.user && typeof item.user === 'object') {
                marks[item.anime_id] = item.user;
                found = true;
            }
        });
        if (found) visit(payload, function (item) {
            if (!item.user && marks[item.anime_id]) item.user = marks[item.anime_id];
        });
        return payload;
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.ApiMirror = window.LampaYaniApiMirror = {create: create, personal: personal, carryViewerMarks: carryViewerMarks};
}(window));
