(function (window) {
    'use strict';

    /*
     * AnimeVost episodes as one more dubbing of a YummyAnime title.
     *
     * AnimeVost's public API answers browsers with CORS headers and gives
     * every episode as plain MP4 files in 480p and 720p, so they play in
     * Lampa's own player without a resolver.
     *
     * The API knows no MyAnimeList or Shikimori ids. A release is accepted
     * only when one of its names equals one of the title's names and it came
     * out the same year; several such releases are told apart by kind (TV,
     * film, OVA). Anything less certain is left out rather than guessed:
     * a near name could put another season's episodes under this title.
     */

    var PLAYER = 'AnimeVost';
    var DUBBING = 'AnimeVost';
    var CACHE_TTL = 10 * 60 * 1000;
    var SEARCH_QUERIES = 2;
    var cache = {};

    function normalize(value) {
        var utils = window.LampaYaniUiUtils;
        if (utils && utils.normalizeMatchTitle) return utils.normalizeMatchTitle(value);
        return String(value || '').toLowerCase().replace(/[^a-zа-яё0-9]+/gi, ' ').trim();
    }

    // "Провожающая в последний путь Фрирен / Sousou no Frieren [1-28 из 28]"
    // holds the Russian and the romaji name; the bracket is the episode count.
    function releaseNames(release) {
        var title = String(release && release.title || '').replace(/\s*\[[^\]]*\]\s*$/, '');
        return title.split(/\s+\/\s+/).map(function (part) { return part.trim(); }).filter(Boolean);
    }

    function cardNames(card) {
        var names = [];
        [card && card.title, card && card.original_title].concat(card && card.yani_titles || []).forEach(function (value) {
            var text = String(value || '').trim();
            if (text && names.indexOf(text) < 0) names.push(text);
        });
        return names;
    }

    function cardYear(card) {
        var year = Number(String(card && (card.yani_year || card.release_date || card.year) || '').slice(0, 4));
        return year > 1900 ? year : 0;
    }

    // YummyAnime's type alias against AnimeVost's Russian type label.
    function cardKind(card) {
        var type = card && card.yani_type;
        var alias = String(type && typeof type === 'object' ? type.alias || '' : type || '').toLowerCase();
        if (alias === 'tv') return 'tv';
        if (alias === 'movie') return 'movie';
        if (alias === 'ova' || alias === 'ona' || alias === 'special') return alias;
        return '';
    }

    function releaseKind(release) {
        var type = String(release && release.type || '').toLowerCase();
        if (/фильм|movie/.test(type)) return 'movie';
        if (/спешл|спэшл|special/.test(type)) return 'special';
        if (/ova/.test(type)) return 'ova';
        if (/ona/.test(type)) return 'ona';
        if (/тв|tv/.test(type)) return 'tv';
        return '';
    }

    /**
     * The releases that are this title: a name in common and the same year.
     * With several left, the kind decides; a tie is no match.
     */
    function matchRelease(card, releases) {
        var wanted = cardNames(card).map(normalize).filter(Boolean);
        var year = cardYear(card);
        if (!wanted.length || !year) return null;
        var candidates = (releases || []).filter(function (release) {
            if (Number(release && release.year) !== year) return false;
            return releaseNames(release).some(function (name) {
                var key = normalize(name);
                return key && wanted.indexOf(key) >= 0;
            });
        });
        if (candidates.length > 1) {
            var kind = cardKind(card);
            if (kind) candidates = candidates.filter(function (release) { return releaseKind(release) === kind; });
        }
        return candidates.length === 1 ? candidates[0] : null;
    }

    // The names worth searching for. AnimeVost searches by substring, so the
    // full title finds nothing when the two sides write it differently
    // ("Кайдзю номер восемь" against "Кайдзю №8"). The first word of the title
    // then serves as a wider query; the strict comparison above picks the
    // release out of what it returns.
    function searchQueries(card) {
        var names = cardNames(card);
        var queries = [];
        if (names[0]) queries.push(names[0]);
        var first = String(names[0] || '').split(/\s+/)[0].replace(/[^a-zа-яё0-9-]+/gi, '');
        if (first.length >= 4 && queries.indexOf(first) < 0) queries.push(first);
        return queries.slice(0, SEARCH_QUERIES);
    }

    function findRelease(card, api) {
        return searchQueries(card).reduce(function (chain, query) {
            return chain.then(function (found) {
                if (found) return found;
                return api.animevostSearch(query).then(function (results) {
                    return matchRelease(card, results);
                }).catch(function () { return null; });
            });
        }, Promise.resolve(null));
    }

    function httpsUrl(value) {
        var url = String(value || '').trim();
        if (!/^https?:\/\//i.test(url)) return '';
        // The CDN serves the same files over HTTPS; plain HTTP would be
        // blocked as mixed content on HTTPS builds of Lampa.
        return url.replace(/^http:\/\//i, 'https://');
    }

    function episodeNumber(item, single) {
        var match = String(item && item.name || '').match(/(\d+(?:[.,]\d+)?)/);
        if (match) return Number(match[1].replace(',', '.'));
        // A film is one item called "Фильм" or similar.
        return single ? 1 : 0;
    }

    /**
     * Playlist items as YummyAnime-shaped video records. They carry no
     * YummyAnime video id, so their progress stays on this device.
     */
    function toVideos(release, playlist) {
        var items = Array.isArray(playlist) ? playlist : [];
        var seen = {};
        var videos = [];
        items.forEach(function (item) {
            var number = episodeNumber(item, items.length === 1);
            if (!(number > 0) || seen[number]) return;
            var qualities = {};
            var hd = httpsUrl(item.hd);
            var std = httpsUrl(item.std);
            if (hd) qualities['720p'] = hd;
            if (std) qualities['480p'] = std;
            var labels = Object.keys(qualities);
            if (!labels.length) return;
            seen[number] = true;
            videos.push({
                video_id: '',
                number: String(number),
                index: number,
                iframe_url: qualities[labels[0]],
                yani_source_qualities: qualities,
                data: {player: PLAYER, dubbing: DUBBING},
                animevost: {release_id: release && release.id || 0}
            });
        });
        videos.sort(function (a, b) { return a.index - b.index; });
        return videos;
    }

    function create(deps) {
        deps = deps || {};
        var api = deps.api || window.LampaYaniApi;
        var enabled = deps.enabled || function () { return true; };
        var now = deps.now || function () { return Date.now(); };

        // Episodes for one title, cached for a while either way so pressing
        // Watch again does not repeat the lookup. Failures resolve empty:
        // this source is an extra and must never block the others.
        function videos(card) {
            if (!enabled() || !card || !card.yani_id || !api || !api.animevostSearch || !api.animevostPlaylist) return Promise.resolve([]);
            var key = String(card.yani_id);
            var entry = cache[key];
            if (entry && now() - entry.at < CACHE_TTL) return entry.request;
            var request = findRelease(card, api).then(function (release) {
                if (!release) return [];
                return api.animevostPlaylist(release.id).then(function (playlist) {
                    return toVideos(release, playlist);
                });
            }).catch(function (error) {
                console.warn('[YummyAnime] AnimeVost lookup failed', error);
                return [];
            });
            cache[key] = {at: now(), request: request};
            return request;
        }

        // Adds AnimeVost episodes to a YummyAnime videos payload without
        // touching the cached payload object.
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
    window.LampaYani.AnimeVost = window.LampaYaniAnimeVost = {
        create: create,
        toVideos: toVideos,
        matchRelease: matchRelease,
        releaseNames: releaseNames,
        searchQueries: searchQueries,
        PLAYER: PLAYER
    };
}(window));
