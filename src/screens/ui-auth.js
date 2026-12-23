(function (window) {
    'use strict';

    // The sign-in page: login and password fields, a submit button, and for a
    // signed-in viewer the refresh / sign-out actions.

    function create(object, deps) {
        var t = deps.t;
        var scroll = new Lampa.Scroll({mask: true, over: true, step: 250});
        var html = $('<div class="yani-auth"></div>');
        var content = $('<div class="yani-auth__content"></div>');
        var login = (LampaYaniAuth.get().login || '').trim();
        var password = '';
        var last;
        var lastKey = '';
        var ready = false;

        scroll.minus();

        // Remember which element had the focus: render() rebuilds the page, and
        // the same field must get the focus back afterwards.
        function focusable(element, key) {
            element.attr('data-yani-focus-key', key);
            element.on('hover:focus', function (event) {
                var target = event.currentTarget || event.target;
                last = target;
                lastKey = key;
                scroll.update($(target), true);
            });
            return element;
        }

        function focusTarget() {
            var target = $();
            if (last && document.documentElement.contains(last)) {
                target = $(last);
            } else if (lastKey) {
                target = content.find('[data-yani-focus-key="' + lastKey + '"]').first();
            }
            if (!target.length) target = content.find('.selector').first();
            if (target.length) {
                last = target[0];
                lastKey = target.attr('data-yani-focus-key') || lastKey;
            }
            return target;
        }

        function refreshFocus() {
            if (!ready) return;
            var target = focusTarget();
            Lampa.Controller.collectionSet(scroll.render());
            Lampa.Controller.collectionFocus(target.length ? target[0] : false, scroll.render());
            if (target.length) scroll.update(target, true);
        }

        function refocusLater() {
            render();
            setTimeout(refreshFocus, 30);
        }

        function statusText(authorized) {
            if (authorized) return t('auth_authorized');
            if (LampaYaniAuth.sessionExpired && LampaYaniAuth.sessionExpired()) return t('auth_session_expired');
            return t('auth_not_authorized');
        }

        function addField(parent, key, title, value, handler) {
            var item = focusable($('<div class="yani-auth__field selector"></div>'), key);
            item.append(
                $('<div class="yani-auth__field-title"></div>').text(title),
                $('<div class="yani-auth__field-value"></div>').text(value)
            );
            item.on('hover:enter', handler);
            parent.append(item);
        }

        function addAction(parent, key, title, kind, handler) {
            var classes = 'yani-auth__button selector' + (kind ? ' yani-auth__button--' + kind : '');
            var item = focusable($('<div class="' + classes + '"></div>').text(title), key);
            item.on('hover:enter', handler);
            parent.append(item);
        }

        function askLogin() {
            deps.input({title: t('email_prompt'), value: login, nosave: true, align: 'center'}, function (value) {
                login = String(value || '').trim();
                refocusLater();
            });
        }

        function askPassword() {
            deps.input({title: t('password_prompt'), value: '', password: true, nosave: true, align: 'center'}, function (value) {
                password = String(value || '');
                refocusLater();
            });
        }

        function render() {
            var account = LampaYaniAuth.get();
            var authorized = Boolean(LampaYaniAuth.token());
            content.empty();

            if (deps.mark) content.append($('<div class="yani-auth__mark" aria-hidden="true"></div>').html(deps.mark()));
            content.append($('<div class="yani-auth__title"></div>').text(t('auth_title')));
            content.append($('<div class="yani-auth__status' + (authorized ? ' is-authorized' : '') + '"></div>').text(statusText(authorized)));

            var form = $('<div class="yani-auth__form"></div>');
            addField(form, 'login', t('auth_login'), login || t('auth_login_empty'), askLogin);
            addField(form, 'password', t('auth_password'), password ? '••••••••' : t('auth_password_empty'), askPassword);
            content.append(form);

            var actions = $('<div class="yani-auth__actions"></div>');
            if (authorized) {
                addAction(actions, 'refresh', t('refresh_name'), '', refresh);
                addAction(actions, 'logout', t('logout_name'), '', logout);
            } else {
                addAction(actions, 'submit', t('auth_submit'), 'primary', submit);
            }
            content.append(actions);

            // Both are done on the website: it asks for a captcha and an
            // e-mail, so the phone is the place for it.
            if (!authorized) {
                var links = $('<div class="yani-auth__actions"></div>');
                addAction(links, 'register', t('auth_register'), '', function () { openSite('auth_register', '#register'); });
                addAction(links, 'reset', t('auth_reset_password'), '', function () { openSite('auth_reset_password', '#reset-password'); });
                content.append(links);
            }

            if (authorized && account.login) {
                content.append($('<div class="yani-auth__account"></div>').text(t('auth_account') + ': ' + account.login));
            }
            content.append($('<div class="yani-auth__hint"></div>').text(deps.hint ? deps.hint() : t('auth_hint')));
            setTimeout(refreshFocus, 0);
        }

        function openSite(title, hash) {
            LampaYaniSupport.show({title: title, url: LampaYaniI18n.websiteUrl() + hash}, t);
        }

        // A captcha cannot be solved in Lampa: the viewer signs in once on
        // the website, which clears it. Other refusals use the server's own text.
        function loginErrorText(error) {
            if (error && error.captcha) return t('login_captcha');
            // No answer at all: the address is blocked or there is no network.
            if (error && !error.status && error.name === 'TypeError') return t('login_unreachable');
            return error && error.serverMessage ? error.serverMessage : t('login_error');
        }

        // After a sign-in the display name comes from the profile; a failed
        // profile request keeps the login as the name.
        function rememberProfileName() {
            return LampaYaniApi.profile().then(function (payload) {
                var profile = payload && payload.response ? payload.response : payload;
                var current = LampaYaniAuth.get();
                LampaYaniAuth.save({
                    token: current.token,
                    login: current.login,
                    display_name: profile && (profile.nickname || profile.name) || current.login
                });
            }).catch(function () {});
        }

        function loadingStart() {
            if (Lampa.Loading && Lampa.Loading.start) Lampa.Loading.start();
        }

        function loadingStop() {
            if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
        }

        function submit() {
            if (!login) return Lampa.Noty.show(t('email_required'));
            if (!password) return Lampa.Noty.show(t('password_required'));
            loadingStart();
            LampaYaniAuth.login(login, password).then(rememberProfileName).then(function () {
                password = '';
                Lampa.Noty.show(t('login_ok'));
                if (deps.onAuthChanged) deps.onAuthChanged();
                if (deps.onAuthorized) deps.onAuthorized();
                deps.goBack();
            }).catch(function (error) {
                console.error('[YummyAnime Auth]', error);
                Lampa.Noty.show(loginErrorText(error));
            }).then(loadingStop);
        }

        function refresh() {
            LampaYaniAuth.refresh().then(function () {
                Lampa.Noty.show(t('token_refreshed'));
                render();
            }).catch(function (error) {
                // An expired session has already been reported and signed out.
                if (!error || !error.sessionExpired) Lampa.Noty.show(t('token_refresh_error'));
                render();
            });
        }

        function logout() {
            function finish(message) {
                Lampa.Noty.show(message);
                if (deps.onAuthChanged) deps.onAuthChanged();
                render();
            }
            LampaYaniAuth.logout().then(function () {
                finish(t('logged_out'));
            }).catch(function () {
                finish(t('token_removed'));
            });
        }

        return {
            create: function () {
                render();
                scroll.append(content);
                html.append(scroll.render(true));
                ready = true;
                this.activity.loader(false);
                this.activity.toggle();
            },
            start: function () {
                Lampa.Controller.add('content', {
                    toggle: refreshFocus,
                    left: function () {
                        if (Navigator.canmove('left')) Navigator.move('left');
                        else Lampa.Controller.toggle('menu');
                    },
                    right: function () { Navigator.move('right'); },
                    up: function () {
                        if (Navigator.canmove('up')) Navigator.move('up');
                        else Lampa.Controller.toggle('head');
                    },
                    down: function () { LampaYaniNavigation.moveDown(scroll); },
                    back: deps.goBack
                });
                Lampa.Controller.toggle('content');
            },
            render: function (js) { return js ? html[0] : html; },
            destroy: function () {
                ready = false;
                scroll.destroy();
                html.remove();
            }
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.AuthPage = window.LampaYaniAuthPage = {create: create};
}(window));
