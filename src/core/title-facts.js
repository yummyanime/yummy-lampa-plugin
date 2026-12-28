(function (window) {
    'use strict';

    // What a tile shows about a title (ratings, type, status, year, genres,
    // number of episodes), asked with as few requests as possible. The
    // application has a monthly request limit, and a screen of tiles used to
    // spend one request per title every time it was opened. Now:
    // - what is known is kept on the device;
    // - unknown titles are read up to fifty at once (/anime?ids=...);
    // - those lists have no episode counts: the schedule has them for airing
    //   titles in one request, and only the rest are read one by one.
    // A title page still reads its title itself.

    var KEY = 'yani_title_facts';
    var MAX_ENTRIES = 300;
    var BATCH = 50;
    var BATCH_WAIT = 50;
    var SAVE_WAIT = 1000;
    var DETAILS_AT_ONCE = 4;
    var HOUR = 60 * 60 * 1000;
    // Ratings and the like; a list of titles costs one request to refresh.
    var FACTS_TTL = 24 * HOUR;
    // Episodes of a finished title do not change any more.
    var RELEASED_TTL = 7 * 24 * HOUR;
    // An airing title is looked up in the schedule again after an hour. One
    // the schedule does not list costs a request of its own: less often.
    var AIRING_TTL = HOUR;
    var UNLISTED_TTL = 6 * HOUR;
    // The schedule is a large answer that can take many seconds; a list that
    // waits for its counts does not wait for it longer than this.
    var SCHEDULE_WAIT = 2500;

    var FIELDS = ['anime_id', 'title', 'anime_url', 'year', 'season', 'type', 'anime_status', 'min_age', 'duration', 'seasons_count'];

    // The part worth keeping: without descriptions, credits and empty ids.
    function compact(item) {
        var result = {};
        FIELDS.forEach(function (field) {
            if (item[field] !== undefined && item[field] !== null) result[field] = item[field];
        });
        ['rating', 'remote_ids', 'poster'].forEach(function (field) {
            var value = item[field];
            if (!value || typeof value !== 'object') {
                if (value) result[field] = value;
                return;
            }
            result[field] = {};
            Object.keys(value).forEach(function (name) {
                if (value[name]) result[field][name] = value[name];
            });
        });
        if (Array.isArray(item.genres)) {
            result.genres = item.genres.map(function (genre) {
                return genre && typeof genre === 'object' ? {id: genre.id, title: genre.title, alias: genre.alias, url: genre.url} : genre;
            });
        }
        return result;
    }

    function released(item) {
        var status = item && item.anime_status;
        if (!status) return false;
        var alias = String(typeof status === 'object' ? status.alias || '' : status).toLowerCase();
        return alias ? alias === 'released' : Number(status.value) === 0;
    }

    function responseOf(payload) {
        return payload && payload.response !== undefined ? payload.response : payload;
    }

    function create(deps) {
        var now = deps.now || function () { return Date.now(); };
        var later = deps.setTimeout || function (task, delay) { return setTimeout(task, delay); };
        var isFresh = window.LampaYaniConfig.isFresh;
        // "language:id" -> {at: facts read, episodes_at: episodes read, item}
        var records = null;
        var saving = false;
        var pending = {};
        var factRequests = {};
        var queue = [];
        var details = [];
        var activeDetails = 0;
        var schedule = null;

        function keyOf(id) {
            return String(deps.language ? deps.language() : 'ru') + ':' + id;
        }

        function all() {
            if (!records) {
                var stored = window.LampaYaniStorage ? LampaYaniStorage.readLarge(KEY, {}) : {};
                records = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
            }
            return records;
        }

        function save() {
            if (saving) return;
            saving = true;
            later(function () {
                saving = false;
                var kept = {};
                var age = function (key) { return Math.max(Number(records[key].at || 0), Number(records[key].episodes_at || 0)); };
                Object.keys(all()).filter(function (key) { return records[key] && records[key].item; }).sort(function (a, b) {
                    return age(b) - age(a);
                }).slice(0, MAX_ENTRIES).forEach(function (key) { kept[key] = records[key]; });
                records = kept;
                try { Lampa.Storage.set(KEY, JSON.stringify(kept), true); } catch (ignore) {}
            }, SAVE_WAIT);
        }

        function remember(key, item, episodes) {
            var record = all()[key] || {};
            var known = record.item && record.item.episodes;
            if (item) {
                record.item = compact(item);
                record.at = now();
                if (known) record.item.episodes = known;
            }
            if (episodes) {
                record.item = record.item || {};
                record.item.episodes = episodes;
                record.episodes_at = now();
            }
            records[key] = record;
            save();
            return record;
        }

        function hasFacts(record) {
            return Boolean(record && isFresh(record.at, FACTS_TTL, now()));
        }

        function hasEpisodes(record, airingTtl) {
            return Boolean(record && record.item && record.item.episodes &&
                isFresh(record.episodes_at, released(record.item) ? RELEASED_TTL : airingTtl, now()));
        }

        function pumpDetails() {
            while (activeDetails < DETAILS_AT_ONCE && details.length) {
                activeDetails += 1;
                details.shift()().then(detailDone, detailDone);
            }
        }

        function detailDone() {
            activeDetails -= 1;
            pumpDetails();
        }

        function readDetail(id, key) {
            return new Promise(function (resolve, reject) {
                details.push(function () {
                    return Promise.resolve().then(function () { return deps.detail(id); }).then(function (payload) {
                        var item = responseOf(payload);
                        if (!item || typeof item !== 'object') throw new Error('Title ' + id + ' is unavailable');
                        remember(key, item, item.episodes || {});
                        resolve();
                    }).catch(reject);
                });
                pumpDetails();
            });
        }

        function sendBatch() {
            var jobs = queue.splice(0, BATCH);
            if (queue.length) later(sendBatch, 0);
            if (!jobs.length) return;
            Promise.resolve().then(function () {
                return deps.list(jobs.map(function (job) { return job.id; }));
            }).then(function (payload) {
                var response = responseOf(payload);
                if (!Array.isArray(response)) throw new Error('Invalid YummyAnime response');
                var found = {};
                response.forEach(function (item) { if (item) found[String(item.anime_id)] = item; });
                jobs.forEach(function (job) {
                    if (found[job.id]) {
                        remember(job.key, found[job.id]);
                        job.resolve();
                        return;
                    }
                    // Lists leave some titles out; their own page may answer.
                    readDetail(job.id, job.key).then(job.resolve, job.reject);
                });
            }).catch(function (error) {
                // One failed list must not turn into fifty single requests.
                jobs.forEach(function (job) { job.reject(error); });
            });
        }

        function readFacts(id, key) {
            if (!factRequests[key]) {
                factRequests[key] = new Promise(function (resolve, reject) {
                    if (!queue.length) later(sendBatch, BATCH_WAIT);
                    queue.push({id: id, key: key, resolve: resolve, reject: reject});
                });
                var clear = function () { delete factRequests[key]; };
                factRequests[key].then(clear, clear);
            }
            return factRequests[key];
        }

        function scheduled() {
            var language = keyOf('');
            if (schedule && schedule.language === language && isFresh(schedule.at, AIRING_TTL, now())) return schedule.titles;
            var current = {language: language, at: now()};
            current.titles = Promise.resolve().then(function () { return deps.schedule(); }).then(function (payload) {
                var titles = {};
                var response = responseOf(payload);
                (Array.isArray(response) ? response : []).forEach(function (item) {
                    if (item && item.episodes) titles[String(item.anime_id)] = item.episodes;
                });
                return titles;
            }).catch(function () {
                if (schedule === current) schedule = null;
                return {};
            });
            schedule = current;
            return current.titles;
        }

        function readEpisodes(id, key) {
            // The schedule is about airing titles; a finished one is not worth
            // the wait.
            if (released(all()[key] && all()[key].item)) return readDetail(id, key);
            var patience = new Promise(function (resolve) {
                later(function () { resolve({}); }, SCHEDULE_WAIT);
            });
            return Promise.race([scheduled(), patience]).then(function (titles) {
                if (titles[id]) return remember(key, null, titles[id]);
                // Read a while ago and not in the schedule: still good enough.
                if (hasEpisodes(all()[key], UNLISTED_TTL)) return null;
                return readDetail(id, key);
            });
        }

        // The title as the API describes it, limited to what tiles use.
        // `options.episodes`: the episode counts are needed too.
        function title(id, options) {
            id = String(id || '');
            if (!id) return Promise.reject(new Error('Title id is missing'));
            var key = keyOf(id);
            var wanted = Boolean(options && options.episodes);
            var answer = function () { return JSON.parse(JSON.stringify(all()[key].item)); };
            var record = all()[key];
            if (hasFacts(record) && (!wanted || hasEpisodes(record, AIRING_TTL))) return Promise.resolve(answer());

            var name = key + (wanted ? '+' : '');
            if (!pending[name]) {
                // The facts first: they say whether the title is still airing.
                pending[name] = (hasFacts(record) ? Promise.resolve() : readFacts(id, key)).then(function () {
                    // A title missing from the lists has brought its episodes.
                    if (!wanted || hasEpisodes(all()[key], AIRING_TTL)) return null;
                    return readEpisodes(id, key);
                });
                var clear = function () { delete pending[name]; };
                pending[name].then(clear, clear);
            }
            return pending[name].then(answer, function (error) {
                // No connection: what was known before is better than nothing.
                var stale = all()[key];
                if (stale && stale.at) return answer();
                throw error;
            });
        }

        // Starts the lookups of a whole screen together, so that they share
        // their requests however few of them the screen waits for at a time.
        function prepare(ids, options) {
            (ids || []).forEach(function (id) { title(id, options).catch(function () {}); });
        }

        return {title: title, prepare: prepare};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.TitleFacts = window.LampaYaniTitleFacts = {create: create};
}(window));
