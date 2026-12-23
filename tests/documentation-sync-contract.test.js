const assert = require('assert');
const fs = require('fs');

const config = fs.readFileSync('src/core/config.js', 'utf8');
const root = fs.readFileSync('README.md', 'utf8');
const en = fs.readFileSync('docs/README.en.md', 'utf8');
const ru = fs.readFileSync('docs/README.ru.md', 'utf8');
const changelog = fs.readFileSync('CHANGELOG.md', 'utf8');
const dist = fs.readFileSync('dist/index.js', 'utf8');
const pages = fs.readFileSync('.github/workflows/pages.yml', 'utf8');
const releaseWorkflow = fs.readFileSync('.github/workflows/release.yml', 'utf8');
const version = (config.match(/version:\s*'([^']+)'/) || [])[1];
const escaped = version.replace(/\./g, '\\.');

assert.ok(version, 'config version must be present');
assert.match(root, new RegExp('Current version: `' + escaped + '`'));
assert.match(changelog, /## \[Unreleased\]/);
assert.match(changelog, new RegExp('^## \\[' + escaped + '\\] - ', 'm'));
assert.match(changelog, new RegExp('## \\[' + escaped + '\\] - [^\\r\\n]+\\r?\\n\\r?\\n### (Added|Changed|Deprecated|Removed|Fixed|Security)\\r?\\n\\r?\\n- '));
assert.match(dist, new RegExp("version: '" + escaped + "'"));
assert.match(fs.readFileSync('build.js', 'utf8'), /function normalizeNewlines/);
assert.doesNotMatch(dist, /\\r\\n/, 'dist bundle must not embed CRLF so Linux CI matches Windows builds');
[root, en].forEach((document) => {
    assert.match(document, /yummy-lampa-plugin\/stable\/index\.js/);
    assert.match(document, /yummy-lampa-plugin\/dist\/index\.js/);
    assert.doesNotMatch(document, /stable\/index\.js\?v=/);
    assert.doesNotMatch(document, /dist\/index\.js\?v=/);
});
const stableMeta = JSON.parse(fs.readFileSync('stable.json', 'utf8'));
const stable = fs.readFileSync('stable/index.js', 'utf8');
assert.strictEqual(stableMeta.channel, 'production');
assert.match(stable, new RegExp("version: '" + String(stableMeta.version).replace(/\./g, '\\.') + "'"));
assert.match(pages, /cp -R stable _pages\/stable/);
assert.match(releaseWorkflow, /tags:[\s\S]*v\*/);
assert.match(en, /Russian, English and Ukrainian extension interface/);
assert.match(en, /Available translations panel/);
assert.match(en, /src\/screens\/ui-detail\.js/);
assert.match(root, /The official YummyAnime plugin for Lampa/);
assert.doesNotMatch(root, /unofficial/i);
assert.match(ru, /Официальный плагин YummyAnime для Lampa/);
assert.doesNotMatch(ru, /[Нн]еофициальн/);
assert.match(en, /The official YummyAnime plugin for Lampa/);
assert.match(root, /yummyani\.me/);
assert.match(ru, /yummyani\.me/);
// Screenshots of the current interface, shared by the three READMEs.
const shots = ['home', 'title', 'watch', 'schedule', 'lampa-anime', 'lampa-card'];
shots.forEach((name) => {
    assert.ok(fs.existsSync('assets/yummyanime-' + name + '.webp'), name + ' screenshot must be present');
    assert.match(root, new RegExp('assets/yummyanime-' + name + '\\.webp'));
});
// The README is for viewers in three languages, linked to each other; the
// technical details live in docs/README.en.md.
const uk = fs.readFileSync('docs/README.uk.md', 'utf8');
assert.match(root, /\[Русский\]\(docs\/README\.ru\.md\)/);
assert.match(root, /\[Українська\]\(docs\/README\.uk\.md\)/);
[ru, uk].forEach((document) => {
    assert.match(document, /\[English\]\(\.\.\/README\.md\)/);
    assert.match(document, /yummy-lampa-plugin\/stable\/index\.js/);
    assert.doesNotMatch(document, /Current version|Текущая версия|Поточна версія/, 'only README.md carries the version, which bump-version keeps current');
});
assert.match(uk, /Офіційний плагін YummyAnime для Lampa/);
[root, ru, uk].forEach((document) => {
    assert.match(document, /discord\.gg\/y6XzsCwQKU/);
    assert.match(document, /t\.me\/YummyAnime_support/);
    assert.match(document, /yummyanime\.github\.io\/yummy-lampa-plugin\/guide\//);
    assert.doesNotMatch(document, /Moon/, 'viewer READMEs do not go into source internals');
});
// The illustrated guide is published on GitHub Pages without announcement drafts.
const guide = fs.readFileSync('guide/index.html', 'utf8');
assert.match(pages, /cp -R guide _pages\/guide/);
assert.doesNotMatch(guide, /Текст для новости|Text for the announcement/);
assert.match(guide, /\.\.\/assets\/yummyanime-watch\.webp/);
assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /t\('official_plugin'\)/);
assert.match(en, /Playback and sources such as Alloha/);
assert.match(en, /web page rather than a playable video link/);
[root, en, ru, uk, guide].forEach((document) => assert.doesNotMatch(document, /YummyTV/i, 'the docs do not lead to an unofficial app'));

console.log('documentation sync contract checks passed');
