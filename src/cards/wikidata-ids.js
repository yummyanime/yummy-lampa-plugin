(function (window) {
    'use strict';

    // Links the ids YummyAnime knows with the TMDB and IMDb ones, both ways. One
    // Wikidata item lists them all, and keeps films and series apart:
    // P4086 MyAnimeList, P2603 Kinopoisk, P4947 TMDB film, P4983 TMDB series,
    // P345 IMDb.

    var URL = 'https://query.wikidata.org/sparql?format=json&query=';
    var TIMEOUT = 4000;

    function digits(value) {
        var number = Number(value);
        return number > 0 && Math.floor(number) === number ? String(number) : '';
    }

    function queryFor(malId, kpId) {
        var sources = [];
        if (malId) sources.push('{ ?item wdt:P4086 "' + malId + '". BIND(1 AS ?rank) }');
        if (kpId) sources.push('{ ?item wdt:P2603 "' + kpId + '". BIND(2 AS ?rank) }');
        return 'SELECT ?rank ?movie ?tv ?imdb WHERE { ' + sources.join(' UNION ') +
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
            var pattern = key === 'imdb' ? /^tt\d+$/ : /^[1-9]\d*$/;
            found[key] = [];
            rows.forEach(function (row) {
                var value = row && row[key] && String(row[key].value || '');
                if (value && pattern.test(value) && found[key].indexOf(value) < 0) found[key].push(value);
            });
            any = any || found[key].length > 0;
        });
        return any ? found : null;
    }

    function ask(query, keys) {
        return new Promise(function (resolve, reject) {
            var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            var timer = setTimeout(function () {
                if (controller) controller.abort();
                reject(new Error('Wikidata timeout'));
            }, TIMEOUT);
            fetch(URL + encodeURIComponent(query), controller ? {signal: controller.signal} : {}).then(function (response) {
                if (!response.ok) throw new Error('Wikidata ' + response.status);
                return response.json();
            }).then(function (payload) { return parse(payload, keys); }).then(function (found) {
                clearTimeout(timer);
                resolve(found);
            }, function (error) {
                clearTimeout(timer);
                reject(error);
            });
        });
    }

    // Both lookups resolve null when Wikidata has nothing and reject when it
    // did not answer.

    // {movie: [], tv: [], imdb: []}, the MyAnimeList item's ids first.
    function ids(remoteIds) {
        remoteIds = remoteIds || {};
        // Shikimori uses MyAnimeList's numbers.
        var malId = digits(remoteIds.myanimelist_id || remoteIds.mal_id || remoteIds.shikimori_id);
        var kpId = digits(remoteIds.kp_id);
        if (!malId && !kpId) return Promise.resolve(null);
        return ask(queryFor(malId, kpId), ['movie', 'tv', 'imdb']);
    }

    // {mal: [], kp: []} of a Lampa card; `kind` is movie or tv.
    function animeIds(kind, tmdbId, imdbId) {
        var sources = [];
        tmdbId = digits(tmdbId);
        if (tmdbId) sources.push('{ ?item wdt:' + (kind === 'movie' ? 'P4947' : 'P4983') + ' "' + tmdbId + '". }');
        if (/^tt\d+$/.test(String(imdbId || ''))) sources.push('{ ?item wdt:P345 "' + imdbId + '". }');
        if (!sources.length) return Promise.resolve(null);
        return ask('SELECT ?mal ?kp WHERE { ' + sources.join(' UNION ') +
            ' OPTIONAL { ?item wdt:P4086 ?mal. }' +
            ' OPTIONAL { ?item wdt:P2603 ?kp. }' +
            ' } LIMIT 50', ['mal', 'kp']);
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.WikidataIds = window.LampaYaniWikidataIds = {ids: ids, animeIds: animeIds};
}(window));
