(function (window) {
    'use strict';

    // Native Lampa card resolve (Yummy -> TMDB), reverse match (TMDB -> Yummy),
    // and full-detail rating/button decoration. Detail Activity push stays in ui.js.

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (name) { return name; };
        var getYummyId = deps.getYummyId || function () { return null; };
        var hasYummyCardData = deps.hasYummyCardData || function () { return false; };
        var openYummyDetail = deps.openYummyDetail || function () {};
        var showSelect = deps.showSelect || function (params) { Lampa.Select.show(window.LampaYaniUiUtils && LampaYaniUiUtils.safeSelectParams ? LampaYaniUiUtils.safeSelectParams(params) : params); };
        var toCard = deps.toCard || function (item) { return item; };
        var formatRating = deps.formatRating || function (value) { return String(value || ''); };
        var standardCardOpening = false;

        function openStandardLampaCard(card) {
            // `full` without an id makes some Lampa builds request
            // `/movie/undefined` forever, so the card is found first.
            // A click fires both `hover:enter` and `click`: one lookup is enough.
            if (standardCardOpening) return;
            standardCardOpening = true;
            var settled = false;
            // Back on the remote gives up and stays on the page.
            if (Lampa.Loading && Lampa.Loading.start) Lampa.Loading.start(release);

            function release() {
                if (settled) return false;
                settled = true;
                standardCardOpening = false;
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                return true;
            }

            function finish(match) {
                if (!release()) return;
                if (!match || !match.card || !isValidNativeId(match.card.id) || !match.method) {
                    openYummyDetail(card, true);
                    return;
                }
                if (match.choices) chooseStandardCard(card, match.choices, openNative);
                else openNative(match);
            }

            function openNative(match) {
                var nativeCard = match.card;
                nativeCard.source = nativeCard.source || 'tmdb';
                nativeCard.yani_card = card;
                Lampa.Activity.push({
                    url: nativeCard.url || '',
                    component: 'full',
                    id: nativeCard.id,
                    method: match.method,
                    card: nativeCard,
                    source: nativeCard.source
                });
            }

            // A TMDB proxy may drop a request without an answer.
            setTimeout(function () { finish(null); }, 20000);
            enrichCardForStandardSearch(card).then(findStandardLampaCard).then(finish).catch(function (error) {
                console.warn('[YummyAnime] Native Lampa card lookup failed', error);
                finish(null);
            });
        }

        function enrichCardForStandardSearch(card) {
            // Only the title details carry `other_titles` (romanised, Japanese).
            var id = getYummyId(card);
            if (!id || !LampaYaniApi || !LampaYaniApi.detail) return Promise.resolve(card);

            return LampaYaniApi.detail(id).then(function (payload) {
                var item = payload && payload.response ? payload.response : payload;
                if (!item || typeof item !== 'object') return card;

                var detailed = toCard(item);
                var titles = (card.yani_titles || []).concat(detailed.yani_titles || []);
                card.yani_titles = titles.filter(function (title, index, list) {
                    return title && list.indexOf(title) === index;
                });
                card.yani_remote_ids = Object.assign({}, card.yani_remote_ids || {}, detailed.yani_remote_ids || {});
                if (!card.original_title || card.original_title === card.title) card.original_title = detailed.original_title || card.original_title;
                if (!card.release_date) card.release_date = detailed.release_date || '';
                return card;
            }).catch(function (error) {
                // The names already on the card will do.
                console.warn('[YummyAnime] Could not enrich title aliases', error);
                return card;
            });
        }

        function installUndefinedTmdbGuard() {
            if (!Lampa.Activity || !Lampa.Activity.push || Lampa.Activity.push._yaniUndefinedTmdbGuard) return;

            var originalPush = Lampa.Activity.push;
            function guardedPush(activity) {
                var card = activity && (activity.card || activity.object || activity.data);
                var missingId = !activity || activity.id === undefined || activity.id === null || activity.id === '' || activity.id === 'undefined';
                var isNativeDetail = activity && activity.component === 'full';
                var isYummyCard = card && (card._yani_card || hasYummyCardData(card));

                // A native Lampa detail page cannot open an anime without a TMDB
                // id.  Redirect only our marked cards, leaving all normal Lampa
                // activity navigation untouched.
                if (isNativeDetail && missingId) {
                    if (card && (card.yani_genre_tile || card.yani_genre || card.yani_collection_tile || card.yani_collection_id || card.yani_collection)) {
                        return;
                    }
                    if (isYummyCard) {
                        var yaniId = getYummyId(card);
                        if (yaniId) {
                            return originalPush.call(this, {
                                url: 'yani/detail/' + encodeURIComponent(yaniId),
                                title: card.title || card.name || 'YummyAnime',
                                component: 'yani_detail',
                                id: yaniId,
                                yani_id: yaniId,
                                card: card
                            });
                        }
                    }
                }
                return originalPush.apply(this, arguments);
            }

            guardedPush._yaniUndefinedTmdbGuard = true;
            guardedPush._yaniOriginalPush = originalPush;
            Lampa.Activity.push = guardedPush;
        }

        var standardNativeCacheStorageKey = 'yani_standard_native_matches_v5';
        var standardNativeCacheLimit = 60;
        var standardNativePositiveTtl = 30 * 24 * 60 * 60 * 1000;
        var standardNativeCache = null;
        var standardNativePending = {};

        // Several cards fit by name and year: the viewer picks, and the pick is
        // remembered for this title.
        function chooseStandardCard(card, choices, open) {
            showSelect({
                title: t('lampa_card_choose'),
                items: choices.map(function (match) {
                    var found = match.card;
                    var title = found.title || found.name || '';
                    var original = found.original_title || found.original_name || '';
                    return {
                        title: title || original,
                        subtitle: [releaseYear(found) || '', t(match.method === 'movie' ? 'media_type_movie' : 'media_type_series'), original !== title ? original : ''].filter(Boolean).join(' · '),
                        match: match
                    };
                }),
                onSelect: function (item) {
                    rememberStandardNativeMatch(standardNativeLookupKey(card), item.match);
                    // After the focus went back to the page, or it would leave the card.
                    setTimeout(function () { open(item.match); }, 60);
                }
            });
        }

        function standardNativeLookupKey(card) {
            var id = getYummyId(card);
            if (id) return 'id:' + String(id);
            var title = LampaYaniUiUtils.standardSearchTitles(card)[0] || '';
            var year = String(card && (card.release_date || card.first_air_date || card.year) || '').slice(0, 4);
            return 'title:' + LampaYaniUiUtils.normalizeMatchTitle(title) + '|' + year;
        }

        function loadStandardNativeCache() {
            if (standardNativeCache) return standardNativeCache;
            standardNativeCache = {};
            var stored = LampaYaniStorage.read(standardNativeCacheStorageKey, {});
            if (stored && typeof stored === 'object' && !Array.isArray(stored)) standardNativeCache = stored;
            return standardNativeCache;
        }

        function saveStandardNativeCache() {
            if (!Lampa.Storage || !Lampa.Storage.set) return;
            var cache = loadStandardNativeCache();
            var keys = Object.keys(cache).sort(function (a, b) {
                return Number(cache[b] && cache[b].updated || 0) - Number(cache[a] && cache[a].updated || 0);
            });
            keys.slice(standardNativeCacheLimit).forEach(function (key) { delete cache[key]; });
            try { Lampa.Storage.set(standardNativeCacheStorageKey, JSON.stringify(cache)); } catch (error) {
                console.warn('[YummyAnime] Could not save native card cache', error);
            }
        }

        function cachedStandardNativeMatch(key) {
            var cache = loadStandardNativeCache();
            var entry = cache[key];
            if (!entry) return {hit: false, match: null};
            if (Number(entry.expires || 0) <= Date.now()) {
                delete cache[key];
                saveStandardNativeCache();
                return {hit: false, match: null};
            }
            if (entry.empty) return {hit: true, match: null};
            if (!entry.match || !entry.match.card || !isValidNativeId(entry.match.card.id) || !entry.match.method) {
                delete cache[key];
                saveStandardNativeCache();
                return {hit: false, match: null};
            }
            return {hit: true, match: entry.match};
        }

        function compactStandardNativeMatch(match) {
            if (!match || !match.card || !isValidNativeId(match.card.id) || !match.method) return null;
            var source = match.card;
            var card = {id: source.id, source: source.source || 'tmdb'};
            ['title', 'name', 'original_title', 'original_name', 'release_date', 'first_air_date', 'poster_path', 'backdrop_path', 'vote_average', 'genre_ids'].forEach(function (key) {
                if (source[key] !== undefined && source[key] !== null) card[key] = source[key];
            });
            return {method: match.method, card: card};
        }

        function rememberStandardNativeMatch(key, match) {
            var compact = compactStandardNativeMatch(match);
            // A miss is not stored: it may come from a slow TMDB proxy.
            if (!compact) return null;
            var now = Date.now();
            loadStandardNativeCache()[key] = {
                updated: now,
                expires: now + standardNativePositiveTtl,
                empty: false,
                match: compact
            };
            saveStandardNativeCache();
            return compact;
        }

        function findStandardLampaCard(card) {
            // Proxies patch Lampa's own TMDB source and may leave Lampa.TMDB
            // alone, so the source goes first.
            var cacheKey = standardNativeLookupKey(card);
            var cached = cachedStandardNativeMatch(cacheKey);
            if (cached.hit && cached.match && window.LampaYaniIdMap && LampaYaniIdMap.corrected(getYummyId(card), cached.match.method, cached.match.card.id)) cached.hit = false;
            if (cached.hit) {
                console.info('[YummyAnime] Native TMDB cache hit', {yaniId: getYummyId(card), matched: !!cached.match});
                return Promise.resolve(cached.match);
            }
            if (standardNativePending[cacheKey]) return standardNativePending[cacheKey];

            var tmdb = Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb || Lampa.TMDB;
            if (!tmdb || (!tmdb.search && !tmdb.get)) return Promise.resolve(null);
            var titles = LampaYaniUiUtils.standardSearchTitles(card).filter(function (title, index, list) {
                return title && list.indexOf(title) === index;
            });
            console.info('[YummyAnime] Native TMDB resolve started', {yaniId: getYummyId(card), titles: titles});

            var searched = [];
            function resolveTitles(searchTitles) {
                // Two names at a time: a burst of requests killed weak WebViews.
                var titlesToSearch = (searchTitles || []).slice(0, 6);
                var collected = [];
                function next(offset) {
                    if (offset >= titlesToSearch.length) return Promise.resolve(bestStandardCard(collected, card));
                    return Promise.all(titlesToSearch.slice(offset, offset + 2).map(function (title) {
                        return searchTmdbTitle(tmdb, title).catch(function () { return []; });
                    })).then(function (rows) {
                        rows.forEach(function (row) { collected = collected.concat(Array.isArray(row) ? row : []); });
                        searched = searched.concat.apply(searched, rows.filter(Array.isArray));
                        var match = bestStandardCard(collected, card);
                        return match || next(offset + 2);
                    });
                }
                return next(0);
            }

            var idMap = null;
            var idsAnswered = false;
            var lookup = {failed: false};
            standardNativePending[cacheKey] = standardIdMap(card).then(function (answer) {
                idsAnswered = answer.answered;
                idMap = answer.map;
                return findStandardCardById(tmdb, card, idMap, lookup);
            }).then(function (match) {
                return match || resolveTitles(titles);
            }).then(function (match) {
                if (match) return match;
                var remoteIds = card.yani_remote_ids || {};
                var malId = remoteIds.myanimelist_id || remoteIds.mal_id;
                if (!malId || !LampaYaniApi.malTitles) return null;
                return LampaYaniApi.malTitles(malId).then(function (malTitles) {
                    var known = card.yani_titles || [];
                    card.yani_titles = known.concat(malTitles || []).filter(function (title, index, list) {
                        return title && list.indexOf(title) === index;
                    });
                    // Only the new names: the others were tried already.
                    var retryTitles = (malTitles || []).filter(function (title, index, list) {
                        return title && known.indexOf(title) < 0 && list.indexOf(title) === index;
                    });
                    return resolveTitles(retryTitles);
                }).catch(function (error) {
                    console.warn('[YummyAnime] Could not load MyAnimeList title aliases', error);
                    return null;
                });
            }).then(function (match) {
                return match || findParentSeries(tmdb, card, idMap, lookup);
            }).then(function (match) {
                return match || doubtfulStandardCards(searched, card);
            }).then(function (match) {
                if (match) {
                    console.info('[YummyAnime] Native TMDB match found', {
                        id: match.card.id,
                        method: match.method,
                        title: match.card.name || match.card.title || '',
                        source: match.card.source || ''
                    });
                } else {
                    console.warn('[YummyAnime] Native TMDB resolver found no matching card', {yaniId: getYummyId(card), titles: titles});
                }
                if (match && match.choices) return match;
                // Found while Wikidata or the card named by an id was out of
                // reach: good enough to open now, not to keep for a month.
                if (!idsAnswered || lookup.failed) return compactStandardNativeMatch(match);
                return rememberStandardNativeMatch(cacheKey, match);
            }).then(function (match) {
                delete standardNativePending[cacheKey];
                return match;
            }, function (error) {
                delete standardNativePending[cacheKey];
                throw error;
            });
            return standardNativePending[cacheKey];
        }

        function within(promise, ms) {
            return new Promise(function (resolve) {
                var timer = setTimeout(function () { resolve(null); }, ms);
                promise.then(function (value) {
                    clearTimeout(timer);
                    resolve(value);
                }, function () {
                    clearTimeout(timer);
                    resolve(null);
                });
            });
        }

        // The plugin's own table first, then Wikidata itself: it may know a
        // title added since the table was built. `answered` is false when
        // Wikidata was needed and did not answer.
        function standardIdMap(card) {
            var table = window.LampaYaniIdMap ? LampaYaniIdMap.ids(getYummyId(card)) : Promise.resolve(null);
            return table.then(function (known) {
                if (known && (known.manual || known.movie.length || known.tv.length || known.imdb.length)) return {map: known, answered: true};
                if (!window.LampaYaniWikidataIds) return {map: known, answered: true};
                return LampaYaniWikidataIds.ids(card.yani_remote_ids).then(function (map) {
                    return {map: map || known, answered: true};
                }, function (error) {
                    if (!error || !error.paused) console.warn('[YummyAnime] Wikidata ids lookup failed', error);
                    return {map: known, answered: false};
                });
            });
        }

        function knownTitle(card, found) {
            return LampaYaniUiUtils.scoreTitleMatch(LampaYaniUiUtils.standardSearchTitles(card), String(card.release_date || '').slice(0, 4), found) >= 70;
        }

        function nativeMatch(found, method) {
            found.source = found.source || 'tmdb';
            return {card: found, method: method};
        }

        function releaseYear(card) {
            return Number(String(card && (card.release_date || card.first_air_date) || '').slice(0, 4)) || 0;
        }

        // An empty object when TMDB has no such record. Null when it did not
        // answer, and then `lookup.failed` is set.
        function askTmdb(tmdb, path, lookup) {
            return within(new Promise(function (resolve, reject) {
                try {
                    tmdb.get(path, {}, resolve, function (error) {
                        if (error && Number(error.status) === 404) resolve({});
                        else reject(error);
                    });
                } catch (error) { reject(error); }
            }), 4000).then(function (answer) {
                if (!answer) lookup.failed = true;
                return answer;
            });
        }

        // Anyone may edit Wikidata, so its number is checked: a series has to be
        // anime (a later season has another year), a film also of the same year.
        function cardByTmdbId(tmdb, card, method, id, lookup, trusted) {
            return askTmdb(tmdb, method + '/' + id, lookup).then(function (found) {
                if (!found || String(found.id) !== String(id)) return null;
                if (trusted || knownTitle(card, found)) return nativeMatch(found, method);
                if (!LampaYaniUiUtils.isAnimeTmdbCard(found)) return null;
                var year = releaseYear(card);
                if (method === 'movie' && !(year && Math.abs(year - releaseYear(found)) <= 1)) return null;
                return nativeMatch(found, method);
            });
        }

        // An IMDb id may lead to several cards (the BLAME! series also brings
        // its film), so the year or the title has to agree.
        function cardByImdbId(tmdb, card, imdb, lookup, trustSeries) {
            return cardByExternalId(tmdb, card, 'imdb_id', imdb, lookup, trustSeries);
        }

        // The IMDb id YummyAnime itself gives. A card set by hand in the table
        // (or an order to search by names) comes before it.
        function ownImdbId(card, map) {
            var id = String((card.yani_remote_ids || {}).imdb_id || '');
            return !(map && map.manual) && /^tt\d+$/.test(id) ? id : '';
        }

        // TMDB knows Wikidata items too. An item is one title, so a series found
        // by it needs no year: the title may be a later season.
        function cardByWikidataItem(tmdb, card, item, lookup) {
            return cardByExternalId(tmdb, card, 'wikidata_id', item, lookup, isSeriesTitle(card));
        }

        function cardByExternalId(tmdb, card, source, id, lookup, trustSeries) {
            if (!id) return Promise.resolve(null);
            return askTmdb(tmdb, 'find/' + id + '?external_source=' + source, lookup).then(function (answer) {
                var year = Number(String(card.release_date || '').slice(0, 4));
                var match = null;
                [['movie', answer && answer.movie_results], ['tv', answer && answer.tv_results]].forEach(function (group) {
                    (Array.isArray(group[1]) ? group[1] : []).forEach(function (found) {
                        if (match || !found || !isValidNativeId(found.id) || !LampaYaniUiUtils.isAnimeTmdbCard(found)) return;
                        var foundYear = Number(String(found.release_date || found.first_air_date || '').slice(0, 4));
                        var sameYear = year > 0 && foundYear > 0 && Math.abs(year - foundYear) <= 1;
                        // A series that began later is a remake, not the parent.
                        var laterSeason = trustSeries && group[0] === 'tv' && (!year || foundYear <= year + 1);
                        if (sameYear || laterSeason || (!year || !foundYear) && knownTitle(card, found)) match = nativeMatch(found, group[0]);
                    });
                });
                if (match || !trustSeries) return match;
                // A later season has an item of its own and TMDB answers with
                // the season, which names its series.
                var season = (answer && Array.isArray(answer.tv_season_results) ? answer.tv_season_results : []).filter(function (item) {
                    var seasonYear = Number(String(item && item.air_date || '').slice(0, 4));
                    return item && isValidNativeId(item.show_id) && (!year || !seasonYear || Math.abs(year - seasonYear) <= 1);
                })[0];
                return season ? cardByTmdbId(tmdb, card, 'tv', season.show_id, lookup) : null;
            });
        }

        // The first lookup that gives a card; two ids of a kind are enough.
        function firstCard(ids, lookup) {
            return (ids || []).slice(0, 2).reduce(function (previous, id) {
                return previous.then(function (match) { return match || lookup(id); });
            }, Promise.resolve(null));
        }

        function isSeriesTitle(card) {
            var type = card && card.yani_type;
            var alias = String(type && typeof type === 'object' ? type.alias || '' : type || '').toLowerCase();
            return !alias || /^(?:tv|short-tv|ona)$/.test(alias);
        }

        // A series id found for a film, OVA or special names the series it
        // belongs to, so that one waits for findParentSeries.
        function findStandardCardById(tmdb, card, map, lookup) {
            var ownImdb = ownImdbId(card, map);
            if (!map && !ownImdb || !tmdb.get) return Promise.resolve(null);
            map = map || {};
            // A card set by hand is final, whatever its kind.
            var series = map.manual ? map.tv.length > 0 : isSeriesTitle(card);
            var otherImdb = (map.imdb || []).filter(function (id) { return id !== ownImdb; });
            function byNumber(method) {
                return firstCard(map[method], function (id) { return cardByTmdbId(tmdb, card, method, id, lookup, map.manual); });
            }
            return byNumber(series ? 'tv' : 'movie').then(function (match) {
                // IMDb keeps all seasons under one id, so a series may be older.
                return match || cardByImdbId(tmdb, card, ownImdb, lookup, series);
            }).then(function (match) {
                return match || firstCard(otherImdb, function (id) { return cardByImdbId(tmdb, card, id, lookup); });
            }).then(function (match) {
                return match || (series ? byNumber('movie') : null);
            }).then(function (match) {
                return match || firstCard(map.item, function (id) { return cardByWikidataItem(tmdb, card, id, lookup); });
            });
        }

        // Nothing of its own: an extra opens the series it belongs to.
        function findParentSeries(tmdb, card, map, lookup) {
            if (!tmdb.get || isSeriesTitle(card)) return Promise.resolve(null);
            return firstCard(map && map.tv, function (id) { return cardByTmdbId(tmdb, card, 'tv', id, lookup); }).then(function (match) {
                return match || cardByImdbId(tmdb, card, ownImdbId(card, map), lookup, true);
            });
        }

        function searchTmdbTitle(tmdb, title) {
            if (!title) return Promise.resolve([]);
            // tmdb.search also asks for people; when a proxy fails that part, it
            // never answers. Films and series are asked for directly.
            if (tmdb.get) {
                return searchTmdbCardEndpoints(tmdb, title).then(function (result) {
                    return result.usable ? result.items : searchTmdbAggregate(tmdb, title);
                });
            }
            return searchTmdbAggregate(tmdb, title);
        }

        function searchTmdbCardEndpoints(tmdb, title) {
            return new Promise(function (resolve) {
                var pending = 2;
                var completed = false;
                var items = [];
                var responses = 0;
                var timeout = setTimeout(finish, 3000);

                function finish() {
                    if (completed) return;
                    completed = true;
                    clearTimeout(timeout);
                    resolve({items: items, usable: responses > 0});
                }

                function complete() {
                    pending--;
                    if (pending <= 0) finish();
                }

                ['tv', 'movie'].forEach(function (method) {
                    try {
                        tmdb.get('search/' + method, {query: title, page: 1}, function (response) {
                            responses++;
                            var results = response && Array.isArray(response.results) ? response.results : [];
                            results.forEach(function (card) { items.push({card: card, method: method}); });
                            complete();
                        }, complete);
                    } catch (error) {
                        console.warn('[YummyAnime] TMDB ' + method + ' search call failed', error);
                        complete();
                    }
                });
            });
        }

        function searchTmdbAggregate(tmdb, title) {
            return new Promise(function (resolve) {
                var completed = false;
                var timeout = setTimeout(function () { finish([]); }, 6000);

                function finish(items) {
                    if (completed) return;
                    completed = true;
                    clearTimeout(timeout);
                    resolve(items);
                }

                try {
                    tmdb.search({query: title, page: 1}, function (groups) {
                        var items = [];
                        (Array.isArray(groups) ? groups : []).forEach(function (group) {
                            var method = group && group.type;
                            if (method !== 'tv' && method !== 'movie') return;
                            (group.results || []).forEach(function (item) {
                                items.push({card: item, method: method});
                            });
                        });
                        finish(items);
                    });
                } catch (error) {
                    console.warn('[YummyAnime] TMDB search call failed', error);
                    finish([]);
                }
            });
        }

        function isValidNativeId(id) {
            return id !== undefined && id !== null && id !== '' && id !== 'undefined' &&
                String(id).match(/^\d+$/) !== null;
        }

        // Cards whose name fits, the best first and each once.
        function fittingCards(items, yaniCard) {
            var expectedTitles = LampaYaniUiUtils.standardSearchTitles(yaniCard);
            var expectedYear = String(yaniCard.release_date || '').slice(0, 4);
            var seen = {};
            items.forEach(function (entry) {
                entry.score = LampaYaniUiUtils.scoreTitleMatch(expectedTitles, expectedYear, entry.card || {});
            });
            return items.slice().sort(function (a, b) { return b.score - a.score; }).filter(function (entry) {
                if (entry.score < 70 || !isValidNativeId(entry.card && entry.card.id)) return false;
                var key = entry.method + '/' + entry.card.id;
                if (seen[key]) return false;
                seen[key] = true;
                entry.card.source = entry.card.source || 'tmdb';
                return true;
            });
        }

        // Opened without asking: the name and the year (give or take one) agree.
        // Several equal ones come back in `choices`.
        function bestStandardCard(items, yaniCard) {
            var year = releaseYear(yaniCard);
            var fitting = fittingCards(items, yaniCard).filter(function (entry) {
                var found = releaseYear(entry.card);
                return year && found && Math.abs(year - found) <= 1;
            });
            var anime = fitting.filter(function (entry) { return LampaYaniUiUtils.isAnimeTmdbCard(entry.card); });
            // Prefer animation/Japanese titles. Others remain a last resort for
            // cards without genre metadata, and only with the same name and the
            // very same year (130): the film BLAME! (2017) has a namesake, an
            // American drama of 2018.
            var matches = anime.length ? anime : fitting.filter(function (entry) { return entry.score >= 130; });
            if (!matches.length) return null;
            // A full match of the name beats a similar one.
            if (matches[0].score >= 120) matches = matches.filter(function (entry) { return entry.score >= 120; });
            var kind = yummyKind(yaniCard);
            var sameKind = matches.filter(function (entry) { return entry.method === kind; });
            if (sameKind.length) matches = sameKind;
            return matches.length > 1 ? askAbout(matches) : matches[0];
        }

        // The year differs or is unknown: a namesake, or the first season of the
        // same series. Only the viewer can tell.
        function doubtfulStandardCards(items, yaniCard) {
            var matches = fittingCards(items, yaniCard).filter(function (entry) { return LampaYaniUiUtils.isAnimeTmdbCard(entry.card); });
            return matches.length ? askAbout(matches) : null;
        }

        function askAbout(matches) {
            return {card: matches[0].card, method: matches[0].method, choices: matches.slice(0, 10)};
        }

        var nativeMatchCache = {};
        var nativeMatchPending = {};
        var nativeMatchOrder = [];

        function nativeMatchKey(movie) {
            return [movie && (movie.source || ''), movie && (movie.id || ''), movie && (movie.imdb_id || ''), movie && (movie.title || movie.name || ''), movie && (movie.release_date || movie.first_air_date || '')].join('|').toLowerCase();
        }

        function rememberNativeMatch(key, cards) {
            nativeMatchCache[key] = cards;
            nativeMatchOrder = nativeMatchOrder.filter(function (item) { return item !== key; });
            nativeMatchOrder.push(key);
            while (nativeMatchOrder.length > 50) delete nativeMatchCache[nativeMatchOrder.shift()];
        }

        function normalizedTitles(values) {
            var normalize = window.LampaYaniUiUtils && window.LampaYaniUiUtils.normalizeMatchTitle
                ? window.LampaYaniUiUtils.normalizeMatchTitle
                : function (value) { return String(value || '').toLowerCase().trim(); };
            var split = window.LampaYaniUiUtils && window.LampaYaniUiUtils.withBracketNames;
            var result = [];
            (split ? split(values) : values || []).forEach(function (value) {
                var normalized = normalize(value);
                // Titles in scripts the normalizer drops (Japanese, Korean)
                // come back empty, and an empty string is "contained" in every
                // other title - which used to award a partial match to any
                // candidate that merely had a Japanese alias.
                if (normalized && result.indexOf(normalized) < 0) result.push(normalized);
            });
            return result;
        }

        function nativeTitleValues(movie) {
            var values = window.LampaYaniUiUtils && window.LampaYaniUiUtils.titleValues
                ? window.LampaYaniUiUtils.titleValues(movie).slice()
                : [];
            [movie.title, movie.name, movie.original_title, movie.original_name].forEach(function (value) {
                if (value && values.indexOf(value) < 0) values.push(value);
            });
            return values;
        }

        // Lampa (TMDB) knows whether a card is a film or a series. YummyAnime
        // names films `movie` and TV series `tv`; OVA, ONA and specials are
        // filed inconsistently by TMDB, so they neither win nor lose points.
        function nativeKind(movie) {
            if (movie.method === 'tv' || movie.media_type === 'tv' || movie.name || movie.first_air_date || movie.number_of_seasons) return 'tv';
            if (movie.method === 'movie' || movie.media_type === 'movie' || movie.title || movie.release_date) return 'movie';
            return '';
        }

        function yummyKind(card) {
            var type = card && card.yani_type;
            var alias = String(type && typeof type === 'object' ? type.alias || '' : type || '').toLowerCase();
            if (alias === 'tv') return 'tv';
            if (alias === 'movie') return 'movie';
            return '';
        }

        function yearOf(value) {
            var year = Number(String(value || '').slice(0, 4));
            return year > 1900 ? year : 0;
        }

        /**
         * Scores YummyAnime candidates against a native Lampa card and keeps the
         * ones good enough to link to.
         *
         * - Every title on both sides counts: the localized and the original
         *   name of the card, and all YummyAnime aliases.
         * - An exact title links unless the years are more than one apart (a
         *   remake or a namesake) or the kind contradicts (a film for a series).
         * - A partial title links only with the same year and a kind that does
         *   not contradict, and only for titles long enough to mean something.
         *
         * More than one candidate at the best score means the card is
         * ambiguous; the caller lets the viewer choose instead of guessing.
         */
        function positiveId(value) {
            var number = Number(value);
            return isFinite(number) && number > 0 ? number : 0;
        }

        // Identifiers a native card may carry, depending on its source:
        // Kinopoisk-based sources and some online plugins add the Kinopoisk
        // id, anime sources add Shikimori or MyAnimeList ids.
        function nativeIds(movie) {
            return {
                kp: positiveId(movie.kinopoisk_id || movie.kp_id || movie.kinopoisk_ID),
                shikimori: positiveId(movie.shikimori_id),
                mal: positiveId(movie.mal_id || movie.myanimelist_id)
            };
        }

        // Candidates with the same id as the native card: a confirmed id
        // settles the match, whatever the titles say.
        function idMatches(movie, cards) {
            var ids = nativeIds(movie);
            if (!ids.kp && !ids.shikimori && !ids.mal) return [];
            return (cards || []).filter(function (card) {
                var remote = card && card.yani_remote_ids || {};
                return Boolean(ids.kp && positiveId(remote.kp_id) === ids.kp ||
                    ids.shikimori && positiveId(remote.shikimori_id) === ids.shikimori ||
                    ids.mal && positiveId(remote.myanimelist_id || remote.mal_id) === ids.mal);
            });
        }

        function scoreNativeMatches(movie, cards) {
            movie = movie || {};
            var confirmed = idMatches(movie, cards);
            if (confirmed.length === 1) {
                confirmed[0]._match_score = 1000;
                return confirmed;
            }
            if (confirmed.length > 1) cards = confirmed;
            var expected = normalizedTitles(nativeTitleValues(movie));
            var year = yearOf(movie.release_date || movie.first_air_date || movie.year);
            var kind = nativeKind(movie);
            var scored = [];
            (cards || []).forEach(function (card) {
                var titles = normalizedTitles(card && card.yani_titles || [card && card.title]);
                var exact = titles.some(function (value) { return expected.indexOf(value) >= 0; });
                var partial = !exact && titles.some(function (value) {
                    return expected.some(function (wanted) {
                        var shorter = value.length < wanted.length ? value : wanted;
                        return shorter.length >= 4 && (value.indexOf(wanted) >= 0 || wanted.indexOf(value) >= 0);
                    });
                });
                if (!exact && !partial) return;
                var candidateYear = yearOf(card.release_date || card.yani_year);
                var yearDiff = year && candidateYear ? Math.abs(year - candidateYear) : -1;
                var candidateKind = yummyKind(card);
                var kindMatch = kind && candidateKind ? kind === candidateKind : null;
                if (kindMatch === false) return;
                if (exact && yearDiff > 1) return;
                if (partial && yearDiff !== 0) return;
                var score = (exact ? 100 : 40) +
                    (yearDiff === 0 ? 30 : yearDiff === 1 ? 10 : 0) +
                    (kindMatch === true ? 15 : 0);
                card._match_score = score;
                scored.push(card);
            });
            scored.sort(function (a, b) { return b._match_score - a._match_score; });
            // Several titles share the id and none of them shares a name:
            // all of them are offered rather than none.
            if (!scored.length) return confirmed.length > 1 ? confirmed.slice(0, 5) : [];
            var best = scored[0]._match_score;
            return scored.filter(function (card) { return card._match_score === best; }).slice(0, 5);
        }

        var NATIVE_ALIAS_LOOKUPS = 4;

        // Search results carry only the main YummyAnime title, while the
        // search itself also matches the other names. A title found through an
        // alias therefore failed the comparison and the button never appeared.
        // Plausible candidates (year and kind not contradicting) get their full
        // list of names from the title details before being scored again.
        function withAllTitles(movie, cards) {
            var year = yearOf(movie.release_date || movie.first_air_date || movie.year);
            var kind = nativeKind(movie);
            var plausible = cards.filter(function (card) {
                var candidateYear = yearOf(card.release_date || card.yani_year);
                if (year && candidateYear && Math.abs(year - candidateYear) > 1) return false;
                var candidateKind = yummyKind(card);
                return !(kind && candidateKind && kind !== candidateKind);
            }).slice(0, NATIVE_ALIAS_LOOKUPS);
            return Promise.all(plausible.map(function (card) {
                if (!card.yani_id || !LampaYaniApi.detail) return null;
                return LampaYaniApi.detail(card.yani_id).then(function (payload) {
                    var value = payload && payload.response ? payload.response : payload;
                    var names = window.LampaYaniUiUtils && window.LampaYaniUiUtils.titleValues
                        ? window.LampaYaniUiUtils.titleValues(value || {})
                        : [];
                    card.yani_titles = (card.yani_titles || []).concat(names).filter(function (title, index, list) {
                        return title && list.indexOf(title) === index;
                    });
                }).catch(function () {});
            })).then(function () { return cards; });
        }

        // The catalog filters by Kinopoisk, Shikimori and MyAnimeList ids
        // (kp_ids, shikimori_ids, mal_ids). A native card that carries one is
        // found directly; a single hit settles the match without comparing
        // titles. No id, or no hit, falls back to the title search.
        function findByIds(movie, lookup) {
            var ids = nativeIds(movie);
            var params = {limit: 5};
            if (ids.kp) params.kp_ids = ids.kp;
            else if (ids.shikimori) params.shikimori_ids = ids.shikimori;
            else if (ids.mal) params.mal_ids = ids.mal;
            else return Promise.resolve([]);
            if (!window.LampaYaniApi || !LampaYaniApi.catalog) return Promise.resolve([]);
            return LampaYaniApi.catalog(params).then(function (payload) {
                var cards = LampaYaniApi.normalize(payload).map(toCard);
                var confirmed = idMatches(movie, cards);
                return confirmed.length === 1 ? confirmed : [];
            }).catch(function () {
                if (lookup) lookup.failed = true;
                return [];
            });
        }

        // Only these sources number their cards as TMDB does.
        function nativeTmdbId(movie) {
            var source = String(movie.source || '').toLowerCase();
            if (source && source !== 'tmdb' && source !== 'cub') return positiveId(movie.tmdb_id);
            return positiveId(movie.tmdb_id || movie.id);
        }

        function cardMalId(card) {
            var remote = card && card.yani_remote_ids || {};
            // Shikimori uses MyAnimeList's numbers.
            return positiveId(remote.myanimelist_id || remote.mal_id || remote.shikimori_id);
        }

        // One Kinopoisk id covers all seasons of a series, so its year has to
        // agree. Equal candidates are all returned and the viewer chooses.
        function pickByYear(movie, cards) {
            var year = yearOf(movie.release_date || movie.first_air_date || movie.year);
            if (!year || nativeKind(movie) === 'movie' && cards.length === 1) return cards;
            function near(distance) {
                return cards.filter(function (card) {
                    var candidateYear = yearOf(card.release_date || card.yani_year);
                    return candidateYear > 0 && Math.abs(candidateYear - year) <= distance;
                });
            }
            var exact = near(0);
            return exact.length ? exact : near(1);
        }

        // TMDB may name the Wikidata item when the item does not name TMDB, and
        // it has the IMDb id a series card lacks.
        function animeIdsThroughTmdb(movie, kind) {
            var tmdbId = nativeTmdbId(movie);
            var tmdb = Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb || Lampa.TMDB;
            if (!tmdbId || !tmdb || !tmdb.get) return Promise.resolve(null);
            return within(new Promise(function (resolve, reject) {
                try { tmdb.get(kind + '/' + tmdbId + '/external_ids', {}, resolve, reject); } catch (error) { reject(error); }
            }), 4000).then(function (external) {
                if (!external) return null;
                return LampaYaniWikidataIds.animeIdsOfItem(external.wikidata_id, external.imdb_id);
            });
        }

        // Anyone may edit Wikidata, so a film it names has to be of the same
        // year or share a title.
        function trustedFilms(movie, cards) {
            var year = yearOf(movie.release_date || movie.year);
            var expected = normalizedTitles(nativeTitleValues(movie));
            return cards.filter(function (card) {
                var candidateYear = yearOf(card.release_date || card.yani_year);
                if (year && candidateYear && Math.abs(year - candidateYear) <= 1) return true;
                return normalizedTitles(card.yani_titles || [card.title]).some(function (value) { return expected.indexOf(value) >= 0; });
            });
        }

        // A plain Lampa card carries no anime id, only its TMDB number and
        // sometimes the IMDb id. The plugin's table names its titles; otherwise
        // Wikidata turns the numbers into MyAnimeList and Kinopoisk ids, which
        // YummyAnime filters by.
        function findByDatabaseIds(movie, lookup) {
            var kind = nativeKind(movie);
            if (!kind || !window.LampaYaniWikidataIds || !window.LampaYaniApi || !LampaYaniApi.catalog) return Promise.resolve([]);

            function ask(filter, ids, cardId) {
                if (!ids.length) return Promise.resolve([]);
                var params = {limit: Math.max(20, ids.length)};
                params[filter] = ids.join(',');
                return LampaYaniApi.catalog(params).then(function (payload) {
                    var named = LampaYaniApi.normalize(payload).map(toCard).filter(function (card) {
                        return ids.indexOf(String(cardId(card))) >= 0;
                    });
                    var trusted = kind === 'movie' ? trustedFilms(movie, named) : named;
                    // The link itself is wrong, so it must not rule out others. A
                    // wrong Kinopoisk one says nothing about the MyAnimeList ids.
                    if (filter === 'mal_ids' && named.length && !trusted.length) lookup.malIds = null;
                    var cards = pickByYear(movie, trusted);
                    // Recaps and OVAs share the Kinopoisk id of their series.
                    var sameKind = cards.filter(function (card) { return yummyKind(card) === kind; });
                    return (sameKind.length ? sameKind : cards).slice(0, 5);
                });
            }

            function throughWikidata() {
                return LampaYaniWikidataIds.animeIds(kind, nativeTmdbId(movie), movie.imdb_id).then(function (found) {
                    return found || animeIdsThroughTmdb(movie, kind);
                }).then(function (found) {
                    if (!found) return [];
                    if (found.mal.length) lookup.malIds = found.mal.map(Number);
                    return ask('mal_ids', found.mal, cardMalId).then(function (cards) {
                        return cards.length ? cards : ask('kp_ids', found.kp, function (card) {
                            return positiveId((card.yani_remote_ids || {}).kp_id);
                        });
                    });
                }).catch(function () {
                    lookup.failed = true;
                    return [];
                });
            }

            var table = window.LampaYaniIdMap ? LampaYaniIdMap.yummyIds(kind, nativeTmdbId(movie)) : Promise.resolve([]);
            return table.then(function (ids) {
                return ask('ids', ids.map(String), function (card) { return card.yani_id; });
            }).catch(function () {
                lookup.failed = true;
                return [];
            }).then(function (cards) {
                return cards.length ? cards : throughWikidata();
            });
        }

        // A film is one MyAnimeList entry: a namesake with another id is not
        // it, whatever the titles say. A series may have more seasons than
        // Wikidata lists, so there the titles still count.
        function withoutOtherIds(movie, cards, lookup) {
            if (!lookup.malIds || nativeKind(movie) !== 'movie') return cards;
            return cards.filter(function (card) {
                var malId = cardMalId(card);
                return !malId || lookup.malIds.indexOf(malId) >= 0;
            });
        }

        var NATIVE_ALTERNATIVE_QUERIES = 2;

        // TMDB's alternative titles worth a second search: Latin-script ones,
        // English-speaking regions first. A Russian TMDB title is often
        // transliterated differently from YummyAnime's ("Блам!" against
        // "Блейм!"), while the English title is usually spelled the same on
        // both sides ("Blame!" and "BLAME!").
        function alternativeQueries(movie, used) {
            var source = movie && movie.alternative_titles;
            var list = Array.isArray(source) ? source : source && (source.titles || source.results) || [];
            var regions = {US: 0, GB: 1, AU: 2, CA: 2};
            var normalized = used.map(function (value) { return LampaYaniUiUtils.normalizeMatchTitle(value); });
            var seen = {};
            return list.map(function (item, index) {
                var value = String(typeof item === 'string' ? item : item && (item.title || item.name) || '').trim();
                var region = String(item && item.iso_3166_1 || '').toUpperCase();
                return {value: value, index: index, rank: Object.prototype.hasOwnProperty.call(regions, region) ? regions[region] : 3};
            }).filter(function (item) {
                if (!/[a-z]/i.test(item.value)) return false;
                var key = LampaYaniUiUtils.normalizeMatchTitle(item.value);
                if (!key || seen[key] || normalized.indexOf(key) >= 0) return false;
                seen[key] = true;
                return true;
            }).sort(function (a, b) {
                return a.rank - b.rank || a.index - b.index;
            }).slice(0, NATIVE_ALTERNATIVE_QUERIES).map(function (item) { return item.value; });
        }

        // `lookup.failed` records that a request did not come back, so an
        // empty result caused by the network is not remembered as "no match".
        function searchCards(queries, lookup) {
            return Promise.all(queries.map(function (query) {
                return LampaYaniApi.search(query, {limit: 10}).then(function (payload) {
                    return LampaYaniApi.normalize(payload).map(toCard);
                }).catch(function () {
                    if (lookup) lookup.failed = true;
                    return [];
                });
            }));
        }

        function uniqueCards(rows) {
            var cardsById = {};
            var order = [];
            rows.forEach(function (cards) { cards.forEach(function (card) {
                var key = String(card.yani_id || card.title);
                if (cardsById[key]) return;
                cardsById[key] = card;
                order.push(key);
            }); });
            return order.map(function (key) { return cardsById[key]; });
        }

        function findByTitles(movie, title, lookup) {
            var queries = [movie.title || movie.name, movie.original_title || movie.original_name].filter(function (value, index, list) {
                return value && list.indexOf(value) === index;
            });
            if (queries.indexOf(title) < 0) queries.unshift(title);
            // Native cards usually expose a localized and an original title. Two
            // queries are enough for most matches and avoid an eight-request
            // burst on low-memory TVs whenever Lampa emits the full-card event
            // twice. Alternative titles are only searched when these find
            // nothing.
            queries = queries.slice(0, 2);
            return searchCards(queries, lookup).then(function (rows) {
                var cards = uniqueCards(rows);
                var matches = scoreNativeMatches(movie, cards);
                if (matches.length) return matches;
                var extra = alternativeQueries(movie, queries);
                var more = extra.length ? searchCards(extra, lookup) : Promise.resolve([]);
                return more.then(function (extraRows) {
                    // Results of the alternative search go first: they are what
                    // the plausible candidates for the alias lookup are taken from.
                    var all = uniqueCards(extraRows.concat([cards]));
                    var found = extraRows.length ? scoreNativeMatches(movie, all) : [];
                    if (found.length || !all.length) return found;
                    return withAllTitles(movie, all).then(function (enriched) {
                        return scoreNativeMatches(movie, enriched);
                    });
                });
            });
        }

        function findYummyMatches(movie) {
            movie = movie || {};
            var title = movie.title || movie.name || movie.original_title || movie.original_name || '';
            var year = String(movie.release_date || movie.first_air_date || movie.year || '').slice(0, 4);
            if (!title) return Promise.resolve([]);
            var cacheKey = nativeMatchKey(movie);
            if (Object.prototype.hasOwnProperty.call(nativeMatchCache, cacheKey)) return Promise.resolve(nativeMatchCache[cacheKey]);
            if (nativeMatchPending[cacheKey]) return nativeMatchPending[cacheKey];

            var lookup = {failed: false};
            nativeMatchPending[cacheKey] = findByIds(movie, lookup).then(function (byId) {
                return byId.length ? byId : findByDatabaseIds(movie, lookup);
            }).then(function (byId) {
                if (byId.length) return byId;
                return findByTitles(movie, title, lookup).then(function (cards) {
                    return withoutOtherIds(movie, cards, lookup);
                });
            }).then(function (cards) {
                delete nativeMatchPending[cacheKey];
                // A lookup that lost a request to the network proves nothing:
                // remembering its empty result kept the YA button off the card
                // until Lampa was restarted. The next opening asks again.
                if (cards.length || !lookup.failed) rememberNativeMatch(cacheKey, cards);
                return cards;
            }, function (error) {
                delete nativeMatchPending[cacheKey];
                throw error;
            });
            return nativeMatchPending[cacheKey];
        }

        function isNativeAnimeCard(movie) {
            var ids = movie && (movie.genre_ids || movie.genres_ids || movie.genre_id);
            if (Array.isArray(ids) && ids.some(function (id) { return Number(id) === 16; })) return true;

            var source = movie && (movie.genres || movie.genre || movie.category || movie.categories);
            var values = Array.isArray(source) ? source : source ? [source] : [];
            var names = values.map(function (genre) {
                if (typeof genre === 'string') return genre;
                return genre && (genre.name || genre.title || genre.label) || '';
            }).join(' ').toLowerCase();
            if (/(?:animation|animated|anime|аниме|мультфильм|мультипликац)/.test(names)) return true;

            // Missing genres used to classify every film and series as anime,
            // causing background YummyAnime searches on every native detail page.
            // A Japanese origin is a safer fallback when genre metadata is absent.
            var language = String(movie && (movie.original_language || movie.language) || '').toLowerCase();
            var countries = movie && (movie.origin_country || movie.production_countries) || [];
            var japaneseOrigin = Array.isArray(countries) && countries.some(function (country) {
                return String(typeof country === 'string' ? country : country && (country.iso_3166_1 || country.code) || '').toUpperCase() === 'JP';
            });
            return language === 'ja' && japaneseOrigin;
        }

        function installFullRating() {
            if (window.yummyanime_full_rating_ready || !Lampa.Listener) return;
            window.yummyanime_full_rating_ready = true;

            Lampa.Listener.follow('full', function (event) {
                if (event.type !== 'complite') return;
                var movie = event.data && event.data.movie ? event.data.movie : event.object && event.object.card_data;
                if (!movie || !event.object || !event.object.activity) return;
                if (!lampaCardIntegrationEnabled('rating') && !lampaCardIntegrationEnabled('button') && !lampaCardIntegrationEnabled('watch')) return;
                // A native Lampa card may be a film or a live-action series with
                // an accidentally similar title. Do not decorate those cards
                // with a YummyAnime action.
                if (!movie.yani_card && !isNativeAnimeCard(movie)) return;

                var matchRequest = movie.yani_card ? Promise.resolve([movie.yani_card]) : findYummyMatches(movie);
                matchRequest.then(function (matches) {
                    var anime = matches[0];
                    if (!anime) return;
                    var render = event.object.activity.render();
                    addYummyWatchSource(render, event.object, anime, matches);
                    if (matches.length > 1) {
                        // Equal candidates: a rating would belong to a guess,
                        // so only the button is shown, and it asks.
                        addYummyFullButton(render, movie, anime, matches);
                        return;
                    }
                    var line = $('.full-start-new__rate-line, .full-start__rate-line', render).first();
                    // Lampa already owns the usual TMDB/IMDb/Kinopoisk rating
                    // line, and rating plugins may add MAL/Shikimori too.  The
                    // native card needs one clear YummyAnime marker, not a second
                    // competing list of the same services.
                    nativeLampaRatings(anime.yani_ratings || []).forEach(function (rating) {
                        var className = 'rate--yummyanime-' + rating.key;
                        if ($('.' + className, render).length) return;
                        var block = $('<div class="full-start__rate ' + className + '"><div>' + formatRating(rating.value) + '</div><div class="yani-full-rating-label" title="' + rating.title + '" aria-label="' + rating.title + '">YA</div></div>');
                        var tier = window.LampaYaniUiUtils && LampaYaniUiUtils.ratingColorTier ? LampaYaniUiUtils.ratingColorTier(rating.value) : '';
                        if (tier) block.addClass('yani-rating--' + tier);
                        line.append(block);
                    });
                    addYummyFullButton(render, movie, anime);
                }).catch(function () {});
            });
        }

        function nativeLampaRatings(ratings) {
            if (!lampaCardIntegrationEnabled('rating')) return [];
            return (ratings || []).filter(function (rating) {
                return rating && rating.key === 'yummy' && Number(rating.value) > 0;
            });
        }

        function lampaCardIntegrationEnabled(feature) {
            if (!Lampa.Storage || !Lampa.Storage.get) return true;
            var value = Lampa.Storage.get('yani_lampa_card_' + feature, true);
            return value !== false && value !== 'false';
        }

        function yummyRatingLogo() {
            return '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M18.45 0H1.55A1.55 1.55 0 000 1.55v16.9A1.54 1.54 0 001.55 20h16.9A1.55 1.55 0 0020 18.45V1.55A1.54 1.54 0 0018.45 0Zm-2.83 5.93-2.1 2.66-2.3-5.43a6.95 6.95 0 014.4 2.77Zm-2.9 6.57h-4l2.03-4.8 1.98 4.8Zm-2.37-9.34L7.8 9.06 4.87 5.33c.64-.7 1.4-1.26 2.27-1.65a8.18 8.18 0 013.2-.52ZM3.57 7.39l3.2 4.06-1.56 3.58A6.96 6.96 0 013.57 7.39Zm6.57 9.56c-1.05.01-2.1-.2-3.05-.65l.76-1.8h5.7l.49 1.15a6.93 6.93 0 01-3.9 1.3Zm6.8-7.07a7.8 7.8 0 01-1.17 4L14.55 11l2.17-2.77c.14.54.21 1.1.23 1.65Z"/></svg>';
        }

        function chooseYummyMatch(matches) {
            if (!Lampa.Select || !Lampa.Select.show) {
                openYummyDetail(matches[0], false);
                return;
            }
            showSelect({
                title: 'YummyAnime',
                items: matches.map(function (card) {
                    var type = card.yani_type && typeof card.yani_type === 'object' ? card.yani_type.name : '';
                    return {
                        title: card.title,
                        subtitle: [card.release_date, type].filter(Boolean).join(' · '),
                        card: card
                    };
                }),
                onSelect: function (item) { openYummyDetail(item.card, false); },
                onBack: function () { if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('full_start'); }
            });
        }

        /**
         * YummyAnime in the native "Watch" menu, next to the other sources
         * of the menu. Lampa builds that menu from the hidden
         * `.buttons--container` of the card, so the entry goes there; choosing
         * it opens the YummyAnime title page, where the dubbing and the episode
         * are picked. Equal candidates are asked about first.
         *
         * Lampa closes its own menu before it triggers the entry. Calling
         * Lampa.Select.close() again crashed on TVs ("reading 'onBack'" of a
         * menu that is already gone), and opening a new window in the same turn
         * races that close, so the title page opens on the next turn.
         */
        function addYummyWatchSource(render, owner, anime, matches) {
            if (!lampaCardIntegrationEnabled('watch')) return;
            var container = $('.buttons--container', render).first();
            if (!container.length || $('.view--yummyanime-watch', render).length) return;
            var button = $('<div class="full-start__button selector view--yummyanime-watch"><svg><use xlink:href="#sprite-play"></use></svg><span>YummyAnime</span></div>');
            button.on('hover:enter', function () {
                // The menu outlives its card when the viewer has moved on.
                if (Lampa.Activity && Lampa.Activity.active && owner && Lampa.Activity.active() !== owner) return;
                setTimeout(function () {
                    if (matches && matches.length > 1) chooseYummyMatch(matches);
                    else openYummyDetail(anime, false);
                }, 0);
            });
            container.append(button);
        }

        function addYummyFullButton(render, movie, anime, matches) {
            if (!lampaCardIntegrationEnabled('button')) return;
            var container = $('.full-start-new__buttons', render);
            if (!container.length) container = $('.full-start__buttons', render);
            if (!container.length) return;

            if (!$('.view--yummyanime', render).length) {
                // Like the buttons of other sources, the label shows while the
                // button has focus (Lampa hides button text otherwise).
                var label = t('lampa_card_open_yummy');
                var button = $('<div class="full-start__button selector view--yummyanime"><span class="view--yummyanime__icon" aria-hidden="true">' + yummyRatingLogo() + '</span><span class="view--yummyanime__label"></span></div>');
                button.attr({title: label, 'aria-label': label});
                button.find('.view--yummyanime__label').text(label);
                button.on('hover:enter click.yaniFullDetail', function () {
                    if (matches && matches.length > 1) chooseYummyMatch(matches);
                    else openYummyDetail(anime, false);
                });
                container.prepend(button);
            }
        }


        return {
            openStandardLampaCard: openStandardLampaCard,
            enrichCardForStandardSearch: enrichCardForStandardSearch,
            installUndefinedTmdbGuard: installUndefinedTmdbGuard,
            findStandardLampaCard: findStandardLampaCard,
            isValidNativeId: isValidNativeId,
            findYummyMatches: findYummyMatches,
            scoreNativeMatches: scoreNativeMatches,
            isNativeAnimeCard: isNativeAnimeCard,
            installFullRating: installFullRating,
            lampaCardIntegrationEnabled: lampaCardIntegrationEnabled
        };
    }

    window.LampaYaniStandardCard = {create: create};
}(window));
