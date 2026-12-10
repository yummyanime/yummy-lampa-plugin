(function (window) {
    'use strict';

    // Where to ask for help: the YummyAnime Discord forum and Telegram chat.
    // Lampa cannot be trusted to open a browser on every device (a TV has
    // none), so a link opens a small window with the address and a QR code to
    // scan with a phone, plus a button for the devices that can open it.

    var LINKS = {
        discord: {url: 'https://discord.gg/y6XzsCwQKU', title: 'support_discord'},
        telegram: {url: 'https://t.me/YummyAnime_support', title: 'support_telegram'}
    };

    function openExternally(url) {
        try {
            if (window.Lampa) {
                if (Lampa.Browser && Lampa.Browser.open) return Lampa.Browser.open(url);
                if (Lampa.External && Lampa.External.open) return Lampa.External.open(url);
                if (Lampa.Utils && Lampa.Utils.open) return Lampa.Utils.open(url);
            }
            if (window.open) return window.open(url, '_blank');
        } catch (error) {
            console.warn('[YummyAnime] Could not open the support link', error);
        }
        return null;
    }

    function open(key, t) {
        show(LINKS[key], t);
    }

    // A QR code for the phone, the address and an Open button: {title, url}.
    function show(link, t) {
        if (!link || !window.Lampa || !Lampa.Modal) return;
        t = t || function (name) { return name; };
        var previous = Lampa.Controller && Lampa.Controller.enabled ? Lampa.Controller.enabled().name : 'content';
        var html = $('<div class="yani-support"></div>');
        var qr = $('<div class="yani-support__qr"></div>');
        html.append(qr);
        html.append($('<div class="yani-support__hint"></div>').text(t('support_scan')));
        html.append($('<div class="yani-support__url"></div>').text(link.url));
        var button = $('<div class="yani-support__open selector"></div>').text(t('support_open'));
        button.on('hover:enter', function () { openExternally(link.url); });
        html.append(button);
        if (Lampa.Utils && Lampa.Utils.qrcode) {
            Lampa.Utils.qrcode(link.url, qr, function () { qr.remove(); });
        } else qr.remove();
        Lampa.Modal.open({
            title: t(link.title),
            html: html,
            size: 'small',
            select: button[0],
            onBack: function () {
                Lampa.Modal.close();
                Lampa.Controller.toggle(previous);
            }
        });
    }

    // One entry that asks which service to open (the account screen's tile).
    function choose(t) {
        t = t || function (name) { return name; };
        if (!window.Lampa || !Lampa.Select) return;
        var previous = Lampa.Controller && Lampa.Controller.enabled ? Lampa.Controller.enabled().name : 'content';
        Lampa.Select.show({
            title: t('support_title'),
            items: Object.keys(LINKS).map(function (key) { return {title: t(LINKS[key].title), key: key}; }),
            onSelect: function (item) { open(item.key, t); },
            onBack: function () { Lampa.Controller.toggle(previous); }
        });
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Support = window.LampaYaniSupport = {LINKS: LINKS, open: open, show: show, choose: choose};
}(window));
