(function (window) {
    'use strict';

    // "Random anime" on the home screen: opens the page of one title picked
    // from the viewer's Planned list or from the catalog.

    // The same choice as "Random" in the website's menu: any title that at
    // least twenty people have rated.
    var CATALOG_QUERY = {limit: 50, sort: 'random', min_rating_counters: 20};
    // {types, from_year, to_year, genres, genre_title, exclude_list}, kept between starts.
    var FILTER_KEY = 'yani_random_filter';
    var MAIN_GENRES = -2;

    function create(deps) {
        var t = deps.t || function (name) { return name; };
        var random = deps.random || Math.random;
        var pool = [];
        var shown = {};
        var busy = false;
        var snapshot = null;
        var filterModel = window.LampaYaniCatalogFilters;
        var fields = [];
        var saved = LampaYaniStorage.read(FILTER_KEY, {});
        var filter = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};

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

        function setFilter(value) {
            filter = value;
            delete filter.offset;
            pool = [];
            Lampa.Storage.set(FILTER_KEY, JSON.stringify(filter), true);
        }

        // A guest has no lists, but the choice is kept for the next sign-in.
        function applied() {
            var result = Object.assign({}, filter);
            if (!deps.authorized()) delete result.exclude_list;
            return result;
        }

        function filtered() {
            return Boolean(filterModel.activeCount(applied()) || filter.genres);
        }

        function summary() {
            var parts = fields.filter(function (field) {
                return filterModel.selected(field, filter).key !== 'all';
            }).map(function (field) { return filterModel.selected(field, filter).title; });
            if (filter.genres) parts.push(filter.genre_title);
            return parts.join(' · ');
        }

        function catalogQuery() {
            var query = Object.assign({}, CATALOG_QUERY, applied());
            delete query.genre_title;
            return query;
        }

        // One request brings fifty titles, enough for many presses.
        function fromCatalog() {
            function next() {
                var chosen = pick(pool, 'catalog');
                pool = pool.filter(function (item) { return item !== chosen; });
                return chosen;
            }
            if (pool.length) return Promise.resolve(next());
            return deps.loadCatalog(catalogQuery()).then(function (items) {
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

        function pickFromCatalog() {
            return run(fromCatalog, filtered() ? 'random_filter_empty' : 'random_error');
        }

        // The best known genres first, the other hundred by name.
        function genreItems(genres) {
            function main(genre) { return Number(genre.group_id) === MAIN_GENRES ? 0 : 1; }
            return [{title: t('catalog_filter_all'), value: '', selected: !filter.genres}].concat((genres || []).filter(function (genre) {
                return genre && genre.title && genre.value;
            }).sort(function (left, right) {
                return main(left) - main(right) || String(left.title).localeCompare(String(right.title));
            }).map(function (genre) {
                var chosen = String(genre.value) === String(filter.genres || '');
                return {title: genre.title, value: String(genre.value), subtitle: chosen ? '✓' : '', selected: chosen};
            }));
        }

        function chooseGenre() {
            return deps.loadGenres().then(function (genres) {
                deps.select({
                    title: t('random_filter_genre'),
                    items: genreItems(genres),
                    onSelect: function (item) {
                        var next = Object.assign({}, filter);
                        delete next.genres;
                        delete next.genre_title;
                        if (item.value) Object.assign(next, {genres: item.value, genre_title: item.title});
                        setFilter(next);
                        openFilters();
                    },
                    onBack: openFilters
                }, snapshot);
            }, function (error) {
                console.warn('[YummyAnime Random] Could not load genres', error);
                Lampa.Noty.show(t('genres_load_error'));
            });
        }

        function chooseValue(field) {
            var current = filterModel.selected(field, filter).key;
            deps.select({
                title: field.title,
                items: field.values.map(function (item) {
                    return {title: item.title, value: item.value, subtitle: item.key === current ? '✓' : '', selected: item.key === current};
                }),
                onSelect: function (item) {
                    setFilter(filterModel.apply(filter, field, item.value));
                    openFilters();
                },
                onBack: openFilters
            }, snapshot);
        }

        function openFilters() {
            var items = fields.map(function (field) {
                return {title: field.title, subtitle: filterModel.selected(field, filter).title, field: field};
            });
            items.push({title: t('random_filter_genre'), subtitle: filter.genre_title || t('catalog_filter_all'), action: 'genre'});
            items.push({title: t('random_filter_pick'), action: 'pick'});
            if (filtered()) items.push({title: t('random_filter_reset'), action: 'reset'});
            deps.select({
                title: t('random_filters'),
                items: items,
                onSelect: function (item) {
                    if (item.field) return chooseValue(item.field);
                    if (item.action === 'genre') return chooseGenre();
                    if (item.action === 'pick') return pickFromCatalog();
                    setFilter({});
                    openFilters();
                },
                onBack: openMenu
            }, snapshot);
        }

        function openMenu() {
            var items = [
                {title: t(filtered() ? 'random_from_filtered' : 'random_from_catalog'), subtitle: summary() || t('random_from_catalog_hint'), source: 'catalog'},
                {title: t('random_filters'), subtitle: t('random_filters_hint'), source: 'filters'}
            ];
            if (deps.authorized()) items.unshift({title: t('random_from_planned'), subtitle: t('random_from_planned_hint'), source: 'planned'});
            deps.select({
                title: t('random_anime'),
                items: items,
                onSelect: function (item) {
                    if (item.source === 'planned') run(fromPlanned, 'random_planned_empty');
                    else if (item.source === 'filters') openFilters();
                    else pickFromCatalog();
                }
            }, snapshot);
        }

        function open() {
            // Every list on the way gives the focus back to the page itself.
            snapshot = deps.snapshot ? deps.snapshot() : undefined;
            // Here and not at the start: the language may have changed since.
            fields = filterModel.definitions(t, 0, deps.authorized()).filter(function (field) { return ['type', 'year', 'lists'].indexOf(field.key) >= 0; });
            openMenu();
        }

        return {open: open, pick: pick};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.RandomAnime = window.LampaYaniRandomAnime = {create: create, CATALOG_QUERY: CATALOG_QUERY};
}(window));
