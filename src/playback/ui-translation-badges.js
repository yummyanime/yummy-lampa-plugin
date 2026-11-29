(function (window) {
    'use strict';

    var entries = [
        {id: 'anilibria', aliases: ['anilibria', 'ani libria', 'анилибрия'], initials: 'AL', colors: ['#ee4b55', '#a9162b'], glyph: 'play'},
        {id: 'anidub', aliases: ['anidub', 'ani dub', 'анидаб'], initials: 'AD', colors: ['#ff9b42', '#d64d18'], glyph: 'bubble'},
        {id: 'studio-band', aliases: ['studio band', 'studioband', 'студийная банда'], initials: 'SB', colors: ['#9b62ee', '#5130a5'], glyph: 'wave'},
        {id: 'animevost', aliases: ['animevost', 'anime vost', 'анимевост'], initials: 'AV', colors: ['#27b9d6', '#176caa'], glyph: 'wave'},
        {id: 'amazing-dubbing', aliases: ['amazing dubbing', 'amazingdub', 'амейзинг даббинг'], initials: 'AD', colors: ['#ec5fa8', '#8d2c8b'], glyph: 'bolt'},
        {id: 'reanimedia', aliases: ['reanimedia', 'реанимедиа'], initials: 'R', colors: ['#54a8ef', '#2451a6'], glyph: 'ring'},
        {id: 'dream-cast', aliases: ['dream cast', 'dreamcast', 'дримкаст'], initials: 'DC', colors: ['#6f7cf3', '#303c9c'], glyph: 'moon'},
        {id: 'anistar', aliases: ['anistar', 'ani star', 'анистар'], initials: 'AS', colors: ['#f6bf45', '#da681f'], glyph: 'star'},
        {id: 'crunchyroll', aliases: ['crunchyroll', 'кранчиролл'], initials: 'CR', colors: ['#f47521', '#b83a12'], glyph: 'ring'},
        {id: 'medusasub', aliases: ['medusasub', 'medusa sub'], initials: 'MS', colors: ['#31c9a8', '#167f7f'], glyph: 'bubble'},
        {id: 'subvost', aliases: ['subvost', 'sub vost'], initials: 'SV', colors: ['#3eaf75', '#1c7050'], glyph: 'bubble'},
        {id: 'yakusub', aliases: ['yakusub', 'yaku sub', 'fsg yakusub studio'], initials: 'YS', colors: ['#df5965', '#813143'], glyph: 'bubble'}
    ];

    function normalize(value) {
        return String(value || '')
            .toLowerCase()
            .replace(/ё/g, 'е')
            .replace(/[^a-zа-я0-9]+/g, ' ')
            .replace(/^\s+|\s+$/g, '')
            .replace(/\s+/g, ' ');
    }

    function initials(value) {
        var words = normalize(value).split(' ').filter(Boolean);
        if (!words.length) return '?';
        if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
        return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
    }

    function hash(value) {
        var result = 0;
        var text = normalize(value);
        for (var i = 0; i < text.length; i++) result = ((result << 5) - result + text.charCodeAt(i)) | 0;
        return Math.abs(result);
    }

    function resolve(value, kind) {
        var key = normalize(value);
        var found = null;
        entries.some(function (entry) {
            return entry.aliases.some(function (alias) {
                if (key === normalize(alias)) {
                    found = entry;
                    return true;
                }
                return false;
            });
        });
        if (found) {
            return {
                id: found.id,
                initials: found.initials,
                colors: found.colors.slice(),
                glyph: found.glyph,
                curated: true
            };
        }
        var hue = hash(key || kind) % 360;
        return {
            id: 'other',
            initials: initials(value),
            colors: ['hsl(' + hue + ', 58%, 50%)', 'hsl(' + ((hue + 28) % 360) + ', 62%, 32%)'],
            glyph: kind === 'subtitles' ? 'bubble' : '',
            curated: false
        };
    }

    function glyphSvg(glyph) {
        var paths = {
            play: '<path d="M8 5.8v12.4L18.7 12z"/>',
            bubble: '<path d="M5 6.2h14v9.3H11l-4.4 3.2 1.1-3.2H5z"/>',
            wave: '<path d="M4 12h2.4l1.5-5 2.5 10 2.2-7 1.8 4H20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
            bolt: '<path d="M13.8 3.8 6.7 13h4.2l-.8 7.2 7.2-10h-4.2z"/>',
            ring: '<path d="M12 4.6a7.4 7.4 0 1 0 0 14.8 7.4 7.4 0 0 0 0-14.8Zm0 3a4.4 4.4 0 1 1 0 8.8 4.4 4.4 0 0 1 0-8.8Z"/>',
            moon: '<path d="M17.8 15.7A7 7 0 0 1 9.1 6a7.1 7.1 0 1 0 8.7 9.7Z"/>',
            star: '<path d="m12 3.6 2.4 5 5.5.7-4 3.9 1 5.5-4.9-2.6-4.9 2.6 1-5.5-4-3.9 5.5-.7z"/>'
        };
        if (!paths[glyph]) return '';
        return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + paths[glyph] + '</svg>';
    }

    function create(value, kind) {
        var info = resolve(value, kind);
        var badge = $('<span class="yani-translation-badge"></span>')
            .addClass('yani-translation-badge--' + info.id)
            .toggleClass('yani-translation-badge--fallback', !info.curated)
            .attr('aria-hidden', 'true')
            .css('background', 'linear-gradient(145deg, ' + info.colors[0] + ', ' + info.colors[1] + ')');
        var svg = glyphSvg(info.glyph);
        if (svg) badge.append(svg);
        badge.append($('<b></b>').text(info.initials));
        return badge;
    }

    window.LampaYaniTranslationBadges = {
        normalize: normalize,
        resolve: resolve,
        create: create
    };
}(window));
