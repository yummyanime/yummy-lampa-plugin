(function (window) {
    'use strict';

    var config = window.LampaYaniConfig;
    var pendingRequests = {};
    var pendingRefreshes = {};
    var episodeThumbnailCache = {};
    var mutationFlush = null;
    // v1 was written but never read back, so whatever it holds is long out of date.
    var MUTATION_QUEUE_KEY = 'yani_pending_mutations_v2';
    var OLD_MUTATION_QUEUE_KEY = 'yani_pending_mutations_v1';
    var CACHE_PREFIX = 'lampa_yummyanime_cache_';
    var CACHE_INDEX_KEY = CACHE_PREFIX + 'index_v2';
    var MUTATION_MAX_ATTEMPTS = 8;

    // Order of comments chosen in the list: new, old or nice (most liked).
    var COMMENT_SORTS = ['new', 'old', 'nice'];
    function commentSort() {
        var value = window.Lampa && Lampa.Storage ? String(Lampa.Storage.get('yani_comments_sort', 'new') || 'new') : 'new';
        return COMMENT_SORTS.indexOf(value) >= 0 ? value : 'new';
    }

    // 1 = like, -1 = dislike, 0 = take the vote back. The answer carries the
    // new counts, so it is sent at once rather than queued.
    function vote(path, action) {
        if (!action) return request(path, {method: 'DELETE', auth: true});
        return request(path, {
            method: 'PUT',
            auth: true,
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({action: action > 0 ? 1 : -1})
        });
    }

    function readMutationQueue() {
        var items = LampaYaniStorage.read(MUTATION_QUEUE_KEY, []);
        return Array.isArray(items) ? items : [];
    }

    function writeMutationQueue(items) {
        if (!window.Lampa || !Lampa.Storage) return;
        Lampa.Storage.set(MUTATION_QUEUE_KEY, JSON.stringify((items || []).slice(-100)));
    }

    // A short mark of the signed-in account, '' for a guest: the cache and the
    // queue of one viewer must not reach another one on the same TV.
    function accountMark() {
        var auth = window.LampaYaniAuth;
        if (!auth || !auth.token || !auth.token()) return '';
        var login = String(auth.get && (auth.get() || {}).login || '').trim().toLowerCase();
        var hash = 5381;
        for (var index = 0; index < login.length; index++) hash = (hash * 33 + login.charCodeAt(index)) % 4294967296;
        return 'u' + hash.toString(36);
    }

    function queueMutation(path, options) {
        var entry = {
            id: Date.now() + ':' + Math.random().toString(36).slice(2),
            key: String(options.mutationKey || (options.method || 'POST') + ':' + path),
            path: path,
            method: options.method || 'POST',
            headers: options.headers || {},
            body: options.body,
            account: accountMark(),
            createdAt: Date.now(),
            attemptCount: 0
        };
        var items = readMutationQueue().filter(function (item) { return item && item.key !== entry.key; });
        items.push(entry);
        writeMutationQueue(items);
        return {queued: true, pending: items.length};
    }

    // The server has taken a newer change of the same thing, so an older one
    // still waiting in the queue must not be sent over it later.
    function dropSupersededMutation(key, startedAt) {
        var items = readMutationQueue();
        var account = accountMark();
        var current = items.filter(function (item) {
            return !(item && item.key === key && item.account === account && Number(item.createdAt || 0) <= startedAt);
        });
        if (current.length !== items.length) writeMutationQueue(current);
    }

    // A busy or broken server, as opposed to one that refused the change.
    function temporaryStatus(status) {
        return status === 408 || status === 425 || status === 429 || status >= 500;
    }

    // No answer at all or a temporary server error: the change is kept and
    // sent again later.
    function temporaryMutationFailure(error) {
        if (!error || error.name === 'AbortError') return false;
        var status = Number(error.status || 0);
        return !status || temporaryStatus(status);
    }

    function mutationDiagnostics() {
        var items = readMutationQueue();
        var oldestAt = 0;
        var maxAttemptCount = 0;
        items.forEach(function (item) {
            var createdAt = Number(item && item.createdAt || 0);
            var attempts = Number(item && item.attemptCount || 0);
            if (createdAt && (!oldestAt || createdAt < oldestAt)) oldestAt = createdAt;
            if (attempts > maxAttemptCount) maxAttemptCount = attempts;
        });
        return {
            pending: items.length,
            oldestAt: oldestAt,
            maxAttemptCount: maxAttemptCount
        };
    }

    // All episodes of a title from Tenrai's Jikan-compatible API, every page
    // merged into one list. Thumbnails and filler/recap marks both come from
    // it, so one cached request serves both.
    function malEpisodes(malId) {
        if (!malId) return Promise.resolve([]);
        var key = String(malId);
        if (episodeThumbnailCache[key]) return episodeThumbnailCache[key];
        function page(number) {
            return externalRequest('https://api.tenrai.org/v1', '/anime/' + encodeURIComponent(malId) + '/episodes?page=' + number, {
                timeout: 6000,
                retry: false
            });
        }
        episodeThumbnailCache[key] = page(1).then(function (first) {
            var pages = Math.max(1, Math.min(30, Number(first && first.pagination && first.pagination.last_visible_page || 1)));
            var requests = [];
            for (var number = 2; number <= pages; number += 1) requests.push(page(number).catch(function () { return {data: []}; }));
            return Promise.all(requests).then(function (rest) {
                var items = (first && first.data || []).slice();
                rest.forEach(function (payload) { items = items.concat(payload && payload.data || []); });
                return items;
            });
        }).catch(function () {
            delete episodeThumbnailCache[key];
            return [];
        });
        return episodeThumbnailCache[key];
    }

    function studioSlug(studio) {
        var value = studio && typeof studio === 'object' ? (studio.uri || studio.url) : studio;
        var parts = String(value || '').split(/[?#]/)[0].split('/').filter(Boolean);
        return parts.length ? parts[parts.length - 1] : '';
    }

    function sleep(milliseconds) {
        return new Promise(function (resolve) { setTimeout(resolve, milliseconds); });
    }

    var STATUS_WAIT = 6000;
    // The copy is made hourly, but GitHub may skip a few runs.
    var STATUS_MAX_AGE = 6 * 60 * 60 * 1000;

    function fetchWithRetry(url, options, canRetry, timeoutMs) {
        var retries = canRetry ? Number(config.requestRetries || 0) : 0;
        var timeout = Number(timeoutMs || config.requestTimeout || 15000);
        var externalSignal = options && options.signal;
        function attempt(number) {
            var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            var requestOptions = Object.assign({}, options);
            if (controller) requestOptions.signal = controller.signal;
            var timer;
            var abortRequest;
            if (controller && externalSignal) {
                abortRequest = function () { controller.abort(); };
                if (externalSignal.aborted) abortRequest();
                else if (externalSignal.addEventListener) externalSignal.addEventListener('abort', abortRequest, {once: true});
            }
            function cleanup() {
                clearTimeout(timer);
                if (abortRequest && externalSignal && externalSignal.removeEventListener) externalSignal.removeEventListener('abort', abortRequest);
            }
            var timeoutPromise = new Promise(function (resolve, reject) {
                timer = setTimeout(function () {
                    if (controller) controller.abort();
                    reject(new Error('YummyAnime request timeout'));
                }, timeout);
            });
            return Promise.race([fetch(url, requestOptions), timeoutPromise]).then(function (response) {
                cleanup();
                var retryableStatus = temporaryStatus(response.status);
                if (!response.ok && retryableStatus && number < retries && !(externalSignal && externalSignal.aborted)) {
                    return sleep(Math.pow(2, number) * 400).then(function () { return attempt(number + 1); });
                }
                return response;
            }).catch(function (error) {
                cleanup();
                var aborted = error && error.name === 'AbortError';
                if (number < retries && !aborted && !(externalSignal && externalSignal.aborted)) return sleep(Math.pow(2, number) * 400).then(function () { return attempt(number + 1); });
                throw error;
            });
        }
        return attempt(0);
    }

    var mirror = window.LampaYaniApiMirror ? LampaYaniApiMirror.create({
        config: config,
        send: fetchWithRetry,
        onMirror: function () {
            if (window.Lampa && Lampa.Noty && Lampa.Noty.show && window.LampaYaniI18n) Lampa.Noty.show(LampaYaniI18n.t('api_mirror_used'));
        },
        // Changes made meanwhile have been waiting for the main address.
        onRestored: function () { flushMutations(); }
    }) : null;

    function send(path, options, canRetry, timeout) {
        if (mirror) return mirror.request(path, options, canRetry, timeout);
        return fetchWithRetry(config.apiBase + path, options, canRetry, timeout).then(function (response) {
            return {response: response, mirror: false};
        });
    }

    // 429: YummyAnime takes no more requests for now, either too many at once
    // or the application's monthly limit is spent (how much is left comes in
    // X-Quota-* headers, which the server does not open to web pages). Said on
    // the extension's own screens only, and not with every failed request.
    var LIMIT_NOTICE_EVERY = 10 * 60 * 1000;
    var limitNoticeAt = 0;

    function noticeRequestLimit() {
        if (limitNoticeAt && Date.now() - limitNoticeAt < LIMIT_NOTICE_EVERY) return;
        if (!window.Lampa || !Lampa.Noty || !Lampa.Noty.show || !window.LampaYaniI18n) return;
        var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
        if (!active || String(active.component || '').indexOf('yani_') !== 0) return;
        limitNoticeAt = Date.now();
        // After the screen's own "could not load", which it explains.
        setTimeout(function () { Lampa.Noty.show(LampaYaniI18n.t('api_limit_reached')); }, 500);
    }

    // Neither address answered, see reachability.js.
    function unreachableText(verdict) {
        return verdict && window.LampaYaniI18n ? LampaYaniI18n.t('api_unreachable_' + verdict.reason).replace('{time}', verdict.time) : '';
    }

    var reachability = window.LampaYaniReachability ? LampaYaniReachability.create({
        apiBase: config.apiBase,
        status: function () { return window.LampaYaniApi.status(); },
        onVerdict: function (verdict) {
            if (!window.Lampa || !Lampa.Noty || !Lampa.Noty.show || !window.LampaYaniI18n) return;
            var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
            if (!active || String(active.component || '').indexOf('yani_') !== 0) return;
            // After the screen's own "could not load", which it explains.
            setTimeout(function () { Lampa.Noty.show(unreachableText(verdict)); }, 500);
        }
    }) : null;

    function markFromCache(payload) {
        if (!payload || typeof payload !== 'object') return payload;
        try {
            Object.defineProperty(payload, '__yaniFromCache', {value: true, configurable: true});
        } catch (error) {
            payload.__yaniFromCache = true;
        }
        return payload;
    }

    function fromCache(payload) {
        return Boolean(payload && payload.__yaniFromCache);
    }

    function readCache(key) {
        var cached = LampaYaniStorage.readLarge(key, null);
        return cached && typeof cached.time === 'number' && cached.data !== undefined ? cached : null;
    }

    // [{key, size}], oldest first.
    function readCacheIndex() {
        var entries = LampaYaniStorage.read(CACHE_INDEX_KEY, []);
        return (Array.isArray(entries) ? entries : []).filter(function (item) { return item && item.key; });
    }

    function writeCache(key, payload) {
        if (!window.Lampa || !Lampa.Storage) return;
        var text = JSON.stringify({time: Date.now(), data: payload});
        var maxSize = Number(config.cacheMaxSize || 1500000);
        var entries = readCacheIndex().filter(function (item) { return item.key !== key; });
        if (text.length > maxSize) {
            LampaYaniStorage.drop(key);
        } else {
            entries.push({key: key, size: text.length});
        }
        var total = entries.reduce(function (sum, item) { return sum + Number(item.size || 0); }, 0);
        // Room first, then the new answer, so localStorage does not overflow.
        while (entries.length && (entries.length > Number(config.cacheEntries || 80) || total > maxSize)) {
            var expired = entries.shift();
            total -= Number(expired.size || 0);
            LampaYaniStorage.drop(expired.key);
        }
        if (text.length <= maxSize) Lampa.Storage.set(key, text, true);
        Lampa.Storage.set(CACHE_INDEX_KEY, JSON.stringify(entries), true);
    }

    // Saved answers carry the viewer's own list marks and ratings, which are
    // out of date once the viewer changes one of them.
    function forgetAccountCache() {
        var account = accountMark();
        if (!account) return;
        var prefix = CACHE_PREFIX + 'v2_' + account + '_';
        var entries = readCacheIndex();
        var current = entries.filter(function (item) { return item.key.indexOf(prefix) !== 0; });
        if (current.length === entries.length) return;
        entries.forEach(function (item) { if (item.key.indexOf(prefix) === 0) LampaYaniStorage.drop(item.key); });
        Lampa.Storage.set(CACHE_INDEX_KEY, JSON.stringify(current), true);
    }

    // Before 0.64.12 nothing was ever deleted, so the first start clears what
    // older versions left behind.
    function cleanStoredCache() {
        LampaYaniStorage.drop(OLD_MUTATION_QUEUE_KEY);
        // Lampa cards found by titles only (v3) or after a lost request (v4).
        LampaYaniStorage.drop('yani_standard_native_matches_v3');
        LampaYaniStorage.drop('yani_standard_native_matches_v4');
        return LampaYaniStorage.sweep(CACHE_PREFIX, readCacheIndex().map(function (item) { return item.key; }).concat(CACHE_INDEX_KEY));
    }

    function payloadChanged(previous, current) {
        try {
            return JSON.stringify(previous) !== JSON.stringify(current);
        } catch (ignore) {
            return true;
        }
    }

    function emitCacheUpdate(path, payload, language) {
        if (typeof document === 'undefined' || !document.dispatchEvent) return;
        var detail = {path: path, payload: payload, language: language};
        var event;
        if (typeof CustomEvent === 'function') {
            event = new CustomEvent('yani:cache-updated', {detail: detail});
        } else if (document.createEvent) {
            event = document.createEvent('CustomEvent');
            event.initCustomEvent('yani:cache-updated', false, false, detail);
        }
        if (event) document.dispatchEvent(event);
    }

    function refreshCacheInBackground(path, options, cached, language) {
        var key = [language, path, options.auth ? 'auth' : 'public', options.token ? 'token' : ''].join('|');
        if (pendingRefreshes[key]) return;
        var refreshOptions = Object.assign({}, options, {
            cacheFirst: false,
            forceRefresh: true,
            backgroundRefresh: false,
            authRefreshChecked: true
        });
        pendingRefreshes[key] = request(path, refreshOptions).then(function (payload) {
            if (payloadChanged(cached.data, payload)) emitCacheUpdate(path, payload, language);
        }).catch(function () {
            // Cached content remains usable when a silent refresh fails.
        }).then(function () {
            delete pendingRefreshes[key];
        });
    }

    function request(path, options) {
        options = options || {};
        // A token cannot be refreshed while the main address is blocked, and
        // what the mirror can answer needs no token.
        var mirrored = mirror && mirror.expected() && (options.method || 'GET') === 'GET' && !LampaYaniApiMirror.personal(path);
        if (options.auth && !options.authRefreshChecked && !mirrored && window.LampaYaniAuth && LampaYaniAuth.token() && LampaYaniAuth.refreshIfNeeded) {
            var refreshedOptions = Object.assign({}, options, {authRefreshChecked: true});
            return LampaYaniAuth.refreshIfNeeded().then(function () {
                return request(path, refreshedOptions);
            }).catch(function (error) {
                if ((options.method || 'GET') !== 'GET' && options.queueMutation && temporaryMutationFailure(error)) {
                    return queueMutation(path, options);
                }
                throw error;
            });
        }
        var headers = Object.assign({}, options.headers || {});
        var apiLanguage = window.LampaYaniI18n ? LampaYaniI18n.getLanguage() : 'ru';
        var cacheKey = CACHE_PREFIX + 'v2_' + (options.auth && accountMark() || 'guest') + '_' + apiLanguage + '_' + path;
        var startedAt = Date.now();
        var cacheTtl = options.cacheTtl || config.cacheTtl || 300000;
        var method = options.method || 'GET';

        // Stable public sections are cache-first: revisiting them should not
        // wait for the network. Expired data is still kept as an offline
        // fallback while a normal request tries to refresh it.
        var cached = method === 'GET' && options.cache !== false ? readCache(cacheKey) : null;
        // `sameDay`: a copy saved before midnight is not used, however young.
        var outdated = options.sameDay && cached && new Date(cached.time).toDateString() !== new Date().toDateString();
        if (options.cacheFirst && !options.forceRefresh && cached && !outdated && config.isFresh(cached.time, cacheTtl)) {
            // `refreshAfter`: a younger copy is not even checked for changes.
            var settled = options.refreshAfter && config.isFresh(cached.time, options.refreshAfter);
            if (options.backgroundRefresh !== false && !settled) refreshCacheInBackground(path, options, cached, apiLanguage);
            return Promise.resolve(cached.data);
        }

        var applicationToken = config.applicationToken ? config.applicationToken() : config.applicationHeader;
        if (applicationToken) headers['X-Application'] = applicationToken;
        if (options.auth && LampaYaniAuth && LampaYaniAuth.token()) headers.Authorization = 'Bearer ' + LampaYaniAuth.token();
        headers.Accept = 'application/json';
        headers.Lang = apiLanguage;
        if (options.token) headers.Authorization = 'Bearer ' + options.token;

        var pendingKey = method === 'GET' && options.dedupe !== false && !options.signal
            ? [apiLanguage, path, options.auth ? 'auth' : 'public', options.token ? 'token' : ''].join('|')
            : '';
        if (pendingKey && pendingRequests[pendingKey]) return pendingRequests[pendingKey];

        var fromMirror = false;
        var answered = false;
        var operation = send(path, {
            method: method,
            headers: headers,
            body: options.body,
            signal: options.signal
        }, method === 'GET' && options.retry !== false, options.timeout).then(function (result) {
            var response = result.response;
            fromMirror = result.mirror;
            answered = true;
            if (reachability) reachability.answered();
            if (!response.ok) {
                var responseError = new Error('YummyAnime API: ' + response.status);
                responseError.status = response.status;
                if (response.status === 429) noticeRequestLimit();
                throw responseError;
            }
            return response.json();
        }).then(function (payload) {
            if (fromMirror && options.auth && accountMark()) {
                // An answer for a guest must not replace the account's own.
                var own = cached || (options.cache !== false ? readCache(cacheKey) : null);
                return own ? LampaYaniApiMirror.carryViewerMarks(payload, own.data) : payload;
            }
            if (method === 'GET' && options.cache !== false) writeCache(cacheKey, payload);
            if (method !== 'GET' && options.mutationKey) {
                dropSupersededMutation(options.mutationKey, startedAt);
                if (/^(rate|favorite|list):/.test(options.mutationKey)) forgetAccountCache();
            }
            return payload;
        }).catch(function (error) {
            if (method !== 'GET' && options.queueMutation && temporaryMutationFailure(error)) {
                return queueMutation(path, options);
            }
            // A closed screen gets its abort, not a saved answer.
            var cancelled = options.signal && options.signal.aborted;
            // Personal requests never go to the mirror, which may still work.
            if (reachability && mirror && method === 'GET' && !answered && !cancelled && !LampaYaniApiMirror.personal(path)) reachability.failed();
            if (method === 'GET' && options.cache !== false && !cancelled) {
                cached = cached || readCache(cacheKey);
                if (cached && (options.staleFallback || config.isFresh(cached.time, cacheTtl))) return markFromCache(cached.data);
            }
            throw error;
        });

        if (!pendingKey) return operation;
        pendingRequests[pendingKey] = operation.then(function (payload) {
            delete pendingRequests[pendingKey];
            return payload;
        }, function (error) {
            delete pendingRequests[pendingKey];
            throw error;
        });
        return pendingRequests[pendingKey];
    }

    function flushMutations() {
        if (mutationFlush) return mutationFlush;
        if (!window.LampaYaniAuth || !LampaYaniAuth.token()) return Promise.resolve({pending: readMutationQueue().length});
        function removeFlushed(entry) {
            var current = readMutationQueue().filter(function (item) {
                return !(item && item.id === entry.id);
            });
            writeMutationQueue(current);
        }
        function recordFailedAttempt(entry) {
            var attempts = null;
            var current = readMutationQueue().map(function (item) {
                if (!item || item.id !== entry.id) return item;
                attempts = Number(item.attemptCount || 0) + 1;
                item.attemptCount = attempts;
                return item;
            });
            writeMutationQueue(current);
            return attempts;
        }
        function permanentMutationRejection(error) {
            var status = Number(error && error.status || 0);
            return status >= 400 && !temporaryStatus(status);
        }
        function next() {
            var items = readMutationQueue();
            if (!items.length) {
                return Promise.resolve({pending: 0});
            }
            var entry = items[0];
            if (!entry || entry.account !== accountMark()) {
                writeMutationQueue(items.slice(1));
                return next();
            }
            return request(entry.path, {
                method: entry.method,
                auth: true,
                cache: false,
                headers: entry.headers,
                body: entry.body,
                queueMutation: false
            }).then(function () {
                removeFlushed(entry);
                forgetAccountCache();
                return next();
            }).catch(function (error) {
                if (permanentMutationRejection(error)) {
                    removeFlushed(entry);
                    return next();
                }
                var status = Number(error && error.status || 0);
                if (status && recordFailedAttempt(entry) >= MUTATION_MAX_ATTEMPTS) {
                    removeFlushed(entry);
                    return next();
                }
                // Keep both network failures and temporary server responses in
                // order. Skipping one entry could replay an older mutation over
                // a newer state during the next flush.
                return {pending: readMutationQueue().length, failed: true, retryable: true};
            });
        }
        mutationFlush = next().then(function (result) {
            mutationFlush = null;
            return result;
        }, function (error) {
            mutationFlush = null;
            throw error;
        });
        return mutationFlush;
    }

    function externalRequest(base, path, options) {
        options = options || {};
        var url = base.replace(/\/$/, '') + path;
        return fetchWithRetry(url, {
            method: options.method || 'GET',
            headers: {Accept: 'application/json'}
        }, options.retry !== false, options.timeout).then(function (response) {
            if (!response.ok) throw new Error('External API: ' + response.status);
            return response.json();
        });
    }

    var malTitlesCache = {};
    var episodeInfoCache = {};

    // AniLiberty (AniLibria) public API. It answers Lampa origins with CORS
    // headers, so the browser and TV builds can read it directly.
    var ANILIBERTY_API = 'https://aniliberty.top/api/v1';
    var ANILIBERTY_TIMEOUT = 8000;

    function anilibertyRelease(idOrAlias) {
        var key = String(idOrAlias || '').trim();
        if (!key) return Promise.reject(new Error('AniLiberty release is missing'));
        return externalRequest(ANILIBERTY_API, '/anime/releases/' + encodeURIComponent(key), {retry: false, timeout: ANILIBERTY_TIMEOUT});
    }

    function anilibertySearch(query) {
        var value = String(query || '').trim();
        if (!value) return Promise.resolve([]);
        return externalRequest(ANILIBERTY_API, '/app/search/releases?query=' + encodeURIComponent(value), {retry: false, timeout: ANILIBERTY_TIMEOUT})
            .then(function (payload) { return Array.isArray(payload) ? payload : payload && payload.data || []; });
    }

    // AnimeVost public API. It takes form-encoded POST bodies (no CORS
    // preflight) and answers with CORS headers, so the browser and TV builds
    // can read it directly. Episodes are plain MP4 files in two qualities.
    var ANIMEVOST_API = 'https://api.animevost.org/v1';
    var ANIMEVOST_TIMEOUT = 8000;

    function animevostRequest(path, form) {
        var body = Object.keys(form).map(function (key) {
            return encodeURIComponent(key) + '=' + encodeURIComponent(form[key]);
        }).join('&');
        return fetchWithRetry(ANIMEVOST_API + path, {
            method: 'POST',
            headers: {Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded'},
            body: body
        }, false, ANIMEVOST_TIMEOUT).then(function (response) {
            if (!response.ok) throw new Error('AnimeVost API: ' + response.status);
            return response.json();
        });
    }

    function animevostSearch(name) {
        var value = String(name || '').trim();
        if (!value) return Promise.resolve([]);
        return animevostRequest('/search', {name: value}).then(function (payload) {
            return payload && Array.isArray(payload.data) ? payload.data : [];
        });
    }

    function animevostPlaylist(id) {
        if (!(Number(id) > 0)) return Promise.reject(new Error('AnimeVost release is missing'));
        return animevostRequest('/playlist', {id: String(id)}).then(function (payload) {
            return Array.isArray(payload) ? payload : [];
        });
    }

    function malTitles(malId) {
        if (!malId) return Promise.resolve([]);
        var key = String(malId);
        if (malTitlesCache[key]) return malTitlesCache[key];
        // Jikan is only the last try when a Lampa card is matched: when it
        // hangs (it stopped answering for some networks in December 2026),
        // the match must not wait 15 s twice for it.
        malTitlesCache[key] = externalRequest('https://api.jikan.moe/v4', '/anime/' + encodeURIComponent(key) + '/full', {
            timeout: 5000,
            retry: false
        }).then(function (payload) {
            var anime = payload && payload.data || {};
            var titles = [anime.title, anime.title_english, anime.title_japanese].concat(Array.isArray(anime.title_synonyms) ? anime.title_synonyms : []);
            return titles.filter(function (title, index, list) {
                return typeof title === 'string' && title.trim() && list.indexOf(title) === index;
            });
        }).catch(function (error) {
            delete malTitlesCache[key];
            throw error;
        });
        return malTitlesCache[key];
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Api = window.LampaYaniApi = {
        request: request,
        flushMutations: flushMutations,
        pendingMutations: function () { return readMutationQueue().length; },
        mutationDiagnostics: mutationDiagnostics,
        cleanStoredCache: cleanStoredCache,
        mirrorActive: function () { return Boolean(mirror && mirror.active()); },
        fromCache: fromCache,
        search: function (query, params) {
            params = params || {};
            params.q = query || undefined;
            params.limit = params.limit || 20;
            return request('/anime?' + new URLSearchParams(params), {auth: true});
        },
        catalog: function (params, options) {
            return request('/anime?' + new URLSearchParams(params || {limit: 20}), Object.assign({auth: true}, options || {}));
        },
        normalize: function (payload) {
            var response = payload && payload.response !== undefined ? payload.response : payload;
            if (Array.isArray(response)) return response;
            var items = response && (
                response.anime !== undefined ? response.anime :
                response.results !== undefined ? response.results :
                response.items !== undefined ? response.items :
                response.data !== undefined ? response.data : response
            );
            if (Array.isArray(items)) return items;
            if (items && typeof items === 'object' && (
                items.anime_id !== undefined ||
                items.animeId !== undefined ||
                items.id !== undefined && (items.title || items.name || items.original_title)
            )) return [items];
            return [];
        },
        normalizeGenres: function (payload) {
            var response = payload && payload.response ? payload.response : payload;
            if (Array.isArray(response)) return response;
            return response && response.genres || [];
        },
        genres: function (control) {
            control = control || {};
            return request('/anime/genres', {
                cacheTtl: 24 * 60 * 60 * 1000,
                cacheFirst: true,
                staleFallback: true,
                forceRefresh: control.forceRefresh,
                backgroundRefresh: control.backgroundRefresh,
                signal: control.signal
            });
        },
        genre: function (id, control) {
            control = control || {};
            return request('/anime/genres/' + encodeURIComponent(id), {
                cacheTtl: 24 * 60 * 60 * 1000,
                cacheFirst: true,
                staleFallback: true,
                forceRefresh: control.forceRefresh,
                backgroundRefresh: control.backgroundRefresh,
                signal: control.signal
            });
        },
        // Site news: published posts of one category, newest first.
        posts: function (category, limit, offset) {
            return request('/posts?category=' + encodeURIComponent(category) + '&limit=' + encodeURIComponent(limit || 20) + '&offset=' + encodeURIComponent(offset || 0), {
                cacheTtl: 10 * 60 * 1000,
                staleFallback: true
            });
        },
        post: function (id) {
            return request('/posts/' + encodeURIComponent(id), {cacheTtl: 10 * 60 * 1000, staleFallback: true});
        },
        // Reviews of a title, the most liked first.
        reviews: function (id, limit, offset) {
            return request('/anime/' + encodeURIComponent(id) + '/reviews?sort=top&limit=' + encodeURIComponent(limit || 20) + '&offset=' + encodeURIComponent(offset || 0));
        },
        // Not cached: it carries the viewer's own vote.
        review: function (id) {
            return request('/reviews/' + encodeURIComponent(id), {cache: false});
        },
        reviewVote: function (id, action) {
            return vote('/reviews/' + encodeURIComponent(id) + '/vote', action);
        },
        schedule: function (control) {
            control = control || {};
            // A large answer (about 280 KB) with airing times and episode
            // counts. New dubbings come from /feed and /videos, not from here.
            return request('/anime/schedule', {
                cacheTtl: 60 * 60 * 1000,
                refreshAfter: 30 * 60 * 1000,
                sameDay: true,
                cacheFirst: true,
                staleFallback: true,
                forceRefresh: control.forceRefresh,
                backgroundRefresh: control.backgroundRefresh,
                signal: control.signal
            });
        },
        feed: function (control) {
            control = control || {};
            return request('/feed', {
                auth: true,
                cacheTtl: 5 * 60 * 1000,
                cacheFirst: control.cacheFirst === true,
                staleFallback: true,
                forceRefresh: control.forceRefresh,
                backgroundRefresh: control.backgroundRefresh,
                signal: control.signal,
                timeout: control.timeout,
                retry: control.retry
            });
        },
        collectionCatalog: function (limit, offset, control) {
            control = control || {};
            return request('/collection?limit=' + encodeURIComponent(limit || 20) + '&offset=' + encodeURIComponent(offset || 0), {
                auth: true,
                cacheTtl: 10 * 60 * 1000,
                cacheFirst: true,
                staleFallback: true,
                forceRefresh: control.forceRefresh,
                backgroundRefresh: control.backgroundRefresh,
                signal: control.signal,
                timeout: control.timeout,
                retry: control.retry
            });
        },
        collectionDetail: function (id, limit, offset, control) {
            control = control || {};
            var query = '?limit=' + encodeURIComponent(limit || 30) + '&offset=' + encodeURIComponent(offset || 0);
            return request('/collection/' + encodeURIComponent(id) + query, {
                auth: true,
                cacheTtl: 10 * 60 * 1000,
                cacheFirst: true,
                staleFallback: true,
                forceRefresh: control.forceRefresh,
                backgroundRefresh: control.backgroundRefresh,
                signal: control.signal,
                timeout: control.timeout,
                retry: control.retry
            });
        },
        episodeInfo: function (malId) {
            if (!malId) return Promise.reject(new Error('MAL id is missing'));
            var key = String(malId);
            if (episodeInfoCache[key]) return episodeInfoCache[key];
            episodeInfoCache[key] = externalRequest('https://api.jikan.moe/v4', '/anime/' + encodeURIComponent(malId) + '/episodes', {
                timeout: 4000,
                retry: false
            }).then(function (payload) {
                return {
                    episodes: (payload && payload.data || []).map(function (item) {
                        return {episodeNumber: item.mal_id, title: item.title || item.title_romanji || item.title_japanese || ''};
                    })
                };
            }).catch(function (error) {
                delete episodeInfoCache[key];
                throw error;
            });
            return episodeInfoCache[key];
        },
        episodeThumbnails: function (malId) {
            return malEpisodes(malId).then(function (items) {
                var result = {};
                items.forEach(function (item) {
                    var image = item && item.images && item.images.jpg && item.images.jpg.image_url;
                    if (image && item.mal_id) result[String(item.mal_id)] = image;
                });
                return result;
            });
        },
        // Filler and recap marks from MyAnimeList, keyed by episode number.
        // They arrive in the same Tenrai pages as the episode thumbnails, so
        // both share one cached request.
        episodeFlags: function (malId) {
            return malEpisodes(malId).then(function (items) {
                var result = {};
                items.forEach(function (item) {
                    if (!item || !(Number(item.mal_id) > 0) || !(item.filler || item.recap)) return;
                    result[String(item.mal_id)] = {filler: Boolean(item.filler), recap: Boolean(item.recap)};
                });
                return result;
            });
        },
        malTitles: malTitles,
        anilibertyRelease: anilibertyRelease,
        anilibertySearch: anilibertySearch,
        // Episodes of the test title that YummyAnime lists with YummyPlayer
        // ("Плеер Yummy"), counted once whatever the number of teams.
        checkYummyPlayerEpisodes: function () {
            return request('/anime/27233/videos', {cache: false}).then(function (payload) {
                var list = payload && payload.response;
                if (!Array.isArray(list)) throw new Error('Invalid YummyAnime response');
                var episodes = {};
                list.forEach(function (video) {
                    var url = String(video && video.iframe_url || '').replace(/^\/\//, 'https://');
                    if (/^https:\/\/(?:test\.)?yummyplayer\.me\/player\//.test(url)) episodes[String(video.number)] = true;
                });
                return Object.keys(episodes).length;
            });
        },
        animevostSearch: animevostSearch,
        animevostPlaylist: animevostPlaylist,
        detail: function (id) {
            return request('/anime/' + encodeURIComponent(id), {auth: true});
        },
        videos: function (id, options) {
            options = options || {};
            return request('/anime/' + encodeURIComponent(id) + '/videos', {
                auth: true,
                cache: false,
                signal: options.signal
            });
        },
        subscribeVideo: function (videoId) {
            return request('/video/' + encodeURIComponent(videoId) + '/subscribe', {
                method: 'PUT',
                auth: true,
                headers: {'Content-Type': 'application/json'},
                body: '{}'
            });
        },
        unsubscribeVideo: function (videoId) {
            return request('/video/' + encodeURIComponent(videoId) + '/subscribe', {
                method: 'DELETE',
                auth: true
            });
        },
        trailers: function (id) {
            // An empty cached response made every title look as if it had no
            // trailers until the cache was cleared. Trailer lists are small
            // and may change independently of the title, so always refresh.
            return request('/anime/' + encodeURIComponent(id) + '/trailers', {cache: false});
        },
        recommendations: function (id) {
            return request('/anime/' + encodeURIComponent(id) + '/recommendations');
        },
        collections: function (id, limit, offset) {
            return request('/anime/' + encodeURIComponent(id) + '/collections?limit=' + encodeURIComponent(limit || 10) + '&offset=' + encodeURIComponent(offset || 0));
        },
        ratingBuckets: function (id) {
            return request('/anime/' + encodeURIComponent(id) + '/rates', {auth: true});
        },
        listStats: function (id) {
            return request('/anime/' + encodeURIComponent(id) + '/lists', {auth: true});
        },
        commentSort: commentSort,
        commentVote: function (id, action) {
            return vote('/comments/' + encodeURIComponent(id) + '/vote', action);
        },
        rate: function (id, value) {
            return request('/anime/' + encodeURIComponent(id) + '/rate', {
                method: 'PUT',
                auth: true,
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({rate: value}),
                queueMutation: true,
                mutationKey: 'rate:' + id
            });
        },
        // Takes the studio object or its slug. The API wants the slug
        // (`uri`, e.g. "madhouse"); the deprecated `url` is the website
        // path "/catalog/studio/madhouse", so only its last part is used.
        studio: function (studio, control) {
            control = control || {};
            var slug = studioSlug(studio);
            if (!slug) return Promise.reject(new Error('Studio has no uri'));
            return request('/anime/studio/' + encodeURIComponent(slug), {
                cacheTtl: 24 * 60 * 60 * 1000,
                cacheFirst: true,
                staleFallback: true,
                forceRefresh: control.forceRefresh,
                signal: control.signal
            });
        },
        director: function (id, control) {
            control = control || {};
            return request('/director/' + encodeURIComponent(id), {
                cacheTtl: 24 * 60 * 60 * 1000,
                cacheFirst: true,
                staleFallback: true,
                forceRefresh: control.forceRefresh,
                signal: control.signal
            });
        },
        removeRate: function (id) {
            return request('/anime/' + encodeURIComponent(id) + '/rate', {method: 'DELETE', auth: true, queueMutation: true, mutationKey: 'rate:' + id});
        },
        addFavorite: function (id) {
            return request('/anime/' + encodeURIComponent(id) + '/list/fav', {
                method: 'PUT',
                auth: true,
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({date: Math.floor(Date.now() / 1000)}),
                queueMutation: true,
                mutationKey: 'favorite:' + id
            });
        },
        removeFavorite: function (id) {
            return request('/anime/' + encodeURIComponent(id) + '/list/fav', {method: 'DELETE', auth: true, queueMutation: true, mutationKey: 'favorite:' + id});
        },
        addToList: function (id, list) {
            var listIds = {watching: 0, planned: 1, completed: 2, dropped: 3, postponed: 5};
            var listId = typeof list === 'number' ? list : listIds[list];
            if (typeof listId !== 'number') return Promise.reject(new Error('Unknown YummyAnime list: ' + list));
            return request('/anime/' + encodeURIComponent(id) + '/list', {
                method: 'PUT',
                auth: true,
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({list: listId, date: Math.floor(Date.now() / 1000)}),
                queueMutation: true,
                mutationKey: 'list:' + id
            });
        },
        removeFromList: function (id) {
            return request('/anime/' + encodeURIComponent(id) + '/list', {method: 'DELETE', auth: true, queueMutation: true, mutationKey: 'list:' + id});
        },
        comments: function (id, skip) {
            return request('/comments/anime/' + encodeURIComponent(id) + '?limit=20&sort=' + commentSort() + '&skip=' + encodeURIComponent(skip || 0));
        },
        commentChildren: function (id, skip) {
            return request('/comments/' + encodeURIComponent(id) + '/children?skip=' + encodeURIComponent(skip || 0));
        },
        normalizeComments: function (payload) {
            var response = payload && payload.response ? payload.response : payload;
            if (Array.isArray(response)) return response;
            return response && (response.comments || response.items || response.data) || [];
        },
        profile: function (control) {
            control = control || {};
            return request('/profile', {auth: true, cache: false, signal: control.signal});
        },
        userListStats: function (id, control) {
            control = control || {};
            return request('/users/' + encodeURIComponent(id) + '/stats/lists', {auth: true, cache: false, signal: control.signal});
        },
        userLists: function (id, control) {
            control = control || {};
            return request('/users/' + encodeURIComponent(id) + '/lists', {auth: true, cache: false, signal: control.signal});
        },
        // Several titles at once: [{id, list, rate}].
        importLists: function (userId, animes) {
            return request('/users/' + encodeURIComponent(userId) + '/lists', {
                method: 'POST',
                auth: true,
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({animes: animes})
            });
        },
        // List 6 is the titles with a subscription; each has `subs`:
        // [{subscription_id, dubbing, player, player_id}].
        subscriptions: function (id) {
            return request('/users/' + encodeURIComponent(id) + '/lists/6', {auth: true, cache: false});
        },
        removeSubscription: function (animeId, subscriptionId) {
            return request('/anime/' + encodeURIComponent(animeId) + '/subscriptions/' + encodeURIComponent(subscriptionId), {
                method: 'DELETE',
                auth: true
            });
        },
        removeSubscriptions: function (animeId) {
            return request('/anime/' + encodeURIComponent(animeId) + '/subscriptions', {
                method: 'DELETE',
                auth: true
            });
        },
        userList: function (id, listId) {
            return request('/users/' + encodeURIComponent(id) + '/lists/' + encodeURIComponent(listId), {auth: true, cache: false});
        },
        userStatsGenres: function (id) {
            return request('/users/' + encodeURIComponent(id) + '/stats/genres', {auth: true, cache: false});
        },
        userStatsRatings: function (id) {
            return request('/users/' + encodeURIComponent(id) + '/stats/ratings', {auth: true, cache: false});
        },
        userStatsTypes: function (id) {
            return request('/users/' + encodeURIComponent(id) + '/stats/types-v2', {auth: true, cache: false});
        },
        userReviews: function (id, limit, offset) {
            return request('/users/' + encodeURIComponent(id) + '/reviews?type=approved&limit=' + encodeURIComponent(limit || 30) + '&offset=' + encodeURIComponent(offset || 0), {auth: true, cache: false});
        },
        notifications: function (limit, offset) {
            return request('/profile/notifications?limit=' + encodeURIComponent(limit || 30) + '&offset=' + encodeURIComponent(offset || 0), {auth: true, cache: false});
        },
        notificationCounts: function (control) {
            control = control || {};
            return request('/profile/notifications/counts', {auth: true, cache: false, signal: control.signal});
        },
        markNotificationRead: function (id) {
            return request('/profile/notifications/' + encodeURIComponent(id) + '/read', {method: 'POST', auth: true, cache: false});
        },
        markAllNotificationsRead: function () {
            return request('/profile/notifications/read', {method: 'POST', auth: true, cache: false, headers: {'Content-Type': 'application/json'}, body: '{}'});
        },
        deleteNotification: function (id) {
            return request('/profile/notifications/' + encodeURIComponent(id), {method: 'DELETE', auth: true, cache: false});
        },
        deleteAllNotifications: function () {
            return request('/profile/notifications', {method: 'DELETE', auth: true, cache: false});
        },
        syncVideoProgress: function (videoId, time, duration) {
            return request('/video/' + encodeURIComponent(videoId), {
                method: 'PUT',
                auth: true,
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({time: Math.max(0, Number(time) || 0), duration: Math.max(0, Number(duration) || 0), times: []}),
                queueMutation: true,
                mutationKey: 'progress:' + videoId
            });
        },
        syncVideoWatches: function (videos) {
            return request('/video', {
                method: 'POST',
                auth: true,
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({videos: videos || []}),
                queueMutation: true,
                // Different episodes are different changes: one batch must not
                // replace another one that is still waiting.
                mutationKey: 'progress-batch:' + (videos || []).map(function (video) {
                    return video && (video.video_id || video.id);
                }).join(',')
            });
        },
        removeVideoWatches: function (videoIds) {
            var ids = (videoIds || []).map(Number).filter(function (id, index, items) {
                return id > 0 && items.indexOf(id) === index;
            });
            if (!ids.length) return Promise.resolve({response: true});
            return request('/video', {
                method: 'DELETE',
                auth: true,
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({video_ids: ids}),
                queueMutation: true,
                mutationKey: 'progress-remove:' + ids.slice().sort(function (a, b) { return a - b; }).join(',')
            });
        },
        lastWatches: function (watches, control) {
            control = control || {};
            var query = (watches || []).slice(0, 8).filter(Boolean).map(function (watch) {
                return 'watches=' + encodeURIComponent(String(watch));
            }).join('&');
            return request('/video/last-watches' + (query ? '?' + query : ''), {
                auth: true,
                cache: false,
                signal: control.signal
            });
        },
        watchHistory: function (limit, offset, control) {
            control = control || {};
            return request('/video/watch-history?limit=' + encodeURIComponent(limit || 30) + '&offset=' + encodeURIComponent(offset || 0), {
                auth: true,
                cache: false,
                signal: control.signal
            });
        },
        health: function () {
            return request('/anime?limit=1');
        },
        // Why nothing loads, as a text for the viewer; '' when it is not known.
        unreachableReason: function () {
            return reachability ? reachability.verdict().then(unreachableText) : Promise.resolve('');
        },
        // Rejects for a copy that is missing, broken or too old to be shown.
        status: function () {
            return fetchWithRetry(config.statusSnapshotUrl + '?_=' + Date.now(), {cache: 'no-store'}, false, STATUS_WAIT).then(function (response) {
                if (!response.ok) throw new Error('YummyStatus snapshot: ' + response.status);
                return response.json();
            }).then(function (data) {
                if (!data || !data.periods || !data.periods[data.default_period]) throw new Error('YummyStatus snapshot: no data');
                if (!(Date.now() - Date.parse(data.generated_at) < STATUS_MAX_AGE)) throw new Error('YummyStatus snapshot: too old');
                return data;
            });
        }
    };

    if (window.addEventListener) {
        window.addEventListener('online', function () { flushMutations(); });
        setTimeout(function () { flushMutations(); }, 3000);
        setTimeout(cleanStoredCache, 5000);
        if (typeof setInterval === 'function') setInterval(function () { flushMutations(); }, 15 * 60 * 1000);
    }
}(window));
