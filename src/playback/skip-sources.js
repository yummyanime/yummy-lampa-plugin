(function (window) {
    'use strict';

    // Community skip marks beyond AniSkip: TheIntroDB, IntroDB and IntroHater. They key
    // episodes by TV databases (TVDB / TMDB / IMDb with a season), so the
    // title's MyAnimeList id is first mapped through ARM (arm.haglund.dev),
    // which also names the season a MyAnimeList entry is on TVDB.
    //
    // Every lookup leaves a report of what each source answered; the
    // diagnostics screen in the settings shows the last one.

    var ARM_URL = 'https://arm.haglund.dev/api/v2/ids';
    var THEINTRODB_URL = 'https://api.theintrodb.org/v4/media';
    var INTRODB_URL = 'https://api.introdb.app/segments';
    var INTROHATER_URL = 'https://introhater.com/api/segments/';
    var CACHE_TTL = 6 * 60 * 60 * 1000;
    var CACHE_LIMIT = 200;
    // Two sources agree when both ends are this close.
    var AGREEMENT_SECONDS = 10;
    // A cut whose length differs more than this is another edit of the episode.
    var LENGTH_TOLERANCE_SECONDS = 45;
    // Enough people timed it the same way to trust it on its own.
    var TRUSTED_VOTES = 3;
    var TRUSTED_CONFIDENCE = 0.8;

    var cache = {};
    var cacheKeys = [];
    var lastReport = null;

    function timeout() {
        return Number((window.LampaYaniConfig && LampaYaniConfig.requestTimeout) || 15000);
    }

    function remember(key, value) {
        delete cache[key];
        cache[key] = {time: Date.now(), value: value};
        cacheKeys = cacheKeys.filter(function (item) { return item !== key; });
        cacheKeys.push(key);
        while (cacheKeys.length > CACHE_LIMIT) delete cache[cacheKeys.shift()];
        return value;
    }

    function cached(key) {
        var item = cache[key];
        if (!item || Date.now() - item.time > CACHE_TTL) return undefined;
        return item.value;
    }

    function isAndroid() {
        return !!(window.AndroidJS || window.Android) ||
            !!(window.Lampa && Lampa.Platform && Lampa.Platform.is && Lampa.Platform.is('android'));
    }

    function responseText(value) {
        if (typeof value === 'string') return value;
        if (value === undefined || value === null) return '';
        try { return JSON.stringify(value); } catch (ignore) { return String(value); }
    }

    function nativeText(url) {
        return new Promise(function (resolve, reject) {
            if (!window.Lampa || !Lampa.Reguest) return reject(new Error('native request is unavailable'));
            var network = new Lampa.Reguest();
            if (network.timeout) network.timeout(timeout());
            network.native(url, function (value) {
                resolve(responseText(value));
            }, function (error) {
                // A 404 with a JSON body still says "nothing for this episode".
                var body = error && error.responseText;
                if (body) return resolve(body);
                reject(new Error(String(error && (error.status || error.message) || 'request failed')));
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
            // 404 bodies carry codes such as "episode_not_found": read them too.
            return response.text();
        }, function (error) {
            clearTimeout(timer);
            throw error;
        });
    }

    // How a source is reached here: 'browser' (it allows CORS), 'android'
    // (Lampa's native request), 'proxy' (the viewer's CORS proxy) or ''
    // when it cannot be reached at all.
    function transport(corsAllowed) {
        if (corsAllowed) return 'browser';
        if (isAndroid() && window.Lampa && Lampa.Reguest) return 'android';
        if (window.LampaYaniCorsProxy && LampaYaniCorsProxy.enabled()) return 'proxy';
        return '';
    }

    function fetchText(url, way) {
        if (way === 'android') return nativeText(url);
        if (way === 'proxy') return browserText(LampaYaniCorsProxy.wrap(url));
        return browserText(url);
    }

    function parseJson(text) {
        try { return JSON.parse(text); } catch (error) { return null; }
    }

    /**
     * Database ids of a MyAnimeList entry, with the TVDB / TMDB season it
     * sits on. Resolves null when ARM does not know the title.
     */
    function ids(malId) {
        malId = Number(malId) || 0;
        if (!malId) return Promise.resolve(null);
        var key = 'arm:' + malId;
        var hit = cached(key);
        if (hit !== undefined) return Promise.resolve(hit);
        return browserText(ARM_URL + '?source=myanimelist&id=' + malId).then(function (text) {
            var data = parseJson(text);
            if (!data || typeof data !== 'object' || data.myanimelist === undefined) return remember(key, null);
            return remember(key, {
                media: String(data.media || ''),
                imdb: /^tt\d{7,8}$/.test(String(data.imdb || '')) ? String(data.imdb) : '',
                tmdb: Number(data.themoviedb) || 0,
                tmdbSeason: data['themoviedb-season'] === null || data['themoviedb-season'] === undefined ? null : Number(data['themoviedb-season']),
                tvdb: Number(data.thetvdb) || 0,
                tvdbSeason: data['thetvdb-season'] === null || data['thetvdb-season'] === undefined ? null : Number(data['thetvdb-season'])
            });
        });
    }

    function isMovie(map) {
        return /movie/i.test(map && map.media || '');
    }

    function interval(start, end, length, extra) {
        start = Number(start);
        end = Number(end);
        if (!isFinite(start) || start < 0) start = 0;
        if (!isFinite(end) || end <= 0) end = length > 0 ? length : NaN;
        if (!isFinite(end) || end <= start) return null;
        if (length > 0 && start >= length) return null;
        return Object.assign({start: start, end: length > 0 ? Math.min(end, length) : end}, extra || {});
    }

    // Picks the most trusted of several timings of one segment.
    function best(items) {
        return (items || []).filter(Boolean).sort(function (a, b) {
            return (Number(b.confidence) || 0) - (Number(a.confidence) || 0) || (Number(b.votes) || 0) - (Number(a.votes) || 0);
        })[0] || null;
    }

    /**
     * TheIntroDB answer → `{op, ed}`. Times are in milliseconds; a missing
     * start means "from the beginning", a missing end "to the end of the file".
     */
    function parseTheIntroDb(payload, length) {
        var result = {};
        if (!payload || typeof payload !== 'object') return result;
        var reference = Number(payload.group_duration_ms) / 1000;
        if (length > 0 && reference > 0 && Math.abs(reference - length) > LENGTH_TOLERANCE_SECONDS) {
            result.mismatch = true;
            return result;
        }
        [['op', payload.intro], ['ed', payload.credits], ['recap', payload.recap], ['preview', payload.preview]].forEach(function (pair) {
            var list = Array.isArray(pair[1]) ? pair[1] : [];
            var picked = best(list.map(function (item) {
                if (!item) return null;
                var start = item.start_ms === null || item.start_ms === undefined ? 0 : Number(item.start_ms) / 1000;
                var end = item.end_ms === null || item.end_ms === undefined ? NaN : Number(item.end_ms) / 1000;
                return interval(start, end, length, {
                    confidence: Number(item.confidence) || 0,
                    votes: Number(item.submission_count) || 0
                });
            }));
            if (picked) result[pair[0]] = picked;
        });
        return result;
    }

    // IntroDB answer → `{op, ed}`: one object per segment, `outro` = credits.
    function parseIntroDb(payload, length) {
        var result = {};
        if (!payload || typeof payload !== 'object') return result;
        [['op', payload.intro], ['ed', payload.outro], ['recap', payload.recap]].forEach(function (pair) {
            var item = pair[1];
            if (!item || typeof item !== 'object') return;
            var start = item.start_sec !== undefined && item.start_sec !== null ? item.start_sec : Number(item.start_ms) / 1000;
            var end = item.end_sec !== undefined && item.end_sec !== null ? item.end_sec : Number(item.end_ms) / 1000;
            var picked = interval(start, end, length, {
                confidence: Number(item.confidence) || 0,
                votes: Number(item.submission_count) || 0
            });
            if (picked) result[pair[0]] = picked;
        });
        return result;
    }

    /**
     * IntroHater answer → `{op, ed}`: a list of labelled segments. Much of it
     * was imported by a script and nobody has voted on it, so only a timing
     * that looks like a real opening or ending is taken, and it is marked
     * `buttonOnly`: offered to the viewer, never skipped on its own.
     */
    function parseIntroHater(payload, length) {
        var result = {};
        if (!Array.isArray(payload)) return result;
        [['op', /^(intro|opening|op)$/i], ['ed', /^(outro|credits|ending|ed)$/i]].forEach(function (pair) {
            var items = payload.map(function (item) {
                if (!item || !pair[1].test(String(item.label || ''))) return null;
                // AniSkip has already been asked, and it knows the length.
                if (item.source === 'aniskip' || Number(item.reportCount) > 0) return null;
                var start = Number(item.start);
                var end = Number(item.end);
                // The importer's blank: ninety seconds from the very beginning.
                if (start === 0 && end === 90) return null;
                if (!(end - start >= 30 && end - start <= 150)) return null;
                if (length > 0 && (end > length || (pair[0] === 'op' ? start > length * 0.4 : start < length * 0.6))) return null;
                return interval(start, end, length, {votes: Number(item.votes) || 0, confidence: 0, buttonOnly: true});
            }).filter(Boolean);
            // Timings that contradict each other say nothing.
            if (items.length && items.every(function (item) { return agree(items[0], item); })) result[pair[0]] = items[0];
        });
        return result;
    }

    var SEGMENT_TYPES = ['op', 'ed', 'recap', 'preview'];

    function found(intervals) {
        return Boolean(intervals && SEGMENT_TYPES.some(function (type) { return intervals[type]; }));
    }

    function theIntroDbUrl(map, episode, length) {
        var query = [];
        if (isMovie(map)) {
            if (!map.tmdb) return '';
            query.push('tmdb_id=' + map.tmdb);
        } else if (map.tvdb && map.tvdbSeason > 0) {
            // TVDB seasons follow the MyAnimeList entries; TMDB often runs a
            // second cour on as episodes 29+ of season 1.
            query.push('tvdb_id=' + map.tvdb, 'season=' + map.tvdbSeason, 'episode=' + episode);
        } else if (map.tmdb && map.tmdbSeason > 0) {
            query.push('tmdb_id=' + map.tmdb, 'season=' + map.tmdbSeason, 'episode=' + episode);
        } else {
            return '';
        }
        query.push('details=true');
        if (length > 0) query.push('duration_ms=' + Math.round(length * 1000));
        return THEINTRODB_URL + '?' + query.join('&');
    }

    function introDbUrl(map, episode) {
        if (!map.imdb) return '';
        if (isMovie(map)) return INTRODB_URL + '?imdb_id=' + map.imdb + '&is_movie=true';
        if (!(map.tvdbSeason > 0)) return '';
        return INTRODB_URL + '?imdb_id=' + map.imdb + '&season=' + map.tvdbSeason + '&episode=' + episode;
    }

    function introHaterUrl(map, episode) {
        if (!map.imdb || isMovie(map) || !(map.tvdbSeason > 0)) return '';
        return INTROHATER_URL + map.imdb + ':' + map.tvdbSeason + ':' + episode;
    }

    // Runs one source and fills its row of the report.
    function runSource(row, url, way, parse, length) {
        if (!url) {
            row.status = 'no_id';
            return Promise.resolve({});
        }
        if (!way) {
            row.status = 'blocked';
            return Promise.resolve({});
        }
        row.transport = way;
        var key = row.id + ':' + url;
        var hit = cached(key);
        if (hit !== undefined) {
            row.status = hit.status;
            row.cached = true;
            row.result = hit.result;
            return Promise.resolve(hit.result);
        }
        var started = Date.now();
        return fetchText(url, way).then(function (text) {
            row.ms = Date.now() - started;
            var payload = parseJson(text);
            if (!payload) {
                row.status = 'bad_answer';
                return {};
            }
            var result = parse(payload, length);
            row.status = result.mismatch ? 'other_cut' : found(result) ? 'ok' : 'empty';
            delete result.mismatch;
            row.result = result;
            remember(key, {status: row.status, result: result});
            return result;
        }).catch(function (error) {
            row.ms = Date.now() - started;
            row.status = 'error';
            row.error = String(error && error.message || error || '');
            return {};
        });
    }

    function agree(left, right) {
        return Boolean(left && right &&
            Math.abs(left.start - right.start) <= AGREEMENT_SECONDS &&
            Math.abs(left.end - right.end) <= AGREEMENT_SECONDS);
    }

    /**
     * Joins the answers of several sources, `[{source, intervals}]` in order
     * of priority. The first source with a segment provides it; it counts as
     * confirmed when another source times it the same way or when enough
     * people voted for it.
     */
    function combine(answers) {
        var result = {};
        SEGMENT_TYPES.forEach(function (type) {
            var chosen = null;
            (answers || []).forEach(function (answer) {
                var item = answer && answer.intervals && answer.intervals[type];
                if (!item || chosen) return;
                chosen = Object.assign({}, item, {source: answer.source});
            });
            if (!chosen) return;
            var confirmedBy = (answers || []).filter(function (answer) {
                // IntroHater copies other databases, so it confirms nothing.
                return answer.source !== chosen.source && answer.source !== 'introhater' && agree(chosen, answer.intervals && answer.intervals[type]);
            }).map(function (answer) { return answer.source; });
            chosen.confirmed = confirmedBy.length > 0 ||
                (Number(chosen.votes) >= TRUSTED_VOTES && Number(chosen.confidence) >= TRUSTED_CONFIDENCE);
            if (confirmedBy.length) chosen.confirmedBy = confirmedBy;
            result[type] = chosen;
        });
        return result;
    }

    /**
     * Starts the report of one episode. `local` are the marks found on the
     * video itself or on another dubbing, which need no community lookup.
     */
    function beginReport(meta, local) {
        lastReport = {
            title: String(meta && meta.title || ''),
            episode: String(meta && meta.episode || ''),
            length: Math.round(Number(meta && meta.length) || 0),
            time: Date.now(),
            local: local || {},
            sources: [],
            chosen: {}
        };
        return lastReport;
    }

    /**
     * AniSkip, TheIntroDB, IntroDB and IntroHater for one episode, all at once, joined
     * by `combine`. Never rejects: skip marks are a convenience.
     */
    function community(malId, episode, length, report) {
        malId = Number(malId) || 0;
        episode = Number(episode) || 0;
        length = Math.max(0, Math.round(Number(length) || 0));
        report = report || beginReport({episode: episode, length: length});
        var aniskipRow = {id: 'aniskip', status: 'pending'};
        var theIntroDbRow = {id: 'theintrodb', status: 'pending'};
        var introDbRow = {id: 'introdb', status: 'pending'};
        var introHaterRow = {id: 'introhater', status: 'pending'};
        report.sources = [aniskipRow, theIntroDbRow, introDbRow, introHaterRow];
        if (!malId || !episode) {
            report.sources.forEach(function (row) { row.status = 'no_id'; });
            return Promise.resolve({});
        }
        var aniskip = window.LampaYaniAniSkip
            ? LampaYaniAniSkip.times(malId, episode, length, aniskipRow).then(function (result) {
                aniskipRow.result = result;
                return result;
            })
            : Promise.resolve({});
        var mapped = ids(malId).catch(function (error) {
            report.armError = String(error && error.message || error || '');
            return null;
        });
        var theIntroDb = mapped.then(function (map) {
            report.ids = map;
            return runSource(theIntroDbRow, map ? theIntroDbUrl(map, episode, length) : '', transport(true), parseTheIntroDb, length);
        });
        var introDb = mapped.then(function (map) {
            return runSource(introDbRow, map ? introDbUrl(map, episode) : '', transport(false), parseIntroDb, length);
        });
        var introHater = mapped.then(function (map) {
            return runSource(introHaterRow, map ? introHaterUrl(map, episode) : '', transport(true), parseIntroHater, length);
        });
        return Promise.all([aniskip, theIntroDb, introDb, introHater]).then(function (results) {
            var chosen = combine([
                {source: 'aniskip', intervals: results[0]},
                {source: 'theintrodb', intervals: results[1]},
                {source: 'introdb', intervals: results[2]},
                {source: 'introhater', intervals: results[3]}
            ]);
            report.chosen = chosen;
            return chosen;
        }).catch(function (error) {
            console.warn('[YummyAnime] Skip marks lookup failed', error);
            return {};
        });
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.SkipSources = window.LampaYaniSkipSources = {
        ids: ids,
        community: community,
        combine: combine,
        beginReport: beginReport,
        lastReport: function () { return lastReport; },
        parseTheIntroDb: parseTheIntroDb,
        parseIntroDb: parseIntroDb,
        parseIntroHater: parseIntroHater,
        introHaterUrl: introHaterUrl,
        theIntroDbUrl: theIntroDbUrl,
        introDbUrl: introDbUrl,
        transport: transport
    };
}(window));
