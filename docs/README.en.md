# Lampa YummyAnime Extension — Documentation

The official YummyAnime plugin for Lampa, powered by the YummyAnime (Yani) API.

Official website: [yummyani.me](https://yummyani.me)

This is the technical documentation. For installation and everyday use, see the [README](../README.md) ([Русский](README.ru.md), [Українська](README.uk.md)) or the [illustrated guide](https://yummyanime.github.io/yummy-lampa-plugin/guide/).

![YummyAnime home dashboard](../assets/yummyanime-home.webp)

![YummyAnime title page](../assets/yummyanime-title.webp)

![Playback browser: source, dubbing and episode](../assets/yummyanime-watch.webp)

![YummyAnime schedule](../assets/yummyanime-schedule.webp)

![YummyAnime rows and the anime search button in Lampa's Anime section](../assets/yummyanime-lampa-anime.webp)

![YummyAnime rating and button on a regular Lampa card](../assets/yummyanime-lampa-card.webp)

## MVP features

- anime catalog;
- genre catalog;
- title search;
- ongoing schedule;
- Yani ratings and a top-rated section;
- Yani account login;
- rating anime from 1 to 10;
- favorites and user lists;
- a dedicated My Lists section with recent horizontal rows for signed-in users;
- a self-check in the settings: every service the plugin uses (API, sign-in, AniLiberty, AnimeVost, skip marks, resolver server, CORS proxy, live notifications, Kodik frames) is checked from the device itself;
- light mode for weak TV boxes: no blur, animation, background artwork or episode previews; on "Auto" it follows Lampa's own Lite version and the device's memory and cores;
- instant notifications over YummyAnime's live connection (the one its website keeps open), with the unread count checked every 5 minutes when it is unavailable;
- live updates of the open title page: a list, favourite or rating changed on the website or another device shows at once over the same connection;
- Kodik frames as episode previews when nothing else has one: read directly on Android, elsewhere through the resolver server (1.4.0) or your own CORS proxy;
- reviews of a title: the most liked ones on the title page, each opened on a screen of its own with its scores; like or dislike when signed in (no writing);
- viewing comments, with spoilers hidden until a comment is selected, replies shown as a tree and emoji drawn as on the site (the YummyAnime pack from the site, other emoji from Twemoji, CC BY 4.0, via jsDelivr); a long OK on a comment likes or dislikes it when signed in;
- dubbing and source selection, then playback in the internal Lampa player, an external Android player or the LG system player;
- per-source visibility toggles so Kodik, VK, Alloha, CVH, Sibnet, Aksor, AniLiberty, AnimeVost, YummyPlayer, AniDub, Amedia, SameBand, Animebesst and AnimeOn can be hidden from the dubbing list; CVH is enabled by default on Android, Android TV and LG WebOS, while Alloha and YummyPlayer remain disabled by default;
- preferred-player setting: ask every time, internal Lampa player, or an external one (the app chooser on Android, the system player on LG webOS); locked to internal Lampa on other platforms;
- blocking Alloha in media players when no direct stream is available, with a clear Lampac warning;
- optional self-hosted Lampac resolution of Alloha sources into direct HLS;
- self-hosted resolver service in `server/` that serves Alloha as a plain HLS stream;
- opening and ending skipping in the internal player: YummyAnime's own marks on the video first, then the marks of another dubbing with the same runtime, then AniSkip;
- a trust setting for automatic skipping (all marks, or only YummyAnime's own; the others are then offered as a button), the opening and ending drawn as bands on the player timeline, and a diagnostics screen showing what each source answered;
- separate delays for skipping openings and endings, counting down on the skip button; Back cancels the skip;
- recaps of the previous episode skipped along with openings and endings when AniSkip knows them (a setting; always on in marathon mode);
- skip statistics on the diagnostics screen: openings, endings and recaps skipped and the time saved, with a reset;
- works next to the [Anime4K plugin for Lampa](https://github.com/k1gs/lampa--anime4k-plugin), which upscales the internal player's picture without interfering with skipping or auto-next;
- marathon mode: episodes back to back with openings and endings skipped at once; in an external Android player the next episode opens when the previous one was played to the end;
- YummyAnime in the “Watch” menu of a regular Lampa anime card, next to the other sources, opening the YummyAnime title page;
- after the last released episode, one question per title: rate a finished title, or subscribe to new episodes of an ongoing one;
- the external Android player reports back: a played-to-the-end episode is recorded as watched, a stopped one at its position, and a late result of an earlier launch changes nothing;
- AniLibria dubbing straight from AniLiberty (HLS up to 1080p with opening marks) when YummyAnime links the release or a search finds it with the same MyAnimeList or Shikimori id; its progress stays on the device;
- AnimeVost dubbing straight from AnimeVost (MP4 in 720p and 480p) when they have a release with the same name and year; its progress stays on the device;
- with the self-hosted resolver running, dubbing from the AniDub, Amedia, SameBand and Animebesst sites: the resolver finds the title by name and year and serves the episodes as HLS; these Russian sites are used with a Russian or English interface, not with Ukrainian; AnimeVost follows the same rule;
- with the resolver running and a Ukrainian interface, Ukrainian dubbings from the AnimeOn catalogue played through Ashdi, matched by the MyAnimeList id and offered only when Ashdi serves the resolver's country;
- automatic next-episode playback with its stream resolved in advance, also after an external Android player played an episode to the end;
- YummyAnime ratings coloured by score (red below 5, amber from 5 to 7, green from 7) on cards, the title page, the schedule and Lampa's own full card; can be turned off;
- YummyAnime button on standard Lampa cards (a Kinopoisk, Shikimori or MyAnimeList id on the card looks the title up directly through the catalog id filters) and Online registration when that module is available;
- all video sources and dubbings returned by the YummyAnime API (filtered by the Show sources settings);
- local playback history, one-click resume, episode duration and view counts;
- optional automatic internal-player progress synchronization for authorized YummyAnime users, with manual account-page sync when disabled;
- standard Lampa detail cards for matched YummyAnime catalog and schedule entries;
- a Watch History section built from local and account history, newest first, finished titles marked Watched; a long OK press removes a title until it is watched again;
- progress of anime watched in Lampa through other sources is picked up from Lampa's own timeline and added to the YummyAnime history and, with automatic sync on, to the account (first season of a series; `Use progress from Lampa` setting);
- YummyAnime actions and correctly normalized read-only comments on standard Lampa cards;
- paginated comments and nested read-only reply threads;
- YummyAnime service status with availability, latency and per-service history;
- Russian, English and Ukrainian extension interface;
- a compact Available translations panel on title details, with separate voice-team and subtitle lists and no source-name or duplicate clutter;
- posters, titles, year, rating and description;
- rating-service logos on cards and detail pages;
- alternative poster sources through Jikan, Shikimori and AniList;
- opening the selected anime in Lampa search;
- modular structure for future development.

## Installation

1. Add the production URL below to the Lampa extensions section. The `index.js` in the repository root only loads the production build, for installations made with its address.
2. The extension uses the built-in public application key for YummyAnime for Lampa.

Install the bundled file from GitHub Pages. There are two URLs:

Production — a verified release. The URL stays the same; a serious bug is rolled back by promoting an earlier git tag.

`https://yummyanime.github.io/yummy-lampa-plugin/stable/index.js`

Test — the latest `main` build, including changes that are not a production release yet. The URL stays the same.

`https://yummyanime.github.io/yummy-lampa-plugin/dist/index.js`

Verified versions are tagged `vX.Y.Z`. Preparing files and tagging the committed release are separate steps, so a tag cannot point to the previous build:

```
node scripts/release.js
git add CHANGELOG.md README.md docs/README.en.md src/core/config.js dist/index.js stable/index.js stable.json
git commit -m "Release vX.Y.Z"
node scripts/release.js --tag
git push origin main --follow-tags
```

To roll the production channel back to an existing tag:

```
node scripts/release.js --promote 0.41.38
```

The `Status` tile on the YummyAnime home screen shows YummyStatus history for three hours, one day, one week or one month. YummyStatus has no CORS, so the data comes from an hourly copy (`statusSnapshotUrl` in `src/core/config.js`); the screen also shows a QR code of the live page. When the copy is unavailable or older than six hours, the tile opens a link and a QR code to [YummyStatus](https://yummystatus.me/).

GitHub Pages is deployed for a release, a change of the guide or other site pages, and once a week with the new id table. Other commits are only checked. To publish the current test bundle sooner, run "Deploy YummyAnime plugin to GitHub Pages" by hand on the Actions page.

## Authorization

Create a YummyAnime account at `https://en.yummyani.me/`. To sign in to the plugin, use your YummyAnime login or email and password under `Settings → YummyAnime → Sign in to YummyAnime`.

The password is used only for sign-in and is not stored by the plugin. After successful authorization, the plugin stores and automatically refreshes the personal Bearer token.

## API

The extension uses:

- `GET /anime` — catalog and filters;
- `GET /anime/genres` — genres.
- `GET /anime/{id}/videos` — available dubbings, episodes and iframe players.

When `api.yani.tv` does not answer, public data is read from the mirror `old.yummy-ani.me/api`. The mirror's CORS rules allow only plain requests, so it receives no token or application key: signing in, lists, ratings and progress need the main address, and changes wait in a queue until it is back.

Search is passed through the `q` parameter. The public application key is sent in the `X-Application` header. After login, the user's personal Bearer token is sent separately for authorized requests. The extension does not create YummyAnime applications automatically.

## Project structure

Sources are grouped by area and concatenated by `build.js` into `dist/index.js` in a fixed order:

- `src/core/` — configuration, localization, authorization, the API client and catalog data;
- `src/playback/` — stream resolution, the playback menu, the internal-player watcher, playback history, the embedded player and trailers;
- `src/cards/` — the card model, rendering and bindings, card rails and native Lampa card integration;
- `src/home/` — the home screen sections and insights;
- `src/screens/` — title details, search, schedule, catalog controls, collections, lists, notifications and other screens;
- `src/ui/` — shared interface helpers: utilities, the sidebar menu, navigation and section state;
- `src/ui.js` — the main UI module that wires the rest together.

Key files:

- `index.js` — loads the production build for installations that use the repository root address;
- `src/core/api.js` — Yani API client;
- `src/core/api-mirror.js` — read-only fallback to YummyAnime's mirror while `api.yani.tv` does not open;
- `src/core/catalog.js` — catalog module;
- `src/core/config.js` — configuration;
- `src/core/storage.js` — saved JSON on top of `Lampa.Storage`: reading, deleting and clean-up;
- `src/core/i18n.js` — Russian, English and Ukrainian localization;
- `src/screens/ui-reviews.js` — reviews on the title page and the reading screen;
- `src/screens/ui-detail.js` — title details, translations, ratings, lists, recommendations and comments;
- `src/ui.js` — Lampa integration;
- `src/playback/stream-resolver.js` — direct Kodik, CVH, Aksor, Sibnet, Rutube and VK stream resolution;
- `src/playback/yani-resolver.js` — client for the self-hosted resolver service in `server/`;
- `src/playback/embedded-remote.js` — remote control of the embedded Kodik and Alloha players on webOS and Tizen;
- `src/playback/webos-player.js` — launch of the LG system player: media type, player app of this webOS version, failed launches;
- `src/playback/lampac-resolver.js` — optional self-hosted Lampac adapter for Alloha;
- `server/` — service that turns an Alloha player page into a plain HLS stream;
- `style.css` — styles;
- `CHANGELOG.md` — Keep a Changelog categories; `.githooks/pre-commit` folds `###` sections under `[Unreleased]` (`git config core.hooksPath .githooks`).

## Sources vs players

The extension treats two different things separately:

| Concept | Meaning | Examples |
| --- | --- | --- |
| **Source** | Video service / aggregator that provides the stream or embed | Kodik, VK, Alloha, CVH, Sibnet, Aksor, AniLiberty, AnimeVost, AniDub, Amedia, SameBand, Animebesst, AnimeOn |
| **Player** | Where the direct stream is actually played | Internal Lampa player, external Android player, LG system player |

In settings:

1. **Show sources** — toggles for Kodik, VK, Alloha, CVH, Sibnet, Aksor, AniLiberty, AnimeVost, AniDub, Amedia, SameBand, Animebesst and AnimeOn. VK is enabled by default and supported wrapper pages are resolved into direct MP4/HLS streams. CVH is resolved into direct MP4 qualities and defaults to enabled on Android, Android TV and LG WebOS; other platforms keep it opt-in. CVH refuses its stream links to Lampa's own address (HTTP 403), so on LG webOS and in a browser the CVH page of the YummyAnime site opens instead and is driven with the remote. The site allows that page in frames of web pages only (`frame-ancestors *` does not cover `file:`), so where Lampa runs from a file:// page - the LG webOS app - CVH is off by default and says it cannot open; `frame-ancestors * file:` on the site's iframeCVH.html would let it play there. Alloha remains disabled by default. AniLiberty is enabled by default and appears only for titles that have its release. Disabled sources are omitted from the dubbing list when you press Watch.
2. **Preferred player** — ask every time, internal Lampa player, or an external one: an Android app or the LG system player.

The preferred-player setting can be changed on Android and LG webOS. On every other platform it is locked to the internal Lampa player, and external playback is never offered. In the LG system player auto-next, opening skipping and progress recording do not work, and VK always opens in the internal player.

On Android the external option opens the system’s installed-app chooser. Lampa does not expose a list of installed packages to the extension, so individual apps such as MX Player or VLC cannot be enumerated in settings.

When watching, the voice menu is titled **Choose dubbing and source**. Each row shows the dubbing team and the source name.

Moon pages are resolved directly only on Android, where Lampa's native request layer can supply the required Referer and Origin headers. WebOS and browser builds retain the embedded Moon player. Mikai discovery is not included because its availability service requires a private application signature; embedding it in plugin JavaScript would expose that credential.

## Playback and sources such as Alloha

Lampa's internal player and external Android players need a direct video stream, usually HLS (`.m3u8`), DASH, MP4, or WebM. Most sources can provide one. Sources such as Alloha may instead return a protected web player (an iframe), which is a web page rather than a playable video link. Sending that page to Lampa, VLC, Kodi, or another media player results in an error or a black screen.

Direct HLS/DASH/MP4/WebM URLs can be played in Lampa or handed to an external Android player. Choose the behavior under `Settings → YummyAnime → Preferred player`.

Alloha is different from an ordinary direct-stream source. Its API may return a protected player page (iframe) instead of a reusable media URL. The page and its manifest depend on short-lived tokens, request headers, and an active player session. An iframe URL is therefore not a video link and cannot be handed directly to Lampa, Kodi, VLC, or another media player. Doing so normally produces an unsupported-source error or a black screen.

The extension handles Alloha in this order:

1. **Resolver server** (`Settings → YummyAnime → YummyAnime resolver server`) — the service in [`server/`](../server/README.md) keeps the required player session and proxies the selected episode and dubbing as a direct HLS stream.
2. **Lampac server** (`Settings → YummyAnime → Lampac server`) — looks the title up again by its external IDs and returns a direct stream when a match exists. Anime matching is not guaranteed.
3. **Source web player** — the `Alloha: source web player` switch, disabled by default. It opens the original Alloha web player inside Lampa without a companion app. This mode has no Lampa timeline or external-player handoff, and progress is tracked only on LG webOS and Samsung Tizen (see below).

On LG webOS and Samsung Tizen the embedded Kodik and Alloha players are driven with the remote (`src/playback/embedded-remote.js`): OK pauses, Left and Right seek, Back leaves. They report their position back, so progress is saved and auto-next works there too. Other platforms keep the source page's own controls.

When a direct-stream adapter and the source web player are both available, a TV-friendly menu lets the viewer choose between the Lampa player and the Alloha web player. Auto-next keeps using the direct stream without opening another dialog. If neither direct-stream adapter is configured and the web fallback is disabled, selecting Alloha shows a warning and playback is blocked. This prevents an iframe from being sent to an incompatible media player. Playable direct-stream sources are sorted above unresolved Alloha entries. An empty server address disables the corresponding adapter, and the extension contains no Alloha or Lampac credentials.

## Implemented

- detailed anime view;
- a personal event feed, related titles, and trailers;
- favorites and user lists;
- Bearer token refresh through `/profile/token`;
- comments: reading, plus like or dislike with a long OK (no writing).

Lampa settings include a `YummyAnime` section with a YummyAnime resource and API availability check.

YummyAnime GET requests are cached locally for a short time and may still be shown during temporary API outages.

GitHub Actions automatically checks JavaScript syntax on every push and pull request.

The authenticated token is automatically refreshed through `GET /profile/token`.

The detailed view uses Yani data. My Feed combines lists, watch history, schedule, new videos, and notifications. Its TV-friendly filters separate episodes, translations, related titles, news, and trailers without another API request. Related titles come from the viewing order of up to four recent titles, while trailers are loaded through `/anime/{id}/trailers`.
