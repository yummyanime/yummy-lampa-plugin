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

        // Remote reading: Down/Up move the text by most of a screen, so long
        // paragraphs between headings are never skipped. Focus follows onto a
        // heading in view; Close takes focus once the end of the text is shown.
        // `viewport` is the visible box, `scrollBy(delta)` moves the text and
        // returns false when it cannot move any further that way.
        function createReader(viewport, root, accept, scrollBy, focus) {
            function box(element) { return element.getBoundingClientRect(); }
            function stepSize() { return Math.max(80, Math.round(viewport().clientHeight * 0.6)); }
            function inView(element) {
                var view = box(viewport());
                var rect = box(element);
                return rect.height > 0 && rect.top >= view.top - 1 && rect.bottom <= view.bottom + 1;
            }
            function focused() { return root.find('.selector.focus')[0]; }
            function focusInView(fromEnd) {
                var items = root.find('.yani-policy__section, .yani-policy__title').toArray().filter(inView);
                var target = fromEnd ? items[items.length - 1] : items[0];
                if (target && target !== focused()) focus(target);
            }
            return {
                down: function () {
                    if (focused() === accept[0]) return;
                    if (inView(accept[0])) return focus(accept[0]);
                    if (scrollBy(stepSize()) === false) return focus(accept[0]);
                    focusInView(false);
                },
                up: function () {
                    var moved = scrollBy(-stepSize());
                    if (moved === false && !inView(accept[0])) {
                        var first = root.find('.yani-policy__title.selector, .yani-policy__section').first()[0];
                        if (first) focus(first);
                        return false;
                    }
                    focusInView(true);
                    return true;
                }
            };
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
            var reader = createReader(function () { return dialog[0]; }, layer, accept, function (delta) {
                var box = dialog[0];
                var before = box.scrollTop;
                box.scrollTop = before + delta;
                return Math.abs(box.scrollTop - before) >= 1;
            }, function (element) {
                Lampa.Controller.collectionFocus(element, layer);
            });
            Lampa.Controller.add('yani_policy', {
                toggle: function () {
                    Lampa.Controller.collectionSet(layer);
                    // Reading starts at the top; Close is the last stop.
                    Lampa.Controller.collectionFocus(layer.find('.yani-policy__section').first()[0] || accept, layer);
                },
                left: function () {},
                right: function () {},
                up: function () { reader.up(); },
                down: function () { reader.down(); },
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
