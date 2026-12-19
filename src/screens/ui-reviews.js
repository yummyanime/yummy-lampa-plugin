(function (window) {
    'use strict';

    // Reviews of a title: the best ones on the title page, and one review on a
    // screen of its own (component yani_review) to read with the remote.

    var PAGE_SIZE = 20;
    var SHOWN_AT_FIRST = 3;
    // A longer paragraph would not fit the screen and could not be scrolled.
    var BLOCK_LENGTH = 600;

    function response(payload) {
        return payload && payload.response !== undefined ? payload.response : payload;
    }

    function blocksOf(html) {
        return LampaYaniNews.contentBlocks(html);
    }

    // Cuts a long paragraph after a sentence, or after a word.
    function splitText(text, limit) {
        var parts = [];
        text = String(text || '');
        while (text.length > limit) {
            var head = text.slice(0, limit);
            var cut = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '), head.lastIndexOf('… '));
            if (cut < limit / 3) cut = head.lastIndexOf(' ');
            if (cut <= 0) cut = limit - 1;
            parts.push(text.slice(0, cut + 1).trim());
            text = text.slice(cut + 1).trim();
        }
        if (text) parts.push(text);
        return parts;
    }

    function normalizeReview(review) {
        review = review || {};
        var rating = review.rating || {};
        var likes = review.likes || {};
        var category = rating.category || {};
        // The server's own preview may end in the middle of its markup.
        var html = review.text_html || String(review.text_preview || '').replace(/\s*true<\/p>\s*$/, '</p>');
        return {
            id: review.review_id,
            animeId: review.anime_id,
            author: review.author && review.author.nickname || review.nickname || '',
            date: Number(review.create_date) || 0,
            score: Number(rating.average) || 0,
            categories: Object.keys(category).filter(function (name) { return name.trim() && Number(category[name]) > 0; }).map(function (name) {
                return {name: name.trim(), score: Number(category[name])};
            }),
            likes: Number(likes.likes) || 0,
            dislikes: Number(likes.dislikes) || 0,
            vote: Number(likes.vote) || 0,
            views: Number(review.views) || 0,
            html: html
        };
    }

    function list(payload) {
        var value = response(payload);
        var rows = Array.isArray(value) ? value : value && value.reviews || [];
        return rows.map(normalizeReview).filter(function (review) { return review.id; });
    }

    function excerpt(review) {
        var text = blocksOf(review.html).filter(function (block) { return block.text; }).map(function (block) { return block.text; }).join(' ');
        return text.length > 320 ? text.slice(0, 320).replace(/\s+\S*$/, '') + '…' : text;
    }

    function dateText(review, locale) {
        return review.date ? new Date(review.date * 1000).toLocaleDateString(locale()) : '';
    }

    function statsText(review) {
        return [
            review.likes || review.vote > 0 ? '👍 ' + review.likes : '',
            review.dislikes || review.vote < 0 ? '👎 ' + review.dislikes : ''
        ].filter(Boolean).join(' · ');
    }

    function open(review, title, t) {
        Lampa.Activity.push({
            url: 'yani/review/' + review.id,
            title: 'YummyAnime · ' + t('review'),
            component: 'yani_review',
            review_id: review.id,
            anime_title: title || ''
        });
    }

    /**
     * The section on the title page. Nothing is drawn for a title without
     * reviews. deps: t, locale, bind (focus and scroll), navigate (joins rows
     * added later to the page's navigation), focus, alive.
     */
    function inline(cardData, container, deps) {
        var t = deps.t;
        var total = Number(cardData.yani_reviews_count) || 0;
        if (!total) return Promise.resolve(0);
        return LampaYaniApi.reviews(cardData.yani_id, PAGE_SIZE, 0).then(function (payload) {
            var reviews = list(payload);
            if (!reviews.length || !deps.alive()) return 0;
            var rows = $('<div class="yani-detail__comments-list"></div>');
            var offset = reviews.length;
            container.addClass('yani-detail__comments');
            container.append($('<div class="yani-detail__comments-title"></div>').text(t('reviews_title') + ' (' + Math.max(total, reviews.length) + ')'), rows);

            function attach(row) {
                rows.append(row);
                deps.bind(row);
                deps.navigate(row);
                return row;
            }

            function reviewRow(review) {
                var row = $('<div class="yani-detail__comment yani-detail__review selector"></div>').attr('data-yani-focus-key', 'review:' + review.id);
                var head = $('<div class="yani-detail__review-head"></div>');
                if (review.score) head.append($('<span class="yani-detail__review-score"></span>').text(review.score + '/10'));
                head.append($('<span></span>').text([review.author || t('user'), dateText(review, deps.locale)].filter(Boolean).join(' · ')));
                row.append(head, $('<div class="yani-detail__review-text"></div>').text(excerpt(review)));
                var stats = statsText(review);
                if (stats) row.append($('<div class="yani-detail__comment-stats"></div>').text(stats));
                row.on('hover:enter click.yaniReview', function () { open(review, cardData.title, t); });
                return attach(row);
            }

            function moreRow(waiting) {
                if (!waiting.length && offset >= total) return;
                var row = $('<div class="yani-detail__comment selector"></div>').attr('data-yani-focus-key', 'review:more').text(t('load_more'));
                var loading = false;
                row.on('hover:enter click.yaniReview', function () {
                    if (loading) return;
                    loading = true;
                    var next = waiting.length ? Promise.resolve(waiting) : LampaYaniApi.reviews(cardData.yani_id, PAGE_SIZE, offset).then(function (answer) {
                        var page = list(answer);
                        // An empty page ends the list whatever the counter says.
                        offset = page.length ? offset + page.length : total;
                        return page;
                    });
                    next.then(function (page) {
                        if (!deps.alive()) return;
                        var previous = row.prev('.selector');
                        row.remove();
                        var added = page.map(reviewRow);
                        moreRow([]);
                        deps.focus(added[0] || previous);
                    }).catch(function (error) {
                        loading = false;
                        console.warn('[YummyAnime Reviews] Next page failed', error);
                        Lampa.Noty.show(t('reviews_error'));
                    });
                });
                attach(row);
            }

            reviews.slice(0, SHOWN_AT_FIRST).forEach(reviewRow);
            moreRow(reviews.slice(SHOWN_AT_FIRST));
            return reviews.length;
        }).catch(function (error) {
            console.warn('[YummyAnime Reviews]', error);
            return 0;
        });
    }

    // One review. Every paragraph can take focus, so the remote walks the
    // text and the scroll follows it.
    function create(object, deps) {
        var t = deps.t;
        var scroll = new Lampa.Scroll({mask: true, over: true, step: 250});
        var html = $('<div class="yani-notifications yani-news yani-review"></div>');
        var content = $('<div class="yani-notifications__content"></div>');
        var last = null;
        var destroyed = false;
        scroll.minus();

        function focusable(element) {
            LampaYaniNavigation.bindFocus(element, scroll, {set last(value) { last = value; }});
            return element;
        }

        function attach(self) {
            if (!scroll.render().parent().length) {
                scroll.append(content);
                html.append(scroll.render(true));
                if (Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(html);
            }
            self.activity.loader(false);
            self.activity.toggle();
        }

        function picture(url) {
            var image = $('<img class="yani-news__image">').attr({src: url, alt: '', loading: 'lazy'});
            image.on('error', function () {
                // The block stays when it has the focus, or the remote is lost.
                var block = image.closest('.yani-news__picture');
                image.remove();
                if (block[0] !== last) block.remove();
            });
            return image;
        }

        function voteButtons(review) {
            var box = $('<div class="yani-review__votes"></div>');
            var busy = false;
            var buttons = [1, -1].map(function (action) {
                var button = focusable($('<div class="yani-review__vote selector"></div>'));
                button.on('hover:enter click.yaniReview', function () {
                    if (busy) return;
                    if (!deps.signedIn()) return Lampa.Noty.show(t('review_vote_login'));
                    var next = review.vote === action ? 0 : action;
                    busy = true;
                    LampaYaniApi.reviewVote(review.id, next).then(function (payload) {
                        var result = response(payload) || {};
                        if (result.likes !== undefined) review.likes = Number(result.likes) || 0;
                        if (result.dislikes !== undefined) review.dislikes = Number(result.dislikes) || 0;
                        review.vote = next;
                        update();
                    }).catch(function () {
                        Lampa.Noty.show(t('review_vote_error'));
                    }).then(function () { busy = false; });
                });
                box.append(button);
                return button;
            });
            function update() {
                buttons[0].text('👍 ' + t('comment_like') + ' · ' + review.likes).toggleClass('is-mine', review.vote > 0);
                buttons[1].text('👎 ' + t('comment_dislike') + ' · ' + review.dislikes).toggleClass('is-mine', review.vote < 0);
            }
            update();
            return box;
        }

        function draw(review) {
            var head = $('<div class="yani-review__head selector"></div>');
            var title = review.animeTitle || object.anime_title;
            head.append($('<div class="yani-notifications__title"></div>').text(title ? t('review') + ' · ' + title : t('review')));
            head.append($('<div class="yani-notifications__subtitle"></div>').text([review.author, dateText(review, deps.locale)].filter(Boolean).join(' · ')));
            if (review.score || review.categories.length) {
                var scores = $('<div class="yani-review__scores"></div>');
                if (review.score) scores.append($('<span class="yani-detail__review-score"></span>').text(review.score + '/10'));
                review.categories.forEach(function (item) {
                    scores.append($('<span class="yani-review__score"></span>').text(item.name + ' ' + item.score));
                });
                head.append(scores);
            }
            var article = $('<div class="yani-news__article"></div>');
            blocksOf(review.html).forEach(function (block) {
                if (block.image) {
                    article.append(focusable($('<div class="yani-news__block yani-news__picture selector"></div>')).append(picture(block.image)));
                    return;
                }
                splitText(block.text, BLOCK_LENGTH).forEach(function (text) {
                    article.append(focusable($('<div class="yani-news__block selector"></div>')).text(text));
                });
            });
            article.append(voteButtons(review));
            content.empty().append(focusable(head), article);
        }

        function load(self) {
            LampaYaniApi.review(object.review_id).then(function (payload) {
                if (destroyed) return;
                var raw = response(payload) || {};
                var review = normalizeReview(raw);
                if (!review.id) throw new Error('Empty review response');
                review.animeTitle = raw.anime && raw.anime.title || '';
                last = null;
                draw(review);
                attach(self);
            }).catch(function (error) {
                if (destroyed) return;
                console.error('[YummyAnime Reviews]', error);
                var state = LampaYaniSectionState.create({t: t});
                state.show('offline', {title: t('reviews_error'), focusable: true, skeleton: 'list', onRetry: function () {
                    self.activity.loader(true);
                    load(self);
                }});
                state.root.removeAttr('hidden');
                last = null;
                content.empty().append(focusable(state.root));
                attach(self);
            });
        }

        return {
            create: function () {
                this.activity.loader(true);
                load(this);
            },
            start: function () {
                Lampa.Controller.add('content', {
                    toggle: function () {
                        Lampa.Controller.collectionSet(scroll.render(), false, true);
                        Lampa.Controller.collectionFocus(last || scroll.render().find('.selector').first()[0] || false, scroll.render(), true);
                    },
                    left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('menu'); },
                    right: function () { if (Navigator.canmove('right')) Navigator.move('right'); },
                    up: function () { if (Navigator.canmove('up')) Navigator.move('up'); else Lampa.Controller.toggle('head'); },
                    down: function () { LampaYaniNavigation.moveDown(scroll); },
                    back: deps.goBack
                });
                Lampa.Controller.toggle('content');
            },
            pause: function () {},
            stop: function () {},
            render: function (js) { return js ? html[0] : html; },
            destroy: function () { destroyed = true; scroll.destroy(); html.remove(); }
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Reviews = window.LampaYaniReviews = {
        create: create,
        inline: inline,
        open: open,
        list: list,
        normalizeReview: normalizeReview,
        excerpt: excerpt,
        splitText: splitText
    };
}(window));
