(function (window) {
    'use strict';

    // The extension's settings as a screen of their own (not Lampa's settings list):
    // one block per group, a tile per setting with its current value. The settings
    // themselves come from ui-settings.js (`entries()`), so a new parameter appears
    // here as soon as it is registered there.

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (name) { return name; };
        var entries = deps.entries || function () { return []; };
        var goBack = deps.goBack || function () {};
        var setPageOpen = deps.setPageOpen || function () {};

        function storage() { return window.Lampa && Lampa.Storage; }

        function isOn(definition) {
            var param = definition.param || {};
            var value = storage() ? storage().get(param.name, param.default === undefined ? false : param.default) : param.default;
            return value === true || value === 'true' || value === 1 || value === '1';
        }

        function selectedKey(definition) {
            var param = definition.param || {};
            var value = storage() ? storage().get(param.name, param.default) : param.default;
            return value === undefined || value === null ? '' : String(value);
        }

        function valuesOf(definition) {
            var values = definition.param && definition.param.values;
            if (typeof values === 'function') values = values();
            return values && typeof values === 'object' ? values : {};
        }

        // The groups: each title starts one, its parameters follow it.
        function groups() {
            var list = [];
            var current = null;
            entries().forEach(function (definition) {
                var param = definition.param || {};
                if (param.type === 'title') {
                    current = {title: definition.field && definition.field.name || '', description: definition.field && definition.field.description || '', items: []};
                    list.push(current);
                    return;
                }
                if (!current) {
                    current = {title: '', description: '', items: []};
                    list.push(current);
                }
                if (param.type === 'trigger' || param.type === 'select' || param.type === 'button') current.items.push(definition);
            });
            return list.filter(function (group) { return group.items.length; });
        }

        function valueText(definition) {
            var type = definition.param.type;
            if (type === 'trigger') return isOn(definition) ? t('settings_value_on') : t('settings_value_off');
            if (type === 'select') {
                var values = valuesOf(definition);
                var key = selectedKey(definition);
                return values[key] !== undefined ? String(values[key]) : key;
            }
            return '';
        }

        function Component(object) {
            var scroll = new Lampa.Scroll({mask: true, over: true, step: 250});
            // Without minus() the scroll grows with its content and never moves,
            // so remote focus walks off the bottom of the screen.
            scroll.minus();
            var html = $('<div class="yani-settings-page"></div>');
            var content = $('<div class="yani-settings-page__content"></div>');
            var last;

            function updateLayer() {
                if (window.Lampa && Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(html);
            }

            function refreshRow(row, definition) {
                var value = valueText(definition);
                row.find('.yani-settings-page__value').text(value);
                row.toggleClass('is-on', definition.param.type === 'trigger' && isOn(definition));
            }

            function change(row, definition, value) {
                var handler = definition.onChange;
                if (typeof handler === 'function') {
                    try { handler(value); } catch (error) { console.error('[YummyAnime]', error); }
                }
                refreshRow(row, definition);
            }

            function activate(row, definition) {
                var param = definition.param;
                if (param.type === 'trigger') {
                    var next = !isOn(definition);
                    if (storage()) storage().set(param.name, next ? 'true' : 'false');
                    change(row, definition, next ? 'true' : 'false');
                } else if (param.type === 'select') {
                    var values = valuesOf(definition);
                    var current = selectedKey(definition);
                    Lampa.Select.show({
                        title: definition.field && definition.field.name || '',
                        items: Object.keys(values).map(function (key) {
                            return {title: String(values[key]), value: key, selected: key === current};
                        }),
                        onSelect: function (item) {
                            if (storage()) storage().set(param.name, item.value);
                            Lampa.Controller.toggle('content');
                            change(row, definition, item.value);
                        },
                        onBack: function () { Lampa.Controller.toggle('content'); }
                    });
                } else if (typeof definition.onChange === 'function') {
                    definition.onChange();
                }
            }

            function addRow(grid, definition) {
                var field = definition.field || {};
                var row = $('<div class="yani-settings-page__row selector"></div>');
                row.addClass('yani-settings-page__row--' + definition.param.type);
                var head = $('<div class="yani-settings-page__row-head"></div>');
                head.append($('<div class="yani-settings-page__name"></div>').text(field.name || ''));
                head.append($('<div class="yani-settings-page__value"></div>'));
                row.append(head);
                if (field.description) row.append($('<div class="yani-settings-page__description"></div>').text(field.description));
                refreshRow(row, definition);
                row.on('hover:focus', function (event) {
                    last = event.currentTarget || event.target;
                    scroll.update($(last), true);
                });
                row.on('hover:enter', function () { activate(row, definition); });
                grid.append(row);
            }

            function render() {
                content.empty();
                var head = $('<div class="yani-settings-page__header"></div>');
                head.append($('<div class="yani-settings-page__eyebrow"></div>').text('YummyAnime'));
                head.append($('<h1></h1>').text(t('options_page_title')));
                content.append(head);
                groups().forEach(function (group) {
                    var block = $('<section class="yani-settings-page__block"></section>');
                    var title = $('<div class="yani-settings-page__block-head"></div>');
                    title.append($('<h2></h2>').text(group.title));
                    if (group.description) title.append($('<p></p>').text(group.description));
                    block.append(title);
                    var grid = $('<div class="yani-settings-page__grid"></div>');
                    group.items.forEach(function (definition) { addRow(grid, definition); });
                    block.append(grid);
                    content.append(block);
                });
            }

            this.create = function () {
                setPageOpen(true);
                render();
                scroll.append(content);
                html.append(scroll.render(true));
                updateLayer();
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
                    back: goBack
                });
                Lampa.Controller.toggle('content');
            };

            this.render = function (js) { return js ? html[0] : html; };
            this.destroy = function () { setPageOpen(false); scroll.destroy(); html.remove(); };
        }

        return {Component: Component, groups: groups, valueText: valueText};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.SettingsPage = window.LampaYaniSettingsPage = {create: create};
}(window));
