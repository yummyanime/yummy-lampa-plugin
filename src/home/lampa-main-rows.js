(function (window) {
    'use strict';

    // YummyAnime rows on Lampa's own screens: "Continue watching" and "New
    // episodes" on the main screen and in Lampa's Anime category, which also
    // gets "Today in the schedule". Lampa's Channels settings turn them on and
    // off, and from Lampa 3.5 on main screen rows can be moved like any other.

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

        function isAnimeCategory(params) {
            return Boolean(params && params.url === 'anime');
        }

        function register() {
            var rows = window.Lampa && Lampa.ContentRows;
            if (!rows || typeof rows.add !== 'function') return false;
            [
                {name: 'yani_continue', title: t('continue_watching'), load: deps.loadContinue, more: deps.openContinue, screen: ['main', 'category']},
                {name: 'yani_new_episodes', title: t('main_row_new_episodes'), load: deps.loadNewEpisodes, more: deps.openNewEpisodes, screen: ['main', 'category']},
                {name: 'yani_schedule_today', title: t('main_row_schedule_today'), load: deps.loadScheduleToday, more: deps.openSchedule, screen: ['category']}
            ].forEach(function (row, index) {
                if (typeof row.load !== 'function') return;
                var title = 'YummyAnime · ' + row.title;
                rows.add({
                    name: row.name,
                    title: title,
                    index: index + 1,
                    screen: row.screen,
                    call: function (params, screen) {
                        // Of the categories only Anime: films and series are not ours.
                        if (screen === 'category' && !isAnimeCategory(params)) return;
                        return line(title, row.load, row.more);
                    }
                });
            });
            return true;
        }

        return {register: register};
    }

    window.LampaYani = window.LampaYani || {};
    // Releases of today, as cards, the ones already out included.
    function scheduleToday(payload, toCard, now) {
        var value = payload && payload.response !== undefined ? payload.response : payload;
        var day = new Date(now || Date.now());
        var start = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
        var end = start + 24 * 60 * 60 * 1000;
        return (Array.isArray(value) ? value : []).map(function (item) {
            var release = LampaYaniUiUtils.scheduleEntries(item, day.getTime()).filter(function (entry) {
                return entry.timestamp >= start && entry.timestamp < end;
            }).pop();
            if (!release) return null;
            var card = toCard(item);
            card.yani_release_at = release.timestamp;
            card.yani_release_episode = release.episode;
            return card;
        }).filter(function (card) { return card && card.yani_id; }).sort(function (a, b) {
            return a.yani_release_at - b.yani_release_at;
        });
    }

    window.LampaYani.MainRows = window.LampaYaniMainRows = {
        create: create,
        scheduleToday: scheduleToday
    };
}(window));
