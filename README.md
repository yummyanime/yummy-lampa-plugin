# YummyAnime for Lampa

The official YummyAnime plugin for Lampa. It adds an anime catalog, schedule, ratings, personal lists, and playback from available sources. The interface is designed for TV remotes.

Current version: `0.62.10`

Official website: [yummyani.me](https://yummyani.me)

[Changelog](CHANGELOG.md) · [Technical documentation](docs/README.en.md)

## Screenshots

<p align="center">
  <img src="assets/yummyanime-home.png" alt="YummyAnime home dashboard in Lampa" width="720">
</p>

<p align="center">
  <img src="assets/yummyanime-title.png" alt="YummyAnime title page with ratings and translations" width="720">
</p>

<p align="center">
  <img src="assets/yummyanime-schedule.png" alt="YummyAnime schedule with episodes and dubbing teams" width="720">
</p>

<p align="center">
  <img src="assets/yummyanime-genre.jpg" alt="YummyAnime genre catalog" width="720">
</p>

## Installation

Add the official stable URL in the Lampa extensions settings:

`https://yummyanime.github.io/yummy-lampa-plugin/stable/index.js`

Test version from `main`:

`https://yummyanime.github.io/yummy-lampa-plugin/dist/index.js`

Use the stable version for everyday use.

## Sign in

Create a YummyAnime account at `https://en.yummyani.me/`. To sign in to the plugin, enter your YummyAnime login or email and password under `Settings → YummyAnime → Sign in to YummyAnime`.

Signing in enables your profile, notifications, ratings, favorites, personal lists, and watch-progress sync. The password is not stored. The extension stores a Bearer token on the device and refreshes it automatically.

## Main sections

- **Catalog** — browse anime with sorting and filters for type, status, and year.
- **Genres** — genre descriptions and separate genre catalogs.
- **Search** — search by main and alternative titles.
- **Collections** — themed YummyAnime collections.
- **Top** — overall ranking, series, movies, and ONA.
- **My Feed** — new episodes, translations, news, trailers, and related titles for anime from your lists and watch history. TV-friendly filters switch between event types without another API request.
- **Watch History** — titles in progress and finished ones from local and YummyAnime watch history, newest first; finished titles are marked Watched.
- **My Lists** — quick access to your library.
- **Account** — profile, notifications, statistics, and synchronization in one dashboard card.
- **Service indicator** — a compact focusable status control opens detailed YummyAnime availability history.

Sections you do not use can be hidden in the extension settings.

## Schedule

The schedule opens on the current day and covers the previous week, the current week, and the next two weeks. Each release can show its episode number, local time, rating, and available dubbing or subtitle teams.

Disabled sources are hidden. VK is enabled by default; the extension resolves supported VK wrapper and `video_ext` pages into a direct MP4/HLS stream. CVH is resolved into direct MP4 qualities and is enabled by default on Android, Android TV and LG WebOS, where playback has been verified; it remains opt-in on other platforms because the CVH API does not expose CORS access. Alloha stays disabled by default. The last successfully loaded schedule remains available during temporary API problems.

## Ratings

The extension can show ratings from YummyAnime, Kinopoisk, Shikimori, AniDB, MyAnimeList, and World-Art. Service logos keep the rating panel compact.

Signed-in users can give a YummyAnime rating from 1 to 10 or remove it. Ratings and the YummyAnime button on standard Lampa cards can be disabled separately.

## Lists

Available lists are **Watching**, **Planned**, **Completed**, **Dropped**, **Postponed**, and **Favorite**.

A title can have only one main status. **Favorite** is independent and can be enabled or disabled separately. List status can be changed from the title page.

**My Lists** shows recently added titles and opens each full list. **Watch History** combines local history with YummyAnime watch progress. Automatic synchronization can be enabled in settings or started manually from the account page.

## Playback and sources such as Alloha

Lampa's internal player and external Android players need a direct video stream, usually HLS (`.m3u8`), DASH, MP4, or WebM. Most sources can provide one. Sources such as Alloha may instead return a protected web player (an iframe), which is a web page rather than a playable video link. Sending that page to Lampa, VLC, Kodi, or another media player results in an error or a black screen.

For Alloha, the extension uses the following order:

1. **YummyAnime resolver server** — converts the selected episode and dubbing into a direct HLS stream.
2. **Lampac server** — tries to find a direct stream by the title's external IDs; matching is not guaranteed.
3. **Alloha source web player** — an optional fallback, disabled by default. It opens the original web player inside Lampa without a companion app, so Lampa's timeline, precise progress tracking, and external-player handoff are unavailable.

When both a direct resolver and the source web player are available, the extension asks whether to use the Lampa player or the Alloha web player. If neither option is configured, Alloha playback is blocked with an explanation instead of sending an iframe to an incompatible player. Other available sources remain usable and are placed higher in the dubbing list. Resolver and Lampac addresses, source visibility, the Alloha web-player fallback, and the preferred player are configured under `Settings → YummyAnime`.

The optional YummyTV integration is shown only on Android TV and is disabled by default. It only opens the title in the separately installed YummyTV application, is not an Alloha resolver, and is not required for the extension.


Moon iframe pages are resolved to HLS/MP4 on Android through Lampa's native request layer, which can send the required request headers. Browser and WebOS builds keep the original embedded player because browser CORS rules prevent the same direct resolution. Mikai catalog discovery is not bundled: its availability endpoint belongs to YummyTV and requires an application signature that must not be exposed in a JavaScript plugin.

## Anime4K upscaling

The [Anime4K plugin for Lampa](https://github.com/k1gs/lampa--anime4k-plugin) (`https://plugin.keggs.ru/lampa-anime4k.js`) can be installed next to this extension. It upscales the picture of Lampa's internal player on the GPU and does not touch playback itself: it draws over the video on its own canvas and only reads the video's position, so skipping openings, endings, recaps and previews, the countdown, the timeline marks, auto-next and marathon mode work as usual; while the extension seeks, Anime4K shows the original picture for a moment. It needs WebGL2 and leaves 1080p and larger sources as they are. It does not apply to external Android players or to embedded web players such as Alloha.

## Additional information

- Interface languages: Russian, English, and Ukrainian.
- Playback depends on the available sources and their formats.

Official plugin by YummyAnime

<sub>[Русская версия](docs/README.ru.md)</sub>
