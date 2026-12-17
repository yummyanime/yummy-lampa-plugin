(function (window) {
    'use strict';

    /*
     * One question after the last released episode is watched.
     *
     * A finished title without a rating asks for one; an ongoing title whose
     * dubbing the viewer is not subscribed to offers new-episode
     * notifications. Both come once per title and only for a signed-in viewer.
     * When the dubbing has run out but another one has a later episode, that
     * one is offered instead: once per episode, signed in or not. The question
     * waits until the player is closed and can be turned off in the settings.
     */

    var ASKED_KEY = 'yani_after_watch_asked';
    // Title id -> {number, at}: the episode after which another dubbing was last
    // offered. Kept apart so that the offer never uses up the one question above.
    var OFFERED_KEY = 'yani_after_watch_offered';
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
     * dubbing has no subscription, or 'alternative' when the next episode is
     * already available in another dubbing. Only the last released episode
     * counts for the rating and subscription cases.
     */
    function questionFor(card, video, aired, finished, alternative) {
        if (!card || !card.yani_id || !video || !finished) return '';
        if (alternative) return 'alternative';
        var number = positive(window.LampaYaniEpisode ? window.LampaYaniEpisode.number(window.LampaYaniEpisode.valueOf(video)) : video.number);
        if (!aired || !number || number < aired) return '';
        if (isOngoing(card)) {
            return positive(video.video_id || video.id) && !video.subscribed ? 'subscribe' : '';
        }
        return positive(card.yani_user_rating) ? '' : 'rate';
    }

    function episodeNumber(video) {
        var Episode = window.LampaYaniEpisode;
        var value = Episode && Episode.valueOf ? Episode.valueOf(video) : video && (video.number || video.episode || video.index);
        return Episode && Episode.number ? Episode.number(value) : Number(String(value || '').replace(',', '.'));
    }

    function teamName(value) {
        var name = String(value || '').split('·')[0].replace(/^[★▶]\s*/, '');
        return window.LampaYaniUiUtils.translationKey(name);
    }

    // Keep the current dubbing when it has a next episode. When it does not,
    // offer the very next episode from an already loaded alternative: never
    // one further on, which would skip an episode. The same team on another
    // player is preferred on Android. Elsewhere prefer the working player.
    // The caller
    // supplies these alternatives from the playback browser, so no extra API
    // request or source discovery happens after the player closes.
    function alternativeFor(group, video, context, sourceId) {
        var current = episodeNumber(video);
        var own = context && context.videos || [];
        if (!isFinite(current) || own.some(function (item) { return episodeNumber(item) > current && !item.yani_unavailable; })) return null;
        var team = teamName(group && group.title);
        var currentSource = sourceId && sourceId(group);
        var candidates = [];
        (context && context.alternatives || []).forEach(function (entry, order) {
            if (!entry || entry.unavailable || entry.group === group) return;
            var next = null;
            var count = 0;
            (entry.videos || []).forEach(function (item) {
                var number = episodeNumber(item);
                if (item.yani_unavailable || !isFinite(number)) return;
                count += 1;
                if (number > current && number <= current + 1 && (!next || number < next.number)) next = {video: item, number: number};
            });
            if (!next) return;
            var sameTeam = Boolean(team) && teamName(entry.group && entry.group.title || entry.title) === team;
            var sameSource = Boolean(currentSource && sourceId(entry.group) === currentSource);
            candidates.push({entry: entry, video: next.video, number: next.number, sameSource: sameSource, sameTeam: sameTeam, count: count, order: order});
        });
        candidates.sort(function (a, b) {
            return a.number - b.number || (b.sameSource - a.sameSource) || (b.sameTeam - a.sameTeam) || (b.count - a.count) || (a.order - b.order);
        });
        var best = candidates[0];
        return best ? {entry: best.entry, video: best.video, number: best.number} : null;
    }

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (key) { return key; };
        var api = deps.api || window.LampaYaniApi;
        var authorized = deps.authorized || function () { return Boolean(window.LampaYaniAuth && LampaYaniAuth.token()); };
        var showSelect = deps.showSelect || function (params) { if (window.Lampa && Lampa.Select) Lampa.Select.show(window.LampaYaniUiUtils && LampaYaniUiUtils.safeSelectParams ? LampaYaniUiUtils.safeSelectParams(params) : params); };
        var playerOpen = deps.playerOpen || function () {
            return Boolean(window.Lampa && Lampa.Player && Lampa.Player.opened && Lampa.Player.opened());
        };
        var embeddedOpen = deps.embeddedOpen || function () { return false; };
        var pending = null;
        var listening = false;

        function storage() { return window.Lampa && Lampa.Storage; }

        function notify(key) {
            if (window.Lampa && Lampa.Noty) Lampa.Noty.show(t(key));
        }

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

        function offeredBefore(id, number) {
            var store = storage();
            var offered = store && store.get ? store.get(OFFERED_KEY, {}) : {};
            var last = offered && typeof offered === 'object' && offered[String(id)];
            return Boolean(last && Number(last.number) === number);
        }

        function rememberOffered(id, number) {
            var store = storage();
            if (!store || !store.set) return;
            var offered = store.get(OFFERED_KEY, {});
            offered = offered && typeof offered === 'object' ? offered : {};
            offered[String(id)] = {number: number, at: Date.now()};
            var keys = Object.keys(offered).sort(function (a, b) { return offered[b].at - offered[a].at; });
            keys.slice(ASKED_LIMIT).forEach(function (key) { delete offered[key]; });
            store.set(OFFERED_KEY, offered);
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
                        notify('saved');
                    }).catch(function (error) {
                        card.yani_user_rating = null;
                        console.warn('[YummyAnime] Rating after watching failed', error);
                        notify('save_error');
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
                        notify('after_watch_subscribed');
                    }).catch(function (error) {
                        console.warn('[YummyAnime] Subscription after watching failed', error);
                        notify('subscription_error');
                    });
                }
            });
        }

        function askAlternative(card, video, dubbing, alternative) {
            var alternativeTitle = alternative && alternative.entry && alternative.entry.title || '';
            // Subscribing needs an account and a YummyAnime video; episodes of
            // the extra sources have no video id.
            var canSubscribe = Boolean(authorized() && video && !video.subscribed && positive(video.video_id || video.id));
            var items = [
                {
                    title: t('after_watch_alternative_watch').replace('{dubbing}', alternativeTitle),
                    watch: true
                },
                canSubscribe
                    ? {title: t('after_watch_alternative_wait_subscribe').replace('{dubbing}', dubbing || ''), subscribe: true}
                    : {title: t('after_watch_alternative_wait').replace('{dubbing}', dubbing || ''), later: true},
                {title: t('after_watch_later'), later: true}
            ];
            showSelect({
                title: t('after_watch_alternative').replace('{dubbing}', dubbing || '').replace('{alternative}', alternativeTitle),
                items: items,
                onSelect: function (item) {
                    if (item.watch && alternative && alternative.entry && alternative.entry.launch) {
                        alternative.entry.launch(alternative.video);
                        return;
                    }
                    if (!item.subscribe || !api || !api.subscribeVideo) return;
                    api.subscribeVideo(video.video_id || video.id).then(function () {
                        video.subscribed = true;
                        notify('after_watch_subscribed');
                    }).catch(function (error) {
                        console.warn('[YummyAnime] Subscription after waiting choice failed', error);
                        notify('subscription_error');
                    });
                }
            });
        }

        function showPending() {
            var question = pending;
            pending = null;
            if (!question) return;
            if (question.kind === 'rate') askRating(question.card);
            else if (question.kind === 'alternative') askAlternative(question.card, question.video, question.dubbing, question.alternative);
            else askSubscription(question.card, question.video, question.dubbing);
        }

        // The question never covers the player: it waits for it to close.
        function whenPlayerClosed() {
            // The embedded player announces nothing when it closes.
            if (embeddedOpen()) {
                setTimeout(whenPlayerClosed, 1000);
                return;
            }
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

        // Called with every progress update, so each question is remembered as
        // soon as it is queued.
        function episodeProgress(card, group, video, aired, finished, context) {
            if (!enabled()) return '';
            var preferSource = deps.isAndroidPlatform && !deps.isAndroidPlatform();
            var alternative = alternativeFor(group, video, context, preferSource ? deps.sourceId : null);
            var kind = questionFor(card, video, aired, finished, alternative);
            if (!kind) return '';
            if (kind === 'alternative') {
                var number = episodeNumber(video);
                if (offeredBefore(card.yani_id, number)) return '';
                rememberOffered(card.yani_id, number);
            } else {
                if (!authorized() || askedBefore(card.yani_id)) return '';
                rememberAsked(card.yani_id);
            }
            var data = window.LampaYaniUiUtils && LampaYaniUiUtils.videoData ? LampaYaniUiUtils.videoData(video) : {};
            pending = {kind: kind, card: card, video: video, dubbing: group && group.title || data.dubbing || '', alternative: alternative};
            whenPlayerClosed();
            return kind;
        }

        return {
            episodeProgress: episodeProgress,
            showPending: showPending,
            alternativeFor: alternativeFor
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.AfterWatch = window.LampaYaniAfterWatch = {
        create: create,
        questionFor: questionFor,
        alternativeFor: alternativeFor,
        isOngoing: isOngoing,
        SETTING_KEY: SETTING_KEY
    };
}(window));
