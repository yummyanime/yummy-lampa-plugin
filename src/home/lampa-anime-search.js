(function (window) {
    'use strict';

    // "Search anime" in Lampa's header while its Anime category is open: the
    // ordinary Lampa search screen, asked of YummyAnime alone. The button
    // comes and goes with the category, so other screens keep their header.

    var SETTING_KEY = 'yani_anime_search_button';

    function isAnimeCategory(object) {
        return Boolean(object && (object.component === 'category' || object.component === 'category_full') && object.url === 'anime');
    }

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (key) { return key; };
        var button = null;

        function enabled() {
            var store = window.Lampa && Lampa.Storage;
            var value = store && store.get ? store.get(SETTING_KEY, true) : true;
            return value !== false && value !== 'false';
        }

        function open() {
            var source = deps.source && deps.source();
            if (source && Lampa.Search && typeof Lampa.Search.open === 'function') Lampa.Search.open({sources: [source]});
            else if (deps.fallback) deps.fallback();
        }

        function show() {
            if (button || !Lampa.Head || typeof Lampa.Head.addElement !== 'function') return;
            button = $('<div class="head__action selector yani-anime-search"></div>')
                .attr({title: t('anime_search'), 'aria-label': t('anime_search')})
                .append('<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>')
                .append($('<span class="yani-anime-search__label"></span>').text(t('anime_search')));
            Lampa.Head.addElement(button, open);
        }

        function hide() {
            if (button) button.remove();
            button = null;
        }

        // Every screen that comes to the front, a return included, says whether
        // the button belongs in the header.
        function sync(object) {
            if (enabled() && isAnimeCategory(object)) show();
            else hide();
        }

        function start() {
            if (!window.Lampa || !Lampa.Listener || !Lampa.Listener.follow) return false;
            Lampa.Listener.follow('activity', function (event) {
                if (event && event.type === 'start') sync(event.object);
            });
            if (Lampa.Storage && Lampa.Storage.listener && Lampa.Storage.listener.follow) {
                Lampa.Storage.listener.follow('change', function (event) {
                    if (event && event.name === SETTING_KEY) sync(Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active());
                });
            }
            if (Lampa.Activity && Lampa.Activity.active) sync(Lampa.Activity.active());
            return true;
        }

        return {start: start, sync: sync};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.AnimeSearch = window.LampaYaniAnimeSearch = {
        create: create,
        isAnimeCategory: isAnimeCategory,
        SETTING_KEY: SETTING_KEY
    };
}(window));
