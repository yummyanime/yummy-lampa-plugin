(function (window) {
    'use strict';

    // A CORS proxy of the viewer's own choosing, for third-party services that
    // do not let a browser read their answers (Kodik's pages). Lampa on Android
    // reads them natively and never needs it. The YummyAnime API itself is
    // never sent through it: that would hand the account token to the proxy.

    var STORAGE_KEY = 'yani_cors_proxy';

    // Accepts "https://proxy.example/", "https://proxy.example/?url=" or a
    // template with {url} where the encoded address goes.
    function normalize(value) {
        var text = String(value || '').trim();
        if (!text) return '';
        if (!/^https?:\/\/[^\s/?#]+/i.test(text)) return '';
        if (/\s/.test(text)) return '';
        return text;
    }

    function current() {
        if (!window.Lampa || !Lampa.Storage || !Lampa.Storage.get) return '';
        return normalize(Lampa.Storage.get(STORAGE_KEY, ''));
    }

    function set(value) {
        var normalized = normalize(value);
        if (window.Lampa && Lampa.Storage && Lampa.Storage.set) Lampa.Storage.set(STORAGE_KEY, normalized);
        return normalized;
    }

    function wrap(url, proxy) {
        proxy = proxy === undefined ? current() : normalize(proxy);
        if (!proxy || !url) return '';
        if (proxy.indexOf('{url}') >= 0) return proxy.replace('{url}', encodeURIComponent(url));
        if (/[/=]$/.test(proxy)) return proxy + url;
        return proxy + '/' + url;
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.CorsProxy = window.LampaYaniCorsProxy = {
        STORAGE_KEY: STORAGE_KEY,
        normalize: normalize,
        current: current,
        set: set,
        wrap: wrap,
        enabled: function () { return Boolean(current()); }
    };
}(window));
