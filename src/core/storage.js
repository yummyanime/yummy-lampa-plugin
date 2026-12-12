(function (window) {
    'use strict';

    // Saved JSON on top of Lampa.Storage, which differs from localStorage in
    // two ways that are easy to miss:
    // - get() returns JSON already parsed, so a second JSON.parse() throws;
    // - remove() only edits Lampa's synchronized lists and deletes nothing.

    function store() {
        return window.Lampa && window.Lampa.Storage || null;
    }

    // Always a separate copy: Lampa hands out the very object it keeps in
    // memory, and a change made to it would silently change the saved value.
    function parse(value, fallback) {
        if (value === undefined || value === null || value === '') return fallback;
        try {
            return JSON.parse(typeof value === 'string' ? value : JSON.stringify(value));
        } catch (error) {
            return fallback;
        }
    }

    function read(key, fallback) {
        var storage = store();
        if (!storage || !storage.get) return fallback;
        return parse(storage.get(key, ''), fallback);
    }

    // The saved text without Lampa's parsed copy staying in memory; meant for
    // large values. Lampa builds without value() go the ordinary way.
    function readLarge(key, fallback) {
        var storage = store();
        if (!storage || typeof storage.value !== 'function') return read(key, fallback);
        return parse(storage.value(key, ''), fallback);
    }

    // An empty value first: it clears Lampa's memory and the copy Lampa moves
    // to IndexedDB when localStorage is full. Then the key itself goes.
    function drop(key) {
        var storage = store();
        try { if (storage && storage.set) storage.set(key, '', true); } catch (ignore) {}
        try { if (window.localStorage) window.localStorage.removeItem(key); } catch (ignoreRemove) {}
    }

    // Deletes every saved key with this prefix except the listed ones, both in
    // localStorage and among the values Lampa moved to IndexedDB.
    function sweep(prefix, keep) {
        var kept = {};
        (keep || []).forEach(function (key) { kept[key] = true; });
        function unwanted(key) {
            return typeof key === 'string' && key.indexOf(prefix) === 0 && !kept[key];
        }
        var found = [];
        try {
            for (var index = 0; index < window.localStorage.length; index++) {
                var key = window.localStorage.key(index);
                if (unwanted(key)) found.push(key);
            }
        } catch (ignore) {}
        found.forEach(drop);

        var cache = window.Lampa && window.Lampa.Cache;
        if (!cache || typeof cache.getData !== 'function') return Promise.resolve(found.length);
        return Promise.resolve().then(function () {
            return cache.getData('storage');
        }).then(function (items) {
            var moved = (Array.isArray(items) ? items : []).map(function (item) { return item && item.key; }).filter(unwanted);
            moved.forEach(drop);
            return found.length + moved.length;
        }).catch(function () { return found.length; });
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Storage = window.LampaYaniStorage = {
        parse: parse,
        read: read,
        readLarge: readLarge,
        drop: drop,
        sweep: sweep
    };
}(window));
