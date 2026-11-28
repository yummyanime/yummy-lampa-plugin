const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const release = require('../scripts/release');
const source = fs.readFileSync('scripts/release.js', 'utf8');
const pages = fs.readFileSync('.github/workflows/pages.yml', 'utf8');
const workflow = fs.readFileSync('.github/workflows/release.yml', 'utf8');

assert.strictEqual(release.STABLE_URL, 'https://yummyanime.github.io/yummy-lampa-plugin/stable/index.js');
assert.strictEqual(release.TEST_URL, 'https://yummyanime.github.io/yummy-lampa-plugin/dist/index.js');
assert.doesNotMatch(source, /TEST_URL \+ '\?v='/);
assert.strictEqual(release.tagName('0.41.38'), 'v0.41.38');
assert.strictEqual(release.normalizeVersion('v0.41.38'), '0.41.38');
assert.match(release.changelogSection('# Changelog\n\n## 0.41.40 — 2026-08-13\n\n- First.\n\n## 0.41.39 — 2026-08-13\n\n- Old.\n', '0.41.40'), /First/);
assert.doesNotMatch(release.changelogSection('# Changelog\n\n## 0.41.40 — 2026-08-13\n\n- First.\n\n## 0.41.39 — 2026-08-13\n\n- Old.\n', '0.41.40'), /Old/);
assert.match(source, /--promote/);
assert.match(source, /finalizeTag/);
assert.match(pages, /cp -R stable _pages\/stable/);
assert.match(workflow, /gh release create/);
// Release assets are named after their files; two index.js files cannot both
// be uploaded, so each bundle gets a name of its own.
assert.match(workflow, /cp dist\/index\.js release-assets\/yummyanime-test\.js/);
assert.match(workflow, /cp stable\/index\.js release-assets\/yummyanime-stable\.js/);
assert.doesNotMatch(workflow, /gh release create "\$GITHUB_REF_NAME" dist\/index\.js stable\/index\.js/);
// A rerun for the same tag updates the release instead of failing.
assert.match(workflow, /gh release view "\$GITHUB_REF_NAME"[\s\S]*gh release upload "\$GITHUB_REF_NAME" release-assets\/\* --clobber/);
assert.match(workflow, /tags:[\s\S]*v\*/);

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yani-release-'));
fs.mkdirSync(path.join(root, 'src', 'core'), {recursive: true});
fs.mkdirSync(path.join(root, 'dist'));
const bundle = "window.LampaYaniConfig = { version: '0.41.40' };\n";
const older = "window.LampaYaniConfig = { version: '0.41.38' };\n";
fs.writeFileSync(path.join(root, 'src/core/config.js'), bundle);
fs.writeFileSync(path.join(root, 'dist/index.js'), bundle);
fs.writeFileSync(path.join(root, 'CHANGELOG.md'), '# Changelog\n\n## 0.41.40 — 2026-08-13\n\n- Current.\n');

const tags = {};
const tagTargets = {};
const git = {
    tagExists: function (tag) { return Boolean(tags[tag]); },
    createTag: function (tag, message) { tags[tag] = message; tagTargets[tag] = 'release-head'; },
    isClean: function () { return true; },
    head: function () { return 'release-head'; },
    tagTarget: function (tag) { return tagTargets[tag]; },
    show: function (spec) {
        if (spec === 'v0.41.38:dist/index.js') return older;
        throw new Error('missing ' + spec);
    },
    pushTag: function () { throw new Error('should not push'); }
};

const promoted = release.promote({
    root: root,
    git: git,
    releasedAt: '2026-08-13T00:00:00.000Z'
});
assert.strictEqual(promoted.version, '0.41.40');
assert.strictEqual(promoted.tagged, false);
assert.strictEqual(tags['v0.41.40'], undefined, 'preparing a release must not tag the previous commit');
const finalized = release.finalizeTag({root: root, git: git});
assert.strictEqual(finalized.tagged, true);
assert.strictEqual(tags['v0.41.40'].indexOf('Current') >= 0, true);
assert.match(fs.readFileSync(path.join(root, 'stable/index.js'), 'utf8'), /0\.41\.40/);
const meta = JSON.parse(fs.readFileSync(path.join(root, 'stable.json'), 'utf8'));
assert.strictEqual(meta.channel, 'production');
assert.strictEqual(meta.version, '0.41.40');
assert.strictEqual(meta.url, release.STABLE_URL);
assert.strictEqual(meta.testUrl, release.TEST_URL);

assert.throws(function () {
    release.finalizeTag({
        root: root,
        git: Object.assign({}, git, {isClean: function () { return false; }})
    });
}, /Commit the prepared release files/);

const rolled = release.promote({
    root: root,
    git: git,
    promote: '0.41.38',
    releasedAt: '2026-08-13T01:00:00.000Z'
});
assert.strictEqual(rolled.rollback, true);
assert.strictEqual(rolled.tagged, false);
assert.match(fs.readFileSync(path.join(root, 'stable/index.js'), 'utf8'), /0\.41\.38/);
assert.strictEqual(JSON.parse(fs.readFileSync(path.join(root, 'stable.json'), 'utf8')).version, '0.41.38');
assert.match(fs.readFileSync(path.join(root, 'dist/index.js'), 'utf8'), /0\.41\.40/, 'rollback must not change the test bundle');

fs.rmSync(root, {recursive: true, force: true});

const bumpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'yani-release-bump-'));
fs.mkdirSync(path.join(bumpRoot, 'src', 'core'), {recursive: true});
fs.mkdirSync(path.join(bumpRoot, 'dist'));
fs.writeFileSync(path.join(bumpRoot, 'src/core/config.js'), "window.LampaYaniConfig = { version: '0.47.0' };\n");
fs.writeFileSync(path.join(bumpRoot, 'README.md'), 'Current version: `0.47.0`\n');
fs.writeFileSync(path.join(bumpRoot, 'dist/index.js'), "window.LampaYaniConfig = { version: '0.47.0' };\n");
fs.writeFileSync(path.join(bumpRoot, 'CHANGELOG.md'), [
    '# Changelog',
    '',
    '## [Unreleased]',
    '',
    '### Fixed',
    '',
    '- Overlay',
    '',
    '## [0.47.0] - 2026-09-21',
    '',
    '### Changed',
    '',
    '- Keep a Changelog',
    ''
].join('\n'));
const bumped = release.promote({
    root: bumpRoot,
    git: git,
    bumpUnreleased: true,
    releasedAt: '2026-09-21T00:00:00.000Z',
    build: function () {
        const next = fs.readFileSync(path.join(bumpRoot, 'src/core/config.js'), 'utf8');
        fs.writeFileSync(path.join(bumpRoot, 'dist/index.js'), next);
    }
});
assert.strictEqual(bumped.bumped.from, '0.47.0');
assert.strictEqual(bumped.version, '0.47.1');
assert.match(fs.readFileSync(path.join(bumpRoot, 'src/core/config.js'), 'utf8'), /0\.47\.1/);
assert.match(fs.readFileSync(path.join(bumpRoot, 'stable/index.js'), 'utf8'), /0\.47\.1/);
assert.match(fs.readFileSync(path.join(bumpRoot, 'CHANGELOG.md'), 'utf8'), /## \[0\.47\.1\]/);
assert.doesNotMatch(fs.readFileSync(path.join(bumpRoot, 'CHANGELOG.md'), 'utf8'), /Overlay[\s\S]*## \[Unreleased\]/);
fs.rmSync(bumpRoot, {recursive: true, force: true});
console.log('release contract tests passed');
