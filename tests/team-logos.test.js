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

// Joint releases take the first known team; unknown names keep initials.
assert.strictEqual(badges.resolve('AniStar & DEEP', 'voices').id, 'anistar');
assert.strictEqual(badges.resolve('AEROChannelEkat & Risha', 'voices').id, 'aerochannelekat');
assert.strictEqual(badges.resolve('Flarrow Films & DEEP', 'voices').id, 'deep');
assert.strictEqual(badges.resolve('JAM & Dream Cast', 'voices').id, 'jam-club');
assert.strictEqual(badges.resolve('Kondrateandr', 'subtitles').id, 'other');
assert.strictEqual(badges.resolve('Kondrateandr', 'subtitles').logo, '');

console.log('team logo checks passed');
