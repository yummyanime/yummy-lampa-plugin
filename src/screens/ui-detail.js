(function (window) {
    'use strict';

    // A subscription belongs to one dubbing on one player: every record of
    // `/anime/{id}/videos` is an episode of a dubbing on a player, and the
    // server marks each record the signed-in viewer is subscribed to with
    // `subscribed`. The state therefore comes from the server and never from
    // this device, so a subscription made on the site or another device shows.
    function subscriptionPlayerKey(data) {
        var playerId = Number(data.player_id);
        if (playerId > 0) return 'id:' + playerId;
        return 'name:' + String(data.player || '').trim().replace(/^(?:плеер|player)\s+/i, '').toLowerCase();
    }

    function subscriptionGroups(videos) {
        var groups = {};
        var order = [];
        (Array.isArray(videos) ? videos : []).forEach(function (video) {
            var id = Number(video && (video.video_id || video.id));
            var data = video && video.data || {};
            var dubbing = String(data.dubbing || '').trim();
            if (!(id > 0) || !dubbing) return;
            var key = subscriptionPlayerKey(data) + '|' + dubbing.toLowerCase();
            if (!groups[key]) {
                groups[key] = {dubbing: dubbing, player: String(data.player || '').trim(), videos: [], views: 0};
                order.push(key);
            }
            groups[key].videos.push(video);
            groups[key].views += Number(video.views || 0);
        });
        return order.map(function (key) {
            var group = groups[key];
            var latest = group.videos.slice().sort(function (a, b) {
                var episodes = (parseFloat(b.number) || 0) - (parseFloat(a.number) || 0);
                return episodes || Number(b.video_id || b.id) - Number(a.video_id || a.id);
            })[0];
            // Unsubscribing goes through the record the server itself marks.
            var marked = group.videos.filter(function (video) {
                return video.subscribed === true || video.subscribed === 1 || video.subscribed === '1';
            })[0];
            return {
                dubbing: group.dubbing,
                player: group.player,
                episodes: group.videos.length,
                views: group.views,
                subscribed: Boolean(marked),
                videoId: String((marked || latest).video_id || (marked || latest).id)
            };
        }).sort(function (a, b) {
            return b.views - a.views || a.player.localeCompare(b.player);
        });
    }

    // The button opens the list of dubbings rather than switching one thing,
    // so it names the feature and says how many dubbings are on instead of
    // offering a subscribe or unsubscribe it would not perform.
    function syncSubscriptionButton(button, groups, t) {
        var active = groups.filter(function (group) { return group.subscribed; }).length;
        button.text(t('episode_notifications') + (active ? ' · ' + active : ''));
    }

    function toggleEpisodeSubscription(card, button, deps) {
        var t = deps.t;
        if (!LampaYaniAuth.token()) return Lampa.Noty.show(t('login_required'));
        if (!card || !card.yani_id) return;

        function fail(error) {
            console.error('[YummyAnime] Subscription failed', error);
            Lampa.Noty.show(t('subscription_error'));
        }

        function toggle(group) {
            var action = group.subscribed
                ? LampaYaniApi.unsubscribeVideo(group.videoId)
                : LampaYaniApi.subscribeVideo(group.videoId);
            return action.then(function () {
                group.subscribed = !group.subscribed;
            });
        }

        // One request at a time: subscribing to every dubbing of a long title
        // must not fire a burst of requests at the server.
        function toggleAll(targets) {
            return targets.reduce(function (chain, group) {
                return chain.then(function () { return toggle(group); });
            }, Promise.resolve());
        }

        function loading(on) {
            if (!Lampa.Loading) return;
            if (on && Lampa.Loading.start) Lampa.Loading.start();
            if (!on && Lampa.Loading.stop) Lampa.Loading.stop();
        }

        // The list stays the place where subscriptions are managed: after a
        // change it opens again with the marks updated and the focus on the
        // same row, so several dubbings can be switched in one visit. Back
        // closes it.
        function showList(groups, focus) {
            var items = [];
            if (groups.some(function (group) { return !group.subscribed; })) {
                items.push({title: t('subscribe_all_dubbings'), action: 'subscribe-all', selected: focus === 'subscribe-all'});
            }
            if (groups.some(function (group) { return group.subscribed; })) {
                items.push({title: t('unsubscribe_all_dubbings'), action: 'unsubscribe-all', selected: focus === 'unsubscribe-all'});
            }
            groups.forEach(function (group, index) {
                items.push({
                    title: (group.subscribed ? '✓ ' : '') + group.dubbing,
                    subtitle: [group.player, group.episodes + ' ' + t('episodes_short')].filter(Boolean).join(' · '),
                    group: group,
                    selected: focus === index
                });
            });
            deps.showSelect({
                title: t('subscriptions'),
                items: items,
                onSelect: function (item) {
                    var subscribing = item.action === 'subscribe-all' || item.group && !item.group.subscribed;
                    var targets = item.action === 'subscribe-all'
                        ? groups.filter(function (group) { return !group.subscribed; })
                        : item.action === 'unsubscribe-all'
                            ? groups.filter(function (group) { return group.subscribed; })
                            : [item.group];
                    loading(true);
                    toggleAll(targets).then(function () {
                        Lampa.Noty.show(subscribing ? t('subscription_added') : t('subscription_removed'));
                    }, fail).then(function () {
                        loading(false);
                        syncSubscriptionButton(button, groups, t);
                        showList(groups, item.action || groups.indexOf(item.group));
                    });
                }
            });
        }

        // The cached list may predate a change made elsewhere, so the choice
        // is always made on a fresh one.
        Promise.resolve(deps.loadVideos({forceRefresh: true})).then(function (videos) {
            var groups = subscriptionGroups(videos);
            if (!groups.length) throw new Error('No subscribable videos');
            syncSubscriptionButton(button, groups, t);
            if (groups.length > 1 && deps.showSelect) return showList(groups);
            var single = groups[0];
            return toggle(single).then(function () {
                syncSubscriptionButton(button, groups, t);
                Lampa.Noty.show(single.subscribed ? t('subscription_added') : t('subscription_removed'));
            });
        }).catch(fail);
    }

    function keepHorizontalFocusVisible(container, element) {
        var viewport = container && container[0];
        var target = element && element[0];
        if (!viewport || !target) return;
        var padding = Math.max(8, Math.round(viewport.clientWidth * 0.035));
        var viewportRect = viewport.getBoundingClientRect();
        var targetRect = target.getBoundingClientRect();
        var leftEdge = viewportRect.left + padding;
        var rightEdge = viewportRect.right - padding;
        if (targetRect.left < leftEdge) {
            viewport.scrollLeft = Math.max(0, viewport.scrollLeft - (leftEdge - targetRect.left));
        } else if (targetRect.right > rightEdge) {
            viewport.scrollLeft += targetRect.right - rightEdge;
        }
    }

    function createViewingOrder(data, deps, extras) {
        var t = deps.t;
        var toCard = deps.toCard;
        var openYummyDetail = deps.openYummyDetail;
        var mediaTypeLabels = deps.mediaTypeLabels;
        var listIcon = extras && extras.listIcon ? extras.listIcon : function () { return ''; };
        var entries = data.yani_viewing_order;
        var listKeys = {0: 'watching', 1: 'planned', 2: 'completed', 3: 'dropped', 5: 'postponed'};
        var listIcons = {0: 'eye', 1: 'cloud', 2: 'flag', 3: 'eye-off', 5: 'hourglass'};
        var extraTypes = {ova: true, ona: true, special: true};
        var section = $('<div class="yani-detail__order"></div>');
        var list = $('<div class="yani-detail__order-list"></div>');
        var rows = [];

        // Lampa can dispatch hover:enter and click for the same mouse press.
        // Pair them per control, keeping consecutive remote presses independent.
        function bindOrderAction(control, events, action) {
            var previous = '', at = 0;
            control.on(events, function (event) {
                var now = Date.now();
                if (previous && previous !== event.type && now - at < 250) {
                    previous = '';
                    return;
                }
                previous = event.type;
                at = now;
                action();
            });
        }

        function isExtra(entry) {
            return Boolean(entry.type && extraTypes[String(entry.type.alias || '').toLowerCase()]);
        }

        function listMarks(entry) {
            var state = entry.user && entry.user.list || {};
            var marks = $('<span class="yani-detail__order-marks"></span>');
            var listId = state.list;
            if (listId !== null && listId !== undefined && listIcons[Number(listId)]) {
                var key = listKeys[Number(listId)];
                marks.append($('<span class="yani-detail__order-mark"></span>')
                    .attr({title: t(key), 'aria-label': t(key)})
                    .html(listIcon(listIcons[Number(listId)])));
            }
            if (state.is_fav) {
                marks.append($('<span class="yani-detail__order-mark yani-detail__order-mark--favorite"></span>')
                    .attr({title: t('favorite'), 'aria-label': t('favorite')})
                    .html(listIcon('heart')));
            }
            // A title that is not out yet gets a dot next to its empty rating.
            var status = entry.anime_status || {};
            if (String(status.alias || '').toLowerCase() === 'announcement') {
                marks.append($('<span class="yani-detail__order-dot"></span>').attr({title: status.title || '', 'aria-label': status.title || ''}));
            }
            return marks.children().length ? marks : $();
        }

        entries.forEach(function (entry, index) {
            var related = toCard(entry);
            var relation = entry.data && (entry.data.text || entry.data.title) || '';
            var type = mediaTypeLabels && entry.type ? mediaTypeLabels(entry.type) : null;
            var meta = [type && type.short, relation, related.release_date].filter(Boolean).join(', ');
            var row = $('<div class="yani-detail__order-item selector"></div>');
            // The page's own title is marked, as the site does.
            if (Number(entry.anime_id) === Number(data.yani_id)) row.addClass('yani-detail__order-item--current');
            row.append($('<span class="yani-detail__order-index"></span>').text((index + 1) + '.'));
            row.append($('<span class="yani-detail__order-name"></span>').text(related.title));
            if (meta) row.append($('<span class="yani-detail__order-meta"></span>').text('— ' + meta));
            row.append(listMarks(entry));
            appendYummyRating(row, related, 'yani-detail__order-rating');
            row.on('hover:focus', function () { row.addClass('focus'); });
            row.on('hover:blur', function () { row.removeClass('focus'); });
            // Viewing-order entries already contain YummyAnime identifiers.
            // Open them directly without a misleading native-Lampa fallback.
            bindOrderAction(row, 'hover:enter click.yaniOrder', function () { openYummyDetail(related, false); });
            rows.push({row: row, extra: isExtra(entry)});
            list.append(row);
        });

        // Header as on the site: how many titles there are, and a switch that
        // hides OVA, ONA and specials.
        var head = $('<div class="yani-detail__order-head"></div>');
        head.append($('<span class="yani-detail__order-total"></span>').text(t('order_total').replace('{count}', entries.length)));
        if (rows.some(function (item) { return item.extra; })) {
            var hidden = window.Lampa && Lampa.Storage && Lampa.Storage.get('yani_order_hide_extras', 'false') === 'true';
            var toggle = $('<div class="yani-detail__order-switch selector" role="switch"></div>')
                .append($('<span class="yani-detail__order-switch-label"></span>').text(t('order_hide_extras')))
                .append('<span class="yani-detail__order-switch-track"><i></i></span>');
            var apply = function () {
                rows.forEach(function (item) { item.row.toggleClass('yani-detail__order-item--hidden', hidden && item.extra); });
                toggle.toggleClass('active', hidden).attr('aria-checked', hidden ? 'true' : 'false');
            };
            bindOrderAction(toggle, 'hover:enter click.yaniOrderSwitch', function () {
                hidden = !hidden;
                if (window.Lampa && Lampa.Storage) Lampa.Storage.set('yani_order_hide_extras', hidden ? 'true' : 'false');
                apply();
            });
            toggle.on('hover:focus', function () { toggle.addClass('focus'); });
            toggle.on('hover:blur', function () { toggle.removeClass('focus'); });
            apply();
            head.append(toggle);
        }
        // As on the site: a bar under the synopsis that opens the list.
        // The list is taken out of the page while closed, so the remote
        // cannot focus rows that are not shown.
        var body = $('<div class="yani-detail__order-body"></div>').append(head, list);
        var open = window.Lampa && Lampa.Storage && Lampa.Storage.get('yani_order_open', 'false') === 'true';
        var bar = $('<div class="yani-detail__order-toggle selector" role="button"></div>')
            .append('<svg class="yani-detail__order-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>')
            .append($('<span></span>').text(t('viewing_order')));
        function paint() {
            bar.toggleClass('active', open).attr('aria-expanded', open ? 'true' : 'false');
            if (open) {
                section.append(body);
                if (extras && extras.bind) extras.bind(body);
            } else body.detach();
        }
        bindOrderAction(bar, 'hover:enter click.yaniOrderToggle', function () {
            open = !open;
            if (window.Lampa && Lampa.Storage) Lampa.Storage.set('yani_order_open', open ? 'true' : 'false');
            paint();
            if (extras && extras.refresh) extras.refresh(bar[0]);
        });
        bar.on('hover:focus', function () { bar.addClass('focus'); });
        bar.on('hover:blur', function () { bar.removeClass('focus'); });
        section.append(bar);
        paint();
        return section;
    }

    // The community rating as a coloured pill with two decimals, like the site.
    // A title that has no rating yet gets a dash when it is only announced.
    function appendYummyRating(host, card, className) {
        var value = window.LampaYaniUiUtils && typeof LampaYaniUiUtils.yummyRatingValue === 'function'
            ? LampaYaniUiUtils.yummyRatingValue(card)
            : 0;
        if (!host) return;
        if (!(value > 0)) {
            if (host.find('.yani-detail__order-dot').length) {
                host.append($('<span class="yani-rating-ya yani-detail__order-rating yani-detail__order-rating--none"></span>').text('—'));
            }
            return;
        }
        var text = value.toFixed(2);
        host.append($('<span class="yani-rating-ya ' + (className || '') + '"></span>')
            .addClass(window.LampaYaniUiUtils && LampaYaniUiUtils.ratingColorTier && LampaYaniUiUtils.ratingColorTier(value) ? 'yani-rating--' + LampaYaniUiUtils.ratingColorTier(value) : '')
            .attr({title: 'YummyAnime ' + text, 'aria-label': 'YummyAnime ' + text})
            .text(text));
    }

    function loadDetailRecommendations(data, container, bindFocus, appendNavigation, deps) {
        var t = deps.t;
        var toCard = deps.toCard;
        var openYummyDetail = deps.openYummyDetail;
        var section = $('<div class="yani-detail__extra yani-detail__recommendations"><div class="yani-detail__extra-title"></div></div>');
        $('.yani-detail__extra-title', section).text(t('recommendations'));
        var list = $('<div class="yani-detail__recommendations-list"></div>');
        section.append(list);
        container.append(section);
        LampaYaniApi.recommendations(data.yani_id).then(function (payload) {
            var items = LampaYaniApi.normalize(payload).slice(0, 12);
            if (!items.length) return section.remove();
            items.forEach(function (item) {
                var card = toCard(item);
                var row = $('<div class="yani-detail__recommendation selector"></div>')
                    .attr('data-yani-focus-key', 'recommendation:' + String(card.yani_id || card.id || card.title || ''));
                var recommendationPoster = $('<img class="yani-detail__recommendation-poster" alt="">').attr('src', card.poster || '');
                LampaYaniMedia.bindPosterFallback(recommendationPoster, card);
                row.append(recommendationPoster);
                row.append($('<div class="yani-detail__recommendation-title"></div>').text(card.title));
                if (card.release_date) row.append($('<div class="yani-detail__recommendation-year"></div>').text(card.release_date));
                row.on('hover:focus', function () {
                    row.addClass('focus');
                    keepHorizontalFocusVisible(list, row);
                });
                row.on('hover:blur', function () { row.removeClass('focus'); });
                // Recommendations already originate from YummyAnime. Do not
                // show a misleading Lampa-card fallback message before their
                // direct YummyAnime detail page opens.
                row.on('hover:enter click.yaniRecommendation', function () { openYummyDetail(card, false); });
                list.append(row);
                if (bindFocus) bindFocus(row);
                if (appendNavigation) appendNavigation(row);
            });
        }).catch(function () { section.remove(); });
    }

    function loadDetailCollections(data, container, bindFocus, deps) {
        var t = deps.t;
        var toCard = deps.toCard;
        var openYummyDetail = deps.openYummyDetail;
        var showYummySelect = deps.showYummySelect;
        var cleanCommentText = deps.cleanCommentText;
        var section = $('<div class="yani-detail__extra yani-detail__collections"><div class="yani-detail__extra-title"></div></div>');
        section.find('.yani-detail__extra-title').text(t('collections'));
        var list = $('<div class="yani-detail__collections-list"></div>');
        section.append(list);
        container.append(section);
        LampaYaniApi.collections(data.yani_id, 10, 0).then(function (payload) {
            var response = payload && payload.response ? payload.response : payload;
            var items = Array.isArray(response) ? response : response && (response.items || response.data || response.collections) || [];
            if (!items.length) return section.remove();
            items.forEach(function (collection) {
                var row = $('<div class="yani-detail__collection selector"></div>');
                row.append($('<div class="yani-detail__collection-title"></div>').text(collection.title || collection.name || t('collection')));
                if (collection.description) row.append($('<div class="yani-detail__collection-description"></div>').text(cleanCommentText(collection.description)));
                var animes = Array.isArray(collection.animes) ? collection.animes : [];
                if (animes.length) row.append($('<div class="yani-detail__collection-count"></div>').text(animes.length + ' ' + t('anime_count')));
                row.on('hover:focus', function () { row.addClass('focus'); });
                row.on('hover:blur', function () { row.removeClass('focus'); });
                row.on('hover:enter click.yaniCollection', function () {
                    if (!animes.length) return;
                    showYummySelect({title: collection.title || t('collection'), items: animes.map(function (item) {
                        var card = toCard(item);
                        return {title: card.title, card: card};
                    }), onSelect: function (item) { openYummyDetail(item.card, true); }});
                });
                list.append(row);
                if (bindFocus) bindFocus(row);
            });
        }).catch(function () { section.remove(); });
    }

    function create(object, deps) {
        var t = deps.t;
        var locale = deps.locale;
        var getYummyId = deps.getYummyId;
        var toCard = deps.toCard;
        var getPlayback = deps.getPlayback;
        var mediaTypeLabels = deps.mediaTypeLabels;
        var cardMediaMotionAllowed = deps.cardMediaMotionAllowed;
        var createDetailRatings = deps.createDetailRatings;
        var detailGenres = deps.detailGenres;
        var genreTitle = deps.genreTitle;
        var genreValue = deps.genreValue;
        var openGenreCatalog = deps.openGenreCatalog;
        var openSubjectCatalog = deps.openSubjectCatalog;
        var beginPlaybackNavigation = deps.beginPlaybackNavigation;
        var openVideos = deps.openVideos;
        var openTrailers = deps.openTrailers;
        var lampaIcon = deps.lampaIcon;
        var openStandardLampaCard = deps.openStandardLampaCard;
        var addCardListBadge = deps.addCardListBadge;
        var syncCardOverlayLayout = deps.syncCardOverlayLayout;
        var hasYummyList = deps.hasYummyList;
        var showYummySelect = deps.showYummySelect;
        var openYummyDetail = deps.openYummyDetail;
        var commentItem = deps.commentItem;
        var voteComment = deps.voteComment;
        var restoreTransientInteraction = deps.restoreTransientInteraction || function () {};
        var revealCommentSpoiler = deps.revealCommentSpoiler || function () { return false; };
        var commentReplies = deps.commentReplies;
        var commentsMenu = deps.commentsMenu;
        var transientNavigationSnapshot = deps.transientNavigationSnapshot;
        var movePageDown = deps.movePageDown;
        var goBack = deps.goBack;

        var comp = {};
        var detailComponent = comp;
        object = object || {};
        var restoredActivity = !object.card || typeof object.card !== 'object' || !getYummyId(object.card);
        var data = object.card || object.object || object.data || {};
        var routeId = LampaYaniUiUtils.detailRouteId(object);
        if (routeId && !getYummyId(data)) data = Object.assign({}, data, {yani_id: routeId});
        if (!data.title && object.title) data.title = object.title;
        var html = $('<div class="yani-detail"></div>');
        var scroll = new Lampa.Scroll({mask: true, over: true, step: 250});
        scroll.minus();
        var button;
        var titleFocus;
        var destroyed = false;
        var refreshDetailWatchState = function () {};
        var refreshContinueButton = function () {};

        // Where "Continue" leads from this device's watch history: the episode
        // that was left unfinished, at its saved position, or the next one once
        // that is released. Nothing when the newest released episode is
        // watched - there is nothing to continue yet.
        function continueTarget(cardData) {
            var playback = getPlayback(cardData.yani_id) || {};
            var number = Number(playback.number || 0);
            if (!(number > 0)) return null;
            var time = Number(playback.time || 0);
            var duration = Number(playback.duration || 0);
            if (time > 0 && duration > 0 && !LampaYaniUiUtils.isEpisodeFinished(time, duration, playback)) {
                return {
                    label: t('continue_short') + ' · ' + t('episode') + ' ' + number + ' · ' + Math.round(time / duration * 100) + '%',
                    resume: playback
                };
            }
            var episodes = cardData.yani_episodes || {};
            var aired = Number(episodes.aired || 0);
            var next = number + 1;
            if (!(time > 0) || !aired || next > aired) return null;
            return {
                label: t('continue_short') + ' · ' + t('episode') + ' ' + next,
                resume: {
                    number: String(next),
                    player: playback.player || '',
                    voice: playback.voice || '',
                    video_id: '',
                    time: 0,
                    duration: 0,
                    resume_next: true
                }
            };
        }
        var videosAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var posterViewer = null;
        var posterExpanded = false;
        var remoteListShortcutHandler = null;
        var listBridgeReturn = null;
        var detailFocus = LampaYaniNavigation.createScope({
            id: 'detail:' + String(routeId || getYummyId(data) || object.url || 'unknown'),
            root: function () { return html; },
            collection: function () { return scroll.render(); },
            scroll: scroll,
            selector: '.selector',
            fallback: function () {
                return (titleFocus && (titleFocus[0] || titleFocus)) ||
                    (button && (button[0] || button)) ||
                    html.find('.yani-detail__title.selector, .selector').first()[0] ||
                    null;
            }
        });

        function detailControllerIsActive() {
            if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.own === 'function' && !Lampa.Activity.own(detailComponent)) return false;
            if (!Lampa.Controller || !Lampa.Controller.enabled) return true;
            var enabled = Lampa.Controller.enabled();
            if (!enabled) return true;
            if (typeof enabled === 'string') return enabled === 'content';
            var active = enabled.controller || enabled;
            var name = String(enabled.name || active.name || '');
            if (name && name !== 'content') return false;
            if (active.yaniDetailOwner && active.yaniDetailOwner !== detailComponent) return false;
            if (active.link && active.link !== detailComponent) return false;
            return true;
        }

        function appendDetailNavigation(container) {
            if (destroyed || !container || !Lampa.Controller || !Lampa.Controller.enabled || !Lampa.Controller.collectionAppend) return;
            if (!detailControllerIsActive()) return;
            var targets = container.hasClass && container.hasClass('selector')
                ? container.add(container.find('.selector'))
                : container.find('.selector');
            if (targets.length) Lampa.Controller.collectionAppend(targets);
        }

        detailFocus.bind(html);
        $(document).on('yani:watch-progress.yaniDetail', function (event, card) {
            if (destroyed) return;
            if (!card || String(card.yani_id) !== String(data.yani_id)) return;
            refreshDetailWatchState();
            refreshContinueButton();
        });

        function closePosterViewer() {
            if (!posterExpanded) return false;
            posterExpanded = false;
            if (posterViewer) posterViewer.remove();
            posterViewer = null;
            $('body').removeClass('yani-poster-viewer-open');
            html.find('.yani-detail__poster').attr('aria-expanded', 'false');
            return true;
        }

        function togglePosterViewer(poster, cardData) {
            if (closePosterViewer()) return;
            var source = cardData.yani_poster_full || poster.attr('src') || cardData.img || cardData.poster || '';
            if (!source) return;
            posterExpanded = true;
            poster.attr('aria-expanded', 'true');
            posterViewer = $('<div class="yani-poster-viewer" role="dialog" aria-modal="true"></div>');
            posterViewer.append($('<img class="yani-poster-viewer__image" alt="">')
                .attr('src', source)
                .attr('alt', cardData.title || 'YummyAnime'));
            posterViewer.on('click.yaniPosterViewer', function (event) {
                if (event) {
                    event.preventDefault();
                    event.stopPropagation();
                }
                closePosterViewer();
            });
            $('body').addClass('yani-poster-viewer-open').append(posterViewer);
        }

        function loadDetailVideos() {
            var onCached = arguments[0];
            var request = arguments[1] || {};
            var load = deps.loadVideos || function (id, options) {
                return LampaYaniApi.videos(id, options).then(function (payload) {
                    var videos = payload && payload.response ? payload.response : payload;
                    return Object.prototype.toString.call(videos) === '[object Array]' ? videos : [];
                });
            };
            var options = {
                signal: videosAbort && videosAbort.signal,
                onCached: typeof onCached === 'function' ? function (videos) {
                    // A saved snapshot is display-only: importing its old watch
                    // fields could overwrite progress recorded after the cache.
                    onCached(videos);
                } : null
            };
            if (request.forceRefresh) options.forceRefresh = true;
            return load(data.yani_id, options).then(function (videos) {
                if (deps.importVideosProgress && !(videos && videos._yaniStaleDisplay)) {
                    deps.importVideosProgress(data, videos);
                }
                return videos;
            });
        }

        comp.create = function () {
            var self = this;
            var settled = false;
            var timeoutId;
            this.activity.loader(true);

            function finish(card) {
                if (settled) return;
                settled = true;
                if (timeoutId) clearTimeout(timeoutId);
                try {
                    renderDetail(card);
                } catch (error) {
                    console.error('[YummyAnime Detail render]', error);
                    html.empty().append($('<div class="yani-detail__error selector"></div>').text(t('detail_load_error')));
                } finally {
                    self.activity.loader(false);
                    self.activity.toggle();
                }
            }

            function canRenderSnapshot(card) {
                return Boolean(card && (card.img || card.poster || card.overview ||
                    card.yani_titles && card.yani_titles.length || card.yani_ratings && card.yani_ratings.length));
            }

            function fail(error) {
                if (settled) return;
                settled = true;
                if (timeoutId) clearTimeout(timeoutId);
                if (error) console.error('[YummyAnime Detail restore]', error);
                self.activity.loader(false);

                // Plugin cache resets can restore the route but discard its
                // transient card object. If the route can no longer be
                // hydrated, replace the broken activity with YummyAnime Home
                // instead of leaving an unusable partial title page onscreen.
                if (restoredActivity && Lampa.Activity && Lampa.Activity.replace) {
                    setTimeout(function () {
                        Lampa.Activity.replace({url: 'yani', title: 'YummyAnime', component: 'yani_home'});
                    }, 0);
                    return;
                }
                html.empty();
                button = $('<div class="yani-detail__error selector"></div>').text(t('detail_load_error'));
                bindDetailButtonFocus(button);
                html.append(button);
                scroll.append(html);
                self.activity.toggle();
            }

            timeoutId = setTimeout(function () {
                console.error('[YummyAnime Detail] timeout');
                if (canRenderSnapshot(data)) finish(data);
                else fail(new Error('Detail restore timed out'));
            }, 20000);

            if (routeId || data.yani_id) {
                var detailId = routeId || data.yani_id;
                data.yani_id = detailId;
                LampaYaniApi.detail(detailId).then(function (payload) {
                    var item = payload && payload.response ? payload.response : payload;
                    var detailed = item ? toCard(item) : data;
                    if (!detailed.yani_id) detailed.yani_id = detailId;
                    detailed.yani_schedule = data.yani_schedule;
                    finish(detailed);
                }).catch(function (error) {
                    console.error('[YummyAnime]', error);
                    if (canRenderSnapshot(data)) finish(data);
                    else fail(error);
                });
            } else {
                if (canRenderSnapshot(data)) finish(data);
                else fail(new Error('YummyAnime detail id is missing'));
            }
        };

        // Changes made to this title on another device (the website, the
        // phone app) come over YummyAnime's live connection; the title is
        // then read again and the viewer's list, favourite and rating follow.
        var stopLiveUpdates = null;
        var liveUpdateTimer = 0;
        var LIVE_UPDATE_DELAY = 1500;

        function watchLiveUpdates() {
            if (stopLiveUpdates) stopLiveUpdates();
            stopLiveUpdates = null;
            if (!window.LampaYaniRealtime || !LampaYaniRealtime.watch || !data || !data.yani_id) return;
            stopLiveUpdates = LampaYaniRealtime.watch('anime', data.yani_id, function () {
                if (destroyed) return;
                // Several fields change in one burst; read the title once.
                if (liveUpdateTimer) clearTimeout(liveUpdateTimer);
                liveUpdateTimer = setTimeout(applyLiveUpdate, LIVE_UPDATE_DELAY);
            });
        }

        function applyLiveUpdate() {
            liveUpdateTimer = 0;
            var current = data;
            if (destroyed || !current || !current.yani_id) return;
            LampaYaniApi.detail(current.yani_id).then(function (payload) {
                if (destroyed || data !== current) return;
                var item = payload && payload.response ? payload.response : payload;
                if (!item) return;
                var fresh = toCard(item);
                var changed = false;
                ['yani_list_id', 'yani_is_favorite', 'yani_user_rating'].forEach(function (key) {
                    var before = current[key] === undefined ? null : current[key];
                    var after = fresh[key] === undefined ? null : fresh[key];
                    if (before === after) return;
                    current[key] = after;
                    changed = true;
                });
                if (!changed) return;
                var panel = html.find('.yani-detail__list-panel');
                if (panel.length) updateDetailListPanel(panel, current);
                html.find('.yani-detail__rating-action').trigger('yani:refresh');
                Lampa.Noty.show(t('live_title_updated'));
            }).catch(function (error) {
                console.warn('[YummyAnime Live update]', error);
            });
        }

        function renderDetail(cardData) {
            data = cardData;
            watchLiveUpdates();
            var malId = data.yani_remote_ids && (data.yani_remote_ids.myanimelist_id || data.yani_remote_ids.mal_id);
            if (malId) LampaYaniApi.episodeInfo(malId).catch(function () {});
            var poster = $('<img class="yani-detail__poster selector" role="button" aria-expanded="false">')
                .attr('src', data.img || data.poster || '')
                .attr('alt', data.title || 'YummyAnime');
            LampaYaniMedia.bindPosterFallback(poster, data);
            poster.on('hover:enter.yaniPoster click.yaniPoster', function (event) {
                if (event) {
                    event.preventDefault();
                    event.stopPropagation();
                }
                togglePosterViewer(poster, data);
            });
            bindDetailButtonFocus(poster);
            var posterColumn = $('<div class="yani-detail__poster-column"></div>');
            var listPanel = createDetailListPanel(data);
            var listDock = $('<div class="yani-detail__list-dock"></div>')
                .attr('aria-label', t('user_lists'))
                .append($('<div class="yani-detail__list-dock-title"></div>').text(t('user_lists')))
                .append(listPanel);
            posterColumn.append(poster, listDock);
            var info = $('<div class="yani-detail__info"></div>');
            // The title is deliberately a selector and the default landing
            // focus, so the page opens on the name and Up from actions returns
            // the viewport to the beginning of the detail card.
            titleFocus = $('<div class="yani-detail__title selector"></div>').text(data.title || 'YummyAnime');
            bindDetailButtonFocus(titleFocus);
            // One block, as on the YummyAnime site: names and ratings first,
            // then label/value rows, then the dubbing summary and the synopsis.
            var summary = $('<div class="yani-detail__summary"></div>');
            summary.append(titleFocus);
            var alternativeTitles = (data.yani_titles || []).filter(function (title) { return title && title !== data.title; });
            if (alternativeTitles.length) summary.append($('<div class="yani-detail__alternative-titles"></div>').text(alternativeTitles.join(' · ')));
            summary.append(createDetailRatings(data.yani_ratings || [], data.vote_count));
            summary.append(createDetailRatingAction(data));
            var rows = $('<div class="yani-detail__credits"></div>');
            var genres = detailGenres(data);
            if (genres.length) rows.append(createDetailRow(t('genres'), createDetailGenres(genres)));
            var detailType = mediaTypeLabels(data.yani_type);
            if (detailType) rows.append(createDetailRow(t('detail_type'), $('<div class="yani-detail__type"></div>').text(detailType.full)));
            // As on the site: the short rating ("PG-13") in a coloured frame.
            var minAge = data.yani_min_age;
            if (minAge && minAge.title) {
                var ageTier = minAge.value >= 4 ? 'adult' : minAge.value === 3 ? 'teen' : 'all';
                rows.append(createDetailRow(t('detail_age_rating'), $('<span class="yani-detail__age"></span>')
                    .addClass('yani-detail__age--' + ageTier).text(minAge.title)));
            }
            // Status in the same frame as on the site: green when released,
            // coral while airing, yellow for an announcement.
            var statusAlias = String(data.yani_status && typeof data.yani_status === 'object' ? data.yani_status.alias || '' : data.yani_status || '').toLowerCase();
            var statusKey = {released: 'released', ongoing: 'ongoing', announcement: 'announced', announced: 'announced'}[statusAlias];
            if (statusKey) {
                rows.append(createDetailRow(t('detail_status'), $('<span class="yani-detail__age yani-detail__status"></span>')
                    .addClass('yani-detail__status--' + statusKey).text(t('status_' + statusKey))));
            }
            // "Fall 2023" when the airing season is known, the bare year otherwise.
            if (data.release_date) {
                var season = Number(data.yani_season) >= 1 && Number(data.yani_season) <= 4 ? t('season_' + Number(data.yani_season)) : '';
                rows.append(createDetailRow(season ? t('detail_season') : t('detail_year'),
                    $('<div class="yani-detail__meta"></div>').text(season ? season + ' ' + data.release_date : data.release_date)));
            }
            if (data.yani_source) rows.append(createDetailRow(t('detail_source'), $('<div class="yani-detail__meta"></div>').text(data.yani_source)));
            var credits = createDetailCredits(data);
            if (credits.length) rows.append(credits.children());
            if (rows.children().length) summary.append(rows);
            var episodeSummary = createDetailEpisodeSummary(data);
            if (episodeSummary) summary.append(episodeSummary);
            summary.append(createDetailTranslations());
            if (data.yani_schedule) summary.append($('<div class="yani-detail__schedule"></div>').text(data.yani_schedule));
            summary.append($('<div class="yani-detail__overview"></div>').text(data.overview || ''));
            if (data.yani_viewing_order && data.yani_viewing_order.length) {
                summary.append(createViewingOrder(data, deps, {
                    listIcon: detailListIcon,
                    bind: function (container) { bindDetailScrollTargets(container); },
                    refresh: function (element) {
                        if (Lampa.Controller && Lampa.Controller.collectionSet) Lampa.Controller.collectionSet(scroll.render());
                        if (Lampa.Controller && Lampa.Controller.collectionFocus) Lampa.Controller.collectionFocus(element, scroll.render());
                    }
                }));
            }
            var actions = $('<div class="yani-detail__actions"></div>');
            button = $('<div class="yani-detail__button yani-detail__button--watch selector"></div>').text(t('watch'));
            // One action leads to the dubbing, source and episode.
            button.on('hover:enter click.yaniWatch', function () {
                beginPlaybackNavigation(button, scroll.render());
                openVideos(data, false);
            });
            bindDetailButtonFocus(button);
            // Straight to the episode in progress with its dubbing and source,
            // next to Watch, which keeps the full choice of dubbing and episode.
            var continueButton = $('<div class="yani-detail__button yani-detail__button--continue selector"></div>');
            continueButton.on('hover:enter click.yaniContinue', function () {
                var target = continueTarget(data);
                if (!target) return;
                beginPlaybackNavigation(continueButton, scroll.render());
                openVideos(Object.assign({}, data, {yani_resume: target.resume}), true);
            });
            bindDetailButtonFocus(continueButton);
            // Taken out of the page rather than hidden: a hidden `.selector`
            // could still receive the remote's focus.
            refreshContinueButton = function () {
                var target = continueTarget(data);
                if (!target) {
                    // Focus remembered on the button would be lost with it.
                    if (detailFocus.target() === continueButton[0]) detailFocus.remember(button[0]);
                    continueButton.detach();
                    return;
                }
                continueButton.text(target.label);
                if (!continueButton.parent().length) button.before(continueButton);
            };
            var trailersButton = $('<div class="yani-detail__button selector"></div>').text(t('trailers'));
            trailersButton.on('hover:enter click.yaniDetailTrailers', function () { openTrailers(data); });
            bindDetailButtonFocus(trailersButton);
            var searchButton = $('<div class="yani-detail__button yani-detail__button--lampa selector"></div>');
            searchButton.append($('<span class="yani-detail__button-icon"></span>').html(lampaIcon()));
            // Short label at rest; the focused button says what it opens.
            searchButton.append($('<span class="yani-detail__button-label"></span>').text(t('open_lampa_search')));
            searchButton.append($('<span class="yani-detail__button-label-long"></span>').text(t('open_lampa_search_long')));
            searchButton.on('hover:enter click.yaniLampaCard', function (event) {
                if (event) {
                    event.preventDefault();
                    event.stopPropagation();
                }
                openStandardLampaCard(data);
            });
            bindDetailButtonFocus(searchButton);
            var subscribeButton = $('<div class="yani-detail__button selector"></div>').text(t('episode_notifications'));
            if (LampaYaniAuth.token()) {
                // Like the other blocks of this page: a saved snapshot is only
                // drawn, and watch progress is taken from the fresh response.
                loadDetailVideos(function () {}).then(function (videos) {
                    syncSubscriptionButton(subscribeButton, subscriptionGroups(videos), t);
                }).catch(function () {});
            }
            subscribeButton.on('hover:enter', function () {
                toggleEpisodeSubscription(data, subscribeButton, {
                    t: t,
                    showSelect: showYummySelect,
                    loadVideos: function (request) { return loadDetailVideos(null, request); }
                });
            });
            bindDetailButtonFocus(subscribeButton);
            var comments = $('<div class="yani-detail__comments"></div>');
            actions.append(button, trailersButton, searchButton);
            refreshContinueButton();
            actions.append(subscribeButton);
            // Keep the principal actions next to the synopsis, before the
            // long viewing-order, recommendations and comments sections.
            summary.append(actions);
            info.append(summary);
            loadDetailRecommendations(data, info, bindDetailScrollTargets, appendDetailNavigation, deps);
            var reviews = $('<div></div>');
            // The very end of the page, below the comments: out of the way of
            // everything the viewer came for.
            info.append(reviews, comments, createPhoneLink(data));
            html.append(posterColumn, info);
            scroll.append(html);
            bindDetailScrollTargets(html);
            LampaYaniReviews.inline(data, reviews, {
                t: t,
                locale: deps.locale,
                alive: function () { return !destroyed; },
                bind: bindDetailScrollTargets,
                navigate: appendDetailNavigation,
                focus: function (row) { focusDetailElement(row); }
            });
            loadInlineComments(data, comments);
        }

        // The title's short address with a small QR code for the phone; OK
        // opens the larger code. The number is the title's id, no request.
        function createPhoneLink(cardData) {
            if (!cardData.yani_id || !window.LampaYaniSupport) return $();
            var url = LampaYaniConfig.titleLinkUrl + cardData.yani_id;
            var block = $('<div class="yani-detail__phone selector" data-yani-focus-key="phone-link"></div>');
            var qr = $('<div class="yani-detail__phone-qr"></div>');
            block.append(qr, $('<div class="yani-detail__phone-text"></div>').append(
                $('<div class="yani-detail__phone-title"></div>').text(t('open_on_phone')),
                $('<div class="yani-detail__phone-url"></div>').text(url.replace(/^https?:\/\//, ''))
            ));
            if (Lampa.Utils && Lampa.Utils.qrcode) Lampa.Utils.qrcode(url, qr, function () { qr.remove(); });
            else qr.remove();
            block.on('hover:enter', function () {
                LampaYaniSupport.show({url: url, title: 'open_on_phone'}, t);
            });
            bindDetailButtonFocus(block);
            return block;
        }

        function createDetailEpisodeSummary(cardData) {
            var lastVideos = [];
            var stats = LampaYaniUiUtils.detailEpisodeStats(cardData, lastVideos, getPlayback(cardData.yani_id));
            if (!stats.seasons && !stats.total && !stats.aired && !stats.watched && !stats.minutes) return null;
            var block = $('<div class="yani-detail__episode-summary selector"></div>')
                .attr('aria-label', t('episode_information'));
            var loading = false;
            var loaded = false;
            // Fillers among the episodes (MyAnimeList marks), when known.
            var fillers = 0;

            // Where the viewer stopped, from this device's watch history: the
            // episode and how far into it, or for an ongoing title watched up
            // to its newest episode, the next one and when it airs.
            function resumeItem() {
                var playback = getPlayback(cardData.yani_id) || {};
                var number = Number(playback.number || 0);
                if (!(number > 0)) return null;
                var time = Number(playback.time || 0);
                var duration = Number(playback.duration || 0);
                if (time > 0 && duration > 0 && !LampaYaniUiUtils.isEpisodeFinished(time, duration, playback)) {
                    return {
                        icon: 'duration',
                        kind: 'resume',
                        text: t('episode') + ' ' + number + ' · ' + Math.round(time / duration * 100) + '%'
                    };
                }
                var status = cardData.yani_status;
                var alias = String(status && typeof status === 'object' ? status.alias || '' : status || '').toLowerCase();
                var episodes = cardData.yani_episodes || {};
                var aired = Number(episodes.aired || 0);
                var nextDate = Number(episodes.next_date || 0) * 1000;
                if (alias !== 'ongoing' || !aired || number < aired || !(nextDate > Date.now())) return null;
                var language = window.LampaYaniI18n && LampaYaniI18n.locale ? LampaYaniI18n.locale() : 'ru-RU';
                return {
                    icon: 'aired',
                    kind: 'resume',
                    text: t('episode') + ' ' + (aired + 1) + ' · ' +
                        new Date(nextDate).toLocaleDateString(language, {day: 'numeric', month: 'short'})
                };
            }

            function render(values) {
                var items = [];
                if (values.seasons) items.push({icon: 'seasons', text: values.seasons + ' ' + t('seasons_short')});
                if (values.total) items.push({icon: 'episodes', text: values.total + ' ' + t('episodes_short')});
                if (values.aired) items.push({icon: 'aired', text: t('episodes_aired') + ' ' + values.aired});
                if (fillers) items.push({icon: 'filler', text: t('fillers_count') + ' ' + fillers});
                if (values.watched) {
                    var watchedText = t('episodes_watched') + ' ' + (values.watchedLabel || values.watched);
                    items.push({
                        icon: 'watched',
                        kind: 'watched',
                        text: watchedText,
                        title: values.watchedTitle ? t('episodes_watched') + ' ' + values.watchedTitle : watchedText
                    });
                }
                var resume = resumeItem();
                if (resume) items.push(resume);
                if (values.minutes) items.push({icon: 'duration', text: '≈ ' + values.minutes + ' ' + t('minutes_short')});
                block.empty();
                items.forEach(function (item) {
                    var stat = $('<span class="yani-detail__episode-stat"></span>');
                    if (item.kind) stat.addClass('yani-detail__episode-stat--' + item.kind);
                    if (item.title) stat.attr('title', item.title);
                    block.append(stat
                        .append($('<span class="yani-detail__episode-stat-icon"></span>').html(detailEpisodeIcon(item.icon)))
                        .append($('<span class="yani-detail__episode-stat-text"></span>').text(item.text)));
                });
            }

            refreshDetailWatchState = function () {
                render(LampaYaniUiUtils.detailEpisodeStats(cardData, lastVideos, getPlayback(cardData.yani_id)));
            };

            function applyVideos(videos, complete) {
                if (destroyed) return;
                lastVideos = Array.isArray(videos) ? videos : [];
                if (complete) {
                    loaded = true;
                    loading = false;
                    block.removeClass('loading');
                }
                refreshDetailWatchState();
            }

            function enrich() {
                if (loading || loaded) return;
                loading = true;
                block.addClass('loading');
                loadDetailVideos(function (cachedVideos) {
                    applyVideos(cachedVideos, false);
                }).then(function (videos) {
                    applyVideos(videos, true);
                }).catch(function (error) {
                    loading = false;
                    loaded = true;
                    block.removeClass('loading');
                    console.warn('[YummyAnime] Episode summary enrichment failed', error);
                });
            }

            render(stats);
            if (deps.episodeFlags) {
                Promise.resolve(deps.episodeFlags(cardData)).then(function (marks) {
                    var aired = Number(stats.aired || stats.total || 0);
                    fillers = Object.keys(marks || {}).filter(function (number) {
                        return marks[number].filler && (!aired || Number(number) <= aired);
                    }).length;
                    if (fillers && !destroyed) refreshDetailWatchState();
                }).catch(function () {});
            }
            bindDetailButtonFocus(block);
            block.one('hover:focus.yaniEpisodeSummary', enrich);
            // Normal one-cour titles are cheap to enrich in the background.
            // Very long shows wait until this compact row receives focus to
            // avoid loading thousands of video variants on weak devices.
            if (stats.total > 0 && stats.total <= 100) setTimeout(enrich, 350);
            return block;
        }

        function detailTranslationGroups(videos) {
            var voices = {};
            var subtitles = {};
            (videos || []).forEach(function (video) {
                var videoInfo = LampaYaniUiUtils.videoData(video);
                var raw = String(videoInfo.dubbing || '').replace(/\s+/g, ' ').trim();
                if (!raw) return;
                var kind = LampaYaniUiUtils.translationKind(raw);
                var name = LampaYaniUiUtils.translationLabel(raw, kind);
                var target = kind === 'subtitles' ? subtitles : voices;
                var key = LampaYaniUiUtils.translationKey(raw);
                if (!target[key]) target[key] = name;
            });
            var sort = function (values) {
                return Object.keys(values).map(function (key) { return values[key]; }).sort(function (a, b) {
                    return a.localeCompare(b, locale());
                });
            };
            return {voices: sort(voices), subtitles: sort(subtitles)};
        }

        function createDetailTranslations() {
            var block = $('<div class="yani-detail__translations selector loading"></div>')
                .attr('aria-label', t('available_translations'));
            block.addClass(cardMediaMotionAllowed() ? 'yani-detail__translations--motion' : 'yani-detail__translations--static');
            block.append($('<div class="yani-detail__translations-title"></div>').text(t('available_translations')));
            block.append('<div class="yani-detail__translations-skeleton"><i></i><i></i><i></i></div>');
            bindDetailButtonFocus(block);

            function renderRow(kind, title, values) {
                if (!values.length) return null;
                var row = $('<div class="yani-detail__translation-row yani-detail__translation-row--' + kind + '"></div>');
                var heading = $('<div class="yani-detail__translation-heading"></div>');
                heading.append(kind === 'voices'
                    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9H5l-3 3 3 3h4l5 4V5L9 9Zm8.5.2a4 4 0 0 1 0 5.6M20 6.5a7.5 7.5 0 0 1 0 11"/></svg>'
                    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3V5Zm3 8h4M14 13h4M6 16h7"/></svg>');
                heading.append($('<span></span>').text(title));
                heading.append($('<b></b>').text(values.length));
                row.append(heading);
                var list = $('<div class="yani-detail__translation-list"></div>');
                values.forEach(function (value, index) {
                    list.append($('<span></span>').css('animation-delay', Math.min(index, 8) * 24 + 'ms').text(value));
                });
                row.append(list);
                return row;
            }

            var renderedSignature = '';
            function renderVideos(videos, complete) {
                if (destroyed) return;
                var groups = detailTranslationGroups(videos);
                var signature = JSON.stringify(groups);
                if (signature === renderedSignature) {
                    if (complete) block.removeClass('loading');
                    return;
                }
                renderedSignature = signature;
                block.removeClass('loading').empty();
                block.append($('<div class="yani-detail__translations-title"></div>').text(t('available_translations')));
                var voices = renderRow('voices', t('voice_teams'), groups.voices);
                var subtitles = renderRow('subtitles', t('subtitle_teams'), groups.subtitles);
                if (voices) block.append(voices);
                if (subtitles) block.append(subtitles);
                if (!voices && !subtitles) block.append($('<div class="yani-detail__translations-empty"></div>').text(t('translations_unknown')));
                bindDetailScrollTargets(block);
                appendDetailNavigation(block);
                if (!complete) block.addClass('loading');
            }

            loadDetailVideos(function (cachedVideos) {
                renderVideos(cachedVideos, false);
            }).then(function (videos) {
                renderVideos(videos, true);
            }).catch(function () {
                block.removeClass('loading').addClass('unavailable');
                block.find('.yani-detail__translations-skeleton').remove();
                block.append($('<div class="yani-detail__translations-empty"></div>').text(t('translations_unknown')));
            });
            return block;
        }

        function detailEpisodeIcon(name) {
            var icons = {
                seasons: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v4H5V4Zm-2 6h18v4H3v-4Zm2 6h14v4H5v-4Z"/></svg>',
                filler: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 5 8 7-8 7V5Zm9 0 8 7-8 7V5Z"/></svg>',
                episodes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4V4Zm2 2v5h5V6H6Zm7 0v5h5V6h-5ZM6 13v5h5v-5H6Zm7 0v5h5v-5h-5Z"/></svg>',
                aired: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.2 16.6-4.1-4.1 1.4-1.4 2.7 2.7 8.3-8.3 1.4 1.4-9.7 9.7ZM4 20h16v2H4v-2Z"/></svg>',
                watched: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c-5.2 0-9.4 3.4-11 7 1.6 3.6 5.8 7 11 7s9.4-3.4 11-7c-1.6-3.6-5.8-7-11-7Zm0 11.2A4.2 4.2 0 1 1 12 7.8a4.2 4.2 0 0 1 0 8.4Zm0-2A2.2 2.2 0 1 0 12 9.8a2.2 2.2 0 0 0 0 4.4Z"/></svg>',
                duration: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8Zm1-13h-2v6l5 3 1-1.7-4-2.3V7Z"/></svg>'
            };
            return icons[name] || '';
        }

        function createDetailListPanel(cardData) {
            var panel = $('<div class="yani-detail__list-panel"></div>');
            var actions = [
                {key: 'watching', id: 0, icon: 'eye', shortcut: 'red'},
                {key: 'planned', id: 1, icon: 'cloud', shortcut: 'green'},
                {key: 'completed', id: 2, icon: 'flag', shortcut: 'blue'},
                {key: 'dropped', id: 3, icon: 'eye-off'},
                {key: 'postponed', id: 5, icon: 'hourglass'},
                {key: 'favorite', favorite: true, icon: 'heart', shortcut: 'yellow'}
            ];

            actions.forEach(function (action) {
                var item = $('<div class="yani-detail__list-action selector"></div>')
                    .attr('title', t(action.key))
                    .attr('aria-label', t(action.key))
                    .append($('<span class="yani-detail__list-icon"></span>').html(detailListIcon(action.icon)));
                if (action.shortcut) {
                    item.attr('data-yani-list-shortcut', action.shortcut)
                        .append($('<span class="yani-detail__list-shortcut yani-detail__list-shortcut--' + action.shortcut + '"></span>'));
                }
                item.on('hover:enter click.yaniDetailList', function () {
                    toggleDetailListState(cardData, action, panel);
                });
                bindDetailButtonFocus(item);
                panel.append(item);
            });
            updateDetailListPanel(panel, cardData);
            return panel;
        }

        function remoteListColor(event) {
            var key = String(event && (event.key || event.code || '') || '').toLowerCase();
            var code = Number(event && (event.keyCode || event.which));
            if (key === 'colorf0red' || key === 'red' || code === 403 || code === 183) return 'red';
            if (key === 'colorf1green' || key === 'green' || code === 404 || code === 184) return 'green';
            if (key === 'colorf2yellow' || key === 'yellow' || code === 405 || code === 185) return 'yellow';
            if (key === 'colorf3blue' || key === 'blue' || code === 406 || code === 186) return 'blue';
            return '';
        }

        function handleRemoteListShortcut(event) {
            if (destroyed || event.defaultPrevented || event.repeat || !html.is(':visible') ||
                $(event.target).closest('input, textarea, select, [contenteditable=true]').length) return;
            if (!detailControllerIsActive()) return;
            var color = remoteListColor(event);
            if (!color) return;
            var target = html.find('.yani-detail__list-action[data-yani-list-shortcut="' + color + '"]').first();
            if (!target.length) return;
            event.preventDefault();
            event.stopPropagation();
            target.trigger('hover:enter');
        }

        function createDetailRatingAction(cardData) {
            var action = $('<div class="yani-detail__rating-action selector"></div>');
            var ratingRevision = 0;
            action.append('<span class="yani-detail__rating-icon" aria-hidden="true">★</span>');
            action.append('<span class="yani-detail__rating-label"></span>');

            function update() {
                var value = Number(cardData.yani_user_rating || 0);
                action.toggleClass('active', value > 0);
                action.attr('aria-label', value > 0 ? t('my_rating') + ': ' + value + '/10' : t('set_rating'));
                action.find('.yani-detail__rating-label').text(value > 0 ? t('my_rating') + ': ' + value + '/10' : t('set_rating'));
            }

            // A rating set on another device (live update).
            action.on('yani:refresh', update);
            action.on('hover:enter click.yaniDetailRating', function () {
                if (!LampaYaniAuth.token()) {
                    Lampa.Noty.show(t('login_required'));
                    return;
                }
                var items = [];
                for (var value = 10; value >= 1; value--) {
                    items.push({
                        title: (Number(cardData.yani_user_rating) === value ? '✓ ' : '') + value + '/10',
                        value: value
                    });
                }
                if (Number(cardData.yani_user_rating || 0) > 0) items.push({title: t('remove_rating'), remove: true});

                showYummySelect({
                    title: t('set_rating'),
                    items: items,
                    onSelect: function (selected) {
                        var previous = cardData.yani_user_rating;
                        var optimistic = selected.remove ? null : Number(selected.value);
                        var revision = ++ratingRevision;
                        cardData.yani_user_rating = optimistic;
                        update();
                        var request = selected.remove
                            ? LampaYaniApi.removeRate(cardData.yani_id)
                            : LampaYaniApi.rate(cardData.yani_id, selected.value);
                        request.then(function () {
                            if (revision !== ratingRevision) return;
                            Lampa.Noty.show(selected.remove ? t('rating_removed') : t('saved'));
                        }).catch(function (error) {
                            if (revision === ratingRevision) {
                                cardData.yani_user_rating = previous;
                                update();
                                Lampa.Noty.show(t('save_error'));
                            }
                            console.error('[YummyAnime Rating]', error);
                        });
                    }
                });
            });
            bindDetailButtonFocus(action);
            update();
            return action;
        }

        function createDetailGenres(genres) {
            var block = $('<div class="yani-detail__genres"></div>');
            genres.forEach(function (genre) {
                var title = genreTitle(genre);
                var value = genreValue(genre);
                if (!title || value === null) return;
                var chip = $('<div class="yani-detail__genre selector"></div>').text(title);
                chip.attr('data-yani-focus-key', 'genre:' + String(value));
                chip.on('hover:enter click.yaniDetailGenre', function () { openGenreCatalog(genre); });
                bindDetailButtonFocus(chip);
                block.append(chip);
            });
            return block;
        }

        function detailNamedItems(value) {
            if (!Array.isArray(value)) return [];
            var seen = {};
            return value.filter(function (item) {
                var title = String(item && (item.title || item.name) || '').trim();
                var key = String(item && (item.id !== undefined ? item.id : item.url) || title).toLowerCase();
                if (!title || seen[key]) return false;
                seen[key] = true;
                return true;
            });
        }

        function createDetailCreditRow(kind, label, items) {
            items = detailNamedItems(items);
            if (!items.length) return $();
            var row = $('<div class="yani-detail__credit-row"></div>');
            row.append($('<span class="yani-detail__credit-label"></span>').text(label));
            var values = $('<div class="yani-detail__credit-values"></div>');
            items.forEach(function (subject) {
                var chip = $('<div class="yani-detail__credit selector"></div>').text(subject.title || subject.name);
                chip.attr('data-yani-focus-key', 'credit:' + kind + ':' + String(subject.id !== undefined ? subject.id : subject.url || subject.title || subject.name));
                chip.on('hover:enter click.yaniDetailCredit', function () {
                    if (openSubjectCatalog) openSubjectCatalog(kind, subject);
                });
                bindDetailButtonFocus(chip);
                values.append(chip);
            });
            row.append(values);
            return row;
        }

        // A label on the left and its value on the right, like the site's info table.
        function createDetailRow(label, content) {
            return $('<div class="yani-detail__credit-row"></div>')
                .append($('<span class="yani-detail__credit-label"></span>').text(label))
                .append($('<div class="yani-detail__credit-values"></div>').append(content));
        }

        function createDetailCredits(cardData) {
            var block = $('<div class="yani-detail__credits"></div>');
            var studios = createDetailCreditRow('studio', t('studios'), cardData.yani_studios || cardData.studios);
            var creators = createDetailCreditRow('director', t('creators'), cardData.yani_creators || cardData.creators);
            if (studios.length) block.append(studios);
            if (creators.length) block.append(creators);
            return block.children().length ? block : $();
        }

        function updateDetailListPanel(panel, cardData) {
            panel.children('.yani-detail__list-action').each(function (index) {
                var action = [
                    {id: 0}, {id: 1}, {id: 2}, {id: 3}, {id: 5}, {favorite: true}
                ][index];
                var active = action.favorite ? Boolean(cardData.yani_is_favorite) : hasYummyList(cardData, action.id);
                $(this).toggleClass('active', active).attr('aria-pressed', active ? 'true' : 'false');
            });
            addCardListBadge(null, cardData);
            syncCardOverlayLayout(null, cardData);
        }

        function toggleDetailListState(cardData, action, panel) {
            if (!LampaYaniAuth.token()) {
                Lampa.Noty.show(t('login_required'));
                return;
            }
            var active = action.favorite ? Boolean(cardData.yani_is_favorite) : hasYummyList(cardData, action.id);
            var request = action.favorite
                ? (active ? LampaYaniApi.removeFavorite(cardData.yani_id) : LampaYaniApi.addFavorite(cardData.yani_id))
                : (active ? LampaYaniApi.removeFromList(cardData.yani_id) : LampaYaniApi.addToList(cardData.yani_id, action.id));
            request.then(function () {
                if (action.favorite) cardData.yani_is_favorite = !active;
                else cardData.yani_list_id = active ? null : action.id;
                updateDetailListPanel(panel, cardData);
                Lampa.Noty.show(t('saved'));
            }).catch(function (error) {
                console.error('[YummyAnime]', error);
                Lampa.Noty.show(t('save_error'));
            });
        }

        function detailListIcon(name) {
            var icons = {
                eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c-5.2 0-9.4 3.4-11 7 1.6 3.6 5.8 7 11 7s9.4-3.4 11-7c-1.6-3.6-5.8-7-11-7Zm0 11.2A4.2 4.2 0 1 1 12 7.8a4.2 4.2 0 0 1 0 8.4Zm0-2A2.2 2.2 0 1 0 12 9.8a2.2 2.2 0 0 0 0 4.4Z"/></svg>',
                cloud: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.5 19H6.2A4.2 4.2 0 1 1 7 10.7 5.5 5.5 0 0 1 17.5 12 3.5 3.5 0 0 1 18.5 19Zm-12.3-2h12.3a1.5 1.5 0 0 0 0-3c-.4 0-.8.1-1.1.3l-1.6.8.1-1.8A3.5 3.5 0 0 0 9 12.5l.1 1.4-1.3-1A2.2 2.2 0 1 0 6.2 17Z"/></svg>',
                flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h2v2h9.2l-1 3 1 3H8v10H6V3Zm2 6h6.3l-.3-1 .3-1H8v2Z"/></svg>',
                'eye-off': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3.3 2 18.7 18.7-1.4 1.4-3.1-3.1a11.7 11.7 0 0 1-5.5 1.5c-5.2 0-9.4-3.4-11-7a12.7 12.7 0 0 1 4.5-5.1L1.9 3.4 3.3 2ZM12 8.5a3.5 3.5 0 0 0-1.3.2l4.6 4.6A3.5 3.5 0 0 0 12 8.5Zm0-3.5c5.2 0 9.4 3.4 11 7a12.8 12.8 0 0 1-4.1 4.8l-1.5-1.5A10.8 10.8 0 0 0 20.8 12c-1.8-3-5.2-5-8.8-5-1 0-1.9.1-2.8.4L7.6 5.8C9 5.3 10.5 5 12 5ZM3.2 12c.6 1.1 1.5 2.1 2.5 2.9l-1.4-1.4A9.7 9.7 0 0 1 3.2 12Z"/></svg>',
                hourglass: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v2c0 3-1.2 5.2-3.5 7 2.3 1.8 3.5 4 3.5 7v2H6v-2c0-3 1.2-5.2 3.5-7C7.2 9.2 6 7 6 4V2Zm2 2c0 2.6 1.2 4.5 4 6.3C14.8 8.5 16 6.6 16 4H8Zm0 16h8c0-2.6-1.2-4.5-4-6.3C9.2 15.5 8 17.4 8 20Z"/></svg>',
                heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.2 3.7 13A5.6 5.6 0 0 1 11.6 5L12 5.5l.4-.5a5.6 5.6 0 0 1 7.9 8l-8.3 8.2ZM7.6 6.4A3.6 3.6 0 0 0 5.1 12L12 18.3l6.9-6.8a3.6 3.6 0 0 0-5.1-5.1L12 8l-1.4-1.6a3.6 3.6 0 0 0-3-1Z"/></svg>'
            };
            return icons[name] || '';
        }

        function loadDetailCommunityStats(cardData, container) {
            var section = $('<div class="yani-detail__community selector"><div class="yani-detail__community-title"></div><div class="yani-detail__community-grid"></div></div>');
            section.on('hover:focus', function () { section.addClass('focus'); });
            section.find('.yani-detail__community-title').text(t('community_stats'));
            container.append(section);
            bindDetailScrollTargets(section);
            var grid = section.find('.yani-detail__community-grid');
            var settled = 0;
            function finish() {
                settled++;
                if (settled === 2 && !grid.children().length) section.remove();
            }
            LampaYaniApi.ratingBuckets(cardData.yani_id).then(function (payload) {
                var rates = normalizeDetailStats(payload);
                rates.slice(0, 10).forEach(function (item) {
                    var label = item.rating || item.value || item.name || item.title;
                    var count = item.count || item.counters || item.total || 0;
                    if (label !== undefined) grid.append($('<div class="yani-detail__community-item"></div>').text(String(label) + ': ' + String(count)));
                });
                finish();
            }).catch(finish);
            LampaYaniApi.listStats(cardData.yani_id).then(function (payload) {
                var lists = normalizeDetailStats(payload);
                lists.slice(0, 8).forEach(function (item) {
                    var label = item.list && (item.list.title || item.list.name) || item.title || item.name || item.status;
                    var count = item.count || item.total || item.counters || 0;
                    if (label) grid.append($('<div class="yani-detail__community-item"></div>').text(String(label) + ': ' + String(count)));
                });
                finish();
            }).catch(finish);
        }

        function normalizeDetailStats(payload) {
            var response = payload && payload.response ? payload.response : payload;
            return Array.isArray(response) ? response : response && (response.items || response.data || response.rates || response.lists) || [];
        }

        function bindDetailButtonFocus(element) {
            element.on('hover:focus', function () {
                element.siblings('.focus').removeClass('focus');
                element.addClass('focus');
                scroll.update(element, true);
            });
            element.on('hover:blur', function () { element.removeClass('focus'); });
        }

        function focusedDetailElement() {
            return html.find('.selector.focus').first();
        }

        function focusDetailElement(element) {
            element = element && element.jquery ? element : $(element);
            if (!element || !element.length) return false;
            scroll.update(element, true);
            detailFocus.remember(element[0]);
            Lampa.Controller.collectionFocus(element, scroll.render());
            return true;
        }

        function detailVerticalTarget(direction) {
            var current = focusedDetailElement();
            if (!current.length || !current[0].getBoundingClientRect) return $();
            var currentRect = current[0].getBoundingClientRect();
            var currentX = (currentRect.left + currentRect.right) / 2;
            var currentY = (currentRect.top + currentRect.bottom) / 2;
            var threshold = Math.max(8, Math.min(24, currentRect.height * 0.3));
            var best = null;
            var bestScore = Infinity;
            var lane = current.closest('.yani-detail__info, .yani-detail__poster-column');
            var candidates = lane.length ? lane.find('.selector:visible') : html.find('.selector:visible');
            candidates.each(function () {
                if (this === current[0] || !this.getBoundingClientRect) return;
                var rect = this.getBoundingClientRect();
                if (!(rect.width > 0) || !(rect.height > 0)) return;
                var x = (rect.left + rect.right) / 2;
                var y = (rect.top + rect.bottom) / 2;
                var deltaY = y - currentY;
                if (direction === 'up' ? deltaY >= -threshold : deltaY <= threshold) return;
                var score = Math.abs(deltaY) * 1000 + Math.abs(x - currentX);
                if (score < bestScore) {
                    bestScore = score;
                    best = this;
                }
            });
            return best ? $(best) : $();
        }

        function moveDetailVertical(direction) {
            var target = detailVerticalTarget(direction);
            return target.length ? focusDetailElement(target) : false;
        }

        function hasHorizontalSibling(element, direction) {
            var siblings = element.parent().children('.selector:visible');
            var index = siblings.index(element);
            return direction === 'left' ? index > 0 : index >= 0 && index < siblings.length - 1;
        }

        function moveFromContentToListPanel() {
            var current = focusedDetailElement();
            if (!current.length || !current.closest('.yani-detail__info').length || hasHorizontalSibling(current, 'left')) return false;
            var target = html.find('.yani-detail__list-panel .yani-detail__list-action:visible').last();
            if (!target.length) return false;
            listBridgeReturn = current[0];
            return focusDetailElement(target);
        }

        function moveFromListPanelToContent() {
            var current = focusedDetailElement();
            if (!current.length || !current.hasClass('yani-detail__list-action') || hasHorizontalSibling(current, 'right')) return false;
            var target = listBridgeReturn && document.documentElement.contains(listBridgeReturn)
                ? $(listBridgeReturn)
                : html.find('.yani-detail__button.selector:visible, .yani-detail__title.selector:visible').first();
            return focusDetailElement(target);
        }

        function bindDetailScrollTargets(container) {
            var targets = container.hasClass && container.hasClass('selector') ? container.add(container.find('.selector')) : container.find('.selector');
            targets.each(function () {
                var element = $(this);
                element.off('hover:focus.yaniDetailScroll').on('hover:focus.yaniDetailScroll', function () {
                    // Bind on the selector itself. In some Lampa builds the
                    // custom hover event does not bubble to the detail root,
                    // which previously allowed focus to leave the viewport
                    // when moving back up through a long page.
                    scroll.update(element, true);
                });
            });
        }

        function loadInlineComments(cardData, container) {
            var commentsTitle = $('<div class="yani-detail__comments-title selector"></div>').text(t('comments_title') + (cardData.yani_comments_count ? ' (' + cardData.yani_comments_count + ')' : ''));
            commentsTitle.on('hover:focus', function () { commentsTitle.addClass('focus'); });
            container.append(commentsTitle);
            var list = $('<div class="yani-detail__comments-list"></div>');
            list.append($('<div class="yani-detail__comments-loading"></div>').text('…'));
            container.append(list);
            bindDetailScrollTargets(container);
            LampaYaniApi.comments(cardData.yani_id, 0).then(function (payload) {
                var comments = LampaYaniApi.normalizeComments(payload);
                list.empty();
                if (!comments.length) {
                    var empty = $('<div class="yani-detail__comments-empty selector"></div>').text(t('comments_empty'));
                    empty.on('hover:focus', function () { empty.addClass('focus'); });
                    list.append(empty);
                    bindDetailScrollTargets(empty);
                    appendDetailNavigation(empty);
                    return;
                }
                comments.forEach(function (comment) {
                    var item = commentItem(comment);
                    var row = $('<div class="yani-detail__comment selector"></div>')
                        .attr('data-yani-focus-key', 'comment:' + String(comment.id || comment.comment_id || comment.date || ''));
                    // commentItem escapes the text itself and adds emoji pictures.
                    var titleNode = $('<div class="yani-detail__comment-title"></div>').html(item.title);
                    var statsNode = $('<div class="yani-detail__comment-stats"></div>').html(item.subtitle || '');
                    function refresh() {
                        item = commentItem(comment);
                        titleNode.html(item.title);
                        statsNode.html(item.subtitle || '');
                        if (item.subtitle && !statsNode.parent().length) row.append(statsNode);
                        if (!item.subtitle) statsNode.remove();
                    }
                    row.append(titleNode);
                    if (item.subtitle) row.append(statsNode);
                    row.on('hover:focus', function () { row.addClass('focus'); });
                    row.on('hover:enter click.yaniComment', function () {
                        // The first OK on a comment with a spoiler opens it in place.
                        if (item.spoiler && revealCommentSpoiler(comment)) {
                            refresh();
                            return;
                        }
                        var navigation = transientNavigationSnapshot();
                        if (Number(comment.children_count) > 0) commentReplies(comment, 0, [], null, navigation);
                        else commentsMenu(cardData.yani_id, 0, [], navigation);
                    });
                    // A long OK rates the comment, then focus comes back here.
                    row.on('hover:long', function () {
                        if (!voteComment) return;
                        var navigation = transientNavigationSnapshot();
                        voteComment(comment, function () {
                            refresh();
                            restoreTransientInteraction(navigation);
                        });
                    });
                    list.append(row);
                    bindDetailScrollTargets(row);
                    appendDetailNavigation(row);
                });
            }).catch(function (error) {
                console.error('[YummyAnime Comments]', error);
                var errorRow = $('<div class="yani-detail__comments-error selector"></div>').text(t('comments_error'));
                errorRow.on('hover:focus', function () { errorRow.addClass('focus'); });
                list.empty().append(errorRow);
                bindDetailScrollTargets(errorRow);
                appendDetailNavigation(errorRow);
            });
        }

        comp.start = function () {
            refreshDetailWatchState();
            refreshContinueButton();
            if (!remoteListShortcutHandler) {
                remoteListShortcutHandler = handleRemoteListShortcut;
                document.addEventListener('keydown', remoteListShortcutHandler, true);
            }
            var controller = {
                link: detailComponent,
                yaniDetailOwner: detailComponent,
                // Prefer the last focused control; only fall back to the title.
                toggle: function () { detailFocus.restore(null, true); },
                left: function () {
                    if (posterExpanded) return;
                    if (moveFromContentToListPanel()) return;
                    if (Navigator.canmove('left')) Navigator.move('left');
                    else Lampa.Controller.toggle('menu');
                },
                right: function () {
                    if (posterExpanded) return;
                    if (moveFromListPanelToContent()) return;
                    Navigator.move('right');
                },
                up: function () {
                    if (posterExpanded) return;
                    if (!moveDetailVertical('up')) Lampa.Controller.toggle('head');
                },
                down: function () {
                    if (posterExpanded) return;
                    if (!moveDetailVertical('down')) movePageDown(scroll);
                },
                back: function () { if (!closePosterViewer()) goBack(); }
            };
            Lampa.Controller.add('content', controller);
            Lampa.Controller.toggle('content');
            setTimeout(function () {
                var remembered = detailFocus.target();
                var first = remembered ? $(remembered) : (titleFocus && titleFocus.length ? titleFocus : html.find('.yani-detail__title.selector').first());
                if (!first || !first.length) {
                    first = html.find('.yani-detail__button.selector, .yani-detail__order-item.selector, .yani-detail__comment.selector').first();
                }
                if (first.length) {
                    scroll.update(first, true);
                    detailFocus.remember(first[0]);
                    Lampa.Controller.collectionFocus(first, scroll.render());
                }
            }, 0);
        };

        comp.render = function (js) { return js ? scroll.render(true) : scroll.render(); };
        comp.destroy = function () {
            destroyed = true;
            $(document).off('.yaniDetail');
            closePosterViewer();
            if (stopLiveUpdates) stopLiveUpdates();
            stopLiveUpdates = null;
            if (liveUpdateTimer) clearTimeout(liveUpdateTimer);
            if (remoteListShortcutHandler) document.removeEventListener('keydown', remoteListShortcutHandler, true);
            remoteListShortcutHandler = null;
            if (videosAbort) videosAbort.abort();
            detailFocus.destroy();
            scroll.destroy();
            html.remove();
        };

        return comp;
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Detail = window.LampaYaniDetail = {
        create: create,
        subscriptionGroups: subscriptionGroups,
        toggleEpisodeSubscription: toggleEpisodeSubscription
    };
}(window));
