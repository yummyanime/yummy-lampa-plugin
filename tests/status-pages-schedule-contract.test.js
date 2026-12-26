const assert = require('assert');
const fs = require('fs');

const workflow = fs.readFileSync('.github/workflows/pages.yml', 'utf8');
const updateStep = workflow.indexOf('- name: Update YummyStatus snapshot');
const prepareStep = workflow.indexOf('- name: Prepare Pages site');

assert.match(workflow, /schedule:\s*\n\s*- cron: '17 \*\/6 \* \* \*'/, 'Pages must refresh the status snapshot every six hours');
const pushPaths = workflow.slice(workflow.indexOf('    paths:'), workflow.indexOf('  schedule:'));
assert.match(pushPaths, /- stable\.json\n/, 'a release must be published right away');
assert.doesNotMatch(pushPaths, /- (dist|src|tests)\b/, 'an ordinary commit must not deploy the site');
assert.ok(updateStep >= 0 && prepareStep > updateStep, 'the fresh snapshot must be created before the Pages artifact');
assert.match(workflow, /- name: Run contract tests\s*\n\s*if: github\.event_name != 'schedule'/, 'scheduled refreshes must not rerun the unchanged plugin test suite');
assert.match(workflow, /- name: Rebuild bundled plugin\s*\n\s*if: github\.event_name != 'schedule'/, 'scheduled refreshes must use the committed plugin bundle');
assert.doesNotMatch(workflow, /git\s+(add|commit|push)/, 'snapshot refreshes must not create repository commits');

console.log('status Pages schedule contract tests passed');
