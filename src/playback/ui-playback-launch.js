(function (window) {
    'use strict';

    // Starts an episode: resolves its stream, follows the Alloha and
    // embedded-page policies, and hands it to the internal Lampa player,
    // the webOS system player or an external one.

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (name) { return name; };
        // "filler" / "recap" of an episode, empty until the marks are loaded.
        var episodeMark = deps.episodeMark || function () { return ''; };
        var loadEpisodeMarks = deps.loadEpisodeMarks || function () { return Promise.resolve(); };
        var videoData = deps.videoData;
        var findStandardLampaCard = deps.findStandardLampaCard;
        var playbackReturnState = deps.playbackReturnState;
        var videoSourceUrl = deps.videoSourceUrl;
        var playbackReturnSnapshot = deps.playbackReturnSnapshot;
        var restorePlaybackInteraction = deps.restorePlaybackInteraction;
        var showPlaybackSelect = deps.showPlaybackSelect;
        var showDirectPlaybackOptions = deps.showDirectPlaybackOptions;
        var rememberPlayback = deps.rememberPlayback;
        var syncServerProgress = deps.syncServerProgress;
        var openExternalUri = deps.openExternalUri;
        var openAndroidAppUri = deps.openAndroidAppUri;
        var showExternalPlaybackOptions = deps.showExternalPlaybackOptions;
        var openExternalVideo = deps.openExternalVideo;
        var prepareExternalRestore = deps.prepareExternalRestore;
        var cancelExternalRestore = deps.cancelExternalRestore;
        var isAndroidPlatform = deps.isAndroidPlatform;
        var isWebOsPlatform = deps.isWebOsPlatform;
        var usesEmbeddedRemote = deps.usesEmbeddedRemote || function () { return false; };
        // The viewer's dubbings for a title, best first, and the one last chosen
        // in YummyPlayer itself.
        var preferredVoices = deps.preferredVoices || function () { return []; };
        var yummyAudioMemory = deps.yummyAudioMemory || {get: function () { return ''; }, set: function () {}};
        var playbackWatcherApi = deps.playbackWatcherApi;
        var updatePlaybackProgress = deps.updatePlaybackProgress || function () {};
        var stopPlaybackWatcher = deps.stopPlaybackWatcher;
        var flushPlaybackProgress = deps.flushPlaybackProgress;
        var destroySkipPrompt = deps.destroySkipPrompt;
        var startPlaybackWatcher = deps.startPlaybackWatcher;
        var videoStreamHeaders = deps.videoStreamHeaders;
        var videoStreamQualities = deps.videoStreamQualities;
        var isExternalPlayableUrl = deps.isExternalPlayableUrl;
        var externalPlayablePlaylist = deps.externalPlayablePlaylist;
        var isAllohaUrl = deps.isAllohaUrl;
        var isVkPlaybackSource = deps.isVkPlaybackSource;
        var isSibnetPlaybackSource = deps.isSibnetPlaybackSource;
        var isCvhPlaybackSource = deps.isCvhPlaybackSource;

        // Stream sources that already carry a direct Alloha stream and must not be
        // routed through the Alloha policy a second time.
        var ALLOHA_RESOLVED_SOURCES = ['lampac-alloha', 'yani-resolver'];
        var lampaHistoryPending = {};

        // Where the site's CVH page cannot work, it would only stay black at 0:00:
        // - Lampa started from a file:// page (the LG webOS app): the site
        //   allows its page in frames of web pages only (frame-ancestors *,
        //   which does not cover file:), so the frame is refused;
        // - a browser older than Chromium 80: CVH's player script uses `??`
        //   and does not even parse. A refusal to evaluate code at all (a
        //   content policy) says nothing about the syntax, so only a
        //   SyntaxError counts against the device.
        var cvhPageSupport = null;
        function cvhPagePlayable() {
            if (cvhPageSupport !== null) return cvhPageSupport;
            if (window.location && window.location.protocol === 'file:') return (cvhPageSupport = false);
            try {
                (new Function('var a = null; return a ?? 1;'))();
                cvhPageSupport = true;
            } catch (error) {
                cvhPageSupport = !(error && error.name === 'SyntaxError');
            }
            return cvhPageSupport;
        }

        function lampaHistoryEnabled() {
            if (!Lampa.Storage || !Lampa.Storage.get) return true;
            var value = Lampa.Storage.get('yani_add_to_lampa_history', true);
            return value !== false && value !== 'false' && value !== 0 && value !== '0';
        }

        function addToLampaHistory(card) {
            if (!lampaHistoryEnabled() || !card || !card.yani_id || !Lampa.Favorite || !Lampa.Favorite.add) return;
            var key = String(card.yani_id);
            if (lampaHistoryPending[key]) return;

            // Lampa history must contain a real native card. Saving a YummyAnime id
            // as if it were a TMDB id creates a history item that cannot be opened.
            // Resolve in the background so starting playback is never delayed.
            lampaHistoryPending[key] = Promise.resolve().then(function () {
                return findStandardLampaCard(card);
            }).then(function (match) {
                if (!lampaHistoryEnabled() || !match || !match.card || !match.card.id || match.choices) return;
                var nativeCard = Object.assign({}, match.card);
                nativeCard.source = nativeCard.source || 'tmdb';
                Lampa.Favorite.add('history', nativeCard);
            }).catch(function (error) {
                console.warn('[YummyAnime] Could not add title to Lampa history', error);
            }).then(function () {
                delete lampaHistoryPending[key];
            });
        }

        function offerRecovery(context, reason) {
            var selected = context.selected;
            var group = context.group;
            if (deps.recordSource) deps.recordSource(context, false);
            if (!showPlaybackSelect || !deps.sourceId) {
                Lampa.Noty.show(reason || t('stream_failed'));
                restorePlaybackInteraction();
                return;
            }
            var episode = window.LampaYaniEpisode;
            var choices = [];
            var sameTeam = [];
            var teamKey = window.LampaYaniUiUtils.translationKey;
            var currentTeam = teamKey(group.title);
            (context.alternatives || []).forEach(function (entry) {
                if (!episode || !entry.launch || entry.unavailable || deps.sourceId(entry.group) === deps.sourceId(group)) return;
                var video = entry.videos.filter(function (item) {
                    return !item.yani_unavailable && videoSourceUrl(item) && episode.same(episode.valueOf(item), episode.valueOf(selected));
                })[0];
                if (!video) return;
                var choice = {title: entry.title, entry: entry, video: video};
                if (currentTeam && teamKey(entry.group.title) === currentTeam) sameTeam.push(choice);
                else choices.push(choice);
            });
            function launchChoice(choice) {
                var time = Number(selected.watched && selected.watched.end_time || 0);
                choice.entry.launch(choice.video, time > 0 ? time : undefined);
            }
            var items = deps.preferSameVoiceRecovery && deps.preferSameVoiceRecovery() ? sameTeam.map(function (choice) {
                return {title: t('stream_same_voice') + ' · ' + choice.title, recoveryChoice: choice};
            }) : [];
            choices = sameTeam.concat(choices);
            items.push({title: t('stream_retry'), retry: true});
            if (choices.length) items.push({title: t('stream_other'), other: true});
            items.push({title: t('history_remove_cancel')});
            showPlaybackSelect({
                title: reason || t('stream_failed'),
                items: items,
                onSelect: function (item) {
                    if (item.recoveryChoice) return launchChoice(item.recoveryChoice);
                    if (item.retry) {
                        if (selected.yani_stream_origin) delete selected.yani_stream_url;
                        return launchVideo(context.card, group, context.videos, selected, {alternatives: context.alternatives, retry: true});
                    }
                    if (!item.other) return restorePlaybackInteraction();
                    showPlaybackSelect({
                        title: t('stream_other'),
                        items: choices,
                        onSelect: launchChoice
                    });
                }
            });
        }

        function launchVideo(card, group, videos, selected, options) {
            if (card && card.yani_id && selected) videoData.retain(card.yani_id, selected);
            loadEpisodeMarks(card);
            options = options || {};
            function failed(reason) {
                return offerRecovery({card: card, group: group, videos: videos, selected: selected, alternatives: options.alternatives}, t(reason));
            }
            var url = videoSourceUrl(selected);
            if (!url) {
                Lampa.Noty.show(t('no_videos'));
                restorePlaybackInteraction();
                return;
            }
            var embedded = window.LampaYaniEmbeddedRemote;
            if (embedded && embedded.kindOf(url) === 'yummyplayer') {
                return openEmbeddedEpisode(card, group, selected, embedded.pageUrl(url, resumePosition(selected), pageOrigin()), options.alternatives) || failed('no_videos');
            }
            var allohaPageUrl = selected.yani_alloha_iframe_url || (isAllohaUrl(selected.iframe_url) ? selected.iframe_url : url);
            var allohaSource = isAllohaUrl(allohaPageUrl) || /alloha/i.test(String(group && (group.player || group.title) || ''));
            var resolvedAlloha = ALLOHA_RESOLVED_SOURCES.indexOf(String(selected.yani_stream_source || '').toLowerCase()) >= 0;
            if (allohaSource && (!resolvedAlloha || !options.autoAdvance)) {
                return launchAllohaPlayer(card, group, selected, allohaPageUrl, options);
            }
            // Sibnet protects the extracted MP4 with a Referer check that Lampa's
            // built-in <video> cannot satisfy - it signs every request with the
            // Lampa page - and no engine of Lampa's on any platform turned out to
            // send headers instead. So the official embedded page is the one route
            // that actually shows the video: it supplies the header for its own
            // stream. Its play button needs a pointer or a press that reaches the
            // page, which the focus handover in the player component is for.
            var sibnetPageUrl = selected.iframe_url || url;
            if (isSibnetPlaybackSource(sibnetPageUrl, group)) {
                return openEmbeddedEpisode(card, group, selected, sibnetPageUrl, options.alternatives);
            }
            if (!isExternalPlayableUrl(url, selected) && window.LampaYaniStreamResolver && LampaYaniStreamResolver.canResolve(url)) {
                selected.yani_stream_origin = url;
                setLoading(true);
                var resolveOptions = options.retry ? Object.assign({}, selected, {
                    force: true,
                    preferredQuality: selected.yani_stream_quality
                }) : selected;
                LampaYaniStreamResolver.resolve(url, resolveOptions).then(function (result) {
                    setLoading(false);
                    if (result && result.url) storeResolvedStream(selected, result);
                    launchResolvedVideo(card, group, videos, selected, videoSourceUrl(selected) || url, options);
                }).catch(function (error) {
                    setLoading(false);
                    console.warn('[YummyAnime] Stream resolve failed', error);
                    if (isVkPlaybackSource(url, group)) {
                        return failed('vk_stream_unavailable');
                    }
                    // CVH refuses Lampa's own address (403), so the site's own CVH
                    // page opens instead - where its player script can run at all.
                    if (isCvhPlaybackSource(url, group) && Number(error && error.status) !== 403) {
                        return failed(error && error.code === 'CVH_REGION_BLOCKED' ? 'cvh_region_blocked' : 'cvh_stream_unavailable');
                    }
                    if (isCvhPlaybackSource(url, group) && !cvhPagePlayable()) {
                        return failed('cvh_device_unsupported');
                    }
                    launchResolvedVideo(card, group, videos, selected, url, options);
                });
                return;
            }
            launchResolvedVideo(card, group, videos, selected, url, options);
        }

        function storeResolvedStream(video, result) {
            video.yani_stream_url = result.url;
            video.yani_stream_quality = result.quality || '';
            video.yani_stream_qualities = result.qualities || null;
            video.yani_stream_source = result.source || '';
            video.yani_stream_headers = result.headers || null;
            video.yani_stream_headers_required = Boolean(result.headersRequired);
        }

        function launchResolvedVideo(card, group, videos, selected, url, options) {
            options = options || {};
            var title = episodeTitle(card, selected) + ' · ' + group.title;
            if (!options.recovery) {
                selected.yani_internal_recovery = 0;
                selected.yani_internal_recovery_total = 0;
                // Lampa's internal player starts from `timeline.time` only and
                // ignores the playlist item's `time`, so an episode opened from the
                // title card always began at zero. The playback watcher seeks to the
                // saved position itself once the stream reports its duration.
                selected.yani_resume_seek = Math.max(0, Math.floor(Number(selected.watched && selected.watched.end_time || 0)));
                selected.yani_resume_kind = 'history';
            }
            playbackWatcherApi.setContext({card: card, group: group, videos: videos, selected: selected, alternatives: options.alternatives || []});
            rememberPlayback(card, group, selected);
            addToLampaHistory(card);
            syncServerProgress(selected);

            // With "Skip fillers" on, the playlist passes over the fillers ahead.
            if (deps.fillerSkip) deps.fillerSkip.prepare(card);
            var playlist = buildExternalPlaylist(card, deps.fillerSkip ? deps.fillerSkip.playlist(card, videos, selected) : videos);
            var current = playlist.filter(function (item) { return item.source === selected; })[0] || {
                title: title,
                url: url,
                time: Number(selected.watched && selected.watched.end_time || 0),
                source: selected,
                headers: videoStreamHeaders(selected),
                quality: videoStreamQualities(selected),
                poster: card.poster || card.img || ''
            };
            if (!isExternalPlayableUrl(current.url, current.source)) {
                // The user already chose "watch in player". Asking again with the
                // same dialog left a stale Select onBack that then reported
                // the player as unavailable.
                if (openEmbeddedEpisode(card, group, selected, current.url)) return;
                showExternalPlaybackOptions(card, {
                    url: current.url,
                    title: current.title,
                    onPlayer: function () {
                        if (openEmbeddedEpisode(card, group, selected, current.url)) return true;
                        if (openAndroidAppUri(current.url)) return true;
                        return openExternalUri(current.url);
                    }
                });
                return;
            }

            if (showDirectPlaybackOptions(card, current, playlist, options)) {
                return;
            }

            if (openExternalPlayer(current, playlist, card)) {
                return;
            }

            if (playInternalPlayer(current, playlist)) {
                return;
            }

            offerRecovery(playbackWatcherApi.context());
        }

        // Both services answer the same question - "give me a direct stream for this
        // Alloha page" - so they are tried in order and the first usable answer
        // wins. The self-hosted resolver goes first because it drives the real
        // player page and therefore matches the exact episode and dubbing, while
        // Lampac has to find the title again by its external ids.
        function allohaResolvers(card, group, selected, url) {
            var chain = [];
            if (window.LampaYaniResolver && LampaYaniResolver.enabled()) {
                chain.push(function () { return LampaYaniResolver.resolve(url); });
            }
            if (window.LampaYaniLampacResolver && LampaYaniLampacResolver.enabled()) {
                chain.push(function () { return LampaYaniLampacResolver.resolveAlloha(card, selected, group, url); });
            }
            return chain;
        }

        function resolveInOrder(chain, index) {
            index = index || 0;
            if (index >= chain.length) return Promise.reject(new Error('No Alloha resolver produced a stream'));
            return chain[index]().then(function (result) {
                if (result && result.url) return result;
                throw new Error('Empty resolver result');
            }).catch(function (error) {
                if (index + 1 >= chain.length) throw error;
                console.warn('[YummyAnime] Alloha resolver failed, trying the next one', error);
                return resolveInOrder(chain, index + 1);
            });
        }

        function launchAllohaDirect(card, group, selected, url, chain, options) {
            setLoading(true);
            resolveInOrder(chain).then(function (result) {
                setLoading(false);
                selected.yani_stream_url = result.url;
                selected.yani_stream_quality = result.quality || '';
                selected.yani_stream_qualities = result.qualities || null;
                selected.yani_stream_headers = result.headers || null;
                selected.yani_stream_headers_required = Boolean(result.headersRequired);
                selected.yani_stream_source = result.source || 'lampac-alloha';
                launchResolvedVideo(card, group, group.videos || [selected], selected, result.url, options);
            }).catch(function (error) {
                setLoading(false);
                console.warn('[YummyAnime] Alloha resolve failed; playback blocked', error);
                blockAllohaPlayback(card, group, selected, url, options);
            });
            return true;
        }

        function launchAllohaPlayer(card, group, selected, url, options) {
            options = options || {};
            if (selected && isAllohaUrl(url)) selected.yani_alloha_iframe_url = url;
            var chain = allohaResolvers(card, group, selected, url);
            var webAvailable = allohaIframeEnabled();
            if (!chain.length) return blockAllohaPlayback(card, group, selected, url, options);

            // Auto-next must stay uninterrupted. The direct resolver is the only
            // Alloha route that can preserve Lampa's playlist and progress model.
            if (options.autoAdvance || !webAvailable) {
                return launchAllohaDirect(card, group, selected, url, chain, options);
            }

            var shown = showPlaybackSelect({
                title: t('alloha_playback_title'),
                items: [
                    {
                        title: t('alloha_watch_lampa'),
                        subtitle: t('alloha_watch_lampa_description'),
                        action: 'direct'
                    },
                    {
                        title: t('alloha_watch_web'),
                        subtitle: t('alloha_watch_web_description'),
                        action: 'web'
                    }
                ],
                onSelect: function (item) {
                    if (item && item.action === 'web') {
                        openAllohaWebPlayer(card, group, selected, url, options && options.alternatives);
                        return;
                    }
                    launchAllohaDirect(card, group, selected, url, chain, options);
                }
            });
            if (!shown) return launchAllohaDirect(card, group, selected, url, chain, options);
            return true;
        }

        // Alloha streams only from inside its own signed player page: the page
        // refuses to run outside an iframe and its CDN requires rotating headers a
        // media player cannot supply. Without a direct stream the embedded page is
        // therefore the last remaining playback path, and it stays opt-in because
        // it has no Lampa timeline and cannot be handed to an external player.
        function allohaIframeEnabled() {
            if (!Lampa.Storage || !Lampa.Storage.get) return false;
            var value = Lampa.Storage.get('yani_alloha_iframe', false);
            return value === true || value === 'true';
        }

        function blockAllohaPlayback(card, group, selected, url, options) {
            if (url && allohaIframeEnabled() && openAllohaWebPlayer(card, group, selected, url, options && options.alternatives)) return true;
            offerRecovery({card: card, group: group, videos: group.videos || [selected], selected: selected, alternatives: options.alternatives}, t('alloha_direct_required'));
            return true;
        }

        function acknowledgeAllohaWebNotice() {
            // On webOS and Tizen the remote drives the page and the progress is kept.
            if (usesEmbeddedRemote()) return;
            if (!Lampa.Storage || !Lampa.Storage.get || !Lampa.Storage.set) return;
            if (Lampa.Storage.get('yani_alloha_web_notice_seen', false)) return;
            Lampa.Storage.set('yani_alloha_web_notice_seen', true);
            Lampa.Noty.show(t('alloha_web_player_notice'));
        }

        function openAllohaWebPlayer(card, group, selected, url, alternatives) {
            acknowledgeAllohaWebNotice();
            return openAllohaEmbed(card, group, selected, url, alternatives);
        }

        // `alternatives` = the other sources of the playback browser, offered
        // when the page fails.
        function openEmbeddedEpisode(card, group, selected, url, alternatives) {
            if (!url || !Lampa.Activity || !Lampa.Activity.push) return false;
            try {
                // Read before this launch writes YummyPlayer as the dubbing.
                var voices = preferredVoices(card);
                rememberPlayback(card, group, selected);
                addToLampaHistory(card);
                // The embedded site player is still a watch, so the account has to
                // learn about it like it does for the internal and external ones.
                // Only the start can be reported: the page plays inside an iframe
                // this plugin cannot read a position from.
                syncServerProgress(selected);
                // AniSkip can control only Lampa's own video element. Embedded
                // pages are cross-origin, so remove the unusable old prompt.
                stopPlaybackWatcher();
                destroySkipPrompt();
                openEmbeddedSession(card, group, selected, url, voices, alternatives);
                Lampa.Activity.push({
                    url: 'yani/player',
                    title: episodeTitle(card, selected),
                    component: 'yani_player',
                    iframe_url: url,
                    return_snapshot: playbackReturnSnapshot()
                });
                return true;
            } catch (error) {
                console.warn('[YummyAnime] Embedded player failed to open', error);
                return false;
            }
        }

        // The episode in the embedded player. Where the page can be driven with
        // the remote (webOS) it also reports its position, so the progress is
        // kept and the next episode can follow in the same frame.
        var embeddedSession = null;
        var LOCAL_PROGRESS_EVERY = 10000;
        var SERVER_PROGRESS_EVERY = 60000;

        function resumePosition(video) {
            var watched = video && video.watched || {};
            var position = Math.max(0, Number(watched.end_time || 0));
            var utils = window.LampaYaniUiUtils;
            return utils && utils.isEpisodeFinished && utils.isEpisodeFinished(position, video && video.duration, watched) ? 0 : position;
        }

        // What YummyPlayer is told: the dubbing to start with and the skip setting.
        // YummyAnime lists YummyPlayer one team at a time; the team picked in the
        // episode list comes before the dubbing remembered for the title.
        function yummyPlayerOptions(card, voices, group) {
            var remote = window.LampaYaniEmbeddedRemote;
            var utils = window.LampaYaniUiUtils;
            var team = String(group && group.title || '').replace(/^[★▶]\s*/, '');
            if (/^yummyplayer$/i.test(team)) team = '';
            return {
                audio: function (audios) {
                    var own = yummyAudioMemory.get(card);
                    return remote.pickAudio(audios, (team ? [team] : []).concat(own ? [own] : [], voices || []), utils && utils.translationKey);
                },
                audioChosen: function (value) {
                    yummyAudioMemory.set(card, value.label || value.alias);
                },
                skipMode: function () {
                    var own = deps.titleSkip ? deps.titleSkip(card) : '';
                    if (own) return own;
                    return Lampa.Storage && Lampa.Storage.get ? Lampa.Storage.get('yani_aniskip', 'off') : 'off';
                },
                // The same delays as in Lampa's own player: 0, 3, 5 or 10 s.
                skipDelay: function (kind) {
                    if (!Lampa.Storage || !Lampa.Storage.get) return 0;
                    var value = Number(Lampa.Storage.get(kind === 'ending' ? 'yani_skip_ed_delay' : 'yani_skip_op_delay', 0));
                    return [0, 3, 5, 10].indexOf(value) >= 0 ? value : 0;
                },
                // One quality for every title, chosen with the remote.
                quality: function () {
                    return Lampa.Storage && Lampa.Storage.get ? String(Lampa.Storage.get('yani_yummyplayer_quality', 'auto')) : 'auto';
                },
                qualityChosen: function (value) {
                    if (Lampa.Storage && Lampa.Storage.set) Lampa.Storage.set('yani_yummyplayer_quality', String(value));
                }
            };
        }

        function openEmbeddedSession(card, group, selected, url, voices, alternatives) {
            embeddedSession = null;
            var remote = window.LampaYaniEmbeddedRemote;
            // YummyPlayer is listened to on every platform, see ui-player.js.
            var yummy = Boolean(remote && remote.kindOf(url) === 'yummyplayer');
            if ((!usesEmbeddedRemote() && !yummy) || !card || !selected) return;
            var known = playbackWatcherApi.context && playbackWatcherApi.context();
            var context = known && known.selected === selected ? known
                : {card: card, group: group, videos: group && group.videos || [selected], selected: selected, alternatives: alternatives || []};
            var localAt = Date.now();
            var serverAt = localAt;
            if (deps.fillerSkip) deps.fillerSkip.prepare(card);
            var session = {
                failed: function (reason) { offerRecovery(context, t(reason || 'cvh_page_silent')); },
                resume: resumePosition(selected),
                progress: function (position, duration, final) {
                    var now = Date.now();
                    var remote = final || now - serverAt >= SERVER_PROGRESS_EVERY;
                    if (!remote && now - localAt < LOCAL_PROGRESS_EVERY) return;
                    localAt = now;
                    if (remote) serverAt = now;
                    updatePlaybackProgress(context, position, duration, remote);
                },
                next: function () {
                    if (!playbackWatcherApi.autoNextEnabled || !playbackWatcherApi.autoNextEnabled()) return null;
                    var next = playbackWatcherApi.nextEpisodeVideo(context);
                    var url = next && embeddedPageUrl(next);
                    if (!url) return null;
                    Lampa.Noty.show(t('auto_next_starting') + ' ' + (next.number || next.index || ''));
                    if (deps.fillerSkip) deps.fillerSkip.announce(card, context.videos, context.selected, next);
                    context = {card: card, group: group, videos: context.videos, selected: next, alternatives: context.alternatives || []};
                    localAt = serverAt = Date.now();
                    rememberPlayback(card, group, next);
                    syncServerProgress(next);
                    return {url: url, resume: resumePosition(next), title: episodeTitle(card, next)};
                },
                close: function () { if (embeddedSession === session) embeddedSession = null; },
                yummy: yummy ? yummyPlayerOptions(card, voices, group) : null
            };
            embeddedSession = session;
        }

        // Only pages the remote can drive follow one another in the frame.
        function embeddedPageUrl(video) {
            var url = video.yani_alloha_iframe_url || videoResolverUrl(video);
            if (isAllohaUrl(url)) return allohaEmbedUrl(url);
            var remote = window.LampaYaniEmbeddedRemote;
            return remote && remote.kindOf(url) ? remote.pageUrl(url, resumePosition(video), pageOrigin()) : '';
        }

        function pageOrigin() {
            return window.location && window.location.origin || '';
        }

        function episodeTitle(card, video) {
            return withMark((card && card.title || 'YummyAnime') + ' · ' + t('episode') + ' ' + ((video && (video.number || video.index)) || '?'), card, video);
        }

        function withMark(title, card, video) {
            var mark = episodeMark(card, video);
            var suffix = mark ? ' · ' + mark : '';
            return suffix && title.indexOf(suffix) < 0 ? title + suffix : title;
        }

        /**
         * Alloha's player page starts paused and waits for a click on its own play
         * button - which a remote cannot deliver, because the page lives in a
         * cross-origin iframe nothing here can reach into. It does read `autoplay`
         * out of the query string into its own settings, so asking for it up front
         * is what makes the embedded page usable without a pointer.
         */
        function allohaAutoplayUrl(url) {
            var value = String(url || '');
            if (!value || /[?&]autoplay=/i.test(value)) return value;
            return value + (value.indexOf('?') >= 0 ? '&' : '?') + 'autoplay=1';
        }

        /**
         * Wraps the player address in the project's own bridge page.
         *
         * Alloha answers 404 to a request carrying no referrer, and Lampa's Android
         * app serves its interface locally, so an iframe opened straight from the
         * app arrives with an empty referrer - the viewer is told the content does
         * not exist. Which referrer it is does not matter, so a static page on the
         * same Pages site that serves this plugin is enough to stand between them.
         * No server anyone has to run.
         */
        function allohaEmbedUrl(url) {
            var target = allohaAutoplayUrl(url);
            var bridge = window.LampaYaniConfig && LampaYaniConfig.allohaEmbedUrl;
            if (!target || !bridge) return target;
            return bridge + '?url=' + encodeURIComponent(target);
        }

        function openAllohaEmbed(card, group, selected, url, alternatives) {
            return openEmbeddedEpisode(card, group, selected, allohaEmbedUrl(url), alternatives);
        }

        function setLoading(enabled) {
            if (!window.Lampa || !Lampa.Loading) return;
            try {
                if (enabled && Lampa.Loading.start) Lampa.Loading.start();
                if (!enabled && Lampa.Loading.stop) Lampa.Loading.stop();
            } catch (ignore) {}
        }

        function buildExternalPlaylist(card, videos) {
            return (videos || []).map(function (video) {
                var url = videoSourceUrl(video);
                if (!url) return null;
                return {
                    title: episodeTitle(card, video),
                    url: url,
                    time: Number(video.watched && video.watched.end_time || 0),
                    source: video,
                    headers: videoStreamHeaders(video),
                    quality: videoStreamQualities(video),
                    poster: card.poster || card.img || ''
                };
            }).filter(Boolean);
        }

        function videoResolverUrl(video) {
            if (!video) return '';
            var data = LampaYaniUiUtils.videoData(video);
            var normalize = LampaYaniUiUtils.normalizeVideoUrl || function (url) { return url || ''; };
            return normalize(video.yani_stream_origin || video.iframe_url || video.url || video.player_url || video.link ||
                data.iframe_url || data.url || data.player_url || data.link);
        }

        function internalPlayerExtensionHint(item) {
            if (!isAndroidPlatform() || !item) return '';
            if (isVkPlaybackSource(item.url, item.source)) {
                return /\.m3u8(?:[?#]|$)/i.test(String(item.url || '')) ? 'm3u8' : 'mp4';
            }
            return isCvhPlaybackSource(item.url, item.source) ? 'mp4' : '';
        }

        function markAndroidDirectVideoUrl(url, extensionHint) {
            url = String(url || '');
            if (!url || !extensionHint || !isAndroidPlatform() || /(?:#|&)yani\.(?:mp4|m3u8)(?:&|$)/i.test(url)) return url;
            return url + (url.indexOf('#') >= 0 ? '&' : '#') + 'yani.' + extensionHint;
        }

        function markAndroidDirectVideoQualities(qualities, extensionHint) {
            if (!qualities || typeof qualities !== 'object' || !extensionHint) return qualities;
            var marked = {};
            Object.keys(qualities).forEach(function (label) {
                var value = qualities[label];
                if (typeof value !== 'string') {
                    marked[label] = value;
                    return;
                }
                var qualityExtension = extensionHint === 'm3u8'
                    ? (/\.m3u8(?:[?#]|$)/i.test(value) ? 'm3u8' : 'mp4')
                    : extensionHint;
                marked[label] = markAndroidDirectVideoUrl(value, qualityExtension);
            });
            return marked;
        }

        function isAndroidDirectVideoUrl(src) {
            src = String(src || '');
            return isAndroidPlatform() &&
                /^https?:\/\/[^/?#]*okcdn\.ru(?:[/?#]|$)/i.test(src) &&
                /(?:#|&)yani\.(?:mp4|m3u8)(?:&|$)/i.test(src);
        }

        function registerAndroidDirectVideoTube() {
            if (window.LampaYaniAndroidDirectVideoTube) return true;
            if (!window.Lampa || !Lampa.PlayerVideo || typeof Lampa.PlayerVideo.registerTube !== 'function') return false;

            var tube = {
                name: 'YummyAnime Android direct video',
                verify: function (src) {
                    return isAndroidDirectVideoUrl(src);
                },
                create: function (callback) {
                    // CVH and VK CDN responses do not include Access-Control-Allow-Origin.
                    // Lampa's default crossorigin attribute makes Android WebView
                    // reject those streams, so this source uses a plain video tag.
                    var element = $('<video class="player-video__video" poster="./img/video_poster.png"></video>');
                    callback(element[0]);
                    return element;
                }
            };

            Lampa.PlayerVideo.registerTube(tube);
            window.LampaYaniAndroidDirectVideoTube = tube;
            return true;
        }

        function internalPlayerPlaylistItem(item) {
            if (!item) return null;
            var extensionHint = internalPlayerExtensionHint(item);
            var quality = item.quality || videoStreamQualities(item.source);
            var sourceUrl = markAndroidDirectVideoUrl(item.url, extensionHint);
            quality = markAndroidDirectVideoQualities(quality, extensionHint);
            return LampaYaniUiUtils.internalPlayerItem({
                title: item.title,
                url: sourceUrl,
                time: item.time,
                quality: quality,
                headers: item.headers || videoStreamHeaders(item.source),
                poster: item.poster || '',
                extensionHint: extensionHint,
                extension: extensionHint,
                mime: extensionHint === 'mp4' ? 'video/mp4' : extensionHint === 'm3u8' ? 'application/vnd.apple.mpegurl' : ''
            });
        }

        // Headers only matter where a player can actually send them, which on this
        // plugin's platforms means Android. Elsewhere the built-in engine stays the
        // right choice, headers or not.
        /**
         * Warns when a stream asks for request headers the chosen player may not
         * send. Sibnet is the case that made this necessary: its file is guarded by
         * a referrer check, and Lampa's built-in engine is a <video> element, which
         * signs every request with the Lampa page instead - the file then comes back
         * refused and the screen fills with noise and "video not found", which reads
         * as a broken plugin rather than as a source that needs a different player.
         *
         * The choice of player stays with the viewer; this only makes the trade-off
         * visible instead of letting them meet it as a failure.
         */
        function warnAboutRequestHeaders(item) {
            if (!needsRequestHeaders(item)) return;
            if (!Lampa.Noty || !Lampa.Noty.show) return;
            Lampa.Noty.show(t(isWebOsPlatform() ? 'webos_source_headers_warning' : 'internal_player_headers_warning'));
        }

        // True only for a stream the resolver marked as unplayable without its
        // headers. Merely carrying headers is not that: CVH and VK results carry a
        // User-Agent, sometimes a Referer, and play fine in a <video> without them.
        // Treating any header as a requirement is what broke both of them.
        function needsRequestHeaders(item) {
            if (!item) return false;
            if (item.headersRequired) return true;
            var source = item.source;
            return Boolean(source && source.yani_stream_headers_required);
        }

        // The stream an episode plays in the internal player: already known, or
        // resolved from its source page now.
        function resolveInternalStream(video) {
            var url = videoSourceUrl(video);
            if (url && isExternalPlayableUrl(url, video)) return Promise.resolve(url);
            if (!url || !window.LampaYaniStreamResolver || !LampaYaniStreamResolver.canResolve(url)) {
                return Promise.reject(new Error('No direct stream for this episode'));
            }
            video.yani_stream_origin = url;
            return LampaYaniStreamResolver.resolve(url, video).then(function (result) {
                if (!result || !result.url) throw new Error('No direct stream for this episode');
                storeResolvedStream(video, result);
                return videoSourceUrl(video);
            });
        }

        function bindPlayerCallback(context, session) {
            if (!Lampa.Player.callback) return;
            Lampa.Player.callback(function () {
                flushPlaybackProgress(true, context);
                // Closing the previous episode during auto-next invokes its
                // callback after a new playback session has begun. That old
                // callback must not restore the detail focus over the next
                // episode's player.
                if (playbackReturnState.session !== session) return;
                // Player.callback can fire before Lampa finishes removing its
                // player controller. Verify the detail focus after that lifecycle.
                restorePlaybackInteraction(null, {timeout: 2400, interval: 120});
            });
        }

        /**
         * Lampa's playlist with every episode of the dubbing, so that its own
         * next/previous buttons and its "Next episode" setting work.
         *
         * Only the playing episode carries its stream address. Every other one
         * carries a function instead: Lampa calls it when switching to that
         * episode, the stream is resolved only then, and Lampa continues with
         * it. Lampa recognises the playing episode by its address and switches
         * to an entry with an address without asking anyone, so after every
         * switch the other entries are given their functions back - otherwise
         * the plugin would not learn that the episode changed.
         */
        function nativePlaylist(current, playlist, context) {
            var currentItem = internalPlayerPlaylistItem(current);
            if (!currentItem) return null;
            var entries = [];
            (playlist || []).forEach(function (entry) {
                if (!entry || !entry.source) return;
                entries.push({entry: entry, item: entry.source === current.source ? currentItem : {}});
            });
            if (!entries.some(function (slot) { return slot.item === currentItem; })) {
                entries.unshift({entry: current, item: currentItem});
            }

            function describe(slot) {
                slot.item.title = slot.entry.title;
                slot.item.season = 0;
                slot.item.episode = String(slot.entry.source && (slot.entry.source.number || slot.entry.source.index) || '');
                slot.item.callback = function () { switched(slot); };
            }

            function arm(slot) {
                slot.item.url = function (call) {
                    var video = slot.entry.source;
                    playbackWatcherApi.beginEpisodeSwitch();
                    resolveInternalStream(video).then(function (streamUrl) {
                        var resolved = internalPlayerPlaylistItem({
                            title: slot.entry.title,
                            url: streamUrl,
                            time: Number(video.watched && video.watched.end_time || 0),
                            source: video,
                            headers: videoStreamHeaders(video),
                            quality: videoStreamQualities(video),
                            poster: slot.entry.poster || ''
                        });
                        if (!resolved || typeof resolved.url !== 'string') throw new Error('No direct stream for this episode');
                        Object.keys(resolved).forEach(function (key) { slot.item[key] = resolved[key]; });
                        call();
                    }).catch(function (error) {
                        console.warn('[YummyAnime] Could not open the episode from the player playlist', error);
                        Lampa.Noty.show(t('player_episode_unavailable'));
                        if (Lampa.Player && Lampa.Player.close) Lampa.Player.close();
                    });
                };
            }

            var playing = current.source;

            // Lampa has just started the episode of this slot.
            function switched(slot) {
                var video = slot.entry.source;
                if (deps.fillerSkip) deps.fillerSkip.announce(context.card, context.videos, playing, video);
                playing = video;
                entries.forEach(function (other) { if (other !== slot) arm(other); });
                var next = {card: context.card, group: context.group, videos: context.videos, selected: video, alternatives: context.alternatives || []};
                video.yani_internal_recovery = 0;
                video.yani_internal_recovery_total = 0;
                video.yani_resume_seek = Math.max(0, Math.floor(Number(video.watched && video.watched.end_time || 0)));
                video.yani_resume_kind = 'history';
                playbackWatcherApi.setContext(next);
                rememberPlayback(next.card, next.group, video);
                syncServerProgress(video);
                bindPlayerCallback(next, playbackReturnState.session);
                startPlaybackWatcher(next);
            }

            entries.forEach(function (slot) {
                describe(slot);
                if (slot.item !== currentItem) arm(slot);
            });
            // Marks that arrive after the start still reach the playlist.
            loadEpisodeMarks(context.card).then(function () {
                entries.forEach(function (slot) {
                    slot.entry.title = slot.item.title = withMark(slot.entry.title, context.card, slot.entry.source);
                });
            });
            return {current: currentItem, items: entries.map(function (slot) { return slot.item; })};
        }

        function playInternalDirectVideo(current, playlist) {
            if (!Lampa.Player || !Lampa.Player.play || !Lampa.Player.runas) return false;
            var callbackContext = playbackWatcherApi.context();
            var callbackSession = playbackReturnState.session;
            var native = callbackContext ? nativePlaylist(current, playlist, callbackContext) : null;
            if (!native) return false;
            try {
                // Lampa.Player.play follows the globally configured player unless
                // the caller explicitly selects the built-in Lampa engine.
                //
                // That engine is a <video> in the WebView, and a <video> cannot send
                // request headers: it signs every request with the Lampa page as the
                // referrer. Sibnet checks the referrer and answers 403, which the
                // element reports as an unplayable file. The same URL and headers
                // play fine in a native player, so a stream that states headers is
                // left to whichever engine the platform provides instead of being
                // forced into the one that must fail. Streams without headers - CVH,
                // VK, Kodik - keep using the built-in engine exactly as before.
                Lampa.Player.runas('lampa');
                Lampa.Player.play(native.current);
                if (Lampa.Player.playlist) Lampa.Player.playlist(native.items);
                bindPlayerCallback(callbackContext, callbackSession);
                return true;
            } catch (error) {
                console.warn('[YummyAnime] Internal Lampa player failed to start', error);
                return false;
            }
        }

        /**
         * Plays a stream in the LG system player (com.webos.app.photovideo).
         *
         * Lampa launches it itself when asked to `runas('webos')`, and the only
         * thing it passes along besides the address is `timeline.time` as the start
         * position - so the timeline is filled here, or every episode would start
         * from zero. The player is a separate app: nothing in it can be observed,
         * so auto-next, intro skipping and progress recording do not happen there.
         *
         * CVH and VK sign their links for the User-Agent that requested them. A
         * CVH link asked for by the TV's own web page (srcAg=CHROME_SMART_TV) is
         * also served to plain media players, so it is handed over; VK was not
         * checked and keeps the built-in player. When the TV opens no player app,
         * the episode starts in the built-in player as well.
         */
        function openWebOsPlayer(current, playlist, card) {
            if (!Lampa.Player || !Lampa.Player.play || !Lampa.Player.runas || !current || !current.url) return false;
            var playbackContext = playbackWatcherApi.context();
            var group = playbackContext && playbackContext.group;
            var origin = current.source ? videoResolverUrl(current.source) : '';
            if (!isCvhPlaybackSource(origin || current.url, group) && isVkPlaybackSource(origin || current.url, group)) {
                if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(t('webos_player_internal_only'));
                return playInternalPlayer(current, playlist);
            }
            var item = internalPlayerPlaylistItem(current);
            if (!item) return false;
            var time = Math.max(0, Number(current.time || 0));
            var duration = Math.max(0, Number(current.source && current.source.duration || 0));
            item.timeline = {
                hash: 'yani_' + String(card && card.yani_id || '') + '_' + String(current.source && (current.source.number || current.source.index) || ''),
                time: time,
                duration: duration,
                percent: duration > 0 ? Math.round(time / duration * 100) : 0
            };
            function unavailable() {
                cancelExternalRestore();
                if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(t('webos_player_failed'));
                return playInternalPlayer(current, playlist);
            }
            var session = playbackReturnState.session;
            var urls = [item.url].concat(Object.keys(item.quality || {}).map(function (name) {
                var quality = item.quality[name];
                return quality && typeof quality === 'object' ? quality.url : quality;
            }));
            if (!LampaYaniWebOsPlayer.prepare({
                urls: urls,
                extension: item.extension,
                // The viewer may have left for something else meanwhile.
                failed: function () {
                    if (playbackReturnState.session === session && !unavailable()) {
                        Lampa.Noty.show(t('internal_player_unavailable'));
                        restorePlaybackInteraction();
                    }
                }
            })) return unavailable();
            try {
                prepareExternalRestore();
                session = playbackReturnState.session;
                Lampa.Player.runas('webos');
                Lampa.Player.play(item);
                // Lampa keeps the choice until its own player closes; without
                // this its next video would open in the LG player too.
                Lampa.Player.runas('');
                return true;
            } catch (error) {
                cancelExternalRestore();
                console.warn('[YummyAnime] The webOS player could not be opened', error);
                return false;
            }
        }

        // Results of the Android player come back by a numeric hash only. A
        // hash of its own for every launch - also when the same episode is
        // opened again - means a late result of an earlier launch finds no
        // handler, or a handler that is no longer current, and changes
        // nothing. The hashes cycle through a small range so Lampa's timeline
        // store does not grow with every launch.
        var EXTERNAL_RESULT_BASE = 1987100000;
        var EXTERNAL_RESULT_SLOTS = 64;
        var externalLaunch = 0;

        function externalResultTimeline(context, current) {
            if (!context || !context.card || !context.selected) return null;
            var launchId = ++externalLaunch;
            var selected = context.selected;
            var time = Math.max(0, Number(current && current.time || 0));
            var known = Math.max(0, Number(selected.duration || 0));
            return {
                hash: EXTERNAL_RESULT_BASE + launchId % EXTERNAL_RESULT_SLOTS,
                time: time,
                duration: known,
                percent: known > 0 ? Math.round(time / known * 100) : 0,
                handler: function (percent, position, length) {
                    if (launchId !== externalLaunch) return;
                    var result = externalPlayerResult(percent, position, length, known);
                    if (!result) return;
                    externalLaunch += 1;
                    updatePlaybackProgress(context, result.position, result.duration, true);
                    if (result.finished && openNextAfterExternal(context)) return;
                }
            };
        }

        // Auto-next (or marathon) for the external player: an episode it
        // played to the very end is followed by the next one in that player.
        function openNextAfterExternal(context) {
            if (!playbackWatcherApi.autoNextEnabled || !playbackWatcherApi.autoNextEnabled()) return false;
            var next = playbackWatcherApi.nextEpisodeVideo ? playbackWatcherApi.nextEpisodeVideo(context) : null;
            if (!next) return false;
            Lampa.Noty.show(t('auto_next_starting') + ' ' + (next.number || next.index || ''));
            if (deps.fillerSkip) deps.fillerSkip.announce(context.card, context.videos, context.selected, next);
            // Lampa is still coming back from the player app: let it settle.
            setTimeout(function () {
                launchVideo(context.card, context.group, context.videos, next, {autoAdvance: true, externalAdvance: true, alternatives: context.alternatives || []});
            }, 400);
            return true;
        }

        /**
         * What the Android player reported. Lampa's wrapper turns a playback
         * that ran to its natural end into exactly 100 / 0 / 0; Back near the
         * end can also round to 100 percent but keeps real figures, and is an
         * ordinary position. Zeros without the 100 carry no information.
         */
        function externalPlayerResult(percent, position, length, knownDuration) {
            var values = [percent, position, length].map(Number);
            if (values.some(function (value) { return !isFinite(value) || value < 0; })) return null;
            if (values[0] === 100 && values[1] === 0 && values[2] === 0) {
                var full = knownDuration > 0 ? knownDuration : 24 * 60;
                return {position: full, duration: full, finished: true};
            }
            if (values[1] <= 0 && values[2] <= 0) return null;
            return {position: values[1], duration: values[2] > 0 ? values[2] : knownDuration, finished: false};
        }

        function openExternalPlayer(current, playlist, card) {
            if (isWebOsPlatform()) return openWebOsPlayer(current, playlist, card);
            if (!isAndroidPlatform()) return false;
            return openExternalVideo(current.url, current.title, {
                playlist: externalPlayablePlaylist(playlist),
                time: current.time,
                poster: card.poster || card.img || '',
                requireDirect: true,
                source: current.source,
                headers: current.headers || videoStreamHeaders(current.source),
                quality: current.quality || videoStreamQualities(current.source),
                timeline: externalResultTimeline(playbackWatcherApi.context(), current)
            });
        }

        function playInternalPlayer(current, playlist) {
            // The whole dubbing goes to Lampa's playlist; the watcher leaves the
            // end of an episode to Lampa when Lampa opens the next one itself.
            var started = isExternalPlayableUrl(current && current.url, current && current.source) && playInternalDirectVideo(current, playlist);
            if (started) {
                warnAboutRequestHeaders(current);
                startPlaybackWatcher(playbackWatcherApi.context());
            }
            return started;
        }

        return {
            offerRecovery: offerRecovery,
            externalPlayerResult: externalPlayerResult,
            externalResultTimeline: externalResultTimeline,
            launchVideo: launchVideo,
            launchResolvedVideo: launchResolvedVideo,
            allohaIframeEnabled: allohaIframeEnabled,
            acknowledgeAllohaWebNotice: acknowledgeAllohaWebNotice,
            videoResolverUrl: videoResolverUrl,
            registerAndroidDirectVideoTube: registerAndroidDirectVideoTube,
            openExternalPlayer: openExternalPlayer,
            playInternalPlayer: playInternalPlayer,
            needsRequestHeaders: needsRequestHeaders,
            embeddedSession: function () { return embeddedSession; }
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.PlaybackLaunch = window.LampaYaniPlaybackLaunch = {create: create};
}(window));
