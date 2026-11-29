(function (window) {
    'use strict';

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (name) { return name; };
        var SOURCE_COLOR_CLASSES = {
            kodik: 'coral',
            vk: 'azure',
            alloha: 'orange',
            cvh: 'violet',
            sibnet: 'emerald',
            aksor: 'gold',
            aniliberty: 'red',
            animevost: 'cyan',
            anidub: 'tangerine',
            amedia: 'magenta',
            sameband: 'indigo',
            animebesst: 'green',
            animeon: 'blue'
        };
        var FALLBACK_COLOR_COUNT = 8;

        function sourceKey(voice) {
            return String(voice && (voice.sourceId || voice.sourceTitle) || 'other');
        }

        function sourceTitle(voice) {
            return String(voice && (voice.sourceTitle || voice.sourceId) || t('player'));
        }

        function sourceColorClass(value) {
            var key = String(value || 'other').toLowerCase();
            if (SOURCE_COLOR_CLASSES[key]) return 'yani-playback-browser__source--' + SOURCE_COLOR_CLASSES[key];
            var hash = 0;
            for (var index = 0; index < key.length; index += 1) hash = ((hash << 5) - hash + key.charCodeAt(index)) | 0;
            return 'yani-playback-browser__source--tone-' + Math.abs(hash % FALLBACK_COLOR_COUNT);
        }

        function voiceKind(voice) {
            if (voice && voice.kind) return voice.kind;
            var utils = window.LampaYaniUiUtils;
            return utils && utils.translationKind ? utils.translationKind(voice && voice.group && voice.group.title) : 'voices';
        }

        function voiceTitle(voice) {
            var title = String(voice && voice.group && voice.group.title || voice && voice.title || '').replace(/^[★▶]\s*/, '');
            var utils = window.LampaYaniUiUtils;
            return utils && utils.translationLabel ? utils.translationLabel(title, voiceKind(voice)) : title;
        }

        // The legacy picker stores every property in one subtitle. The browser
        // has room for two concise rows, so a long host must not hide the
        // useful latest-episode status.
        function voiceMeta(voice) {
            var group = voice && voice.group || {};
            var count = Number(voice && voice.episodeCount || group.episodeCount || group.videos && group.videos.length || 0);
            var primary = [group.quality, group.source].filter(Boolean).join(' · ');
            var secondary = [
                group.latestEpisode ? t('latest_episode') + ': ' + group.latestEpisode : '',
                count ? count + ' ' + t('episodes_short') : '',
                voice && voice.unavailable ? t('source_temporarily_unavailable') : ''
            ].filter(Boolean).join(' · ');
            return {primary: primary, secondary: secondary};
        }

        function latestAvailableEpisode(voices) {
            var Episode = window.LampaYaniEpisode;
            var latest = NaN;
            (voices || []).forEach(function (voice) {
                (voice.episodes || voice.group && voice.group.videos || []).forEach(function (video) {
                    if (!video || video.yani_unavailable) return;
                    var value = Episode && Episode.valueOf ? Episode.valueOf(video) : video.number || video.episode || video.index;
                    var number = Episode && Episode.number ? Episode.number(value) : Number(String(value || '').replace(',', '.'));
                    if (isFinite(number) && (!isFinite(latest) || number > latest)) latest = number;
                });
            });
            return latest;
        }

        function episodeProgress(video, playback) {
            video = video || {};
            var watched = video.watched || {};
            var position = Math.max(0, Number(watched.end_time || watched.time || 0));
            var duration = Math.max(0, Number(video.duration || watched.duration || 0));
            var Episode = window.LampaYaniEpisode;
            var same = playback && Episode && Episode.same && Episode.valueOf
                ? Episode.same(Episode.valueOf(video), playback.number)
                : playback && Number(video.number || video.episode || video.index) === Number(playback.number);
            if (same) {
                position = Math.max(position, Number(playback.time || 0));
                duration = Math.max(duration, Number(playback.duration || 0));
            }
            var percent = duration > 0 ? Math.max(0, Math.min(100, Math.round(position / duration * 100))) : 0;
            var finished = Boolean(watched.completed || watched.finished);
            var utils = window.LampaYaniUiUtils;
            if (!finished && utils && utils.isEpisodeFinished) finished = utils.isEpisodeFinished(position, duration, watched);
            else if (!finished) finished = percent >= 90;
            return {position: position, duration: duration, percent: finished ? 100 : percent, finished: finished};
        }

        function episodeNumber(video) {
            var Episode = window.LampaYaniEpisode;
            return Episode && Episode.valueOf ? Episode.valueOf(video) : video && (video.number || video.episode || video.index) || '?';
        }

        function episodeKey(video) {
            var Episode = window.LampaYaniEpisode;
            var number = episodeNumber(video);
            return String(Episode && Episode.normalize ? Episode.normalize(number) : number);
        }

        function ownFrame(video) {
            var data = video && video.data || {};
            return video && (video.screenshot || video.thumbnail || video.preview) || data.screenshot || data.thumbnail || data.preview || '';
        }

        // Frames any source knows (AniLiberty publishes one per episode), keyed
        // by episode number: a frame of episode 3 suits every dubbing of it.
        function sharedFrames(voices) {
            var frames = {};
            (voices || []).forEach(function (voice) {
                (voice && (voice.episodes || voice.group && voice.group.videos) || []).forEach(function (video) {
                    var frame = ownFrame(video);
                    var key = episodeKey(video);
                    if (frame && !frames[key]) frames[key] = frame;
                });
            });
            return frames;
        }

        // MyAnimeList (Tenrai) first, then the episode's own frame, then one
        // from another source.
        function episodeThumbnail(video, thumbnails, shared) {
            var key = episodeKey(video);
            return thumbnails && thumbnails[key] || ownFrame(video) || shared && shared[key] || '';
        }

        function Component(object) {
            var options = object.playbackBrowser || {};
            var card = options.card || {};
            var voices = Array.isArray(options.voices) ? options.voices : [];
            var html = $('<div class="yani-playback-browser"></div>');
            var scroll = new Lampa.Scroll({mask: true, over: true, step: 240});
            // Without minus() the scroll grows with its content and never moves,
            // so remote focus walks off the bottom of the screen.
            scroll.minus();
            var content = $('<div class="yani-playback-browser__content"></div>');
            var last = null;
            var selectedSource = options.selectedSource || sourceKey(voices[0]);
            var selectedVoice = options.selectedVoice || null;
            var sourceVoices = {};
            var latestEpisode = latestAvailableEpisode(voices);
            var thumbnails = options.episodeThumbnails || {};
            var frames = sharedFrames(voices);
            var thumbnailsLoading = false;

            voices.forEach(function (voice) {
                var key = sourceKey(voice);
                if (!sourceVoices[key]) sourceVoices[key] = [];
                sourceVoices[key].push(voice);
            });

            if (selectedVoice) sourceVoices[sourceKey(selectedVoice)] && (selectedSource = sourceKey(selectedVoice));

            // A source can expose one usable dubbing (or one subtitle track).
            // It should behave as an already selected option: otherwise the
            // source switch clears it and leaves its episodes inaccessible by
            // remote until an invisible extra selection is made.
            function singleAvailableVoice(source) {
                var available = (sourceVoices[source] || []).filter(function (voice) { return !voice.unavailable; });
                var dubs = available.filter(function (voice) { return voiceKind(voice) === 'voices'; });
                var subtitles = available.filter(function (voice) { return voiceKind(voice) === 'subtitles'; });
                if (dubs.length === 1) return dubs[0];
                if (!dubs.length && subtitles.length === 1) return subtitles[0];
                return null;
            }

            if (!selectedVoice) selectedVoice = singleAvailableVoice(selectedSource);

            // The scroll is height-bound (scroll.minus), so Lampa itself brings the
            // focused element into view.
            function keepFocusVisible(element) {
                if (element) scroll.update($(element), true);
            }

            function bindFocus(element) {
                element.on('hover:focus', function (event) {
                    last = event.currentTarget || event.target;
                    $(last).addClass('focus');
                    keepFocusVisible(last);
                });
                element.on('hover:blur', function (event) { $(event.currentTarget || event.target).removeClass('focus'); });
            }

            function loadEpisodeThumbnails() {
                var remote = card.yani_remote_ids || {};
                var malId = remote.myanimelist_id || remote.mal_id || remote.mal || remote.myanimelist || card.mal_id;
                if (thumbnailsLoading || !malId || !window.LampaYaniApi || !window.LampaYaniApi.episodeThumbnails) return;
                thumbnailsLoading = true;
                window.LampaYaniApi.episodeThumbnails(malId).then(function (images) {
                    var focusKey = last && $(last).attr('data-episode-key');
                    thumbnails = images || {};
                    render();
                    if (focusKey) focusLater('[data-episode-key="' + String(focusKey).replace(/"/g, '\\"') + '"]');
                }).catch(function () {}).then(function () { thumbnailsLoading = false; });
            }

            function focusLater(selector) {
                setTimeout(function () {
                    var target = content.find(selector).filter(':visible')[0] || content.find('.selector').filter(':visible')[0];
                    if (!target || !Lampa.Controller) return;
                    last = target;
                    Lampa.Controller.collectionSet(scroll.render());
                    Lampa.Controller.collectionFocus(target, scroll.render());
                    keepFocusVisible(target);
                }, 0);
            }

            function renderSourcePicker() {
                var section = $('<section class="yani-playback-browser__section yani-playback-browser__section--sources"></section>');
                section.append($('<h2></h2>').text(t('player')));
                var list = $('<div class="yani-playback-browser__sources"></div>');
                Object.keys(sourceVoices).forEach(function (key) {
                    var representative = sourceVoices[key][0];
                    var button = $('<div class="yani-playback-browser__source selector"></div>')
                        .addClass(sourceColorClass(key))
                        .toggleClass('active', key === selectedSource)
                        .attr('data-source', key)
                        .append($('<strong></strong>').text(sourceTitle(representative)))
                        .append($('<span></span>').text(String(sourceVoices[key].length)));
                    bindFocus(button);
                    button.on('hover:enter click.yaniPlaybackSource', function () {
                        if (selectedSource === key) {
                            if (!selectedVoice) selectedVoice = singleAvailableVoice(key);
                            return;
                        }
                        selectedSource = key;
                        selectedVoice = singleAvailableVoice(key);
                        render();
                        focusLater('[data-source="' + key.replace(/"/g, '\\"') + '"]');
                    });
                    list.append(button);
                });
                section.append(list);
                return section;
            }

            function renderVoiceSection(kind, title) {
                var available = (sourceVoices[selectedSource] || []).filter(function (voice) { return voiceKind(voice) === kind; });
                if (!available.length) return null;
                var section = $('<section class="yani-playback-browser__section yani-playback-browser__section--translations"></section>');
                section.append($('<h2></h2>').text(title));
                var list = $('<div class="yani-playback-browser__translations"></div>');
                available.forEach(function (voice, index) {
                    var active = selectedVoice === voice;
                    var titleText = voiceTitle(voice) || title;
                    var button = $('<div class="yani-playback-browser__translation selector"></div>')
                        .toggleClass('active', active)
                        .toggleClass('disabled', Boolean(voice.unavailable))
                        .attr('data-voice-index', String(voices.indexOf(voice)));
                    var heading = $('<div class="yani-playback-browser__translation-heading"></div>');
                    if (window.LampaYaniTranslationBadges) {
                        var badge = window.LampaYaniTranslationBadges.create(titleText, kind);
                        if (badge) heading.append(badge);
                    }
                    heading.append($('<strong></strong>').text(titleText));
                    button.append(heading);
                    var meta = voiceMeta(voice);
                    // Keep a non-browser caller usable even if it did not pass
                    // the normalized group fields.
                    if (!meta.primary && !meta.secondary && voice.subtitle) meta.primary = voice.subtitle;
                    if (meta.primary) button.append($('<span class="yani-playback-browser__translation-meta yani-playback-browser__translation-meta--primary"></span>').text(meta.primary));
                    if (meta.secondary) button.append($('<span class="yani-playback-browser__translation-meta yani-playback-browser__translation-meta--secondary"></span>').text(meta.secondary));
                    bindFocus(button);
                    button.on('hover:enter click.yaniPlaybackVoice', function () {
                        if (voice.unavailable) {
                            if (options.onUnavailable) options.onUnavailable();
                            return;
                        }
                        selectedVoice = voice;
                        if (options.onVoice) options.onVoice(voice);
                        render();
                        focusLater('.yani-playback-browser__episode--resume, .yani-playback-browser__episode');
                    });
                    list.append(button);
                });
                section.append(list);
                return section;
            }

            function renderEpisodes() {
                var section = $('<section class="yani-playback-browser__section yani-playback-browser__section--episodes"></section>');
                section.append($('<h2></h2>').text(t('choose_episode')));
                if (!selectedVoice) {
                    section.append($('<div class="yani-playback-browser__hint"></div>').text(t('choose_voice')));
                    return section;
                }
                var list = $('<div class="yani-playback-browser__episodes"></div>');
                var playback = options.playback || null;
                var episodes = selectedVoice.episodes || selectedVoice.group && selectedVoice.group.videos || [];
                var multipleEpisodes = episodes.length > 1;
                episodes.forEach(function (video) {
                    var progress = episodeProgress(video, playback);
                    var Episode = window.LampaYaniEpisode;
                    var number = episodeNumber(video);
                    var isResume = playback && Episode && Episode.same ? Episode.same(number, playback.number) : false;
                    var item = $('<div class="yani-playback-browser__episode selector"></div>')
                        .toggleClass('disabled', Boolean(video.yani_unavailable))
                        .toggleClass('watched', progress.finished)
                        .toggleClass('yani-playback-browser__episode--series', multipleEpisodes)
                        .toggleClass('yani-playback-browser__episode--resume', Boolean(isResume))
                        .attr('data-episode-key', Episode && Episode.key ? Episode.key(number) : String(number));
                    var preview = episodeThumbnail(video, thumbnails, frames);
                    if (preview) {
                        item.addClass('yani-playback-browser__episode--preview');
                        (function (previewItem) {
                            previewItem.append($('<img class="yani-playback-browser__episode-preview" alt="" loading="lazy">').attr('src', preview).on('error', function () {
                                $(this).remove();
                                previewItem.removeClass('yani-playback-browser__episode--preview');
                            }));
                        }(item));
                    }
                    item.append($('<div class="yani-playback-browser__episode-number"></div>').text(String(number)));
                    var title = String(video.yani_episode_title || '').trim();
                    if (title) item.append($('<div class="yani-playback-browser__episode-title"></div>').text(title));
                    var status = video.yani_unavailable ? t('source_temporarily_unavailable') : progress.finished ? t('title_watched') : progress.percent > 0 ? progress.percent + '%' : '';
                    if (status) item.append($('<div class="yani-playback-browser__episode-status"></div>').text(status));
                    item.append($('<div class="yani-playback-browser__episode-progress"><i></i></div>').find('i').css('width', progress.percent + '%').end());
                    bindFocus(item);
                    item.on('hover:enter click.yaniPlaybackEpisode', function () {
                        if (video.yani_unavailable) {
                            if (options.onUnavailable) options.onUnavailable();
                            return;
                        }
                        if (options.onEpisode) options.onEpisode(selectedVoice, video, {
                            element: item[0],
                            collection: scroll.render(),
                            latestEpisode: latestEpisode
                        });
                    });
                    list.append(item);
                });
                section.append(list);
                return section;
            }

            function render() {
                content.empty();
                var hero = $('<header class="yani-playback-browser__hero"></header>');
                var heroCopy = $('<div class="yani-playback-browser__hero-copy"></div>');
                heroCopy.append($('<div class="yani-playback-browser__eyebrow"></div>').text('YummyAnime'));
                heroCopy.append($('<h1></h1>').text(card.title || card.name || object.title || 'YummyAnime'));
                var titleButton = $('<div class="yani-playback-browser__title-button selector"></div>').text(t('back_to_title'));
                bindFocus(titleButton);
                titleButton.on('hover:enter click.yaniPlaybackTitle', leaveToTitle);
                hero.append(heroCopy, titleButton);
                content.append(hero);
                content.append(renderSourcePicker());
                var voicesSection = renderVoiceSection('voices', t('voice_teams'));
                var subtitlesSection = renderVoiceSection('subtitles', t('subtitle_teams'));
                if (voicesSection) content.append(voicesSection);
                if (subtitlesSection) content.append(subtitlesSection);
                content.append(renderEpisodes());
            }

            function leaveToTitle() {
                if (options.onBack) options.onBack();
                if (Lampa.Activity && Lampa.Activity.backward) Lampa.Activity.backward();
            }

            this.create = function () {
                render();
                scroll.append(content);
                html.append(scroll.render());
                this.activity.toggle();
                loadEpisodeThumbnails();
            };

            this.start = function () {
                Lampa.Controller.add('content', {
                    toggle: function () {
                        Lampa.Controller.collectionSet(scroll.render());
                        Lampa.Controller.collectionFocus(last || content.find('.yani-playback-browser__source.active')[0] || content.find('.selector')[0] || false, scroll.render());
                    },
                    left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('menu'); },
                    right: function () { Navigator.move('right'); },
                    up: function () { if (Navigator.canmove('up')) Navigator.move('up'); else Lampa.Controller.toggle('head'); },
                    down: function () { if (Navigator.canmove('down')) Navigator.move('down'); },
                    back: leaveToTitle
                });
                Lampa.Controller.toggle('content');
            };

            this.render = function (js) { return js ? html[0] : html; };
            this.destroy = function () { scroll.destroy(); html.remove(); };
        }

        function open(options) {
            if (!window.Lampa || !Lampa.Activity || !Lampa.Activity.push || !Lampa.Component) return false;
            Lampa.Activity.push({
                url: 'yani/playback/' + encodeURIComponent(options.card && options.card.yani_id || Date.now()),
                title: options.card && (options.card.title || options.card.name) || 'YummyAnime',
                component: 'yani_playback_browser',
                playbackBrowser: options
            });
            return true;
        }

        return {Component: Component, open: open, episodeProgress: episodeProgress, latestAvailableEpisode: latestAvailableEpisode, episodeThumbnail: episodeThumbnail, sourceColorClass: sourceColorClass};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.PlaybackBrowser = window.LampaYaniPlaybackBrowser = {create: create};
}(window));
