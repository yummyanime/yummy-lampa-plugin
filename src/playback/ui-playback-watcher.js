(function (window) {
    'use strict';

    // Watches the internal Lampa player while an episode plays: progress
    // recording, intro/outro skipping, stream recovery, prefetching and
    // automatic advance to the next episode.

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (name) { return name; };
        var playbackReturnState = deps.playbackReturnState || {};
        var videoSourceUrl = deps.videoSourceUrl;
        var beginPlaybackNavigation = deps.beginPlaybackNavigation;
        var restorePlaybackInteraction = deps.restorePlaybackInteraction;
        var autoProgressSyncEnabled = deps.autoProgressSyncEnabled;
        var updatePlaybackProgress = deps.updatePlaybackProgress;
        var launchVideo = deps.launchVideo;
        var launchResolvedVideo = deps.launchResolvedVideo;
        var videoResolverUrl = deps.videoResolverUrl;
        var isDirectVideoUrl = deps.isDirectVideoUrl;
        var isExternalPlayableUrl = deps.isExternalPlayableUrl;
        var isCvhPlaybackSource = deps.isCvhPlaybackSource;
        var loadTitleVideos = deps.loadTitleVideos || function () { return Promise.resolve([]); };
        // Says once an episode starts that it is a filler or a recap.
        var episodeNotice = deps.episodeNotice || function () {};

        // Set right before playback is dispatched so the watcher knows which title
        // and episode started, whichever of the three entry points ran.
        var playbackContext = null;
        var playbackWatcher = null;
        var playbackWatcherGeneration = 0;
        var PLAYER_STARTUP_GRACE_MS = 120000;
        var INTERNAL_PLAYBACK_RECOVERY_LIMIT = 3;
        var END_ERROR_SECONDS = 2;
        var INTERNAL_PLAYBACK_RECOVERY_READY_SECONDS = 3;
        // The per-outage budget above is refilled after healthy playback, so a
        // stream that keeps dying would otherwise be refreshed forever. This caps
        // the refreshes for one launched episode.
        var INTERNAL_PLAYBACK_RECOVERY_TOTAL_LIMIT = 8;
        var CVH_STARTUP_STALL_MS = 18000;
        var CVH_PLAYBACK_STALL_MS = 15000;
        var NEXT_PREFETCH_LEAD = 90;
        var PLAYER_CLOSE_POLL_MS = 80;
        var PLAYER_CLOSE_SETTLE_MS = 120;
        var PLAYER_CLOSE_TIMEOUT_MS = 3500;

        function storedFlag(name) {
            if (!Lampa.Storage || !Lampa.Storage.get) return false;
            var value = Lampa.Storage.get(name, false);
            return value === true || value === 'true';
        }

        // Marathon: episode after episode with openings and endings skipped
        // at once, whatever the separate settings say.
        function marathonEnabled() {
            return storedFlag('yani_marathon');
        }

        // What the viewer chose for this very title comes before everything,
        // marathon included.
        function skipPreference(card) {
            var own = deps.titleSkip ? deps.titleSkip(card) : '';
            if (own) return own;
            if (marathonEnabled()) return 'op_ed';
            var value = Lampa.Storage && Lampa.Storage.get ? Lampa.Storage.get('yani_aniskip', 'off') : 'off';
            return value === 'op' || value === 'ed' || value === 'op_ed' || value === 'suggest' ? value : 'off';
        }

        // Which marks skip on their own: 'all', or 'own' - only YummyAnime's
        // marks on this very video. The others are offered as a button.
        function skipTrust() {
            var value = Lampa.Storage && Lampa.Storage.get ? Lampa.Storage.get('yani_skip_trust', 'all') : 'all';
            // 'confirmed' was a choice up to 0.64.19.
            return value === 'own' || value === 'confirmed' ? 'own' : 'all';
        }

        function trustedSegment(trust, segment) {
            if (trust === 'own') return segment.source === 'own';
            return true;
        }

        // Seconds an automatic skip waits, counting down on its button, so it
        // can still be cancelled. Openings and endings have their own delay.
        var SKIP_DELAYS = [0, 3, 5, 10];
        function skipDelay(type) {
            if (marathonEnabled() || !Lampa.Storage || !Lampa.Storage.get) return 0;
            // A recap waits like an opening.
            var value = Number(Lampa.Storage.get(type === 'ed' ? 'yani_skip_ed_delay' : 'yani_skip_op_delay', 0));
            return SKIP_DELAYS.indexOf(value) >= 0 ? value : 0;
        }

        function skipMarksVisible() {
            if (!Lampa.Storage || !Lampa.Storage.get) return true;
            var value = Lampa.Storage.get('yani_skip_marks', true);
            return value !== false && value !== 'false';
        }

        // Each interval remembers where it came from: 'own', 'borrowed'
        // (another dubbing of the same cut) or 'aniskip'.
        var SEGMENT_TYPES = ['op', 'ed', 'recap'];

        // Recaps go with the openings and endings unless the viewer turned
        // them off; marathon always skips them.
        function skipExtrasEnabled() {
            if (marathonEnabled()) return true;
            if (!Lampa.Storage || !Lampa.Storage.get) return true;
            var value = Lampa.Storage.get('yani_skip_extras', true);
            return value !== false && value !== 'false';
        }

        function tagSource(intervals, source) {
            var result = {};
            SEGMENT_TYPES.forEach(function (type) {
                if (intervals && intervals[type]) result[type] = Object.assign({}, intervals[type], {source: intervals[type].source || source});
            });
            return result;
        }

        function skipTypesForMode(mode) {
            var extras = mode !== 'off' && skipExtrasEnabled();
            return {
                op: mode === 'op' || mode === 'op_ed' || mode === 'suggest',
                ed: mode === 'ed' || mode === 'op_ed' || mode === 'suggest',
                recap: extras
            };
        }

        var SKIP_LABELS = {
            op: {done: 'aniskip_opening_skipped', button: 'aniskip_skip_opening', countdown: 'skip_opening_in'},
            ed: {done: 'aniskip_ending_skipped', button: 'aniskip_skip_ending', countdown: 'skip_ending_in'},
            recap: {done: 'skip_recap_skipped', button: 'skip_recap', countdown: 'skip_recap_in'}
        };

        function autoNextEnabled() {
            return marathonEnabled() || storedFlag('yani_auto_next');
        }

        // Current Lampa builds may wrap the media element (native TV engines do not
        // necessarily leave a usable <video> in the DOM). Prefer the public player
        // accessor and keep the DOM lookup only for older builds.
        function playerVideoElement(preferred) {
            if (window.Lampa && Lampa.PlayerVideo && typeof Lampa.PlayerVideo.video === 'function') {
                try {
                    var active = Lampa.PlayerVideo.video();
                    if (active && isFinite(active.duration) && active.duration > 0 && !active.ended) return active;
                } catch (ignorePlayerVideo) {}
            }
            if (preferred && isFinite(preferred.duration) && preferred.duration > 0 && !preferred.ended) return preferred;
            var selectors = ['.player-video video', '.player video', 'video'];
            for (var i = 0; i < selectors.length; i++) {
                var elements = document.querySelectorAll(selectors[i]);
                for (var j = elements.length - 1; j >= 0; j--) {
                    var element = elements[j];
                    // A finished video from the previous player may remain in the
                    // DOM briefly. Never attach a new episode watcher to it.
                    if (!element.ended && isFinite(element.duration) && element.duration > 0) return element;
                }
            }
            return null;
        }

        /**
         * The opening and ending as bands on Lampa's progress bar, in the
         * container Lampa 3.4 keeps for its own segments and with its classes,
         * so they look like Lampa's. Lampa empties that container when it
         * redraws its own segments, so a missing band is drawn again.
         */
        function drawSkipMarks(state, duration) {
            var root = typeof document !== 'undefined' && document.querySelector ? document : null;
            if (!root) return;
            var host = root.querySelector('.player-panel__timeline-segments') || root.querySelector('.player-panel__timeline');
            if (!host) return;
            var drawn = host.querySelectorAll('.yani-skip-mark').length;
            var wanted = skipMarksVisible() && duration > 0 ? state.segments.length : 0;
            var key = wanted + ':' + Math.round(duration);
            if (drawn === wanted && state.marksDrawn === key) return;
            Array.prototype.slice.call(host.querySelectorAll('.yani-skip-mark')).forEach(function (mark) { mark.remove(); });
            state.marksDrawn = key;
            if (!wanted) return;
            state.segments.forEach(function (segment) {
                var start = Math.max(0, Math.min(duration, segment.interval.start));
                var end = Math.max(start, Math.min(duration, segment.interval.end));
                var mark = document.createElement('div');
                mark.className = 'player-panel__timeline-segment player-panel__timeline-segment--skip yani-skip-mark yani-skip-mark--' + segment.type;
                mark.style.left = (start / duration * 100) + '%';
                mark.style.width = ((end - start) / duration * 100) + '%';
                mark.setAttribute('data-source', segment.source || '');
                host.appendChild(mark);
            });
        }

        function removeSkipMarks() {
            if (typeof document === 'undefined' || !document.querySelectorAll) return;
            Array.prototype.slice.call(document.querySelectorAll('.yani-skip-mark')).forEach(function (mark) { mark.remove(); });
        }

        function stopPlaybackWatcher() {
            if (!playbackWatcher) return;
            var state = playbackWatcher;
            clearInterval(state.timer);
            var listener = window.Lampa && Lampa.PlayerVideo && Lampa.PlayerVideo.listener;
            if (listener && typeof listener.remove === 'function') {
                if (state.playerTimeHandler) listener.remove('timeupdate', state.playerTimeHandler);
                if (state.playerPauseHandler) listener.remove('pause', state.playerPauseHandler);
                if (state.playerEndedHandler) listener.remove('ended', state.playerEndedHandler);
                if (state.playerDestroyHandler) listener.remove('destroy', state.playerDestroyHandler);
                if (state.playerErrorHandler) listener.remove('error', state.playerErrorHandler);
            }
            if (state.video && state.endedHandler && state.video.removeEventListener) {
                state.video.removeEventListener('ended', state.endedHandler);
            }
            playbackWatcher = null;
            destroySkipPrompt();
            removeSkipMarks();
        }

        function startPlaybackWatcher(context) {
            stopPlaybackWatcher();
            var generation = ++playbackWatcherGeneration;
            if (!context) return;
            var skipMode = skipPreference(context.card);
            var autoNext = autoNextEnabled();
            var progressSync = autoProgressSyncEnabled();

            var state = {
                context: context,
                timer: 0,
                segments: [],
                skipped: {},
                countdowns: {},
                skipMode: skipMode,
                skipPrompt: skipMode === 'suggest',
                skipReady: false,
                skipLoading: false,
                skipLength: 0,
                autoNext: autoNext,
                progressSync: progressSync,
                lastLocalSync: 0,
                lastLocalPosition: Number(context.selected && context.selected.watched && context.selected.watched.end_time || 0),
                lastObservedPosition: Number(context.selected && context.selected.watched && context.selected.watched.end_time || 0),
                lastObservedDuration: Number(context.selected && context.selected.duration || 0),
                lastServerSync: Date.now(),
                lastServerPosition: Number(context.selected && context.selected.watched && context.selected.watched.end_time || 0),
                prefetched: false,
                advanced: false,
                video: null,
                endedHandler: null,
                playerTimeHandler: null,
                playerPauseHandler: null,
                playerEndedHandler: null,
                playerDestroyHandler: null,
                playerErrorHandler: null,
                returnRestoreScheduled: false,
                recoveryAttempts: Number(context.selected && context.selected.yani_internal_recovery || 0),
                recoveryBaselinePosition: Number(context.selected && context.selected.watched && context.selected.watched.end_time || 0),
                resumeSeek: Number(context.selected && context.selected.yani_resume_seek || 0),
                resumeKind: String(context.selected && context.selected.yani_resume_kind || ''),
                recovering: false,
                startedAt: Date.now(),
                lastProgressAt: Date.now(),
                lastSeenAt: Date.now()
            };
            playbackWatcher = state;
            bindPlayerProgressEvents(generation, context, state);
            state.timer = setInterval(function () { watchPlayback(generation, context, state); }, 1000);
            var initialLength = Number(context.selected && context.selected.duration || 0);
            if (skipMode !== 'off' && initialLength >= 60) loadSkipSegments(generation, context, state, skipMode, initialLength);
            episodeNotice(context, function () { return generation === playbackWatcherGeneration; });
        }

        function flushPlaybackProgress(remote, expectedContext) {
            var state = playbackWatcher;
            // Replacing a finished video can invoke its old Lampa callback after
            // the next episode has already created a watcher. That stale callback
            // must not flush or stop the new episode.
            if (expectedContext &&
                expectedContext !== playbackContext &&
                (!state || state.context !== expectedContext)) {
                return;
            }
            var context = expectedContext || state && state.context || playbackContext;
            if (!context || !context.selected) {
                stopPlaybackWatcher();
                return;
            }
            var element = playerVideoElement(state && state.context === context ? state.video : null);
            var position = element ? Number(element.currentTime || 0) : Number(state && state.lastObservedPosition || context.selected.watched && context.selected.watched.end_time || 0);
            var duration = element ? Number(element.duration || 0) : Number(state && state.lastObservedDuration || context.selected.duration || 0);
            if (position > 0) updatePlaybackProgress(context, position, duration, Boolean(remote));
            stopPlaybackWatcher();
        }

        // Skip marks in order of trust: YummyAnime's own marks on this video,
        // then those of another dubbing laid over the same cut, then AniSkip
        // for whatever is still missing.
        function resolveSkipIntervals(context, mode, length) {
            var skip = window.LampaYaniAniSkip;
            var types = skipTypesForMode(mode);
            var selected = context.selected || {};
            function complete(intervals) {
                return SEGMENT_TYPES.every(function (type) { return !types[type] || intervals[type]; });
            }
            var own = tagSource(skip.fromVideo ? skip.fromVideo(selected, length) : {}, 'own');
            var withSiblings = complete(own) || !skip.borrowed ? Promise.resolve(own) : Promise.resolve()
                .then(function () { return loadTitleVideos(context.card); })
                .then(function (videos) {
                    var pool = (context.videos || []).concat(Array.isArray(videos) ? videos : []);
                    return skip.merge(own, tagSource(skip.borrowed(selected, pool, length), 'borrowed'));
                }, function () { return own; });
            return withSiblings.then(function (intervals) {
                var ids = (context.card && context.card.yani_remote_ids) || {};
                var malId = Number(ids.myanimelist_id || ids.mal_id || 0);
                var episode = Number(selected.number || selected.index || 0);
                var sources = window.LampaYaniSkipSources;
                var report = sources ? sources.beginReport({
                    title: context.card && (context.card.title || context.card.name) || '',
                    episode: selected.number || selected.index || '',
                    length: length
                }, intervals) : null;
                if (complete(intervals) || !malId || !episode) return intervals;
                var lookup = sources
                    ? sources.community(malId, episode, length, report)
                    : skip.times(malId, episode, length).then(function (aniskip) { return tagSource(aniskip, 'aniskip'); });
                return lookup.then(function (found) {
                    return skip.merge ? skip.merge(intervals, found) : found;
                });
            });
        }

        function loadSkipSegments(generation, context, state, mode, episodeLength) {
            if (!window.LampaYaniAniSkip) return;
            var length = Math.max(0, Math.round(Number(episodeLength) || 0));
            state.skipLoading = true;
            state.skipReady = false;
            state.skipLength = length;
            state.skipRequest = (state.skipRequest || 0) + 1;
            var request = state.skipRequest;
            resolveSkipIntervals(context, mode, length).catch(function () { return {}; }).then(function (intervals) {
                if (generation !== playbackWatcherGeneration || request !== state.skipRequest) return;
                var types = skipTypesForMode(mode);
                var trust = skipTrust();
                var segments = [];
                SEGMENT_TYPES.forEach(function (type) {
                    if (types[type] && intervals[type]) segments.push({type: type, interval: intervals[type], label: t(SKIP_LABELS[type].done)});
                });
                segments.forEach(function (segment) {
                    segment.source = segment.interval.source || 'aniskip';
                    // Below the trust threshold an automatic mode asks instead.
                    segment.prompt = mode === 'suggest' || !trustedSegment(trust, segment);
                    segment.delay = segment.prompt ? 0 : skipDelay(segment.type);
                });
                state.segments = segments;
                state.marksDrawn = '';
                state.skipLoading = false;
                state.skipReady = true;
            });
        }

        var skipPromptState = {root: null, panel: null, segment: null, video: null, focused: false};

        function skipPromptLabel(segment) {
            var labels = segment && SKIP_LABELS[segment.type];
            if (labels && segment.countdown > 0) return t(labels.countdown).replace('{seconds}', String(segment.countdown));
            if (labels) return t(labels.button);
            return t('aniskip_skip');
        }

        function skipPromptHost() {
            return document.querySelector('.player') || document.querySelector('.player-video') || document.body;
        }

        function skipPromptIsActive() {
            return Boolean(skipPromptState.root &&
                skipPromptState.segment &&
                skipPromptState.root.classList.contains('yani-skip-prompt--visible'));
        }

        function returnSkipFocusToPlayer() {
            skipPromptState.focused = false;
            if (skipPromptState.root) $(skipPromptState.root).removeClass('focus');
            if (Lampa.Controller && Lampa.Controller.enabled && Lampa.Controller.enabled().name === 'yani_player_skip') {
                Lampa.Controller.toggle('player');
            }
            setTimeout(ensurePlayerSkipUpHook, 0);
        }

        function ensurePlayerSkipUpHook() {
            if (!Lampa.Controller || !Lampa.Controller.enabled) return;
            var enabled = Lampa.Controller.enabled();
            if (!enabled || enabled.name !== 'player' || !enabled.controller || enabled.controller._yani_skip_up) return;
            var originalUp = enabled.controller.up;
            enabled.controller._yani_skip_up = true;
            enabled.controller.up = function () {
                if (skipPromptIsActive()) {
                    focusSkipPrompt();
                    return;
                }
                if (originalUp) return originalUp.apply(this, arguments);
            };
        }

        function focusSkipPrompt() {
            if (!skipPromptIsActive() || !Lampa.Controller || !Lampa.Controller.add) return;
            var button = skipPromptState.root;
            Lampa.Controller.add('yani_player_skip', {
                toggle: function () {
                    if (!skipPromptIsActive()) return;
                    var host = $(button);
                    if (Lampa.Controller.collectionSet) Lampa.Controller.collectionSet(host);
                    if (window.Navigator && Navigator.add) Navigator.add(button);
                    if (Lampa.Controller.collectionFocus) Lampa.Controller.collectionFocus(button, host);
                    $(button).addClass('focus');
                    skipPromptState.focused = true;
                },
                up: returnSkipFocusToPlayer,
                down: returnSkipFocusToPlayer,
                left: returnSkipFocusToPlayer,
                right: returnSkipFocusToPlayer,
                gone: function () {
                    skipPromptState.focused = false;
                    if (skipPromptState.root) $(skipPromptState.root).removeClass('focus');
                },
                back: function () {
                    // Back during a countdown cancels that skip, not playback.
                    var segment = skipPromptState.segment;
                    if (segment && segment.countdown > 0 && playbackWatcher) {
                        playbackWatcher.skipped[segment.type] = 'cancelled';
                        Lampa.Noty.show(t('skip_cancelled'));
                        hideSkipPrompt();
                        return;
                    }
                    if (Lampa.Player && Lampa.Player.close) Lampa.Player.close();
                    else returnSkipFocusToPlayer();
                }
            });
            var enabled = Lampa.Controller.enabled ? Lampa.Controller.enabled() : null;
            var name = enabled && enabled.name;
            if (name === 'player' || name === 'yani_player_skip' || name === 'player_skip') {
                Lampa.Controller.toggle('yani_player_skip');
            }
        }

        function bindSkipAction(element) {
            if (!element || element._yani_skip_bound) return element;
            element._yani_skip_bound = true;
            element.addEventListener('click', function (event) {
                event.preventDefault();
                event.stopPropagation();
                confirmSkipPrompt();
            });
            if (window.$) $(element).on('hover:enter', function () { confirmSkipPrompt(); });
            return element;
        }

        function ensureSkipPrompt() {
            if (skipPromptState.root && document.body.contains(skipPromptState.root)) return skipPromptState.root;
            var button = document.createElement('div');
            button.className = 'yani-skip-prompt selector';
            button.setAttribute('role', 'button');
            skipPromptState.root = bindSkipAction(button);
            return skipPromptState.root;
        }

        function syncSkipPanelButton(segment) {
            var right = document.querySelector('.player-panel__right') ||
                document.querySelector('.player-panel .player-panel__buttons') ||
                document.querySelector('.player-panel');
            if (!right) return;
            var button = skipPromptState.panel;
            if (!button || !document.body.contains(button)) {
                button = document.createElement('div');
                button.className = 'player-panel__button selector yani-skip-panel';
                button.setAttribute('role', 'button');
                skipPromptState.panel = bindSkipAction(button);
            }
            if (skipPromptState.panel.parentNode !== right) right.appendChild(skipPromptState.panel);
            skipPromptState.panel.textContent = skipPromptLabel(segment);
            skipPromptState.panel.style.display = '';
            var enabled = Lampa.Controller && Lampa.Controller.enabled ? Lampa.Controller.enabled() : null;
            if (enabled && enabled.name === 'player_panel' && Lampa.Controller.collectionAppend) {
                Lampa.Controller.collectionAppend(skipPromptState.panel);
            }
        }

        function hideSkipPanelButton() {
            if (skipPromptState.panel) skipPromptState.panel.style.display = 'none';
        }

        function showSkipPrompt(segment, video) {
            var button = ensureSkipPrompt();
            var host = skipPromptHost();
            if (button.parentNode !== host) host.appendChild(button);
            var fresh = skipPromptState.segment !== segment;
            button.textContent = skipPromptLabel(segment);
            button.classList.add('yani-skip-prompt--visible');
            button.classList.toggle('yani-skip-prompt--countdown', segment.countdown > 0);
            skipPromptState.segment = segment;
            skipPromptState.video = video;
            syncSkipPanelButton(segment);
            ensurePlayerSkipUpHook();
            // Match Lampa's native player-skip: take remote focus while the
            // prompt is active so Enter can confirm without a mouse. Only when
            // it appears: the countdown repaints it every second, and a remote
            // that moved away must not be pulled back each time.
            if (fresh && !skipPromptState.focused) focusSkipPrompt();
        }

        function hideSkipPrompt() {
            if (skipPromptState.root) skipPromptState.root.classList.remove('yani-skip-prompt--visible');
            skipPromptState.segment = null;
            skipPromptState.video = null;
            hideSkipPanelButton();
            if (skipPromptState.focused) returnSkipFocusToPlayer();
        }

        function destroySkipPrompt() {
            hideSkipPrompt();
            if (skipPromptState.root && skipPromptState.root.parentNode) skipPromptState.root.parentNode.removeChild(skipPromptState.root);
            skipPromptState.root = null;
            if (skipPromptState.panel && skipPromptState.panel.parentNode) skipPromptState.panel.parentNode.removeChild(skipPromptState.panel);
            skipPromptState.panel = null;
            skipPromptState.focused = false;
        }

        function applySkip(video, segment, state) {
            if (!video || !segment || !state || state.skipped[segment.type]) return;
            state.skipped[segment.type] = true;
            var from = Number(video.currentTime) || segment.interval.start;
            try {
                video.currentTime = segment.interval.end;
            } catch (error) {
                console.warn('[YummyAnime] Could not skip a segment', error);
                state.skipped[segment.type] = false;
                return;
            }
            recordSkip(segment.type, segment.interval.end - from);
            Lampa.Noty.show(segment.label);
            hideSkipPrompt();
        }

        // Kept on the device: how many segments of each type were skipped
        // and how many seconds that saved. Shown on the diagnostics screen.
        var SKIP_STATS_KEY = 'yani_skip_stats';

        function recordSkip(type, seconds) {
            if (!Lampa.Storage || !Lampa.Storage.get || !Lampa.Storage.set) return;
            var stats = Lampa.Storage.get(SKIP_STATS_KEY, {});
            if (typeof stats === 'string') {
                try { stats = JSON.parse(stats); } catch (error) { stats = {}; }
            }
            if (!stats || typeof stats !== 'object') stats = {};
            stats[type] = (Number(stats[type]) || 0) + 1;
            stats.seconds = (Number(stats.seconds) || 0) + Math.max(0, Math.round(Number(seconds) || 0));
            if (!stats.since) stats.since = Date.now();
            Lampa.Storage.set(SKIP_STATS_KEY, stats);
        }

        function confirmSkipPrompt() {
            var state = playbackWatcher;
            var segment = skipPromptState.segment;
            var video = skipPromptState.video || playerVideoElement(state && state.video);
            if (!state || !segment || !video) return;
            applySkip(video, segment, state);
        }

        // Every episode of the dubbing is in Lampa's playlist, so when its own
        // "Next episode" setting is on Lampa opens the next one as a video
        // ends. The plugin must not open it a second time.
        function lampaAdvancesItself() {
            try {
                return Boolean(Lampa.Storage && Lampa.Storage.field && Lampa.Storage.field('playlist_next') &&
                    Lampa.PlayerPlaylist && typeof Lampa.PlayerPlaylist.canNext === 'function' && Lampa.PlayerPlaylist.canNext());
            } catch (error) {
                return false;
            }
        }

        // Lampa is about to replace the playing episode with another one from
        // its playlist. Closing this one must keep the player on screen.
        function beginEpisodeSwitch() {
            if (playbackWatcher) playbackWatcher.switching = true;
        }

        function advancePlaybackWatcher(generation, context, state) {
            if (generation !== playbackWatcherGeneration || playbackWatcher !== state || !state.autoNext || state.advanced) return;
            if (lampaAdvancesItself()) return;
            var closingVideo = state.video;
            state.advanced = true;
            stopPlaybackWatcher();
            advanceToNextEpisode(context, closingVideo);
        }

        function bindPlaybackVideo(generation, context, state, video) {
            if (state.video === video) return;
            if (state.video && state.endedHandler && state.video.removeEventListener) {
                state.video.removeEventListener('ended', state.endedHandler);
            }
            state.video = video;
            state.endedHandler = function () {
                advancePlaybackWatcher(generation, context, state);
            };
            if (video && video.addEventListener) video.addEventListener('ended', state.endedHandler);
        }

        function storeObservedPlayback(generation, context, state, event, finalState) {
            if (generation !== playbackWatcherGeneration || playbackWatcher !== state) return;
            event = event || {};
            var video = playerVideoElement(state.video);
            var eventPosition = Number(event.current);
            var eventDuration = Number(event.duration);
            var position = isFinite(eventPosition) && eventPosition >= 0
                ? eventPosition
                : Number(video && video.currentTime || state.lastObservedPosition || 0);
            var duration = isFinite(eventDuration) && eventDuration > 0
                ? eventDuration
                : Number(video && video.duration || state.lastObservedDuration || context.selected && context.selected.duration || 0);
            if (video) bindPlaybackVideo(generation, context, state, video);
            if (!(position >= 0)) position = 0;
            if (!(duration >= 0)) duration = 0;
            state.lastSeenAt = Date.now();
            if (Math.abs(position - Number(state.lastObservedPosition || 0)) > 0.25) {
                state.lastProgressAt = state.lastSeenAt;
            }
            state.lastObservedPosition = position;
            state.lastObservedDuration = duration;
            if (!(position > 0)) return;

            var now = Date.now();
            if (now - state.lastLocalSync >= 10000 || finalState && Math.abs(position - state.lastLocalPosition) >= 1) {
                state.lastLocalSync = now;
                state.lastLocalPosition = position;
                updatePlaybackProgress(context, position, duration, false);
            }
            if (state.progressSync && (now - state.lastServerSync >= 60000 || finalState && Math.abs(position - state.lastServerPosition) >= 1)) {
                state.lastServerSync = now;
                state.lastServerPosition = position;
                updatePlaybackProgress(context, position, duration, true);
            }
        }

        function bindPlayerProgressEvents(generation, context, state) {
            var listener = window.Lampa && Lampa.PlayerVideo && Lampa.PlayerVideo.listener;
            if (!listener || typeof listener.follow !== 'function') return;
            state.playerTimeHandler = function (event) {
                storeObservedPlayback(generation, context, state, event, false);
            };
            state.playerPauseHandler = function (event) {
                storeObservedPlayback(generation, context, state, event, true);
            };
            state.playerEndedHandler = function (event) {
                storeObservedPlayback(generation, context, state, event, true);
                advancePlaybackWatcher(generation, context, state);
            };
            state.playerDestroyHandler = function (event) {
                // Lampa may remove the underlying media node before Player.callback.
                // Capture the final position while its player object still exists,
                // then restore the title controller immediately instead of waiting
                // for the later callback. Auto-next and stream recovery deliberately
                // close the player themselves and must keep ownership of navigation.
                storeObservedPlayback(generation, context, state, event, true);
                if (!state.advanced && !state.recovering && !state.switching && !state.returnRestoreScheduled) {
                    state.returnRestoreScheduled = true;
                    restorePlaybackInteraction(null, {timeout: 2400, interval: 120});
                }
            };
            state.playerErrorHandler = function (event) {
                recoverInternalPlayback(generation, context, state, event);
            };
            listener.follow('timeupdate', state.playerTimeHandler);
            listener.follow('pause', state.playerPauseHandler);
            listener.follow('ended', state.playerEndedHandler);
            listener.follow('destroy', state.playerDestroyHandler);
            listener.follow('error', state.playerErrorHandler);
        }

        function activeStreamQuality(context, state) {
            var selected = context && context.selected || {};
            var qualities = selected.yani_stream_qualities || {};
            var video = playerVideoElement(state && state.video);
            var activeUrl = String(video && (video.currentSrc || video.src) || '').split('#')[0];
            var labels = Object.keys(qualities);
            for (var index = 0; index < labels.length; index += 1) {
                if (String(qualities[labels[index]] || '').split('#')[0] === activeUrl) return labels[index];
            }
            return String(selected.yani_stream_quality || '');
        }

        // Some streams break off in their last segment. Everything has been
        // shown by then, so this is the end of the episode, not a failure.
        function endedWithError(generation, context, state, event) {
            var video = playerVideoElement(state.video);
            var position = Math.max(Number(state.lastObservedPosition) || 0, Number(video && video.currentTime) || 0);
            var duration = Number(video && video.duration) || 0;
            if (!isFinite(duration) || !(duration > 0)) duration = Number(state.lastObservedDuration) || 0;
            if (!(duration > 0) || position < duration - END_ERROR_SECONDS) return false;
            if (state.endedWithError) return true;
            state.endedWithError = true;
            storeObservedPlayback(generation, context, state, {current: duration, duration: duration}, true);
            // Lampa goes on only after a real end, so it is asked to here.
            if (lampaAdvancesItself() && typeof Lampa.PlayerPlaylist.next === 'function') Lampa.PlayerPlaylist.next();
            else advancePlaybackWatcher(generation, context, state);
            return true;
        }

        function offerAnotherSource(generation, context, state) {
            if (!deps.offerRecovery || playbackWatcher !== state || generation !== playbackWatcherGeneration) return;
            context.selected.yani_stream_quality = activeStreamQuality(context, state);
            var position = Math.floor(state.lastObservedPosition || 0);
            if (position > 0) context.selected.watched = Object.assign({}, context.selected.watched, {end_time: position});
            beginPlaybackNavigation();
            var session = playbackReturnState.session;
            stopPlaybackWatcher();
            closeInternalPlayer(state.video).then(function () {
                if (session === playbackReturnState.session && playbackContext === context) deps.offerRecovery(context);
            });
        }

        function recoverInternalPlayback(generation, context, state, event) {
            if (!event || !event.fatal || generation !== playbackWatcherGeneration || playbackWatcher !== state) return;
            if (!state.recovering && context && context.selected && endedWithError(generation, context, state, event)) return;
            if (state.recovering || !context || !context.selected) return;
            if (state.recoveryAttempts >= INTERNAL_PLAYBACK_RECOVERY_LIMIT) return offerAnotherSource(generation, context, state);
            if (Number(context.selected.yani_internal_recovery_total || 0) >= INTERNAL_PLAYBACK_RECOVERY_TOTAL_LIMIT) return offerAnotherSource(generation, context, state);
            var origin = videoResolverUrl(context.selected);
            if (!origin || isDirectVideoUrl(origin) || !window.LampaYaniStreamResolver ||
                !LampaYaniStreamResolver.canResolve(origin)) return offerAnotherSource(generation, context, state);

            state.recovering = true;
            state.recoveryAttempts += 1;
            context.selected.yani_internal_recovery = state.recoveryAttempts;
            context.selected.yani_internal_recovery_total = Number(context.selected.yani_internal_recovery_total || 0) + 1;
            storeObservedPlayback(generation, context, state, event, true);
            var position = Math.max(0, Number(state.lastObservedPosition || 0));
            var duration = Math.max(0, Number(state.lastObservedDuration || context.selected.duration || 0));
            var preferredQuality = activeStreamQuality(context, state);
            context.selected.watched = context.selected.watched || {};
            context.selected.watched.end_time = Math.floor(position);
            // Lampa's internal player resumes only from `timeline.time`; the
            // `time` field of the playlist item is ignored, so a relaunched stream
            // started again from zero. The watcher of the relaunched player seeks
            // to this position itself once the new stream reports its duration.
            context.selected.yani_resume_seek = Math.floor(position);
            context.selected.yani_resume_kind = 'recovery';
            if (duration > 0) context.selected.duration = Math.floor(duration);
            if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(t('internal_player_recovering'));

            LampaYaniStreamResolver.resolve(origin, {force: true, preferredQuality: preferredQuality}).then(function (result) {
                if (generation !== playbackWatcherGeneration || playbackWatcher !== state) return;
                if (!result || !result.url) return offerAnotherSource(generation, context, state);
                context.selected.yani_stream_url = result.url;
                context.selected.yani_stream_quality = result.quality || '';
                context.selected.yani_stream_qualities = result.qualities || null;
                context.selected.yani_stream_source = result.source || '';
                context.selected.yani_stream_headers = result.headers || null;
                context.selected.yani_stream_headers_required = Boolean(result.headersRequired);
                beginPlaybackNavigation();
                var recoverySession = playbackReturnState.session;
                var closingVideo = state.video;
                stopPlaybackWatcher();
                closeInternalPlayer(closingVideo).then(function () {
                    if (playbackReturnState.session !== recoverySession || playbackContext !== context) return;
                    launchResolvedVideo(context.card, context.group, context.videos, context.selected, result.url, {
                        autoAdvance: true,
                        alternatives: context.alternatives,
                        recovery: true
                    });
                });
            }).catch(function (error) {
                state.recovering = false;
                console.warn('[YummyAnime] Could not refresh an interrupted stream', error);
                offerAnotherSource(generation, context, state);
            });
        }

        function watchPlayback(generation, context, state) {
            // A queued tick from the previous episode must never stop the watcher
            // that belongs to the newly launched player.
            if (generation !== playbackWatcherGeneration || playbackWatcher !== state) return;
            var video = playerVideoElement(state.video);
            if (!video) {
                // The player may still be starting up, so give it a grace period
                // before the watcher gives up on this episode.
                if (Date.now() - state.lastSeenAt > PLAYER_STARTUP_GRACE_MS) stopPlaybackWatcher();
                return;
            }
            bindPlaybackVideo(generation, context, state, video);
            var position = Number(video.currentTime) || 0;
            var duration = Number(video.duration) || 0;
            if (state.resumeSeek > 0 && duration > 0) {
                // Return a recovered stream to where the interrupted one stopped,
                // before the near-zero start is recorded as the viewer's progress.
                var resumeTo = Math.min(state.resumeSeek, Math.max(0, duration - 15));
                // A saved position near the end belongs to an episode that was
                // finished; opening it again means watching it again. A recovered
                // stream always returns to where it broke.
                var nearEnd = state.resumeKind !== 'recovery' && state.resumeSeek >= duration * 0.9;
                state.resumeSeek = 0;
                context.selected.yani_resume_seek = 0;
                if (!nearEnd && resumeTo > 10 && position < resumeTo - 5) {
                    try {
                        video.currentTime = resumeTo;
                        position = resumeTo;
                    } catch (error) {
                        console.warn('[YummyAnime] Could not resume a recovered stream', error);
                    }
                }
            }
            var finalState = video.paused || video.ended || duration > 0 && position >= duration - 2;
            storeObservedPlayback(generation, context, state, {current: position, duration: duration}, finalState);
            if (state.recoveryAttempts > 0 && !video.paused && !video.ended &&
                position >= state.recoveryBaselinePosition + INTERNAL_PLAYBACK_RECOVERY_READY_SECONDS) {
                // A few seconds of advancing playback mean the refreshed stream is
                // healthy. Future, unrelated interruptions get a fresh bounded
                // retry budget instead of inheriting attempts from an old outage.
                state.recoveryAttempts = 0;
                state.recoveryBaselinePosition = position;
                context.selected.yani_internal_recovery = 0;
            }

            var cvhSource = isCvhPlaybackSource(videoResolverUrl(context.selected), context.group);
            if (cvhSource && !video.paused && !video.ended && !state.recovering) {
                var now = Date.now();
                var startupStalled = position <= 0.25 && now - state.startedAt >= CVH_STARTUP_STALL_MS;
                var playbackStalled = position > 0.25 && now - state.lastProgressAt >= CVH_PLAYBACK_STALL_MS;
                if (startupStalled || playbackStalled) {
                    recoverInternalPlayback(generation, context, state, {
                        fatal: true,
                        current: position,
                        duration: duration,
                        reason: startupStalled ? 'cvh-startup-stall' : 'cvh-playback-stall'
                    });
                    return;
                }
            }

            if (state.skipMode !== 'off' && duration >= 60) {
                var rounded = Math.round(duration);
                if (!state.skipLoading && (!state.skipReady || Math.abs((state.skipLength || 0) - rounded) > 15)) {
                    state.segments = [];
                    hideSkipPrompt();
                    loadSkipSegments(generation, context, state, state.skipMode, rounded);
                }
            }

            drawSkipMarks(state, duration);

            var activePrompt = null;
            var prompting = state.skipPrompt;
            state.segments.forEach(function (segment) {
                if (segment.prompt || segment.delay > 0) prompting = true;
                if (state.skipped[segment.type]) return;
                var inside = position >= segment.interval.start && position < segment.interval.end - 1;
                if (state.skipPrompt || segment.prompt) {
                    if (inside) activePrompt = segment;
                    return;
                }
                if (!inside) {
                    delete state.countdowns[segment.type];
                    return;
                }
                // A delayed skip counts down in playing time on its button
                // (a pause holds it) and can be cancelled with Back.
                if (segment.delay > 0) {
                    var countdown = state.countdowns[segment.type] || (state.countdowns[segment.type] = {from: position});
                    var left = Math.ceil(countdown.from + segment.delay - position);
                    if (left > 0) {
                        segment.countdown = left;
                        activePrompt = segment;
                        return;
                    }
                    segment.countdown = 0;
                }
                applySkip(video, segment, state);
            });
            if (prompting) {
                if (activePrompt) showSkipPrompt(activePrompt, video);
                else hideSkipPrompt();
            }

            if (!state.autoNext || duration < 60 || position <= 0) return;
            var remaining = duration - position;
            if (!state.prefetched && remaining <= NEXT_PREFETCH_LEAD) {
                state.prefetched = true;
                prefetchNextEpisode(context);
            }
            if (!state.advanced && video.ended) {
                advancePlaybackWatcher(generation, context, state);
            }
        }

        function videoIdentity(video) {
            if (!video) return '';
            return String(video.video_id || video.id || '') + ':' + window.LampaYaniEpisode.key(window.LampaYaniEpisode.valueOf(video)) + ':' + String(videoSourceUrl(video) || '');
        }

        function nextEpisodeVideo(context) {
            var videos = (context && context.videos) || [];
            var selected = context && context.selected;
            if (!selected || !videos.length) return null;
            var index = videos.indexOf(selected);
            if (index < 0) {
                var selectedId = videoIdentity(selected);
                for (var i = 0; i < videos.length; i++) {
                    if (videoIdentity(videos[i]) === selectedId) {
                        index = i;
                        break;
                    }
                }
            }
            if (index < 0 || index + 1 >= videos.length) return null;
            if (!deps.fillerSkip) return videos[index + 1];
            return videos[deps.fillerSkip.nextIndex(context.card, videos, index)] || null;
        }

        // Resolving a stream costs a round trip through the source's player page,
        // which is long enough to be noticeable between episodes. Doing it while
        // the current episode still plays hides that entirely, and the resolver
        // caches the result for the launch that follows.
        function prefetchNextEpisode(context) {
            var next = nextEpisodeVideo(context);
            if (!next || next.yani_stream_url) return;
            var url = videoSourceUrl(next);
            if (!url || isExternalPlayableUrl(url, next)) return;
            if (!window.LampaYaniStreamResolver || !LampaYaniStreamResolver.canResolve(url)) return;
            next.yani_stream_origin = url;
            LampaYaniStreamResolver.resolve(url, next).then(function (result) {
                if (!result || !result.url) return;
                next.yani_stream_url = result.url;
                next.yani_stream_quality = result.quality || '';
                next.yani_stream_qualities = result.qualities || null;
                next.yani_stream_source = result.source || '';
                next.yani_stream_headers = result.headers || null;
                next.yani_stream_headers_required = Boolean(result.headersRequired);
            }).catch(function (error) {
                // The episode is launched normally later; a failed prefetch only
                // costs the time it would have saved.
                console.warn('[YummyAnime] Next episode prefetch failed', error);
            });
        }

        // Handing the running player to Lampa's own teardown before starting the
        // next episode. Playing on top of it instead leaves the previous <video>
        // and its MediaSource alive, because Lampa only releases the player it
        // considers current — so every automatic advance stranded one more hardware
        // decoder, and after eight to ten of them the renderer died. Measured: each
        // advance added one live video and one live MediaSource, none of which were
        // ever closed, while a manual launch released both every time.
        function releasePlaybackVideo(video) {
            if (!video) return;
            try { video.pause(); } catch (ignorePause) {}
            try {
                video.removeAttribute('src');
                Array.prototype.forEach.call(video.querySelectorAll('source'), function (source) {
                    source.removeAttribute('src');
                });
                if (video.load) video.load();
            } catch (error) {
                console.warn('[YummyAnime] Could not release the previous video element', error);
            }
        }

        function waitForInternalPlayerTeardown(video) {
            var started = Date.now();
            return new Promise(function (resolve) {
                function finish() {
                    setTimeout(resolve, PLAYER_CLOSE_SETTLE_MS);
                }
                function check() {
                    if (!video || !document.documentElement.contains(video)) {
                        finish();
                        return;
                    }
                    if (Date.now() - started >= PLAYER_CLOSE_TIMEOUT_MS) {
                        // A few Lampa builds leave the closed video in the DOM on
                        // slower devices. Explicitly clearing its source releases
                        // the MediaSource and hardware decoder before the next one.
                        releasePlaybackVideo(video);
                        finish();
                        return;
                    }
                    setTimeout(check, PLAYER_CLOSE_POLL_MS);
                }
                setTimeout(check, PLAYER_CLOSE_POLL_MS);
            });
        }

        function closeInternalPlayer(video) {
            var closingVideo = video || playerVideoElement();
            try {
                if (Lampa.Player && Lampa.Player.close) Lampa.Player.close();
            } catch (error) {
                console.warn('[YummyAnime] Could not close the player before advancing', error);
            }
            return waitForInternalPlayerTeardown(closingVideo);
        }

        function titleAiredCount(card) {
            var episodes = card && card.yani_episodes || {};
            return Math.max(0, Number(episodes.aired || episodes.released || episodes.count || episodes.total || 0));
        }

        function autoNextEndMessage(context) {
            var selected = context && context.selected;
            var number = window.LampaYaniEpisode && window.LampaYaniEpisode.number
                ? window.LampaYaniEpisode.number(window.LampaYaniEpisode.valueOf(selected))
                : Number(selected && (selected.number || selected.index) || 0);
            var aired = titleAiredCount(context && context.card);
            if (aired > 0 && isFinite(number) && number >= aired) return t('auto_next_last_title');
            return t('auto_next_last_voice');
        }

        function finishAutoNextPlayback(context, closingVideo) {
            Lampa.Noty.show(autoNextEndMessage(context));
            flushPlaybackProgress(true, context);
            closeInternalPlayer(closingVideo).then(function () {
                restorePlaybackInteraction();
            });
        }

        function advanceToNextEpisode(context, closingVideo) {
            var next = nextEpisodeVideo(context);
            if (!next) {
                finishAutoNextPlayback(context, closingVideo);
                return;
            }
            Lampa.Noty.show(t('auto_next_starting') + ' ' + (next.number || next.index || ''));
            if (deps.fillerSkip) deps.fillerSkip.announce(context.card, context.videos, context.selected, next);
            // Bumping the return session first: closing the player schedules a
            // focus restore back to the detail page, which must not fire while the
            // next episode is opening.
            beginPlaybackNavigation();
            var handoffSession = playbackReturnState.session;
            closeInternalPlayer(closingVideo).then(function () {
                if (playbackReturnState.session !== handoffSession || playbackContext !== context) return;
                launchVideo(context.card, context.group, context.videos, next, {autoAdvance: true, alternatives: context.alternatives || []});
            });
        }

        return {
            setContext: function (context) { playbackContext = context; },
            context: function () { return playbackContext; },
            autoNextEnabled: autoNextEnabled,
            marathonEnabled: marathonEnabled,
            nextEpisodeVideo: nextEpisodeVideo,
            startPlaybackWatcher: startPlaybackWatcher,
            stopPlaybackWatcher: stopPlaybackWatcher,
            flushPlaybackProgress: flushPlaybackProgress,
            destroySkipPrompt: destroySkipPrompt,
            beginEpisodeSwitch: beginEpisodeSwitch
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.PlaybackWatcher = window.LampaYaniPlaybackWatcher = {create: create};
}(window));
