(function (window) {
    'use strict';

    // "Random anime" on the home screen: opens the page of one title picked
    // from the viewer's Planned list or from the catalog.

    // The same choice as "Random" in the website's menu: any title that at
    // least twenty people have rated.
    var CATALOG_QUERY = {limit: 50, sort: 'random', min_rating_counters: 20};

    function create(deps) {
        var t = deps.t || function (name) { return name; };
        var random = deps.random || Math.random;
        var pool = [];
        var shown = {};
        var busy = false;

        function idOf(item) {
            return String(item && (item.yani_id || item.anime_id || item.id) || '');
        }

        function isAnnouncement(item) {
            var status = item && (item.anime_status || item.status);
            var alias = String(status && typeof status === 'object' ? status.alias || status.value : status || '').toLowerCase();
            return alias === 'announcement' || alias === 'announce' || alias === '2';
        }

        // Titles already offered in this session come again only once every
        // other one has been.
        function pick(items, scope) {
            items = (items || []).filter(idOf);
            var released = items.filter(function (item) { return !isAnnouncement(item); });
            if (released.length) items = released;
            if (!items.length) return null;
            var seen = shown[scope] = shown[scope] || {};
            var fresh = items.filter(function (item) { return !seen[idOf(item)]; });
            if (!fresh.length) {
                shown[scope] = seen = {};
                fresh = items;
            }
            var chosen = fresh[Math.min(fresh.length - 1, Math.floor(random() * fresh.length))];
            seen[idOf(chosen)] = true;
            return chosen;
        }

        // One request brings fifty titles, enough for many presses.
        function fromCatalog() {
            function next() {
                var chosen = pick(pool, 'catalog');
                pool = pool.filter(function (item) { return item !== chosen; });
                return chosen;
            }
            if (pool.length) return Promise.resolve(next());
            return deps.loadCatalog(CATALOG_QUERY).then(function (items) {
                pool = (items || []).slice();
                return next();
            });
        }

        function fromPlanned() {
            return deps.loadPlanned().then(function (items) { return pick(items, 'planned'); });
        }

        function loading(on) {
            var screen = window.Lampa && Lampa.Loading;
            if (screen && screen[on ? 'start' : 'stop']) screen[on ? 'start' : 'stop']();
        }

        function run(load, emptyText) {
            if (busy) return Promise.resolve();
            busy = true;
            loading(true);
            return load().then(function (item) {
                busy = false;
                loading(false);
                if (item) deps.openDetail(deps.toCard(item));
                else Lampa.Noty.show(t(emptyText));
            }, function (error) {
                busy = false;
                loading(false);
                console.warn('[YummyAnime Random] Could not pick a title', error);
                Lampa.Noty.show(t('random_error'));
            });
        }

        function open() {
            if (!deps.authorized()) return run(fromCatalog, 'random_error');
            deps.select({
                title: t('random_anime'),
                items: [
                    {title: t('random_from_planned'), subtitle: t('random_from_planned_hint'), source: 'planned'},
                    {title: t('random_from_catalog'), subtitle: t('random_from_catalog_hint'), source: 'catalog'}
                ],
                onSelect: function (item) {
                    if (item.source === 'planned') run(fromPlanned, 'random_planned_empty');
                    else run(fromCatalog, 'random_error');
                }
            });
            return Promise.resolve();
        }

        return {open: open, pick: pick};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.RandomAnime = window.LampaYaniRandomAnime = {create: create, CATALOG_QUERY: CATALOG_QUERY};
}(window));
