(function (window) {
    'use strict';

    // "Continue watching" and "New episodes" of YummyAnime as rows of Lampa's
    // own main screen. Lampa's Channels settings turn them on and off, and from
    // Lampa 3.5 on they can be moved like any other row.

    var LIMIT = 20;
    // Lampa draws its main screen only once every row of a part has answered.
    var TIMEOUT = 4000;

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (name) { return name; };

        // Lampa gets a copy: its `params` hold functions and must not travel
        // with the card to the title page.
        function rowCard(card) {
            return Object.assign({}, card, {
                params: {
                    emit: {
                        onCreate: function () {
                            if (!this.html) return;
                            var element = $(this.html);
                            element.attr('data-yani-card-id', String(card.yani_id));
                            if (deps.decorate) deps.decorate(element, card);
                        },
                        // "only" replaces Lampa's handlers: the native page and
                        // favorites need a TMDB id, which these cards lack.
                        onlyEnter: function () { deps.openCard(card); },
                        onlyLong: function () {
                            var element = $(this.html);
                            deps.showActions(card, element, element.closest('.scroll'));
                        }
                    }
                }
            });
        }

        // Answers exactly once, whatever happens to the source; an empty
        // answer makes Lampa leave the row out.
        function line(title, load, openMore) {
            return function (call) {
                var answered = false;
                var timer = setTimeout(function () { answer([]); }, TIMEOUT);
                function answer(cards) {
                    if (answered) return;
                    answered = true;
                    clearTimeout(timer);
                    call({
                        title: title,
                        results: (cards || []).filter(function (card) { return card && card.yani_id; }).slice(0, LIMIT).map(rowCard),
                        page: 1,
                        // More than one page is what makes Lampa draw "More".
                        total_pages: 2,
                        params: {emit: {onlyMore: openMore}}
                    });
                }
                Promise.resolve().then(load).then(answer).catch(function (error) {
                    console.warn('[YummyAnime] Main screen row failed', error);
                    answer([]);
                });
            };
        }

        function register() {
            var rows = window.Lampa && Lampa.ContentRows;
            if (!rows || typeof rows.add !== 'function') return false;
            [
                {name: 'yani_continue', title: t('continue_watching'), load: deps.loadContinue, more: deps.openContinue},
                {name: 'yani_new_episodes', title: t('main_row_new_episodes'), load: deps.loadNewEpisodes, more: deps.openNewEpisodes}
            ].forEach(function (row, index) {
                var title = 'YummyAnime · ' + row.title;
                rows.add({
                    name: row.name,
                    title: title,
                    index: index + 1,
                    screen: ['main'],
                    call: function () { return line(title, row.load, row.more); }
                });
            });
            return true;
        }

        return {register: register};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.MainRows = window.LampaYaniMainRows = {
        create: create
    };
}(window));
