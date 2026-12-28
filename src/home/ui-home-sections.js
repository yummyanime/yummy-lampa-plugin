(function (window) {
    'use strict';

    // The API's largest watch-history page (api.yani.tv/swagger.json: limit
    // 0..100). Pages of 30 made a 300-record batch ten round trips; at 100
    // it is three.
    var HISTORY_PAGE_MAX = 100;

    function historyPayloadItems(payload) {
        var value = payload && payload.response !== undefined ? payload.response : payload;
        if (Array.isArray(value)) return value;
        return value && (value.items || value.data || value.history || value.watches || value.results) || [];
    }

    function historyTimestamp(value) {
        if (!value) return 0;
        if (typeof value === 'string' && !/^\d+$/.test(value)) return Date.parse(value) || 0;
        var number = Number(value) || 0;
        return number > 0 && number < 100000000000 ? number * 1000 : number;
    }

    function historyPoster(value) {
        if (!value) return '';
        if (typeof value === 'string') return value;
        return value.fullsize || value.original || value.huge || value.mega || value.big || value.medium || value.small || value.url || '';
    }

    function historyScreenshot(value) {
        if (!value) return '';
        if (typeof value === 'string') return value;
        var sizes = value.sizes || value.images || {};
        return value.full || value.url || sizes.full || sizes.big || sizes.medium || sizes.small || '';
    }

    function normalizeRemoteHistory(payload) {
        var dropped = 0;
        var droppedSample = null;
        var normalized = normalizeRemoteItems(payload, function (item) {
            dropped += 1;
            if (!droppedSample) droppedSample = item;
        });
        // A record without a title id cannot be shown, but discarding it without
        // a word is how a change in the API's field names turns into an empty
        // section that nobody can explain. Console only - nothing for the viewer.
        if (dropped) {
            console.warn('[YummyAnime History] Dropped ' + dropped + ' of ' + (normalized.length + dropped) +
                ' account records without an anime id; fields seen: ' +
                Object.keys(droppedSample && typeof droppedSample === 'object' ? droppedSample : {}).slice(0, 14).join(', '));
        }
        return normalized;
    }

    function normalizeRemoteItems(payload, onDropped) {
        return historyPayloadItems(payload).map(function (item) {
            item = item || {};
            var screenshot = item.screenshot || {};
            var anime = item.anime && typeof item.anime === 'object' ? item.anime : {};
            var watched = item.watched && typeof item.watched === 'object' ? item.watched : {};
            var animeId = item.anime_id || item.animeId || anime.anime_id || anime.id;
            var explicitEpisode = item.episode || screenshot.episode || item.number || watched.episode || '';
            var episode = explicitEpisode || item.ep_title || '';
            if (!animeId) {
                if (onDropped) onDropped(item);
                return null;
            }
            return {
                anime_id: animeId,
                video_id: item.video_id || item.videoId || item.video && item.video.id || '',
                number: window.LampaYaniEpisode.normalize(episode),
                episode_title: item.episode_title || screenshot.title || (explicitEpisode ? item.ep_title : '') || '',
                title: item.title || item.anime_title || anime.title || '',
                poster: historyPoster(item.poster) || historyPoster(screenshot.poster) || historyPoster(anime.poster) || historyPoster(screenshot),
                screenshot: historyScreenshot(item.screenshot_url || screenshot),
                player: String(item.player_title || item.player || ''),
                voice: String(item.dub_title || item.dubbing || ''),
                time: Math.max(0, Number(item.end_time || item.time || watched.end_time || watched.time || item.current_time || 0)),
                duration: Math.max(0, Number(item.duration || watched.duration || 0)),
                updated_at: historyTimestamp(item.date || item.updated_at || item.created_at || watched.updated_at || watched.date),
                remote: true
                ,mal_id: item.mal_id || item.malId || anime.mal_id || anime.malId || anime.remote_ids && (anime.remote_ids.mal || anime.remote_ids.mal_id) || ''
            };
        }).filter(Boolean);
    }

    // An empty page is normal at the end of the history. An empty page whose
    // body is an object with keys the parser does not know is not: it is the API
    // having changed shape, and it looks exactly like "no history".
    function warnUnrecognizedHistory(payload, offset) {
        var body = payload && payload.response !== undefined ? payload.response : payload;
        if (!body || typeof body !== 'object' || Array.isArray(body)) return;
        var keys = Object.keys(body);
        if (!keys.length) return;
        console.warn('[YummyAnime History] Page at offset ' + offset + ' held no records the parser recognises; ' +
            'response keys: ' + keys.slice(0, 12).join(', '));
    }

    /**
     * Reads the account history up to `maxItems`.
     *
     * The first page has to come back before anything else can be asked for -
     * a short page means there is no more history - but once it arrives full,
     * the remaining pages are independent of each other and are fetched at
     * once. Chaining all ten cost ten round trips in a row, which is most of
     * the wait before Continue Watching draws anything.
     */
    function fetchHistoryRange(fetchPage, maxItems, pageSize, control) {
        var maximum = Math.max(1, Number(maxItems || 30));
        var size = Math.max(1, Math.min(HISTORY_PAGE_MAX, Number(pageSize || HISTORY_PAGE_MAX)));

        function page(offset) {
            return Promise.resolve(fetchPage(size, offset, control)).then(function (payload) {
                var raw = historyPayloadItems(payload).length;
                if (!raw) warnUnrecognizedHistory(payload, offset);
                return {raw: raw, entries: normalizeRemoteHistory(payload)};
            });
        }

        return page(0).then(function (first) {
            if (first.raw < size || first.raw >= maximum) return first.entries.slice(0, maximum);
            var offsets = [];
            for (var offset = first.raw; offset < maximum; offset += size) offsets.push(offset);
            return Promise.all(offsets.map(function (value) {
                // One unavailable page must not lose the pages that did arrive.
                return page(value).catch(function (error) {
                    console.warn('[YummyAnime History] A later history page is unavailable', error);
                    return {raw: 0, entries: []};
                });
            })).then(function (rest) {
                var entries = first.entries;
                rest.forEach(function (item) { entries = entries.concat(item.entries); });
                return entries.slice(0, maximum);
            });
        });
    }

    /**
     * Reads one batch of the account history that starts at `start`: up to
     * `maxItems` records in pages of `pageSize`.
     *
     * Continue Watching reads the history in batches like this one, so the
     * queue is not capped at whatever the first few hundred records happen to
     * hold. `raw` is how many records the server returned, which is how far
     * the caller moves its offset; `exhausted` says a short page was seen and
     * there is nothing more to ask for.
     *
     * Only the pages up to the first one that failed are used: skipping a
     * failed page and moving the offset past it would lose those records for
     * good, while stopping before it lets the next batch ask for it again.
     */
    function fetchHistoryBatch(fetchPage, start, maxItems, pageSize, control) {
        var size = Math.max(1, Math.min(HISTORY_PAGE_MAX, Number(pageSize || HISTORY_PAGE_MAX)));
        var maximum = Math.max(size, Number(maxItems || size));
        var first = Math.max(0, Number(start || 0));

        function page(offset) {
            return Promise.resolve(fetchPage(size, offset, control)).then(function (payload) {
                var raw = historyPayloadItems(payload).length;
                if (!raw) warnUnrecognizedHistory(payload, offset);
                return {raw: raw, entries: normalizeRemoteHistory(payload)};
            });
        }

        function collect(pages) {
            var result = {raw: 0, entries: [], exhausted: false};
            for (var index = 0; index < pages.length; index += 1) {
                var item = pages[index];
                if (item.failed) break;
                result.raw += item.raw;
                result.entries = result.entries.concat(item.entries);
                if (item.raw < size) {
                    result.exhausted = true;
                    break;
                }
            }
            return result;
        }

        return page(first).then(function (head) {
            if (head.raw < size || head.raw >= maximum) return collect([head]);
            var offsets = [];
            for (var offset = first + head.raw; offset < first + maximum; offset += size) offsets.push(offset);
            return Promise.all(offsets.map(function (value) {
                return page(value).catch(function (error) {
                    console.warn('[YummyAnime History] A later history page is unavailable', error);
                    return {raw: 0, entries: [], failed: true};
                });
            })).then(function (rest) {
                return collect([head].concat(rest));
            });
        });
    }

    function normalizeLocalHistory(saved) {
        return Object.keys(saved || {}).map(function (id) {
            var item = saved[id] || {};
            return {
                anime_id: item.anime_id || id,
                video_id: item.video_id || '',
                number: window.LampaYaniEpisode.normalize(item.number || item.episode || ''),
                episode_title: item.episode_title || '',
                title: item.title || item.card && item.card.title || '',
                poster: historyPoster(item.poster || item.card && item.card.poster),
                screenshot: historyScreenshot(item.screenshot || item.screenshot_url),
                mal_id: item.mal_id || item.malId || item.card && item.card.yani_remote_ids && item.card.yani_remote_ids.mal || '',
                player: String(item.player || ''),
                voice: String(item.voice || ''),
                time: Math.max(0, Number(item.time || 0)),
                duration: Math.max(0, Number(item.duration || 0)),
                max_episode: Math.max(0, Number(item.max_episode || 0)),
                episodes_aired: Math.max(0, Number(item.episodes_aired || 0)),
                updated_at: historyTimestamp(item.updated_at),
                card: item.card || null,
                remote: false
            };
        });
    }

    function lastWatchTokens(saved, limit) {
        return normalizeLocalHistory(saved).filter(function (entry) {
            return Boolean(entry.video_id);
        }).sort(function (left, right) {
            return Number(right.updated_at || 0) - Number(left.updated_at || 0);
        }).slice(0, Math.max(1, Number(limit || 8))).map(function (entry) {
            var date = Math.max(0, Math.floor(Number(entry.updated_at || 0) / 1000));
            return [entry.video_id, Math.max(0, Math.floor(Number(entry.time || 0))), date].join(':');
        });
    }

    // How many episodes a title has released changes at most once a week, but
    // Continue Watching asked the API for it on every single open - one request
    // per finished title, all of them awaited before the list could be drawn.
    // Remembering the answers turns that into a cost paid once per title.
    var CEILING_CACHE_KEY = 'yani_episode_ceilings';
    var CEILING_CACHE_TTL = 24 * 60 * 60 * 1000;

    function readCeilingCache() {
        try {
            if (!window.Lampa || !Lampa.Storage || !Lampa.Storage.get) return {};
            var stored = Lampa.Storage.get(CEILING_CACHE_KEY, '{}');
            if (typeof stored === 'string') stored = JSON.parse(stored || '{}');
            return stored && typeof stored === 'object' ? stored : {};
        } catch (error) { return {}; }
    }

    // Entries written before the release status was kept have no `ongoing`
    // field; they are fetched again once rather than read as finished titles.
    function cachedCeilings(ids) {
        var stored = readCeilingCache();
        var fresh = {};
        var titles = {};
        var missing = [];
        (ids || []).forEach(function (id) {
            var item = stored[String(id)];
            if (item && Number(item.count) > 0 && typeof item.ongoing === 'boolean' &&
                LampaYaniConfig.isFresh(item.at, CEILING_CACHE_TTL)) {
                fresh[String(id)] = Number(item.count);
                titles[String(id)] = {ongoing: item.ongoing, next_date: Number(item.next_date || 0)};
            } else {
                missing.push(String(id));
            }
        });
        return {ceilings: fresh, titles: titles, missing: missing};
    }

    function rememberCeilings(counts, titles) {
        try {
            if (!window.Lampa || !Lampa.Storage || !Lampa.Storage.set) return;
            var stored = readCeilingCache();
            Object.keys(counts || {}).forEach(function (id) {
                if (!(Number(counts[id]) > 0)) return;
                var title = titles && titles[id] || {};
                stored[id] = {
                    count: Number(counts[id]),
                    ongoing: Boolean(title.ongoing),
                    next_date: Number(title.next_date || 0),
                    at: Date.now()
                };
            });
            Lampa.Storage.set(CEILING_CACHE_KEY, JSON.stringify(stored));
        } catch (error) {}
    }

    // What the title page says about releases: whether more episodes are
    // coming and when the next one airs (`next_date` is in seconds).
    function titleReleaseInfo(value) {
        var status = value && value.anime_status;
        var alias = String(status && typeof status === 'object' ? status.alias || '' : status || '').toLowerCase();
        var episodes = value && value.episodes || {};
        var nextDate = Number(episodes.next_date || 0);
        return {
            ongoing: alias === 'ongoing' || !alias && Number(status && status.value) === 1,
            next_date: nextDate > 0 ? nextDate * 1000 : 0
        };
    }

    function historyEntryKey(entry) {
        if (entry.video_id) return 'video:' + String(entry.video_id);
        return 'anime:' + String(entry.anime_id) + ':episode:' + window.LampaYaniEpisode.key(entry.number);
    }

    function mergeHistory(localSaved, remoteEntries) {
        var merged = {};
        normalizeLocalHistory(localSaved).concat(remoteEntries || []).forEach(function (entry) {
            var key = historyEntryKey(entry);
            var current = merged[key];
            if (!current) {
                merged[key] = entry;
                return;
            }
            var newer = Number(entry.updated_at || 0) >= Number(current.updated_at || 0) ? entry : current;
            var older = newer === entry ? current : entry;
            merged[key] = Object.assign({}, older, newer, {
                time: Number(newer.time || older.time || 0),
                duration: Number(newer.duration || older.duration || 0),
                // Reach and episode count are facts about the title, not about
                // one record of it, so the better-informed side always wins.
                max_episode: Math.max(Number(newer.max_episode || 0), Number(older.max_episode || 0)),
                episodes_aired: Math.max(Number(newer.episodes_aired || 0), Number(older.episodes_aired || 0)),
                title: newer.title || older.title || '',
                poster: newer.poster || older.poster || '',
                screenshot: newer.screenshot || older.screenshot || '',
                card: newer.card || older.card || null
            });
        });
        return Object.keys(merged).map(function (key) { return merged[key]; }).sort(function (a, b) {
            return Number(b.updated_at || 0) - Number(a.updated_at || 0);
        });
    }

    function hasResumeTarget(entry) {
        return Boolean(entry && (entry.video_id || entry.number) && (entry.anime_id || entry.animeId));
    }

    // One shared definition of "watched" for the whole plugin, see ui-utils.
    function isFinishedEpisode(entry) {
        var utils = window.LampaYaniUiUtils;
        if (utils && utils.isEpisodeFinished) {
            return utils.isEpisodeFinished(entry && entry.time, entry && entry.duration, entry);
        }
        var position = Math.max(0, Number(entry && entry.time || 0));
        var duration = Math.max(0, Number(entry && entry.duration || 0));
        return duration > 0 && position / duration >= 0.95;
    }

    function isContinueEntry(entry) {
        return hasResumeTarget(entry) && !isFinishedEpisode(entry);
    }

    function latestEntriesByAnime(entries, accept) {
        var latest = {};
        (entries || []).forEach(function (entry) {
            if (accept && !accept(entry)) return;
            if (!hasResumeTarget(entry)) return;
            var key = String(entry.anime_id || entry.animeId || '');
            if (!key) return;
            var current = latest[key];
            if (!current || Number(entry.updated_at || 0) > Number(current.updated_at || 0)) latest[key] = entry;
        });
        return Object.keys(latest).map(function (key) { return latest[key]; }).sort(function (a, b) {
            return Number(b.updated_at || 0) - Number(a.updated_at || 0);
        });
    }

    function animeKey(entry) {
        return String(entry && (entry.anime_id || entry.animeId) || '');
    }

    // Titles removed from the watch history by the viewer, as
    // {anime_id: removed at, ms}. A title comes back once it is watched
    // again, that is, when it has a record newer than the removal.
    var HIDDEN_HISTORY_KEY = 'yani_history_hidden';
    var HIDDEN_HISTORY_LIMIT = 300;

    function hiddenHistory() {
        if (!window.Lampa || !Lampa.Storage || !Lampa.Storage.get) return {};
        var value = Lampa.Storage.get(HIDDEN_HISTORY_KEY, {});
        return value && typeof value === 'object' ? value : {};
    }

    function hideHistoryTitle(animeId, at) {
        var key = String(animeId || '');
        if (!key || !window.Lampa || !Lampa.Storage || !Lampa.Storage.set) return false;
        var hidden = hiddenHistory();
        hidden[key] = Number(at) || Date.now();
        var keys = Object.keys(hidden).sort(function (a, b) { return Number(hidden[b] || 0) - Number(hidden[a] || 0); });
        keys.slice(HIDDEN_HISTORY_LIMIT).forEach(function (item) { delete hidden[item]; });
        Lampa.Storage.set(HIDDEN_HISTORY_KEY, hidden);
        return true;
    }

    function withoutHiddenTitles(entries) {
        var hidden = hiddenHistory();
        if (!Object.keys(hidden).length) return entries || [];
        return (entries || []).filter(function (entry) {
            var removedAt = Number(hidden[animeKey(entry)] || 0);
            return !removedAt || Number(entry && entry.updated_at || 0) > removedAt;
        });
    }

    function episodeNumber(entry) {
        var number = Number(window.LampaYaniEpisode.normalize(entry && entry.number) || 0);
        return number > 0 ? number : 0;
    }

    /**
     * The furthest episode actually reached per title, across every local and
     * remote record of it. Rewatching an early episode must not drag the queue
     * backwards, so this is a maximum rather than the latest record.
     */
    function maxWatchedEpisodes(entries) {
        var reach = {};
        (entries || []).forEach(function (entry) {
            var key = animeKey(entry);
            if (!key) return;
            // Only a finished episode moves the reach forward. Counting a few
            // seconds of an episode as watched would advance the queue past an
            // episode the viewer never actually saw.
            if (!isFinishedEpisode(entry)) return;
            var number = episodeNumber(entry);
            if (number > (reach[key] || 0)) reach[key] = number;
        });
        return reach;
    }

    // How many episodes each title has released. Like the reach above, this is
    // a fact about the title rather than about one record, so it is collected
    // across every entry: only some of them carry it.
    function episodeCeilings(entries) {
        var ceilings = {};
        (entries || []).forEach(function (entry) {
            var key = animeKey(entry);
            if (!key) return;
            var value = Number(entry.episodes_aired || entry.episodes_total || 0);
            if (isFinite(value) && value > (ceilings[key] || 0)) ceilings[key] = value;
        });
        return ceilings;
    }

    /**
     * A finished episode used to drop its title out of Continue Watching
     * entirely, even though the viewer had simply reached the end of one
     * episode and the next one was waiting. Point the entry at that next
     * episode instead — but only when the title is known to have one, so the
     * queue never offers an episode that has not aired.
     */
    function nextEpisodeEntry(entry, reach, ceilings) {
        var key = animeKey(entry);
        var watched = Math.max(reach[key] || 0, episodeNumber(entry));
        var ceiling = ceilings[key] || 0;
        if (!watched) return null;
        var next = watched + 1;
        // Only a known last episode ends a title. When the episode count is
        // unknown the title stays in the queue pointing at the next episode:
        // offering one that turns out not to exist merely opens the episode
        // list, while dropping the title loses it with no way to notice.
        if (ceiling && next > ceiling) return null;
        return Object.assign({}, entry, {
            number: String(next),
            video_id: '',
            episode_title: '',
            time: 0,
            duration: 0,
            max_episode: watched,
            resume_next: true
        });
    }

    // Why a title is or is not in the queue is impossible to see from the
    // outside: three different filters can remove it. The counts are kept so
    // the section can report them instead of leaving it to guesswork.
    var lastContinueStats = null;

    function continueStats() {
        return lastContinueStats;
    }

    // options.includeFinished keeps finished titles in the list, marked
    // title_finished, for the watch history that shows them alongside the
    // titles still in progress.
    function continueWatchingEntries(entries, excludedAnimeIds, knownCeilings, knownTitles, options) {
        excludedAnimeIds = excludedAnimeIds || {};
        options = options || {};
        entries = withoutHiddenTitles(entries);
        var reach = maxWatchedEpisodes(entries);
        var ceilings = episodeCeilings(entries);
        // Counts resolved from the title cards win: history entries only carry
        // one if they were written by a recent version of the plugin.
        Object.keys(knownCeilings || {}).forEach(function (key) {
            var value = Number(knownCeilings[key] || 0);
            if (value > 0) ceilings[key] = value;
        });
        function allowed(entry) {
            return !excludedAnimeIds[animeKey(entry)];
        }
        function annotate(entry) {
            var key = animeKey(entry);
            if (!entry || !key) return entry;
            var currentEpisode = episodeNumber(entry);
            var lastWatched = Math.max(reach[key] || 0, Number(entry.time || 0) > 0 ? currentEpisode : 0);
            if (!lastWatched && !reach[key]) return entry;
            return Object.assign({}, entry, {
                max_episode: Math.max(reach[key] || 0, currentEpisode),
                last_watched_episode: lastWatched
            });
        }

        // The queue holds titles, not episodes. Finishing an episode advances a
        // title to the next one; it removes the title only when that episode
        // was the last one released. Anything else would drop a title after
        // episode 5 of 12 simply because episode 5 was watched to the end.
        var titles = latestEntriesByAnime(entries);
        var stats = {
            records: (entries || []).length,
            titles: titles.length,
            excluded: 0,
            finished_title: 0,
            awaiting: 0,
            advanced: 0,
            resumed: 0,
            no_target: 0
        };
        (entries || []).forEach(function (entry) { if (!hasResumeTarget(entry)) stats.no_target += 1; });

        var queue = titles.filter(function (entry) {
            if (allowed(entry)) return true;
            stats.excluded += 1;
            return false;
        }).map(function (entry) {
            var annotated = annotate(entry);
            if (!isFinishedEpisode(entry)) {
                stats.resumed += 1;
                return annotated;
            }
            var next = nextEpisodeEntry(annotated, reach, ceilings);
            if (next) {
                stats.advanced += 1;
                return next;
            }
            // The last released episode is watched. A finished title leaves
            // the queue for the watch history; an ongoing one stays, marked
            // with the episode it is waiting for, so watching the newest
            // episode does not make the title disappear.
            var release = (knownTitles || {})[animeKey(entry)];
            if (release && release.ongoing) {
                stats.awaiting += 1;
                return Object.assign({}, annotated, {
                    awaiting_next: true,
                    next_episode: Math.max(reach[animeKey(entry)] || 0, episodeNumber(entry)) + 1,
                    next_date: Number(release.next_date || 0)
                });
            }
            stats.finished_title += 1;
            return options.includeFinished ? Object.assign({}, annotated, {title_finished: true}) : null;
        }).filter(Boolean).map(function (entry) {
            // Released episodes of an ongoing title past the furthest one
            // watched: the tile tells that something new is out.
            var key = animeKey(entry);
            var release = (knownTitles || {})[key];
            var ceiling = ceilings[key] || 0;
            if (!release || !release.ongoing || !ceiling || entry.awaiting_next || entry.title_finished) return entry;
            var fresh = ceiling - Math.max(reach[key] || 0, Number(entry.max_episode || 0));
            return fresh > 0 ? Object.assign({}, entry, {new_episodes: fresh}) : entry;
        });
        lastContinueStats = stats;
        queue.sort(function (a, b) { return Number(b.updated_at || 0) - Number(a.updated_at || 0); });
        if (queue.length) return queue;
        // The dashboard advertises the last watched title. Keep that title in
        // the queue when the completed-list filter would otherwise leave
        // Continue Watching empty — but never resurrect a title whose last
        // released episode is already watched: there is nothing to continue.
        return latestEntriesByAnime(entries).slice(0, 1).filter(function (entry) {
            if (!isFinishedEpisode(entry)) return true;
            var key = animeKey(entry);
            var ceiling = ceilings[key] || 0;
            return !ceiling || Math.max(reach[key] || 0, episodeNumber(entry)) + 1 <= ceiling;
        }).map(annotate);
    }

    function hasClockTimestamp(value) {
        return Number(value || 0) >= 1000000000;
    }

    function shouldReplaceLocal(current, entry) {
        if (!current) return true;
        var remoteAt = Number(entry && entry.updated_at || 0);
        var localAt = Number(current.updated_at || 0);
        if (hasClockTimestamp(remoteAt) && hasClockTimestamp(localAt)) {
            if (remoteAt > localAt) return true;
            return remoteAt === localAt && Number(entry.time || 0) > Number(current.time || 0);
        }
        var remoteEpisode = Number(entry && entry.number || 0);
        var localEpisode = Number(current.number || 0);
        if (remoteEpisode > localEpisode) return true;
        return remoteEpisode === localEpisode && Number(entry && entry.time || 0) > Number(current.time || 0);
    }

    function importRemoteIntoLocal(localSaved, remoteEntries) {
        var history = {};
        Object.keys(localSaved || {}).forEach(function (id) { history[id] = localSaved[id]; });
        var latest = {};
        (remoteEntries || []).forEach(function (entry) {
            var id = String(entry && entry.anime_id || '');
            if (!id) return;
            if (!latest[id] || Number(entry.updated_at || 0) > Number(latest[id].updated_at || 0)) latest[id] = entry;
        });
        var imported = 0;
        Object.keys(latest).forEach(function (id) {
            var entry = latest[id];
            var current = history[id];
            if (!shouldReplaceLocal(current, entry)) return;
            history[id] = {
                number: window.LampaYaniEpisode.normalize(entry.number || current && current.number || ''),
                video_id: entry.video_id || current && current.video_id || '',
                time: Number(entry.time || 0),
                duration: Math.max(0, Number(entry.duration || current && current.duration || 0)),
                player: String(entry.player || current && current.player || '').toLowerCase(),
                voice: String(entry.voice || current && current.voice || ''),
                episode_url: current && current.episode_url || '',
                title: entry.title || current && current.title || '',
                poster: entry.poster || current && current.poster || '',
                card: current && current.card || {
                    title: entry.title || '',
                    poster: entry.poster || '',
                    anime_id: entry.anime_id
                },
                updated_at: Number(entry.updated_at || Date.now()),
                remote: true
            };
            imported += 1;
        });
        return {history: history, imported: imported};
    }

    function attachHistoryEntry(card, entry) {
        card.yani_id = card.yani_id || Number(entry.anime_id) || entry.anime_id;
        card.yani_resume = {
            number: window.LampaYaniEpisode.normalize(entry.number),
            video_id: entry.video_id || '',
            time: Number(entry.time || 0),
            duration: Number(entry.duration || 0),
            player: entry.player || '',
            voice: entry.voice || '',
            updated_at: Number(entry.updated_at || 0)
        };
        card.yani_resume.max_episode = Math.max(0, Number(entry.max_episode || 0));
        card.yani_resume.last_watched_episode = Math.max(0, Number(entry.last_watched_episode || 0));
        card.yani_resume.resume_next = Boolean(entry.resume_next);
        card.yani_resume.awaiting_episode = entry.awaiting_next ? Number(entry.next_episode || 0) : 0;
        card.yani_resume.next_date = entry.awaiting_next ? Number(entry.next_date || 0) : 0;
        card.yani_resume.title_finished = Boolean(entry.title_finished);
        card.yani_resume.new_episodes = Math.max(0, Number(entry.new_episodes || 0));
        card.yani_history_entry = entry;
        return card;
    }

    function historyCard(entry, deps, enrich, loadDetail) {
        var source = Object.assign({}, entry.card || {}, {
            anime_id: entry.anime_id,
            title: entry.title || entry.card && entry.card.title || deps.t('untitled'),
            poster: entry.poster || entry.card && entry.card.poster || ''
        });
        var fallback = attachHistoryEntry(deps.toCard(source), entry);
        if (!enrich && entry.title && fallback.poster) return Promise.resolve(fallback);
        if (!loadDetail) return Promise.resolve(fallback);
        return loadDetail(entry.anime_id).then(function (payload) {
            var value = payload && payload.response ? payload.response : payload;
            return value ? attachHistoryEntry(deps.toCard(Object.assign({}, source, value)), entry) : fallback;
        }).catch(function () { return fallback; });
    }

    // Episode-count lookups in flight at once while the list is built.
    var CEILING_LOOKUPS = 4;

    /**
     * How many episodes each finished title has released, asked of the title
     * itself. Without this the queue only knows a count for titles opened
     * since the count started being stored, which is almost none of them —
     * and an unknown count is what decides between "offer episode 6" and
     * "this title is over".
     */
    function resolveCeilings(entries, loadDetail, prepare) {
        if (!loadDetail) return Promise.resolve({ceilings: {}, titles: {}});
        var wanted = {};
        (entries || []).forEach(function (entry) {
            if (!isFinishedEpisode(entry)) return;
            var key = String(entry.anime_id || entry.animeId || '');
            if (key) wanted[key] = true;
        });
        var known = cachedCeilings(Object.keys(wanted));
        var ids = known.missing;
        if (!ids.length) return Promise.resolve({ceilings: known.ceilings, titles: known.titles});
        if (prepare) prepare(ids);
        var resolveOne = function (id) {
            return loadDetail(id).then(function (payload) {
                var value = payload && payload.response ? payload.response : payload;
                var episodes = value && (value.episodes || {}) || {};
                var count = Number(episodes.aired || episodes.released || episodes.count || episodes.total || 0);
                return {id: id, count: count > 0 ? count : 0, release: titleReleaseInfo(value)};
            }).catch(function () { return {id: id, count: 0, release: null}; });
        };
        // A long history opened for the first time holds dozens of titles
        // with no stored count. Asking for all of them at once stalled
        // low-end TVs and ran into the API's rate limit, so a few go at a
        // time; later openings read the counts from storage.
        var rails = window.LampaYaniCardRails;
        var lookups = rails && rails.mapLimit
            ? rails.mapLimit(ids, CEILING_LOOKUPS, resolveOne)
            : Promise.all(ids.map(resolveOne));
        return lookups.then(function (results) {
            var ceilings = {};
            var titles = {};
            results.forEach(function (result) {
                if (result.count) ceilings[result.id] = result.count;
                if (result.release) titles[result.id] = result.release;
            });
            rememberCeilings(ceilings, titles);
            return {
                ceilings: Object.assign({}, known.ceilings, ceilings),
                titles: Object.assign({}, known.titles, titles)
            };
        });
    }

    /**
     * The newest titles of the local history that have something to watch, as
     * cards: for a short row, without the account's paged history. Titles that
     * are over or wait for their next episode are left out.
     */
    function localContinueCards(deps, limit) {
        // Twice the row: finished titles among them drop out.
        var entries = withoutHiddenTitles(normalizeLocalHistory(deps.history())).sort(function (a, b) {
            return Number(b.updated_at || 0) - Number(a.updated_at || 0);
        }).slice(0, limit * 2);
        return resolveCeilings(entries, deps.detail, deps.prepareDetails).then(function (known) {
            return Promise.all(continueWatchingEntries(entries, {}, known.ceilings, known.titles).filter(function (entry) {
                return !entry.awaiting_next;
            }).slice(0, limit).map(function (entry) { return historyCard(entry, deps, false, deps.detail); }));
        });
    }

    // Page count given to Lampa while the history has more (see history()).
    var HISTORY_OPEN_PAGES = 10000;

    function history(object, deps) {
        var comp = new Lampa.InteractionCategory(object);
        var limit = HISTORY_PAGE_MAX;
        // The watch history reads the history in batches of this many records
        // and asks for the next batch when focus nears the last row. A record
        // is one episode, so a single fixed read used to stop the queue at
        // about fifty titles for anyone who watches several episodes in a row.
        var continueBatch = 300;
        // How many batches one scroll may read while looking for titles that
        // are not on screen yet: a stretch of history can hold only titles the
        // queue already shows or ones that are finished.
        var continueBatchesPerPage = 3;
        var offset = 0;
        var hasMore = false;
        var seen = {};
        var remoteEntries = [];
        var shownTitles = {};
        object.page = 1;

        var detailRequests = {};

        function loadDetail(id) {
            var key = String(id || '');
            if (!key || !deps.detail) return Promise.resolve(null);
            if (!detailRequests[key]) detailRequests[key] = deps.detail(id);
            return detailRequests[key];
        }

        function uniqueEntries(entries) {
            return entries.filter(function (entry) {
                var key = historyEntryKey(entry);
                if (seen[key]) return false;
                seen[key] = true;
                return true;
            });
        }

        function loadRemotePage() {
            if (!deps.authorized()) {
                // Without a token the account history is never requested, and the
                // section quietly shows only what this device remembers.
                console.info('[YummyAnime History] Not signed in: only this device\'s history is shown');
                return Promise.resolve({entries: [], count: 0});
            }
            return fetchHistoryBatch(deps.fetchRemote, offset, continueBatch, limit).then(function (batch) {
                offset += batch.raw;
                remoteEntries = remoteEntries.concat(batch.entries);
                return {entries: batch.entries, count: batch.raw, exhausted: batch.exhausted};
            });
        }

        /**
         * Builds the cards the list is drawn from, without going to the network.
         *
         * Every entry already carries the title and poster a card shows; the
         * extra request only adds badges - genres, status, episode count. It
         * used to run for every title in the queue, three at a time, with the
         * whole screen waiting on the last one: forty titles meant fourteen
         * round trips in a row before anything appeared. The list is drawn from
         * what is already known, and the badges catch up on their own.
         */
        function cardsFor(entries) {
            return Promise.all(entries.map(function (entry) {
                return historyCard(entry, deps, false, null);
            }));
        }

        // Fills the badges in after the list is on screen. Failures are silent
        // on purpose: a card without badges is a complete card, and nothing
        // here is worth an error in front of the viewer.
        function enrichCards(cards) {
            if (!deps.detail || !cards || !cards.length) return;
            var rails = window.LampaYaniCardRails;
            var pending = cards.filter(function (card) { return card && card.yani_id; });
            if (!pending.length) return;
            if (deps.prepareDetails) deps.prepareDetails(pending.map(function (card) { return card.yani_id; }));
            var mapper = function (card) {
                return loadDetail(card.yani_id).then(function (payload) {
                    var value = payload && payload.response ? payload.response : payload;
                    if (!value) return null;
                    var enriched = deps.toCard(value);
                    // Only the fields the card draws, so nothing the queue
                    // depends on - the resume target above all - is overwritten.
                    ['yani_genres', 'yani_status', 'yani_episodes', 'yani_episode_duration', 'yani_seasons_count']
                        .forEach(function (field) {
                            if (enriched[field] !== undefined && enriched[field] !== null) card[field] = enriched[field];
                        });
                    // A record saved without a title or poster (an older
                    // history, or one pulled from the account) gets them here.
                    if ((!card.title || card.title === deps.t('untitled')) && enriched.title) {
                        card.title = enriched.title;
                        card.yani_title_filled = true;
                    }
                    if (!card.poster && enriched.poster) {
                        card.poster = enriched.poster;
                        card.yani_poster_filled = true;
                    }
                    if (deps.redrawCard) deps.redrawCard(card);
                    return null;
                }).catch(function () { return null; });
            };
            if (rails && rails.mapLimit) rails.mapLimit(pending, 6, mapper);
            else pending.forEach(mapper);
        }

        // A queue shorter than the history it was built from is the expected
        // outcome, but from the outside it looks like records went missing.
        // Console only: this is for whoever is debugging the queue, not
        // something to put on a viewer's screen.
        function reportContinueStats(page) {
            var stats = continueStats();
            if (!stats) return;
            console.log('[YummyAnime Continue] remote=' + ((page && page.entries && page.entries.length) || 0) +
                ' records=' + stats.records +
                ' titles=' + stats.titles +
                ' queued=' + (stats.resumed + stats.advanced) +
                ' (resumed=' + stats.resumed + ' advanced=' + stats.advanced + ')' +
                ' completed=' + stats.finished_title +
                ' awaiting=' + stats.awaiting);
        }

        /**
         * The queue built from everything read so far, minus the titles that
         * are already on screen.
         *
         * Each batch adds older records, so the queue is rebuilt over all of
         * them rather than over the new batch alone: a title's reach and
         * episode count are facts gathered across every record of it. Titles
         * already shown keep their tile; only new ones are appended.
         */
        function continueCards(page, local) {
            var entries = mergeHistory(deps.history() || local, remoteEntries);
            return resolveCeilings(entries, deps.detail && loadDetail, deps.prepareDetails).then(function (known) {
                var queue = continueWatchingEntries(entries, shownTitles, known.ceilings, known.titles, {includeFinished: true}).filter(function (entry) {
                    // The empty-queue fallback ignores exclusions on purpose,
                    // so titles already on screen are filtered here as well.
                    return !shownTitles[animeKey(entry)];
                });
                reportContinueStats(page);
                queue.forEach(function (entry) { shownTitles[animeKey(entry)] = true; });
                return cardsFor(uniqueEntries(queue));
            });
        }

        // The next titles for the queue. A batch that brings none - only
        // older records of titles on screen, or finished titles - is followed
        // by the next one, a few at most, so a scroll never ends on nothing
        // while the history still has more.
        function nextContinueCards(attempt) {
            return loadRemotePage().then(function (page) {
                hasMore = !page.exhausted && page.count > 0;
                if (page.entries && page.entries.length && deps.importRemote) deps.importRemote(page.entries);
                return continueCards(page).then(function (cards) {
                    if (!cards.length && hasMore && attempt < continueBatchesPerPage) return nextContinueCards(attempt + 1);
                    return cards;
                });
            });
        }

        comp.create = function () {
            var self = this;
            var local = deps.history();
            var remoteFailed = false;
            this.activity.loader(true);
            var remote = loadRemotePage().catch(function (error) {
                remoteFailed = true;
                console.warn('[YummyAnime History] Server history is unavailable', error);
                return {entries: [], count: 0, failed: true};
            });
            Promise.resolve(remote).then(function (page) {
                hasMore = deps.authorized() && !page.failed && !page.exhausted && page.count > 0;
                if (page.entries && page.entries.length && deps.importRemote) deps.importRemote(page.entries);
                return continueCards(page, local);
            }).then(function (cards) {
                // Lampa's InteractionCategory reads total_pages once, here, and
                // never again: the next pages' totals are ignored. A count of 2
                // stopped the list after the second batch, so while the history
                // has more the count stays open and nextPageReuest answers an
                // empty page once it runs out.
                var totalPages = hasMore ? HISTORY_OPEN_PAGES : 1;
                var ready = cards.filter(Boolean);
                self.build({results: ready, total_pages: totalPages, title: deps.t('watch_history')});
                enrichCards(ready);
                if (!cards.length) Lampa.Noty.show(deps.t(remoteFailed ? 'history_load_error' : 'history_empty'));
            }).catch(function (error) {
                console.error('[YummyAnime History]', error);
                self.activity.loader(false);
                Lampa.Noty.show(deps.t('history_load_error'));
            });
        };

        comp.nextPageReuest = function (requestObject, resolve, reject) {
            if (!hasMore) {
                resolve({results: [], total_pages: requestObject.page, title: deps.t('watch_history')});
                return;
            }
            nextContinueCards(1).then(function (cards) {
                var ready = cards.filter(Boolean);
                resolve({
                    results: ready,
                    total_pages: hasMore ? requestObject.page + 1 : requestObject.page,
                    title: deps.t('watch_history')
                });
                enrichCards(ready);
            }).catch(function (error) {
                requestObject.page = Math.max(1, requestObject.page - 1);
                console.error('[YummyAnime History]', error);
                Lampa.Noty.show(deps.t('next_page_error'));
                reject(error);
            });
        };
        comp.nextPageRequest = comp.nextPageReuest;
        comp.cardRender = deps.historyCardRender;
        return comp;
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.HomeSections = window.LampaYaniHomeSections = {
        history: history,
        fetchHistoryRange: fetchHistoryRange,
        fetchHistoryBatch: fetchHistoryBatch,
        normalizeRemoteHistory: normalizeRemoteHistory,
        normalizeLocalHistory: normalizeLocalHistory,
        lastWatchTokens: lastWatchTokens,
        mergeHistory: mergeHistory,
        historyEntryKey: historyEntryKey,
        isContinueEntry: isContinueEntry,
        continueWatchingEntries: continueWatchingEntries,
        hideHistoryTitle: hideHistoryTitle,
        localContinueCards: localContinueCards,
        continueStats: continueStats,
        importRemoteIntoLocal: importRemoteIntoLocal,
        shouldReplaceLocal: shouldReplaceLocal
    };
}(window));
