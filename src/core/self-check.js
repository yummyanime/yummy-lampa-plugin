(function (window) {
    'use strict';

    // Self-check: what this device can reach, run from the settings. It is
    // meant for reports from TVs, where nothing else shows why a source or
    // a feature stays silent. Every check answers on its own within
    // CHECK_TIMEOUT, so one dead service cannot hold the whole list.
    var CHECK_TIMEOUT = 8000;
    // Frieren, episode 1: any answer will do.
    var ANISKIP_URL = 'https://api.aniskip.com/v2/skip-times/52991/1?types[]=op&episodeLength=0';
    var WIKIDATA_URL = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent('SELECT ?item WHERE { ?item wdt:P2603 "1042658". }');
    // Resolver server version that serves Kodik frames.
    var RESOLVER_FRAMES_VERSION = '1.4.0';

    function now() {
        return Date.now();
    }

    function withTimeout(promise) {
        return new Promise(function (resolve, reject) {
            var timer = setTimeout(function () { reject(new Error('timeout')); }, CHECK_TIMEOUT);
            Promise.resolve(promise).then(function (value) {
                clearTimeout(timer);
                resolve(value);
            }, function (error) {
                clearTimeout(timer);
                reject(error);
            });
        });
    }

    function errorText(error) {
        var text = String(error && (error.message || error.status) || error || '');
        return text.length > 80 ? text.slice(0, 77) + '…' : text;
    }

    // With anyAnswer a 4xx counts too: the service is reachable, it only
    // has nothing for the sample.
    function fetchOk(url, anyAnswer) {
        if (typeof fetch !== 'function') return Promise.reject(new Error('fetch is unavailable'));
        return fetch(url, {headers: {Accept: 'application/json'}}).then(function (response) {
            if (!response.ok && !(anyAnswer && response.status < 500)) throw new Error('HTTP ' + response.status);
            return response.text();
        });
    }

    function compareVersions(a, b) {
        var left = String(a || '').split('.');
        var right = String(b || '').split('.');
        for (var index = 0; index < 3; index += 1) {
            var difference = (Number(left[index]) || 0) - (Number(right[index]) || 0);
            if (difference) return difference > 0 ? 1 : -1;
        }
        return 0;
    }

    function storageValue(key, fallback) {
        var storage = window.Lampa && window.Lampa.Storage;
        return storage && storage.get ? storage.get(key, fallback) : fallback;
    }

    function platformName() {
        var platform = window.Lampa && window.Lampa.Platform;
        var name = platform && typeof platform.get === 'function' ? String(platform.get() || '') : '';
        return name || 'browser';
    }

    function lampaVersion() {
        var manifest = window.Lampa && window.Lampa.Manifest;
        return manifest && (manifest.app_version || manifest.version) ? String(manifest.app_version || manifest.version) : '';
    }

    // Device facts. Not a request, so it never fails.
    function device() {
        var info = window.navigator || {};
        var parts = ['Lampa ' + (lampaVersion() || '?'), platformName()];
        if (Number(info.deviceMemory) > 0) parts.push('memory_gb:' + info.deviceMemory);
        if (Number(info.hardwareConcurrency) > 0) parts.push('cores:' + info.hardwareConcurrency);
        var utils = window.LampaYaniUiUtils;
        var light = utils && utils.lightModeState ? utils.lightModeState() : null;
        return Promise.resolve({
            status: 'info',
            plugin: window.LampaYaniConfig ? LampaYaniConfig.version : '',
            parts: parts,
            light: light
        });
    }

    function api() {
        return LampaYaniApi.health().then(function () {
            return LampaYaniApi.mirrorActive && LampaYaniApi.mirrorActive() ? {status: 'warn', note: 'mirror'} : {status: 'ok'};
        });
    }

    function account() {
        if (!window.LampaYaniAuth || !LampaYaniAuth.token()) return Promise.resolve({status: 'off', note: 'signed_out'});
        return LampaYaniApi.profile().then(function (payload) {
            var profile = payload && payload.response !== undefined ? payload.response : payload;
            return {status: 'ok', value: profile && (profile.nickname || profile.login) || ''};
        });
    }

    // The status snapshot the plugin site keeps from YummyStatus.
    function yummyStatus() {
        return LampaYaniApi.status().then(function (data) {
            var period = data && data.periods && data.periods[data.default_period];
            var summary = period && period.summary || {};
            var state = String(summary.status || '');
            return {
                status: state === 'up' ? 'ok' : state ? 'warn' : 'info',
                value: state,
                uptime: Number(summary.uptime_percent) || 0
            };
        });
    }

    function sourceEnabled(id) {
        var value = storageValue('yani_source_' + id, true);
        return value !== false && value !== 'false';
    }

    function aniliberty() {
        return LampaYaniApi.anilibertySearch('Frieren').then(function (list) {
            return {status: 'ok', value: list.length, disabled: !sourceEnabled('aniliberty')};
        });
    }

    function animevost() {
        return LampaYaniApi.animevostSearch('Фрирен').then(function (list) {
            return {status: 'ok', value: list.length, disabled: !sourceEnabled('animevost')};
        });
    }

    function skipSources() {
        return fetchOk(ANISKIP_URL, true).then(function () { return {status: 'ok'}; });
    }

    function wikidata() {
        return fetchOk(WIKIDATA_URL).then(function () { return {status: 'ok'}; });
    }

    function resolver() {
        var client = window.LampaYaniResolver;
        if (!client || !client.baseUrl()) return Promise.resolve({status: 'off', note: 'not_set'});
        return client.health().then(function (health) {
            var version = String(health && health.version || '');
            var frames = compareVersions(version, RESOLVER_FRAMES_VERSION) >= 0;
            return {status: frames ? 'ok' : 'warn', value: version, note: frames ? '' : 'resolver_old'};
        });
    }

    function corsProxy() {
        var proxy = window.LampaYaniCorsProxy;
        if (!proxy || !proxy.enabled()) return Promise.resolve({status: 'off', note: 'not_set'});
        return fetchOk(proxy.wrap(ANISKIP_URL), true).then(function () { return {status: 'ok'}; });
    }

    function live() {
        var setting = storageValue('yani_live_notifications', true);
        if (setting === false || setting === 'false') return Promise.resolve({status: 'off', note: 'disabled'});
        if (!window.LampaYaniAuth || !LampaYaniAuth.token()) return Promise.resolve({status: 'off', note: 'signed_out'});
        var state = window.LampaYaniRealtime ? LampaYaniRealtime.status() : 'off';
        return Promise.resolve({
            status: state === 'connected' ? 'ok' : state === 'denied' ? 'fail' : 'warn',
            note: 'live_' + state
        });
    }

    function kodikFrames() {
        var Kodik = window.LampaYaniKodikFrames;
        var way = Kodik ? Kodik.transport() : '';
        var light = window.LampaYaniUiUtils && LampaYaniUiUtils.lightMode && LampaYaniUiUtils.lightMode();
        if (light) return Promise.resolve({status: 'off', note: 'light_mode'});
        return Promise.resolve(way ? {status: 'ok', note: 'via_' + way} : {status: 'off', note: 'frames_need'});
    }

    var CHECKS = [
        {id: 'device', run: device},
        {id: 'api', run: api},
        {id: 'account', run: account},
        {id: 'yummystatus', run: yummyStatus},
        {id: 'aniliberty', run: aniliberty},
        {id: 'animevost', run: animevost},
        {id: 'yummyplayer', run: function () {
            return LampaYaniApi.checkYummyPlayerEpisodes().then(function (count) {
                return {status: 'ok', value: count};
            });
        }},
        {id: 'skip_sources', run: skipSources},
        {id: 'wikidata', run: wikidata},
        {id: 'resolver', run: resolver},
        {id: 'cors_proxy', run: corsProxy},
        {id: 'live', run: live},
        {id: 'kodik_frames', run: kodikFrames}
    ];

    // Runs every check at once; resolves with one row per check, in order.
    function run(checks) {
        return Promise.all((checks || CHECKS).map(function (check) {
            var started = now();
            var promise;
            try { promise = check.run(); } catch (error) { promise = Promise.reject(error); }
            return withTimeout(promise).then(function (result) {
                result = result || {};
                result.id = check.id;
                result.ms = now() - started;
                return result;
            }, function (error) {
                return {id: check.id, status: 'fail', error: errorText(error), ms: now() - started};
            });
        }));
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.SelfCheck = window.LampaYaniSelfCheck = {
        run: run,
        checks: CHECKS,
        compareVersions: compareVersions,
        CHECK_TIMEOUT: CHECK_TIMEOUT
    };
}(window));
