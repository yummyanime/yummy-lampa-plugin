(function (window) {
    'use strict';

    // Playback select windows, return-focus helpers, and the voice/episode menus.
    // Stream launch, Alloha policy, and player watchers stay in ui.js.

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (name) { return name; };
        var showYummySelect = deps.showYummySelect || function () { return false; };
        var currentControllerName = deps.currentControllerName || function () { return 'content'; };
        var listActionTitle = deps.listActionTitle || function (card, key) { return key; };
        var openYummyDetail = deps.openYummyDetail || function () {};
        var commentsMenu = deps.commentsMenu || function () {};
        var openSettingsLogin = deps.openSettingsLogin || function () {};
        var addCardListBadge = deps.addCardListBadge || function () {};
        var syncCardOverlayLayout = deps.syncCardOverlayLayout || function () {};
        var getPlayback = deps.getPlayback || function () { return null; };
        var voiceOptionSubtitle = deps.voiceOptionSubtitle || function () { return ''; };
        var videoQualityLabel = deps.videoQualityLabel || function () { return ''; };
        var getPreferredPlayer = deps.getPreferredPlayer || function () { return ''; };
        var getPreferredVoice = deps.getPreferredVoice || function () { return ''; };
        var allohaIframeEnabled = deps.allohaIframeEnabled || function () { return false; };
        var groupPlaybackPriority = deps.groupPlaybackPriority || function () { return 0; };
        var videoPlaybackPriority = deps.videoPlaybackPriority || function () { return 0; };
        var playerMatchesPreference = deps.playerMatchesPreference || function () { return false; };
        var rememberPlayer = deps.rememberPlayer || function () {};
        var launchVideo = deps.launchVideo || function () {};
        var enrichEpisodeTitles = deps.enrichEpisodeTitles || function () { return Promise.resolve(); };
        var enrichVoiceOptionQuality = deps.enrichVoiceOptionQuality || function () {};
        var episodeFlags = deps.episodeFlags || function () { return Promise.resolve({}); };
        var EPISODE_FLAGS_WAIT_MS = 1500;
        var EPISODE_RANGE_SIZE = 24;
        var EPISODE_RANGE_THRESHOLD = 48;
        var episodeOptionTitle = deps.episodeOptionTitle || function (card, video) {
            return String(video && (video.number || video.index) || '?');
        };
        var playbackTargetPreference = deps.playbackTargetPreference || function () { return 'ask'; };
        var androidExternalPlayerAvailable = deps.androidExternalPlayerAvailable || function () { return false; };
        var externalPlayerKind = deps.externalPlayerKind || function () { return 'android'; };
        var needsRequestHeaders = deps.needsRequestHeaders || function () { return false; };
        var isPlaybackSourceEnabled = deps.isPlaybackSourceEnabled || function () { return true; };
        var playbackSourceId = deps.playbackSourceId || function () { return ''; };
        var playbackSourceLabel = deps.playbackSourceLabel || function (sourceId) { return sourceId; };
        var openPlaybackBrowser = deps.openPlaybackBrowser || function () { return false; };
        var openExternalPlayer = deps.openExternalPlayer || function () { return false; };
        var playInternalPlayer = deps.playInternalPlayer || function () { return false; };
        var yummyTvEnabled = deps.yummyTvEnabled || function () { return false; };
        var yummyTvAnimeId = deps.yummyTvAnimeId || function () { return ''; };
        var openYummyTv = deps.openYummyTv || function () { return false; };
        var loadVideos = deps.loadVideos || function (id, options) { return LampaYaniApi.videos(id, options); };
        // Sources outside the YummyAnime API (AniLiberty) add their episodes
        // to the payload here.
        var withExtraVideos = deps.withExtraVideos || function (card, payload) { return Promise.resolve(payload); };
        var clearEpisodeProgress = deps.clearEpisodeProgress || function () { return Promise.resolve(); };
        var markEpisodesWatched = deps.markEpisodesWatched || function () { return Promise.resolve(); };

        var cancelExternalRestore = deps.cancelExternalRestore || function () {};
        var playbackSession = 0;
        var restoreTimer = null;
        var playbackReturnState = {
            active: false,
            session: 0,
            controller: 'content',
            element: null,
            collection: null,
            detail: null,
            browser: false,
            latestEpisode: NaN
        };

        function videoSourceUrl(video) {
            if (!video) return '';
            var data = window.LampaYaniUiUtils && window.LampaYaniUiUtils.videoData
                ? window.LampaYaniUiUtils.videoData(video)
                : {};
            var normalize = window.LampaYaniUiUtils && window.LampaYaniUiUtils.normalizeVideoUrl
                ? window.LampaYaniUiUtils.normalizeVideoUrl
                : function (url) { return url || ''; };
            return normalize(video.yani_stream_url || data.yani_stream_url || video.iframe_url || video.url || video.player_url || video.link ||
                data.iframe_url || data.url || data.player_url || data.link);
        }

        function videoTemporarilyUnavailable(video) {
            return Boolean(video && video.yani_unavailable);
        }

        function groupTemporarilyUnavailable(group) {
            return Boolean(group && group.videos && group.videos.length && group.videos.every(videoTemporarilyUnavailable));
        }

        function unavailableNotice() {
            Lampa.Noty.show(t('source_temporarily_unavailable'));
        }

        function playerKey(group) {
            return String(group && (group.player || group.title) || '').toLowerCase();
        }

        function normalizeVoiceName(value) {
            return voiceGroupPart(value);
        }

        function lastWatchedVoice(voices, card) {
            var playback = card && (card.yani_resume || getPlayback(card.yani_id));
            if (!voices || !voices.length) return null;
            if (!playback) {
                var preferredVoice = normalizeVoiceName(getPreferredVoice());
                if (!preferredVoice) return null;
                var preferredPlayer = getPreferredPlayer();
                var preferred = voices.filter(function (voice) {
                    return normalizeVoiceName(voice.group && voice.group.title) === preferredVoice;
                });
                if (preferredPlayer) {
                    var exact = preferred.filter(function (voice) {
                        return playerMatchesPreference(voice.group, preferredPlayer);
                    });
                    if (exact.length) return exact[0];
                }
                return preferred[0] || null;
            }
            var videoId = playback.video_id ? String(playback.video_id) : '';
            var byVideo = videoId && voices.filter(function (voice) {
                return voice.group && voice.group.videos && voice.group.videos.some(function (video) {
                    return String(video.video_id || video.id || '') === videoId;
                });
            })[0];
            if (byVideo) return byVideo;
            var savedVoice = normalizeVoiceName(playback.voice);
            if (!savedVoice) return null;
            var named = voices.filter(function (voice) {
                return normalizeVoiceName(voice.group && voice.group.title) === savedVoice;
            });
            if (playback.player) {
                var withPlayer = named.filter(function (voice) {
                    return playerMatchesPreference(voice.group, playback.player);
                });
                if (withPlayer.length) return withPlayer[0];
            }
            return named[0] || null;
        }

        function markLastWatchedVoice(voices, card) {
            var last = lastWatchedVoice(voices, card);
            if (!last) return -1;
            last.selected = true;
            if (String(last.title || '').indexOf('▶ ') !== 0) last.title = '▶ ' + last.title;
            return voices.indexOf(last);
        }

        function applySavedPlaybackPosition(card, video) {
            var playback = card && (card.yani_resume || getPlayback(card.yani_id));
            var Episode = window.LampaYaniEpisode;
            var sameEpisode = Episode && Episode.same && Episode.valueOf
                ? Episode.same(Episode.valueOf(video), playback && playback.number)
                : Number(video && (video.number || video.index)) === Number(playback && playback.number);
            if (!playback || !video || !sameEpisode) return video;
            video.watched = video.watched || {};
            video.watched.end_time = Math.max(Number(video.watched.end_time || 0), Number(playback.time || 0));
            if (!video.duration && playback.duration) video.duration = Number(playback.duration);
            return video;
        }

        function beginPlaybackNavigation(element, collection) {
            // Temporary Select windows must not replace the detail controller and
            // focus target that need to be restored after playback.
            playbackSession += 1;
            playbackReturnState.session = playbackSession;
            if (restoreTimer) {
                clearTimeout(restoreTimer);
                restoreTimer = null;
            }
            cancelExternalRestore();
            if (playbackReturnState.active) return;
            var controller = currentControllerName() || 'content';
            if (controller === 'select') controller = 'content';
            var target = element && element.jquery ? element[0] : element;
            if (!target) target = document.querySelector('.selector.focus') || document.querySelector('.selector');
            var root = collection && collection.jquery ? collection : collection ? $(collection) : null;
            if ((!root || !root.length) && target) root = $(target).closest('.scroll, .yani-detail, .yani-home');
            playbackReturnState.active = true;
            playbackReturnState.controller = controller;
            playbackReturnState.element = target || null;
            playbackReturnState.collection = root && root.length ? root : null;
            playbackReturnState.detail = playbackReturnSnapshot();
        }

        function setPlaybackBrowserReturn(meta) {
            meta = meta || {};
            if (!playbackReturnState.active) beginPlaybackNavigation(meta.element, meta.collection);
            playbackReturnState.controller = 'content';
            playbackReturnState.element = meta.element && meta.element.jquery ? meta.element[0] : meta.element || null;
            playbackReturnState.collection = meta.collection && meta.collection.jquery
                ? meta.collection
                : meta.collection ? $(meta.collection) : null;
            playbackReturnState.browser = true;
            playbackReturnState.latestEpisode = Number(meta.latestEpisode);
        }

        function finishPlaybackBrowserReturn(context) {
            if (!playbackReturnState.browser || !context || !context.selected) return false;
            var Episode = window.LampaYaniEpisode;
            var value = Episode && Episode.valueOf ? Episode.valueOf(context.selected) : context.selected.number || context.selected.index;
            var current = Episode && Episode.number ? Episode.number(value) : Number(String(value || '').replace(',', '.'));
            var utils = window.LampaYaniUiUtils;
            var watched = context.selected.watched || {};
            var finished = utils && utils.isEpisodeFinished
                ? utils.isEpisodeFinished(watched.end_time || watched.time, context.selected.duration || watched.duration, watched)
                : Boolean(watched.completed || watched.finished);
            if (!finished || !isFinite(current) || !isFinite(playbackReturnState.latestEpisode) || current < playbackReturnState.latestEpisode) return false;
            var detail = playbackReturnState.detail;
            playbackReturnState.browser = false;
            playbackReturnState.latestEpisode = NaN;
            if (detail) {
                playbackReturnState.controller = detail.controller || 'content';
                playbackReturnState.element = detail.element || null;
                playbackReturnState.collection = detail.collection || null;
            }
            var activity = window.Lampa && Lampa.Activity && Lampa.Activity.active ? Lampa.Activity.active() : null;
            if (activity && activity.component === 'yani_playback_browser' && Lampa.Activity.backward) Lampa.Activity.backward();
            return true;
        }

        function playbackReturnSnapshot() {
            return {
                controller: playbackReturnState.controller || 'content',
                element: playbackReturnState.element,
                collection: playbackReturnState.collection
            };
        }

        function clearPlaybackReturn() {
            playbackReturnState.active = false;
            playbackReturnState.controller = 'content';
            playbackReturnState.element = null;
            playbackReturnState.collection = null;
            playbackReturnState.detail = null;
            playbackReturnState.browser = false;
            playbackReturnState.latestEpisode = NaN;
        }

        function restorePlaybackInteraction(snapshot, options) {
            snapshot = snapshot && snapshot.controller ? snapshot : playbackReturnSnapshot();
            options = options || {};
            var timeout = Math.max(0, Number(options.timeout) || 2400);
            var interval = Math.max(50, Number(options.interval) || 120);
            var deadline = Date.now() + timeout;
            var session = playbackReturnState.session;
            if (restoreTimer) clearTimeout(restoreTimer);
            function restore(delay, verifyOnly) {
                restoreTimer = setTimeout(function () {
                    restoreTimer = null;
                    if (playbackReturnState.session !== session || !playbackReturnState.active) return;
                    if (verifyOnly) {
                        var activeController = currentControllerName();
                        var expectedController = snapshot.controller && snapshot.controller !== 'select' ? snapshot.controller : 'content';
                        var activeFocus = document.querySelector('.selector.focus');
                        var focusInCollection = !snapshot.collection || !snapshot.collection.length ||
                            snapshot.collection[0] === activeFocus || snapshot.collection[0].contains(activeFocus);
                        if (activeController === expectedController && activeFocus && focusInCollection) {
                            clearPlaybackReturn();
                            return;
                        }
                    }
                    try {
                        var controller = snapshot.controller && snapshot.controller !== 'select' ? snapshot.controller : 'content';
                        if (window.Lampa && Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle(controller);
                        var element = snapshot.element;
                        if (!element || !document.documentElement.contains(element)) {
                            element = document.querySelector('.yani-detail .selector.focus') ||
                                document.querySelector('.yani-detail .selector') ||
                                document.querySelector('.selector.focus') || document.querySelector('.selector');
                        }
                        var collection = snapshot.collection;
                        if (!collection || !collection.length || !document.documentElement.contains(collection[0])) {
                            collection = element ? $(element).closest('.scroll, .yani-detail, .yani-home') : $('body');
                        }
                        if (collection && collection.length && Lampa.Controller && Lampa.Controller.collectionSet) {
                            Lampa.Controller.collectionSet(collection);
                        }
                        if (element && Lampa.Controller && Lampa.Controller.collectionFocus) {
                            Lampa.Controller.collectionFocus(element, collection);
                        }
                    } catch (error) {
                        console.warn('[YummyAnime] Could not restore playback navigation', error);
                    } finally {
                        if (playbackReturnState.session !== session) return;
                        if (Date.now() < deadline) restore(interval, true);
                        else clearPlaybackReturn();
                    }
                }, delay);
            }
            restore(0, false);
        }
        function showPlaybackSelect(params) {
            if (!window.Lampa || !Lampa.Select || !Lampa.Select.show) {
                restorePlaybackInteraction();
                return false;
            }
            params = Object.assign({}, params || {});
            var settled = false;
            var originalBack = params.onBack;
            var originalSelect = params.onSelect;
            var restoreOnBack = params.restoreOnBack !== false;
            delete params.restoreOnBack;
            // Some Lampa builds close Select by calling onBack even after a
            // choice. That used to restore the title card and kill the next
            // voice / episode / player window.
            params.onSelect = function (item) {
                settled = true;
                if (originalSelect) originalSelect(item);
            };
            params.onBack = function () {
                if (settled) return;
                if (originalBack) originalBack();
                if (restoreOnBack) restorePlaybackInteraction();
            };
            // Chained voice/episode/player windows own return focus themselves.
            params.yaniRestore = false;
            showYummySelect(params);
            return true;
        }

        function showYummyActions(card, originElement, originCollection) {
            if (!card || !card.yani_id) return;
            var originNode = originElement && originElement.jquery ? originElement[0] : originElement;
            var navigation = {
                controller: 'content',
                element: originNode || null,
                collection: originCollection && originCollection.length ? originCollection : null
            };
            var items = [
                {title: t('watch'), action: 'watch'},
                {title: t('yummy_details'), action: 'details'},
                {title: t('comments'), action: 'comments'}
            ];
            if (window.LampaYaniAuth && LampaYaniAuth.token()) {
                items = items.concat([
                    {title: t('favorite'), action: 'favorite'},
                    {title: listActionTitle(card, 'watching'), action: 'watching'},
                    {title: listActionTitle(card, 'planned'), action: 'planned'},
                    {title: listActionTitle(card, 'completed'), action: 'completed'},
                    {title: listActionTitle(card, 'dropped'), action: 'dropped'},
                    {title: listActionTitle(card, 'postponed'), action: 'postponed'}
                ], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (value) {
                    return {title: value + '/10', value: value};
                }));
            } else {
                items.push({title: t('login_name'), action: 'login'});
            }

            showYummySelect({
                title: t('actions'),
                items: items,
                onSelect: function (item) {
                    if (item.action === 'watch') {
                        beginPlaybackNavigation(originElement, originCollection);
                        return openVideos(card);
                    }
                    if (item.action === 'details') return openYummyDetail(card, false);
                    if (item.action === 'comments') return commentsMenu(card.yani_id, 0, [], navigation);
                    if (item.action === 'login') return openSettingsLogin();
                    if (!window.LampaYaniAuth || !LampaYaniAuth.token()) return Lampa.Noty.show(t('login_required'));
                    var action = item.action === 'favorite' ? LampaYaniApi.addFavorite(card.yani_id) : item.action ? LampaYaniApi.addToList(card.yani_id, item.action) : LampaYaniApi.rate(card.yani_id, item.value);
                    action.then(function () {
                        if (item.action === 'favorite') card.yani_is_favorite = true;
                        else if (item.action) card.yani_list_id = {watching: 0, planned: 1, completed: 2, dropped: 3, postponed: 5}[item.action];
                        addCardListBadge(null, card);
                        syncCardOverlayLayout(null, card);
                        Lampa.Noty.show(t('saved'));
                    }).catch(function (error) {
                        console.error('[YummyAnime]', error);
                        Lampa.Noty.show(t('save_error'));
                    });
                }
            }, navigation);
        }

        function isAbortError(error) {
            return Boolean(error && (error.name === 'AbortError' || /aborted/i.test(String(error && error.message || ''))));
        }

        function loadVideosForPlayback(id) {
            return loadVideos(id).catch(function (error) {
                if (!isAbortError(error)) throw error;
                return loadVideos(id);
            });
        }

        function groupPart(value) {
            return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
        }

        function voiceGroupPart(value) {
            var normalized = groupPart(value).replace(/^\ufeff/, '');
            var subtitles = /^(субтитры|sub)(?:\s+|$)/.test(normalized) || /(?:\.|\s)subtitles?$/.test(normalized);
            var name = normalized
                .replace(/^(озвучка|дубляж|dub|dubbing|субтитры|sub)\s+/, '')
                .replace(/(?:\.|\s)subtitles?$/, '')
                .replace(/[\s_-]+/g, '');
            if (name === 'jam' || name === 'jamclub') return (subtitles ? 'subtitles|' : 'voice|') + 'jamclub';
            return normalized;
        }

        function groupVideos(videos) {
            var groups = {};
            (videos || []).forEach(function (video) {
                var data = LampaYaniUiUtils.videoData(video);
                var title = data.dubbing || data.translation || data.voice || data.player || t('source');
                var source = LampaYaniUiUtils.videoHost(videoSourceUrl(video));
                // Quality belongs to an episode, not to a dubbing/source. The
                // same source can expose different quality labels per episode;
                // using quality in this key used to split e.g. 2 episodes out
                // of a 12-episode group into a separate picker entry.
                var provider = data.player_id || data.player || data.source || data.service || source;
                var key = voiceGroupPart(title) + '|' + groupPart(provider);
                if (!groups[key]) {
                    groups[key] = {
                        title: title,
                        player: data.player || data.source || data.service || '',
                        quality: videoQualityLabel(video),
                        source: source,
                        videos: [],
                        episodeKeys: {},
                        latestEpisode: '',
                        latestEpisodeNumber: NaN,
                        latestEpisodeDate: 0,
                        unavailable: true
                    };
                }
                groups[key].videos.push(video);
                if (!videoTemporarilyUnavailable(video)) groups[key].unavailable = false;
                var Episode = window.LampaYaniEpisode;
                var episodeKey = Episode && Episode.key && Episode.valueOf
                    ? Episode.key(Episode.valueOf(video))
                    : String(video.number || video.index || '').trim();
                if (episodeKey) groups[key].episodeKeys[episodeKey] = true;
                var episodeValue = Episode && Episode.valueOf
                    ? Episode.valueOf(video)
                    : String(video.number || video.episode || video.index || '').trim();
                var episodeNumber = Episode && Episode.number
                    ? Episode.number(episodeValue)
                    : Number(String(episodeValue).replace(',', '.'));
                var episodeDate = Number(video.date || video.created_at || video.updated_at || 0);
                var currentNumber = groups[key].latestEpisodeNumber;
                if ((isFinite(episodeNumber) && (!isFinite(currentNumber) || episodeNumber > currentNumber)) ||
                    (!isFinite(episodeNumber) && !isFinite(currentNumber) && episodeDate >= groups[key].latestEpisodeDate)) {
                    groups[key].latestEpisode = episodeValue;
                    groups[key].latestEpisodeNumber = episodeNumber;
                    groups[key].latestEpisodeDate = episodeDate;
                }
            });
            Object.keys(groups).forEach(function (key) {
                groups[key].episodeCount = Object.keys(groups[key].episodeKeys).length || groups[key].videos.length;
            });
            return groups;
        }

        function browserEpisodes(group) {
            var Episode = window.LampaYaniEpisode;
            function valueOf(video) {
                return Episode && Episode.valueOf
                    ? Episode.valueOf(video)
                    : String(video && (video.number || video.episode || video.index) || '').trim();
            }
            function numberOf(video) {
                return Episode && Episode.number
                    ? Episode.number(valueOf(video))
                    : Number(String(valueOf(video)).replace(',', '.'));
            }
            var videos = (group && group.videos || []).slice().sort(function (a, b) {
                if (videoTemporarilyUnavailable(a) !== videoTemporarilyUnavailable(b)) return videoTemporarilyUnavailable(a) ? 1 : -1;
                var numberA = numberOf(a);
                var numberB = numberOf(b);
                if (isFinite(numberA) && isFinite(numberB) && numberA !== numberB) return numberA - numberB;
                if (isFinite(numberA) !== isFinite(numberB)) return isFinite(numberA) ? -1 : 1;
                if (!allohaIframeEnabled()) {
                    var playableA = videoPlaybackPriority(a, group);
                    var playableB = videoPlaybackPriority(b, group);
                    if (playableA !== playableB) return playableB - playableA;
                }
                return Number(a.index || 0) - Number(b.index || 0);
            });
            if (Episode && Episode.key && Episode.valueOf) return uniqueEpisodes(videos);
            var seen = {};
            return videos.filter(function (video, index) {
                var value = valueOf(video);
                var key = value ? String(value).replace(',', '.').replace(/^0+(?=\d)/, '') : 'video:' + String(video && (video.video_id || video.id) || index);
                if (seen[key]) return false;
                seen[key] = true;
                return true;
            });
        }

        function openVideos(card, resume) {
            beginPlaybackNavigation();
            if (!card || !card.yani_id) {
                Lampa.Noty.show(t('no_videos'));
                restorePlaybackInteraction();
                return;
            }
            if (Lampa.Loading && Lampa.Loading.start) Lampa.Loading.start();
            enrichEpisodeTitles(card);
            // Warm the filler/recap marks while the viewer picks a dubbing, so
            // the episode list rarely has to wait for them.
            episodeFlags(card);

            loadVideosForPlayback(card.yani_id).then(function (payload) {
                return withExtraVideos(card, payload).catch(function () { return payload; });
            }).then(function (payload) {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                var videos = payload && payload.response ? payload.response : payload;
                videos = (Array.isArray(videos) ? videos : []).filter(function (video) {
                    return video && videoSourceUrl(video);
                });
                videos.forEach(function (video) {
                    // Keep one normalized field for all player implementations.
                    video.iframe_url = videoSourceUrl(video);
                });
                if (!videos.length) {
                    Lampa.Noty.show(t('no_videos'));
                    restorePlaybackInteraction();
                    return;
                }

                var groups = groupVideos(videos);

                var voices = Object.keys(groups).map(function (key) {
                    var group = groups[key];
                    var sourceName = group.player && group.player !== group.title ? group.player : '';
                    return {
                        title: group.title + (sourceName ? ' · ' + sourceName : ''),
                        subtitle: [voiceOptionSubtitle(group), groupTemporarilyUnavailable(group) ? t('source_temporarily_unavailable') : ''].filter(Boolean).join(' · '),
                        unavailable: groupTemporarilyUnavailable(group),
                        group: group
                    };
                }).filter(function (voice) {
                    return isPlaybackSourceEnabled(playbackSourceId(voice.group));
                });
                if (!voices.length) {
                    Lampa.Noty.show(t('no_enabled_sources'));
                    restorePlaybackInteraction();
                    return;
                }
                var preferredPlayer = getPreferredPlayer();
                voices.sort(function (a, b) {
                    if (!allohaIframeEnabled()) {
                        var playableA = groupPlaybackPriority(a.group);
                        var playableB = groupPlaybackPriority(b.group);
                        if (playableA !== playableB) return playableB - playableA;
                    }
                    var preferredA = playerMatchesPreference(a.group, preferredPlayer) ? 1 : 0;
                    var preferredB = playerMatchesPreference(b.group, preferredPlayer) ? 1 : 0;
                    return preferredB - preferredA || a.title.localeCompare(b.title);
                });
                if (voices.length && playerMatchesPreference(voices[0].group, preferredPlayer)) voices[0].title = '★ ' + voices[0].title;

                voices.forEach(function (voice) {
                    var sourceId = playbackSourceId(voice.group);
                    voice.sourceId = sourceId || String(voice.group.player || voice.group.source || 'other').toLowerCase();
                    voice.sourceTitle = playbackSourceLabel(sourceId) || voice.group.player || voice.group.source || voice.sourceId;
                    voice.kind = window.LampaYaniUiUtils && LampaYaniUiUtils.translationKind
                        ? LampaYaniUiUtils.translationKind(voice.group.title)
                        : 'voices';
                    voice.episodeCount = voice.group.episodeCount;
                    voice.episodes = browserEpisodes(voice.group);
                });
                function playbackAlternatives(selected) {
                    return voices.filter(function (voice) { return voice !== selected && !voice.unavailable; }).map(function (voice) {
                        return {
                            title: String(voice.title || voice.group && voice.group.title || '').replace(/^[★▶]\s*/, ''),
                            group: voice.group,
                            videos: voice.episodes,
                            unavailable: voice.unavailable,
                            launch: function (video) {
                                rememberPlayer(voice.group);
                                launchVideo(card, voice.group, voice.episodes, applySavedPlaybackPosition(card, video), {
                                    alternatives: playbackAlternatives(voice)
                                });
                            }
                        };
                    });
                }

                var preferred = deps.titleSource && deps.titleSource(card);
                var matches = preferred ? voices.filter(function (voice) {
                    return !voice.unavailable && voice.sourceId === preferred.id;
                }) : [];
                var confirmed = matches.filter(function (voice) {
                    return normalizeVoiceName(voice.group.title) === normalizeVoiceName(preferred.voice);
                })[0] || matches[0];

                if (resume) {
                    var playback = card.yani_resume || getPlayback(card.yani_id);
                    var resumeVoice = playback && voices.filter(function (voice) {
                        if (voice.unavailable) return false;
                        if (playback.video_id && voice.group.videos.some(function (video) {
                            return String(video.video_id || video.id || '') === String(playback.video_id);
                        })) return true;
                        return playerMatchesPreference(voice.group, playback.player);
                    })[0];
                    if (confirmed && playback && confirmed.episodes.some(function (video) {
                        return !videoTemporarilyUnavailable(video) && window.LampaYaniEpisode.same(window.LampaYaniEpisode.valueOf(video), playback.number);
                    })) resumeVoice = confirmed;
                    var resumePlaylist = resumeVoice && uniqueEpisodes(resumeVoice.group.videos);
                    var resumeVideo = resumePlaylist && resumePlaylist.filter(function (video) {
                        if (playback.video_id && String(video.video_id || video.id || '') === String(playback.video_id)) return true;
                        return window.LampaYaniEpisode.same(window.LampaYaniEpisode.valueOf(video), playback.number);
                    })[0];
                    if (resumeVideo) {
                        resumeVideo.watched = resumeVideo.watched || {};
                        resumeVideo.watched.end_time = Math.max(Number(resumeVideo.watched.end_time || 0), Number(playback.time || 0));
                        if (!resumeVideo.duration && playback.duration) resumeVideo.duration = Number(playback.duration);
                        rememberPlayer(resumeVoice.group);
                        return launchVideo(card, resumeVoice.group, resumePlaylist, resumeVideo, {
                            alternatives: playbackAlternatives(resumeVoice)
                        });
                    }
                }

                var selectedVoice = confirmed ? voices.indexOf(confirmed) : markLastWatchedVoice(voices, card);
                if (confirmed) confirmed.selected = true;
                if (openPlaybackBrowser({
                    card: card,
                    voices: voices,
                    selectedVoice: selectedVoice >= 0 ? voices[selectedVoice] : null,
                    selectedSource: selectedVoice >= 0 ? voices[selectedVoice].sourceId : voices[0].sourceId,
                    playback: card.yani_resume || getPlayback(card.yani_id),
                    onVoice: function (item) {
                        rememberPlayer(item.group);
                        enrichEpisodeTitles(card, item.group);
                    },
                    onEpisode: function (item, video, returnMeta) {
                        rememberPlayer(item.group);
                        setPlaybackBrowserReturn(returnMeta);
                        launchVideo(card, item.group, item.episodes, applySavedPlaybackPosition(card, video), {
                            alternatives: playbackAlternatives(item)
                        });
                    },
                    onProgress: function (video, returnMeta) {
                        setPlaybackBrowserReturn(returnMeta);
                        showProgressActions(card, videos, video);
                    },
                    onUnavailable: unavailableNotice,
                    onBack: clearPlaybackReturn
                })) return;
                if (voices.length === 1 && !voices[0].unavailable) {
                    rememberPlayer(voices[0].group);
                    enrichEpisodeTitles(card, voices[0].group);
                    return chooseEpisode(card, voices[0].group, videos);
                }
                showPlaybackSelect({
                    title: t('choose_voice'),
                    items: voices,
                    selected: selectedVoice >= 0 ? selectedVoice : 0,
                    onFocus: enrichVoiceOptionQuality,
                    onSelect: function (item) {
                        if (item.unavailable) return unavailableNotice();
                        rememberPlayer(item.group);
                        enrichEpisodeTitles(card, item.group);
                        chooseEpisode(card, item.group, videos, playbackAlternatives(item));
                    }
                });
            }).catch(function (error) {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                console.error('[YummyAnime Videos]', error);
                Lampa.Noty.show(t('videos_load_error'));
                restorePlaybackInteraction();
            });
        }

        function uniqueEpisodes(videos) {
            var seen = {};
            return videos.filter(function (video, index) {
                var key = window.LampaYaniEpisode.key(window.LampaYaniEpisode.valueOf(video)) || 'video:' + String(video.video_id || video.id || index);
                if (seen[key]) return false;
                seen[key] = true;
                return true;
            });
        }

        function episodeHasProgress(video) {
            var watched = video && video.watched;
            return Boolean(watched && (Number(watched.end_time || watched.time || 0) > 0 || watched.completed || watched.finished));
        }

        function resettableEpisodes(card, videos) {
            var playback = card && (card.yani_resume || getPlayback(card.yani_id));
            var items = [];
            var seen = {};
            (videos || []).forEach(function (video) {
                var value = window.LampaYaniEpisode.valueOf(video);
                var key = window.LampaYaniEpisode.key(value);
                if (!key || seen[key]) return;
                var local = playback && (Number(playback.time || 0) > 0 && window.LampaYaniEpisode.same(playback.number, value) ||
                    playback.finished_episodes && playback.finished_episodes[key] ||
                    playback.half_watched_episodes && playback.half_watched_episodes[key]);
                if (!local && !episodeHasProgress(video)) return;
                seen[key] = true;
                items.push({title: t('episode') + ' ' + value, episode: value, video: video});
            });
            return items;
        }

        function resetEpisode(card, allVideos, item) {
            var affected = (allVideos || []).filter(function (video) {
                return window.LampaYaniEpisode.same(window.LampaYaniEpisode.valueOf(video), item.episode);
            });
            if (!affected.length && item.video) affected = [item.video];
            if (Lampa.Loading && Lampa.Loading.start) Lampa.Loading.start();
            Promise.resolve(clearEpisodeProgress(card, affected)).then(function () {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                Lampa.Noty.show(t('episode_progress_cleared'));
                restorePlaybackInteraction();
            }).catch(function (error) {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                console.warn('[YummyAnime] Episode progress reset failed', error);
                Lampa.Noty.show(t('episode_progress_clear_error'));
                restorePlaybackInteraction();
            });
        }

        function episodesThrough(videos, targetEpisode) {
            var target = window.LampaYaniEpisode.number(targetEpisode);
            return (videos || []).filter(function (video) {
                var number = window.LampaYaniEpisode.number(window.LampaYaniEpisode.valueOf(video));
                return isFinite(number) && isFinite(target) && number <= target;
            });
        }

        function batchEpisodeProgress(card, allVideos, item, watched) {
            var affected = episodesThrough(allVideos, item.episode);
            if (!affected.length) return;
            if (Lampa.Loading && Lampa.Loading.start) Lampa.Loading.start();
            var operation = watched ? markEpisodesWatched(card, affected) : clearEpisodeProgress(card, affected);
            Promise.resolve(operation).then(function () {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                Lampa.Noty.show(t(watched ? 'episodes_marked_watched' : 'episodes_progress_cleared'));
                restorePlaybackInteraction();
            }).catch(function (error) {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                console.warn('[YummyAnime] Batch episode progress update failed', error);
                Lampa.Noty.show(t('episodes_progress_update_error'));
                restorePlaybackInteraction();
            });
        }

        // The same actions for the playback browser: for one episode (a long
        // press on it) or, without one, for an episode chosen from a list.
        function showProgressActions(card, allVideos, video) {
            if (!video) {
                var resetItems = resettableEpisodes(card, allVideos);
                if (!resetItems.length) return showWatchedManagement(card, allVideos);
                return showPlaybackSelect({
                    title: t('manage_watched_episodes'),
                    items: [
                        {title: t('manage_watched_episodes'), subtitle: t('manage_watched_episodes_description'), action: 'watched'},
                        {title: t('reset_episode_progress'), subtitle: t('reset_episode_progress_description'), action: 'reset'}
                    ],
                    onSelect: function (item) {
                        if (item.action === 'watched') return showWatchedManagement(card, allVideos);
                        showPlaybackSelect({
                            title: t('reset_episode_progress'),
                            items: resetItems,
                            onSelect: function (resetItem) { resetEpisode(card, allVideos, resetItem); }
                        });
                    }
                });
            }
            var episode = window.LampaYaniEpisode.valueOf(video);
            var through = t('through_episode').replace('{episode}', episode);
            var items = [];
            // "Through" needs an order: joined episodes ("221-222") have none.
            if (isFinite(window.LampaYaniEpisode.number(episode))) {
                items.push({title: t('mark_watched_short'), subtitle: through, action: 'mark'});
                items.push({title: t('clear_watched_short'), subtitle: through, action: 'clear'});
            }
            items.push({title: t('reset_episode_progress'), subtitle: t('episode') + ' ' + episode, action: 'reset'});
            return showPlaybackSelect({
                title: t('episode') + ' ' + episode,
                items: items,
                onSelect: function (item) {
                    if (item.action === 'reset') return resetEpisode(card, allVideos, {episode: episode, video: video});
                    batchEpisodeProgress(card, allVideos, {episode: episode}, item.action === 'mark');
                }
            });
        }

        function showWatchedManagement(card, allVideos) {
            var targets = uniqueEpisodes((allVideos || []).filter(function (video) {
                return isFinite(window.LampaYaniEpisode.number(window.LampaYaniEpisode.valueOf(video)));
            })).sort(function (left, right) {
                return window.LampaYaniEpisode.number(window.LampaYaniEpisode.valueOf(left)) -
                    window.LampaYaniEpisode.number(window.LampaYaniEpisode.valueOf(right));
            }).map(function (video) {
                var episode = window.LampaYaniEpisode.valueOf(video);
                return {title: t('through_episode').replace('{episode}', episode), episode: episode};
            });
            if (!targets.length) return;
            showPlaybackSelect({
                title: t('manage_watched_episodes'),
                items: [
                    {title: t('mark_watched_through'), action: 'mark'},
                    {title: t('clear_watched_through'), action: 'clear'}
                ],
                onSelect: function (action) {
                    showPlaybackSelect({
                        title: t(action.action === 'mark' ? 'mark_watched_through' : 'clear_watched_through'),
                        items: targets,
                        onSelect: function (target) {
                            batchEpisodeProgress(card, allVideos, target, action.action === 'mark');
                        }
                    });
                }
            });
        }

        function chooseEpisode(card, group, allVideos, alternatives) {
            var videos = group.videos.slice().sort(function (a, b) {
                if (videoTemporarilyUnavailable(a) !== videoTemporarilyUnavailable(b)) return videoTemporarilyUnavailable(a) ? 1 : -1;
                var numberA = window.LampaYaniEpisode.number(window.LampaYaniEpisode.valueOf(a));
                var numberB = window.LampaYaniEpisode.number(window.LampaYaniEpisode.valueOf(b));
                if (isFinite(numberA) && isFinite(numberB) && numberA !== numberB) return numberA - numberB;
                if (isFinite(numberA) !== isFinite(numberB)) return isFinite(numberA) ? -1 : 1;
                if (!allohaIframeEnabled()) {
                    var playableA = videoPlaybackPriority(a, group);
                    var playableB = videoPlaybackPriority(b, group);
                    if (playableA !== playableB) return playableB - playableA;
                }
                if (isFinite(numberA) && isFinite(numberB)) return numberA - numberB;
                return Number(a.index || 0) - Number(b.index || 0);
            });
            videos = uniqueEpisodes(videos);
            allVideos = Array.isArray(allVideos) ? allVideos : group.videos;
            var resetItems = resettableEpisodes(card, allVideos);
            if (videos.length === 1 && !resetItems.length && !videoTemporarilyUnavailable(videos[0])) return launchVideo(card, group, videos, applySavedPlaybackPosition(card, videos[0]), {alternatives: alternatives});
            // The marks are a hint, not worth holding the list for: a slow or
            // failed request shows the episodes without them.
            var flagsReady = Promise.race([
                Promise.resolve(episodeFlags(card)).catch(function () { return {}; }),
                new Promise(function (resolve) { setTimeout(function () { resolve({}); }, EPISODE_FLAGS_WAIT_MS); })
            ]);
            if (Lampa.Loading && Lampa.Loading.start) Lampa.Loading.start();
            flagsReady.then(function (flags) {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                showEpisodeList(card, group, videos, allVideos, resetItems, flags || {}, alternatives);
            });
        }

        function episodeFlagLabel(flags, video) {
            var number = window.LampaYaniEpisode.number(window.LampaYaniEpisode.valueOf(video));
            var mark = isFinite(number) ? flags[String(number)] : null;
            if (!mark) return '';
            var labels = [];
            if (mark.filler) labels.push(t('episode_filler'));
            if (mark.recap) labels.push(t('episode_recap'));
            return labels.join(' · ');
        }

        function showEpisodeList(card, group, videos, allVideos, resetItems, flags, alternatives) {
            if (videos.length > EPISODE_RANGE_THRESHOLD) {
                showEpisodeRanges(card, group, videos, allVideos, resetItems, flags, alternatives);
                return;
            }
            var episodes = videos.map(function (video) {
                var item = {title: episodeOptionTitle(card, video), video: video};
                var flagLabel = episodeFlagLabel(flags, video);
                if (flagLabel) item.subtitle = flagLabel;
                if (videoTemporarilyUnavailable(video)) item.subtitle = [item.subtitle, t('source_temporarily_unavailable')].filter(Boolean).join(' · ');
                item.unavailable = videoTemporarilyUnavailable(video);
                return item;
            });
            if (resetItems.length) {
                episodes.push({
                    title: t('reset_episode_progress'),
                    subtitle: t('reset_episode_progress_description'),
                    action: 'reset'
                });
            }
            episodes.push({
                title: t('manage_watched_episodes'),
                subtitle: t('manage_watched_episodes_description'),
                action: 'watched'
            });
            showPlaybackSelect({
                title: t('choose_episode') + ' · ' + group.title,
                items: episodes,
                onSelect: function (item) {
                    if (item.action === 'reset') {
                        return showPlaybackSelect({
                            title: t('reset_episode_progress'),
                            items: resetItems,
                            onSelect: function (resetItem) { resetEpisode(card, allVideos, resetItem); }
                        });
                    }
                    if (item.action === 'watched') return showWatchedManagement(card, allVideos);
                    if (item.unavailable) return unavailableNotice();
                    launchVideo(card, group, videos, applySavedPlaybackPosition(card, item.video), {alternatives: alternatives});
                }
            });
        }

        function showEpisodeRanges(card, group, videos, allVideos, resetItems, flags, alternatives) {
            var items = [];
            var saved = card && (card.yani_resume || getPlayback(card.yani_id));
            var savedIndex = -1;
            if (saved && saved.number !== undefined && saved.number !== null && saved.number !== '') {
                savedIndex = videos.findIndex(function (video) {
                    return window.LampaYaniEpisode.same(window.LampaYaniEpisode.valueOf(video), saved.number);
                });
            }
            if (savedIndex >= 0) {
                items.push({
                    title: t('episode_jump_saved').replace('{episode}', window.LampaYaniEpisode.valueOf(videos[savedIndex])),
                    subtitle: t('episode_jump_saved_description'),
                    start: Math.floor(savedIndex / EPISODE_RANGE_SIZE) * EPISODE_RANGE_SIZE,
                    selectedIndex: savedIndex % EPISODE_RANGE_SIZE
                });
            }
            for (var start = 0; start < videos.length; start += EPISODE_RANGE_SIZE) {
                var page = videos.slice(start, start + EPISODE_RANGE_SIZE);
                items.push({
                    title: episodeRangeTitle(page),
                    subtitle: t('episode_range_count').replace('{count}', page.length),
                    start: start
                });
            }
            if (resetItems.length) {
                items.push({
                    title: t('reset_episode_progress'),
                    subtitle: t('reset_episode_progress_description'),
                    action: 'reset'
                });
            }
            items.push({
                title: t('manage_watched_episodes'),
                subtitle: t('manage_watched_episodes_description'),
                action: 'watched'
            });
            showPlaybackSelect({
                title: t('choose_episode') + ' · ' + group.title,
                items: items,
                selected: 0,
                onSelect: function (item) {
                    if (item.action === 'reset') {
                        return showPlaybackSelect({
                            title: t('reset_episode_progress'),
                            items: resetItems,
                            onSelect: function (resetItem) { resetEpisode(card, allVideos, resetItem); },
                            onBack: function () { showEpisodeRanges(card, group, videos, allVideos, resetItems, flags, alternatives); },
                            restoreOnBack: false
                        });
                    }
                    if (item.action === 'watched') return showWatchedManagement(card, allVideos);
                    var startAt = Number(item.start || 0);
                    showEpisodeRange(card, group, videos.slice(startAt, startAt + EPISODE_RANGE_SIZE), videos, allVideos, resetItems, flags, {
                        alternatives: alternatives,
                        selected: Number(item.selectedIndex || 0),
                        onBack: function () { showEpisodeRanges(card, group, videos, allVideos, resetItems, flags, alternatives); }
                    });
                }
            });
        }

        function showEpisodeRange(card, group, visibleVideos, playlist, allVideos, resetItems, flags, options) {
            options = options || {};
            var episodes = visibleVideos.map(function (video) {
                var item = {title: episodeOptionTitle(card, video), video: video};
                var flagLabel = episodeFlagLabel(flags, video);
                if (flagLabel) item.subtitle = flagLabel;
                if (videoTemporarilyUnavailable(video)) item.subtitle = [item.subtitle, t('source_temporarily_unavailable')].filter(Boolean).join(' · ');
                item.unavailable = videoTemporarilyUnavailable(video);
                return item;
            });
            showPlaybackSelect({
                title: episodeRangeTitle(visibleVideos) + ' · ' + group.title,
                items: episodes,
                selected: Number(options.selected || 0),
                onBack: options.onBack,
                restoreOnBack: false,
                onSelect: function (item) {
                    if (item.unavailable) return unavailableNotice();
                    launchVideo(card, group, playlist, applySavedPlaybackPosition(card, item.video), {alternatives: options.alternatives});
                }
            });
        }

        function episodeRangeTitle(videos) {
            if (!videos || !videos.length) return t('choose_episode');
            return t('episode_range')
                .replace('{from}', window.LampaYaniEpisode.valueOf(videos[0]))
                .replace('{to}', window.LampaYaniEpisode.valueOf(videos[videos.length - 1]));
        }

        function showDirectPlaybackOptions(card, current, playlist, options) {
            // An automatic episode change must never interrupt viewing with a
            // dialog: playback simply continues where it already was.
            // After the external player finished an episode the next one goes
            // back to that player.
            var target = options && options.externalAdvance ? 'external' : options && options.autoAdvance ? 'internal' : playbackTargetPreference();
            var canExternal = androidExternalPlayerAvailable();
            // The LG player sends no headers of ours, so a source that refuses
            // a request without them (Aksor, Sibnet) cannot play there.
            if (canExternal && externalPlayerKind() === 'webos' && needsRequestHeaders(current)) canExternal = false;
            if (target === 'external' && !canExternal) target = 'internal';
            if (target === 'external') return openExternalPlayer(current, playlist, card);
            if (target === 'internal') {
                if (playInternalPlayer(current, playlist)) return true;
                Lampa.Noty.show(t('internal_player_unavailable'));
                restorePlaybackInteraction();
                return true;
            }
            if (!Lampa.Select || !Lampa.Select.show) return false;
            // Android offers its installed player apps and webOS the TV's own
            // system player. Tizen / browsers should not be offered an option
            // that cannot work on those platforms.
            var items = [];
            if (canExternal) {
                var webOsPlayer = externalPlayerKind() === 'webos';
                items.push({
                    title: t(webOsPlayer ? 'watch_webos_player' : 'watch_external_player'),
                    subtitle: t(webOsPlayer ? 'watch_webos_player_description' : 'watch_external_player_description'),
                    action: 'external'
                });
            }
            items.push({title: t('watch_internal_lampa'), subtitle: t('watch_internal_lampa_description'), action: 'internal'});
            if (items.length === 1) {
                if (playInternalPlayer(current, playlist)) return true;
                Lampa.Noty.show(t('internal_player_unavailable'));
                restorePlaybackInteraction();
                return true;
            }
            showPlaybackSelect({
                title: t('choose_playback'),
                items: items,
                onSelect: function (item) {
                    if (item && item.action === 'internal') {
                        if (playInternalPlayer(current, playlist)) return;
                        Lampa.Noty.show(t('internal_player_unavailable'));
                        restorePlaybackInteraction();
                        return;
                    }
                    if (openExternalPlayer(current, playlist, card)) return;
                    if (playInternalPlayer(current, playlist)) return;
                    Lampa.Noty.show(current.url);
                    restorePlaybackInteraction();
                }
            });
            return true;
        }

        function openTitlePlaybackOptions(card) {
            var yummyTvUrl = yummyTvEnabled() ? LampaYaniUiUtils.yummyTvDetailsUrl(yummyTvAnimeId(card)) : '';
            if (!yummyTvUrl || !Lampa.Select || !Lampa.Select.show) {
                openVideos(card, false);
                return;
            }

            showPlaybackSelect({
                title: t('choose_playback'),
                items: [
                    {title: t('watch_in_player'), subtitle: t('watch_in_player_description'), action: 'player'},
                    {title: t('watch_in_yummytv'), subtitle: t('watch_in_yummytv_description'), action: 'yummytv'}
                ],
                onSelect: function (item) {
                    if (item && item.action === 'yummytv') {
                        if (!openYummyTv(card)) restorePlaybackInteraction();
                        return;
                    }
                    openVideos(card, false);
                }
            });
        }

        return {
            playbackReturnState: playbackReturnState,
            videoSourceUrl: videoSourceUrl,
            playerKey: playerKey,
            beginPlaybackNavigation: beginPlaybackNavigation,
            playbackReturnSnapshot: playbackReturnSnapshot,
            setPlaybackBrowserReturn: setPlaybackBrowserReturn,
            finishPlaybackBrowserReturn: finishPlaybackBrowserReturn,
            clearPlaybackReturn: clearPlaybackReturn,
            restorePlaybackInteraction: restorePlaybackInteraction,
            showPlaybackSelect: showPlaybackSelect,
            showYummyActions: showYummyActions,
            openVideos: openVideos,
            chooseEpisode: chooseEpisode,
            showDirectPlaybackOptions: showDirectPlaybackOptions,
            openTitlePlaybackOptions: openTitlePlaybackOptions,
            groupVideos: groupVideos
        };
    }

    window.LampaYaniPlaybackMenu = {create: create};
}(window));
