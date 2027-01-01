(function (window) {
    'use strict';

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (name) { return name; };
        var getPlayback = deps.getPlayback || function () { return null; };
        // Filler and recap marks: {<episode number>: {filler, recap}}.
        var episodeFlags = deps.episodeFlags || function () { return Promise.resolve({}); };
        // Longer lists are shown one range of episodes at a time.
        var EPISODE_RANGE_THRESHOLD = 48;
        var SOURCE_COLOR_CLASSES = {
            kodik: 'lime',
            vk: 'azure',
            alloha: 'orange',
            cvh: 'violet',
            sibnet: 'emerald',
            aksor: 'gold',
            aniliberty: 'red',
            animevost: 'cyan',
            yummyplayer: 'coral',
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

        // The same marks as on the title page: a speaker for dubbings, a
        // screen with lines for subtitles.
        var KIND_ICONS = {
            voices: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9H5l-3 3 3 3h4l5 4V5L9 9Zm8.5.2a4 4 0 0 1 0 5.6M20 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
            subtitles: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3V5Zm3 8h4M14 13h4M6 16h7"/></svg>'
        };

        // "Freedub (Дубляж)" → name and a tag drawn apart from it.
        function splitDubTag(title) {
            var tag = t('dubbing_tag');
            var suffix = ' (' + tag + ')';
            if (tag && tag !== 'dubbing_tag' && title.length > suffix.length && title.slice(-suffix.length) === suffix) {
                return {name: title.slice(0, -suffix.length), tag: tag};
            }
            var match = title.match(/^(.+) \((Dub|Dubbing|Дубляж)\)$/i);
            return match ? {name: match[1], tag: match[2]} : {name: title, tag: ''};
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

        // Progress of one episode from every place that knows it: the video's
        // own `watched` (YummyAnime account), the title's local history (the
        // last position plus the finished and half-watched marks of every
        // episode, whatever dubbing it was watched in) and Lampa's timeline of
        // the internal player (`timeline`: {time, duration, percent}).
        function episodeProgress(video, playback, timeline) {
            video = video || {};
            var watched = video.watched || {};
            var position = Math.max(0, Number(watched.end_time || watched.time || 0));
            var duration = Math.max(0, Number(video.duration || watched.duration || 0));
            var Episode = window.LampaYaniEpisode;
            var value = Episode && Episode.valueOf ? Episode.valueOf(video) : video.number || video.episode || video.index;
            var same = playback && Episode && Episode.same
                ? Episode.same(value, playback.number)
                : playback && Number(value) === Number(playback.number);
            if (same) {
                position = Math.max(position, Number(playback.time || 0));
                duration = Math.max(duration, Number(playback.duration || 0));
            }
            var percent = duration > 0 ? Math.max(0, Math.min(100, Math.round(position / duration * 100))) : 0;
            if (timeline && Number(timeline.percent) > percent) {
                percent = Math.min(100, Math.round(Number(timeline.percent)));
                position = Math.max(position, Number(timeline.time || 0));
                duration = Math.max(duration, Number(timeline.duration || 0));
            }
            var finished = Boolean(watched.completed || watched.finished);
            var utils = window.LampaYaniUiUtils;
            if (!finished && utils && utils.isEpisodeFinished) finished = utils.isEpisodeFinished(position, duration, watched);
            else if (!finished) finished = percent >= 90;
            var key = Episode && Episode.key ? Episode.key(value) : String(value);
            if (!finished && playback && playback.finished_episodes && playback.finished_episodes[key]) finished = true;
            if (!finished && playback && playback.half_watched_episodes && playback.half_watched_episodes[key]) percent = Math.max(percent, 50);
            // Nothing is known about an episode before the one the viewer has
            // reached (watched elsewhere, or before progress was recorded):
            // the viewer went past it, so it counts as watched.
            if (!finished && percent === 0 && playback) {
                var toNumber = function (item) {
                    return Episode && Episode.number ? Episode.number(item) : Number(String(item === undefined || item === null ? '' : item).replace(',', '.'));
                };
                var reached = Math.max(toNumber(playback.number) || 0, Number(playback.max_episode) || 0);
                var own = toNumber(value);
                var cleared = playback.cleared_episodes && playback.cleared_episodes[key];
                if (!cleared && isFinite(own) && own > 0 && own < reached) finished = true;
            }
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

        // The title's own picture: a wide backdrop when the card has one,
        // otherwise its full-size poster.
        function titleBanner(card) {
            card = card || {};
            var backdrop = card.yani_backdrop || card.background_image || card.backdrop || '';
            if (!backdrop && card.backdrop_path) {
                var path = String(card.backdrop_path);
                if (/^https?:/.test(path)) backdrop = path;
                else if (window.Lampa && Lampa.Api && typeof Lampa.Api.img === 'function') {
                    try { backdrop = Lampa.Api.img(path, 'w780') || ''; } catch (error) { backdrop = ''; }
                }
            }
            return String(backdrop || card.yani_poster_full || card.poster || card.img || '');
        }

        // MyAnimeList (Tenrai) first, then the episode's own frame, then one
        // from another source, and the title's banner when no frame is known.
        function episodeThumbnail(video, thumbnails, shared, banner) {
            var key = episodeKey(video);
            return thumbnails && thumbnails[key] || ownFrame(video) || shared && shared[key] || banner || '';
        }

        function playbackDensity() {
            var storage = window.Lampa && Lampa.Storage;
            var value = storage && storage.get ? String(storage.get('yani_playback_density', 'comfortable')) : 'comfortable';
            return value === 'compact' ? 'compact' : 'comfortable';
        }

        function rangeSize(count) {
            return count > 600 ? 100 : count > 240 ? 50 : 24;
        }

        function toEpisodeNumber(value) {
            var Episode = window.LampaYaniEpisode;
            return Episode && Episode.number ? Episode.number(value) : Number(String(value === undefined || value === null ? '' : value).replace(',', '.'));
        }

        // Where an episode stands in the count: a joined one ("221-222") by
        // its first number, NaN without a number.
        function episodePosition(video) {
            var joined = /^\s*(\d+)\s*[-–+]\s*\d+\s*$/.exec(String(episodeNumber(video)));
            return joined ? Number(joined[1]) : toEpisodeNumber(episodeNumber(video));
        }

        // The episode with this number: its own entry first, then a joined one
        // ("221-222") that covers the number.
        function findEpisode(episodes, entered) {
            var wanted = toEpisodeNumber(entered);
            if (!isFinite(wanted)) return null;
            return episodes.filter(function (video) { return toEpisodeNumber(episodeNumber(video)) === wanted; })[0] ||
                episodes.filter(function (video) {
                    var joined = /^\s*(\d+)\s*[-–+]\s*(\d+)\s*$/.exec(String(episodeNumber(video)));
                    return joined && wanted >= Number(joined[1]) && wanted <= Number(joined[2]);
                })[0] || null;
        }

        // Ranges of a long episode list: {items, from, to}, from/to are the
        // episode numbers to show. Cut by number, not by place in the list, so
        // the borders stay the same when a dubbing lacks some episodes or has
        // joined ones. Empty for a short list.
        function episodeRanges(episodes) {
            episodes = episodes || [];
            if (episodes.length <= EPISODE_RANGE_THRESHOLD) return [];
            var positions = episodes.map(episodePosition);
            var numbers = positions.filter(isFinite);
            if (!numbers.length) return [];
            var lowest = Math.min.apply(null, numbers);
            var highest = Math.max.apply(null, numbers);
            var size = rangeSize(Math.max(episodes.length, highest - lowest + 1));
            var blocks = {};
            episodes.forEach(function (video, index) {
                var position = isFinite(positions[index]) ? positions[index] : highest;
                var block = Math.max(0, Math.floor((position - 1) / size));
                (blocks[block] = blocks[block] || []).push({video: video, index: index, position: position});
            });
            var ranges = Object.keys(blocks).map(Number).sort(function (a, b) { return a - b; }).map(function (block) {
                var items = blocks[block].sort(function (a, b) { return a.position - b.position || a.index - b.index; })
                    .map(function (entry) { return entry.video; });
                // Joined and unnumbered episodes do not name a range.
                var named = items.filter(function (video) { return isFinite(toEpisodeNumber(episodeNumber(video))); });
                if (!named.length) named = items;
                return {items: items, from: episodeNumber(named[0]), to: episodeNumber(named[named.length - 1])};
            });
            return ranges.length > 1 ? ranges : [];
        }

        // The range with this episode. A dubbing that lacks the episode opens on
        // the range where it would be; without a number, on the first one.
        function rangeIndexOf(ranges, number) {
            if (number === undefined || number === null || number === '') return 0;
            var wanted = toEpisodeNumber(number);
            if (!isFinite(wanted)) return 0;
            var found = 0;
            ranges.forEach(function (range, index) {
                var first = toEpisodeNumber(range.from);
                if (isFinite(first) && first <= wanted) found = index;
            });
            return found;
        }

        function flagLabel(flags, video) {
            var mark = flags && flags[episodeKey(video)];
            if (!mark) return '';
            return [mark.filler ? t('episode_filler') : '', mark.recap ? t('episode_recap') : ''].filter(Boolean).join(' · ');
        }

        function voiceVideos(voice) {
            return voice && (voice.episodes || voice.group && voice.group.videos) || [];
        }

        function teamKey(voice) {
            var name = splitDubTag(voiceTitle(voice)).name;
            var badges = window.LampaYaniTranslationBadges;
            if (!badges) return String(name || '').toLowerCase();
            var id = badges.resolve(name, voiceKind(voice)).id;
            return id === 'other' || id === 'generic' ? badges.normalize(name) : id;
        }

        // The voices that have this episode: the chosen team first, then the
        // same kind of translation.
        function voicesWith(voices, selected, number) {
            var team = teamKey(selected);
            function rank(voice) {
                return (teamKey(voice) === team ? 0 : 2) + (voiceKind(voice) === voiceKind(selected) ? 0 : 1);
            }
            return (voices || []).filter(function (voice) {
                return voice !== selected && !voice.unavailable && voiceVideos(voice).some(function (video) {
                    return !video.yani_unavailable && toEpisodeNumber(episodeNumber(video)) === number;
                });
            }).map(function (voice, index) { return {voice: voice, rank: rank(voice), index: index}; })
                .sort(function (a, b) { return a.rank - b.rank || a.index - b.index; })
                .map(function (entry) { return entry.voice; });
        }

        // Numbers the chosen dubbing skips between its first and last episode
        // while another dubbing or source has them.
        function missingEpisodes(voices, selected) {
            var own = {};
            var numbers = voiceVideos(selected).map(function (video) { return toEpisodeNumber(episodeNumber(video)); })
                .filter(function (number) { return isFinite(number); });
            if (numbers.length < 2) return [];
            numbers.forEach(function (number) { own[number] = true; });
            var from = Math.min.apply(Math, numbers);
            var to = Math.max.apply(Math, numbers);
            var found = {};
            (voices || []).forEach(function (voice) {
                if (voice === selected || voice.unavailable) return;
                voiceVideos(voice).forEach(function (video) {
                    var number = toEpisodeNumber(episodeNumber(video));
                    if (!video.yani_unavailable && number % 1 === 0 && number > from && number < to && !own[number]) found[number] = true;
                });
            });
            return Object.keys(found).map(Number).sort(function (a, b) { return a - b; });
        }

        function Component(object) {
            var options = object.playbackBrowser || {};
            var card = options.card || {};
            var voices = Array.isArray(options.voices) ? options.voices : [];
            var html = $('<div class="yani-playback-browser"></div>').toggleClass('yani-playback-browser--compact', playbackDensity() === 'compact');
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
            var banner = titleBanner(card);
            var thumbnailsLoading = false;
            // Presses of the remote: a deferred focus must not undo one.
            var moves = 0;
            var flags = {};
            // The range on screen; -1 = the one with the resume episode.
            var rangeIndex = -1;
            var shownResume = '';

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

            // How far the scroll body is moved now. Lampa sets the transform at
            // once and animates it, so this is already the target position.
            function scrollOffset(body) {
                var match = /translate3d\(\s*[-\d.]+px,\s*(-?[\d.]+)px/.exec(body.style.transform || body.style.webkitTransform || '');
                return match ? Math.max(0, -Number(match[1])) : 0;
            }

            // Scroll only as far as the focused element needs to be seen with
            // some room around it. Centring every element (scroll.update with
            // tocenter) shifted the whole page on each press of the remote.
            // Element and body move together, so their distance is right even
            // while the previous scroll is still animating.
            function keepFocusVisible(element) {
                if (!element) return;
                var viewport = scroll.render()[0];
                var body = viewport && viewport.querySelector('.scroll__body');
                if (!body || !element.getBoundingClientRect || !viewport.offsetHeight) {
                    scroll.update($(element), true);
                    return;
                }
                var height = viewport.offsetHeight;
                var top = element.getBoundingClientRect().top - body.getBoundingClientRect().top;
                var bottom = top + element.offsetHeight;
                var current = scrollOffset(body);
                var margin = Math.min(height * 0.25, element.offsetHeight + 32);
                var next = current;
                // Near the top the whole header stays in view.
                if (bottom + margin <= height) next = 0;
                else if (top - margin < current) next = top - margin;
                else if (bottom + margin > current + height) next = bottom + margin - height;
                next = Math.max(0, Math.round(next));
                if (Math.abs(next - current) > 1) scroll.wheel(next - current);
            }

            function bindFocus(element) {
                element.on('hover:focus', function (event) {
                    last = event.currentTarget || event.target;
                    $(last).addClass('focus');
                    keepFocusVisible(last);
                });
                element.on('hover:blur', function (event) { $(event.currentTarget || event.target).removeClass('focus'); });
            }

            // Light mode shows no episode previews and asks nobody for them.
            function previewsAllowed() {
                return !(window.LampaYaniUiUtils && LampaYaniUiUtils.lightMode && LampaYaniUiUtils.lightMode());
            }

            function loadEpisodeThumbnails() {
                if (!previewsAllowed()) return;
                var remote = card.yani_remote_ids || {};
                var malId = remote.myanimelist_id || remote.mal_id || remote.mal || remote.myanimelist || card.mal_id;
                if (thumbnailsLoading || !malId || !window.LampaYaniApi || !window.LampaYaniApi.episodeThumbnails) return;
                thumbnailsLoading = true;
                window.LampaYaniApi.episodeThumbnails(malId).then(function (images) {
                    thumbnails = images || {};
                    // Frames are added to the cards in place: rebuilding the
                    // page here took the focus away from wherever it was.
                    content.find('.yani-playback-browser__episode:not(.yani-playback-browser__episode--missing)').each(function () {
                        var item = $(this);
                        var preview = episodeThumbnail(item.data('yaniVideo'), thumbnails, frames, banner);
                        var image = item.find('.yani-playback-browser__episode-preview');
                        if (!preview || image.attr('src') === preview) return;
                        image.remove();
                        addPreview(item, preview);
                    });
                }).catch(function () {}).then(function () { thumbnailsLoading = false; });
            }

            // Kodik frames for episodes that have no frame of their own. One
            // Kodik page per episode number is read (a frame suits every
            // dubbing of it), nearest to the resume episode first, a couple at
            // a time and no more than KODIK_FRAME_LIMIT per visit.
            var KODIK_FRAME_LIMIT = 60;
            var kodikRequested = {};
            var kodikQueue = [];
            var kodikRunning = 0;
            var kodikStarted = 0;

            function kodikPages() {
                var pages = {};
                var Kodik = window.LampaYaniKodikFrames;
                voices.forEach(function (voice) {
                    (voice && (voice.episodes || voice.group && voice.group.videos) || []).forEach(function (video) {
                        var key = episodeKey(video);
                        if (!pages[key] && Kodik.videoPage(video)) pages[key] = video;
                    });
                });
                return pages;
            }

            function showSharedFrame(key) {
                content.find('.yani-playback-browser__episode[data-episode-key="' + key + '"]').each(function () {
                    var item = $(this);
                    var preview = episodeThumbnail(item.data('yaniVideo'), thumbnails, frames, banner);
                    var image = item.find('.yani-playback-browser__episode-preview');
                    if (!preview || image.attr('src') === preview) return;
                    image.remove();
                    addPreview(item, preview);
                });
            }

            function nextKodikFrame() {
                while (kodikRunning < 2 && kodikQueue.length && kodikStarted < KODIK_FRAME_LIMIT) {
                    var job = kodikQueue.shift();
                    if (frames[job.key]) continue;
                    kodikRunning += 1;
                    kodikStarted += 1;
                    (function (job) {
                        window.LampaYaniKodikFrames.frame(job.video).then(function (frame) {
                            if (frame && !frames[job.key]) {
                                frames[job.key] = frame;
                                showSharedFrame(job.key);
                            }
                        }).then(function () {
                            kodikRunning -= 1;
                            nextKodikFrame();
                        });
                    }(job));
                }
            }

            function loadKodikFrames() {
                var Kodik = window.LampaYaniKodikFrames;
                if (!Kodik || !Kodik.available() || !previewsAllowed()) return;
                var pages = kodikPages();
                var items = content.find('.yani-playback-browser__episode:not(.yani-playback-browser__episode--missing)').toArray();
                var resume = Math.max(0, items.findIndex ? items.findIndex(function (node) { return $(node).hasClass('yani-playback-browser__episode--resume'); }) : 0);
                items.map(function (node, index) { return {node: node, distance: Math.abs(index - resume)}; })
                    .sort(function (a, b) { return a.distance - b.distance; })
                    .forEach(function (entry) {
                        var item = $(entry.node);
                        var video = item.data('yaniVideo');
                        var key = episodeKey(video);
                        if (kodikRequested[key] || frames[key] || thumbnails[key] || ownFrame(video) || !pages[key]) return;
                        kodikRequested[key] = true;
                        kodikQueue.push({key: key, video: pages[key]});
                    });
                nextKodikFrame();
            }

            function addPreview(item, preview) {
                if (!previewsAllowed()) return;
                item.addClass('yani-playback-browser__episode--preview');
                var image = $('<img class="yani-playback-browser__episode-preview" alt="" loading="lazy">');
                image.toggleClass('yani-playback-browser__episode-preview--banner', Boolean(banner) && preview === banner);
                item.prepend(image.attr('src', preview).on('error', function () {
                    // A broken frame falls back to the title's banner once.
                    if (banner && $(this).attr('src') !== banner) {
                        $(this).addClass('yani-playback-browser__episode-preview--banner').attr('src', banner);
                        return;
                    }
                    $(this).remove();
                    item.removeClass('yani-playback-browser__episode--preview');
                }));
            }

            // The marks arrive after the page is drawn and are added in place.
            function paintFlag(item, video) {
                var label = flagLabel(flags, video);
                item.find('.yani-playback-browser__episode-flag').remove();
                if (label) item.append($('<div class="yani-playback-browser__episode-flag"></div>').text(label));
            }

            function loadEpisodeFlags() {
                Promise.resolve(episodeFlags(card)).then(function (marks) {
                    flags = marks || {};
                    content.find('.yani-playback-browser__episode:not(.yani-playback-browser__episode--missing)').each(function () {
                        var item = $(this);
                        paintFlag(item, item.data('yaniVideo'));
                    });
                }).catch(function () {});
            }

            function history() {
                return getPlayback(card.yani_id) || options.playback || null;
            }

            // The internal player keeps each episode's position in Lampa's
            // timeline under the hash ui-playback-launch gives it.
            function timelineOf(video) {
                if (!card.yani_id || !window.Lampa || !Lampa.Timeline || !Lampa.Timeline.view) return null;
                var number = video && (video.number || video.index);
                if (!number) return null;
                try { return Lampa.Timeline.view('yani_' + card.yani_id + '_' + number) || null; } catch (error) { return null; }
            }

            // The resume point: the saved history may be newer than what the
            // caller passed when the page was opened.
            function resumePoint() {
                var saved = history();
                var passed = options.playback || null;
                if (!saved) return passed;
                if (!passed) return saved;
                return Number(saved.updated_at || 0) >= Number(passed.updated_at || 0) ? saved : passed;
            }

            function paintProgress(item, video) {
                var progress = episodeProgress(video, Object.assign({}, history() || {}, resumePoint() || {}), timelineOf(video));
                item.toggleClass('watched', progress.finished);
                var status = video.yani_unavailable ? t('source_temporarily_unavailable') : progress.finished ? t('title_watched') : progress.percent > 0 ? progress.percent + '%' : '';
                if (!video.yani_unavailable && !progress.finished && progress.position > 0 &&
                    isFinite(progress.duration) && progress.duration > progress.position) {
                    status = t('episode_time_remaining').replace('{minutes}',
                        String(Math.ceil((progress.duration - progress.position) / 60)));
                }
                var label = item.find('.yani-playback-browser__episode-status');
                if (status && !label.length) label = $('<div class="yani-playback-browser__episode-status"></div>').appendTo(item);
                if (status) label.text(status);
                else label.remove();
                item.find('.yani-playback-browser__episode-progress i').css('width', progress.percent + '%');
            }

            // After playback the page is shown again: show what was watched.
            function refreshProgress() {
                content.find('.yani-playback-browser__summary').text(progressSummary());
                content.find('.yani-playback-browser__episode:not(.yani-playback-browser__episode--missing)').each(function () {
                    var item = $(this);
                    var video = item.data('yaniVideo');
                    if (video) paintProgress(item, video);
                });
            }

            function resumeKey() {
                var point = resumePoint();
                var Episode = window.LampaYaniEpisode;
                if (!point || point.number === undefined || point.number === null || point.number === '') return '';
                return Episode && Episode.key ? Episode.key(point.number) : String(point.number);
            }

            // Where the remote starts: the episode last watched in the restored
            // dubbing, else the chosen dubbing, else the chosen source.
            function initialTarget() {
                var key = resumeKey();
                var episode = key && content.find('.yani-playback-browser__episode[data-episode-key="' + String(key).replace(/"/g, '\\"') + '"]')[0];
                return episode ||
                    content.find('.yani-playback-browser__translation.active')[0] ||
                    content.find('.yani-playback-browser__source.active')[0] ||
                    content.find('.selector')[0] || false;
            }

            function focusLater(selector) {
                setTimeout(function () {
                    // Selectors are tried in the order given, not in page order.
                    var target = null;
                    String(selector).split(/\s*,\s*/).some(function (part) {
                        target = content.find(part).filter(':visible')[0] || null;
                        return Boolean(target);
                    });
                    target = target || content.find('.selector').filter(':visible')[0];
                    if (!target || !Lampa.Controller) return;
                    last = target;
                    Lampa.Controller.collectionSet(scroll.render());
                    Lampa.Controller.collectionFocus(target, scroll.render());
                    keepFocusVisible(target);
                }, 0);
            }

            // Lampa gives the scroll its height in Layer.update. Its own call on
            // the first toggle comes before this page is in the document, and a
            // scroll without a height grows with the content and never moves.
            function updateLayer() {
                if (window.Lampa && Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(html);
            }

            function focusElement(target) {
                if (!target) return;
                last = target;
                Lampa.Controller.collectionFocus(target, scroll.render());
                keepFocusVisible(target);
            }

            // What lies above an element when the space right above it is empty:
            // the ranges or the dubbing for an episode, the source for a dubbing.
            function sectionAbove(element) {
                var item = $(element);
                function chosen(name) {
                    return content.find('.yani-playback-browser__' + name + '.active')[0] || content.find('.yani-playback-browser__' + name)[0];
                }
                if (item.hasClass('yani-playback-browser__episode')) return chosen('range') || chosen('translation') || chosen('source');
                if (item.hasClass('yani-playback-browser__range')) return chosen('translation') || chosen('source');
                if (item.hasClass('yani-playback-browser__translation')) return chosen('source');
                return null;
            }

            // Left at the start of an episode row goes to the last episode of
            // the row above, right at its end to the first of the row below.
            // Inside a row Lampa's navigator moves as before.
            function wrapEpisode(direction) {
                var item = $(last);
                if (!last || !content[0].contains(last) || !item.hasClass('yani-playback-browser__episode')) return false;
                var neighbour = (direction > 0 ? item.nextAll('.yani-playback-browser__episode') : item.prevAll('.yani-playback-browser__episode'))[0];
                if (!neighbour || neighbour.offsetTop === last.offsetTop) return false;
                focusElement(neighbour);
                return true;
            }

            // True for an episode in the top row of the episode grid.
            function firstEpisodeRow(element) {
                var item = $(element);
                if (!element || !content[0].contains(element) || !item.hasClass('yani-playback-browser__episode')) return false;
                var first = content.find('.yani-playback-browser__episode')[0];
                return !!first && first.offsetTop === element.offsetTop;
            }

            function focusWhenShown(target, attempt, startMoves) {
                if (startMoves === undefined) startMoves = moves;
                setTimeout(function () {
                    if (!content[0].contains(target)) return;
                    var enabled = Lampa.Controller.enabled && Lampa.Controller.enabled();
                    if (enabled && enabled.name !== 'content') return;
                    var viewport = scroll.render()[0];
                    updateLayer();
                    if (target.offsetParent === null || !viewport || !viewport.offsetHeight) {
                        if (attempt < 20) focusWhenShown(target, attempt + 1, startMoves);
                        return;
                    }
                    // The remote already moved on: leave its focus alone.
                    if (moves !== startMoves) return;
                    if (!$(target).hasClass('focus')) Lampa.Controller.collectionFocus(target, scroll.render());
                    last = target;
                    keepFocusVisible(target);
                }, attempt ? 100 : 50);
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
                        // YummyPlayer is still being finished by its authors.
                        if (/yummyplayer/i.test(key) && window.Lampa && Lampa.Noty) Lampa.Noty.show(t('yummyplayer_beta_notice'));
                        rangeIndex = -1;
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
                section.append($('<h2 class="yani-playback-browser__kind-title"></h2>').append(KIND_ICONS[kind] || '').append($('<span></span>').text(title)));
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
                    var named = splitDubTag(titleText);
                    heading.append($('<strong></strong>').text(named.name));
                    if (named.tag) heading.append($('<span class="yani-playback-browser__dub-tag"></span>').text(named.tag));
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
                        rangeIndex = -1;
                        if (options.onVoice) options.onVoice(voice);
                        render();
                        focusLater('.yani-playback-browser__episode--resume, .yani-playback-browser__episode:not(.watched):not(.yani-playback-browser__episode--missing), .yani-playback-browser__episode');
                    });
                    list.append(button);
                });
                section.append(list);
                return section;
            }

            function voiceEpisodes() {
                return selectedVoice && (selectedVoice.episodes || selectedVoice.group && selectedVoice.group.videos) || [];
            }

            function withGaps(episodes) {
                var list = episodes.slice();
                if (!selectedVoice) return list;
                missingEpisodes(voices, selectedVoice).forEach(function (number) {
                    var index = 0;
                    while (index < list.length && !(toEpisodeNumber(episodeNumber(list[index])) > number)) index += 1;
                    list.splice(index, 0, {number: number, yani_missing: true});
                });
                return list;
            }

            function episodeKeyOf(video) {
                var Episode = window.LampaYaniEpisode;
                var number = episodeNumber(video);
                return Episode && Episode.key ? Episode.key(number) : String(number);
            }

            // "All" or "unwatched", one choice for every title.
            function episodeFilter() {
                var storage = window.Lampa && Lampa.Storage;
                return storage && storage.get && storage.get('yani_playback_filter', 'all') === 'unwatched' ? 'unwatched' : 'all';
            }

            function episodeFinished(video) {
                return episodeProgress(video, Object.assign({}, history() || {}, resumePoint() || {}), timelineOf(video)).finished;
            }

            // The episodes shown: with the filter on, the watched ones are left out.
            function shownEpisodes() {
                var episodes = withGaps(voiceEpisodes());
                return episodeFilter() === 'unwatched' ? episodes.filter(function (video) { return !episodeFinished(video); }) : episodes;
            }

            function chooseFilter(value) {
                if (episodeFilter() === value) return;
                var storage = window.Lampa && Lampa.Storage;
                if (storage && storage.set) storage.set('yani_playback_filter', value);
                rangeIndex = -1;
                content.find('.yani-playback-browser__section--episodes').replaceWith(renderEpisodes());
                loadKodikFrames();
                focusLater('.yani-playback-browser__filter--on');
            }

            // Two buttons, first in the row of the ranges and moved to like
            // them. The chosen one has a class of its own: "active" is the
            // range that up from the episodes returns to.
            function renderFilter() {
                return ['all', 'unwatched'].map(function (value) {
                    var button = $('<div class="yani-playback-browser__range yani-playback-browser__filter selector"></div>')
                        .toggleClass('yani-playback-browser__filter--on', episodeFilter() === value)
                        .text(t('episodes_' + value));
                    bindFocus(button);
                    button.on('hover:enter click.yaniPlaybackFilter', function () { chooseFilter(value); });
                    return button;
                });
            }

            function episodeSelector(video) {
                return '.yani-playback-browser__episode[data-episode-key="' + String(episodeKeyOf(video)).replace(/"/g, '\\"') + '"]';
            }

            function nextUnwatched() {
                var next = voiceEpisodes().filter(function (video) { return !video.yani_unavailable && !episodeFinished(video); })[0];
                if (!next) {
                    if (Lampa.Noty) Lampa.Noty.show(t('episodes_none_unwatched'));
                    return;
                }
                var index = rangeIndexOf(episodeRanges(shownEpisodes()), episodeNumber(next));
                showRange(index, episodeSelector(next));
            }

            function renderEpisodeJump() {
                var button = $('<div class="yani-playback-browser__range yani-playback-browser__jump selector"></div>').text(t('episode_jump'));
                bindFocus(button);
                button.on('hover:enter click.yaniPlaybackJump', function () {
                    if (!deps.input) return;
                    deps.input({title: t('episode_jump'), value: '', nosave: true, layout: 'nums', nomic: true, confirmOnly: true}, function (value) {
                        Lampa.Controller.toggle('content');
                        moves += 1;
                        var entered = String(value || '').trim().replace(',', '.');
                        if (!entered) {
                            focusLater('.yani-playback-browser__jump');
                            return;
                        }
                        var video = findEpisode(voiceEpisodes(), entered);
                        if (!video) {
                            if (Lampa.Noty) Lampa.Noty.show(t('episode_not_found'));
                            focusLater('.yani-playback-browser__jump');
                            return;
                        }
                        if (episodeFilter() === 'unwatched' && episodeFinished(video)) {
                            var storage = window.Lampa && Lampa.Storage;
                            if (storage && storage.set) storage.set('yani_playback_filter', 'all');
                        }
                        var index = rangeIndexOf(episodeRanges(shownEpisodes()), episodePosition(video));
                        showRange(index, episodeSelector(video));
                    });
                });
                return button;
            }

            function progressSummary() {
                var episodes = voiceEpisodes().filter(function (video) {
                    return !video.yani_missing && !video.yani_unavailable;
                });
                var watched = episodes.filter(episodeFinished).length;
                if (episodes.length && watched === episodes.length) {
                    var status = card.yani_status || {};
                    var released = (typeof status === 'string' ? status : status.alias) === 'released';
                    var counts = card.yani_episodes || {};
                    var total = Number(counts.total || counts.count || 0);
                    var numbers = {};
                    episodes.forEach(function (video) { numbers[toEpisodeNumber(episodeNumber(video))] = true; });
                    var complete = released && total > 0 && isFinite(total) && Math.floor(total) === total &&
                        total <= episodes.length;
                    for (var number = 1; complete && number <= total; number += 1) {
                        if (!numbers[number]) complete = false;
                    }
                    if (complete) return t('playback_title_complete');
                    return t('playback_available_complete');
                }
                return t('episodes_progress_summary')
                    .replace('{watched}', String(episodes.filter(episodeFinished).length))
                    .replace('{total}', String(episodes.length));
            }

            function renderNextUnwatched() {
                var button = $('<div class="yani-playback-browser__range yani-playback-browser__next selector"></div>')
                    .text(t('episodes_next_unwatched'));
                bindFocus(button);
                button.on('hover:enter click.yaniPlaybackNext', nextUnwatched);
                return button;
            }

            // The episode this dubbing skips: offer the ones that have it.
            function openMissing(number) {
                var items = voicesWith(voices, selectedVoice, number).map(function (voice) {
                    return {title: voiceTitle(voice) || sourceTitle(voice), subtitle: sourceTitle(voice), voice: voice};
                });
                if (!items.length || !Lampa.Select) return;
                Lampa.Select.show({
                    title: t('episode_label') + ' ' + number,
                    items: items,
                    onSelect: function (item) {
                        Lampa.Controller.toggle('content');
                        selectedSource = sourceKey(item.voice);
                        selectedVoice = item.voice;
                        rangeIndex = -1;
                        if (options.onVoice) options.onVoice(item.voice);
                        var video = voiceVideos(item.voice).filter(function (entry) {
                            return toEpisodeNumber(episodeNumber(entry)) === number;
                        })[0];
                        var ranges = episodeRanges(shownEpisodes());
                        if (ranges.length) rangeIndex = rangeIndexOf(ranges, number);
                        render();
                        focusLater(episodeSelector(video) + ', .yani-playback-browser__episode');
                    },
                    onBack: function () { Lampa.Controller.toggle('content'); }
                });
            }

            function renderMissing(video) {
                var number = episodeNumber(video);
                var item = $('<div class="yani-playback-browser__episode yani-playback-browser__episode--series yani-playback-browser__episode--missing selector"></div>');
                item.append($('<div class="yani-playback-browser__episode-number"></div>').text(String(number)));
                item.append($('<div class="yani-playback-browser__episode-title"></div>').text(t('episode_elsewhere')));
                bindFocus(item);
                item.on('hover:enter click.yaniPlaybackMissing', function () {
                    last = item[0];
                    openMissing(toEpisodeNumber(number));
                });
                return item;
            }

            // Only the episodes section is drawn again, so nothing above moves.
            function showRange(index, selector) {
                rangeIndex = index;
                content.find('.yani-playback-browser__section--episodes').replaceWith(renderEpisodes());
                loadKodikFrames();
                if (selector) focusLater(selector);
            }

            function renderRanges(ranges, filter, next) {
                var list = $('<div class="yani-playback-browser__ranges"></div>');
                if (filter) list.append(filter);
                if (next) list.append(next);
                if (voiceEpisodes().length > 1) list.append(renderEpisodeJump());
                ranges.forEach(function (range, index) {
                    var button = $('<div class="yani-playback-browser__range selector"></div>')
                        .toggleClass('active', index === rangeIndex)
                        .text(range.from === range.to ? String(range.from) : range.from + '–' + range.to);
                    bindFocus(button);
                    button.on('hover:enter click.yaniPlaybackRange', function () {
                        showRange(index, '.yani-playback-browser__episode--resume, .yani-playback-browser__episode:not(.watched):not(.yani-playback-browser__episode--missing), .yani-playback-browser__episode');
                    });
                    list.append(button);
                });
                return list;
            }

            // Down from the last row of a range opens the next one.
            function nextRange() {
                var items = content.find('.yani-playback-browser__episode');
                if (!last || !$(last).hasClass('yani-playback-browser__episode') || !items.length) return false;
                if (last.offsetTop < items[items.length - 1].offsetTop) return false;
                if (rangeIndex < 0 || rangeIndex + 1 >= episodeRanges(shownEpisodes()).length) return false;
                showRange(rangeIndex + 1, '.yani-playback-browser__episode');
                return true;
            }

            // The player may have moved on to an episode of another range.
            function followResume() {
                var key = resumeKey();
                if (key === shownResume) return;
                shownResume = key;
                if (rangeIndex < 0) return;
                var point = resumePoint();
                var index = rangeIndexOf(episodeRanges(shownEpisodes()), point && point.number);
                if (index !== rangeIndex) showRange(index);
            }

            function renderEpisodes() {
                var section = $('<section class="yani-playback-browser__section yani-playback-browser__section--episodes"></section>');
                section.append($('<h2></h2>').text(t('choose_episode')));
                if (!selectedVoice) {
                    section.append($('<div class="yani-playback-browser__hint"></div>').text(t('choose_voice')));
                    return section;
                }
                var list = $('<div class="yani-playback-browser__episodes"></div>');
                var all = voiceEpisodes();
                var multipleEpisodes = all.length > 1;
                if (multipleEpisodes) section.append($('<div class="yani-playback-browser__hint yani-playback-browser__summary"></div>').text(progressSummary()));
                var episodes = shownEpisodes();
                var resume = resumeKey();
                shownResume = resume;
                var next = multipleEpisodes && all.some(episodeFinished) ? renderNextUnwatched() : null;
                // Offered once a series has a watched episode, or while it is on.
                var filter = multipleEpisodes && (episodeFilter() === 'unwatched' || episodes.length < all.length ||
                    all.some(episodeFinished)) ? renderFilter() : null;
                var ranges = episodeRanges(episodes);
                if (ranges.length) {
                    var point = resumePoint();
                    if (rangeIndex < 0 || rangeIndex >= ranges.length) rangeIndex = rangeIndexOf(ranges, point && point.number);
                    section.append(renderRanges(ranges, filter, next));
                    episodes = ranges[rangeIndex].items;
                } else if (filter || multipleEpisodes) {
                    section.append(renderRanges([], filter, next));
                }
                if (!episodes.length && all.length) {
                    section.append($('<div class="yani-playback-browser__hint"></div>').text(t('episodes_all_watched')));
                }
                episodes.forEach(function (video) {
                    if (video.yani_missing) {
                        list.append(renderMissing(video));
                        return;
                    }
                    var number = episodeNumber(video);
                    var key = episodeKeyOf(video);
                    var item = $('<div class="yani-playback-browser__episode selector"></div>')
                        .toggleClass('disabled', Boolean(video.yani_unavailable))
                        .toggleClass('yani-playback-browser__episode--series', multipleEpisodes)
                        .toggleClass('yani-playback-browser__episode--resume', Boolean(resume) && key === resume)
                        .attr('data-episode-key', key)
                        .data('yaniVideo', video);
                    var preview = episodeThumbnail(video, thumbnails, frames, banner);
                    if (preview) addPreview(item, preview);
                    item.append($('<div class="yani-playback-browser__episode-number"></div>').text(String(number)));
                    var title = String(video.yani_episode_title || '').trim();
                    if (title) item.append($('<div class="yani-playback-browser__episode-title"></div>').text(title));
                    item.append('<div class="yani-playback-browser__episode-progress"><i></i></div>');
                    paintProgress(item, video);
                    paintFlag(item, video);
                    bindFocus(item);
                    item.on('hover:long', function () { openProgress(video, item); });
                    item.on('hover:enter click.yaniPlaybackEpisode', function () {
                        if (video.yani_unavailable) {
                            if (options.onUnavailable) options.onUnavailable();
                            return;
                        }
                        last = item[0];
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

            // Watched marks and progress reset: of this episode or, without
            // one, of an episode chosen from a list.
            function openProgress(video, element) {
                if (!options.onProgress) return;
                options.onProgress(video, {element: element[0], collection: scroll.render(), latestEpisode: latestEpisode});
            }

            function render() {
                content.empty();
                var hero = $('<header class="yani-playback-browser__hero"></header>');
                var heroCopy = $('<div class="yani-playback-browser__hero-copy"></div>');
                heroCopy.append($('<div class="yani-playback-browser__eyebrow"></div>').text(t('watch')));
                heroCopy.append($('<h1></h1>').text(card.title || card.name || object.title || 'YummyAnime'));
                var titleButton = $('<div class="yani-playback-browser__title-button yani-playback-browser__title-button--back selector"></div>').text(t('back_to_title'));
                bindFocus(titleButton);
                titleButton.on('hover:enter click.yaniPlaybackTitle', leaveToTitle);
                var heroActions = $('<div class="yani-playback-browser__hero-actions"></div>');
                if (options.onProgress) {
                    var manageButton = $('<div class="yani-playback-browser__title-button yani-playback-browser__manage selector"></div>').text(t('playback_manage'));
                    bindFocus(manageButton);
                    manageButton.on('hover:enter click.yaniPlaybackManage', function () { openProgress(null, manageButton); });
                    heroActions.append(manageButton);
                }
                if (options.onSkip) {
                    var skipButton = $('<div class="yani-playback-browser__title-button yani-playback-browser__skip selector"></div>').text(options.skipLabel());
                    bindFocus(skipButton);
                    skipButton.on('hover:enter click.yaniPlaybackSkip', function () {
                        options.onSkip({element: skipButton[0], collection: scroll.render(), latestEpisode: latestEpisode}, function () {
                            skipButton.text(options.skipLabel());
                        });
                    });
                    heroActions.append(skipButton);
                }
                hero.append(heroCopy, heroActions.append(titleButton));
                content.append(hero);
                content.append(renderSourcePicker());
                var voicesSection = renderVoiceSection('voices', t('voice_teams'));
                var subtitlesSection = renderVoiceSection('subtitles', t('subtitle_teams'));
                if (voicesSection) content.append(voicesSection);
                if (subtitlesSection) content.append(subtitlesSection);
                content.append(renderEpisodes());
                loadKodikFrames();
            }

            function leaveToTitle() {
                if (options.onBack) options.onBack();
                if (Lampa.Activity && Lampa.Activity.backward) Lampa.Activity.backward();
            }

            this.create = function () {
                render();
                scroll.append(content);
                html.append(scroll.render());
                updateLayer();
                this.activity.toggle();
                loadEpisodeThumbnails();
                loadEpisodeFlags();
            };

            this.start = function () {
                Lampa.Controller.add('content', {
                    toggle: function () {
                        // Also the return from the player: show where it got to.
                        if (!last || !content[0].contains(last)) followResume();
                        refreshProgress();
                        var target = last && content[0].contains(last) ? last : initialTarget();
                        Lampa.Controller.collectionSet(scroll.render());
                        Lampa.Controller.collectionFocus(target, scroll.render());
                        keepFocusVisible(target);
                        // While the page is still sliding in, the target has no
                        // layout yet: Lampa falls back to the first button and
                        // nothing can be measured for the scroll.
                        if (target) focusWhenShown(target, 0);
                    },
                    left: function () {
                        moves += 1;
                        if (wrapEpisode(-1)) return;
                        if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('menu');
                    },
                    right: function () { moves += 1; if (!wrapEpisode(1)) Navigator.move('right'); },
                    // "Back to title" sits alone at the right of the header,
                    // above empty space: Lampa's navigator never finds it from
                    // the sources below, so it is reached explicitly.
                    up: function () {
                        moves += 1;
                        var titleButton = content.find('.yani-playback-browser__title-button--back')[0];
                        // The range buttons fill only the left of their row:
                        // from the right of the first episode row Lampa's
                        // navigator would skip them for the dubbing above.
                        if (firstEpisodeRow(last)) {
                            var range = content.find('.yani-playback-browser__range.active')[0];
                            if (range) return focusElement(range);
                        }
                        if (Navigator.canmove('up')) {
                            var from = last;
                            Navigator.move('up');
                            // A dubbing at the right of the first row lies nearer
                            // to the button than to the sources: the row above
                            // it is still the sources.
                            if ($(last).hasClass('yani-playback-browser__title-button') && from && !$(from).hasClass('yani-playback-browser__source')) {
                                focusElement(sectionAbove(from));
                            }
                            // From the episodes: to the range they belong to.
                            if ($(last).hasClass('yani-playback-browser__range') && $(from).hasClass('yani-playback-browser__episode')) {
                                focusElement(content.find('.yani-playback-browser__range.active')[0]);
                            }
                            return;
                        }
                        var above = sectionAbove(last);
                        if (above) return focusElement(above);
                        if (titleButton && !$(last).hasClass('yani-playback-browser__title-button')) return focusElement(titleButton);
                        Lampa.Controller.toggle('head');
                    },
                    down: function () {
                        moves += 1;
                        // From the header the next row is the sources, not
                        // whatever dubbing happens to lie under the button.
                        if ($(last).hasClass('yani-playback-browser__title-button')) {
                            return focusElement(content.find('.yani-playback-browser__source.active')[0] || content.find('.yani-playback-browser__source')[0]);
                        }
                        if (nextRange()) return;
                        if (Navigator.canmove('down')) Navigator.move('down');
                    },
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

        return {Component: Component, open: open, missingEpisodes: missingEpisodes, voicesWith: voicesWith,
            findEpisode: findEpisode, episodeRanges: episodeRanges, rangeIndexOf: rangeIndexOf, flagLabel: flagLabel, episodeProgress: episodeProgress, latestAvailableEpisode: latestAvailableEpisode, episodeThumbnail: episodeThumbnail, titleBanner: titleBanner, sourceColorClass: sourceColorClass};
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.PlaybackBrowser = window.LampaYaniPlaybackBrowser = {create: create};
}(window));
