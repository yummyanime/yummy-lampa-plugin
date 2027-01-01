(function (window) {
    'use strict';
    // Latest test only, in memory. No URLs, message bodies or error text.
    var lastRun = [];
    function startProbe(html, iframe, send) {
        var mode = Lampa.Storage && Lampa.Storage.get('yani_yummy_probe', 'off');
        if (['normal', 'once', 'silent'].indexOf(mode) < 0) return null;
        var panel = $('<div class="yani-player__probe"></div>');
        html.append(panel);
        var since = Date.now(), lines = [], sent = 0, received = 0, position = '-';
        var loaded = false, stopped = false, playTimer, last = '', repeats = 0;
        var ua = (window.navigator || {}).userAgent || '';
        var device = (ua.match(/Android [0-9.]+/) || [''])[0] + ' ' + (ua.match(/Chrome\/\d+/) || [''])[0];
        var label = {normal: 'A', once: 'B', silent: 'C'}[mode];
        var protocol = (window.location || {}).protocol || '?';
        function seconds() { return Math.floor((Date.now() - since) / 1000); }
        function draw() {
            var head = 'YP ' + label + '  ' + seconds() + 's  TX ' + sent + '  RX ' + received + '  t=' + position;
            var info = device + ' ' + protocol + ' ' + (window.document.activeElement === iframe[0] ? 'iframe' : 'Lampa') + (loaded ? ' load+' : ' load-');
            lastRun = [head, info].concat(lines.slice().reverse());
            panel.text(lastRun.slice(0, 10).join('\n'));
        }
        function log(name) {
            if (stopped) return;
            if (last === name) {
                repeats++;
                lines[lines.length - 1] = seconds() + 's ' + name + ' ×' + repeats;
                return;
            }
            last = name;
            repeats = 1;
            lines.push(seconds() + 's ' + name);
            if (lines.length > 60) lines.shift();
            draw();
        }
        function message(raw, outgoing) {
            if (outgoing) sent++;
            else received++;
            if (typeof raw === 'string' && raw.length < 65536) {
                try { raw = JSON.parse(raw); } catch (ignore) {}
            }
            var type = raw && raw.type;
            var data = raw && raw.data || {};
            if (typeof type !== 'string' || !/^[a-z][a-z0-9_.:-]{0,39}$/i.test(type)) type = '?';
            if (type === 'time' && typeof data.time === 'number') position = Math.floor(data.time);
            if (type === 'error' && typeof data.code === 'number') type += ' ' + data.code;
            log((outgoing ? '→ ' : '← ') + type);
        }
        iframe.on('load', function () {
            if (stopped) return;
            if (!loaded && mode === 'once') {
                playTimer = setTimeout(function () { if (!stopped) send({type: 'playback.play'}); }, 1000);
            }
            loaded = true;
            log('iframe.load');
        }).on('error', function () { log('iframe.error'); });
        log('open');
        var clock = setInterval(draw, 1000);
        return {
            normal: mode === 'normal', message: message, log: log,
            stop: function () {
                clearInterval(clock);
                clearTimeout(playTimer);
                log('close');
                stopped = true;
            }
        };
    }

    function create(object, deps) {
        deps = deps || {};
        // A missing dependency used to throw while the component was being
        // built, and Lampa answers that by drawing its empty-list screen - so a
        // playable episode looked like a title with no sources at all. Nothing
        // here is worth losing the player over.
        var t = deps.t || function (name) { return name; };
        var closing = false;
        var screensaverPreviousState = null;
        var screensaverClaimed = false;
        var wakeLock = null;
        var wakeLockRequest = null;
        var html = $('<div class="yani-player"></div>');
        var iframe = $('<iframe class="yani-player__iframe" frameborder="0" allowfullscreen></iframe>');
        // Claiming the screen must never be able to take the player down with
        // it: this component is what a viewer sees instead of the video when
        // anything in it throws.
        function claimScreen(on) {
            try {
                var body = $('body');
                if (!body || typeof body.addClass !== 'function') return;
                if (on) body.addClass('yani-player-open');
                else body.removeClass('yani-player-open');
            } catch (error) {}
        }

        function requestWakeLock() {
            if (closing || wakeLock || wakeLockRequest) return;
            try {
                if (!window.navigator || !window.navigator.wakeLock ||
                    typeof window.navigator.wakeLock.request !== 'function') return;
                if (window.document && window.document.hidden) return;
                wakeLockRequest = window.navigator.wakeLock.request('screen');
                Promise.resolve(wakeLockRequest).then(function (lock) {
                    wakeLockRequest = null;
                    if (closing) {
                        if (lock && typeof lock.release === 'function') lock.release();
                        return;
                    }
                    wakeLock = lock || null;
                    if (wakeLock && typeof wakeLock.addEventListener === 'function') {
                        wakeLock.addEventListener('release', function () { wakeLock = null; });
                    }
                }).catch(function () { wakeLockRequest = null; });
            } catch (error) { wakeLockRequest = null; }
        }

        function onVisibilityChange() {
            if (!window.document || !window.document.hidden) requestWakeLock();
        }

        function holdPlaybackAwake() {
            if (screensaverClaimed) return;
            screensaverClaimed = true;
            try {
                var screensaver = window.Lampa && Lampa.Screensaver;
                if (screensaver) {
                    screensaverPreviousState = typeof screensaver.enabled === 'boolean' ? screensaver.enabled : null;
                    if (typeof screensaver.stop === 'function') screensaver.stop();
                    if (typeof screensaver.disable === 'function') screensaver.disable();
                }
            } catch (error) {}
            try {
                if (window.document && window.document.addEventListener) {
                    window.document.addEventListener('visibilitychange', onVisibilityChange);
                }
            } catch (error) {}
            requestWakeLock();
        }

        function releasePlaybackAwake() {
            if (!screensaverClaimed) return;
            screensaverClaimed = false;
            try {
                if (window.document && window.document.removeEventListener) {
                    window.document.removeEventListener('visibilitychange', onVisibilityChange);
                }
            } catch (error) {}
            try {
                if (wakeLock && typeof wakeLock.release === 'function') wakeLock.release();
            } catch (error) {}
            wakeLock = null;
            try {
                var screensaver = window.Lampa && Lampa.Screensaver;
                if (screensaverPreviousState === true && screensaver && typeof screensaver.enable === 'function') {
                    screensaver.enable();
                } else if (screensaverPreviousState === false && screensaver && typeof screensaver.disable === 'function') {
                    screensaver.disable();
                }
            } catch (error) {}
            screensaverPreviousState = null;
        }

        function close() {
            if (closing) return;
            closing = true;
            releaseFocus();
            stopRemote();
            // Stop the remote page before restoring the previous Lampa
            // controller. This prevents its media and key handlers surviving
            // behind the title card after Back.
            iframe.attr('src', 'about:blank');
            releasePlaybackAwake();
            claimScreen(false);
            if (deps.goBack) deps.goBack();
        }

        // The embedded page owns the keys while it is open.
        //
        // This screen used to carry a back control, and being the only focusable
        // element in the collection it received every OK press - so the play
        // button and the controls of the embedded player could never be reached
        // with a remote. Nothing of ours is focusable now: the iframe takes the
        // focus, its own page decides what the arrows and OK do, and Back is
        // the one key this component still answers.
        // Whether the keys may be handed to the embedded page at all.
        //
        // Doing so is what lets a real OK press reach the page's play button
        // on Android TV, where there is no pointer. It is also what breaks
        // Back on webOS: there Back is an ordinary key event delivered to the
        // focused document, so with the focus inside a cross-origin frame the
        // press goes to the Sibnet page and Lampa never sees it - the player
        // cannot be left. Android's Back is handled by the app itself and is
        // unaffected. So the handover is done only where Back survives it.
        var handOverFocus = Boolean(deps.handOverFocus);

        function focusPlayer() {
            if (!handOverFocus) return;
            try {
                var node = iframe[0];
                if (!node) return;
                if (node.focus) node.focus();
                // Focusing the element is not the same as handing the keys to
                // the page inside it. `contentWindow.focus()` is one of the few
                // things allowed across origins, and it moves the browsing
                // context itself - which is what makes a real OK press from the
                // remote arrive at the embedded player rather than at Lampa.
                // Synthetic events are not an option here: a cross-origin frame
                // accepts none, so the page's own play button can only ever be
                // pressed by genuine input.
                if (node.contentWindow && node.contentWindow.focus) node.contentWindow.focus();
            } catch (error) {}
        }

        // The embedded page sets up its own player after load and can take the
        // focus back while doing so. A couple of late attempts cost nothing and
        // cover the slow start of a television.
        function focusPlayerRepeatedly() {
            focusPlayer();
            [400, 1200, 3000].forEach(function (delay) {
                setTimeout(function () { if (!closing) focusPlayer(); }, delay);
            });
        }

        // Takes the keys back from the embedded page where Back is a key event.
        //
        // Not handing the focus over is not enough on webOS and Tizen: a click with the
        // pointer, or the page itself, moves the focus into the frame, and Back
        // is lost from then on. A cross-origin frame reports nothing about its
        // keys, so the focus is checked regularly and returned to this screen.
        // The pointer keeps working in the page: clicks do not need the focus.
        var reclaimFocus = !handOverFocus && Boolean(deps.reclaimFocus);
        var reclaimTimer = null;

        function takeFocusBack() {
            try {
                if (closing || !window.document || window.document.activeElement !== iframe[0]) return;
                if (iframe[0].blur) iframe[0].blur();
                if (window.focus) window.focus();
                if (html[0].focus) html[0].focus();
            } catch (error) {}
        }

        function keepFocus() {
            if (reclaimFocus && !reclaimTimer) reclaimTimer = setInterval(takeFocusBack, 300);
        }

        function releaseFocus() {
            if (reclaimTimer) clearInterval(reclaimTimer);
            reclaimTimer = null;
        }

        // Kodik, Alloha and CVH obey messages, so where the keys stay with Lampa they
        // are turned into commands for the page. See embedded-remote.js.
        var session = deps.session && deps.session(object) || null;
        var remote = null;
        var remoteKind = '';
        var probe = null;
        var panel = null;

        function postToPage(message) {
            try {
                if (iframe[0] && iframe[0].contentWindow) iframe[0].contentWindow.postMessage(message, '*');
                if (probe) probe.message(message, true);
            } catch (error) { if (probe) probe.log('postMessage.error'); }
        }

        // A page that never says a word - its script failed on an old TV
        // browser, or the frame was refused - leaves a black screen at 0:00.
        // CVH's page reports within seconds, during the ad as well. The player
        // closes first: it covers Lampa's notices.
        var silenceTimer = null;
        function watchSilence() {
            silenceTimer = setTimeout(function () {
                silenceTimer = null;
                if (closing) return;
                var failed = session && session.failed;
                close();
                if (failed) failed();
                else Lampa.Noty.show(t('cvh_page_silent'));
            }, 25000);
        }
        function stopSilenceWatch() {
            if (silenceTimer) clearTimeout(silenceTimer);
            silenceTimer = null;
        }

        function onPageMessage(event) {
            if (!iframe[0] || !event || !event.source || event.source !== iframe[0].contentWindow) return;
            stopSilenceWatch();
            if (probe) probe.message(event.data, false);
            if (remote) remote.receive(event.data);
        }

        function buildPanel() {
            var part = function (name) { return $('<div class="yani-player__' + name + '"></div>'); };
            panel = {root: part('panel'), title: part('title'), state: part('state'), time: part('time'), fill: part('fill'), hint: part('hint')};
            panel.title.text(object && object.title || '');
            panel.root.append(panel.title)
                .append(part('line').append(panel.state).append(part('bar').append(panel.fill)).append(panel.time))
                .append(panel.hint);
            html.append(panel.root);
        }

        function drawPanel(view) {
            if (!panel) return;
            var clock = window.LampaYaniEmbeddedRemote.clock;
            panel.root.toggleClass('yani-player__panel--visible', Boolean(view.visible));
            panel.state.toggleClass('yani-player__state--paused', !view.playing);
            panel.time.text(clock(view.position) + (view.duration > 0 ? ' / ' + clock(view.duration) : ''));
            panel.fill.css('width', (view.duration > 0 ? Math.min(100, view.position / view.duration * 100) : 0) + '%');
            panel.hint.text(hintText(view));
        }

        function hintText(view) {
            if (view.hint === 'audio') return t('embedded_remote_audio') + ': ' + (view.label || t('embedded_remote_original'));
            if (view.hint === 'skip_in') return t('embedded_remote_skip_in').replace('{seconds}', view.label);
            if (view.hint === 'quality') return t('embedded_remote_quality') + ': ' + (view.label || t('embedded_remote_auto'));
            var key = {start: 'embedded_remote_start', keys: 'embedded_remote_keys', keys_extras: 'embedded_remote_keys_extras', skip: 'embedded_remote_skip'}[view.hint];
            return key ? t(key) : '';
        }

        function playNext() {
            var next = !closing && session && session.next ? session.next() : null;
            if (!next || !next.url) {
                // CVH's page goes on to the next episode by itself, and its
                // position would be saved as the one that has just ended.
                if (!closing && remoteKind === 'cvh') close();
                return;
            }
            if (panel) panel.title.text(next.title || '');
            // YummyPlayer moves on inside its page: no reload, no black screen.
            var api = window.LampaYaniEmbeddedRemote;
            var target = remoteKind === 'yummyplayer' && api && api.episodeOf ? api.episodeOf(next.url) : null;
            var shown = target ? api.episodeOf(iframe.attr('src')) : null;
            if (target && shown && target.title === shown.title && remote.switchEpisode(target.episode, next.resume)) return;
            remote.open({resume: next.resume, replaced: true});
            iframe.attr('src', next.url);
            if (remoteKind === 'cvh') { stopSilenceWatch(); watchSilence(); }
        }

        // YummyPlayer is also listened to where its page has the keys
        // (Android): the page keeps its own controls, and Lampa still learns
        // the position, starts the next episode and picks the dubbing.
        function startRemote(url) {
            var api = window.LampaYaniEmbeddedRemote;
            if (!api) return;
            var kind = api.kindOf(url);
            if (!reclaimFocus && kind !== 'yummyplayer') return;
            remoteKind = kind;
            if (kind === 'yummyplayer') {
                probe = startProbe(html, iframe, postToPage);
                if (probe && !probe.normal) {
                    window.addEventListener('message', onPageMessage);
                    return;
                }
            }
            var yummy = session && session.yummy || {};
            remote = api.create({
                kind: remoteKind,
                send: postToPage,
                view: reclaimFocus ? drawPanel : null,
                progress: function (position, duration, final) {
                    if (session && session.progress) session.progress(position, duration, final);
                },
                ended: playNext,
                audio: yummy.audio,
                audioChosen: yummy.audioChosen,
                skipMode: yummy.skipMode,
                skipDelay: yummy.skipDelay,
                quality: yummy.quality,
                qualityChosen: yummy.qualityChosen,
                failed: function () {
                    if (closing) return;
                    if (probe) probe.log('remote.failed');
                    var failed = session && session.failed;
                    close();
                    if (failed) failed('embedded_page_failed');
                    else Lampa.Noty.show(t('embedded_page_failed'));
                },
                hideChrome: reclaimFocus
            });
            if (!remote) return;
            if (reclaimFocus) buildPanel();
            if (window.addEventListener) window.addEventListener('message', onPageMessage);
            remote.open({resume: session && session.resume});
            if (remoteKind === 'cvh') watchSilence();
        }

        // Saves the position, so it runs before the previous screen is back.
        function stopRemote() {
            stopSilenceWatch();
            if (probe) probe.stop();
            probe = null;
            if (remote) remote.destroy();
            remote = null;
            if (window.removeEventListener) window.removeEventListener('message', onPageMessage);
            if (session && session.close) session.close();
            session = null;
        }

        // Exit control for platforms with a pointer, hidden until asked for.
        //
        // Once the viewer has clicked inside the embedded page with the pointer,
        // the focus is in the frame and Back is lost to it (see above). Counting
        // Back presses cannot bring a control back - those presses never reach
        // this document. The pointer does: it fires on this document as soon as
        // it leaves the frame, so moving it to the top edge reveals the way out.
        // The control is not a `.selector`: it must never join the focus
        // collection, or it would take every OK press as the old button did.
        var revealTimer = null;
        var back = null;
        if (!handOverFocus) {
            back = $('<div class="yani-player__back">' +
                '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
                '<path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2.2" ' +
                'stroke-linecap="round" stroke-linejoin="round"/></svg></div>')
                .attr('role', 'button')
                .attr('aria-label', t('back_to_lampa'))
                .attr('title', t('back_to_lampa'))
                .on('click', close);
        }

        function revealBack() {
            if (!back) return;
            back.addClass('yani-player__back--visible');
            if (revealTimer) clearTimeout(revealTimer);
            revealTimer = setTimeout(function () {
                if (back) back.removeClass('yani-player__back--visible');
            }, 4000);
        }

        return {
            create: function () {
                var url = (deps.sourceUrl ? deps.sourceUrl(object) : '') || (object && object.iframe_url) || '';
                iframe
                    .attr('src', url)
                    .attr('allow', 'autoplay; fullscreen; encrypted-media; picture-in-picture; payment')
                    .attr('tabindex', '0')
                    .attr('title', t('back_to_lampa'))
                    .on('load', focusPlayerRepeatedly);
                if (reclaimFocus) html.attr('tabindex', '-1');
                html.append(iframe);
                if (back) {
                    html.append($('<div class="yani-player__edge"></div>').on('mousemove mouseenter', revealBack));
                    html.append(back.on('mousemove mouseenter', revealBack));
                }
                startRemote(url);
                claimScreen(true);
                holdPlaybackAwake();
                this.activity.loader(false);
                this.activity.toggle();
            },
            start: function () {
                var controls = {
                    toggle: focusPlayer,
                    // OK belongs to the embedded page, not to us. Handing the
                    // focus over again on every press is the closest thing to
                    // pressing its play button that a cross-origin frame allows.
                    enter: focusPlayer,
                    back: close
                };
                if (remote && reclaimFocus) {
                    Object.keys(remote.controls).forEach(function (name) { controls[name] = remote.controls[name]; });
                    controls.stop = close;
                }
                Lampa.Controller.add('content', controls);
                Lampa.Controller.toggle('content');
                focusPlayerRepeatedly();
                keepFocus();
            },
            render: function (js) { return js ? html[0] : html; },
            destroy: function () {
                closing = true;
                releaseFocus();
                stopRemote();
                if (revealTimer) clearTimeout(revealTimer);
                if (back) back.off().remove();
                releasePlaybackAwake();
                claimScreen(false);
                iframe.off().attr('src', 'about:blank');
                iframe.remove();
                html.remove();
            }
        };
    }
    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Player = window.LampaYaniPlayer = {create: create, probeReport: function () { return lastRun.slice(); }};
}(window));
