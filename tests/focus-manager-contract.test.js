const assert = require('assert');
const fs = require('fs');

const navigation = fs.readFileSync('src/ui/ui-navigation.js', 'utf8');
// The select/input helpers live in ui-dialogs.js; ui.js wires them.
const ui = fs.readFileSync('src/ui.js', 'utf8') + '\n' + fs.readFileSync('src/ui/ui-dialogs.js', 'utf8');
const detail = fs.readFileSync('src/screens/ui-detail.js', 'utf8');
const catalog = fs.readFileSync('src/screens/ui-catalog-controls.js', 'utf8');
const accountControls = fs.readFileSync('src/screens/ui-account-list-controls.js', 'utf8');
const accountLists = fs.readFileSync('src/screens/ui-account-lists.js', 'utf8');
const schedule = fs.readFileSync('src/screens/ui-schedule.js', 'utf8');

assert.match(navigation, /var MAX_SCOPES = 32/);
assert.match(navigation, /function createScope\(options\)/);
assert.match(navigation, /function elementKey\(element, root\)/);
assert.match(navigation, /data-yani-focus-key/);
assert.match(navigation, /function remember\(value\)[\s\S]{0,700}state\.scrollTop/);
assert.match(navigation, /function restore\(preferred, updateScroll\)[\s\S]{0,1200}collectionFocus/);
assert.match(navigation, /function captureSnapshot\(\)/);
assert.match(navigation, /function restoreSnapshot\(snapshot\)/);
assert.match(navigation, /typeof snapshot\.scrollTop === 'number'[\s\S]{0,180}collection\[0\]\.scrollTop = snapshot\.scrollTop/,
    'snapshot restore must put the original vertical position back before focusing the card');
assert.match(navigation, /function captureSnapshot\(\)[\s\S]{0,1400}scrollTop: scrollTop/,
    'transient navigation snapshots must retain the vertical position');
assert.match(navigation, /function attachComponent\(component, options\)/);
assert.match(navigation, /while \(scopeOrder\.length > MAX_SCOPES\)/);
assert.match(navigation, /function noteNavigationActivity\(delay\)/);
assert.match(navigation, /function queueAfterNavigationIdle\(key, callback\)/);
assert.match(navigation, /hover:focus\.yaniNavigationIdle/);

assert.match(ui, /LampaYaniNavigation\.captureSnapshot\(\)/);
assert.match(ui, /LampaYaniNavigation\.restoreSnapshot\(snapshot\)/);
assert.match(detail, /var detailFocus = LampaYaniNavigation\.createScope/);
assert.match(detail, /detailFocus\.restore\(null, true\)/);
assert.match(detail, /titleFocus && titleFocus\.length \? titleFocus/);
assert.match(catalog, /var focusScope = LampaYaniNavigation\.createScope/);
assert.match(catalog, /focusScope\.bind\(root\)/);
assert.match(accountControls, /var focusScope = LampaYaniNavigation\.createScope/);
assert.match(accountControls, /focusScope\.restore\(lastCard \|\| firstCard\(\), false\)/);
assert.match(accountLists, /LampaYaniNavigation\.attachComponent\(component/);
assert.match(schedule, /var focusScope = LampaYaniNavigation\.createScope/);
assert.match(schedule, /focusScope\.restore\(last, false\)/);

console.log('Shared focus manager contract checks passed');
