(function (window) {
    'use strict';

    // Links the ids YummyAnime knows with the TMDB and IMDb ones, both ways. One
    // Wikidata item lists them all, and keeps films and series apart:
    // P4086 MyAnimeList, P2603 Kinopoisk, P4947 TMDB film, P4983 TMDB series,
    // P345 IMDb.

    var URL = 'https://query.wikidata.org/sparql?format=json&query=';
    var TIMEOUT = 4000;
    // Without an answer the titles are searched right away for a while, instead
    // of every card waiting for the timeout. The service also bans clients that
    // keep asking after a 429.
    var PAUSE = 3 * 60 * 1000;
    var THROTTLED_PAUSE = 10 * 60 * 1000;
    var pausedUntil = 0;

    function digits(value) {
        var number = Number(value);
        return number > 0 && Math.floor(number) === number ? String(number) : '';
    }

    function queryFor(malId, kpId) {
        var sources = [];
        if (malId) sources.push('{ ?item wdt:P4086 "' + malId + '". BIND(1 AS ?rank) }');
        if (kpId) sources.push('{ ?item wdt:P2603 "' + kpId + '". BIND(2 AS ?rank) }');
        return 'SELECT ?rank ?item ?movie ?tv ?imdb WHERE { ' + sources.join(' UNION ') +
            ' OPTIONAL { ?item wdt:P4947 ?movie. }' +
            ' OPTIONAL { ?item wdt:P4983 ?tv. }' +
            ' OPTIONAL { ?item wdt:P345 ?imdb. }' +
            ' } ORDER BY ?rank LIMIT 20';
    }

    // One list of distinct values per key; null when all of them are empty.
    function parse(payload, keys) {
        var rows = payload && payload.results && payload.results.bindings;
        if (!Array.isArray(rows)) throw new Error('Unexpected Wikidata answer');
        var found = {};
        var any = false;
        keys.forEach(function (key) {
            var pattern = key === 'imdb' ? /^tt\d+$/ : key === 'item' ? /^Q[1-9]\d*$/ : /^[1-9]\d*$/;
            found[key] = [];
            rows.forEach(function (row) {
                var value = row && row[key] && String(row[key].value || '');
                // An item comes as its address.
                if (value && key === 'item') value = value.split('/').pop();
                if (value && pattern.test(value) && found[key].indexOf(value) < 0) found[key].push(value);
            });
            any = any || found[key].length > 0;
        });
        return any ? found : null;
    }

    function pausedError() {
        var error = new Error('Wikidata is paused after a failure');
        error.paused = true;
        return error;
    }

    function ask(query, keys) {
        if (Date.now() < pausedUntil) return Promise.reject(pausedError());
        return new Promise(function (resolve, reject) {
            var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            function fail(error, pause) {
                clearTimeout(timer);
                pausedUntil = Math.max(pausedUntil, Date.now() + pause);
                reject(error);
            }
            var throttled = false;
            var timer = setTimeout(function () {
                fail(new Error('Wikidata timeout'), PAUSE);
                if (controller) controller.abort();
            }, TIMEOUT);
            fetch(URL + encodeURIComponent(query), controller ? {signal: controller.signal} : {}).then(function (response) {
                throttled = response.status === 429;
                if (!response.ok) throw new Error('Wikidata ' + response.status);
                return response.json();
            }).then(function (payload) { return parse(payload, keys); }).then(function (found) {
                clearTimeout(timer);
                resolve(found);
            }, function (error) {
                fail(error, throttled ? THROTTLED_PAUSE : PAUSE);
            });
        });
    }

    // Both lookups resolve null when Wikidata has nothing and reject when it
    // did not answer.

    // {movie: [], tv: [], imdb: [], item: []}, the MyAnimeList item's ids first.
    function ids(remoteIds) {
        remoteIds = remoteIds || {};
        // Shikimori uses MyAnimeList's numbers.
        var malId = digits(remoteIds.myanimelist_id || remoteIds.mal_id || remoteIds.shikimori_id);
        var kpId = digits(remoteIds.kp_id);
        if (!malId && !kpId) return Promise.resolve(null);
        return ask(queryFor(malId, kpId), ['movie', 'tv', 'imdb', 'item']);
    }

    // {mal: [], kp: []} of a Lampa card; `kind` is movie or tv.
    function animeIds(kind, tmdbId, imdbId) {
        tmdbId = digits(tmdbId);
        return linkedAnime(tmdbId ? '{ ?item wdt:' + (kind === 'movie' ? 'P4947' : 'P4983') + ' "' + tmdbId + '". }' : '', imdbId);
    }

    // The same for the Wikidata item and the IMDb id TMDB itself names.
    function animeIdsOfItem(item, imdbId) {
        return linkedAnime(/^Q[1-9]\d*$/.test(String(item || '')) ? '{ VALUES ?item { wd:' + item + ' } }' : '', imdbId);
    }

    function linkedAnime(source, imdbId) {
        var sources = source ? [source] : [];
        if (/^tt\d+$/.test(String(imdbId || ''))) sources.push('{ ?item wdt:P345 "' + imdbId + '". }');
        if (!sources.length) return Promise.resolve(null);
        return ask('SELECT ?mal ?kp WHERE { ' + sources.join(' UNION ') +
            ' OPTIONAL { ?item wdt:P4086 ?mal. }' +
            ' OPTIONAL { ?item wdt:P2603 ?kp. }' +
            ' } LIMIT 50', ['mal', 'kp']);
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.WikidataIds = window.LampaYaniWikidataIds = {ids: ids, animeIds: animeIds, animeIdsOfItem: animeIdsOfItem};
}(window));
