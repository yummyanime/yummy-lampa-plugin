(function (window) {
    'use strict';

    /*
     * Dubbing sites read by the self-hosted resolver (`server/sources.js`).
     *
     * AniDub, Amedia, SameBand and Animebesst have no API and send no CORS
     * headers, so the plugin cannot read them itself. When the viewer runs the
     * resolver, it finds the title on those sites and serves each episode as
     * an HLS address the plugin plays like any other source. Without the
     * resolver configured this module does nothing.
     *
     * The Russian sites are asked when the extension speaks Russian or
     * English; AnimeOn, a Ukrainian catalogue with many Ukrainian dubbings, is
     * asked when it speaks Ukrainian. AnimeOn is matched by the MyAnimeList id,
     * so the title's id is sent along.
     */

    var SITES = [
        {id: 'anidub', label: 'AniDub', language: 'ru'},
        {id: 'amedia', label: 'Amedia', language: 'ru'},
        {id: 'sameband', label: 'SameBand', language: 'ru'},
        {id: 'animebesst', label: 'Animebesst', language: 'ru'},
        {id: 'animeon', label: 'AnimeOn', language: 'uk'}
    ];
    var CACHE_TTL = 10 * 60 * 1000;
    var MAX_NAMES = 8;
    var cache = {};

    // Which site group fits the interface language: Russian sites for a
    // Russian or English interface, Ukrainian ones for Ukrainian.
    function siteLanguage(language) {
        return language === 'uk' ? 'uk' : 'ru';
    }

    function sitesFor(language, enabled) {
        var wanted = siteLanguage(language);
        return SITES.filter(function (site) {
            return site.language === wanted && enabled(site.id);
        });
    }

    function cardNames(card) {
        var names = [];
        [card && card.title, card && card.original_title].concat(card && card.yani_titles || []).forEach(function (value) {
            var text = String(value || '').trim();
            if (text && names.indexOf(text) < 0) names.push(text);
        });
        return names.slice(0, MAX_NAMES);
    }

    function cardYear(card) {
        var year = Number(String(card && (card.yani_year || card.release_date || card.year) || '').slice(0, 4));
        return year > 1900 ? year : 0;
    }

    function cardMalId(card) {
        var ids = card && (card.yani_remote_ids || card.remote_ids) || {};
        var mal = Number(ids.myanimelist_id || ids.mal_id || 0);
        return mal > 0 ? mal : 0;
    }

    function findUrl(base, card, sites) {
        var query = cardNames(card).map(function (name) { return 'name=' + encodeURIComponent(name); });
        var year = cardYear(card);
        if (year) query.push('year=' + year);
        var mal = cardMalId(card);
        if (mal) query.push('mal=' + mal);
        query.push('sites=' + sites.map(function (site) { return site.id; }).join(','));
        return base + '/sources/find?' + query.join('&');
    }

    /**
     * The resolver's answer as YummyAnime-shaped video records: one per
     * episode, playing an HLS address on the resolver. They carry no
     * YummyAnime video id, so their progress stays on this device.
     */
    function toVideos(base, payload) {
        var videos = [];
        (payload && Array.isArray(payload.sources) ? payload.sources : []).forEach(function (source) {
            var play = String(source && source.play || '');
            if (!/^\/sources\/play\/[a-z]+\/[A-Za-z0-9_-]+\/$/.test(play)) return;
            var label = String(source.label || source.id || '');
            // A catalogue site (AnimeOn) names each dubbing separately.
            var player = String(source.player || label);
            var dubbing = String(source.dubbing || label);
            (Array.isArray(source.episodes) ? source.episodes : []).forEach(function (value) {
                var number = Number(value);
                if (!(number > 0) || Math.floor(number) !== number) return;
                videos.push({
                    video_id: '',
                    number: String(number),
                    index: number,
                    iframe_url: base + play + number + '/index.m3u8',
                    data: {player: player, dubbing: dubbing},
                    resolver_source: String(source.id || '')
                });
            });
        });
        return videos;
    }

    function create(deps) {
        deps = deps || {};
        var resolver = deps.resolver || window.LampaYaniResolver;
        var enabled = deps.enabled || function () { return true; };
        var language = deps.language || function () {
            return window.LampaYaniI18n && LampaYaniI18n.getLanguage ? LampaYaniI18n.getLanguage() : 'ru';
        };
        var now = deps.now || function () { return Date.now(); };

        // Episodes for one title, cached for a while either way. Failures
        // resolve empty: these sources are extras and must never block the
        // others.
        function videos(card) {
            var base = resolver && resolver.baseUrl ? resolver.baseUrl() : '';
            if (!base || !resolver.requestJson || !card || !card.yani_id) return Promise.resolve([]);
            var sites = sitesFor(language(), enabled);
            if (!sites.length || !cardNames(card).length) return Promise.resolve([]);
            var url = findUrl(base, card, sites);
            var entry = cache[url];
            if (entry && now() - entry.at < CACHE_TTL) return entry.request;
            var request = resolver.requestJson(url).then(function (payload) {
                return toVideos(base, payload);
            }).catch(function (error) {
                console.warn('[YummyAnime] Resolver sources lookup failed', error);
                return [];
            });
            cache[url] = {at: now(), request: request};
            return request;
        }

        function withVideos(card, payload) {
            return videos(card).then(function (extra) {
                if (!extra.length) return payload;
                var list = payload && payload.response ? payload.response : payload;
                var merged = (Array.isArray(list) ? list : []).concat(extra.map(function (video) {
                    return Object.assign({}, video);
                }));
                return payload && payload.response ? Object.assign({}, payload, {response: merged}) : merged;
            });
        }

        return {
            videos: videos,
            withVideos: withVideos
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.ResolverSources = window.LampaYaniResolverSources = {
        create: create,
        toVideos: toVideos,
        sitesFor: sitesFor,
        siteLanguage: siteLanguage,
        SITES: SITES
    };
}(window));
