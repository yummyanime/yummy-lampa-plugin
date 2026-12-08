(function (window) {
    'use strict';

    // Every title tile shows the same facts, whatever list it sits in: the
    // ratings, the type/status/year line and, for a signed-in viewer, which of
    // their lists the title is in. Feeds such as New translations or the
    // schedule describe a video or an event, not the title, so their tiles
    // arrive without these; the title is read once (a few at a time) and the
    // tile is decorated again. List membership comes from the account's lists.

    var LIMIT = 4;
    var FIELDS = ['yani_ratings', 'yani_rating', 'vote_average', 'yani_type', 'yani_status', 'yani_year',
        'release_date', 'yani_episodes', 'yani_media', 'yani_genres', 'yani_remote_ids'];

    function hasRatings(card) {
        return (card && card.yani_ratings || []).some(function (rating) { return rating && Number(rating.value) > 0; });
    }

    function needsTitle(card) {
        return Boolean(card && card.yani_id) && (!hasRatings(card) || !card.yani_type || !card.yani_status);
    }

    function empty(value) {
        return value === null || value === undefined || value === '' || value === 0 ||
            (Array.isArray(value) && !value.length);
    }

    // Copies only what the tile lacks: a feed's own label, date or progress
    // is never overwritten.
    function fill(card, source) {
        var changed = false;
        FIELDS.forEach(function (field) {
            if (empty(card[field]) && !empty(source[field])) {
                card[field] = source[field];
                changed = true;
            }
        });
        return changed;
    }

    function listOf(item) {
        var current = item && (item.user && item.user.list || item.user_list || item.list_state) || null;
        if (!current) return null;
        var list = current.list && typeof current.list === 'object' ? current.list : current;
        var id = list && list.id !== undefined && list.id !== null && list.id !== '' ? Number(list.id) : null;
        var fav = Boolean(current.is_fav || current.is_favorite || current.favorite);
        return id === null && !fav ? null : {id: id, fav: fav};
    }

    function create(deps) {
        var titles = {};
        var queue = [];
        var active = 0;
        var lists = null;
        var listsKey = '';

        // Only this tile: another tile of the same title may carry its own
        // data (a history entry with its progress, say).
        function redraw(tile, card) {
            if (!tile || !tile.length || !document.body.contains(tile[0])) return;
            tile.find('.yani-card-ratings, .yani-card-meta, .yani-card-list').remove();
            try { deps.decorate(tile, card); } catch (ignore) {}
        }

        function pump() {
            while (active < LIMIT && queue.length) {
                var job = queue.shift();
                active += 1;
                job().then(done, done);
            }
        }

        function done() {
            active -= 1;
            pump();
        }

        function title(id) {
            if (!titles[id]) {
                titles[id] = new Promise(function (resolve) {
                    queue.push(function () {
                        return Promise.resolve(deps.detail(id)).then(function (payload) {
                            var value = payload && payload.response ? payload.response : payload;
                            resolve(value ? deps.toCard(value) : null);
                        }).catch(function () {
                            delete titles[id];
                            resolve(null);
                        });
                    });
                    pump();
                });
            }
            return titles[id];
        }

        // One map of title id -> list for the signed-in account, refreshed when
        // the account changes; a guest gets none.
        function accountLists() {
            var key = deps.accountKey ? String(deps.accountKey() || '') : '';
            if (!key) return Promise.resolve(null);
            if (lists && listsKey === key) return lists;
            listsKey = key;
            lists = Promise.resolve(deps.loadLists()).then(function (items) {
                var map = {};
                (items || []).forEach(function (item) {
                    var id = item && (item.anime_id || item.id);
                    var state = listOf(item);
                    if (id && state) map[String(id)] = state;
                });
                return map;
            }).catch(function () {
                lists = null;
                return null;
            });
            return lists;
        }

        function forgetLists() {
            lists = null;
            listsKey = '';
        }

        function applyList(card, map) {
            if (!map || card.yani_list_id !== null && card.yani_list_id !== undefined && card.yani_list_id !== '') return false;
            if (card.yani_is_favorite) return false;
            var state = map[String(card.yani_id)];
            if (!state) return false;
            card.yani_list_id = state.id;
            card.yani_is_favorite = state.fav;
            return true;
        }

        function enrich(tile, card) {
            if (!card || !card.yani_id) return;
            var id = String(card.yani_id);
            accountLists().then(function (map) {
                if (applyList(card, map)) redraw(tile, card);
            });
            if (!needsTitle(card)) return;
            title(id).then(function (source) {
                if (source && fill(card, source)) redraw(tile, card);
            });
        }

        return {enrich: enrich, forgetLists: forgetLists, fill: fill, needsTitle: needsTitle, listOf: listOf};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.CardEnrich = window.LampaYaniCardEnrich = {create: create};
}(window));
