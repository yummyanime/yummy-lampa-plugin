(function (window) {
    'use strict';

    // The table of TMDB cards for YummyAnime titles, built weekly by
    // scripts/update-id-map.js and served from the plugin's Pages site. It
    // answers at once and without Wikidata, and id-map/overrides.json corrects
    // a wrong card without a plugin release.
    //
    // A value is "t1429 m372058 i0388629": t = TMDB series, m = TMDB film,
    // i = IMDb (without "tt").

    var KEY = 'yani_id_map';
    var TTL = 24 * 60 * 60 * 1000;
    var RETRY = 10 * 60 * 1000;
    var TIMEOUT = 4000;
    // A long-running series has dozens of films and specials under one number.
    var TITLES_PER_CARD = 50;

    var table = null;
    var savedAt = 0;
    var byCard = null;
    var pending = null;
    var retryAt = 0;

    function usable(value) {
        return Boolean(value && value.version === 1 && value.titles && typeof value.titles === 'object' && value.manual && typeof value.manual === 'object');
    }

    function use(value, time) {
        table = value;
        savedAt = time;
        byCard = null;
    }

    function restore() {
        if (table || !window.LampaYaniStorage) return;
        var saved = LampaYaniStorage.readLarge(KEY, null);
        if (saved && usable(saved.table)) use(saved.table, Number(saved.time) || 0);
    }

    function save() {
        try { Lampa.Storage.set(KEY, JSON.stringify({time: savedAt, table: table}), true); } catch (error) {
            console.warn('[YummyAnime] Could not save the id table', error);
        }
    }

    function download() {
        var url = window.LampaYaniConfig && LampaYaniConfig.idMapUrl;
        if (pending) return pending;
        if (!url || Date.now() < retryAt) return Promise.resolve();
        pending = new Promise(function (resolve, reject) {
            var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            var timer = setTimeout(function () {
                reject(new Error('timeout'));
                if (controller) controller.abort();
            }, TIMEOUT);
            fetch(url, controller ? {signal: controller.signal} : {}).then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            }).then(function (value) {
                clearTimeout(timer);
                if (!usable(value)) throw new Error('unexpected answer');
                resolve(value);
            }).catch(function (error) {
                clearTimeout(timer);
                reject(error);
            });
        }).then(function (value) {
            pending = null;
            use(value, Date.now());
            save();
        }, function (error) {
            pending = null;
            retryAt = Date.now() + RETRY;
            console.warn('[YummyAnime] The id table did not load', error);
        });
        return pending;
    }

    // A saved copy answers even when it is old; the new one loads meanwhile.
    function load() {
        restore();
        var fresh = table && (window.LampaYaniConfig && LampaYaniConfig.isFresh ? LampaYaniConfig.isFresh(savedAt, TTL) : true);
        if (fresh) return Promise.resolve(table);
        var request = download();
        return table ? Promise.resolve(table) : request.then(function () { return table; });
    }

    function own(map, id) {
        return Object.prototype.hasOwnProperty.call(map, id) ? String(map[id]) : null;
    }

    function parse(value) {
        var found = {movie: [], tv: [], imdb: [], item: []};
        value.split(' ').forEach(function (token) {
            var match = /^([mti])(\d+)$/.exec(token);
            if (!match) return;
            if (match[1] === 'i') found.imdb.push('tt' + match[2]);
            else found[match[1] === 'm' ? 'movie' : 'tv'].push(match[2]);
        });
        return found;
    }

    // Ids of a title in the shape of LampaYaniWikidataIds.ids, plus `manual`.
    // Null when the table does not have it or did not load.
    function ids(yummyId) {
        return load().then(function (map) {
            if (!map) return null;
            var manual = own(map.manual, yummyId);
            var value = manual === null ? own(map.titles, yummyId) : manual;
            if (value === null) return null;
            var found = parse(value);
            found.manual = manual !== null;
            return found;
        });
    }

    function index(map) {
        var cards = {};
        function add(id, value) {
            value.split(' ').forEach(function (card) {
                if (!/^[mt]\d+$/.test(card)) return;
                (cards[card] = cards[card] || []).push(Number(id));
            });
        }
        Object.keys(map.manual).forEach(function (id) { add(id, String(map.manual[id])); });
        Object.keys(map.titles).forEach(function (id) {
            if (own(map.manual, id) === null) add(id, String(map.titles[id]));
        });
        return cards;
    }

    // YummyAnime ids of a TMDB card: every season and extra filed under it.
    function yummyIds(kind, tmdbId) {
        if (!(Number(tmdbId) > 0)) return Promise.resolve([]);
        return load().then(function (map) {
            if (!map) return [];
            if (!byCard) byCard = index(map);
            return (byCard[(kind === 'movie' ? 'm' : 't') + Number(tmdbId)] || []).slice(0, TITLES_PER_CARD);
        });
    }

    // Whether a card remembered earlier contradicts a correction made by hand.
    function corrected(yummyId, method, tmdbId) {
        restore();
        var manual = table ? own(table.manual, yummyId) : null;
        if (manual === null) return false;
        var card = (method === 'movie' ? 'm' : 't') + tmdbId;
        // "Search by title" rejects the card the table would have given, not
        // the one found by title or picked by the viewer since.
        if (!manual) return (own(table.titles, yummyId) || '').split(' ').indexOf(card) >= 0;
        return manual !== card;
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.IdMap = window.LampaYaniIdMap = {ids: ids, yummyIds: yummyIds, corrected: corrected, load: load};
}(window));
