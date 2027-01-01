(function (window) {
    'use strict';

    // Moves the settings to another TV with a code of 20 digits. Nothing is
    // sent anywhere: the digits are the settings themselves. Digits, because
    // the on-screen keyboard has them in every language and so has the remote.

    var ONOFF = ['false', 'true'];
    var DELAYS = ['0', '3', '5', '10'];

    // What a code holds, in this order: [setting, values, revision].
    // The codes on other TVs depend on it. Never reorder or remove a row or a
    // value; add new rows at the end with the next revision (up to 9).
    // Left out on purpose: what depends on the device (player, light mode,
    // CVH, retrying in the same dubbing), servers and the account.
    var TABLE = [
        ['yani_language', ['ru', 'uk', 'en'], 1],
        ['yani_aniskip', ['off', 'op', 'ed', 'op_ed', 'suggest'], 1],
        ['yani_skip_op_delay', DELAYS, 1],
        ['yani_skip_ed_delay', DELAYS, 1],
        ['yani_skip_trust', ['all', 'own'], 1],
        ['yani_playback_density', ['comfortable', 'compact'], 1],
        ['yani_schedule_weeks', ['3', '5'], 1]
    ].concat([
        'yani_auto_sync_progress', 'yani_lampa_timeline_import', 'yani_auto_manage_lists', 'yani_live_notifications',
        'yani_after_watch_prompts', 'yani_episode_flags', 'yani_skip_fillers', 'yani_translation_team_badges',
        'yani_rating_colors', 'yani_hide_spoilers', 'yani_skip_extras', 'yani_skip_marks', 'yani_auto_next',
        'yani_marathon', 'yani_add_to_lampa_history', 'yani_lampa_card_rating', 'yani_lampa_card_button',
        'yani_lampa_card_watch', 'yani_anime_search_button', 'yani_lampa_notice_tab',
        'yani_source_kodik', 'yani_source_vk', 'yani_source_alloha', 'yani_source_sibnet', 'yani_source_aksor',
        'yani_source_aniliberty', 'yani_source_animevost', 'yani_source_anidub', 'yani_source_amedia',
        'yani_source_sameband', 'yani_source_animebesst', 'yani_source_animeon',
        'yani_section_catalog', 'yani_section_genres', 'yani_section_search', 'yani_section_random',
        'yani_section_schedule', 'yani_section_new_translations', 'yani_section_continue_watching',
        'yani_section_user_lists', 'yani_section_new_releases', 'yani_section_top_rated',
        'yani_section_personal_feed', 'yani_section_collections', 'yani_section_account'
    ].map(function (name) { return [name, ONOFF, 1]; }));

    function rowsOf(revision) {
        return TABLE.filter(function (row) { return row[2] <= revision; });
    }

    function latest() {
        return TABLE.reduce(function (most, row) { return Math.max(most, row[2]); }, 1);
    }

    // The number is longer than JavaScript counts exactly, so it is kept as
    // decimal digits, the lowest first.
    function push(digits, base, value) {
        var carry = value;
        for (var i = 0; i < digits.length; i++) {
            carry += digits[i] * base;
            digits[i] = carry % 10;
            carry = Math.floor(carry / 10);
        }
        while (carry) {
            digits.push(carry % 10);
            carry = Math.floor(carry / 10);
        }
    }

    function pull(digits, base) {
        var rest = 0;
        for (var i = digits.length - 1; i >= 0; i--) {
            rest = rest * 10 + digits[i];
            digits[i] = Math.floor(rest / base);
            rest %= base;
        }
        return rest;
    }

    function width(rows) {
        var digits = [];
        rows.forEach(function (row) { push(digits, row[1].length, row[1].length - 1); });
        return digits.length;
    }

    // Two digits that catch any one wrong digit and any two swapped ones.
    function checksum(text) {
        var rest = 0;
        for (var i = 0; i < text.length; i++) rest = (rest * 10 + Number(text.charAt(i))) % 97;
        rest = 98 - rest * 100 % 97;
        return (rest < 10 ? '0' : '') + rest;
    }

    // `read(name)` gives the current value of a setting.
    function encode(read) {
        var revision = latest();
        var rows = rowsOf(revision);
        var digits = [];
        rows.forEach(function (row) { push(digits, row[1].length, Math.max(0, row[1].indexOf(String(read(row[0]))))); });
        while (digits.length < width(rows)) digits.push(0);
        var text = String(revision) + digits.reverse().join('');
        return text + checksum(text);
    }

    // {values: {setting: value}} or {error: 'wrong' | 'newer'}.
    function decode(code) {
        var text = String(code || '').replace(/\D/g, '');
        if (text.length < 4 || checksum(text.slice(0, -2)) !== text.slice(-2)) return {error: 'wrong'};
        var revision = Number(text.charAt(0));
        if (revision > latest()) return {error: 'newer'};
        var rows = rowsOf(revision);
        var digits = text.slice(1, -2).split('').map(Number).reverse();
        if (!revision || digits.length !== width(rows)) return {error: 'wrong'};
        var values = {};
        rows.slice().reverse().forEach(function (row) { values[row[0]] = row[1][pull(digits, row[1].length)]; });
        if (digits.some(Boolean)) return {error: 'wrong'};
        return {values: values};
    }

    function grouped(code) {
        return code.replace(/(\d{4})(?=\d)/g, '$1 ');
    }

    function create(deps) {
        var t = deps.t || function (name) { return name; };

        // The settings as they are registered: their names, defaults, groups.
        function definitions() {
            var group = '';
            var found = {};
            deps.entries().forEach(function (definition) {
                var param = definition.param || {};
                if (param.type === 'title') group = definition.field && definition.field.name || '';
                else found[param.name] = {name: definition.field && definition.field.name || param.name, group: group, param: param, onChange: definition.onChange};
            });
            return found;
        }

        function reader(known) {
            return function (name) {
                var fallback = known[name] ? known[name].param.default : undefined;
                var value = Lampa.Storage.get(name, fallback);
                // Lampa gives '' for a switch never touched and off by default.
                return String(value === '' || value === undefined || value === null ? fallback : value);
            };
        }

        function valueName(param, value) {
            if (param.type === 'trigger') return t(value === 'true' ? 'settings_value_on' : 'settings_value_off');
            return param.values && param.values[value] || value;
        }

        function changes(values) {
            var known = definitions();
            var read = reader(known);
            return TABLE.map(function (row) { return row[0]; }).filter(function (name) {
                return known[name] && values[name] !== undefined && read(name) !== values[name];
            }).map(function (name) {
                var item = known[name];
                return {
                    name: name,
                    value: values[name],
                    title: item.name,
                    subtitle: [item.group, valueName(item.param, read(name)) + ' → ' + valueName(item.param, values[name])].filter(Boolean).join(' · ')
                };
            });
        }

        function apply(list) {
            list.forEach(function (change) { Lampa.Storage.set(change.name, change.value); });
            if (list.some(function (change) { return change.name === 'yani_live_notifications'; }) && window.LampaYaniRealtime) LampaYaniRealtime.check();
            var language = list.some(function (change) { return change.name === 'yani_language'; });
            Lampa.Noty.show(t(language ? 'language_changed' : 'transfer_done'));
            deps.refresh();
        }

        function showCode() {
            var html = $('<div class="yani-transfer"></div>');
            html.append($('<div class="yani-transfer__code"></div>').text(grouped(encode(reader(definitions())))));
            html.append($('<div class="yani-transfer__hint"></div>').text(t('transfer_code_hint')));
            var button = $('<div class="yani-support__open selector"></div>').text(t('transfer_close'));
            function close() {
                Lampa.Modal.close();
                deps.back();
            }
            button.on('hover:enter', close);
            html.append(button);
            Lampa.Modal.open({title: t('transfer_code'), html: html, size: 'medium', select: button[0], onBack: close});
        }

        function confirm(list) {
            Lampa.Select.show({
                title: t('transfer_changes').replace('{count}', String(list.length)),
                items: [{title: t('transfer_apply'), apply: true, selected: true}].concat(list.map(function (change) {
                    return {title: change.title, subtitle: change.subtitle};
                })),
                onSelect: function (item) {
                    if (item.apply) {
                        deps.back();
                        return apply(list);
                    }
                    // The rows are there to read; the list stays open.
                    setTimeout(function () { confirm(list); }, 0);
                },
                onBack: deps.back
            });
        }

        function enterCode(value) {
            deps.input({title: t('transfer_enter'), value: value || '', nosave: true, layout: 'nums', nomic: true, confirmOnly: true}, function (entered) {
                deps.back();
                entered = String(entered || '').trim();
                if (!entered) return;
                var result = decode(entered);
                if (result.error) {
                    Lampa.Noty.show(t('transfer_' + result.error));
                    // The digits stay, so one wrong digit is not twenty again.
                    if (result.error === 'wrong') setTimeout(function () { enterCode(entered); }, 300);
                    return;
                }
                var list = changes(result.values);
                if (!list.length) return Lampa.Noty.show(t('transfer_same'));
                setTimeout(function () { confirm(list); }, 0);
            });
        }

        function open() {
            Lampa.Select.show({
                title: t('transfer_settings'),
                items: [
                    {title: t('transfer_show'), subtitle: t('transfer_show_hint'), action: showCode},
                    {title: t('transfer_enter'), subtitle: t('transfer_enter_hint'), action: enterCode}
                ],
                onSelect: function (item) {
                    deps.back();
                    setTimeout(function () { item.action(); }, 0);
                },
                onBack: deps.back
            });
        }

        return {open: open, changes: changes};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.SettingsTransfer = window.LampaYaniSettingsTransfer = {create: create, encode: encode, decode: decode, TABLE: TABLE};
}(window));
