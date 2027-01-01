(function (window) {
    'use strict';

    function videoData(video) {
        var value = video && video.data;
        if (!value) return {};
        if (typeof value === 'object') return value;
        if (typeof value === 'string') {
            try { return JSON.parse(value) || {}; } catch (error) { return {}; }
        }
        return {};
    }

    function normalizeVideoUrl(url) {
        if (!url) return '';
        url = String(url).trim();
        if (url.indexOf('//') === 0) url = 'https:' + url;
        if (/^http:\/\/(?:www\.)?kodik\./i.test(url)) url = 'https://' + url.slice(7);
        return url;
    }

    function mediaExtensionHint(url, extension) {
        url = normalizeVideoUrl(url);
        extension = String(extension || '').replace(/^\./, '').toLowerCase();
        if (!url || !extension || !/^[a-z0-9]+$/.test(extension)) return url;
        if (new RegExp('\\.' + extension + '(?:[?#]|$)', 'i').test(url)) return url;
        // A URL fragment is visible to Lampa's extension-based source detector
        // but is never sent to the media server. This lets Android recognise an
        // extensionless, resolver-confirmed MP4 without changing the request.
        return url + (url.indexOf('#') >= 0 ? '&' : '#') + 'yani.' + extension;
    }

    function hintedQualities(qualities, extension) {
        if (!qualities || typeof qualities !== 'object' || !extension) return qualities;
        var result = {};
        Object.keys(qualities).forEach(function (key) {
            var value = qualities[key];
            result[key] = typeof value === 'string' ? mediaExtensionHint(value, extension) : value;
        });
        return result;
    }

    function videoHost(url) {
        try { return new URL(url).hostname.replace(/^www\./, ''); } catch (error) { return ''; }
    }

    function posterUrl(value, role) {
        if (!value) return '';
        if (typeof value === 'string') {
            value = value.trim();
            return value.indexOf('//') === 0 ? 'https:' + value : value;
        }
        if (typeof value !== 'object') return '';
        // Cards on TV are only a few hundred pixels wide. Prefer a mid-size
        // file so the WebView does not decode a huge poster and then crush it
        // with a low-quality scaler. Fullscreen / detail still take the largest.
        var full = value.huge || value.mega || value.fullsize || value.original || value.full ||
            value.big || value.large || value.medium || value.small || value.preview || value.url || '';
        if (role === 'card') {
            return posterUrl(
                value.big || value.large || value.huge || value.mega ||
                value.fullsize || value.original || value.full ||
                value.medium || value.small || value.preview || value.url || ''
            );
        }
        return posterUrl(full);
    }

    // Codes browsers do not know in any language; none of these zones has
    // summer time.
    var ZONE_CODES = {
        'Europe/Moscow': 'MSK', 'Europe/Minsk': 'MSK', 'Europe/Simferopol': 'MSK', 'Europe/Kirov': 'MSK', 'Europe/Volgograd': 'MSK',
        'Europe/Samara': 'SAMT', 'Asia/Yekaterinburg': 'YEKT', 'Asia/Omsk': 'OMST', 'Asia/Novosibirsk': 'NOVT',
        'Asia/Krasnoyarsk': 'KRAT', 'Asia/Irkutsk': 'IRKT', 'Asia/Yakutsk': 'YAKT', 'Asia/Vladivostok': 'VLAT',
        'Asia/Sakhalin': 'SAKT', 'Asia/Magadan': 'MAGT', 'Asia/Kamchatka': 'PETT', 'Asia/Tokyo': 'JST', 'Asia/Seoul': 'KST'
    };
    // Each knows the codes of its own part of the world.
    var ZONE_LOCALES = ['en-GB', 'en-US', 'en-NZ', 'en-AU', 'en-IN', 'en-ZA'];

    // The code of the device's time zone on that date ("MSK", "NZDT"), or
    // its offset for a zone that has no code.
    function timeZoneCode(date) {
        date = date || new Date();
        try {
            var own = ZONE_CODES[new Intl.DateTimeFormat().resolvedOptions().timeZone];
            if (own) return own;
            for (var index = 0; index < ZONE_LOCALES.length; index += 1) {
                var parts = new Intl.DateTimeFormat(ZONE_LOCALES[index], {timeZoneName: 'short'}).formatToParts(date);
                var name = parts.filter(function (part) { return part.type === 'timeZoneName'; })[0];
                if (name && /^[A-Z]{2,5}$/.test(name.value)) return name.value;
            }
        } catch (ignore) {}
        return utcOffsetLabel(date);
    }

    // "UTC+3", "UTC+5:30".
    function utcOffsetLabel(date) {
        var minutes = -(date || new Date()).getTimezoneOffset();
        if (!minutes) return 'UTC';
        var rest = Math.abs(minutes) % 60;
        return 'UTC' + (minutes > 0 ? '+' : '−') + Math.floor(Math.abs(minutes) / 60) + (rest ? ':' + ('0' + rest).slice(-2) : '');
    }

    function posterSources(value) {
        var card = posterUrl(value, 'card');
        var full = posterUrl(value, 'full');
        return {
            card: card || full,
            full: full || card
        };
    }

    function titleValues(item) {
        var values = [];
        var add = function (value) { if (typeof value === 'string' && value.trim() && values.indexOf(value.trim()) < 0) values.push(value.trim()); };
        ['title', 'name', 'russian', 'english', 'original_title', 'original_name', 'japanese', 'romaji', 'synonym'].forEach(function (key) { add(item && item[key]); });
        // YummyAnime keeps the most useful international aliases in
        // `other_titles` (for example, "Наруто" -> "NARUTO", "ナルト").
        // Include it together with the generic alias fields so both native
        // Lampa and YummyAnime searches can resolve the same title.
        ['aliases', 'alternative_titles', 'alternative_names', 'other_titles', 'titles', 'synonyms', 'names'].forEach(function (key) {
            var list = item && item[key];
            if (Array.isArray(list)) {
                list.forEach(function (value) { add(typeof value === 'string' ? value : value && (value.title || value.name || value.value)); });
                return;
            }
            if (list && typeof list === 'object') {
                Object.keys(list).forEach(function (aliasKey) {
                    var value = list[aliasKey];
                    // TMDB nests the list one level down: films carry
                    // `alternative_titles.titles`, series
                    // `alternative_titles.results`, each item {title, iso_3166_1}.
                    if (Array.isArray(value)) {
                        value.forEach(function (item) { add(typeof item === 'string' ? item : item && (item.title || item.name || item.value)); });
                        return;
                    }
                    add(typeof value === 'string' ? value : value && (value.title || value.name || value.value));
                });
            }
        });
        return values;
    }

    // Numbers in titles are written differently on each side: TMDB gives
    // "Кайдзю № 8", YummyAnime "Кайдзю номер восемь" and "Kaiju No. 8". Number
    // words become digits and a "number" marker in front of digits is dropped,
    // so all of them compare as "кайдзю 8" / "kaiju 8".
    var MATCH_NUMBER_WORDS = {
        'ноль': 0, 'один': 1, 'одна': 1, 'два': 2, 'две': 2, 'три': 3, 'четыре': 4, 'пять': 5, 'шесть': 6,
        'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10, 'одиннадцать': 11, 'двенадцать': 12,
        'тринадцать': 13, 'четырнадцать': 14, 'пятнадцать': 15, 'шестнадцать': 16, 'семнадцать': 17,
        'восемнадцать': 18, 'девятнадцать': 19, 'двадцать': 20,
        'zero': 0, 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8,
        'nine': 9, 'ten': 10, 'eleven': 11, 'twelve': 12, 'thirteen': 13, 'fourteen': 14, 'fifteen': 15,
        'sixteen': 16, 'seventeen': 17, 'eighteen': 18, 'nineteen': 19, 'twenty': 20
    };
    var MATCH_NUMBER_MARKERS = {'номер': true, 'no': true, 'nr': true, 'number': true};

    function normalizeMatchTitle(value) {
        // "№" goes first: compatibility normalization would turn it into the
        // letters "No" glued to the number. Full-width digits such as "８" in
        // Japanese titles then become plain ones.
        var text = String(value || '').replace(/№/g, ' ');
        if (typeof text.normalize === 'function') text = text.normalize('NFKC');
        // Kana, CJK ideographs and Hangul are kept: the original Japanese title
        // is often the only spelling both sides share exactly. The katakana
        // middle dot (U+30FB) is punctuation and separates words like a space.
        var words = text.toLowerCase().replace(/ё/g, 'е')
            .replace(/[^a-zа-я0-9ぁ-ゖゝ-ゟァ-ヺー-ヿ㐀-䶿一-鿿가-힯]+/gi, ' ')
            .trim().split(' ');
        words = words.map(function (word) {
            return Object.prototype.hasOwnProperty.call(MATCH_NUMBER_WORDS, word) ? String(MATCH_NUMBER_WORDS[word]) : word;
        });
        var normalized = words.filter(function (word, index) {
            return !(MATCH_NUMBER_MARKERS[word] && /^\d+$/.test(words[index + 1] || ''));
        }).join(' ');
        // A title in a script the normalizer drops leaves only its digits,
        // which would make unrelated titles equal. Without a single letter
        // there is nothing to compare.
        return /[a-zа-яぁ-ゖゝ-ゟァ-ヺー-ヿ㐀-䶿一-鿿가-힯]/.test(normalized) ? normalized : '';
    }

    // "BLAME (ブラム!)" is two names in one: a Latin or Cyrillic one and its
    // Japanese spelling. Other brackets hold notes ("(TV)", "(2011)", "[ТВ-2]")
    // or a part of the name ("You Can (Not) Advance") and stay as they are.
    function bracketNames(title) {
        var match = String(title || '').match(/^([^()（）\[\]]+)[(（\[]([^()（）\[\]]+)[)）\]]\s*$/);
        if (!match) return [];
        var name = match[1].trim();
        var japanese = match[2].trim();
        if (!/[a-zа-яё]/i.test(name) || /[\u3040-\u30ff\u3400-\u9fff]/.test(name)) return [];
        if (!/[ぁ-ゖァ-ヺ]{2}/.test(japanese) || /シーズン|シリーズ|テレビ/.test(japanese)) return [];
        return [name, japanese];
    }

    function withBracketNames(titles) {
        var result = [];
        (titles || []).forEach(function (title) {
            [title].concat(bracketNames(title)).forEach(function (value) {
                if (value && result.indexOf(value) < 0) result.push(value);
            });
        });
        return result;
    }

    function isAndroidPlatform() {
        // Lampa stores the detected runtime in Platform. Android APK / Android TV
        // builds report 'android'; Tizen, WebOS, Orsay, browsers do not.
        var lampa = window.Lampa;
        // Native bridges exist only inside the Android app's WebView.
        if (window.AndroidJS || window.Android) return true;
        if (lampa && lampa.Platform) {
            if (typeof lampa.Platform.is === 'function' && lampa.Platform.is('android')) return true;
            var platformName = typeof lampa.Platform.get === 'function' ? String(lampa.Platform.get() || '') : '';
            if (platformName === 'android') return true;
            // A named runtime is final: web Lampa reports 'browser' and still
            // ships the Lampa.Android module, so its functions prove nothing.
            if (platformName) return false;
        }
        // Lampa.Android functions count only when Platform storage is empty.
        if (lampa && lampa.Android && (
            typeof lampa.Android.openPlayer === 'function' ||
            typeof lampa.Android.openBrowser === 'function'
        )) return true;
        return false;
    }

    function isWebOsPlatform() {
        var lampa = window.Lampa;
        var platform = lampa && lampa.Platform;
        if (platform && typeof platform.is === 'function' && (
            platform.is('webos') || platform.is('web_os') || platform.is('lg_webos')
        )) return true;
        var platformName = platform && typeof platform.get === 'function' ? String(platform.get() || '') : '';
        if (/web[ _-]?os|lg[ _-]?webos/i.test(platformName)) return true;
        var userAgent = window.navigator && window.navigator.userAgent ? String(window.navigator.userAgent) : '';
        return /\bweb0s\b|\bwebos\b|\bnetcast\b/i.test(userAgent);
    }

    function isTizenPlatform() {
        var platform = window.Lampa && window.Lampa.Platform;
        if (platform && typeof platform.is === 'function' && platform.is('tizen')) return true;
        var userAgent = window.navigator && window.navigator.userAgent ? String(window.navigator.userAgent) : '';
        return /\btizen\b/i.test(userAgent);
    }

    // TVs where Back is a key event of the page, so an embedded player must not
    // keep the focus: LG webOS (461) and Samsung Tizen (10009).
    function usesEmbeddedRemote() {
        return isWebOsPlatform() || isTizenPlatform();
    }

    function titleScriptRank(title) {
        if (/[A-Za-z]/.test(title) && !/[А-Яа-яЁё]/.test(title)) return 0;
        if (/[\u3040-\u30ff\u3400-\u9fff]/.test(title)) return 1;
        return 2;
    }

    function stripSeasonSuffix(title) {
        var value = String(title || '').trim();
        if (!value) return '';
        var patterns = [
            /\s*[:\-–—]?\s*(?:the\s+)?(?:\d+(?:st|nd|rd|th)\s+)?seasons?\s*\d*\s*$/i,
            /\s*[:\-–—]?\s*s(?:eason)?\s*\d+\s*$/i,
            /\s*[:\-–—]?\s*(?:tv|тв)\s*[- ]?\d+\s*$/i,
            /\s*[:\-–—]?\s*сезон\s*\d+\s*$/i,
            /\s*[:\-–—]?\s*\d+\s*сезон\s*$/i,
            /\s*第\s*\d+\s*期\s*$/,
            /\s*[:\-–—]?\s*(?:II|III|IV|VI|VII|VIII|IX|X|V)\s*$/i,
            /\s*[:\-–—]?\s*[2-9]\s*$/
        ];
        var next = value;
        var changed = true;
        while (changed) {
            changed = false;
            for (var index = 0; index < patterns.length; index++) {
                var stripped = next.replace(patterns[index], '').trim();
                if (stripped && stripped !== next) {
                    next = stripped;
                    changed = true;
                }
            }
        }
        return next;
    }

    function titleMatchCores(titles) {
        var cores = [];
        (titles || []).forEach(function (title) {
            var core = normalizeMatchTitle(stripSeasonSuffix(title));
            if (core && cores.indexOf(core) < 0) cores.push(core);
        });
        return cores;
    }

    function titlesOverlap(left, right) {
        if (!left || !right) return false;
        if (left === right) return true;
        if (left.indexOf(right) < 0 && right.indexOf(left) < 0) return false;
        return Math.min(left.length, right.length) >= 6;
    }

    function titleTokens(value) {
        return normalizeMatchTitle(value).split(/\s+/).filter(function (token) {
            return token.length >= 2;
        });
    }

    function titleTokenJaccard(left, right) {
        var a = titleTokens(left);
        var b = titleTokens(right);
        if (!a.length || !b.length) return 0;
        var shared = {};
        var union = {};
        a.forEach(function (token) { union[token] = true; });
        b.forEach(function (token) { union[token] = true; });
        a.forEach(function (token) {
            if (b.indexOf(token) >= 0) shared[token] = true;
        });
        return Object.keys(shared).length / Object.keys(union).length;
    }

    function titleEditSimilarity(left, right) {
        left = normalizeMatchTitle(left);
        right = normalizeMatchTitle(right);
        if (!left || !right) return 0;
        if (left === right) return 1;
        var rows = left.length + 1;
        var cols = right.length + 1;
        var matrix = new Array(rows);
        var row;
        var col;
        for (row = 0; row < rows; row++) {
            matrix[row] = new Array(cols);
            matrix[row][0] = row;
        }
        for (col = 0; col < cols; col++) matrix[0][col] = col;
        for (row = 1; row < rows; row++) {
            for (col = 1; col < cols; col++) {
                var cost = left.charAt(row - 1) === right.charAt(col - 1) ? 0 : 1;
                matrix[row][col] = Math.min(
                    matrix[row - 1][col] + 1,
                    matrix[row][col - 1] + 1,
                    matrix[row - 1][col - 1] + cost
                );
            }
        }
        return 1 - (matrix[left.length][right.length] / Math.max(left.length, right.length));
    }

    function titlesCloselyRelated(left, right) {
        if (!left || !right) return false;
        if (left === right) return true;
        if (titlesOverlap(left, right) && titleTokenJaccard(left, right) >= 0.6) return true;
        if (titleTokenJaccard(left, right) >= 0.75) return true;
        return titleEditSimilarity(left, right) >= 0.88;
    }

    var romanSeasonValues = {i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10};

    function parseSeasonHint(title) {
        var value = String(title || '').replace(/\s*[\(\[]?\s*\d{4}\s*[\)\]]?\s*$/i, '').trim();
        if (!value) return 0;
        var match = value.match(/(?:season|сезон|s)\s*(\d+)\s*$/i) ||
            value.match(/(\d+)\s*сезон\s*$/i) ||
            value.match(/(?:tv|тв)\s*[- ]?(\d+)\s*$/i) ||
            value.match(/(\d+)(?:st|nd|rd|th)\s+season\s*$/i) ||
            value.match(/第\s*(\d+)\s*期\s*$/);
        if (match) return Number(match[1]) || 0;
        match = value.match(/\s(II|III|IV|VI|VII|VIII|IX|X|V)\s*$/i);
        if (match) return romanSeasonValues[match[1].toLowerCase()] || 0;
        match = value.match(/\s([2-9])\s*$/);
        return match ? Number(match[1]) : 0;
    }

    function standardSearchTitles(card) {
        var result = [], values = titleValues(card || {});
        if (card && Array.isArray(card.yani_titles)) values = values.concat(card.yani_titles);
        withBracketNames(values).forEach(function (title) {
            if (result.indexOf(title) < 0) result.push(title);
            var withoutYear = String(title).replace(/\s*[\(\[]?\s*\d{4}\s*[\)\]]?\s*$/i, '').trim();
            if (withoutYear && result.indexOf(withoutYear) < 0) result.push(withoutYear);
            var core = stripSeasonSuffix(withoutYear || title);
            if (core && result.indexOf(core) < 0) result.push(core);
        });
        // TMDB indexes English/romaji far more reliably than a long localised
        // YummyAnime title. Search those first so the title-page button does
        // not burn the query budget on a Russian name that never matches.
        return result.sort(function (left, right) {
            var rank = titleScriptRank(left) - titleScriptRank(right);
            return rank || left.length - right.length;
        });
    }

    function scoreTitleMatch(expectedTitles, expectedYear, candidate) {
        expectedTitles = withBracketNames(expectedTitles);
        var expected = expectedTitles.map(normalizeMatchTitle).filter(Boolean);
        var titles = withBracketNames([
            candidate && candidate.title,
            candidate && candidate.name,
            candidate && candidate.original_title,
            candidate && candidate.original_name
        ]).map(normalizeMatchTitle).filter(Boolean);
        var expectedCores = titleMatchCores(expectedTitles);
        var candidateCores = titleMatchCores(titles);
        var exact = titles.some(function (title) { return expected.indexOf(title) >= 0; }) ||
            candidateCores.some(function (title) { return expectedCores.indexOf(title) >= 0; });
        // Near-miss localizations like "Класс убийц" vs "Клуб убийц" share a
        // year and one word, but must not open the live-action title in Lampa.
        var related = !exact && (
            titles.some(function (title) {
                return expected.some(function (value) { return titlesCloselyRelated(title, value); });
            }) ||
            candidateCores.some(function (title) {
                return expectedCores.some(function (value) { return titlesCloselyRelated(title, value); });
            })
        );
        var candidateYear = String(candidate && (candidate.release_date || candidate.first_air_date) || '').slice(0, 4);
        var yearScore = 0;
        if (expectedYear && /^\d{4}$/.test(expectedYear) && /^\d{4}$/.test(candidateYear)) {
            var delta = Math.abs(Number(expectedYear) - Number(candidateYear));
            if (delta === 0) yearScore = 30;
            else if (delta === 1) yearScore = 20;
        }
        return (exact ? 100 : related ? 75 : 0) + yearScore;
    }

    function isAnimeTmdbCard(card) {
        var ids = card && (card.genre_ids || card.genres_ids || card.genre_id);
        if (Array.isArray(ids) && ids.some(function (id) { return Number(id) === 16; })) return true;

        var source = card && (card.genres || card.genre || card.category || card.categories);
        var values = Array.isArray(source) ? source : source ? [source] : [];
        var names = values.map(function (genre) {
            if (typeof genre === 'string') return genre;
            return genre && (genre.name || genre.title || genre.label) || '';
        }).join(' ').toLowerCase();
        if (/(?:animation|animated|anime|аниме|мультфильм|мультипликац)/.test(names)) return true;

        var language = String(card && (card.original_language || card.language) || '').toLowerCase();
        var countries = card && (card.origin_country || card.production_countries) || [];
        var japaneseOrigin = Array.isArray(countries) && countries.some(function (country) {
            return String(typeof country === 'string' ? country : country && (country.iso_3166_1 || country.code) || '').toUpperCase() === 'JP';
        });
        return language === 'ja' || japaneseOrigin;
    }

    function yummyRatingValue(card) {
        var ratings = card && card.yani_ratings;
        if (Array.isArray(ratings)) {
            for (var i = 0; i < ratings.length; i++) {
                if (ratings[i] && ratings[i].key === 'yummy' && Number(ratings[i].value) > 0) {
                    return Number(ratings[i].value);
                }
            }
        }
        var value = Number(card && (card.yani_rating || card.vote_average) || 0);
        return value > 0 ? value : 0;
    }

    function internalPlayerItem(item) {
        item = item || {};
        var url = mediaExtensionHint(item.url, item.extensionHint);
        if (!url) return null;
        var result = {
            title: String(item.title || 'YummyAnime'),
            url: url,
            time: Math.max(0, Number(item.time || 0)),
            isonline: true
        };
        if (item.extension) result.extension = String(item.extension).replace(/^\./, '').toLowerCase();
        if (item.mime) result.mime = String(item.mime);
        if (item.quality && typeof item.quality === 'object') result.quality = hintedQualities(item.quality, item.extensionHint);
        if (item.headers && typeof item.headers === 'object') result.headers = item.headers;
        if (item.poster) result.poster = item.poster;
        return result;
    }

    function detailRouteId(activity) {
        activity = activity || {};
        var candidates = [activity, activity.card, activity.object, activity.data, activity.movie];
        var result = '';

        candidates.some(function (candidate) {
            if (!candidate || typeof candidate !== 'object') return false;
            var anime = candidate.anime && typeof candidate.anime === 'object' ? candidate.anime : {};
            var value = candidate.yani_id || candidate.anime_id || candidate.animeId ||
                anime.yani_id || anime.anime_id || anime.animeId;
            if (value === undefined || value === null || value === '' || value === 'undefined') return false;
            result = String(value);
            return true;
        });

        if (result) return result;

        var route = String(activity.url || activity.route || '');
        var match = route.match(/(?:^|\/)yani\/detail\/([^/?#]+)/i);
        if (match && match[1]) {
            try { result = decodeURIComponent(match[1]); } catch (error) { result = match[1]; }
        }

        if (!result && activity.component === 'yani_detail' && activity.id !== undefined && activity.id !== null && activity.id !== '' && activity.id !== 'undefined') {
            result = String(activity.id);
        }
        return result;
    }

    function positiveNumber(value) {
        value = Number(value);
        return isFinite(value) && value > 0 ? value : 0;
    }

    function explicitSeasonCount(item) {
        var seasons = item && (item.yani_seasons || item.seasons);
        if (Array.isArray(seasons)) return seasons.length;
        return positiveNumber(item && (item.yani_seasons_count || item.seasons_count || item.season_count));
    }

    function median(values) {
        values = values.slice().sort(function (a, b) { return a - b; });
        if (!values.length) return 0;
        var middle = Math.floor(values.length / 2);
        return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
    }

    function formatWatchedEpisodeNumbers(values) {
        var numbers = [];
        (Array.isArray(values) ? values : []).forEach(function (value) {
            var number = Number(value);
            if (!(number > 0) || numbers.indexOf(number) >= 0) return;
            numbers.push(number);
        });
        numbers.sort(function (a, b) { return a - b; });
        if (!numbers.length) return '';
        var parts = [];
        var start = numbers[0];
        var prev = numbers[0];
        for (var index = 1; index <= numbers.length; index++) {
            var current = numbers[index];
            if (current === prev + 1) {
                prev = current;
                continue;
            }
            parts.push(start === prev ? String(start) : start + '–' + prev);
            start = prev = current;
        }
        return parts.join(', ');
    }

    function compactWatchedEpisodeLabel(values, limit) {
        var numbers = [];
        (Array.isArray(values) ? values : []).forEach(function (value) {
            var number = Number(value);
            if (!(number > 0) || numbers.indexOf(number) >= 0) return;
            numbers.push(number);
        });
        numbers.sort(function (a, b) { return a - b; });
        var full = formatWatchedEpisodeNumbers(numbers);
        if (!full) return '';
        limit = limit > 0 ? limit : 32;
        if (full.length <= limit) return full;
        var suffix = '… · ' + numbers.length;
        var parts = full.split(', ');
        var kept = [];
        var used = 0;
        for (var index = 0; index < parts.length; index++) {
            var extra = (kept.length ? 2 : 0) + parts[index].length;
            if (kept.length && used + extra + suffix.length > limit) break;
            kept.push(parts[index]);
            used += extra;
        }
        if (!kept.length) return String(numbers[0]) + suffix;
        return kept.join(', ') + suffix;
    }

    // Rating bands, so a score reads at a glance instead of being parsed digit
    // by digit from across the room.
    function ratingTier(value) {
        var score = Number(value);
        if (!isFinite(score) || score <= 0) return '';
        if (score < 5) return 'low';
        if (score < 7) return 'mid';
        return 'high';
    }

    // Light mode for weak TV boxes: no blur, animation, artwork or episode
    // previews. 'auto' follows Lampa's own "Lite version" and turns it on for
    // devices that report reduced motion, 2 GB of memory or less, or 2 cores
    // or less; 'on' and 'off' are the viewer's own choice.
    function lightModeSetting() {
        var storage = window.Lampa && window.Lampa.Storage;
        var value = storage && storage.get ? String(storage.get('yani_light_mode', 'auto')) : 'auto';
        return value === 'on' || value === 'off' ? value : 'auto';
    }

    // Lampa's own "Lite version" interface setting.
    function lampaLiteVersion() {
        var storage = window.Lampa && window.Lampa.Storage;
        if (!storage) return false;
        try {
            var value = storage.field ? storage.field('light_version') : storage.get('light_version', false);
            return value === true || value === 'true';
        } catch (error) {
            return false;
        }
    }

    function weakDeviceReason() {
        if (lampaLiteVersion()) return 'lampa_lite';
        var info = window.navigator || {};
        if (Number(info.deviceMemory) > 0 && Number(info.deviceMemory) <= 2) return 'memory';
        if (Number(info.hardwareConcurrency) > 0 && Number(info.hardwareConcurrency) <= 2) return 'cores';
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'reduced_motion';
        return '';
    }

    function lightModeState() {
        var setting = lightModeSetting();
        var reason = setting === 'auto' ? weakDeviceReason() : '';
        return {setting: setting, on: setting === 'on' || Boolean(reason), reason: reason};
    }

    function lightMode() {
        return lightModeState().on;
    }

    // The body class the light-mode styles hang on.
    function applyLightMode() {
        var body = typeof document !== 'undefined' && document.body;
        if (!body || !body.classList) return;
        if (lightMode()) body.classList.add('yani-light');
        else body.classList.remove('yani-light');
    }

    function ratingColorsEnabled() {
        var storage = window.Lampa && window.Lampa.Storage;
        if (!storage || !storage.get) return true;
        var value = storage.get('yani_rating_colors', true);
        return value !== false && value !== 'false';
    }

    // The band to colour a YummyAnime rating with, or '' when the viewer
    // turned rating colours off.
    function ratingColorTier(value) {
        return ratingColorsEnabled() ? ratingTier(value) : '';
    }

    // Ordinary episodes count as finished when only a short credits tail is
    // left. Long-form content keeps the percentage rule. This is the single
    // definition of "watched"
    // — the detail summary, the furthest-episode reach and the Continue
    // Watching queue all have to agree, or the same episode reads as watched in
    // one place and unwatched in another.
    var EPISODE_FINISHED_RATIO = 0.95;
    var EPISODE_FINISHED_MIN_RATIO = 0.81;
    var EPISODE_FINISHED_REMAINING_SECONDS = 3 * 60;
    var EPISODE_FINISHED_MIN_EPISODE_SECONDS = 10 * 60;
    var EPISODE_FINISHED_MAX_EPISODE_SECONDS = 60 * 60;
    var EPISODE_WATCHED_SECONDS = 30;

    function isEpisodeFinished(position, duration, flags) {
        if (flags && (flags.completed || flags.finished)) return true;
        position = positiveNumber(position);
        duration = positiveNumber(duration);
        // Without a duration there is nothing to measure against, and counting
        // any stray second as a full watch is how a title silently disappears
        // from the queue.
        if (!(duration > 0)) return false;
        var ratio = position / duration;
        if (duration <= EPISODE_FINISHED_MAX_EPISODE_SECONDS) {
            var reachedCreditsTail = duration >= EPISODE_FINISHED_MIN_EPISODE_SECONDS &&
                duration - position <= EPISODE_FINISHED_REMAINING_SECONDS;
            return ratio > EPISODE_FINISHED_MIN_RATIO || reachedCreditsTail;
        }
        return ratio >= EPISODE_FINISHED_RATIO;
    }

    function isEpisodeProgressCounted(position, duration, flags) {
        if (isEpisodeFinished(position, duration, flags)) return true;
        return positiveNumber(position) > EPISODE_WATCHED_SECONDS;
    }

    function detailEpisodeStats(item, videos, localPlayback) {
        item = item || {};
        videos = Array.isArray(videos) ? videos : [];
        var episodes = item.yani_episodes || item.episodes || {};
        var stats = {
            seasons: explicitSeasonCount(item),
            total: positiveNumber(episodes.count || episodes.total || item.episodes_count),
            aired: positiveNumber(episodes.aired || episodes.released || item.episodes_aired),
            watched: 0,
            watchedNumbers: [],
            watchedLabel: '',
            watchedTitle: '',
            minutes: 0
        };
        var grouped = {};

        videos.forEach(function (video, index) {
            video = video || {};
            var number = window.LampaYaniEpisode.valueOf(video) || 'video:' + String(video.video_id || video.id || index);
            var episode = grouped[number] || (grouped[number] = {durations: [], watched: false});
            var duration = positiveNumber(video.duration);
            // YummyAnime video durations are seconds. Ignore implausibly short
            // and long values before calculating one representative duration
            // per episode, so duplicate dubbings do not skew the average.
            if (duration >= 60 && duration <= 4 * 60 * 60) episode.durations.push(duration);
            var watched = video.watched || {};
            if (isEpisodeProgressCounted(watched.end_time, video.duration, watched)) episode.watched = true;
        });

        if (localPlayback && localPlayback.number !== undefined && localPlayback.number !== null &&
            isEpisodeProgressCounted(localPlayback.time, localPlayback.duration, localPlayback)) {
            var localNumber = window.LampaYaniEpisode.normalize(localPlayback.number) || 'local';
            var localEpisode = grouped[localNumber] || (grouped[localNumber] = {durations: [], watched: false});
            localEpisode.watched = true;
            var localDuration = positiveNumber(localPlayback.duration);
            if (localDuration >= 60 && localDuration <= 4 * 60 * 60) localEpisode.durations.push(localDuration);
        }

        var episodeKeys = Object.keys(grouped);
        var durations = [];
        var watchedNumbers = [];
        episodeKeys.forEach(function (key) {
            var episode = grouped[key];
            if (episode.watched) {
                stats.watched += 1;
                if (key !== 'local' && key.indexOf('video:') !== 0) {
                    var watchedNumber = Number(key);
                    if (watchedNumber > 0) watchedNumbers.push(watchedNumber);
                }
            }
            var representative = median(episode.durations);
            if (representative > 0) durations.push(representative);
        });
        watchedNumbers.sort(function (a, b) { return a - b; });
        stats.watchedNumbers = watchedNumbers;
        stats.watchedTitle = formatWatchedEpisodeNumbers(watchedNumbers);
        stats.watchedLabel = compactWatchedEpisodeLabel(watchedNumbers) || (stats.watched ? String(stats.watched) : '');
        if (!stats.aired && episodeKeys.length) stats.aired = episodeKeys.length;
        if (!stats.total && stats.aired) stats.total = stats.aired;
        if (durations.length) {
            stats.minutes = Math.max(1, Math.round(durations.reduce(function (sum, value) { return sum + value; }, 0) / durations.length / 60));
        } else {
            var fallbackDuration = positiveNumber(item.yani_episode_duration || item.episode_duration || item.duration);
            if (fallbackDuration) stats.minutes = Math.max(1, Math.round(fallbackDuration > 300 ? fallbackDuration / 60 : fallbackDuration));
        }
        return stats;
    }

    function mediaTypeInfo(value) {
        var source = value && typeof value === 'object' ? value : {};
        var full = String(source.name || source.title || source.title_long || '').trim();
        // `alias` is a routing/filter value in parts of the API and is not a
        // user-facing abbreviation. Prefer only the documented short-name
        // fields here.
        var short = String(source.shortname || source.short_name || source.short || '').trim();
        var raw = String(full || short || (typeof value === 'string' ? value : '')).trim();
        if (!raw) return {key: '', full: '', short: ''};

        var normalized = raw.toLowerCase().replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
        var key = '';
        if (/^(?:tv|tv series|series|serial|сериал|серіал)$/.test(normalized)) key = 'series';
        else if (/^(?:movie|film|feature film|full length film|фильм|полнометражный фильм|фільм|повнометражний фільм)$/.test(normalized)) key = 'movie';
        else if (/^(?:short|short film|короткометражный фильм|короткометражний фільм)$/.test(normalized)) key = 'short';
        else if (/^ova$/.test(normalized)) key = 'ova';
        else if (/^ona$/.test(normalized)) key = 'ona';
        else if (/^(?:special|tv special|спецвыпуск|спецвипуск)$/.test(normalized)) key = 'special';
        else if (/^(?:music|music video|музыкальное видео|музичне відео)$/.test(normalized)) key = 'music';

        return {key: key, full: full, short: short};
    }

    // YummyAnime has no separate subtitle flag: kind is inferred from data.dubbing.
    // Voice prefixes must win, otherwise teams like "Kazoku Sub" / "SubVost" land in
    // the subtitles row even when the API labels them as озвучка.
    function translationKind(name) {
        var cleaned = String(name || '').replace(/\s+/g, ' ').trim();
        if (!cleaned) return 'voices';
        // In team names such as "Sub Vost" and "Yaku Sub", Sub is part of
        // the name. An explicit track label outside the name still wins.
        var teams = window.LampaYaniTranslationBadges;
        if (teams && teams.exactTeamId && teams.exactTeamId(cleaned)) return 'voices';
        // JS \b is ASCII-only, so Cyrillic prefixes need an explicit separator.
        if (/^(?:озвучка|озвучення|дубляж|dub(?:bing)?|voice(?:\s*over)?)(?:$|[\s:：\-–—])/i.test(cleaned)) return 'voices';
        if (/^(?:субтитры|субтитри|sub(?:title|titles)?s?|сабы?)(?:$|[\s:：\-–—])/i.test(cleaned)) return 'subtitles';
        if (/(?:soft\s*subs?|hard\s*subs?|fansubs?|softsub|hardsub|софт\s*саб(?:ы)?|хард\s*саб(?:ы)?|closed\s*captions?|(?:^|[\s\[(/_-])(?:subs?|сабы?)(?:$|[\s\])/_-]))/i.test(cleaned)) {
            return 'subtitles';
        }
        if (/субтитр|субтитри|[.\s(]subtitles?\)?$/i.test(cleaned)) return 'subtitles';
        return 'voices';
    }

    // Keep the original label for display and API calls. Only comparison
    // keys use aliases, and a studio's dub and voice-over remain separate.
    function translationKey(value) {
        var raw = String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (!raw) return '';
        var teams = window.LampaYaniTranslationBadges;
        var id = teams && teams.exactTeamId && teams.exactTeamId(raw);
        var kind = translationKind(raw) === 'subtitles' ? 'subtitles' : 'voice';
        var name = raw;
        if (!id) {
            if (kind === 'subtitles') {
                name = raw.replace(/^(?:субтитры|субтитри|subtitles?|subs?|сабы?)[\s:：–—-]+/i, '');
                if (name === raw) name = raw.replace(/(?:[.\s]+|\s*\()(?:subtitles?|subs?|субтитры|субтитри)\)?$/i, '');
            } else {
                if (/^(?:дубляж|dub(?:bing)?)[\s:：–—-]+|\((?:дубляж|dub(?:bing)?)\)$/i.test(raw)) kind = 'dub';
                name = raw.replace(/^(?:озвучка|озвучення|дубляж|dub(?:bing)?|voice(?:\s*over)?)[\s:：–—-]+/i, '')
                    .replace(/\s*\((?:дубляж|dub(?:bing)?)\)$/i, '');
            }
            name = name.trim() || raw;
            id = teams && teams.exactTeamId && teams.exactTeamId(name);
        }
        var compact = name.replace(/[\s._–—-]+/g, '');
        return kind + '|' + (id || compact || raw);
    }

    function translationLabel(name, kind) {
        var cleaned = String(name || '').replace(/\s+/g, ' ').trim();
        if (!cleaned) return '';
        // Section headings already say "Озвучка" / "Субтитры", so keep that
        // word on a chip only when the API did not provide a team name.
        var prefix = kind === 'subtitles'
            ? /^(?:субтитры|субтитри|sub(?:title|titles)?s?|сабы?)\s*[:\-–—]?\s+/i
            : /^(?:озвучка|озвучення|дубляж|dub(?:bing)?|voice(?:\s*over)?)\s*[:\-–—]?\s+/i;
        var withoutPrefix = cleaned.replace(prefix, '').trim();
        if (!withoutPrefix) return cleaned;
        // "Озвучка" is the heading's word, but "Дубляж" changes what the viewer
        // gets, so it stays after the team name: "Freedub (Дубляж)".
        var matched = kind === 'subtitles' ? null : cleaned.match(prefix);
        if (matched && /^(?:дубляж|dub)/i.test(matched[0])) {
            // Written in the interface language; the API's own word is the fallback.
            var word = matched[0].replace(/[\s:\-–—]+$/, '');
            var tag = window.LampaYaniI18n && window.LampaYaniI18n.t ? window.LampaYaniI18n.t('dubbing_tag') : '';
            if (!tag || tag === 'dubbing_tag') tag = word.charAt(0).toUpperCase() + word.slice(1);
            return withoutPrefix + ' (' + tag + ')';
        }
        return withoutPrefix;
    }

    function escapeHtml(value) {
        return String(value === undefined || value === null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    // Lampa's Select puts the window title and every item's title and
    // subtitle into the page as HTML. Text from the server (comments, names,
    // titles) must reach it escaped, or markup in it would run inside Lampa.
    // An item that builds its own markup from escaped text says so with
    // `yani_html: true`.
    function safeSelectParams(params) {
        params = Object.assign({}, params || {});
        if (params.title !== undefined && !params.yani_html_title) params.title = escapeHtml(params.title);
        if (Array.isArray(params.items)) {
            params.items = params.items.map(function (item) {
                if (!item || typeof item !== 'object' || item.yani_html) return item;
                var copy = Object.assign({}, item);
                if (copy.title !== undefined) copy.title = escapeHtml(copy.title);
                if (copy.subtitle !== undefined) copy.subtitle = escapeHtml(copy.subtitle);
                copy.yani_source_item = item;
                return copy;
            });
            // Handlers get the item they built, with its text as it was.
            ['onSelect', 'onLong', 'onCheck', 'onFocus'].forEach(function (name) {
                var handler = params[name];
                if (typeof handler !== 'function') return;
                params[name] = function (item) {
                    var args = Array.prototype.slice.call(arguments);
                    if (item && item.yani_source_item) args[0] = item.yani_source_item;
                    return handler.apply(this, args);
                };
            });
        }
        return params;
    }

    // Release dates as the API gives them, without the placeholder: when only
    // the year is known, YummyAnime writes exactly 1 January 00:00 UTC, and on
    // that day a hundred announced titles would look released. A title with
    // episodes out keeps its dates; a real premiere that day without a known
    // time cannot be told apart and waits for its first episode.
    function releaseDates(episodes) {
        episodes = episodes || {};
        function known(value) {
            var timestamp = Number(value || 0);
            if (!(timestamp > 0) || Number(episodes.aired || 0) > 0) return timestamp;
            var date = new Date(timestamp < 100000000000 ? timestamp * 1000 : timestamp);
            return date.getTime() === Date.UTC(date.getUTCFullYear(), 0, 1) ? 0 : timestamp;
        }
        return {previous: known(episodes.prev_date), next: known(episodes.next_date)};
    }

    // Episodes of one title from the schedule, by the rule of the YummyAnime
    // site, so that every screen counts the same: [{timestamp (ms), episode,
    // aired, late}]. The answer has the date of the last episode (prev_date),
    // of the next one (next_date) and the number of episodes out (aired).
    // Unlike the site, titles with a placeholder date are left out.
    function scheduleEntries(item, now) {
        var episodes = item && item.episodes || {};
        now = Number(now || Date.now());
        var number = Math.max(0, Math.floor(Number(episodes.aired || 0)));
        var count = Math.max(0, Math.floor(Number(episodes.count || 0)));
        function milliseconds(value) {
            var timestamp = Number(value || 0);
            if (!(timestamp > 0)) return 0;
            return timestamp < 100000000000 ? timestamp * 1000 : timestamp;
        }
        // A premiere that has aired but is not counted yet is episode 1 for
        // two weeks; older dates prove nothing.
        function airedNumber(timestamp) {
            return number || (now - timestamp < 14 * 86400000 ? 1 : 0);
        }
        var dates = releaseDates(episodes);
        var previous = milliseconds(dates.previous);
        var next = milliseconds(dates.next);
        var entries = [];
        if (previous && previous < now) {
            entries.push({timestamp: previous, episode: airedNumber(previous), aired: true, late: false});
        }
        if (next && next >= now) {
            // The finale may be counted before its broadcast.
            entries.push({timestamp: next, episode: count > 0 && number >= count ? count : number + 1, aired: false, late: false});
        } else if (next && next !== previous) {
            // The date has passed and no later one is known: most often the
            // finale. It keeps its place in the day, without inventing
            // episode 13 of 12.
            entries.push({timestamp: next, episode: airedNumber(next), aired: true, late: true});
        }
        return entries.filter(function (entry) { return entry.episode > 0; });
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.UiUtils = window.LampaYaniUiUtils = {
        escapeHtml: escapeHtml,
        safeSelectParams: safeSelectParams,
        videoData: videoData,
        normalizeVideoUrl: normalizeVideoUrl,
        mediaExtensionHint: mediaExtensionHint,
        videoHost: videoHost,
        posterUrl: posterUrl,
        posterSources: posterSources,
        utcOffsetLabel: utcOffsetLabel,
        timeZoneCode: timeZoneCode,
        releaseDates: releaseDates,
        scheduleEntries: scheduleEntries,
        titleValues: titleValues,
        normalizeMatchTitle: normalizeMatchTitle,
        isAndroidPlatform: isAndroidPlatform,
        lightMode: lightMode,
        lightModeState: lightModeState,
        applyLightMode: applyLightMode,
        isTizenPlatform: isTizenPlatform,
        usesEmbeddedRemote: usesEmbeddedRemote,
        isWebOsPlatform: isWebOsPlatform,
        stripSeasonSuffix: stripSeasonSuffix,
        parseSeasonHint: parseSeasonHint,
        standardSearchTitles: standardSearchTitles,
        scoreTitleMatch: scoreTitleMatch,
        withBracketNames: withBracketNames,
        titleTokenJaccard: titleTokenJaccard,
        titleEditSimilarity: titleEditSimilarity,
        isAnimeTmdbCard: isAnimeTmdbCard,
        yummyRatingValue: yummyRatingValue,
        internalPlayerItem: internalPlayerItem,
        detailRouteId: detailRouteId,
        formatWatchedEpisodeNumbers: formatWatchedEpisodeNumbers,
        compactWatchedEpisodeLabel: compactWatchedEpisodeLabel,
        detailEpisodeStats: detailEpisodeStats,
        isEpisodeFinished: isEpisodeFinished,
        isEpisodeProgressCounted: isEpisodeProgressCounted,
        ratingTier: ratingTier,
        ratingColorTier: ratingColorTier,
        EPISODE_FINISHED_RATIO: EPISODE_FINISHED_RATIO,
        EPISODE_FINISHED_MIN_RATIO: EPISODE_FINISHED_MIN_RATIO,
        EPISODE_FINISHED_REMAINING_SECONDS: EPISODE_FINISHED_REMAINING_SECONDS,
        EPISODE_FINISHED_MIN_EPISODE_SECONDS: EPISODE_FINISHED_MIN_EPISODE_SECONDS,
        EPISODE_FINISHED_MAX_EPISODE_SECONDS: EPISODE_FINISHED_MAX_EPISODE_SECONDS,
        EPISODE_WATCHED_SECONDS: EPISODE_WATCHED_SECONDS,
        mediaTypeInfo: mediaTypeInfo,
        translationKey: translationKey,
        translationKind: translationKind,
        translationLabel: translationLabel
    };
}(window));
