(function (window) {
    'use strict';

    // Site news of YummyAnime (`/posts?category=site_news`): a list, and one
    // post on a screen of its own. The list borrows the notifications look.

    var PAGE_SIZE = 20;

    function response(payload) {
        return payload && payload.response !== undefined ? payload.response : payload;
    }

    function decodeEntities(value) {
        return String(value || '')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;|&apos;/gi, "'")
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&#(\d+);/g, function (match, code) { return String.fromCharCode(Number(code)); })
            .replace(/&amp;/gi, '&');
    }

    function imageUrl(value) {
        var url = String(value || '').trim();
        if (!url) return '';
        return url.indexOf('//') === 0 ? 'https:' + url : url;
    }

    function normalizePost(post) {
        post = post || {};
        return {
            id: post.id,
            title: decodeEntities(post.title || ''),
            date: Number(post.created_at || 0),
            author: post.user && post.user.nickname || '',
            preview: decodeEntities(post.content_preview || '').replace(/\s+/g, ' ').trim(),
            image: imageUrl(post.preview_image),
            content: post.content || ''
        };
    }

    function posts(payload) {
        var value = response(payload);
        return (Array.isArray(value) ? value : []).map(normalizePost).filter(function (post) { return post.id && post.title; });
    }

    /**
     * The post's HTML as blocks to draw: {text} for a paragraph, {image} for a
     * picture. Markup is dropped, never inserted: the text is the site's.
     */
    function contentBlocks(html) {
        var blocks = [];
        var marked = String(html || '')
            .replace(/<img[^>]*\ssrc=["']([^"']+)["'][^>]*>/gi, function (match, src) { return '\n\u0001' + src + '\n'; })
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<\/(p|div|h\d|li|blockquote)\s*>/gi, '\n')
            .replace(/<li[^>]*>/gi, '• ')
            .replace(/<[^>]*>/g, '');
        decodeEntities(marked).split('\n').forEach(function (line) {
            var text = line.replace(/[ \t ]+/g, ' ').trim();
            if (!text) return;
            if (text.charAt(0) === '\u0001') blocks.push({image: imageUrl(text.slice(1))});
            else blocks.push({text: text});
        });
        return blocks;
    }

    function create(object, deps) {
        var t = deps.t;
        var scroll = new Lampa.Scroll({mask: true, over: true, step: 250});
        var html = $('<div class="yani-notifications yani-news"></div>');
        var content = $('<div class="yani-notifications__content"></div>');
        var list = $('<div class="yani-notifications__list"></div>');
        var last = null;
        var destroyed = false;
        var offset = 0;
        scroll.minus();

        function focusable(element) {
            LampaYaniNavigation.bindFocus(element, scroll, {set last(value) { last = value; }});
            return element;
        }

        function refreshFocus(preferred) {
            setTimeout(function () {
                if (destroyed) return;
                var collection = scroll.render();
                var target = preferred || (last && last.offsetParent !== null ? last : collection.find('.selector').first()[0]);
                if (target) last = target;
                Lampa.Controller.collectionSet(collection, false, true);
                Lampa.Controller.collectionFocus(target || false, collection, true);
            }, 0);
        }

        // Some TVs cannot decode the site's AVIF pictures: those are hidden.
        function picture(url, className) {
            var image = $('<img>').addClass(className).attr({src: url, alt: '', loading: 'lazy'});
            image.on('error', function () { image.closest('.yani-news__picture, .yani-notification__visual').remove(); image.remove(); });
            return image;
        }

        function hero(title, subtitle) {
            var box = $('<div class="yani-notifications__hero"></div>');
            var identity = $('<div class="yani-notifications__identity"></div>');
            identity.append($('<div class="yani-notifications__hero-icon"></div>').html('<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/></svg>'));
            var copy = $('<div></div>');
            copy.append($('<span class="yani-notifications__eyebrow"></span>').text('YUMMYANIME'));
            copy.append($('<div class="yani-notifications__title"></div>').text(title));
            if (subtitle) copy.append($('<div class="yani-notifications__subtitle"></div>').text(subtitle));
            identity.append(copy);
            return box.append(identity);
        }

        function attach(self) {
            if (!scroll.render().parent().length) {
                scroll.append(content);
                html.append(scroll.render(true));
                if (Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(html);
            }
            self.activity.loader(false);
            self.activity.toggle();
            refreshFocus();
        }

        function stateBlock(kind, title, onRetry) {
            var state = LampaYaniSectionState.create({t: t});
            state.show(kind, {title: title, onRetry: onRetry, focusable: true, skeleton: 'list'});
            state.root.removeAttr('hidden');
            return focusable(state.root);
        }

        function postItem(post) {
            var item = focusable($('<div class="yani-notification yani-notification--news is-actionable selector"></div>'));
            var visual = $('<div class="yani-notification__visual"></div>');
            if (post.image) {
                item.addClass('yani-notification--has-poster');
                visual.addClass('yani-notification__visual--poster').append(picture(post.image, ''));
            } else {
                visual.html('<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/></svg>');
            }
            var body = $('<div class="yani-notification__body"></div>');
            var meta = $('<div class="yani-notification__meta"></div>');
            meta.append($('<span class="yani-notification__kind"></span>').text(t('site_news')));
            if (post.date) meta.append($('<span class="yani-notification__date"></span>').text(deps.formatDate(post.date)));
            body.append(meta, $('<div class="yani-notification__title"></div>').text(post.title));
            if (post.preview) body.append($('<div class="yani-notification__text"></div>').text(post.preview));
            item.append($('<span class="yani-notification__dot"></span>'), visual, body, $('<span class="yani-notification__chevron">›</span>'));
            item.on('hover:enter click.yaniNews', function () {
                Lampa.Activity.push({url: 'yani/news/' + post.id, title: 'YummyAnime · ' + t('site_news'), component: 'yani_news', post_id: post.id, post_title: post.title});
            });
            return item;
        }

        function appendPage(items) {
            list.find('.yani-notifications__more').remove();
            items.forEach(function (post) { list.append(postItem(post)); });
            if (!list.children('.yani-notification').length) list.append(stateBlock('empty', t('site_news_empty')));
            if (items.length < PAGE_SIZE) return;
            var more = focusable($('<div class="yani-notifications__more selector"></div>'));
            more.append('<span>＋</span>', $('<strong></strong>').text(t('notifications_more')));
            more.on('hover:enter click.yaniNewsMore', function () {
                var previous = more.prev('.selector')[0];
                more.addClass('loading');
                deps.posts(PAGE_SIZE, offset).then(function (payload) {
                    var page = posts(payload);
                    offset += page.length;
                    appendPage(page);
                    refreshFocus(previous);
                }).catch(function (error) {
                    more.removeClass('loading');
                    console.warn('[YummyAnime News] Next page failed', error);
                });
            });
            list.append(more);
        }

        function loadList(self) {
            offset = 0;
            list.empty().append(stateBlock('loading'));
            deps.posts(PAGE_SIZE, 0).then(function (payload) {
                if (destroyed) return;
                var page = posts(payload);
                offset = page.length;
                list.empty();
                appendPage(page);
                attach(self);
            }).catch(function (error) {
                if (destroyed) return;
                console.error('[YummyAnime News]', error);
                list.empty().append(stateBlock('offline', t('site_news_error'), function () { loadList(self); refreshFocus(); }));
                attach(self);
            });
        }

        // One post. Every paragraph can take focus, so the remote walks the
        // text and the scroll follows it.
        function loadPost(self) {
            var article = $('<div class="yani-news__article"></div>');
            content.append(hero(object.post_title || t('site_news')), article);
            article.append(stateBlock('loading'));
            deps.post(object.post_id).then(function (payload) {
                if (destroyed) return;
                var post = normalizePost(response(payload));
                article.empty();
                var meta = [post.date ? deps.formatDate(post.date) : '', post.author].filter(Boolean).join(' · ');
                if (meta) content.find('.yani-notifications__subtitle').remove().end().find('.yani-notifications__title').after($('<div class="yani-notifications__subtitle"></div>').text(meta));
                var blocks = contentBlocks(post.content);
                if (!blocks.length && post.preview) blocks.push({text: post.preview});
                blocks.forEach(function (block) {
                    var node = focusable($('<div class="yani-news__block selector"></div>'));
                    if (block.image) node.addClass('yani-news__picture').append(picture(block.image, 'yani-news__image'));
                    else node.text(block.text);
                    article.append(node);
                });
                attach(self);
            }).catch(function (error) {
                if (destroyed) return;
                console.error('[YummyAnime News]', error);
                article.empty().append(stateBlock('offline', t('site_news_error'), function () {
                    content.empty();
                    loadPost(self);
                }));
                attach(self);
            });
        }

        return {
            create: function () {
                this.activity.loader(true);
                if (object.post_id) return loadPost(this);
                content.append(hero(t('site_news'), t('site_news_subtitle')), list);
                loadList(this);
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
    window.LampaYani.News = window.LampaYaniNews = {
        create: create,
        posts: posts,
        normalizePost: normalizePost,
        contentBlocks: contentBlocks
    };
}(window));
