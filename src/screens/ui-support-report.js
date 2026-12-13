(function (window) {
    'use strict';

    // Settings → About → "Screen for support": everything a fault report needs
    // on one screen in large text, to be photographed and sent. Nothing leaves
    // the device. Names, server addresses and keys are not shown.

    function create(deps) {
        var t = deps.t || function (name) { return name; };
        var MARKS = {ok: '✓', warn: '!', fail: '✕', off: '–', info: 'ⓘ'};
        var MAX_ERRORS = 8;
        var MAX_SETTINGS = 12;

        function two(value) { return (value < 10 ? '0' : '') + value; }

        function clock(time) {
            var date = new Date(time);
            return two(date.getHours()) + ':' + two(date.getMinutes());
        }

        // "Chrome 94", "webOS 6": the engine decides what a TV can play.
        function engine(agent) {
            agent = String(agent || '');
            var parts = [];
            [[/Android ([\d.]+)/, 'Android '], [/(?:Web0S|webOS)(?:[ .\/]*(?:TV)?[ \/-]*(\d[\d.]*))?/i, 'webOS '], [/Tizen ([\d.]+)/, 'Tizen '], [/Chrom(?:e|ium)\/(\d+)/, 'Chrome '], [/Version\/(\d+)[\d.]* .*Safari/, 'Safari ']].forEach(function (pair) {
                var match = pair[0].exec(agent);
                if (match && !(pair[1] === 'Safari ' && /Chrom/.test(agent))) parts.push((pair[1] + (match[1] || '')).trim());
            });
            return parts.join(' · ');
        }

        // [label, value] pairs about the device.
        function deviceRows() {
            var config = window.LampaYaniConfig || {};
            var build = config.build || {};
            var manifest = window.Lampa && Lampa.Manifest || {};
            var platform = window.Lampa && Lampa.Platform && Lampa.Platform.get ? Lampa.Platform.get() : '';
            var utils = window.LampaYaniUiUtils;
            var light = utils && utils.lightModeState ? utils.lightModeState() : null;
            var pixels = Number(window.devicePixelRatio) || 1;
            var rows = [
                [t('report_plugin'), [config.version, build.type, build.hash].filter(Boolean).join(' · ')],
                ['Lampa', [manifest.app_version, platform].filter(Boolean).join(' · ')],
                [t('report_system'), engine(window.navigator && window.navigator.userAgent)],
                [t('report_screen'), window.innerWidth + '×' + window.innerHeight + (pixels !== 1 ? ' ×' + Math.round(pixels * 100) / 100 : '')],
                [t('report_language'), window.LampaYaniI18n ? LampaYaniI18n.getLanguage() : ''],
                [t('report_account'), t(deps.authorized() ? 'report_signed_in' : 'report_guest')]
            ];
            if (light) rows.push([t('light_mode'), t(light.on ? 'light_mode_on' : 'light_mode_off')]);
            var waiting = deps.pendingChanges ? deps.pendingChanges() : 0;
            if (waiting) rows.push([t('report_waiting'), String(waiting)]);
            var watched = lastWatched();
            if (watched) rows.push([t('report_last_episode'), watched]);
            var system = deps.webOsPlayer ? deps.webOsPlayer() : null;
            if (system) {
                rows.push([t('watch_webos_player'), [
                    system.app, system.type, t(system.result ? 'report_player_failed' : 'report_player_opened'), system.result, clock(system.time)
                ].filter(Boolean).join(' · ')]);
            }
            return rows.filter(function (row) { return row[1]; });
        }

        function lastWatched() {
            var history = deps.playbackHistory ? deps.playbackHistory() || {} : {};
            var latest = null;
            Object.keys(history).forEach(function (key) {
                var item = history[key];
                if (item && Number(item.updated_at) > Number(latest && latest.updated_at || 0)) latest = item;
            });
            if (!latest) return '';
            return [latest.title, latest.number ? t('episode') + ' ' + latest.number : '', latest.voice, latest.player].filter(Boolean).join(' · ');
        }

        // Only switches and choices: typed values may be addresses or keys.
        function changedSettings() {
            var storage = window.Lampa && Lampa.Storage;
            if (!storage) return [];
            return (deps.settings() || []).filter(function (definition) {
                var param = definition.param || {};
                if (param.type !== 'trigger' && param.type !== 'select') return false;
                var standard = param.default === undefined ? false : param.default;
                return String(storage.get(param.name, standard)) !== String(standard);
            }).map(function (definition) {
                return [definition.field && definition.field.name || definition.param.name, deps.valueText(definition)];
            });
        }

        function block(title) {
            var root = $('<div class="yani-report__block selector"></div>');
            root.append($('<div class="yani-report__title"></div>').text(title));
            return root;
        }

        function pair(label, value) {
            return $('<div class="yani-report__row"></div>').append($('<span></span>').text(label), $('<b></b>').text(value));
        }

        function Component() {
            var scroll = new Lampa.Scroll({mask: true, over: true, step: 250});
            scroll.minus();
            var html = $('<div class="yani-report"></div>');
            var content = $('<div class="yani-report__content"></div>');
            var checks;
            var last;
            var running = false;
            var destroyed = false;

            function focusable(element) {
                element.on('hover:focus', function (event) {
                    last = event.currentTarget || event.target;
                    scroll.update($(last), true);
                });
                return element;
            }

            function showChecks(rows) {
                checks.find('.yani-report__row').remove();
                rows.forEach(function (row) {
                    checks.append(pair((MARKS[row.status] || '') + ' ' + t('self_check_' + row.id), deps.checkText(row))
                        .addClass('yani-report__row--' + row.status));
                });
            }

            function check() {
                if (running) return;
                running = true;
                checks.find('.yani-report__row').remove();
                checks.append(pair(t('self_check_running'), ''));
                deps.runChecks().then(function (rows) {
                    running = false;
                    // The device has a block of its own on this screen.
                    if (!destroyed) showChecks((rows || []).filter(function (row) { return row.id !== 'device' && row.status !== 'off'; }));
                }, function (error) {
                    running = false;
                    if (!destroyed) showChecks([]);
                    console.warn('[YummyAnime Report] Self-check failed', error);
                });
            }

            function render() {
                var now = new Date();
                var head = $('<div class="yani-report__head"></div>');
                head.append($('<h1></h1>').text(t('support_report')));
                head.append($('<p></p>').text(t('report_hint')));
                head.append($('<div class="yani-report__links"></div>').text(
                    now.toLocaleDateString(window.LampaYaniI18n ? LampaYaniI18n.locale() : undefined) + ' ' + clock(now.getTime()) + ' · ' +
                    Object.keys(LampaYaniSupport.LINKS).map(function (key) { return LampaYaniSupport.LINKS[key].url.replace('https://', ''); }).join(' · ')
                ));
                content.append(head);

                var left = $('<div class="yani-report__column"></div>');
                var right = $('<div class="yani-report__column"></div>');

                var device = focusable(block(t('report_device')));
                deviceRows().forEach(function (row) { device.append(pair(row[0], row[1])); });
                left.append(device);

                var changed = changedSettings();
                var settings = focusable(block(t('report_settings')).addClass('yani-report__block--wide'));
                changed.slice(0, MAX_SETTINGS).forEach(function (row) { settings.append(pair(row[0], row[1])); });
                if (changed.length > MAX_SETTINGS) settings.append(pair(t('report_more').replace('{count}', String(changed.length - MAX_SETTINGS)), ''));
                if (!changed.length) settings.append(pair(t('report_settings_default'), ''));

                checks = focusable(block(t('self_check')));
                right.append(checks);

                var errors = focusable(block(t('report_errors')));
                var entries = window.LampaYaniErrorLog ? LampaYaniErrorLog.entries().slice(0, MAX_ERRORS) : [];
                entries.forEach(function (entry) {
                    errors.append($('<div class="yani-report__error"></div>').append(
                        $('<span></span>').text(clock(entry.time) + (entry.count > 1 ? ' ×' + entry.count : '')),
                        $('<b></b>').text(entry.text)
                    ));
                });
                if (!entries.length) errors.append(pair(t('report_no_errors'), ''));
                right.append(errors);

                content.append($('<div class="yani-report__columns"></div>').append(left, right), settings);
                check();
            }

            this.create = function () {
                render();
                scroll.append(content);
                html.append(scroll.render(true));
                if (window.Lampa && Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(html);
                this.activity.toggle();
            };

            this.start = function () {
                Lampa.Controller.add('content', {
                    toggle: function () {
                        Lampa.Controller.collectionSet(scroll.render());
                        Lampa.Controller.collectionFocus(last || false, scroll.render());
                    },
                    left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('menu'); },
                    right: function () { Navigator.move('right'); },
                    up: function () { if (Navigator.canmove('up')) Navigator.move('up'); else Lampa.Controller.toggle('head'); },
                    down: function () { if (window.LampaYaniNavigation) LampaYaniNavigation.moveDown(scroll); else Navigator.move('down'); },
                    back: deps.goBack
                });
                Lampa.Controller.toggle('content');
            };

            this.render = function (js) { return js ? html[0] : html; };
            this.pause = function () {};
            this.stop = function () {};
            this.destroy = function () { destroyed = true; scroll.destroy(); html.remove(); };
        }

        return {Component: Component, deviceRows: deviceRows, changedSettings: changedSettings, engine: engine};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.SupportReport = window.LampaYaniSupportReport = {create: create};
}(window));
