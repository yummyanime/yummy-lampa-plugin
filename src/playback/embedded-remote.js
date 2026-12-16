(function (window) {
    'use strict';

    // Remote control of an embedded Kodik, Alloha or CVH page.
    //
    // A cross-origin frame accepts no key presses from this page, but these
    // players read messages and report back through them: play, pause, seek,
    // position and the end of the episode. So the keys stay with Lampa and the
    // player still obeys the remote, keeps the progress and can go on to the
    // next episode. Used on webOS and Tizen, see ui-player.js.

    var KODIK = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:kodikplayer\.com|kodik\.(?:info|biz|cc|site|com|tv)|aniqit\.com)(?::\d+)?\//i;
    var ALLOHA = /^https?:\/\/(?:(?:[a-z0-9-]+\.)*alloha\.yani\.tv(?::\d+)?\/|[^?#]*\/embed\/alloha\.html\?)/i;

    // CVH's own player inside the page of the YummyAnime site.
    var CVH = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:yummyani\.me|yani\.tv)(?::\d+)?\/iframeCVH\.html(?:[?#]|$)/i;

    var SEEK_STEP = 10;
    var SEEK_DELAY = 450;
    var SEEK_RETRY = 2000;
    var SEEK_TRIES = 6;
    var AUTOPLAY_EVERY = 1500;
    var AUTOPLAY_LIMIT = 30000;
    var PANEL_TIME = 2800;
    var RESUME_FROM = 15;

    function positive(value) {
        value = Number(value);
        return isFinite(value) && value >= 0 ? value : null;
    }

    function parse(data) {
        if (typeof data !== 'string') return data;
        if (data.charAt(0) !== '{') return null;
        try { return JSON.parse(data); } catch (ignore) { return null; }
    }

    // Each adapter turns a command into the player's message and the player's
    // message into {type, value}; anything else it reports is null.
    var YUMMY = /^https:\/\/(?:test\.)?yummyplayer\.me\/player\/([1-9]\d*)\/(\d+(?:\.\d+)?)$/;
    var YUMMY_PAGE = /^(https:\/\/(?:test\.)?yummyplayer\.me\/player\/[1-9]\d*\/\d+(?:\.\d+)?)(?:\?[^#]*)?$/;

    // YummyPlayer posts its events to, and takes commands from, only the
    // origin named in `parent_origin`; without it that is its own site, so
    // Lampa hears nothing and is not obeyed. A page served from file:// (the
    // TV apps) has the origin "null", which postMessage cannot target, so
    // there it is "*". `start_from` makes the page open at the saved place.
    function pageUrl(url, resume, origin) {
        var match = YUMMY_PAGE.exec(String(url || '').replace(/^\/\//, 'https://'));
        if (!match) return url;
        origin = /^https?:\/\/[^\/?#]+$/i.test(String(origin || '')) ? String(origin) : '*';
        var query = '?parent_origin=' + encodeURIComponent(origin);
        resume = Math.floor(Number(resume) || 0);
        if (resume >= RESUME_FROM) query += '&start_from=' + resume;
        return match[1] + query;
    }

    function yummyVideos(id, rows) {
        var seen = {};
        var videos = [];
        (Array.isArray(rows) ? rows : []).forEach(function (row) {
            var match = row && row.status === 'ready' && YUMMY.exec(row.player);
            if (!match || match[1] !== String(id) || match[2] !== String(row.episode)) return;
            var number = Number(match[2]);
            if (seen[number]) return;
            seen[number] = true;
            videos.push({
                video_id: '', number: match[2], index: number, iframe_url: row.player,
                data: {player: 'YummyPlayer', dubbing: 'YummyPlayer'}
            });
        });
        return videos.sort(function (a, b) { return a.index - b.index; });
    }

    var ADAPTERS = {
        yummyplayer: {
            autoplayDelay: 1000,
            command: function (name, value) {
                if (name === 'duration') return null;
                if (name === 'seek') return {type: 'playback.seek', data: {to: value}};
                return {type: 'playback.' + name};
            },
            read: function (message) {
                var type = message && message.type;
                var data = message && message.data || {};
                if (type === 'time' || type === 'seeked') return {type: 'time', value: positive(data.time)};
                if (type === 'duration') return {type: 'duration', value: positive(data.duration)};
                if (type === 'play' || type === 'pause' || type === 'ended') return {type: type};
                return null;
            }
        },
        kodik: {
            // The page waits for a click on its play button unless told to play.
            autoplayDelay: 1000,
            command: function (name, value) {
                var body = {method: name};
                if (name === 'seek') body.seconds = value;
                return name === 'duration' ? null : {key: 'kodik_player_api', value: body};
            },
            read: function (data) {
                var key = data && data.key;
                if (key === 'kodik_player_time_update') return {type: 'time', value: positive(data.value)};
                if (key === 'kodik_player_duration_update') return {type: 'duration', value: positive(data.value)};
                if (key === 'kodik_player_seek') return {type: 'time', value: positive(data.value && data.value.time)};
                if (key === 'kodik_player_play') return {type: 'play'};
                if (key === 'kodik_player_pause') return {type: 'pause'};
                if (key === 'kodik_player_video_ended') return {type: 'ended'};
                return null;
            }
        },
        alloha: {
            // Starts by itself (autoplay=1); asked again only if it did not.
            autoplayDelay: 7000,
            command: function (name, value) {
                var body = {api: name};
                if (name === 'seek') body.value = value;
                return JSON.stringify(body);
            },
            read: function (data) {
                var event = data && data.event;
                if (event === 'timeupdate' || event === 'seek') return {type: 'time', value: positive(data.time)};
                if (event === 'duration') return {type: 'duration', value: positive(data.time)};
                if (event === 'play') return {type: 'play', value: positive(data.time)};
                if (event === 'pause') return {type: 'pause', value: positive(data.time)};
                return null;
            }
        },
        cvh: {
            autoplayDelay: 1000,
            command: function (name, value) {
                if (name === 'duration') return null;
                return name === 'seek' ? {method: name, seconds: value} : {method: name};
            },
            read: function (data) {
                var key = data && data.key;
                if (key === 'player_time_update') return {type: 'time', value: positive(data.value)};
                if (key === 'player_duration_update') return {type: 'duration', value: positive(data.value)};
                if (key === 'player_play') return {type: 'play'};
                if (key === 'player_pause') return {type: 'pause'};
                if (key === 'player_video_ended') return {type: 'ended'};
                return null;
            }
        }
    };

    function kindOf(url) {
        url = String(url || '').replace(/^\/\//, 'https://');
        if (YUMMY_PAGE.test(url)) return 'yummyplayer';
        if (KODIK.test(url)) return 'kodik';
        if (ALLOHA.test(url)) return 'alloha';
        if (CVH.test(url)) return 'cvh';
        return '';
    }

    function clock(seconds) {
        seconds = Math.max(0, Math.floor(Number(seconds) || 0));
        var hours = Math.floor(seconds / 3600);
        var minutes = Math.floor(seconds % 3600 / 60);
        var rest = seconds % 60;
        return (hours ? hours + ':' + (minutes < 10 ? '0' : '') : '') + minutes + ':' + (rest < 10 ? '0' : '') + rest;
    }

    // A held key moves faster the longer it is held.
    function seekStep(presses) {
        return presses > 14 ? SEEK_STEP * 6 : presses > 5 ? SEEK_STEP * 3 : SEEK_STEP;
    }

    /**
     * @param {object} deps
     * @param {string} deps.kind - 'kodik', 'alloha' or 'cvh'
     * @param {function} deps.send - posts a message to the embedded page
     * @param {function} deps.view - draws {playing, position, duration, hint, visible}
     * @param {function} deps.progress - (position, duration, final)
     * @param {function} deps.ended - the episode played to its end
     */
    function create(deps) {
        var adapter = ADAPTERS[deps.kind];
        if (!adapter) return null;
        var state = {};
        var seekTimer = null;
        var panelTimer = null;
        var autoplayTimer = null;
        var destroyed = false;

        function send(name, value) {
            var message = adapter.command(name, value);
            if (message && !destroyed) deps.send(message);
        }

        function draw(visible) {
            if (deps.view) deps.view({
                playing: state.playing !== false,
                position: state.target === null ? state.position : state.target,
                duration: state.duration,
                hint: state.hint,
                visible: visible
            });
        }

        function show(time) {
            if (destroyed) return;
            draw(true);
            if (panelTimer) clearTimeout(panelTimer);
            panelTimer = setTimeout(function () {
                panelTimer = null;
                state.hint = '';
                draw(false);
            }, time || PANEL_TIME);
        }

        function stopAutoplay() {
            if (autoplayTimer) clearTimeout(autoplayTimer);
            autoplayTimer = null;
        }

        // The page gets its player some seconds after it opens, and says nothing
        // about being ready, so it is asked to play until it does.
        function autoplay(spent) {
            stopAutoplay();
            var wait = spent ? AUTOPLAY_EVERY : adapter.autoplayDelay;
            autoplayTimer = setTimeout(function () {
                autoplayTimer = null;
                if (destroyed || state.started) return;
                if (spent + wait > AUTOPLAY_LIMIT) {
                    state.playing = false;
                    state.hint = 'start';
                    return show(PANEL_TIME * 3);
                }
                send('play');
                autoplay(spent + wait);
            }, wait);
        }

        // Until the page arrives at a new place its position is the old one:
        // nothing is saved on the way, and closing the player saves the target.
        function report(final) {
            if (!state.started || !deps.progress) return;
            if (state.target !== null && !final) return;
            var position = state.target === null ? state.position : state.target;
            if (position > 0) deps.progress(position, state.duration, Boolean(final));
        }

        function askDuration() {
            if (state.duration || Date.now() - state.askedAt < 5000) return;
            state.askedAt = Date.now();
            send('duration');
        }

        function started() {
            if (state.started) return;
            state.started = true;
            stopAutoplay();
            // The page may have restored a later position of its own.
            if (state.resume >= RESUME_FROM && state.position < state.resume - RESUME_FROM) jump(state.resume);
            show(PANEL_TIME * 2);
        }

        function sendSeek() {
            state.tries += 1;
            state.sentAt = Date.now();
            send('seek', state.target);
        }

        function jump(target) {
            state.target = target;
            state.tries = 0;
            state.ended = false;
            sendSeek();
        }

        function finish() {
            if (state.ended || !state.started) return;
            state.ended = true;
            state.playing = false;
            if (state.duration > 0) state.position = state.duration;
            report(true);
            if (deps.ended) deps.ended();
        }

        function atEnd(value) {
            return state.duration > 0 && value !== null && value !== undefined && value >= state.duration - 1.5;
        }

        function moved(value) {
            if (value === null) return;
            if (state.target !== null) {
                // While keys are still being pressed, or until the page arrives at
                // the new place, its old position must not pull the bar back.
                if (seekTimer) return;
                // Alloha drops a seek that comes before it has buffered anything,
                // so it is repeated until the player gets there.
                if (Math.abs(value - state.target) > 5) {
                    if (Date.now() - state.sentAt < SEEK_RETRY) return;
                    if (state.tries < SEEK_TRIES) return sendSeek();
                }
                state.target = null;
            }
            state.position = value;
            if (state.playing === null) state.playing = true;
            started();
            askDuration();
            report(false);
            if (panelTimer) draw(true);
        }

        function receive(raw) {
            if (destroyed || Date.now() < state.ignoreUntil) return;
            var event = adapter.read(parse(raw));
            if (!event) return;
            if (event.type === 'duration') {
                if (event.value > 0) state.duration = event.value;
            } else if (event.type === 'time') {
                moved(event.value);
            } else if (event.type === 'play') {
                state.playing = true;
                state.ended = false;
                stopAutoplay();
                if (panelTimer) draw(true);
            } else if (event.type === 'pause') {
                state.playing = false;
                if (atEnd(event.value)) return finish();
                report(true);
                if (panelTimer) draw(true);
            } else if (event.type === 'ended') {
                finish();
            }
        }

        function play() {
            // Before the page has a player the message is lost, so asking goes on.
            if (state.started) state.playing = true;
            send('play');
            show();
        }

        function pause() {
            stopAutoplay();
            state.playing = false;
            send('pause');
            show();
        }

        function toggle() {
            if (state.playing) pause();
            else play();
        }

        function rewind(direction) {
            if (!state.started) return show();
            var now = Date.now();
            state.presses = now - state.pressedAt < 700 && state.direction === direction ? state.presses + 1 : 1;
            state.pressedAt = now;
            state.direction = direction;
            var from = state.target === null ? state.position : state.target;
            var target = Math.max(0, from + direction * seekStep(state.presses));
            if (state.duration > 0) target = Math.min(target, Math.max(0, state.duration - 3));
            state.target = target;
            show();
            if (seekTimer) clearTimeout(seekTimer);
            seekTimer = setTimeout(function () {
                seekTimer = null;
                if (!destroyed) jump(state.target);
            }, SEEK_DELAY);
        }

        // Opens an episode, the first one or the next in the same frame.
        function open(options) {
            options = options || {};
            if (seekTimer) clearTimeout(seekTimer);
            seekTimer = null;
            state = {
                playing: null, started: false, ended: false,
                position: 0, duration: 0, target: null, sentAt: 0, tries: 0, askedAt: 0,
                presses: 0, pressedAt: 0, direction: 0,
                resume: Math.max(0, Number(options.resume) || 0),
                hint: 'keys',
                // Last words of the page that was in the frame before.
                ignoreUntil: options.replaced ? Date.now() + 1000 : 0
            };
            autoplay(0);
        }

        function destroy() {
            if (destroyed) return;
            if (!state.ended) report(true);
            destroyed = true;
            stopAutoplay();
            if (seekTimer) clearTimeout(seekTimer);
            if (panelTimer) clearTimeout(panelTimer);
            seekTimer = panelTimer = null;
        }

        return {
            open: open,
            receive: receive,
            destroy: destroy,
            // Lampa's controller handlers; Back stays with the player screen.
            controls: {
                enter: toggle,
                playpause: toggle,
                play: play,
                pause: pause,
                left: function () { rewind(-1); },
                right: function () { rewind(1); },
                rewindBack: function () { rewind(-1); },
                rewindForward: function () { rewind(1); },
                up: function () { show(); },
                down: function () { show(); }
            }
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.EmbeddedRemote = window.LampaYaniEmbeddedRemote = {
        create: create,
        pageUrl: pageUrl,
        yummyVideos: yummyVideos,
        kindOf: kindOf,
        clock: clock
    };
}(window));
