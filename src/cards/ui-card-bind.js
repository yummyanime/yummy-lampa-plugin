(function (window) {
    'use strict';

    // Catalog/search card bind + open lifecycle. Decoration badges via CardRenderers
    // and opens the YummyAnime title page; its Open button leads on to the
    // native Lampa card.

    function create(deps) {
        deps = deps || {};
        var decorate = deps.decorate || function () {};
        var cardRenderElement = deps.cardRenderElement || function (element, card) {
            var render = element && element.jquery ? element : element ? $(element) : $();
            if (!render.length && card && card.render) render = $(card.render(true));
            return render;
        };
        var attachPosterFallback = deps.attachPosterFallback || function () {};
        var enrich = deps.enrich || function () {};
        var openYummyDetail = deps.openYummyDetail || function () {};
        var showYummyActions = deps.showYummyActions || function () {};

        function getYummyId(card) {
            if (!card) return null;
            return card.yani_id || card.anime_id || card.animeId ||
                card.anime && (card.anime.yani_id || card.anime.anime_id || card.anime.animeId) || null;
        }

        function hasYummyCardData(value) {
            // Do not attach YummyAnime handlers to arbitrary Lampa cards.  The
            // previous title-based check also matched native TMDB cards and left
            // Lampa trying to open a movie with an undefined id.
            return Boolean(value && (value.yani_id || value.anime_id || value.animeId ||
                value.anime && (value.anime.yani_id || value.anime.anime_id || value.anime.animeId)));
        }

        function bindYummyCard(element, card, options) {
            // Keep an explicit marker on the original Lampa card.  Some Lampa
            // versions preserve only custom fields when forwarding a card to the
            // default detail handler.
            card._yani_card = true;
            decorate(element, card);
            attachPosterFallback(element, card);
            // Some Lampa versions clone the card object after cardRender. Keep a
            // DOM-level handler as a fallback so search results remain clickable.
            var rendered = cardRenderElement(element, card);
            rendered.attr('data-yani-card-id', String(card.yani_id || ''));
            // Ratings, type/status/year and list membership on every tile.
            enrich(rendered, card);
            // The catalog grid on every list of titles. Lampa may call this
            // before the card is in its list, so look again once it is.
            var joinGrid = function () {
                if (rendered.closest('.yani-card-rails, .yani-user-lists-view, .yani-home').length) return true;
                var grid = rendered.closest('.category-full, .items-cards');
                grid.addClass('yani-card-grid');
                return grid.length > 0;
            };
            if (!joinGrid()) setTimeout(joinGrid, 0);
            // Lampa cards already have a default `hover:enter` handler. Some
            // builds attach it to an inner card element, not the rendered root.
            // Remove it from the full YummyAnime card tree: otherwise one Enter
            // can still attempt a native TMDB detail with id=undefined before our
            // resolver has chosen a real match or the YummyAnime fallback.
            rendered.add(rendered.find('*')).off('hover:enter click');
            // A title of the extension opens its YummyAnime page, never Lampa's
            // own card straight away: that one is a button on the page.
            var openCard = function () { openYummyDetail(card, false); };
            rendered.on('hover:enter.yaniOpen click.yaniOpen', function (event) {
                if (event) {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                }
                openCard();
                return false;
            });
            card.onEnter = openCard;
            card.onMenu = function () {
                if (card.yani_id) showYummyActions(card, rendered, rendered.closest('.scroll, .yani-home'));
            };
        }

        function isRenderedElement(value) {
            return Boolean(value && (value.jquery || value.nodeType ||
                (typeof HTMLElement !== 'undefined' && value instanceof HTMLElement)));
        }

        /**
         * Finds the card data and its element among the arguments Lampa passes
         * to a `cardRender` hook, whatever their order. Lampa 3.4 calls it as
         * (activity object, card data, Card instance): no DOM element is passed
         * at all, only the Card that can render one, and the activity object
         * comes first with a `title` of its own.
         */
        function cardRenderTarget(first, second, third) {
            var values = [first, second, third];
            var element = null;
            var card = null;
            values.forEach(function (value) {
                if (!value) return;
                if (isRenderedElement(value)) {
                    if (!element) element = value;
                } else if (!card && hasYummyCardData(value)) {
                    card = value;
                }
            });
            values.forEach(function (value) {
                if (!value || card) return;
                var candidate = value.card || value.object || value.data;
                if (candidate && hasYummyCardData(candidate)) card = candidate;
            });
            values.forEach(function (value) {
                if (element || !value || isRenderedElement(value) || typeof value.render !== 'function') return;
                try {
                    element = value.render(true);
                } catch (error) {
                    element = null;
                }
            });
            return {card: card, element: element};
        }

        function bindYummyCardRender(first, second, third, options) {
            var target = cardRenderTarget(first, second, third);
            if (!target.card || !target.element) return;
            bindYummyCard(target.element, target.card, options);
        }

        function bindRecommendedCardRender(first, second, third) {
            bindYummyCardRender(first, second, third, {openYummyDetail: true});
        }

        return {
            getYummyId: getYummyId,
            hasYummyCardData: hasYummyCardData,
            bindYummyCard: bindYummyCard,
            bindYummyCardRender: bindYummyCardRender,
            bindRecommendedCardRender: bindRecommendedCardRender,
            cardRenderTarget: cardRenderTarget
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.CardBind = window.LampaYaniCardBind = {
        create: create
    };
}(window));
