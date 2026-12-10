(function (window) {
    'use strict';

    // Copies an open Shikimori list into the signed-in YummyAnime account,
    // by nickname: there is no file to pick with a remote. A MyAnimeList list
    // goes through Shikimori, which imports it itself (MyAnimeList does not
    // let a browser read lists). Titles already in a YummyAnime list or in
    // favourites are left as they are, and nothing is sent before the viewer
    // confirms the numbers.

    var SHIKIMORI = 'https://shikimori.io';
    var PAGE = 5000;
    var MAX_PAGES = 4;
    var BATCH = 100;
    // Shikimori status -> YummyAnime list id.
    var LISTS = {watching: 0, rewatching: 0, planned: 1, completed: 2, dropped: 3, on_hold: 5};

    function chunks(items, size) {
        var result = [];
        for (var i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
        return result;
    }

    // One entry per title: {id: Shikimori id, list, score}.
    function normalizeRates(rates) {
        var seen = {};
        return (rates || []).reduce(function (result, rate) {
            var id = Number(rate && rate.anime && rate.anime.id || 0);
            var list = rate && LISTS[rate.status];
            if (!id || list === undefined || seen[id]) return result;
            seen[id] = true;
            result.push({id: id, list: list, score: Number(rate.score) || 0});
            return result;
        }, []);
    }

    function inLists(item) {
        var current = item && (item.user && item.user.list || item.user_list || item.list_state);
        if (!current) return false;
        var list = current.list && typeof current.list === 'object' ? current.list : current;
        return Boolean(current.is_fav || list && list.id !== undefined && list.id !== null);
    }

    // What to send: the titles YummyAnime has and the account does not list.
    // A score is only sent when there is one, so none is ever cleared.
    function plan(entries, ids, taken) {
        var animes = [];
        var missing = 0;
        var kept = 0;
        entries.forEach(function (entry) {
            var id = ids[entry.id];
            if (!id) { missing += 1; return; }
            if (taken[id]) { kept += 1; return; }
            var anime = {id: id, list: entry.list};
            if (entry.score >= 1 && entry.score <= 10) anime.rate = entry.score;
            animes.push(anime);
        });
        return {animes: animes, missing: missing, kept: kept};
    }

    function create(deps) {
        var t = deps.t;
        var busy = false;

        function json(path) {
            return deps.fetch(SHIKIMORI + path).then(function (response) {
                if (!response.ok) {
                    var error = new Error('Shikimori ' + response.status);
                    error.status = response.status;
                    throw error;
                }
                return response.json();
            });
        }

        function rates(userId, page, all) {
            return json('/api/users/' + encodeURIComponent(userId) + '/anime_rates?limit=' + PAGE + '&page=' + page).then(function (items) {
                var result = all.concat(items || []);
                // Shikimori answers with one extra record when there is more.
                if ((items || []).length <= PAGE || page >= MAX_PAGES) return result;
                return rates(userId, page + 1, result);
            });
        }

        // Shikimori id -> YummyAnime id, a hundred at a time.
        function yummyIds(entries) {
            var map = {};
            return chunks(entries, BATCH).reduce(function (chain, batch) {
                return chain.then(function () {
                    var wanted = batch.map(function (entry) { return entry.id; });
                    return deps.catalog({shikimori_ids: wanted.join(','), limit: BATCH}).then(function (payload) {
                        var items = payload && payload.response || [];
                        items.forEach(function (item) {
                            var shiki = Number(item && item.remote_ids && item.remote_ids.shikimori_id || 0);
                            if (shiki && item.anime_id) map[shiki] = item.anime_id;
                        });
                    });
                });
            }, Promise.resolve()).then(function () { return map; });
        }

        function takenIds(userId) {
            return deps.userLists(userId).then(function (payload) {
                var items = payload && payload.response || payload || [];
                var taken = {};
                (Array.isArray(items) ? items : []).forEach(function (item) {
                    var id = item && (item.anime_id || item.anime && item.anime.anime_id);
                    if (id && inLists(item)) taken[id] = true;
                });
                return taken;
            });
        }

        function finish() {
            busy = false;
            deps.loading(false);
        }

        function fail(key, error) {
            finish();
            if (error) console.warn('[YummyAnime Import]', error);
            deps.notify(t(key));
        }

        function send(userId, animes) {
            busy = true;
            deps.loading(true);
            var sent = 0;
            chunks(animes, BATCH).reduce(function (chain, batch) {
                return chain.then(function () {
                    return deps.add(userId, batch).then(function () { sent += batch.length; });
                });
            }, Promise.resolve()).then(function () {
                finish();
                deps.changed();
                deps.notify(t('import_done').replace('{count}', sent));
            }).catch(function (error) {
                if (sent) deps.changed();
                finish();
                console.warn('[YummyAnime Import]', error);
                deps.notify(t('import_partial').replace('{count}', sent));
            });
        }

        function confirm(userId, result) {
            var summary = t('import_summary')
                .replace('{add}', result.animes.length)
                .replace('{kept}', result.kept)
                .replace('{missing}', result.missing);
            if (!result.animes.length) return deps.notify(summary);
            deps.select({
                title: t('import_shiki'),
                items: [
                    {title: t('import_add').replace('{count}', result.animes.length), subtitle: summary, go: true},
                    {title: t('history_remove_cancel')}
                ],
                onSelect: function (item) {
                    if (item.go) send(userId, result.animes);
                }
            });
        }

        function run(nickname) {
            var nick = String(nickname || '').trim();
            if (!nick || busy) return;
            busy = true;
            deps.loading(true);
            deps.remember(nick);
            json('/api/users/' + encodeURIComponent(nick) + '?is_nickname=1').then(function (user) {
                return rates(user.id, 1, []);
            }).then(function (list) {
                var entries = normalizeRates(list);
                if (!entries.length) return fail('import_empty');
                return deps.userId().then(function (userId) {
                    return Promise.all([yummyIds(entries), takenIds(userId)]).then(function (found) {
                        finish();
                        confirm(userId, plan(entries, found[0], found[1]));
                    });
                });
            }).catch(function (error) {
                fail(error && error.status === 404 ? 'import_no_user' : error && error.status === 403 ? 'import_empty' : 'import_error', error);
            });
        }

        function start() {
            if (!deps.authorized()) return deps.notify(t('import_sign_in'));
            if (busy) return;
            deps.input({title: t('import_shiki_nick'), value: deps.lastNickname(), free: true, nosave: true}, run);
        }

        return {start: start, run: run};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.ListImport = window.LampaYaniListImport = {
        create: create,
        normalizeRates: normalizeRates,
        plan: plan
    };
}(window));
