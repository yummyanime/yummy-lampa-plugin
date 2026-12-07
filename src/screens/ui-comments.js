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
                } : null, null, navigation);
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

        function renderCommentList(title, comments, onMore, onBack, navigation) {
            navigation = navigation || transientNavigationSnapshot();
            var items = comments.map(commentItem);
            if (onMore) items.push({title: t('load_more'), load_more: true});
            var params = {
                title: title,
                items: items,
                onSelect: function (item) {
                    if (item.load_more) return onMore();
                    // The first OK on a comment with a spoiler opens the spoiler.
                    if (item.spoiler && revealSpoiler(item.comment)) {
                        setTimeout(function () {
                            renderCommentList(title, comments, onMore, onBack, navigation);
                        }, 0);
                        return;
                    }
                    if (item.comment && Number(item.comment.children_count) > 0) {
                        return commentReplies(item.comment, 0, [], function () {
                            // Lampa closes the current Select after onBack. Reopen
                            // the parent on the next turn so that it is not removed
                            // together with the child dialog.
                            setTimeout(function () {
                                renderCommentList(title, comments, onMore, onBack, navigation);
                            }, 0);
                        }, navigation);
                    }
                }
            };
            if (onBack) params.onBack = onBack;
            showYummySelect(params, navigation);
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
            if (Number(comment.likes) > 0) stats.push('♥ ' + comment.likes);
            if (Number(comment.dislikes) > 0) stats.push('−' + comment.dislikes);
            if (Number(comment.children_count) > 0) stats.push('↳ ' + comment.children_count + ' ' + t('replies'));
            if (spoiler) stats.push(t('spoiler_reveal_hint'));
            return {
                title: branch + author + (date ? ' · ' + date : '') + ': ' + text,
                subtitle: stats.join(' · '),
                comment: comment,
                spoiler: spoiler
            };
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
            revealSpoiler: revealSpoiler,
            replyTree: replyTree,
            hideSpoilers: hideSpoilers,
            cleanCommentText: cleanCommentText
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Comments = window.LampaYaniComments = {create: create};
}(window));
