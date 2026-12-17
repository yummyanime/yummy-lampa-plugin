const assert = require('assert');
const fs = require('fs');

const ui = fs.readFileSync('src/screens/ui-comments.js', 'utf8');
const detail = fs.readFileSync('src/screens/ui-detail.js', 'utf8');

assert.match(detail, /row\.on\('hover:enter click\.yaniComment'[\s\S]{0,900}transientNavigationSnapshot\(\)[\s\S]{0,300}commentReplies\(comment, 0, \[\], null, navigation\)/);
assert.doesNotMatch(ui, /commentReplies\(comment, 0, \[\], function \(\) \{\}\)/);
assert.match(ui, /function commentsMenu\(id, skip, existing, navigation\)[\s\S]{0,900}commentsMenu\(id, skip \+ page\.length, comments, navigation\)/);
assert.match(ui, /function commentReplies\(comment, skip, existing, onBack, navigation\)[\s\S]{0,1400}commentReplies\(comment, skip \+ page\.length, comments, onBack, navigation\)/,
    'replies page by what the server returned');
assert.match(ui, /function renderCommentList\(title, comments, onMore, onBack, navigation, focusId, onSort\)[\s\S]{0,2600}setTimeout\(function \(\)[\s\S]{0,300}renderCommentList\(title, comments, onMore, onBack, navigation(?:, [\w.]+)*\)[\s\S]{0,1800}showYummySelect\(params, navigation\)/);
// A long OK rates the comment; emoji become pictures and the text is escaped.
assert.match(ui, /onLong: function \(item\) \{\s*if \(item && item\.comment\) voteMenu\(item\.comment, again\)/);
assert.match(ui, /LampaYaniApi\.commentVote\(comment\.id, action\)/);
assert.match(ui, /yani_html: true/);
// The top list can be sorted: new, old or nice.
assert.match(ui, /if \(item\.sort_menu\) return onSort\(\);/);
assert.match(fs.readFileSync(__dirname + '/../src/core/api.js', 'utf8'), /sort=' \+ commentSort\(\)/);
assert.match(ui, /cdn\.jsdelivr\.net\/npm\/emoji-datasource-twitter@15\.0\.1\/img\/twitter\/64\//);
assert.match(ui, /'popcorn': 'Popcorn'/);

console.log('comment navigation contract checks passed');
