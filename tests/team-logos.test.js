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
assert.ok(source.length < 230000, 'the logo set stays small');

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
    'Закадровый отдел': 'zakadrovyi-otdel', 'Ушастая озвучка': 'ushastaya-ozvuchka', 'Alusar Baza': 'alusar-baza'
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
assert.strictEqual(badges.resolve('NDA Something', 'voices').id, 'other');
assert.strictEqual(badges.resolve('AniDUBber', 'voices').id, 'other');
assert.strictEqual(badges.resolve('Studio Band Junior', 'voices').id, 'studio-band');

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
