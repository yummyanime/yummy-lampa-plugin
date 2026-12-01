(function (window) {
    'use strict';

    // Live notifications: the same WebSocket the YummyAnime website keeps
    // open (wss://socket{1,2,3}.yani.tv/socket, mirrors on yummyani.me).
    // The signed-in viewer subscribes to their events; a new notification
    // shows at once and the unread count is re-read over REST. When the
    // socket cannot be reached the count is polled now and then instead.
    //
    // The socket address carries the account token, so it is never logged.

    var HOSTS = ['socket1.yani.tv', 'socket2.yani.tv', 'socket3.yani.tv', 'socket1.yummyani.me', 'socket2.yummyani.me', 'socket3.yummyani.me'];
    var PING_MS = 30 * 1000;
    var PONG_WAIT_MS = 10 * 1000;
    var CHECK_MS = 30 * 1000;
    var POLL_MS = 5 * 60 * 1000;
    var COUNT_DELAY_MS = 2000;
    var MAX_FRAME = 1048576;

    var socket = null;
    var socketToken = '';
    var hostIndex = 0;
    var attempt = 0;
    var connected = false;
    var denied = '';
    var pingTimer = 0;
    var pongTimer = 0;
    var retryTimer = 0;
    var countTimer = 0;
    var started = false;
    var lastPoll = 0;
    var lastCount = null;
    var seen = {};
    var listeners = [];

    function t(key) {
        return window.LampaYaniI18n ? LampaYaniI18n.t(key) : key;
    }

    function enabled() {
        if (!window.Lampa || !Lampa.Storage || !Lampa.Storage.get) return true;
        var value = Lampa.Storage.get('yani_live_notifications', true);
        return value !== false && value !== 'false';
    }

    function token() {
        return window.LampaYaniAuth && LampaYaniAuth.token ? String(LampaYaniAuth.token() || '') : '';
    }

    function language() {
        return window.LampaYaniI18n && LampaYaniI18n.getLanguage ? LampaYaniI18n.getLanguage() : 'ru';
    }

    function socketUrl(host, value) {
        return 'wss://' + host + '/socket?accept=' + encodeURIComponent('application/json') +
            '&lang=' + encodeURIComponent(language()) + '&token=' + encodeURIComponent(value);
    }

    // Plain text of the notification's HTML title and text.
    function plainText(html) {
        return String(html || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')
            .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
            .replace(/\s+/g, ' ').trim();
    }

    function notificationText(message) {
        var title = plainText(message && (message.title_html || message.title));
        var text = plainText(message && (message.text_html || message.text));
        var line = title && text ? title + ': ' + text : title || text;
        return line.length > 160 ? line.slice(0, 157) + '…' : line;
    }

    function emitCount(count) {
        lastCount = count;
        listeners.slice().forEach(function (listener) {
            try { listener(count); } catch (error) { console.warn('[YummyAnime] Notification listener failed', error); }
        });
    }

    function readCount() {
        if (!window.LampaYaniApi || !LampaYaniApi.notificationCounts) return Promise.resolve(null);
        return LampaYaniApi.notificationCounts().then(function (payload) {
            return window.LampaYaniHomeInsights && LampaYaniHomeInsights.notificationCount
                ? LampaYaniHomeInsights.notificationCount(payload)
                : null;
        }).catch(function () { return null; });
    }

    // Counts arrive in bursts; read them once the burst settles.
    function refreshCountSoon() {
        if (countTimer) clearTimeout(countTimer);
        countTimer = setTimeout(function () {
            countTimer = 0;
            readCount().then(function (count) { if (count !== null) emitCount(count); });
        }, COUNT_DELAY_MS);
    }

    function handleNotification(message) {
        if (!message || typeof message !== 'object' || message.viewed) return;
        var key = String(message.id || '');
        if (key) {
            if (seen[key]) return;
            seen[key] = true;
        }
        var text = notificationText(message);
        if (window.Lampa && Lampa.Noty) Lampa.Noty.show(t('live_notification') + (text ? ': ' + text : ''));
        if (lastCount !== null) emitCount(lastCount + 1);
        refreshCountSoon();
    }

    function handleMessage(data) {
        if (typeof data !== 'string' || data.length > MAX_FRAME) return;
        var payload;
        try { payload = JSON.parse(data); } catch (error) { return; }
        if (!payload || typeof payload.event !== 'string') return;
        if (payload.event === 'pong') {
            if (pongTimer) clearTimeout(pongTimer);
            pongTimer = 0;
            return;
        }
        if (payload.event === 'notification') handleNotification(payload.message);
    }

    function send(message) {
        if (socket && socket.readyState === 1) socket.send(JSON.stringify(message));
    }

    function clearTimers() {
        if (pingTimer) clearInterval(pingTimer);
        if (pongTimer) clearTimeout(pongTimer);
        if (retryTimer) clearTimeout(retryTimer);
        pingTimer = pongTimer = retryTimer = 0;
    }

    function close() {
        clearTimers();
        connected = false;
        if (socket) {
            var old = socket;
            socket = null;
            old.onopen = old.onmessage = old.onerror = old.onclose = null;
            try { old.close(); } catch (ignore) {}
        }
    }

    function scheduleRetry() {
        if (retryTimer) return;
        var delay = Math.min(30000, 1000 * Math.pow(2, Math.min(attempt, 5))) * (0.75 + Math.random() * 0.5);
        attempt += 1;
        hostIndex = (hostIndex + 1) % HOSTS.length;
        retryTimer = setTimeout(function () {
            retryTimer = 0;
            connect();
        }, delay);
    }

    function connect() {
        var value = token();
        if (!value || !enabled() || typeof WebSocket === 'undefined' || denied === value) return;
        close();
        socketToken = value;
        var current;
        try {
            current = new WebSocket(socketUrl(HOSTS[hostIndex], value));
        } catch (error) {
            scheduleRetry();
            return;
        }
        socket = current;
        current.onopen = function () {
            if (socket !== current) return;
            connected = true;
            attempt = 0;
            send({event: 'subscribe-events'});
            pingTimer = setInterval(function () {
                send({event: 'ping'});
                if (pongTimer) return;
                pongTimer = setTimeout(function () {
                    // No answer: the connection is gone without a close.
                    pongTimer = 0;
                    close();
                    scheduleRetry();
                }, PONG_WAIT_MS);
            }, PING_MS);
            // Whatever came while the socket was down.
            refreshCountSoon();
        };
        current.onmessage = function (event) {
            if (socket === current) handleMessage(event && event.data);
        };
        current.onclose = function (event) {
            if (socket !== current) return;
            close();
            // 1008: the server refused this token; wait for another one.
            if (event && event.code === 1008) {
                denied = socketToken;
                return;
            }
            scheduleRetry();
        };
        current.onerror = function () {};
    }

    // Keeps the socket in step with the account and the setting, and polls
    // the count while the socket is down.
    function check() {
        var value = token();
        if (!value || !enabled()) {
            if (socket || retryTimer) close();
            socketToken = '';
            return;
        }
        if (value !== socketToken) {
            denied = '';
            attempt = 0;
            connect();
            return;
        }
        if (!socket && !retryTimer && denied !== value) connect();
        if (!connected && Date.now() - lastPoll >= POLL_MS) {
            lastPoll = Date.now();
            var before = lastCount;
            readCount().then(function (count) {
                if (count === null) return;
                if (before !== null && count > before && window.Lampa && Lampa.Noty) {
                    Lampa.Noty.show(t('live_notifications_new').replace('{count}', String(count - before)));
                }
                emitCount(count);
            });
        }
    }

    function start() {
        if (started) return;
        started = true;
        check();
        setInterval(check, CHECK_MS);
        if (typeof document !== 'undefined' && document.addEventListener) {
            document.addEventListener('yani:auth-changed', function () { setTimeout(check, 0); });
        }
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Realtime = window.LampaYaniRealtime = {
        start: start,
        check: check,
        // Calls `listener(count)` with every new unread count; returns the
        // function that stops it.
        onCount: function (listener) {
            listeners.push(listener);
            return function () { listeners = listeners.filter(function (item) { return item !== listener; }); };
        },
        status: function () { return connected ? 'connected' : socket || retryTimer ? 'connecting' : denied ? 'denied' : 'off'; },
        notificationText: notificationText,
        handleMessage: handleMessage
    };
}(window));
