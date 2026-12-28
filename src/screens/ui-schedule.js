(function (window) {
    'use strict';

    function create(object, deps) {
        var t = deps.t, locale = deps.locale, toCard = deps.toCard;
        var playbackSourceId = deps.playbackSourceId || function () { return ''; };
        var isPlaybackSourceEnabled = deps.isPlaybackSourceEnabled || function () { return true; };
        // Resolves to {<anime id>: true}: the viewer's lists and watch history.
        var loadMine = deps.loadMine || function () { return Promise.resolve({}); };
        var SCOPE_KEY = 'yani_schedule_scope';
        var scope = Lampa.Storage && Lampa.Storage.get && Lampa.Storage.get(SCOPE_KEY, 'all') === 'mine' ? 'mine' : 'all';
        var mineIds = null, currentItems = [], scopeRequest = 0;
        var scroll = new Lampa.Scroll({mask: true, over: true, step: 250});
        scroll.minus();
        var html = $('<div class="yani-schedule"></div>');
        var content = $('<div class="yani-schedule__content"></div>');
        var last, dayGroups = [], selectedDay = 0, remoteShortcutHandler = null, cacheUpdateHandler = null, pendingPayload = null, destroyed = false, videosCache = {}, ratingCache = {};
        var focusScope = LampaYaniNavigation.createScope({
            id: 'schedule:' + String(object && object.url || 'yani/schedule'),
            root: function () { return html; },
            collection: function () { return scroll.render(); },
            scroll: scroll,
            selector: '.selector',
            fallback: function () { return content.find('.yani-schedule__day-chip.selected, .selector').first()[0] || null; }
        });
        function startOfWeek(date) {
            var start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
            start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
            return start;
        }
        function startOfDay(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
        function timestampDate(value) {
            var timestamp = Number(value || 0);
            if (!timestamp) return null;
            if (timestamp < 100000000000) timestamp *= 1000;
            var date = new Date(timestamp);
            return isNaN(date.getTime()) ? null : date;
        }
        function dayLabel(date, relativeOffset) { var prefix = relativeOffset === 0 ? t('today') + ', ' : relativeOffset === 1 ? t('tomorrow') + ', ' : ''; try { return prefix + date.toLocaleDateString(locale(), {weekday: 'long', day: 'numeric', month: 'long'}); } catch (error) { return prefix + date.toLocaleDateString(); } }
        function timeLabel(date) { try { return date.toLocaleTimeString(locale(), {hour: '2-digit', minute: '2-digit'}); } catch (error) { return ('0' + date.getHours()).slice(-2) + ':' + ('0' + date.getMinutes()).slice(-2); } }
        function dateTimeLabel(date) { try { return date.toLocaleString(locale(), {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'}); } catch (error) { return date.toLocaleString(); } }
        function episodeLabel(entry) {
            var episodes = entry && entry.item && entry.item.episodes || {};
            var count = Math.max(0, Math.floor(Number(episodes.count || 0)));
            var number = releaseEpisodeNumber(entry);
            if (count === 1 && number === 1) return t('release');
            if (!(number > 0)) return '';
            return count > 1 && number <= count
                ? t('episode') + ' ' + number + ' ' + t('of') + ' ' + count
                : t('episode') + ' ' + number;
        }
        function releaseEpisodeNumber(entry) {
            var episodes = entry && entry.item && entry.item.episodes || {};
            var aired = Math.max(0, Math.floor(Number(episodes.aired || 0)));
            var count = Math.max(0, Math.floor(Number(episodes.count || 0)));
            if (entry && entry.aired) {
                if (aired > 0) return aired;
                // A premiere that has aired but is not on YummyAnime yet still
                // counts 0 episodes. Show it as episode 1 for two weeks after
                // its date, as the site does; older or future dates are
                // placeholders (often 1 January) and stay hidden.
                var age = entry.date instanceof Date ? Date.now() - entry.date.getTime() : -1;
                return age >= 0 && age < 14 * 86400000 ? 1 : 0;
            }
            // YummyAnime may count the finale as aired before its broadcast
            // date. Like the site, an upcoming date then shows the last
            // episode; a date already past is stale and must not invent
            // episode 13 of a season complete at 12.
            if (count > 0 && aired >= count) {
                var upcoming = entry && entry.date instanceof Date && entry.date.getTime() > Date.now();
                return upcoming ? count : 0;
            }
            return aired + 1;
        }
        function appendYummyRating(host, card) {
            host = host && host.jquery ? host : $(host);
            if (!host.length || host.find('.yani-schedule__rating').length) return false;
            var value = window.LampaYaniUiUtils && typeof LampaYaniUiUtils.yummyRatingValue === 'function'
                ? LampaYaniUiUtils.yummyRatingValue(card)
                : 0;
            if (!(value > 0)) return false;
            var text = value.toFixed(1);
            host.append($('<span class="yani-rating-ya yani-schedule__rating"></span>')
                .addClass(window.LampaYaniUiUtils && LampaYaniUiUtils.ratingColorTier && LampaYaniUiUtils.ratingColorTier(value) ? 'yani-rating--' + LampaYaniUiUtils.ratingColorTier(value) : '')
                .attr({title: 'YummyAnime ' + text, 'aria-label': 'YummyAnime ' + text})
                .append($('<b></b>').text('YA'))
                .append(document.createTextNode(text)));
            return true;
        }
        function loadAnimeRatingCard(animeId) {
            animeId = String(animeId || '');
            if (!animeId) return Promise.resolve(null);
            if (!ratingCache[animeId]) {
                ratingCache[animeId] = deps.titleFacts(animeId).then(function (payload) {
                    var item = payload && payload.response !== undefined ? payload.response : payload;
                    return item && typeof item === 'object' ? toCard(item) : null;
                }).catch(function () {
                    return null;
                });
            }
            return ratingCache[animeId];
        }
        function enrichItemRating(host, card) {
            if (appendYummyRating(host, card)) return;
            var animeId = card && card.yani_id;
            if (!animeId) return;
            loadAnimeRatingCard(animeId).then(function (detailed) {
                if (!detailed || !host[0] || !document.documentElement.contains(host[0])) return;
                appendYummyRating(host, detailed);
            });
        }
        function videoEpisodeNumber(video) {
            var raw = video && (video.number || video.index || video.episode || video.ep_title || video.episode_title);
            if (typeof raw === 'number') return raw;
            var match = String(raw || '').match(/(\d+(?:\.\d+)?)/);
            return match ? Number(match[1]) : 0;
        }
        function rememberTranslationName(bucket, name) {
            var raw = String(name || '').replace(/\s+/g, ' ').trim();
            if (!raw) return;
            var kind = window.LampaYaniUiUtils && LampaYaniUiUtils.translationKind
                ? LampaYaniUiUtils.translationKind(raw)
                : 'voices';
            var label = window.LampaYaniUiUtils && LampaYaniUiUtils.translationLabel
                ? LampaYaniUiUtils.translationLabel(raw, kind)
                : raw;
            if (!label) return;
            var key = label.toLowerCase();
            if (!bucket[kind][key]) bucket[kind][key] = label;
        }
        function sortedTranslationNames(values) {
            return Object.keys(values).map(function (key) { return values[key]; }).sort(function (a, b) {
                try { return a.localeCompare(b, locale()); } catch (error) { return a.localeCompare(b); }
            });
        }
        function translationGroupsFromVideos(videos, episode) {
            var bucket = {voices: {}, subtitles: {}};
            (videos || []).forEach(function (video) {
                var number = videoEpisodeNumber(video);
                if (episode && number && Number(number) !== Number(episode)) return;
                if (episode && !number) return;
                var data = window.LampaYaniUiUtils && LampaYaniUiUtils.videoData
                    ? LampaYaniUiUtils.videoData(video)
                    : video && video.data || {};
                var sourceId = playbackSourceId(Object.assign({}, video || {}, data || {}));
                if (!isPlaybackSourceEnabled(sourceId)) return;
                rememberTranslationName(bucket, data.dubbing || data.translation || data.voice || video.dub_title || video.dubbing);
            });
            return {
                voices: sortedTranslationNames(bucket.voices),
                subtitles: sortedTranslationNames(bucket.subtitles)
            };
        }
        function loadAnimeVideos(animeId) {
            animeId = String(animeId || '');
            if (!animeId) return Promise.resolve([]);
            if (!videosCache[animeId]) {
                videosCache[animeId] = LampaYaniApi.videos(animeId, {}).then(function (payload) {
                    var videos = payload && payload.response !== undefined ? payload.response : payload;
                    return Object.prototype.toString.call(videos) === '[object Array]' ? videos : [];
                }).catch(function () {
                    return [];
                });
            }
            return videosCache[animeId];
        }
        function renderTranslationRow(kind, title, values) {
            if (!values || !values.length) return null;
            var row = $('<div class="yani-schedule__translation-row yani-schedule__translation-row--' + kind + '"></div>');
            var heading = $('<div class="yani-schedule__translation-heading"></div>');
            heading.append(kind === 'voices'
                ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9H5l-3 3 3 3h4l5 4V5L9 9Zm8.5.2a4 4 0 0 1 0 5.6M20 6.5a7.5 7.5 0 0 1 0 11"/></svg>'
                : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3V5Zm3 8h4M14 13h4M6 16h7"/></svg>');
            heading.append($('<span></span>').text(title));
            heading.append($('<b></b>').text(values.length));
            row.append(heading);
            var list = $('<div class="yani-schedule__translation-list"></div>');
            values.forEach(function (value) {
                list.append($('<span></span>').attr('title', value).text(value));
            });
            row.append(list);
            return row;
        }
        function paintTranslations(host, groups) {
            host = host && host.jquery ? host : $(host);
            if (!host.length) return;
            host.empty();
            var voices = renderTranslationRow('voices', t('voice_teams'), groups && groups.voices);
            var subtitles = renderTranslationRow('subtitles', t('subtitle_teams'), groups && groups.subtitles);
            if (!voices && !subtitles) {
                host.removeClass('yani-schedule__translations--visible').hide();
                return;
            }
            host.append($('<div class="yani-schedule__translations-title"></div>').text(t('available_translations')));
            if (voices) host.append(voices);
            if (subtitles) host.append(subtitles);
            host.addClass('yani-schedule__translations--visible').show();
        }
        function enrichItemTranslations(host, entry) {
            var item = entry && entry.item || {};
            var animeId = item.anime_id || item.animeId || item.id;
            // Only the episode tied to this schedule day (prev_date → aired N, next_date → N+1).
            var episode = releaseEpisodeNumber(entry);
            var initial = translationGroupsFromVideos(Array.isArray(item.videos) ? item.videos : [], episode);
            paintTranslations(host, initial);
            if (!animeId || !(episode > 0)) return;
            loadAnimeVideos(animeId).then(function (videos) {
                if (!host[0] || !document.documentElement.contains(host[0])) return;
                paintTranslations(host, translationGroupsFromVideos(videos, episode));
            });
        }
        function createItem(entry) {
            var item = entry.item, card = toCard(item), episodes = item.episodes || {}, releaseDate = entry.date || new Date();
            var row = $('<div class="yani-schedule__item selector"></div>'), poster = $('<img class="yani-schedule__poster" alt="">').attr('src', card.poster || '');
            LampaYaniMedia.bindPosterFallback(poster, card);
            var info = $('<div class="yani-schedule__info"></div>'), release = $('<div class="yani-schedule__release"></div>');
            var translations = $('<div class="yani-schedule__translations"></div>').hide();
            var rating = $('<div class="yani-schedule__rating-slot"></div>');
            info.append($('<div class="yani-schedule__title"></div>').text(card.title));
            info.append(rating);
            enrichItemRating(rating, card);
            info.append($('<div class="yani-schedule__episode"></div>').text(episodeLabel(entry)));
            info.append(translations);
            release.append($('<div class="yani-schedule__time"></div>').text(timeLabel(releaseDate)));
            row.append(poster, info, release);
            enrichItemTranslations(translations, entry);
            // A schedule item already has a YummyAnime id.  Opening its
            // native Lampa match first can show a transient "not found" page
            // before the inevitable YummyAnime fallback, so go straight to
            // the known detail card.
            var opened = false, open = function () { if (opened) return; opened = true; card.yani_schedule = episodeLabel(entry) + ', ' + dateTimeLabel(releaseDate) + ' ' + LampaYaniUiUtils.timeZoneCode(releaseDate); deps.openYummyDetail(card, false); setTimeout(function () { opened = false; }, 500); };
            row.on('hover:focus', function (event) { var target = event.currentTarget || event.target; content.find('.yani-schedule__item.focus').removeClass('focus'); row.addClass('focus'); last = target; scroll.update($(target), true); });
            row.on('hover:blur', function () { row.removeClass('focus'); }); row.on('hover:enter click.yaniSchedule', open);
            return row;
        }
        function revealDayChip(chip) {
            var days = content.find('.yani-schedule__days');
            if (!days.length || !chip || !chip.length) return;
            var left = chip[0].offsetLeft - Math.max(0, (days.innerWidth() - chip.outerWidth()) / 2);
            days.scrollLeft(Math.max(0, left));
        }
        function dayChipNodes() {
            return content.find('.yani-schedule__day-chip');
        }
        function dayChipIndex(element) {
            return dayChipNodes().index(element);
        }
        function refreshFocus(element) {
            if (element) last = element;
            if (!last) return null;
            var collection = scroll.render();
            if (Lampa.Controller && Lampa.Controller.collectionSet) Lampa.Controller.collectionSet(collection);
            if (window.Navigator && Navigator.add) Navigator.add(last);
            if (Lampa.Controller && Lampa.Controller.collectionFocus) Lampa.Controller.collectionFocus(last, collection, true);
            if (focusScope && focusScope.remember) focusScope.remember(last);
            scroll.update($(last), true);
            return last;
        }
        function focusSelectedChip() {
            var chip = dayChipNodes().eq(selectedDay);
            if (!chip.length) return false;
            revealDayChip(chip);
            refreshFocus(chip[0]);
            return true;
        }
        function select(index, focusMode) {
            selectedDay = Math.max(0, Math.min(index, dayGroups.length - 1));
            var group = dayGroups[selectedDay];
            if (!group) return;
            var chip = dayChipNodes().removeClass('selected').eq(selectedDay).addClass('selected');
            // The time zone is said once for the day; noon is past the hour
            // when clocks change.
            var noon = new Date(group.day.getFullYear(), group.day.getMonth(), group.day.getDate(), 12);
            content.find('.yani-schedule__selected-title').empty()
                .append($('<span></span>').text(dayLabel(group.day, group.relativeOffset)))
                .append($('<span class="yani-schedule__timezone"></span>').text(t('schedule_time_zone') + ': ' + LampaYaniUiUtils.timeZoneCode(noon)));
            var releases = content.find('.yani-schedule__releases').empty();
            if (!group.releases.length) releases.append($('<div class="yani-schedule__empty"></div>').text(t(scope === 'mine' ? 'schedule_mine_empty' : 'no_releases')));
            else group.releases.forEach(function (entry) { releases.append(createItem(entry)); });
            revealDayChip(chip);
            updateShortcutBadges();
            var collection = scroll.render();
            if (Lampa.Controller && Lampa.Controller.collectionSet) Lampa.Controller.collectionSet(collection);
            if (focusMode === 'releases') {
                if (!focusFirstRelease()) refreshFocus(chip[0]);
            } else if (focusMode === 'chip' || focusMode === true) {
                refreshFocus(chip[0]);
            } else {
                last = chip[0];
            }
        }
        function moveDay(delta) {
            var index = dayChipIndex(last);
            if (index < 0) index = selectedDay;
            var next = index + delta;
            if (next < 0 || next >= dayGroups.length) return false;
            select(next, 'chip');
            return true;
        }
        function scheduleItems(items) {
            var normalized = [];
            (items || []).forEach(function (item) {
                var episodes = item && item.episodes || {};
                [
                    {value: episodes.prev_date, aired: true},
                    {value: episodes.next_date, aired: false}
                ].forEach(function (release) {
                    var releaseDate = timestampDate(release.value);
                    var entry = {item: item, date: releaseDate, aired: release.aired};
                    if (releaseDate && releaseEpisodeNumber(entry) > 0) normalized.push(entry);
                });
            });
            return normalized;
        }
        function visibleItems(items) {
            if (scope !== 'mine' || !mineIds) return items || [];
            return (items || []).filter(function (item) {
                return Boolean(item && mineIds[String(item.anime_id || item.animeId || item.id)]);
            });
        }
        // Reads the lists when "Only mine" is on. A failure shows the whole
        // schedule this time and leaves the saved choice alone.
        function prepareScope(fresh) {
            if (scope !== 'mine') return Promise.resolve();
            return Promise.resolve(loadMine(fresh)).then(function (ids) {
                mineIds = ids || {};
            }).catch(function (error) {
                console.warn('[YummyAnime] Lists for the schedule failed', error);
                scope = 'all';
                if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(t('schedule_mine_error'));
            });
        }
        function setScope(value) {
            if (value === scope) return;
            var request = ++scopeRequest;
            scope = value;
            if (Lampa.Storage && Lampa.Storage.set) Lampa.Storage.set(SCOPE_KEY, value);
            paintScope();
            prepareScope(true).then(function () {
                if (destroyed || request !== scopeRequest) return;
                var day = selectedDay;
                var wasInside = html.is(':visible') && (!last || !document.documentElement.contains(last) || content[0].contains(last));
                content.empty();
                render(currentItems);
                select(day, false);
                var button = content.find('.yani-schedule__scope-button.active')[0];
                if (wasInside && button) refreshFocus(button);
            });
        }
        function paintScope() {
            content.find('.yani-schedule__scope-button').each(function () {
                $(this).toggleClass('active', $(this).attr('data-scope') === scope);
            });
        }
        function createScopeSwitch() {
            var box = $('<div class="yani-schedule__scope"></div>');
            [['all', t('schedule_all')], ['mine', t('schedule_mine')]].forEach(function (option) {
                var button = $('<div class="yani-schedule__scope-button selector"></div>')
                    .attr({'data-scope': option[0], 'data-yani-focus-key': 'scope-' + option[0]})
                    .toggleClass('active', option[0] === scope)
                    .text(option[1]);
                button.on('hover:focus', function () {
                    content.find('.yani-schedule__scope-button.focus, .yani-schedule__day-chip.focus, .yani-schedule__item.focus').removeClass('focus');
                    button.addClass('focus');
                    last = button[0];
                    scroll.update(button, true);
                });
                button.on('hover:blur', function () { button.removeClass('focus'); });
                button.on('hover:enter click.yaniScheduleScope', function () { setScope(option[0]); });
                box.append(button);
            });
            return box;
        }
        function render(items) {
            currentItems = items || [];
            items = visibleItems(currentItems);
            var today = startOfDay(new Date()), currentWeek = startOfWeek(today), rangeStart = new Date(currentWeek.getTime()), releasesByDay = {}, scheduled = scheduleItems(items);
            rangeStart.setDate(rangeStart.getDate() - 7);
            scheduled.forEach(function (entry) {
                var key = startOfDay(entry.date).getTime();
                if (!releasesByDay[key]) releasesByDay[key] = [];
                // Keep the release wrapper here, rather than only the anime.
                // The wrapper carries the concrete date and whether this is a
                // previous or upcoming episode; losing it made the following
                // sort call access `undefined.date` and aborted the page.
                releasesByDay[key].push(entry);
            });
            dayGroups = [];
            for (var offset = 0; offset < 28; offset++) {
                var day = new Date(rangeStart.getTime()); day.setDate(rangeStart.getDate() + offset);
                var releases = releasesByDay[day.getTime()] || [];
                releases.sort(function (a, b) {
                    var first = a && a.date instanceof Date ? a.date.getTime() : 0;
                    var second = b && b.date instanceof Date ? b.date.getTime() : 0;
                    return first - second;
                });
                dayGroups.push({day: day, relativeOffset: Math.round((day.getTime() - today.getTime()) / 86400000), releases: releases});
            }
            var days = $('<div class="yani-schedule__days"></div>');
            dayGroups.forEach(function (group, index) {
                var chip = $('<div class="yani-schedule__day-chip selector"></div>').attr('data-yani-focus-key', 'day-' + index);
                chip.append($('<div class="yani-schedule__day-name"></div>').text(dayLabel(group.day, group.relativeOffset)));
                chip.append($('<div class="yani-schedule__day-count"></div>').text(group.releases.length));
                if (group.relativeOffset === 0) chip.append(shortcutBadge('red'));
                chip.on('hover:focus', function (event) {
                    content.find('.yani-schedule__day-chip.focus').removeClass('focus');
                    chip.addClass('focus');
                    last = event.currentTarget || chip[0];
                    revealDayChip(chip);
                    if (index !== selectedDay) select(index, false);
                });
                chip.on('hover:blur', function () { chip.removeClass('focus'); });
                chip.on('hover:enter click.yaniScheduleDay', function () { select(index, 'releases'); });
                days.append(chip);
            });
            content.append(createScopeSwitch()).append(days).append($('<div class="yani-schedule__selected-title"></div>')).append($('<div class="yani-schedule__releases"></div>'));
            var todayIndex = dayGroups.findIndex(function (group) { return group.relativeOffset === 0; });
            select(todayIndex >= 0 ? todayIndex : 0, false);
        }
        function focusFirstRelease() {
            var first = content.find('.yani-schedule__releases .yani-schedule__item.selector').first();
            if (!first.length) return false;
            refreshFocus(first[0]);
            return true;
        }
        function remoteColor(event) {
            var key = String(event && (event.key || event.code || '') || '').toLowerCase();
            var code = Number(event && (event.keyCode || event.which));
            if (key === 'colorf0red' || key === 'red' || code === 403) return 'red';
            if (key === 'colorf1green' || key === 'green' || code === 404) return 'green';
            if (key === 'colorf2yellow' || key === 'yellow' || code === 405) return 'yellow';
            if (key === 'colorf3blue' || key === 'blue' || code === 406) return 'blue';
            return '';
        }
        function handleRemoteShortcut(event) {
            if (!html.is(':visible') || event.defaultPrevented || $(event.target).closest('input, textarea, select, [contenteditable=true]').length) return;
            if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.own === 'function' && !Lampa.Activity.own(comp)) return;
            var color = remoteColor(event);
            var todayIndex = dayGroups.findIndex(function (group) { return group.relativeOffset === 0; });
            if (!color) return;
            event.preventDefault(); event.stopPropagation();
            if (color === 'red') select(todayIndex >= 0 ? todayIndex : selectedDay, 'releases');
            else if (color === 'green') select(selectedDay - 1, 'releases');
            else if (color === 'yellow') select(selectedDay + 1, 'releases');
            else if (color === 'blue') focusFirstRelease();
        }
        function shortcutBadge(color) {
            return $('<span class="yani-schedule__shortcut-badge" aria-hidden="true"><i class="yani-schedule__shortcut-color yani-schedule__shortcut-color--' + color + '"></i></span>');
        }
        function updateShortcutBadges() {
            var chips = dayChipNodes();
            chips.find('.yani-schedule__shortcut-badge--relative').remove();
            if (selectedDay > 0) chips.eq(selectedDay - 1).append(shortcutBadge('green').addClass('yani-schedule__shortcut-badge--relative'));
            if (selectedDay + 1 < dayGroups.length) chips.eq(selectedDay + 1).append(shortcutBadge('yellow').addClass('yani-schedule__shortcut-badge--relative'));
            var releases = content.find('.yani-schedule__releases .yani-schedule__item');
            releases.find('.yani-schedule__shortcut-badge').remove();
            releases.first().append(shortcutBadge('blue'));
        }
        var state = LampaYaniSectionState.create({t: t});
        html.append(state.root);
        function ensureMounted() {
            if (!html.find('.scroll').length && !html.find('.scroll__body').length) {
                scroll.append(content);
                html.append(scroll.render(true));
            }
            focusScope.bind(html);
            if (!remoteShortcutHandler) {
                remoteShortcutHandler = handleRemoteShortcut;
                document.addEventListener('keydown', remoteShortcutHandler, true);
            }
            if (!cacheUpdateHandler) {
                cacheUpdateHandler = function (event) {
                    var detail = event && event.detail || {};
                    if (destroyed || detail.path !== '/anime/schedule' || !detail.payload) return;
                    if (!html.is(':visible')) {
                        pendingPayload = detail.payload;
                        return;
                    }
                    applyPayload(detail.payload, true);
                };
                document.addEventListener('yani:cache-updated', cacheUpdateHandler);
            }
        }
        function applyPayload(payload, background) {
            var items = LampaYaniApi.normalize(payload);
            if (background && !items.length) return;
            if (background && focusScope && focusScope.remember) focusScope.remember(last);
            content.empty();
            if (!items.length) {
                state.show('empty', {
                    title: t('no_releases'),
                    hint: t('section_state_empty_hint'),
                    onRetry: function () { load(true); }
                });
                last = state.focus(scroll.render()) || last;
                return;
            }
            if (!background && LampaYaniSectionState.fromCache(payload)) {
                state.show('cached', {compact: true, onRetry: function () { load(true); }});
            } else {
                state.clear();
            }
            render(items);
            var fallback = dayChipNodes().filter('.selected').first()[0] || content.find('.selector').first()[0] || last;
            if (background) {
                last = focusScope.restore(fallback, true) || fallback;
            } else {
                last = fallback;
                refreshFocus(last);
            }
        }
        function load(forceRefresh) {
            content.empty();
            state.show('loading', {skeleton: 'rows'});
            ensureMounted();
            last = state.focus(scroll.render()) || last;
            Promise.all([LampaYaniApi.schedule({forceRefresh: forceRefresh === true}), prepareScope(false)]).then(function (result) {
                if (destroyed) return;
                applyPayload(result[0], false);
            }).catch(function (error) {
                console.error('[YummyAnime]', error);
                content.empty();
                state.show('offline', {
                    title: t('schedule_load_error'),
                    onRetry: function () { load(true); }
                });
                last = state.focus(scroll.render()) || last;
            });
        }
        var comp = {
            create: function () {
                this.activity.loader(false);
                load();
                this.activity.toggle();
            },
            start: function () {
                Lampa.Controller.add('content', {
                    toggle: function () {
                        if (pendingPayload) {
                            var payload = pendingPayload;
                            pendingPayload = null;
                            applyPayload(payload, true);
                        }
                        var restored = focusScope.restore(last, false);
                        if (restored) last = restored;
                    },
                    left: function () {
                        var current = $(last);
                        if (current.hasClass('yani-schedule__day-chip')) {
                            if (!moveDay(-1)) Lampa.Controller.toggle('menu');
                            return;
                        }
                        if (Navigator.canmove('left')) Navigator.move('left');
                        else Lampa.Controller.toggle('menu');
                    },
                    right: function () {
                        var current = $(last);
                        if (current.hasClass('yani-schedule__day-chip')) {
                            moveDay(1);
                            return;
                        }
                        Navigator.move('right');
                    },
                    up: function () {
                        var current = $(last);
                        if (current.hasClass('yani-schedule__item')) {
                            var items = content.find('.yani-schedule__releases .yani-schedule__item');
                            if (items.length && items[0] === last) {
                                focusSelectedChip();
                                return;
                            }
                        }
                        // The switch stands at the left, above a row of days
                        // that scrolls sideways: it is reached explicitly.
                        if (current.hasClass('yani-schedule__day-chip')) {
                            var scopeButton = content.find('.yani-schedule__scope-button.active')[0];
                            if (scopeButton) {
                                refreshFocus(scopeButton);
                                return;
                            }
                        }
                        if (Navigator.canmove('up')) Navigator.move('up');
                        else Lampa.Controller.toggle('head');
                    },
                    down: function () {
                        var current = $(last);
                        if (current.hasClass('yani-schedule__scope-button') && focusSelectedChip()) return;
                        if (current.hasClass('yani-schedule__day-chip') && focusFirstRelease()) return;
                        if (Navigator.canmove('down')) Navigator.move('down');
                        else scroll.wheel(300);
                    },
                    back: deps.goBack
                });
                Lampa.Controller.toggle('content');
            },
            render: function (js) { return js ? html[0] : html; },
            destroy: function () {
                destroyed = true;
                if (remoteShortcutHandler) document.removeEventListener('keydown', remoteShortcutHandler, true);
                remoteShortcutHandler = null;
                if (cacheUpdateHandler) document.removeEventListener('yani:cache-updated', cacheUpdateHandler);
                cacheUpdateHandler = null;
                pendingPayload = null;
                focusScope.destroy();
                scroll.destroy();
                html.remove();
            }
        };
        return comp;
    }
    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Schedule = window.LampaYaniSchedule = {create: create};
}(window));
