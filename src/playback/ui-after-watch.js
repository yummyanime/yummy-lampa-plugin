(function (window) {
    'use strict';

    /*
     * One question after the last released episode is watched.
     *
     * A finished title without a rating asks for one; an ongoing title whose
     * dubbing the viewer is not subscribed to offers new-episode
     * notifications. The question waits until the player is closed, comes
     * once per title, only for a signed-in viewer, and can be turned off in
     * the settings.
     */

    var ASKED_KEY = 'yani_after_watch_asked';
    var ASKED_LIMIT = 500;
    var SETTING_KEY = 'yani_after_watch_prompts';

    function positive(value) {
        var number = Number(value);
        return isFinite(number) && number > 0 ? number : 0;
    }

    function isOngoing(card) {
        var status = card && card.yani_status;
        var alias = String(status && typeof status === 'object' ? status.alias || '' : status || '').toLowerCase();
        return alias === 'ongoing' || !alias && Number(status && status.value) === 1;
    }

    /**
     * What to ask after this episode, or '' for nothing: 'rate' for a
     * finished title without a rating, 'subscribe' for an ongoing one whose
     * dubbing has no subscription. Only the last released episode counts.
     */
    function questionFor(card, video, aired, finished) {
        if (!card || !card.yani_id || !video || !finished) return '';
        var number = positive(window.LampaYaniEpisode ? window.LampaYaniEpisode.number(window.LampaYaniEpisode.valueOf(video)) : video.number);
        if (!aired || !number || number < aired) return '';
        if (isOngoing(card)) {
            return positive(video.video_id || video.id) && !video.subscribed ? 'subscribe' : '';
        }
        return positive(card.yani_user_rating) ? '' : 'rate';
    }

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (key) { return key; };
        var api = deps.api || window.LampaYaniApi;
        var authorized = deps.authorized || function () { return Boolean(window.LampaYaniAuth && LampaYaniAuth.token()); };
        var showSelect = deps.showSelect || function (params) { if (window.Lampa && Lampa.Select) Lampa.Select.show(params); };
        var playerOpen = deps.playerOpen || function () {
            return Boolean(window.Lampa && Lampa.Player && Lampa.Player.opened && Lampa.Player.opened());
        };
        var pending = null;
        var listening = false;

        function storage() { return window.Lampa && Lampa.Storage; }

        function enabled() {
            var store = storage();
            if (!store || !store.get) return true;
            var value = store.get(SETTING_KEY, true);
            return value !== false && value !== 'false';
        }

        function askedBefore(id) {
            var store = storage();
            var asked = store && store.get ? store.get(ASKED_KEY, {}) : {};
            return Boolean(asked && typeof asked === 'object' && asked[String(id)]);
        }

        function rememberAsked(id) {
            var store = storage();
            if (!store || !store.set) return;
            var asked = store.get(ASKED_KEY, {});
            asked = asked && typeof asked === 'object' ? asked : {};
            asked[String(id)] = Date.now();
            var keys = Object.keys(asked).sort(function (a, b) { return asked[b] - asked[a]; });
            keys.slice(ASKED_LIMIT).forEach(function (key) { delete asked[key]; });
            store.set(ASKED_KEY, asked);
        }

        function askRating(card) {
            var items = [];
            for (var value = 10; value >= 1; value--) items.push({title: value + '/10', value: value});
            items.push({title: t('after_watch_later'), later: true});
            showSelect({
                title: t('after_watch_rate').replace('{title}', card.title || ''),
                items: items,
                onSelect: function (item) {
                    if (item.later || !api || !api.rate) return;
                    card.yani_user_rating = Number(item.value);
                    api.rate(card.yani_id, item.value).then(function () {
                        if (window.Lampa && Lampa.Noty) Lampa.Noty.show(t('saved'));
                    }).catch(function (error) {
                        card.yani_user_rating = null;
                        console.warn('[YummyAnime] Rating after watching failed', error);
                        if (window.Lampa && Lampa.Noty) Lampa.Noty.show(t('save_error'));
                    });
                }
            });
        }

        function askSubscription(card, video, dubbing) {
            showSelect({
                title: t('after_watch_subscribe').replace('{title}', card.title || ''),
                items: [
                    {title: t('after_watch_subscribe_yes').replace('{dubbing}', dubbing || ''), subscribe: true},
                    {title: t('after_watch_later')}
                ],
                onSelect: function (item) {
                    if (!item.subscribe || !api || !api.subscribeVideo) return;
                    api.subscribeVideo(video.video_id || video.id).then(function () {
                        video.subscribed = true;
                        if (window.Lampa && Lampa.Noty) Lampa.Noty.show(t('after_watch_subscribed'));
                    }).catch(function (error) {
                        console.warn('[YummyAnime] Subscription after watching failed', error);
                        if (window.Lampa && Lampa.Noty) Lampa.Noty.show(t('subscription_error'));
                    });
                }
            });
        }

        function showPending() {
            var question = pending;
            pending = null;
            if (!question) return;
            if (question.kind === 'rate') askRating(question.card);
            else askSubscription(question.card, question.video, question.dubbing);
        }

        // The question never covers the player: it waits for it to close.
        function whenPlayerClosed() {
            if (!playerOpen()) {
                setTimeout(showPending, 800);
                return;
            }
            if (listening || !window.Lampa || !Lampa.Player || !Lampa.Player.listener || !Lampa.Player.listener.follow) return;
            listening = true;
            Lampa.Player.listener.follow('destroy', function () {
                setTimeout(showPending, 800);
            });
        }

        // Called with every progress update; asks at most once per title.
        function episodeProgress(card, group, video, aired, finished) {
            if (!enabled() || !authorized()) return '';
            var kind = questionFor(card, video, aired, finished);
            if (!kind || askedBefore(card.yani_id)) return '';
            rememberAsked(card.yani_id);
            var data = window.LampaYaniUiUtils && LampaYaniUiUtils.videoData ? LampaYaniUiUtils.videoData(video) : {};
            pending = {kind: kind, card: card, video: video, dubbing: group && group.title || data.dubbing || ''};
            whenPlayerClosed();
            return kind;
        }

        return {
            episodeProgress: episodeProgress,
            showPending: showPending
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.AfterWatch = window.LampaYaniAfterWatch = {
        create: create,
        questionFor: questionFor,
        isOngoing: isOngoing,
        SETTING_KEY: SETTING_KEY
    };
}(window));
