(function (window) {
    'use strict';

    // Lampa's select list and text input, opened from the extension's screens:
    // both remember where the focus was and give it back when they close.

    function create(deps) {
        var t = deps.t;
        var currentControllerName = deps.currentControllerName;

        function transientNavigationSnapshot() {
            if (window.LampaYaniNavigation && LampaYaniNavigation.captureSnapshot) {
                var shared = LampaYaniNavigation.captureSnapshot();
                shared.controller = currentControllerName() || 'content';
                return shared;
            }
            var element = document.querySelector('.yani-home .selector.focus, .yani-detail .selector.focus, .yani-account .selector.focus, .yani-schedule .selector.focus') ||
                document.querySelector('.selector.focus') ||
                document.querySelector('.yani-home .selector, .yani-detail .selector, .yani-account .selector, .yani-schedule .selector') ||
                document.querySelector('.selector');
            var collection = element ? $(element).closest('.scroll, .yani-detail, .yani-home, .yani-account, .yani-schedule') : null;
            return {
                controller: currentControllerName() || 'content',
                element: element || null,
                collection: collection && collection.length ? collection : null
            };
        }

        function restoreTransientInteraction(snapshot) {
            snapshot = snapshot || transientNavigationSnapshot();
            setTimeout(function () {
                try {
                    if (window.LampaYaniNavigation && LampaYaniNavigation.restoreSnapshot) {
                        LampaYaniNavigation.restoreSnapshot(snapshot);
                        return;
                    }
                    var controller = snapshot.controller && snapshot.controller !== 'select' && snapshot.controller !== 'input'
                        ? snapshot.controller
                        : 'content';
                    var element = snapshot.element;
                    if (!element || !document.documentElement.contains(element)) {
                        element = document.querySelector('.yani-home .selector') ||
                            document.querySelector('.yani-detail .selector') ||
                            document.querySelector('.yani-account .selector') ||
                            document.querySelector('.yani-schedule .selector') ||
                            document.querySelector('.selector');
                    }
                    var collection = snapshot.collection;
                    if (!collection || !collection.length || !document.documentElement.contains(collection[0])) {
                        collection = element ? $(element).closest('.scroll, .yani-detail, .yani-home, .yani-account, .yani-schedule') : null;
                    }
                    if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle(controller);
                    if (collection && collection.length && Lampa.Controller && Lampa.Controller.collectionSet) {
                        Lampa.Controller.collectionSet(collection);
                    }
                    if (element && Lampa.Controller && Lampa.Controller.collectionFocus) {
                        // Select leaves Navigator on hidden selectbox items; re-register
                        // the page target so D-pad focus is visible without an extra key.
                        if (window.Navigator && Navigator.add) Navigator.add(element);
                        Lampa.Controller.collectionFocus(element, collection && collection.length ? collection : undefined);
                    }
                } catch (error) {
                    console.warn('[YummyAnime] Could not restore transient navigation', error);
                }
            }, 0);
        }

        function showYummySelect(params, snapshot) {
            if (!Lampa.Select || !Lampa.Select.show) return false;
            snapshot = snapshot || transientNavigationSnapshot();
            params = Object.assign({}, params || {});
            // Playback chains disable this and restore themselves after the last window.
            var restoreOnClose = params.yaniRestore !== false;
            delete params.yaniRestore;
            var originalBack = params.onBack;
            var originalSelect = params.onSelect;
            var restored = false;

            function restoreAfterClose() {
                if (!restoreOnClose || restored) return;
                restored = true;
                restoreTransientInteraction(snapshot);
            }

            params.onBack = function () {
                // A nested Select may deliberately rebuild its parent list.
                // Only the root window should restore the underlying Activity.
                if (originalBack) {
                    restored = true;
                    return originalBack();
                }
                restoreAfterClose();
            };
            // Lampa Select.hide() after a choice does not call onBack, so Controller
            // would stay on 'select' until the next remote key. Restore when the box
            // actually closes and is not immediately replaced by another Select.
            params.onSelect = function (item) {
                var result = originalSelect ? originalSelect.apply(this, arguments) : undefined;
                if (!params.nohide) {
                    setTimeout(function () {
                        if (restored) return;
                        if (Lampa.Select && typeof Lampa.Select.opened === 'function' && Lampa.Select.opened()) return;
                        restoreAfterClose();
                    }, 0);
                }
                return result;
            };
            Lampa.Select.show(window.LampaYaniUiUtils && LampaYaniUiUtils.safeSelectParams ? LampaYaniUiUtils.safeSelectParams(params) : params);
            return true;
        }

        var inputActive = false;
        function showYummyInput(params, callback) {
            if (!Lampa.Input) {
                Lampa.Noty.show(t('input_unavailable'));
                return;
            }
            // Prevent double-showing input on some devices
            if (inputActive) return;
            var controller = currentControllerName();
            if (controller === 'input' || controller === 'keyboard' || controller === 'keybord') return;

            inputActive = true;
            var navigation = transientNavigationSnapshot();
            var inputParams = Object.assign({}, params || {});
            var originalBack = inputParams.onBack;
            var originalCancel = inputParams.onCancel;
            var complete = function (value) {
                inputActive = false;
                var result = callback(value);
                setTimeout(function () {
                    // The callback may have asked for the next value already.
                    if (inputActive) return;
                    var ctrl = currentControllerName();
                    // Lampa hands control to its settings window after typing. When
                    // that window was never opened nothing takes over, and the closed
                    // keyboard ('keybord' in Lampa) would keep swallowing the remote.
                    if (!ctrl || ctrl === 'input' || ctrl === 'settings_component' || ctrl === 'keybord' || ctrl === 'keyboard') {
                        restoreTransientInteraction(navigation);
                    }
                }, 0);
                return result;
            };
            inputParams.onBack = function () {
                inputActive = false;
                if (originalBack) originalBack();
                restoreTransientInteraction(navigation);
            };
            inputParams.onCancel = function () {
                inputActive = false;
                if (originalCancel) originalCancel();
                restoreTransientInteraction(navigation);
            };
            // Prefer Input.edit — documented standard API in recent Lampa versions.
            // Input.show exists on some builds but can render duplicate UI components.
            if (typeof Lampa.Input.edit === 'function') {
                return Lampa.Input.edit(inputParams, complete);
            }
            if (typeof Lampa.Input.show === 'function') {
                inputParams.onEnter = complete;
                return Lampa.Input.show(inputParams);
            }
            inputActive = false;
            Lampa.Noty.show(t('input_unavailable'));
        }

        return {
            snapshot: transientNavigationSnapshot,
            restore: restoreTransientInteraction,
            select: showYummySelect,
            input: showYummyInput
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Dialogs = window.LampaYaniDialogs = {create: create};
}(window));
