(function (window) {
    'use strict';

    // The plugin's own latest warnings, kept in memory for the support screen:
    // a TV has no console to look into. Only lines the plugin writes itself
    // ("[YummyAnime…") are taken, and nothing is stored or sent.
    var LIMIT = 12;
    var entries = [];
    // Public services; any other address may be the viewer's own server.
    var PUBLIC_HOSTS = /(^|\.)(yani\.tv|yummyani\.me|yummy-ani\.me|yummystatus\.me|aniliberty\.top|animevost\.org|haglund\.dev|theintrodb\.org|aniskip\.com|github\.io)$/i;

    // The screen ends up on a photo in a public chat, so a line keeps only
    // what helps to find the fault: no queries, addresses, logins or keys.
    function clean(text) {
        return String(text || '')
            .replace(/(?:https?|wss?):\/\/([^\s\/?#"')]+)([^\s?#"')]*)[^\s"')]*/gi, function (all, host, path) {
                return PUBLIC_HOSTS.test(host) ? host + path : '[…]';
            })
            .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, '[IP]')
            .replace(/[^\s@/]+@[^\s@/]+\.[a-z]{2,}/gi, '[email]')
            .replace(/[A-Za-z0-9_\-.+=]{32,}/g, '…')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function describe(value) {
        if (value === undefined || value === null) return '';
        if (typeof value === 'string') return value;
        if (typeof value === 'number' || typeof value === 'boolean') return String(value);
        // An Error, also one that came from another frame.
        var text = [value.name && value.name !== 'Error' ? value.name : '', value.message || value.status || ''].filter(Boolean).join(': ');
        return text;
    }

    function add(parts) {
        var text = clean(parts.map(describe).filter(Boolean).join(' ').replace(/^\[YummyAnime\s*([^\]]*)\]\s*/, function (all, section) {
            return section ? section + ': ' : '';
        }));
        if (!text) return;
        if (text.length > 160) text = text.slice(0, 159) + '…';
        var last = entries[entries.length - 1];
        if (last && last.text === text) {
            last.count += 1;
            last.time = Date.now();
            return;
        }
        entries.push({text: text, time: Date.now(), count: 1});
        if (entries.length > LIMIT) entries.shift();
    }

    // Lampa puts its own console back every second, so wrapping the global one
    // does not last. The bundle (build.js) gives the plugin's code this object
    // as its `console` instead; everything still reaches the real one.
    function forward(name, remember) {
        return function () {
            try {
                if (remember && typeof arguments[0] === 'string' && arguments[0].indexOf('[YummyAnime') === 0) add(Array.prototype.slice.call(arguments));
            } catch (ignore) { /* the log must never break the line itself */ }
            var target = window.console;
            if (target && target[name]) target[name].apply(target, arguments);
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.ErrorLog = window.LampaYaniErrorLog = {
        clean: clean,
        console: {log: forward('log'), info: forward('info'), debug: forward('debug'), warn: forward('warn', true), error: forward('error', true)},
        // Newest first.
        entries: function () { return entries.slice().reverse(); }
    };
}(window));
