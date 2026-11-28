const assert = require('assert');
const fs = require('fs');
const {PATH, createAksorRoute} = require('../server/aksor');

// The paths keep the CDN's layout, so the manifest's relative segment links
// come back to the same route.
assert.ok(PATH.test('/aksor/be348c0423c77acd06f24bcbee51c5fc/q1080/manifest.mpd'));
assert.ok(PATH.test('/aksor/be348c0423c77acd06f24bcbee51c5fc/q1080/init-stream0.m4s'));
assert.ok(PATH.test('/aksor/be348c0423c77acd06f24bcbee51c5fc/q720/chunk-stream1-00042.m4s'));
// Only a video hash and a known quality come from the caller.
assert.ok(!PATH.test('/aksor/not-a-hash/q1080/manifest.mpd'));
assert.ok(!PATH.test('/aksor/be348c0423c77acd06f24bcbee51c5fc/q999/manifest.mpd'));
assert.ok(!PATH.test('/aksor/be348c0423c77acd06f24bcbee51c5fc/q1080/../x.mpd'));
assert.ok(!PATH.test('/aksor/be348c0423c77acd06f24bcbee51c5fc/q1080/a/b.m4s'));

const route = createAksorRoute({sendJson: function () {}, log: function () {}});
assert.strictEqual(route({}, {}, '/sources/find'), false);

const index = fs.readFileSync('server/index.js', 'utf8');
assert.match(index, /require\('\.\/aksor'\)/);
assert.match(index, /path\.indexOf\('\/aksor\/'\) === 0 && aksorRoute\(/);
// The Docker image copies the server files by name.
assert.match(fs.readFileSync('server/deploy/Dockerfile', 'utf8'), /COPY [^\n]*\baksor\.js\b/);

console.log('aksor route tests passed');
