(function (window) {
    'use strict';

    // Skip marks from outside YummyAnime (AniSkip) and a report of the last
    // lookup for the diagnostics screen in the settings.

    var lastReport = null;

    // `local` are the marks found on the video itself or on another dubbing.
    function beginReport(meta, local) {
        lastReport = {
            title: String(meta && meta.title || ''),
            episode: String(meta && meta.episode || ''),
            length: Math.round(Number(meta && meta.length) || 0),
            time: Date.now(),
            local: local || {},
            sources: [],
            chosen: {}
        };
        return lastReport;
    }

    // Never rejects: skip marks are a convenience.
    function community(malId, episode, length, report) {
        var row = {id: 'aniskip', status: 'pending'};
        report = report || beginReport({episode: episode, length: length});
        report.sources = [row];
        return LampaYaniAniSkip.times(malId, episode, length, row).then(function (result) {
            row.result = result;
            Object.keys(result).forEach(function (type) {
                report.chosen[type] = Object.assign({}, result[type], {source: 'aniskip'});
            });
            return report.chosen;
        });
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.SkipSources = window.LampaYaniSkipSources = {
        community: community,
        beginReport: beginReport,
        lastReport: function () { return lastReport; }
    };
}(window));
