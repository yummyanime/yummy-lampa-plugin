(function (window) {
    'use strict';

    // The status page: availability of the YummyAnime domains from the
    // YummyStatus snapshot, with a period switch and a refresh button. Without a
    // usable snapshot the viewer gets the link to YummyStatus instead.

    var DOMAIN_NAMES = {
        'old.yummyani.me': 'domain_old',
        'old.yummy-ani.me': 'domain_old_mirror',
        'ru.yummyani.me': 'domain_new',
        'ru.yummy-ani.me': 'domain_new_mirror',
        'api.yani.tv': 'domain_api',
        'waf.valtrix.org': 'domain_waf'
    };

    // How often a new snapshot is published; GitHub may be late.
    var SNAPSHOT_INTERVAL = 60 * 60 * 1000;
    var OPEN_WAIT = 8000;

    var HEADLINE_COLORS = {up: '#4caf50', down: '#db4455', unknown: '#888'};

    // The snapshot open() has just read, handed to the screen it opens. Not put
    // into the activity: Lampa saves those, and it is about 200 KB.
    var received = null;
    var opening = false;

    function showLink(t) {
        LampaYaniSupport.show({url: LampaYaniConfig.statusUrl, title: 'status'}, t);
    }

    // The Status tile: the screen when the snapshot answers, the link when not.
    function open(t) {
        if (opening) return;
        opening = true;
        var origin = Lampa.Activity.active();
        var timer;

        function stillHere() {
            var enabled = Lampa.Controller.enabled();
            return Lampa.Activity.active() === origin && (!enabled || enabled.name === 'content');
        }

        // api.status() limits the wait for the answer, this one also its body.
        Promise.race([
            LampaYaniApi.status(),
            new Promise(function (resolve, reject) {
                timer = setTimeout(function () { reject(new Error('YummyStatus snapshot: timeout')); }, OPEN_WAIT);
            })
        ]).then(function (data) {
            clearTimeout(timer);
            opening = false;
            if (!stillHere()) return;
            received = data;
            Lampa.Activity.push({url: 'yani/status', title: 'YummyAnime ' + t('status'), component: 'yani_status'});
        }, function (error) {
            clearTimeout(timer);
            opening = false;
            console.warn('[YummyAnime Status]', error);
            if (stillHere()) showLink(t);
        });
    }

    function create(object, deps) {
        var scroll = new Lampa.Scroll({mask: true, over: true, step: 250});
        var html = $('<div class="yani-status"></div>');
        var content = $('<div class="yani-status__content"></div>');
        var last;
        var lastKey = '';
        var ready = false;
        var period = '3hour';
        var component;
        var snapshotAt = '';
        var refreshing = false;

        scroll.minus();

        function date(value) {
            if (!value) return '—';
            try {
                return new Date(value).toLocaleString(deps.locale(), {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
            } catch (error) {
                return new Date(value).toLocaleString();
            }
        }

        function time(value) {
            try {
                return new Date(value).toLocaleTimeString(deps.locale(), {hour: '2-digit', minute: '2-digit'});
            } catch (error) {
                return '';
            }
        }

        function focus(element, key) {
            if (key) element.attr('data-yani-focus-key', key);
            element.on('hover:focus', function (event) {
                var target = event.currentTarget || event.target;
                last = target;
                lastKey = key || $(target).attr('data-yani-focus-key') || '';
                scroll.update($(target), true);
            });
            return element;
        }

        function metric(title, value) {
            return $('<div class="yani-status__metric"></div>').append($('<span></span>').text(title), $('<strong></strong>').text(value));
        }

        function domainName(domain) {
            var key = DOMAIN_NAMES[domain.domain];
            return key ? deps.t(key) : (domain.label || domain.domain);
        }

        function headline(state) {
            if (state === 'up') return deps.t('all_up');
            if (state === 'down') return deps.t('all_down');
            if (state === 'unknown') return deps.t('no_monitoring');
            return deps.t('degraded');
        }

        function renderError() {
            content.empty();
            var state = LampaYaniSectionState.create({t: deps.t});
            state.show('offline', {
                title: deps.t('status_load_error'),
                hint: deps.t('status_error_hint'),
                onRetry: function () { load(false); }
            });
            content.append(state.root);
            refreshFocus();
        }

        function renderPeriods(data, labels) {
            var switches = $('<div class="yani-status__periods"></div>');
            Object.keys(labels).forEach(function (key) {
                var button = focus($('<div class="yani-status__period selector"></div>').text(labels[key]), 'period-' + key);
                if (key === period) button.addClass('active');
                button.on('hover:enter', function () {
                    period = key;
                    lastKey = 'period-' + key;
                    render(data);
                });
                switches.append(button);
            });
            content.append(switches);
        }

        // The live page for a phone; Enter on the block opens the larger code.
        function siteCode() {
            var url = LampaYaniConfig.statusUrl;
            var site = $('<div class="yani-status__site"></div>');
            var qr = $('<div class="yani-status__qr"></div>');
            site.append(qr, $('<span></span>').text(url.replace(/^https?:\/\/|\/$/g, '')));
            if (Lampa.Utils && Lampa.Utils.qrcode) Lampa.Utils.qrcode(url, qr, function () { qr.remove(); });
            else qr.remove();
            return site;
        }

        function renderSummary(selected) {
            var summary = selected.summary || {};
            var state = summary.status || 'unknown';
            var uptime = Number(summary.uptime_percent || 0);
            var block = focus($('<div class="yani-status__summary selector yani-status--' + state + '"></div>'));

            var ring = $('<div class="yani-status__ring"><div class="yani-status__ring-center"></div></div>');
            ring.css('background', 'conic-gradient(#4caf50 0 ' + uptime + '%, #db4455 ' + uptime + '% 100%)');
            ring.find('.yani-status__ring-center').append(
                $('<strong></strong>').text(summary.checks || 0),
                $('<span></span>').text(deps.t('checks'))
            );

            var info = $('<div class="yani-status__summary-info"></div>');
            info.append($('<div class="yani-status__headline"></div>').css('color', HEADLINE_COLORS[state] || '#f0a33b').text(headline(state)));
            info.append($('<div class="yani-status__metrics"></div>').append(
                metric(deps.t('availability'), uptime.toFixed(1) + '%'),
                metric(deps.t('average_load'), String(summary.average_ms || 0) + ' ' + deps.t('milliseconds')),
                metric(deps.t('errors'), String(summary.failed || 0)),
                metric(deps.t('updated'), date(selected.generated_at))
            ));

            block.append(ring, info, siteCode());
            block.on('hover:enter', function () { showLink(deps.t); });
            content.append(block);
        }

        function renderLegend() {
            var legend = focus($('<div class="yani-status__legend selector"></div>'));
            legend.html(
                '<span class="yani-status__dot yani-status__dot--up"></span>' + deps.t('up') + ' ' +
                '<span class="yani-status__dot yani-status__dot--degraded"></span>' + deps.t('unstable') + ' ' +
                '<span class="yani-status__dot yani-status__dot--down"></span>' + deps.t('down')
            );
            content.append(legend);
        }

        function renderDomain(domain) {
            var ms = deps.t('milliseconds');
            var row = focus($('<div class="yani-status__domain selector yani-status--' + domain.status + '"></div>'));
            var head = $('<div class="yani-status__domain-head"></div>');
            var name = $('<div class="yani-status__domain-name"></div>').append(
                '<span class="yani-status__state"></span>',
                $('<strong></strong>').text(domainName(domain)),
                $('<small></small>').text(domain.domain)
            );
            var values = $('<div class="yani-status__domain-values"></div>').append(
                $('<span></span>').text('HTTP ' + (domain.average_ms || 0) + ' ' + ms),
                $('<span></span>').text('Ping ' + (domain.ping_ms || 0) + ' ' + ms)
            );
            var history = $('<div class="yani-status__history"></div>');
            (domain.history || []).forEach(function (point) {
                history.append($('<i class="yani-status__bar yani-status__bar--' + point.status + '"></i>').attr('title', date(point.time)));
            });
            head.append(name, values);
            row.append(head, history);
            content.append(row);
        }

        function render(data) {
            content.empty();
            var periods = data.periods || null;
            var selected = periods ? (periods[period] || periods[data.default_period] || periods['3hour']) : data;
            if (!selected) return renderError();

            var labels = {'3hour': deps.t('period_3hour'), day: deps.t('period_day'), week: deps.t('period_week'), month: deps.t('period_month')};
            renderPeriods(data, labels);
            renderSummary(selected);
            renderLegend();
            (selected.domains || []).forEach(renderDomain);

            content.append(focus($('<div class="yani-status__source selector"></div>').text(
                deps.t('source') + ': YummyStatus · ' + deps.t('period') + ': ' + labels[period] + ' · ' + deps.t('snapshot_notice')
            )));

            // The button keeps its focus key, so focus stays on it after the page is redrawn.
            var refresh = focus($('<div class="yani-status__refresh selector"></div>').text(deps.t('refresh_status')), 'refresh');
            refresh.on('hover:enter', function () {
                if (refreshing) return;
                refreshing = true;
                refresh.addClass('loading').text(deps.t('refreshing_status'));
                load(false, true);
            });
            content.append(refresh);
            refreshFocus();
        }

        function refreshFocus() {
            if (!ready) return;
            var target = $();
            if (last && document.documentElement.contains(last)) target = $(last);
            else if (lastKey) target = content.find('[data-yani-focus-key="' + lastKey + '"]').first();
            if (!target.length) target = content.find('.selector').first();
            last = target.length ? target[0] : null;
            Lampa.Controller.collectionSet(scroll.render());
            Lampa.Controller.collectionFocus(last || false, scroll.render());
            if (target.length) scroll.update(target, true);
        }

        // The page reads a snapshot that GitHub rebuilds about every hour:
        // YummyStatus itself allows no requests from a browser and its raw
        // logs run to megabytes. So the viewer is told whether the press
        // brought anything new and when the next snapshot is due.
        function reportRefresh(data) {
            var generated = data && data.generated_at || '';
            var at = Date.parse(generated);
            if (generated && generated !== snapshotAt) {
                Lampa.Noty.show(deps.t('status_refreshed').replace('{time}', time(at)));
            } else if (isFinite(at)) {
                var next = Math.max(at + SNAPSHOT_INTERVAL, Date.now() + 5 * 60 * 1000);
                Lampa.Noty.show(deps.t('status_snapshot_same').replace('{time}', time(at)).replace('{next}', time(next)));
            } else {
                Lampa.Noty.show(deps.t('status_refreshed').replace('{time}', time(Date.now())));
            }
        }

        function load(first, manual) {
            if (first) {
                component.activity.loader(false);
                content.empty();
                var loading = LampaYaniSectionState.create({t: deps.t});
                loading.show('loading', {skeleton: 'rows'});
                content.append(loading.root);
            }
            var handed = received;
            received = null;
            (first && handed ? Promise.resolve(handed) : LampaYaniApi.status()).then(function (data) {
                refreshing = false;
                if (manual) reportRefresh(data);
                snapshotAt = data && data.generated_at || snapshotAt;
                render(data);
                if (first) {
                    component.activity.toggle();
                    ready = true;
                    refreshFocus();
                }
            }).catch(function (error) {
                refreshing = false;
                console.error('[YummyAnime Status]', error);
                renderError();
                if (first) {
                    component.activity.toggle();
                    ready = true;
                    refreshFocus();
                }
                showLink(deps.t);
            });
        }

        component = {
            create: function () {
                scroll.append(content);
                html.append(scroll.render(true));
                load(true);
            },
            start: function () {
                Lampa.Controller.add('content', {
                    toggle: function () {
                        Lampa.Controller.collectionSet(scroll.render());
                        Lampa.Controller.collectionFocus(last || false, scroll.render());
                    },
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
                scroll.destroy();
                html.remove();
            }
        };
        return component;
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Status = window.LampaYaniStatus = {create: create, open: open};
}(window));
