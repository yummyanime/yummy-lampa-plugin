(function (window) {
    'use strict';

    // Skipping of openings and endings chosen for one title. Without a choice
    // the title follows the settings.
    var KEY = 'yani_title_skip';
    var LIMIT = 300;
    var MODES = ['off', 'op', 'ed', 'op_ed', 'suggest'];

    // [[title id, mode], …], the latest choice last.
    function entries() {
        var saved = window.LampaYaniStorage.read(KEY, []);
        return Array.isArray(saved) ? saved.filter(function (entry) {
            return Array.isArray(entry) && entry[0] && MODES.indexOf(entry[1]) >= 0;
        }) : [];
    }

    function idOf(card) {
        return String(card && card.yani_id || '');
    }

    // One of MODES, or '' when the title follows the settings.
    function get(card) {
        var id = idOf(card);
        var found = id && entries().filter(function (entry) { return String(entry[0]) === id; })[0];
        return found ? found[1] : '';
    }

    function set(card, mode) {
        var id = idOf(card);
        if (!id) return;
        var next = entries().filter(function (entry) { return String(entry[0]) !== id; });
        if (MODES.indexOf(mode) >= 0) next.push([id, mode]);
        Lampa.Storage.set(KEY, JSON.stringify(next.slice(-LIMIT)), true);
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.TitleSkip = window.LampaYaniTitleSkip = {get: get, set: set, MODES: MODES};
}(window));
