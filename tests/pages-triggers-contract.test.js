const assert = require('assert');
const fs = require('fs');

// The site is published for releases, its own pages and a new id table only.
const workflow = fs.readFileSync('.github/workflows/pages.yml', 'utf8');
const pushPaths = workflow.slice(workflow.indexOf('    paths:'), workflow.indexOf('  workflow_run:'));

assert.match(pushPaths, /- stable\.json\n/, 'a release must be published right away');
assert.doesNotMatch(pushPaths, /- (dist|src|tests)\b/, 'an ordinary commit must not deploy the site');
assert.doesNotMatch(workflow, /schedule:|cron:/, 'nothing on the site needs a timer of its own');
assert.match(workflow, /workflow_dispatch:/, 'the test bundle can be published by hand');
assert.doesNotMatch(workflow, /git\s+(add|commit|push)/, 'a deploy must not create repository commits');

console.log('Pages triggers contract tests passed');
