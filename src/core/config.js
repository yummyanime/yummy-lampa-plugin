(function (window) {
    'use strict';

    var defaultApplicationToken = 'p6_gpujl6d3pho8n';

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Config = window.LampaYaniConfig = {
        version: '0.65.14',
        build: {hash: 'source', date: '', type: 'source'},
        apiBase: 'https://api.yani.tv',
        // Read-only stand-in for a blocked apiBase, see api-mirror.js.
        apiMirrors: ['https://old.yummy-ani.me/api'],
        statusUrl: 'https://yummystatus.me/',
        // Short address of a title: the id follows, the site redirects.
        titleLinkUrl: 'https://yani.tv/a',
        // Hourly copy of YummyStatus, which itself has no CORS. It is made in
        // the old personal repository; without it the tile opens statusUrl.
        statusSnapshotUrl: 'https://andrewcodeman.github.io/lampa_yani/status/status.json',
        // TMDB cards of YummyAnime titles, see src/cards/id-map.js.
        idMapUrl: 'https://yummyanime.github.io/yummy-lampa-plugin/id-map/id-map.json',
        // Referrer bridge for the Alloha player, served from the same Pages site
        // as the plugin itself. See embed/alloha.html for why it is needed.
        allohaEmbedUrl: 'https://yummyanime.github.io/yummy-lampa-plugin/embed/alloha.html',
        applicationHeader: defaultApplicationToken, // Backward-compatible default public token.
        defaultApplicationToken: defaultApplicationToken,
        applicationToken: function () { return defaultApplicationToken; },
        cacheTtl: 300000,
        cacheEntries: 220,
        // Characters, not bytes: localStorage holds about five million in all,
        // and Lampa with every other extension shares them.
        cacheMaxSize: 1500000,
        videosCacheTtl: 120000,
        videosCacheEntries: 20,
        videosStaleCacheTtl: 24 * 60 * 60 * 1000,
        videosPersistentEntries: 6,
        videosPersistentMaxBytes: 350000,
        requestTimeout: 15000,
        requestRetries: 2,
        // The one rule for "a saved copy is still fresh": 0 <= age < ttl.
        // A copy dated in the future (the device clock was set back after it
        // was saved) is stale, otherwise it would look fresh for days.
        isFresh: function (savedAt, ttl, now) {
            var age = (now === undefined ? Date.now() : now) - Number(savedAt);
            return Number(savedAt) > 0 && age >= 0 && age < ttl;
        }
    };
}(window));
