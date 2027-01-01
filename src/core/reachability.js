(function (window) {
    'use strict';

    // Neither api.yani.tv nor its mirror answers. The hourly copy of
    // YummyStatus tells whether the site itself is down or only this network
    // cannot reach it (YummyAnime's protection drops some addresses without an
    // answer). The copy comes from GitHub, so reading it also proves that the
    // internet works; without it nothing is claimed.
    var ASK_EVERY = 10 * 60 * 1000;
    var RECENT_POINTS = 3;

    function clock(time) {
        var date = new Date(time);
        return ('0' + date.getHours()).slice(-2) + ':' + ('0' + date.getMinutes()).slice(-2);
    }

    // {reason: 'network' | 'outage', time: 'HH:MM'} or null when unclear.
    function judge(data, host) {
        var period = data && data.periods && data.periods[data.default_period];
        var domain = (period && period.domains || []).filter(function (item) { return item && item.domain === host; })[0];
        var points = (domain && domain.history || []).filter(function (point) { return point && point.checks > 0; }).slice(-RECENT_POINTS);
        if (!points.length) return null;
        var last = points[points.length - 1];
        var time = Date.parse(last.time);
        if (!isFinite(time)) return null;
        if (last.failed >= last.checks) return {reason: 'outage', time: clock(time)};
        if (points.some(function (point) { return point.failed > 0; })) return null;
        return {reason: 'network', time: clock(time)};
    }

    function create(deps) {
        var now = deps.now || function () { return Date.now(); };
        var host = String(deps.apiBase || '').replace(/^https?:\/\//, '').split('/')[0];
        var pending = null;
        var askedAt = 0;

        // Called with every request that got no answer from either address.
        function failed() {
            if (pending && now() - askedAt < ASK_EVERY) return pending;
            askedAt = now();
            var current = pending = deps.status().then(function (data) {
                return judge(data, host);
            }, function () { return null; }).then(function (verdict) {
                // The API answered in the meantime: nothing to explain.
                if (pending !== current) return null;
                if (verdict && deps.onVerdict) deps.onVerdict(verdict);
                return verdict;
            });
            return current;
        }

        return {
            failed: failed,
            answered: function () { pending = null; },
            verdict: function () { return pending || Promise.resolve(null); }
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Reachability = window.LampaYaniReachability = {create: create, judge: judge};
}(window));
