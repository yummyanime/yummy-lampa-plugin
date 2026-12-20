const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// Team logos supplied by the maintainer on 2026-12-06: every bundled image is
// used, and the dubbing names as YummyAnime writes them find their logo.
const source = fs.readFileSync('src/playback/ui-translation-badges.js', 'utf8');
const context = {};
context.window = context;
vm.runInNewContext(source, context);
const badges = context.LampaYaniTranslationBadges;

const logoKeys = [...source.match(/var logos = \{([^\n]*)\};/)[1].matchAll(/'([^']+)': 'data:image\/webp;base64,/g)].map((m) => m[1]);
const usedKeys = [...source.matchAll(/logo: '([^']+)'\}/g)].map((m) => m[1]);
usedKeys.forEach((key) => assert.ok(logoKeys.includes(key), 'entry points at a missing logo: ' + key));
// The whole set is 96x96 WebP; the old 128px PNG marks were re-encoded too.
assert.doesNotMatch(source, /data:image\/png;base64,/);
assert.match(badges.resolve('AniLiberty', 'voices').logo, /^data:image\/webp;base64,/);
logoKeys.forEach((key) => assert.ok(usedKeys.includes(key), 'bundled logo no entry uses: ' + key));
assert.strictEqual(new Set(logoKeys).size, logoKeys.length, 'one image per team');
assert.ok(source.length < 400000, 'the logo set stays small');

const withLogo = {
    'AniBaza': 'anibaza', 'Amazing Dubbing': 'amazing-dubbing', 'AnimeVost': 'animevost', 'Animevost': 'animevost',
    'Dream Cast': 'dream-cast', 'Freedub': 'freedub', 'SHIZA Project': 'shiza-project', 'Reanimedia': 'reanimedia',
    'ReAnimedia': 'reanimedia', 'SubVost': 'subvost', 'DEEP': 'deep', 'Persona99': 'persona99', 'AniPlague': 'aniplague',
    'LE-Production': 'le-production', 'Fronda Studio': 'fronda-studio', 'FRONDA': 'fronda-studio',
    'SovetRomantica': 'sovetromantica', 'РуАниме / DEEP': 'ruanime', 'Amber': 'amber', 'Studio Amber': 'amber',
    'AniLeague': 'anileague', 'HaronMedia': 'haronmedia', 'AniCosmic': 'anicosmic', 'Ancord': 'ancord',
    'Ancord Многоголосый': 'ancord', 'AniHope': 'anihope', 'LDA TEAM': 'lda-team', 'HDrezka Studio': 'hdrezka-studio',
    'AniCore': 'anicore', 'PHOENIX DUB': 'phoenix-dub', 'PHOENIX': 'phoenix-dub', 'AniRai': 'anirai',
    'AEROChannelEkat': 'aerochannelekat', 'G-Dub': 'g-dub', 'hon-kon studio': 'hon-kon-studio', 'Coldfilm': 'coldfilm',
    'BlackCat': 'blackcat', 'Alusar': 'alusar', 'LostFilm': 'lostfilm', 'KawaiiTV': 'kawaiitv', 'Kawaii': 'kawaiitv',
    'SV_DUB': 'sv-dub', 'AnimeBit': 'animebit', 'Animesh': 'animesh', 'AniUA': 'aniua', 'Bollective Media': 'bollective-media',
    'Закадровый отдел': 'zakadrovyi-otdel', 'Ушастая озвучка': 'ushastaya-ozvuchka', 'Alusar Baza': 'alusar-baza',
    'ТО Перезапись': 'to-perezapis', 'SEKAI PROJECT': 'sekai-project', 'MC Entertainment': 'mc-entertainment',
    'Bezdari Sound': 'bezdari-sound', 'Voice Acting Team': 'voice-acting-team', 'Nineteg Studio': 'nineteg-studio',
    // Mega Anime is the same team as MC Entertainment.
    'Мега-Аниме': 'mc-entertainment', 'МегаАниме': 'mc-entertainment', 'Mega Anime': 'mc-entertainment', 'MegaAnime': 'mc-entertainment',
    'Mega-Anime Studio': 'mc-entertainment', 'Студия Мега-Аниме': 'mc-entertainment',
    'Творческая студия МИР': 'studio-mir', 'Студия МИР': 'studio-mir',
    'AniMaunt': 'animaunt', 'Animaunt': 'animaunt', 'AniMaunt & OpenDub': 'animaunt', 'MedusaSub': 'medusasub', 'Onibaku': 'onibaku',
    'TVShows': 'tvshows', 'Манипулятор': 'manipulyator',
    'YouMiteru': 'youmiteru', 'StarFlame Studio': 'starflame', 'Star Flame': 'starflame', 'AlFair Studio': 'alfair', 'AlFair_Studio': 'alfair',
    'AniFilm': 'anifilm', 'Kazoku Project': 'kazoku-project',
    'Студийный Огурчик': 'studiynyi-ogurchik', 'Видеосервис': 'videoservis', 'ОРТ': 'ort', 'Рябов': 'ryabov', 'Сергей Рябов': 'ryabov', 'AlexFilm': 'alexfilm', 'Alex Film': 'alexfilm', 'Netflix': 'netflix', 'AniBomj': 'aniplague', 'Bomj': 'aniplague', 'badbajo': 'badbajo', 'Андрей Важенин': 'badbajo', 'Важенин': 'badbajo', 'BaibaKo Tv': 'baibako', 'BaibaKo': 'baibako', 'XL Media': 'xl-media', 'Xl Media': 'xl-media', 'Sanae': 'sanae', 'Sanae project': 'sanae', 'FSG Sanae.subtitles': 'sanae', 'Sanae.subtitles': 'sanae', 'Saturn Union': 'saturn-union', 'Paru Project': 'paru-project', 'Dreamland Sound': 'dreamland-sound', 'Project Reviv': 'project-reviv', 'Sekai': 'sekai-project', 'Сербин': 'serbin', 'NoNameDUB Project': 'nonamedub-project', 'NoNameDub': 'nonamedub-project'
};
Object.keys(withLogo).forEach((name) => {
    const info = badges.resolve(name, 'voices');
    assert.strictEqual(info.id, withLogo[name], name);
    assert.match(info.logo, /^data:image\/webp;base64,/, name + ' has a logo');
});

// Sub-projects and variants keep their team's badge.
const variants = {
    'AniDUB Online': 'anidub', 'StudioBand Junior': 'studio-band', 'KANSAI Studio': 'kansai',
    'YakuSub Studio': 'yakusub', 'AniStar Многоголосый': 'anistar', 'AniLibria Old': 'anilibria',
    'КОМНАТА ДИДИ (Альтернативная)': 'komnata-didi', 'OnWave 18+': 'onwave', 'SHIZA Project 18+': 'shiza-project',
    'ТО Дубляжная Old': 'to-dublyazhnaya', 'AniDorFilm & AniDub Online': 'anidub'
};
Object.keys(variants).forEach((name) => assert.strictEqual(badges.resolve(name, 'voices').id, variants[name], name));
// Only whole aliases of four letters or more lead a longer name.
assert.strictEqual(badges.resolve('Jamtrack', 'voices').id, 'other');
[['Субтитры', 'bubble'], ['Subtitles', 'bubble'], ['Дублированная', 'mic'], ['Дубляж', 'mic']].forEach(([name, glyph]) => {
    const info = badges.resolve(name, 'voices');
    assert.strictEqual(info.glyph, glyph, name);
    assert.strictEqual(info.initials, '', name);
});
assert.strictEqual(badges.resolve('Дубляжная', 'voices').id, 'dublyazhnaya');
assert.strictEqual(badges.resolve('NDA Something', 'voices').id, 'other');
assert.strictEqual(badges.resolve('AniDUBber', 'voices').id, 'other');
assert.strictEqual(badges.resolve('Studio Band Junior', 'voices').id, 'studio-band');

// The same team written without spaces keeps its badge ("RedHeadSound"), also
// behind the "Дубляж" prefix once the label is cleaned; short marks stay exact.
assert.strictEqual(badges.resolve('RedHeadSound', 'voices').id, 'red-head-sound');
assert.match(badges.resolve('RedHeadSound', 'voices').logo, /^data:image\/webp;base64,/);
assert.strictEqual(badges.resolve('Red Head Sound', 'voices').id, 'red-head-sound');
assert.strictEqual(badges.resolve('FreeDub', 'voices').id, badges.resolve('Freedub', 'voices').id);
// The "(Дубляж)" tag is not part of the team name, even for short marks.
assert.strictEqual(badges.resolve('Freedub (Дубляж)', 'voices').id, badges.resolve('Freedub', 'voices').id);
assert.strictEqual(badges.resolve('RedHeadSound (Дубляж)', 'voices').id, 'red-head-sound');
assert.strictEqual(badges.resolve('JAM (Дубляж)', 'voices').id, 'jam-club');
assert.strictEqual(badges.resolve('ТО Дубляжная (Дубляж)', 'voices').id, 'to-dublyazhnaya');
assert.strictEqual(badges.resolve('DEEP', 'voices').id, 'deep');
assert.strictEqual(badges.resolve('Jam', 'voices').id, 'jam-club');

// With a slash the first team names the release, even when only a later one is known.
assert.strictEqual(badges.resolve('РуАниме / DEEP', 'voices').id, 'ruanime');
assert.strictEqual(badges.resolve('AniMy / DEEP', 'voices').id, 'other');
assert.strictEqual(badges.resolve('AniMy / DEEP', 'voices').initials, 'AN');
assert.strictEqual(badges.resolve('DEEP / AniMy', 'voices').id, 'deep');
assert.strictEqual(badges.resolve('AniRaid / Naoka & Sedrix', 'voices').initials, 'AN');

// Joint releases take the first known team; unknown names keep initials.
assert.strictEqual(badges.resolve('AniStar & DEEP', 'voices').id, 'anistar');
assert.strictEqual(badges.resolve('AEROChannelEkat & Risha', 'voices').id, 'aerochannelekat');
assert.strictEqual(badges.resolve('Flarrow Films & DEEP', 'voices').id, 'deep');
assert.strictEqual(badges.resolve('JAM & Dream Cast', 'voices').id, 'jam-club');
assert.strictEqual(badges.resolve('Kondrateandr', 'subtitles').id, 'other');
assert.strictEqual(badges.resolve('Kondrateandr', 'subtitles').logo, '');

console.log('team logo checks passed');
