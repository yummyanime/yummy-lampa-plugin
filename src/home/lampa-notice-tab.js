(function (window) {
    'use strict';

    // A "YummyAnime" tab in Lampa's own notifications panel (the bell in the
    // header), next to "Lampa" and "CUB". The entries are the viewer's
    // YummyAnime notifications; a tap opens the title, as on the plugin's own
    // notifications screen. The tab is a Lampa.Notice class: name, count(),
    // items(), viewed(), active(), empty() and push().
    //
    // The badge counts what is new since the panel was last opened here; the
    // site's own "read" mark is only set by opening an entry, never by looking.

    var SETTING_KEY = 'yani_lampa_notice_tab';
    var CLASS_NAME = 'yummyanime';
    var SEEN_KEY = 'yani_lampa_notice_seen';
    var LIMIT = 30;

    function storeGet(key, fallback) {
        var store = window.Lampa && Lampa.Storage;
        return store && store.get ? store.get(key, fallback) : fallback;
    }

    function enabled() {
        var value = storeGet(SETTING_KEY, true);
        return value !== false && value !== 'false';
    }

    function timestamp(notification) {
        var value = notification && (notification.date || notification.date_seconds || notification.dateSeconds);
        if (!value) return 0;
        if (typeof value === 'number' || /^\d+$/.test(String(value))) {
            var numeric = Number(value) || 0;
            return numeric > 0 && numeric < 100000000000 ? numeric * 1000 : numeric;
        }
        return Date.parse(value) || 0;
    }

    // One normalized YummyAnime notification as a Lampa.Notice entry.
    function toEntry(notification) {
        if (!notification || !notification.id) return null;
        var poster = window.LampaYaniUiUtils && LampaYaniUiUtils.posterUrl
            ? LampaYaniUiUtils.posterUrl(notification.poster)
            : String(notification.poster || '');
        var entry = {
            id: 'yani_' + notification.id,
            from: CLASS_NAME,
            time: timestamp(notification) || Date.now(),
            title: notification.title || '',
            text: notification.text || '',
            yani: {
                id: notification.id,
                anime_id: notification.anime_id || notification.animeId || 0,
                anime_slug: notification.anime_slug || '',
                kind: notification.kind || '',
                unread: Boolean(notification.unread)
            }
        };
        if (poster) entry.poster = poster;
        return entry;
    }

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (key) { return key; };
        var entries = [];
        var registered = false;
        var loading = false;
        var loaded = false;
        var seen = Number(storeGet(SEEN_KEY, 0)) || 0;
        var stopCount = null;

        function signedIn() {
            return Boolean(deps.authorized && deps.authorized());
        }

        function fresh(entry) {
            return entry.yani.unread && entry.time > seen;
        }

        function redraw() {
            if (!window.Lampa || !Lampa.Notice || !Lampa.Notice.drawCount) return;
            // Plugins start before Lampa creates its bell, and drawCount()
            // throws while the icon is missing. Lampa draws the badge itself
            // once the app is ready.
            try {
                Lampa.Notice.drawCount();
            } catch (ignore) {}
        }

        function refresh() {
            if (loading || !signedIn() || !deps.fetch) return Promise.resolve();
            loading = true;
            return Promise.resolve(deps.fetch(LIMIT, 0)).then(function (payload) {
                entries = (deps.normalize(payload) || []).map(toEntry).filter(Boolean)
                    .sort(function (a, b) { return b.time - a.time; });
                loaded = true;
                redraw();
            }).catch(function (error) {
                // Lampa's console prints an Error object as "[]".
                console.warn('[YummyAnime] Notification tab could not load', String(error && error.message || error));
            }).then(function () { loading = false; });
        }

        var tab = {
            name: 'YummyAnime',
            params: {},
            active: function () { return enabled() && signedIn(); },
            count: function () { return signedIn() ? entries.filter(fresh).length : 0; },
            // The first look after signing in reads the list in the background.
            items: function () {
                if (signedIn() && !loaded) refresh();
                return signedIn() ? entries : [];
            },
            // Called when the panel opens on this tab: the badge resets, the
            // list is re-read for the next visit.
            viewed: function () {
                seen = Date.now();
                if (window.Lampa && Lampa.Storage && Lampa.Storage.set) Lampa.Storage.set(SEEN_KEY, seen);
                redraw();
                refresh();
            },
            empty: function () { return t(signedIn() ? 'lampa_notice_empty' : 'lampa_notice_sign_in'); },
            push: function (data, resolve, reject) {
                var entry = data && data.yani ? data : null;
                if (!entry || !entry.id) {
                    if (reject) reject('No (id)');
                    return;
                }
                if (entries.some(function (item) { return item.id === entry.id; })) {
                    if (reject) reject('Already added');
                    return;
                }
                entries.unshift(entry);
                entries.sort(function (a, b) { return b.time - a.time; });
                redraw();
                if (resolve) resolve(entry);
            }
        };

        // A tap on an entry: mark it read, then open the title.
        function select(event) {
            if (!event || !event.element || !event.element.yani || event.element.from !== CLASS_NAME) return;
            var info = event.element.yani;
            if (window.Lampa && Lampa.Notice && Lampa.Notice.close) Lampa.Notice.close();
            if (info.unread && deps.markRead) {
                info.unread = false;
                var own = entries.filter(function (item) { return item.id === event.element.id; })[0];
                if (own) own.yani.unread = false;
                Promise.resolve(deps.markRead(info.id)).catch(function () {});
                redraw();
            }
            var card = null;
            var title = event.element.title || t('anime');
            if (info.anime_id) {
                card = deps.toCard({anime_id: info.anime_id, title: title});
                if (card) deps.openDetail(card, false);
            } else if (info.kind === 'episode' && info.anime_slug && deps.resolveAnime) {
                Promise.resolve(deps.resolveAnime(info.anime_slug)).then(function (payload) {
                    var value = payload && payload.response !== undefined ? payload.response : payload;
                    var resolved = deps.toCard(value || {});
                    if (resolved && resolved.yani_id) deps.openDetail(resolved, false);
                }).catch(function (error) {
                    console.warn('[YummyAnime] Could not open the notification', error);
                });
            } else if (deps.openNotifications) {
                deps.openNotifications();
            }
        }

        // Adds the tab (or takes it away again) as the setting says.
        function apply() {
            var notice = window.Lampa && Lampa.Notice;
            if (!notice || !notice.classes || typeof notice.addClass !== 'function') return false;
            if (enabled()) {
                if (!registered) {
                    notice.addClass(CLASS_NAME, tab);
                    registered = true;
                    if (notice.listener && notice.listener.follow) notice.listener.follow('select', select);
                }
                refresh();
            } else if (registered) {
                delete notice.classes[CLASS_NAME];
                if (notice.display === CLASS_NAME) notice.display = 'all';
                registered = false;
                redraw();
            }
            return true;
        }

        function start() {
            if (!apply()) return false;
            if (deps.onCount && !stopCount) {
                // A live notification arrived, or the count was re-read.
                stopCount = deps.onCount(function () { refresh(); });
            }
            if (window.Lampa && Lampa.Storage && Lampa.Storage.listener && Lampa.Storage.listener.follow) {
                Lampa.Storage.listener.follow('change', function (event) {
                    if (event && event.name === SETTING_KEY) apply();
                });
            }
            return true;
        }

        return {start: start, apply: apply, refresh: refresh, tab: tab, select: select};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.LampaNoticeTab = window.LampaYaniLampaNoticeTab = {
        create: create,
        toEntry: toEntry,
        SETTING_KEY: SETTING_KEY,
        CLASS_NAME: CLASS_NAME
    };
}(window));
