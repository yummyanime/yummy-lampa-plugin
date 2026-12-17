(function (window) {
    'use strict';

    // Comments on a title and replies to a comment, shown in Lampa's select
    // list: the reply tree rebuilt from [ник] mentions, spoilers hidden until
    // the first OK on the comment.

    function create(deps) {
        var t = deps.t;
        var locale = deps.locale;
        var showYummySelect = deps.select;
        var transientNavigationSnapshot = deps.snapshot;

        function commentsMenu(id, skip, existing, navigation) {
            skip = Number(skip || 0);
            existing = existing || [];
            navigation = navigation || transientNavigationSnapshot();
            if (Lampa.Loading && Lampa.Loading.start) Lampa.Loading.start();
            LampaYaniApi.comments(id, skip).then(function (payload) {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                var page = LampaYaniApi.normalizeComments(payload);
                var comments = existing.concat(page);
                if (!comments.length) return Lampa.Noty.show(t('comments_empty'));
                renderCommentList(t('comments_title'), comments, page.length >= 20 ? function () {
                    commentsMenu(id, skip + page.length, comments, navigation);
                } : null, null, navigation, undefined, function () {
                    chooseSort(function () { commentsMenu(id, 0, [], navigation); });
                });
            }).catch(function (error) {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                console.error('[YummyAnime Comments]', error);
                Lampa.Noty.show(t('comments_error'));
            });
        }

        function commentReplies(comment, skip, existing, onBack, navigation) {
            skip = Number(skip || 0);
            existing = existing || [];
            navigation = navigation || transientNavigationSnapshot();
            if (Lampa.Loading && Lampa.Loading.start) Lampa.Loading.start();
            LampaYaniApi.commentChildren(comment.id, skip).then(function (payload) {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                var page = LampaYaniApi.normalizeComments(payload);
                var comments = existing.concat(page);
                if (!comments.length) return Lampa.Noty.show(t('comments_empty'));
                // Shown as a conversation: who answered whom, oldest first.
                renderCommentList(t('replies_title'), replyTree(comment, comments), page.length >= 20 ? function () {
                    commentReplies(comment, skip + page.length, comments, onBack, navigation);
                } : null, onBack, navigation);
            }).catch(function (error) {
                if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop();
                console.error('[YummyAnime Comment Replies]', error);
                Lampa.Noty.show(t('comments_error'));
            });
        }

        var SORT_KEYS = {new: 'comments_sort_new', old: 'comments_sort_old', nice: 'comments_sort_nice'};

        // Lets the viewer pick the order; the list is loaded again from the start.
        function chooseSort(reload) {
            var current = LampaYaniApi.commentSort();
            showYummySelect({
                title: t('comments_sort'),
                items: Object.keys(SORT_KEYS).map(function (key) {
                    return {title: t(SORT_KEYS[key]), sort: key, selected: key === current};
                }),
                onBack: function () { setTimeout(reload, 0); },
                onSelect: function (item) {
                    if (item && item.sort) Lampa.Storage.set('yani_comments_sort', item.sort);
                    setTimeout(reload, 0);
                }
            });
        }

        function renderCommentList(title, comments, onMore, onBack, navigation, focusId, onSort) {
            navigation = navigation || transientNavigationSnapshot();
            var items = comments.map(function (comment) {
                var item = commentItem(comment);
                if (focusId !== undefined && comment && comment.id === focusId) item.selected = true;
                return item;
            });
            if (onMore) items.push({title: t('load_more'), load_more: true});
            // Only the top list of a title can be sorted; replies keep their order.
            if (onSort) items.unshift({title: t('comments_sort') + ': ' + t(SORT_KEYS[LampaYaniApi.commentSort()]), sort_menu: true});
            function again(id) {
                setTimeout(function () {
                    renderCommentList(title, comments, onMore, onBack, navigation, id, onSort);
                }, 0);
            }
            var params = {
                title: title,
                items: items,
                // A long OK rates the comment.
                onLong: function (item) {
                    if (item && item.comment) voteMenu(item.comment, again);
                },
                onSelect: function (item) {
                    if (item.load_more) return onMore();
                    if (item.sort_menu) return onSort();
                    // The first OK on a comment with a spoiler opens the spoiler.
                    if (item.spoiler && revealSpoiler(item.comment)) {
                        setTimeout(function () {
                            renderCommentList(title, comments, onMore, onBack, navigation, item.comment.id, onSort);
                        }, 0);
                        return;
                    }
                    if (item.comment && Number(item.comment.children_count) > 0) {
                        return commentReplies(item.comment, 0, [], function () {
                            // Lampa closes the current Select after onBack. Reopen
                            // the parent on the next turn so that it is not removed
                            // together with the child dialog.
                            setTimeout(function () {
                                renderCommentList(title, comments, onMore, onBack, navigation, item.comment.id, onSort);
                            }, 0);
                        }, navigation);
                    }
                }
            };
            if (onBack) params.onBack = onBack;
            showYummySelect(params, navigation);
        }

        function signedIn() {
            return Boolean(window.LampaYaniAuth && LampaYaniAuth.token && LampaYaniAuth.token());
        }

        // Like, dislike or take the vote back; the list comes back on the
        // same comment either way.
        function voteMenu(comment, reopen) {
            if (!signedIn()) {
                Lampa.Noty.show(t('comment_vote_login'));
                return;
            }
            var mine = Number(comment.vote) || 0;
            var items = [
                {title: '👍 ' + t('comment_like') + ' · ' + (Number(comment.likes) || 0), action: 1, selected: mine > 0},
                {title: '👎 ' + t('comment_dislike') + ' · ' + (Number(comment.dislikes) || 0), action: -1, selected: mine < 0}
            ];
            if (mine) items.push({title: t('comment_vote_remove'), action: 0});
            showYummySelect({
                title: t('comment_vote_title'),
                items: items,
                onBack: function () { reopen(comment.id); },
                onSelect: function (item) {
                    var action = item && item.action;
                    if (action === mine) return reopen(comment.id);
                    LampaYaniApi.commentVote(comment.id, action).then(function (payload) {
                        var result = payload && payload.response || payload || {};
                        if (result.likes !== undefined) comment.likes = Number(result.likes) || 0;
                        if (result.dislikes !== undefined) comment.dislikes = Number(result.dislikes) || 0;
                        comment.vote = action;
                    }).catch(function () {
                        Lampa.Noty.show(t('comment_vote_error'));
                    }).then(function () { reopen(comment.id); });
                }
            });
        }

        // Deepest step of the reply tree; replies further down stay at this one.
        var REPLY_TREE_DEPTH = 4;

        function commentAuthor(comment) {
            return String(comment && (comment.name || comment.author && comment.author.name) || '').trim().toLowerCase();
        }

        function mentionedAuthor(comment) {
            var match = /\[ник\]([^[]+)\[\/ник\]/i.exec(String(comment && (comment.text || comment.body) || ''));
            return match ? match[1].trim().toLowerCase() : '';
        }

        /**
         * YummyAnime keeps all replies of a thread on one level under the root
         * comment and links a reply to a reply only by a [ник] mention. The
         * tree is rebuilt from that: a reply goes under the latest earlier reply
         * of the person it mentions (or under the root). Returns the replies in
         * thread order with `_yani_depth` set.
         */
        function replyTree(root, replies) {
            var ordered = (replies || []).slice().sort(function (a, b) {
                return (Number(a.time) || 0) - (Number(b.time) || 0) || (Number(a.id) || 0) - (Number(b.id) || 0);
            });
            var nodes = ordered.map(function (reply) {
                return {comment: Object.assign({}, reply), children: [], depth: 1};
            });
            var rootNode = {children: [], depth: 0};
            var rootAuthor = commentAuthor(root);
            nodes.forEach(function (node, index) {
                var mention = mentionedAuthor(node.comment);
                var parent = rootNode;
                if (mention && mention !== rootAuthor) {
                    for (var i = index - 1; i >= 0; i--) {
                        if (commentAuthor(nodes[i].comment) === mention) {
                            parent = nodes[i];
                            break;
                        }
                    }
                }
                node.depth = Math.min(REPLY_TREE_DEPTH, parent.depth + 1);
                parent.children.push(node);
            });
            var result = [];
            (function walk(list) {
                list.forEach(function (node) {
                    node.comment._yani_depth = node.depth;
                    result.push(node.comment);
                    walk(node.children);
                });
            }(rootNode.children));
            return result;
        }

        var revealedSpoilers = {};

        function spoilersHidden() {
            if (!Lampa.Storage || !Lampa.Storage.get) return true;
            var value = Lampa.Storage.get('yani_hide_spoilers', true);
            return value !== false && value !== 'false';
        }

        function spoilerKey(comment) {
            return String(comment && (comment.id || comment.comment_id || comment.time) || '');
        }

        // Opens the spoilers of a comment; false when there was nothing hidden.
        function revealSpoiler(comment) {
            var key = spoilerKey(comment);
            if (!key || revealedSpoilers[key]) return false;
            revealedSpoilers[key] = true;
            return true;
        }

        function commentItem(comment) {
            var author = comment.name || (comment.author && comment.author.name) || t('user');
            var raw = comment.text || comment.body || '';
            var hide = spoilersHidden() && !revealedSpoilers[spoilerKey(comment)];
            var spoiler = hide && hasSpoiler(raw);
            var text = cleanCommentText(hide ? hideSpoilers(raw) : raw);
            var depth = Number(comment._yani_depth) || 0;
            var branch = depth > 1 ? new Array(depth).join('│ ') + '↳ ' : depth === 1 ? '↳ ' : '';
            var date = Number(comment.time) > 0 ? new Date(Number(comment.time) * 1000).toLocaleDateString(locale()) : '';
            var stats = [];
            var mine = Number(comment.vote) || 0;
            if (Number(comment.likes) > 0 || mine > 0) stats.push((mine > 0 ? '👍 ' : '♥ ') + (Number(comment.likes) || 0));
            if (Number(comment.dislikes) > 0 || mine < 0) stats.push((mine < 0 ? '👎 ' : '−') + (Number(comment.dislikes) || 0));
            if (Number(comment.children_count) > 0) stats.push('↳ ' + comment.children_count + ' ' + t('replies'));
            if (spoiler) stats.push(t('spoiler_reveal_hint'));
            // Own comments say "You" by the name; rated ones get a coral mark.
            var own = isOwnComment(comment);
            var mark = mine ? '<span class="yani-comment-mark"></span>' : '';
            // The text is escaped here and emoji become pictures, so the item
            // carries its own markup.
            return {
                title: mark + escapeHtml(branch + author) + (own ? ' <span class="yani-comment-you">' + escapeHtml(t('comment_you')) + '</span>' : '') +
                    escapeHtml((date ? ' · ' + date : '') + ': ') + emojify(escapeHtml(text)),
                yani_own: own,
                yani_voted: Boolean(mine),
                subtitle: emojify(escapeHtml(stats.join(' · '))),
                yani_html: true,
                comment: comment,
                spoiler: spoiler
            };
        }

        function isOwnComment(comment) {
            var auth = window.LampaYaniAuth;
            var stored = auth && auth.token && auth.token() && auth.get ? auth.get() : null;
            var id = stored && Number(stored.user_id);
            return Boolean(id) && Number(comment && (comment.user_id || comment.author && comment.author.id)) === id;
        }

        function escapeHtml(value) {
            var utils = window.LampaYaniUiUtils;
            if (utils && utils.escapeHtml) return utils.escapeHtml(value);
            return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        }

        // The site's own pack: ":popcorn:" in the text, a picture on the site.
        var YUMMY_EMOJI_BASE = 'https://en.yummyani.me/assets/';
        var YUMMY_EMOJI = {
            'angry': 'Angry', 'butterfly': 'Butterfly', 'capiyummy': 'CapiYummy', 'chill': 'Chill',
            'clown': 'Clown', 'cry-new': 'Cry%20(New)', 'cry': 'Cry', 'dislike': 'Dislike', 'editor': 'Editor',
            'ghost': 'Ghost', 'heheee': 'Heheee', 'hit': 'Hit', 'huh': 'Huh', 'laught': 'Laught', 'like': 'Like',
            'love': 'Love', 'moneeey': 'Moneeey', 'nerd': 'Nerd', 'pat': 'Pat', 'popcorn': 'Popcorn',
            'reviewer': 'Reviewer', 'shock': 'Shock', 'sleep': 'Sleep', 'spy': 'Spy', 'think-2': 'Think%202',
            'think': 'Think', 'tired': 'Tired', 'where': 'Where', 'yeeey': 'Yeeey', 'idk': 'idk', 'smug': 'smug'
        };
        // Other emoji are drawn like on the site, from the Twemoji set (CC BY
        // 4.0): TVs often have no colour emoji font.
        var TWEMOJI_BASE = 'https://cdn.jsdelivr.net/npm/emoji-datasource-twitter@15.0.1/img/twitter/64/';
        var EMOJI_SEQUENCE = (function () {
            // Older TV engines cannot parse Unicode property escapes; there
            // the characters stay as they are.
            try {
                return new RegExp('\\p{Extended_Pictographic}(?:\\uFE0F|[\\u{1F3FB}-\\u{1F3FF}]|\\u200D\\p{Extended_Pictographic}\\uFE0F?)*', 'gu');
            } catch (error) {
                return null;
            }
        }());

        function emojiImage(src, alt, retry) {
            return '<img class="yani-emoji" src="' + src + '" alt="' + alt + '"' +
                (retry ? ' onerror="this.onerror=null;this.src=\'' + retry + '\'"' : '') + '>';
        }

        // Works on escaped text: names are letters, digits and dashes, and
        // emoji characters are never touched by escaping.
        function emojify(html) {
            html = String(html || '').replace(/:([a-z0-9-]{2,20}):/gi, function (match, name) {
                var file = YUMMY_EMOJI[name.toLowerCase()];
                return file ? emojiImage(YUMMY_EMOJI_BASE + file + '.avif', match) : match;
            });
            if (!EMOJI_SEQUENCE) return html;
            return html.replace(EMOJI_SEQUENCE, function (sequence) {
                var codes = [];
                for (var i = 0; i < sequence.length; i++) {
                    var code = sequence.codePointAt(i);
                    if (code > 0xffff) i += 1;
                    codes.push(code.toString(16));
                }
                var padded = codes.map(function (code) { return code.length < 4 ? ('0000' + code).slice(-4) : code; });
                var name = padded.join('-');
                // Twemoji keeps the variation selector in some names (❤ is 2764-fe0f).
                var retry = padded.indexOf('fe0f') < 0 ? TWEMOJI_BASE + name + '-fe0f.png' : TWEMOJI_BASE + padded.filter(function (code) { return code !== 'fe0f'; }).join('-') + '.png';
                return emojiImage(TWEMOJI_BASE + name + '.png', sequence, retry);
            });
        }

        // [спойлер="…"]…[/спойлер] and [spoiler]…[/spoiler], possibly nested or
        // left unclosed (then the rest of the comment is the spoiler).
        var SPOILER_TAG = /\[(\/?)\s*(?:спойлер|spoiler)\s*(?:=\s*"?([^"\]]*)"?)?\s*\]/gi;

        function hasSpoiler(text) {
            SPOILER_TAG.lastIndex = 0;
            return SPOILER_TAG.test(String(text || ''));
        }

        function hideSpoilers(text) {
            text = String(text || '');
            var result = '';
            var depth = 0;
            var label = '';
            var last = 0;
            var match;
            function placeholder() {
                var hint = String(label || '').replace(/[!?.\s]+$/g, '').trim();
                if (!hint || /^(?:спойлер|spoiler)$/i.test(hint)) hint = t('spoiler_label');
                return ' ' + t('spoiler_hidden').replace('{label}', hint) + ' ';
            }
            SPOILER_TAG.lastIndex = 0;
            while ((match = SPOILER_TAG.exec(text))) {
                var closing = match[1] === '/';
                if (!closing) {
                    if (depth === 0) {
                        result += text.slice(last, match.index);
                        label = match[2] || '';
                    }
                    depth += 1;
                } else if (depth > 0) {
                    depth -= 1;
                    if (depth === 0) result += placeholder();
                } else {
                    result += text.slice(last, match.index);
                }
                last = SPOILER_TAG.lastIndex;
            }
            if (depth > 0) result += placeholder();
            else result += text.slice(last);
            return result;
        }

        function cleanCommentText(text) {
            return String(text || '').replace(/\[ник\]([^[]+)\[\/ник\]/gi, '@$1').replace(/\[[^\]]+\]/g, '').replace(/\s+/g, ' ').trim();
        }

        return {
            commentsMenu: commentsMenu,
            commentReplies: commentReplies,
            commentItem: commentItem,
            emojify: emojify,
            voteMenu: voteMenu,
            revealSpoiler: revealSpoiler,
            replyTree: replyTree,
            hideSpoilers: hideSpoilers,
            cleanCommentText: cleanCommentText
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Comments = window.LampaYaniComments = {create: create};
}(window));
