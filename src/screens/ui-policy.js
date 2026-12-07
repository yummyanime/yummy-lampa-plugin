(function (window) {
    'use strict';

    // The usage policy: a page of its own (component yani_policy) and the same
    // text as a dialog over the settings.

    function create(deps) {
        var t = deps.t;
        var yummyAnimeIcon = deps.icon;
        var movePageDown = deps.moveDown;
        var currentControllerName = deps.currentControllerName;
        var usagePolicyVisible = false;

        // The usage policy in sections: what the extension is, which data it
        // keeps and where it sends it, and where YummyAnime's own privacy policy
        // lives. Section headings are focusable so a remote can step through a
        // text taller than the screen.
        function usagePolicySections() {
            return [
                {title: t('usage_policy_about_title'), paragraphs: [t('usage_policy_as_is'), t('usage_policy_information')]},
                {title: t('usage_policy_data_title'), paragraphs: [t('usage_policy_data_account'), t('usage_policy_data_progress')]},
                {title: t('usage_policy_services_title'), paragraphs: [t('usage_policy_services')]},
                {title: t('usage_policy_age_title'), paragraphs: [t('usage_policy_age')]},
                {title: t('usage_policy_delete_title'), paragraphs: [t('usage_policy_delete')]},
                {title: t('usage_policy_responsibility_title'), paragraphs: [t('usage_policy_legal'), t('usage_policy_responsibility')]},
                {title: t('usage_policy_privacy_title'), paragraphs: [t('usage_policy_privacy')]}
            ];
        }

        function renderUsagePolicySections(content) {
            usagePolicySections().forEach(function (section) {
                content.append($('<div class="yani-policy__section selector"></div>').text(section.title));
                section.paragraphs.forEach(function (paragraph) {
                    content.append($('<div class="yani-policy__paragraph"></div>').text(paragraph));
                });
            });
        }

        function UsagePolicy(object) {
            var scroll = new Lampa.Scroll({mask: true, over: true, step: 250});
            scroll.minus();
            var html = $('<div class="yani-policy"></div>');
            var title;
            var accept;

            this.create = function () {
                var self = this;
                var mark = $('<div class="yani-policy__mark" aria-hidden="true"></div>').html(yummyAnimeIcon());
                title = $('<div class="yani-policy__title selector"></div>').text(t('usage_policy_title'));
                var content = $('<div class="yani-policy__content"></div>');
                renderUsagePolicySections(content);
                accept = $('<div class="yani-policy__accept selector"></div>').text(t('usage_policy_accept'));
                accept.on('hover:enter click.yaniPolicyAccept', function (event) {
                    if (event) {
                        event.preventDefault();
                        event.stopPropagation();
                    }
                    closeUsagePolicy();
                });
                html.append(mark, title, content, accept);
                html.on('hover:focus', function (event) {
                    var target = $(event.target).closest('.selector');
                    html.find('.focus').removeClass('focus');
                    target.addClass('focus');
                    scroll.update(target, true);
                });
                scroll.append(html);
                self.activity.loader(false);
            };

            this.start = function () {
                Lampa.Controller.add('content', {
                    toggle: function () { Lampa.Controller.collectionSet(scroll.render()); Lampa.Controller.collectionFocus(title, scroll.render()); },
                    left: function () { Lampa.Controller.toggle('menu'); },
                    right: function () {},
                    up: function () { if (Navigator.canmove('up')) Navigator.move('up'); else Lampa.Controller.toggle('head'); },
                    down: function () { movePageDown(scroll); },
                    enter: function () {
                        if (accept && accept.trigger) accept.trigger('hover:enter');
                    },
                    back: function () { closeUsagePolicy(); }
                });
                Lampa.Controller.toggle('content');
            };

            this.render = function (js) { return js ? scroll.render(true) : scroll.render(); };
            this.destroy = function () { usagePolicyVisible = false; scroll.destroy(); html.remove(); };
        }

        var usagePolicyLayer = null;
        var usagePolicyController = '';

        function closeUsagePolicy() {
            usagePolicyVisible = false;
            if (usagePolicyLayer) {
                usagePolicyLayer.remove();
                usagePolicyLayer = null;
            }
            var controller = usagePolicyController || 'settings';
            usagePolicyController = '';
            if (window.Lampa && Lampa.Controller && Lampa.Controller.toggle) {
                try { Lampa.Controller.toggle(controller); } catch (ignore) {}
            }
        }

        function showUsagePolicy() {
            if (usagePolicyVisible) return;
            usagePolicyVisible = true;
            usagePolicyController = document.querySelector('.settings') ? 'settings' : (currentControllerName() || 'settings');
            var layer = $('<div class="yani-policy-layer"></div>');
            var dialog = $('<div class="yani-policy"></div>');
            var mark = $('<div class="yani-policy__mark" aria-hidden="true"></div>').html(yummyAnimeIcon());
            var title = $('<div class="yani-policy__title"></div>').text(t('usage_policy_title'));
            var content = $('<div class="yani-policy__content"></div>');
            renderUsagePolicySections(content);
            var accept = $('<div class="yani-policy__accept selector"></div>').text(t('usage_policy_accept'));
            accept.on('hover:enter click.yaniPolicyAccept', function (event) {
                if (event) {
                    event.preventDefault();
                    event.stopPropagation();
                }
                closeUsagePolicy();
            });
            dialog.append(mark, title, content, accept);
            layer.append(dialog);
            layer.on('hover:focus', function (event) {
                var target = $(event.target).closest('.selector');
                layer.find('.focus').removeClass('focus');
                target.addClass('focus');
                // The dialog scrolls; keep the focused section in view.
                if (target[0] && target[0].scrollIntoView) target[0].scrollIntoView({block: 'nearest'});
            });
            $('body').append(layer);
            usagePolicyLayer = layer;
            Lampa.Controller.add('yani_policy', {
                toggle: function () {
                    Lampa.Controller.collectionSet(layer);
                    // Reading starts at the top; Close is the last stop.
                    Lampa.Controller.collectionFocus(layer.find('.yani-policy__section').first()[0] || accept, layer);
                },
                left: function () {},
                right: function () {},
                up: function () { if (window.Navigator && Navigator.canmove('up')) Navigator.move('up'); },
                down: function () { if (window.Navigator && Navigator.canmove('down')) Navigator.move('down'); },
                enter: function () { accept.trigger('hover:enter'); },
                back: function () { closeUsagePolicy(); }
            });
            Lampa.Controller.toggle('yani_policy');
        }

        return {
            Component: UsagePolicy,
            show: showUsagePolicy,
            close: closeUsagePolicy
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Policy = window.LampaYaniPolicy = {create: create};
}(window));
