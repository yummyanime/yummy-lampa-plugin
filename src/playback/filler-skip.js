(function (window) {
    'use strict';

    // "Skip fillers": automatic advance and the player's playlist pass over
    // the episodes MyAnimeList marks as filler. An episode the viewer picks
    // themselves always plays, and recaps are not skipped.

    function create(deps) {
        var enabled = deps.enabled;
        var number = deps.number;
        var marks = {};

        // Reads the title's marks ahead of time: the playlist and the advance
        // need them at once.
        function prepare(card) {
            if (!card || !card.yani_id || !enabled()) return Promise.resolve();
            return Promise.resolve(deps.load(card)).then(function (flags) {
                marks[card.yani_id] = flags || {};
            }).catch(function () {});
        }

        function isFiller(card, video) {
            if (!enabled() || !card) return false;
            var flags = marks[card.yani_id];
            var episode = number(video);
            return Boolean(flags && isFinite(episode) && flags[String(episode)] && flags[String(episode)].filler);
        }

        // Index of the episode to play after `index`: the first that is not a
        // filler. When only fillers are left, they are played rather than
        // ending the title early.
        function nextIndex(card, videos, index) {
            for (var i = index + 1; i < videos.length; i++) {
                if (!isFiller(card, videos[i])) return i;
            }
            return index + 1 < videos.length ? index + 1 : -1;
        }

        // The playlist keeps everything up to the playing episode, so that
        // "previous" still works, and drops the fillers ahead of it.
        function playlist(card, videos, selected) {
            var index = videos.indexOf(selected);
            if (index < 0 || !enabled()) return videos;
            var ahead = videos.slice(index + 1).filter(function (video) { return !isFiller(card, video); });
            if (!ahead.length) return videos;
            return videos.slice(0, index + 1).concat(ahead);
        }

        // Numbers of the fillers passed over between two episodes.
        function skipped(card, videos, from, to) {
            var start = number(from);
            var end = number(to);
            var seen = {};
            return (videos || []).filter(function (video) {
                var episode = number(video);
                if (!(episode > start && episode < end) || seen[episode] || !isFiller(card, video)) return false;
                seen[episode] = true;
                return true;
            }).map(number);
        }

        function announce(card, videos, from, to) {
            var numbers = skipped(card, videos, from, to);
            if (numbers.length) deps.notify(numbers);
        }

        return {prepare: prepare, isFiller: isFiller, nextIndex: nextIndex, playlist: playlist, skipped: skipped, announce: announce};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.FillerSkip = window.LampaYaniFillerSkip = {create: create};
}(window));
