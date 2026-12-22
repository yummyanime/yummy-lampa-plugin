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
    // Title and episode of a YummyPlayer page address, or null.
    function episodeOf(url) {
        var match = YUMMY_PAGE.test(String(url || '')) && String(url).match(/\/player\/(\d+)\/(\d+(?:\.\d+)?)/);
        return match ? {title: match[1], episode: match[2]} : null;
    }

    var YUMMY_PAGE = /^(https:\/\/(?:test\.)?yummyplayer\.me\/player\/[1-9]\d*\/\d+(?:\.\d+)?)(?:\?[^#]*)?$/;

    // YummyPlayer posts its events to, and takes commands from, only the
    // origin named in `parent_origin`; without it that is its own site, so
    // Lampa hears nothing and is not obeyed. A page served from file:// (the
    // TV apps) has the origin "null", which postMessage cannot target, so
    // there it is "*". `start_from` makes the page open at the saved place.
    // Other parameters of the address (YummyAnime's own links pick the team
    // with `default_audio`) are kept.
    function pageUrl(url, resume, origin) {
        var address = String(url || '').replace(/^\/\//, 'https://');
        var match = YUMMY_PAGE.exec(address);
        if (!match) return url;
        origin = /^https?:\/\/[^\/?#]+$/i.test(String(origin || '')) ? String(origin) : '*';
        var kept = (address.split('?')[1] || '').split('&').filter(function (part) {
            return part && !/^(parent_origin|start_from)(=|$)/.test(part);
        });
        var query = kept.concat('parent_origin=' + encodeURIComponent(origin));
        resume = Math.floor(Number(resume) || 0);
        if (resume >= RESUME_FROM) query.push('start_from=' + resume);
        return match[1] + '?' + query.join('&');
    }

    // True when the list already holds YummyPlayer episodes (YummyAnime now
    // lists them itself as "Плеер Yummy", one dubbing per team).
    function hasYummyVideos(list) {
        return (Array.isArray(list) ? list : []).some(function (video) {
            return Boolean(video && YUMMY_PAGE.test(String(video.iframe_url || '').replace(/^\/\//, 'https://')));
        });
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

    // The dubbing of the page to start with: the first of the viewer's own
    // dubbings, in their order, that the page has. Names are compared by `key`
    // (the team-name key of ui-utils); "original" is the Japanese track.
    function pickAudio(audios, voices, key) {
        key = key || function (value) { return String(value || '').trim().toLowerCase(); };
        var list = Array.isArray(audios) ? audios : [];
        var wanted = Array.isArray(voices) ? voices : [];
        for (var i = 0; i < wanted.length; i += 1) {
            var name = key(wanted[i]);
            if (!name) continue;
            for (var j = 0; j < list.length; j += 1) {
                var item = list[j];
                if (item && (item.alias === wanted[i] || item.label && key(item.label) === name)) return item.alias;
            }
        }
        return '';
    }

    var ADAPTERS = {
        yummyplayer: {
            autoplayDelay: 1000,
            // A page that answers but never starts the episode (its source is
            // down) is a failure: another source is offered.
            failUnstarted: true,
            // The page also carries several dubbings and knows its own opening
            // and ending, so it gets the commands below as well.
            extras: true,
            command: function (name, value) {
                if (name === 'duration') return null;
                if (name === 'seek') return {type: 'playback.seek', data: {to: value}};
                if (name === 'audio') return {type: 'source.setAudio', data: {audio: value}};
                if (name === 'quality') return {type: 'source.setQuality', data: {height: value}};
                if (name === 'episode') return {type: 'episodes.select', data: {id: String(value)}};
                if (name === 'skip') return {type: 'playback.skipSegment'};
                // Skipping is decided here, by the viewer's own setting.
                if (name === 'features') return {type: 'features.set', data: {autoSkip: false}};
                if (name === 'chrome') return {type: 'ui.setChromeVisible', data: {visible: Boolean(value)}};
                return {type: 'playback.' + name};
            },
            read: function (message) {
                var type = message && message.type;
                var data = message && message.data || {};
                if (type === 'time' || type === 'seeked') return {type: 'time', value: positive(data.time)};
                if (type === 'duration') return {type: 'duration', value: positive(data.duration)};
                if (type === 'play' || type === 'pause' || type === 'ended') return {type: type};
                if (type === 'audios') return {type: 'audios', value: Array.isArray(data.audios) ? data.audios : []};
                if (type === 'audio') return {type: 'audio', value: data};
                if (type === 'segment') return {type: 'segment', value: data};
                if (type === 'quality') return {type: 'quality', value: data};
                if (type === 'episodes') return {type: 'episodes', value: data && data.episodes};
                if (type === 'error') return {type: 'error', value: data};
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
     * @param {function} [deps.audio] - (audios) alias of the dubbing to start with
     * @param {function} [deps.audioChosen] - ({alias, label}) the viewer switched it
     * @param {function} [deps.skipMode] - the viewer's skip setting: off, op, ed, op_ed, suggest
     * @param {function} [deps.skipDelay] - ('opening'|'ending') seconds to wait before an automatic skip
     * @param {function} [deps.quality] - the saved quality: 'auto' or a frame height
     * @param {function} [deps.qualityChosen] - ('auto' or height) the viewer switched it
     * @param {boolean} [deps.hideChrome] - the page's own controls give way to the panel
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
                hint: state.hint === 'keys' && adapter.extras ? 'keys_extras' : state.hint,
                label: state.label,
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
                    if (adapter.failUnstarted && deps.failed) return fail();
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

        // Once per page: the player closes and the viewer is offered another source.
        function fail() {
            if (destroyed || state.started || state.failed) return;
            state.failed = true;
            stopAutoplay();
            deps.failed();
        }

        function started() {
            if (state.started) return;
            state.started = true;
            stopAutoplay();
            // The page may have restored a later position of its own.
            if (state.resume >= RESUME_FROM && state.position < state.resume - RESUME_FROM) jump(state.resume);
            if (adapter.extras) {
                send('features');
                if (deps.hideChrome) send('chrome', false);
                pickAudio();
                pickQuality();
            }
            show(PANEL_TIME * 2);
        }

        // The page switches dubbings only once it plays, so the choice waits
        // for both the start and the list.
        function pickAudio() {
            if (!state.started || state.audioPicked || !state.audios.length || !deps.audio) return;
            state.audioPicked = true;
            var alias = deps.audio(state.audios);
            var active = state.audios.filter(function (item) { return item && item.active; })[0];
            if (alias && (!active || active.alias !== alias)) send('audio', alias);
        }

        // Frame heights the page offers, best first, after "auto".
        function qualities() {
            var list = (state.quality && Array.isArray(state.quality.available) ? state.quality.available : [])
                .map(Number).filter(function (value) { return value > 0; })
                .sort(function (a, b) { return b - a; });
            return list.length ? ['auto'].concat(list) : [];
        }

        // The saved height, or the nearest lower one the page has.
        function pickQuality() {
            if (!state.started || state.qualityPicked || !state.quality || !deps.quality) return;
            var list = qualities();
            if (!list.length) return;
            state.qualityPicked = true;
            var wanted = deps.quality();
            if (!wanted || wanted === 'auto') return;
            var height = list.filter(function (value) { return value !== 'auto' && value <= Number(wanted); })[0] || list[list.length - 1];
            if (height !== 'auto' && (state.quality.auto || Number(state.quality.height) !== height)) send('quality', height);
        }

        function cycleQuality() {
            var list = qualities();
            if (!adapter.extras || list.length < 2 || !state.started) return show();
            var current = state.quality.auto ? 'auto' : Number(state.quality.height);
            var next = list[(list.indexOf(current) + 1) % list.length];
            state.quality = Object.assign({}, state.quality, {auto: next === 'auto', height: next === 'auto' ? state.quality.height : next});
            state.hint = 'quality';
            state.label = next === 'auto' ? '' : next + 'p';
            send('quality', next);
            if (deps.qualityChosen) deps.qualityChosen(next);
            show();
        }

        function audioIndex() {
            var current = state.audio && state.audio.alias;
            for (var i = 0; i < state.audios.length; i += 1) {
                if (current ? state.audios[i].alias === current : state.audios[i].active) return i;
            }
            return 0;
        }

        function cycleAudio(direction) {
            if (!adapter.extras || state.audios.length < 2 || !state.started) return show();
            var next = state.audios[(audioIndex() + direction + state.audios.length) % state.audios.length];
            state.audio = next;
            state.byKey = true;
            state.hint = 'audio';
            state.label = next.label || '';
            send('audio', next.alias);
            show();
        }

        // Openings and endings come from the page: it knows them for its own
        // file. Whether they are skipped follows the viewer's setting.
        var countdownTimer = null;

        function stopCountdown() {
            if (countdownTimer) clearTimeout(countdownTimer);
            countdownTimer = null;
        }

        // An automatic skip after the delay of the skip settings; OK skips at
        // once, leaving the segment (a seek) cancels it.
        function countdown(value, left) {
            stopCountdown();
            if (state.segment !== value) return;
            if (left <= 0) {
                state.segment = null;
                state.hint = '';
                send('skip');
                if (panelTimer) draw(true);
                return;
            }
            state.hint = 'skip_in';
            state.label = String(left);
            show(PANEL_TIME);
            countdownTimer = setTimeout(function () { countdown(value, left - 1); }, 1000);
        }

        function segment(value) {
            var kind = value && value.kind;
            if (kind !== 'opening' && kind !== 'ending') return;
            if (value.action !== 'entered') {
                if (state.segment && state.segment.kind === kind) {
                    stopCountdown();
                    state.segment = null;
                    if (state.hint === 'skip' || state.hint === 'skip_in') state.hint = '';
                    if (panelTimer) draw(true);
                }
                return;
            }
            var mode = deps.skipMode ? String(deps.skipMode() || 'off') : 'off';
            if (mode === 'op_ed' || mode === 'op' && kind === 'opening' || mode === 'ed' && kind === 'ending') {
                var delay = deps.skipDelay ? Math.max(0, Math.floor(Number(deps.skipDelay(kind)) || 0)) : 0;
                if (!delay) {
                    send('skip');
                    return;
                }
                state.segment = value;
                countdown(value, delay);
                return;
            }
            if (mode === 'off') return;
            state.segment = value;
            state.hint = 'skip';
            show(Math.max(PANEL_TIME, (Number(value.end) - Number(value.start)) * 1000 || 0));
        }

        function enter() {
            if (!state.segment) return toggle();
            stopCountdown();
            state.segment = null;
            state.hint = '';
            send('skip');
            show();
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
            } else if (event.type === 'audios') {
                state.audios = event.value.filter(function (item) { return item && typeof item.alias === 'string'; });
                pickAudio();
            } else if (event.type === 'audio') {
                state.audio = event.value;
                if (state.byKey && deps.audioChosen && event.value && event.value.alias) deps.audioChosen(event.value);
                state.byKey = false;
            } else if (event.type === 'segment') {
                segment(event.value);
            } else if (event.type === 'error') {
                if (adapter.failUnstarted && deps.failed) fail();
            } else if (event.type === 'episodes') {
                if (Array.isArray(event.value)) episodes = event.value.map(function (item) { return item && String(item.id); });
            } else if (event.type === 'quality') {
                state.quality = event.value || null;
                pickQuality();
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

        // Episode ids the page has in its own list (YummyPlayer).
        var episodes = [];

        // The page switches to another episode of its list itself, without
        // loading again: false when it does not list that episode.
        function switchEpisode(id, resume) {
            if (!adapter.extras || destroyed || episodes.indexOf(String(id)) < 0) return false;
            open({resume: resume, replaced: true});
            send('episode', id);
            return true;
        }

        // Opens an episode, the first one or the next in the same frame.
        function open(options) {
            options = options || {};
            stopCountdown();
            if (seekTimer) clearTimeout(seekTimer);
            seekTimer = null;
            state = {
                playing: null, started: false, ended: false,
                position: 0, duration: 0, target: null, sentAt: 0, tries: 0, askedAt: 0,
                presses: 0, pressedAt: 0, direction: 0,
                resume: Math.max(0, Number(options.resume) || 0),
                hint: 'keys',
                label: '',
                audios: [], audio: null, audioPicked: false, byKey: false, segment: null,
                quality: null, qualityPicked: false,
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
            stopCountdown();
        }

        return {
            open: open,
            switchEpisode: switchEpisode,
            receive: receive,
            destroy: destroy,
            // Lampa's controller handlers; Back stays with the player screen.
            controls: {
                enter: enter,
                playpause: toggle,
                play: play,
                pause: pause,
                left: function () { rewind(-1); },
                right: function () { rewind(1); },
                rewindBack: function () { rewind(-1); },
                rewindForward: function () { rewind(1); },
                up: cycleQuality,
                down: function () { cycleAudio(1); }
            }
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.EmbeddedRemote = window.LampaYaniEmbeddedRemote = {
        create: create,
        pageUrl: pageUrl,
        episodeOf: episodeOf,
        pickAudio: pickAudio,
        yummyVideos: yummyVideos,
        hasYummyVideos: hasYummyVideos,
        kindOf: kindOf,
        clock: clock
    };
}(window));
