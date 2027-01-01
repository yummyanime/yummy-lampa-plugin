# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Entries use [Keep a Changelog](https://keepachangelog.com/) categories: **Added**, **Changed**, **Deprecated**, **Removed**, **Fixed**, **Security**. The commit hook folds every `###` section under `[Unreleased]` (unknown headings are kept after the standard six).

## [Unreleased]

## [0.65.15] - 2027-01-01

### Added

- A My lists filter in the catalog and the Random tile: signed-in viewers can hide what they have started, watched or dropped, or everything in their lists
- A Skip openings button on the episode page: skipping can be turned off, limited or offered for one anime without changing the settings
- Settings can be transferred to another TV with a code of 20 digits: options page, Transfer settings

### Fixed

- A single click now opens or closes the release order list once. The extras switch and title links also respond once per click.

## [0.65.14] - 2027-01-01

### Fixed

- About a hundred announced titles shown as released on 1 January: when YummyAnime knows only the year, the title no longer appears in the schedule, My Feed and Updates

## [0.65.13] - 2027-01-01

### Added

- The last ten searches are offered when the Search tile is opened, so a title need not be typed again
- Type, year and genre filters for the Random tile; the choice is remembered

## [0.65.12] - 2027-01-01

### Added

- When YummyAnime cannot be reached, the extension says whether the site itself is down or only your network cannot open it, and what to try

## [0.65.11] - 2026-12-30

### Added

- A QR code with the title's short address at the very bottom of the title page, to open it on a phone

### Changed

- The schedule covers three weeks, the last, the current and the next one, as on the YummyAnime site; five weeks can be chosen in the settings

### Fixed

- The schedule showing fewer titles than the YummyAnime site: an episode, most often the last one of a season, disappeared from its day once its release time had come
- The Schedule tile on home and the "Today" row in Lampa's Anime category counting releases differently from the schedule itself

## [0.65.10] - 2026-12-28

### Changed

- Far fewer requests to YummyAnime: what tiles show about a title is kept on the device, so Watch history opens again with 3 requests instead of about 60
- Quality and dubbing badges are loaded only for a tile the focus stays on, not for every tile scrolled past
- The schedule is downloaded at most once in half an hour, and again when a new day begins, instead of every time the home screen opens; new dubbings appear as quickly as before
- The schedule shows the time zone of the release times next to the chosen day
- When YummyAnime refuses requests because their limit is exceeded, the extension says so instead of only "could not load"

### Fixed

- The remote not working on the sign-in page after a login or password was typed or cancelled with Lampa's on-screen keyboard
- No space between the "Viewing order" panel and the buttons below it on the title page

## [0.65.9] - 2026-12-27

### Changed

- The Status tile on the home screen: it opens a link and a QR code to yummystatus.me

### Removed

- The status screen with its own copy of the YummyStatus data, and the YummyStatus row in the self-check

## [0.65.8] - 2026-12-25

### Added

- A "Go to episode" button in the episode list: enter a number to jump to that episode
- How many of the available episodes are watched, above the episode list
- Minutes left on an episode that was started, instead of a percentage
- A message when every episode of the title, or every one available in the dubbing, is watched

## [0.65.7] - 2026-12-23

### Added

- An age rating filter in the catalog: for children, up to PG-13, without R+
- A one-time hint in the list of new episode subscriptions that holding OK on a title unsubscribes

### Removed

- The YummyTV integration: the setting on Android TV and the choice of that app after Watch, since it is not an official YummyAnime app

### Fixed

- Scrolling the catalog fast no longer runs past the titles to an empty screen

## [0.65.6] - 2026-12-23

### Added

- The IMDb rating on tiles and title pages
- The source of the anime (manga, light novel, game and so on) on the title page
- Unsubscribing right in the list of new episode subscriptions: hold OK on a title and pick a dubbing or all of them

### Changed

- The search for a title's Lampa card: it also uses the IMDb id YummyAnime gives, so more titles open the right card, later seasons included

### Fixed

- The MAL label next to the MyAnimeList rating was cut off
- The list of new episode subscriptions did not open, and Updates and For You left the subscribed titles out
- The sign-up link opened the sign-in window of the site instead of the registration

## [0.65.5] - 2026-12-23

### Changed

- The episode list filter is two buttons, "All" and "Unwatched", with the chosen one marked, instead of one button that switched between them

### Removed

- The second YummyAnime API mirror (old.yummyani.me); the first one stays for when the main address does not open

## [0.65.4] - 2026-12-23

### Added

- Filler and recap episodes are marked in the player's title and episode list, not only by a short note at the start

### Changed

- YummyPlayer episodes come only from YummyAnime's own list, without separate requests to yummyplayer.me

### Fixed

- The YummyPlayer source check reads YummyAnime's list and no longer reports the source as not responding

## [0.65.3] - 2026-12-23

### Fixed

- YummyPlayer is shown once in the source list: YummyAnime's own "Плеер Yummy" episodes, with the teams, take the place of the extra list and follow the YummyPlayer setting
- YummyPlayer starts with the team picked in the episode list, ahead of the dubbing remembered for the title

## [0.65.2] - 2026-12-22

### Added

- A second YummyAnime API mirror, used when both the main address and the first mirror do not open

## [0.65.1] - 2026-12-20

### Added

- A dubbing that skips an episode shows it in the list; opening it offers the sources that have that episode, the same team first
- "Next unwatched" button on the episode list: it moves to that episode, also in another range

### Changed

- Entries named only "Subtitles" or "Dubbed" have a simple icon instead of two letters
- YummyPlayer warns that it is still in development, both when it is turned on in the settings and when it is picked as a source

## [0.65.0] - 2026-12-19

### Added

- Reviews on the title page: the most liked first, each opens on a screen of its own with its scores, like and dislike

### Changed

- YummyPlayer is off by default: its page now tries out adverts that leave a black screen on Android TV. It can be turned on in the settings

### Fixed

- "My reviews" showed neither text nor score; it now shows both and opens the review

## [0.64.38] - 2026-12-18

### Added

- Age rating and status on the title page, as on the site
- Logos of StarFlame Studio, AlFair Studio and YouMiteru

### Changed

- Team logos are smaller to download, with no visible difference
- The viewing order on the title page is a bar under the synopsis that opens the list, as on the site

## [0.64.37] - 2026-12-18

### Added

- Sorting of comments: newest, oldest or popular
- When YummyPlayer does not start an episode or reports an error, another source for the same episode is offered

### Fixed

- The offer of another source after a failed embedded player lists the other sources again
- Premieres that aired yesterday or today show in the schedule before the first episode is on YummyAnime
- The schedule shows a season finale that is still to air, as the site does

## [0.64.36] - 2026-12-18

### Added

- Emoji in comments drawn as on the site: the YummyAnime pack and Twemoji pictures
- Like or dislike for a comment with a long OK on the remote, when signed in
- Your own comments are marked "You" and the ones you rated have a coral mark

### Changed

- The YummyAnime score on tiles is shown as on the site: a plate in the score's colour with a white star

### Fixed

- Text from the server is escaped in Lampa's choice lists

## [0.64.35] - 2026-12-18

### Added

- Logo of XL Media
- Logos of Sanae, Saturn Union, Paru Project, Dreamland Sound and Project Reviv, and a new logo of Sekai Project
- YummyPlayer goes on to the next episode inside its page, without loading it again
- YummyPlayer waits the delay of the skip settings before skipping an opening or ending, with a countdown on webOS and Tizen
- Watch history tiles of ongoing titles show how many new episodes are out

## [0.64.34] - 2026-12-18

### Added

- Logo of Студийный Огурчик
- Logos of Видеосервис, ОРТ, Сергей Рябов, AlexFilm, Netflix, badbajo (Андрей Важенин) and BaibaKo TV
- AniBomj and Bomj show the AniPlague logo
- Choosing YummyPlayer in the episode list shows a note that it is still in testing

## [0.64.33] - 2026-12-17

### Added

- The episode list can hide watched episodes: the «All episodes / Unwatched» button next to the episode ranges
- On webOS and Tizen, up on the remote changes YummyPlayer quality; the choice is kept for every title
- The player says when the episode that starts is a filler or a recap

### Changed

- Dubbing and subtitle sections in the episode list have icons, and full dubbing is shown with a «Дубляж» tag

## [0.64.32] - 2026-12-17

### Added

- Logos of Сербин and NoNameDUB Project

## [0.64.31] - 2026-12-17

### Added

- YummyPlayer starts with the dub you last watched the title with. On webOS and Tizen, up and down switch dubs
- YummyPlayer openings and endings follow your skip setting. When skipping is only offered, OK skips

### Changed

- YummyPlayer now saves your position and moves on to the next episode on all devices

## [0.64.30] - 2026-12-17

### Fixed

- YummyPlayer now obeys the remote on webOS and Tizen and opens at the saved position.

## [0.64.29] - 2026-12-17

### Added

- Playback recovery can offer the same episode and dub from another source first, with the last playback position. This setting is on by default on Android and web.

### Changed

- Closing the player keeps the selected source, dubbing and episode focused, including after finishing the latest episode.
- Source checks distinguish a disabled YummyPlayer, a test title with no ready episodes and an API that cannot be reached.
- YummyPlayer is disabled by default. Enable it manually in the playback source settings.

## [0.64.28] - 2026-12-16

### Changed

- Alternative dubbings for the next episode now favor the current source outside Android. Switching still requires confirmation.
- Different spellings of the same team name now share one entry per source. Voice-overs, dubs and subtitles stay separate.
- If opening or ending times differ between dubbings, the player uses the times most teams agree on. Copies of the same dubbing count once.

### Fixed

- Kodik now keeps your selected quality after a playback interruption. If that quality is unavailable, playback resumes at the highest available resolution.

## [0.64.27] - 2026-12-16

### Added

- Source diagnostics in Settings show service checks from the device and the last observed playback result for each enabled source.
- When playback fails, retry or choose another source for the same episode. Matching dubbings appear first and the player carries over the position when available.
- The playback browser remembers the last source and dubbing that reported playback progress for each title on this device.

### Fixed

- The self-hosted Alloha resolver sends the appropriate playback header for HLS playlists and segments.

## [0.64.26] - 2026-12-15

### Fixed

- CVH in the LG webOS app: no more black screen at 0:00, CVH is off there by default and says it cannot open

## [0.64.25] - 2026-12-15

### Fixed

- Black screen at 0:00 when CVH opens on older LG TVs: a message now says CVH does not work there

## [0.64.24] - 2026-12-15

### Fixed

- CVH episodes not opening on LG webOS: the CVH player of the YummyAnime site opens and obeys the remote

## [0.64.23] - 2026-12-14

### Added

- Release season in the catalogue filters: winter, spring, summer or fall
- A choice of a single release year in the catalogue filters

## [0.64.22] - 2026-12-14

### Fixed

- A wrong Lampa card being remembered for a month after one lost request to TMDB
- The YA rating and button on a film leading to its namesake when the Kinopoisk link is wrong
- The search for a Lampa card not stopping on Back
- The word "confirmed" shown as the value of Automatic skip by marks
- Outdated texts: CVH in the LG system player, and TMDB, Wikidata and GitHub Pages missing from the usage policy

## [0.64.21] - 2026-12-14

### Changed

- Lampa cards and YummyAnime titles are matched at once by a table built daily from Wikidata, with Wikidata itself and a search by names next
- Titles whose Wikidata item has no TMDB number are also matched through TMDB's own link to Wikidata, which finds the Lampa card of more later seasons

### Fixed

- A wrong film taken from a mistaken Wikidata link
- The Lampa card not found when a name has its Japanese spelling in brackets, such as BLAME! (2003)
- An unrelated film of the same name and a neighbouring year opening instead of the anime while Wikidata is unavailable
- The spare poster from Shikimori not loading
- Every card waiting up to 4 seconds while Wikidata is unavailable: after a failure the titles are searched at once for a few minutes

## [0.64.20] - 2026-12-14

### Added

- A list to choose from when several Lampa cards fit a YummyAnime title, or when the year of the found card differs

### Changed

- The Lampa button finds the Lampa card through Wikidata by the title's Kinopoisk or MyAnimeList id and searches by names only when that gives nothing
- Flatter home screen: no coloured glow, gradients or pulsing marks
- The YA rating and button on a Lampa card find the YummyAnime title through Wikidata by the card's TMDB or IMDb id first and search by names only when that gives nothing

### Removed

- Next-episode preview skipping
- The "confirmed marks" choice for automatic skipping; it now works as "only YummyAnime marks"

### Fixed

- The Lampa button opening an unrelated card for some titles, such as BLAME!
- The YA rating and button on a film taken from another film of the same name

## [0.64.19] - 2026-12-13

### Added

- Remote control of the embedded Kodik and Alloha players on Samsung TVs: OK pauses, left and right seek, Back leaves
- Saved progress and auto-next in the embedded Kodik and Alloha players on Samsung TVs

### Fixed

- The position of the embedded player on Samsung TVs up to Tizen 6.5

## [0.64.18] - 2026-12-13

### Added

- CVH to the LG system player

## [0.64.17] - 2026-12-13

### Added

- The last launch of the LG system player to the screen for support

### Fixed

- The LG system player being told that every video is Matroska: it now gets the real type (HLS, MP4, DASH) and the player app of its webOS version
- An episode not starting when the LG system player does not open: it starts in the internal player with a message
- The LG system player being offered for Aksor and Sibnet, which it cannot play

## [0.64.16] - 2026-12-13

### Added

- On LG webOS the embedded Kodik and Alloha players obey the remote: OK pauses, left and right seek, Back leaves
- On LG webOS progress is saved and auto-next works in the embedded Kodik and Alloha players

## [0.64.15] - 2026-12-13

### Fixed

- Back on the remote leaves the embedded player (Alloha, Sibnet, Kodik) on LG webOS after its page took the focus

## [0.64.14] - 2026-12-12

### Added

- Logos of MC Entertainment (also for Mega Anime), Bezdari Sound, Voice Acting Team, Nineteg Studio, AniMaunt, MedusaSub, Onibaku, TVShows, Манипулятор, AniFilm and Kazoku Project
- The logo of Studio MIR also for "Творческая студия МИР"
- "Random anime" on the home screen: opens a title from the catalog, as on the website, or from the Planned list
- "Screen for support" in the settings: versions, device, changed settings, self-check and the latest errors on one screen to photograph

## [0.64.13] - 2026-12-12

### Added

- When the main YummyAnime address does not open, the catalog, schedule, title pages and episodes load through the official mirror
- Self-check shows when the mirror is in use
- IntroHater as one more source of opening and ending marks, offered as a button only
- Logos of ТО Перезапись and SEKAI PROJECT

### Changed

- Episode ranges follow episode numbers, so their borders stay even when a dubbing lacks some episodes

### Fixed

- Signing in says when YummyAnime cannot be reached instead of a general error
- Ratings, lists and progress are kept and sent later when the YummyAnime server is busy or fails
- A stream that breaks off in its last two seconds counts as the end of the episode, and the next one starts

## [0.64.12] - 2026-12-12

### Fixed

- Saved data is used again: sections open faster and stay available without a connection
- Old saved data is deleted and no longer fills the device's memory
- Ratings, lists and progress changed without a connection are sent once it is back
- Matched Lampa cards are remembered after a restart

## [0.64.11] - 2026-12-12

### Fixed

- A false "Notification tab could not load" warning in Lampa's console at startup

## [0.64.10] - 2026-12-11

### Fixed

- Coming back from a title focuses the card that was opened in a director, studio or catalog list

## [0.64.9] - 2026-12-11

### Fixed

- Up from any episode of the top row in the playback browser goes to the episode ranges
- Posters in a director, studio or other list show at once after returning from a title, not only once focus moves

## [0.64.8] - 2026-12-10

### Added

- Skip fillers (off by default): automatic advance and the player's next button pass over filler episodes; an episode picked by hand always plays
- The title page shows how many of the aired episodes are filler
- Copy lists from Shikimori by nickname (Settings, extra options): titles already in YummyAnime lists stay as they are, and nothing is added before a confirmation
- Sign up and Forgot password buttons on the sign-in page, each with a QR code for the phone

## [0.64.7] - 2026-12-10

### Fixed

- CVH playback supports the updated API's playback tokens and HLS-only responses.

## [0.64.6] - 2026-12-08

### Added

- Tiles show which of your lists a title is in wherever it appears, not only in the catalog

### Changed

- Every title tile shows its ratings and the type, status and year line, also in New translations and other feeds
- The list badge sits beside the ratings instead of pushing them up the poster
- New translations tiles look like the catalog ones (rounded posters, no red frame)

### Fixed

- A poster that fails to load is tried in its other sizes and as JPEG before outside services
- The outside poster lookup uses the MyAnimeList and Shikimori ids again

## [0.64.5] - 2026-12-08

### Fixed

- The usage policy can be read to the end with the TV remote: Down and Up scroll the text a screen at a time

## [0.64.4] - 2026-12-08

### Changed

- Studio and director pages show how many titles they have, the years and the average rating instead of repeating the name

### Fixed

- Studio logos and director photos no longer wait for minutes when a picture service stops answering
- Studio pages ask the site for the studio by its current address (the old one always came back empty)
- After the device clock is set back, saved copies of pages and the home screen are refreshed instead of looking fresh for days

## [0.64.3] - 2026-12-08

### Changed

- The progress bar on posters is thicker and sits on a grey track, as on the site

### Fixed

- Watch history tiles show the full poster and all their badges again, as in the catalog
- The title page shows the poster in a full 2:3 frame and uses the whole screen width
- Opening a Lampa card no longer waits for the Jikan service when it does not answer

## [0.64.2] - 2026-12-08

### Added

- The YummyAnime settings menu shows the extension version and the usage policy
- Releases are posted to the YummyAnime Discord channel

### Changed

- The watch history uses wide tiles grouped by day, as on the site

### Fixed

- The watch history loads older titles when the end of the list is reached

## [0.64.1] - 2026-12-07

### Changed

- The sign-in, status and settings screens' code to a readable layout, with no change in behavior

## [0.64.0] - 2026-12-07

### Changed

- the extension's own screens follow the YummyAnime site look (flat blocks and tiles, one focus style); the options page is a screen of its own; Ukrainian and English interface completed

## [0.63.25] - 2026-12-07

### Changed

- Ukrainian interface: 20 strings that showed in Russian are translated, and the 31 genre descriptions now have Ukrainian text; a test keeps ru, en and uk complete

## [0.63.24] - 2026-12-07

### Changed

- lighter grey focus with dark text on wide cards (schedule, notifications, settings, status); genre and collection tiles turn light grey on focus; the poster viewer has no blur

## [0.63.23] - 2026-12-07

### Changed

- the status tile and the status screen follow the YummyAnime look (flat tiles, state shown by a coloured edge, wider tile so the text fits); loading placeholders and the shared state panel are flat

## [0.63.22] - 2026-12-07

### Added

- the YummyAnime logo on the sign-in screen

## [0.63.21] - 2026-12-07

### Changed

- the sign-in screen follows the YummyAnime look (one flat block, coral line under the title, flat fields and buttons)

## [0.63.20] - 2026-12-07

### Changed

- user list tiles and Watch History cards follow the YummyAnime look (flat More tile, flat list marks and progress, plain focus outline)

## [0.63.19] - 2026-12-07

### Changed

- the usage policy page follows the YummyAnime look (flat block, coral line under the title)

## [0.63.18] - 2026-12-07

### Changed

- the options page is a screen of its own (blocks and tiles like the rest of the extension) instead of a Lampa settings list

## [0.63.17] - 2026-12-07

### Changed

- badges on posters (availability, list, update, progress) are flat, without gradients and glows

## [0.63.16] - 2026-12-07

### Changed

- extension settings follow the YummyAnime look (flat group headers, flat entry tile)

### Fixed

- The Anitime Voice team now gets its badge (the singular name was not recognised)

## [0.63.15] - 2026-12-07

### Changed

- schedule and notification cards get a lighter, larger focus; Discover tiles share the full width; the dashboard is more compact

## [0.63.14] - 2026-12-07

### Changed

- The More tile at the end of a row is a flat tile with the row's icon, label and a coral arrow instead of a colour gradient

## [0.63.13] - 2026-12-07

### Changed

- Wide cards in the schedule and notifications get a soft focus (lighter grey with the red outline, white text) instead of a bright white tile

## [0.63.12] - 2026-12-07

### Changed

- Collection tiles follow the YummyAnime look: the caption sits on a flat plate instead of a gradient, plain frames and focus, a flat picture for collections without a poster

## [0.63.11] - 2026-12-07

### Changed

- Genre tiles and the genre, studio and director header follow the YummyAnime look: flat tiles with the title and a coral arrow, no colour gradients, decoration circles or glows

## [0.63.10] - 2026-12-07

### Changed

- The schedule keeps its layout and follows the YummyAnime look: one block, plain tiles, coral accents, no gradients or glows

## [0.63.9] - 2026-12-07

### Changed

- The catalog sort and filter bar follows the YummyAnime site: one block, plain tiles, coral for the active sort, no gradients, blur or glows

## [0.63.8] - 2026-12-07

### Changed

- The My Feed filter bar follows the YummyAnime site: plain tiles, coral for the chosen filter, no gradients or glows

## [0.63.7] - 2026-12-07

### Added

- Support contacts (Discord and Telegram) on the All settings page and at the bottom of the account screen; a tap shows the link with a QR code

## [0.63.6] - 2026-12-07

### Changed

- The account screen and the list sort control follow the YummyAnime site: one block, plain tiles, coral line under the profile, no gradients or glows

## [0.63.5] - 2026-12-07

### Changed

- The extension's settings menu keeps the account and a few everyday options, the rest moved to a separate All YummyAnime settings page opened from it (no setting is reset)

## [0.63.4] - 2026-12-07

### Changed

- The notifications screen follows the YummyAnime site: one block, plain tiles, a coral stripe on unread entries, no gradients or glows

## [0.63.3] - 2026-12-07

### Added

- A YummyAnime tab in Lampa's own notifications panel (the bell), next to Lampa and CUB: your YummyAnime notifications with posters, a tap opens the title and marks it read; the badge counts what is new, the tab can be switched off in the settings

## [0.63.2] - 2026-12-07

### Changed

- The playback browser follows the YummyAnime site: one block with a coral header line, plain tiles with even corners, the chosen tile marked in coral, no glows or gradients
- A dubbing keeps its word after the team name, such as Freedub (Дубляж) or Freedub (Dub), written in the interface language, in the playback browser, the title page and the schedule

### Fixed

- The Red Head Sound logo is back for the name written without spaces (RedHeadSound), and other teams written both ways keep their logo too

## [0.63.1] - 2026-12-07

### Changed

- The title page follows the YummyAnime site: one block with label and value rows, ratings under the name, the airing season next to the year, the Lampa button names the Lampa card when focused
- The viewing order shows the type, your list marks, the page's own title in green, a count with a switch that hides OVA and specials, and the community rating as a coloured pill with two decimals

## [0.63.0] - 2026-12-07

### Changed

- The home screen follows the YummyAnime site: plain blocks with a soft shadow, even corners, section headers with an icon and a coral line, a plain white focused tile

### Removed

- Decorations on the home screen: background waves and glows, the section rail and chapter numbers, the intro block, drawn tile pictures and coloured icon squares

### Fixed

- The status tile no longer stretches into an ellipse on narrow screens; signed out, Account takes the whole row

## [0.62.16] - 2026-12-06

### Changed

- Sub-projects and variants of a known team keep its logo in the playback browser, such as AniDUB Online, StudioBand Junior, KANSAI Studio, AniStar Многоголосый or SHIZA Project 18+
- For names with a slash, such as РуАниме / DEEP, the badge always belongs to the first team

## [0.62.15] - 2026-12-06

### Added

- Logos for 33 more dubbing teams, first logos for Reanimedia and SubVost, and new logos for AniBaza, Amazing Dubbing, AnimeVost, DEEP, Dream Cast, Freedub and SHIZA Project in the playback browser; joint releases such as AniStar & DEEP show the first known team

### Changed

- The AniLiberty and AniJoy logos are 96x96 WebP like the rest, which keeps the bundle smaller

## [0.62.14] - 2026-12-06

### Changed

- In the playback browser, Left at the start of an episode row moves to the last episode of the row above and Right at the end of a row to the first episode of the next row

## [0.62.13] - 2026-12-06

### Changed

- Apple TV, iPhone and iPad listed among supported devices in the README and the guide, marked as not checked yet

### Fixed

- The focused source, dubbing, episode and episode range in the playback browser have a red focus ring and stand out more, so remote focus is easier to spot on a TV

## [0.62.12] - 2026-12-04

### Changed

- Site news now appears as a switchable mode inside Notifications; the separate dashboard tile and its visibility setting were removed

## [0.62.11] - 2026-12-04

### Added

- A Search anime button in the header of Lampa's Anime category: Lampa's own search screen, asking YummyAnime only; it can be turned off in the settings

## [0.62.10] - 2026-12-04

### Fixed

- The Refresh button on the YummyAnime status page: it keeps the focus and says whether new data arrived and when the next hourly snapshot is due

## [0.62.9] - 2026-12-04

### Added

- YummyAnime rows in Lampa's Anime category (Continue watching, New episodes, Today in the schedule) and a Site news section

### Fixed

- The other-dubbing offer after the last episode: it never skips an episode and prefers the same team, then the dubbing with the most episodes

## [0.62.8] - 2026-12-04

### Changed

- The Use progress from Lampa setting and the docs name only the sources the extension works with

## [0.62.7] - 2026-12-04

### Added

- YummyAnime rows on Lampa's main screen: Continue watching and New episodes; they are turned on and off and moved in Lampa's Channels settings

## [0.62.6] - 2026-12-04

### Fixed

- Watched marks and episode progress reset are back on the episode selection screen: a header button, or a long press on an episode
- Resetting an episode also clears the internal player's position and no longer shows the episode as watched when a later one was reached
- Up from an episode with nothing right above it goes to the dubbing instead of skipping to the header

## [0.62.5] - 2026-12-04

### Added

- Schedule: an "All / Only mine" switch that remembers the choice; "mine" is the titles of your YummyAnime lists (except dropped) and of the watch history

### Fixed

- Filler and recap marks are back on the episode selection screen
- Episode ranges for long titles are back on the episode selection screen: it opens on the range with the last watched episode, and Down from the last row goes to the next range

## [0.62.3] - 2026-12-04

### Fixed

- The offer of the next episode in another dubbing comes after every such episode instead of once per title, no longer replaces the rating or subscription question, also works when continuing from the saved place and without signing in
- Subscribing is not offered for episodes that have no YummyAnime video

## [0.62.2] - 2026-12-03

### Added

- After finishing the last available episode in a dubbing, the player offers an available next episode from another dubbing or source; viewers can instead wait for the chosen dubbing and subscribe to it
- Playback browser density setting: comfortable or compact cards for sources, dubbings and episodes; Light mode always uses the compact layout

## [0.62.1] - 2026-12-02

### Fixed

- Sign-in errors: a captcha request gets its own explanation, other refusals show YummyAnime's own message (user not found, wrong password) instead of a general error

## [0.62.0] - 2026-12-02

### Added

- Live updates of the open title: a list, favourite or rating changed on another device shows at once (over YummyAnime's live connection)

## [0.61.3] - 2026-12-02

### Added

- Self-check in the settings (every service the plugin uses, checked from the device), light mode for weak TV boxes (no blur, animation, artwork or episode previews; on Auto it follows Lampa's Lite version and weak devices, and can be switched by hand)

## [0.61.2] - 2026-12-01

### Added

- Kodik frames as episode previews when nothing else has one: read on Android directly, elsewhere through the resolver server 1.4.0 or a CORS proxy
- Instant notifications over YummyAnime's live connection, with a setting; the count is polled every 5 minutes without it

### Changed

- Team logos refreshed: new AnimeVost and AniVolume artwork, 2x2 added

## [0.61.1] - 2026-12-01

### Added

- Recaps and next-episode previews are skipped along with openings and endings (TheIntroDB, AniSkip, IntroDB marks), with a setting; always on in marathon mode
- Skip statistics on the skip marks diagnostics screen: skipped openings, endings, recaps, previews and the time saved, with a reset
- README: the Anime4K upscaling plugin for Lampa works next to the extension

### Fixed

- The skip marks diagnostics summary shows YummyAnime's own marks first, as the player uses them

## [0.61.0] - 2026-12-01

### Added

- Skip marks from TheIntroDB and IntroDB next to AniSkip, a "confirmed marks" threshold and a diagnostics screen
- Separate opening and ending skip delays with a countdown on the skip button; Back cancels
- Marathon mode: episodes back to back with openings and endings skipped; the external Android player moves on to the next episode too
- Spoilers in comments are hidden until selected; replies show as a tree
- Rating colours on every YummyAnime rating, with a setting
- A CORS proxy setting for services that do not answer browsers

## [0.60.10] - 2026-12-01

### Fixed

- Playback browser: title banner shown when an episode has no preview

## [0.60.9] - 2026-11-30

### Fixed

- Playback browser: the «К карточке тайтла» button can be reached with the remote (Up from the sources), Down from it returns to the chosen source, and Up from the first row of dubbings goes to the sources instead of jumping past them

## [0.60.8] - 2026-11-30

### Fixed

- Playback browser: episodes before the one the viewer has reached show a full progress bar when nothing else is known about them (watched on another device or before progress was recorded)

## [0.60.7] - 2026-11-30

### Fixed

- Playback browser: the page scrolls only as far as the remote's focus needs instead of re-centring on every press; it opens on the last watched episode of the restored source and dubbing; progress bars show episodes finished or half watched in any dubbing and progress from Lampa's internal player, above the preview shade, and refresh after playback; loading episode frames no longer takes the focus away

## [0.60.6] - 2026-11-30

### Changed

- Episode preview cards to make frames more visible, including while focused

### Fixed

- Playback browser selects the only available dubbing or subtitle track for a source, so its episodes can be opened

## [0.60.5] - 2026-11-29

### Added

- Local logos for popular dubbing teams in the playback browser, with offline loading and initials fallback for unknown teams

## [0.60.4] - 2026-11-29

### Fixed

- Web Lampa on a computer was taken for Android TV: «Смотреть» showed a player choice with YummyTV instead of opening the source and dubbing page at once, and Android-only options (external player, remote focus handover) were offered in the browser

## [0.60.3] - 2026-11-29

### Fixed

- Episode previews on the playback page: the MyAnimeList id was read from the wrong field, so no frames loaded; episodes without a MyAnimeList frame now take AniLiberty's frame of the same episode, for any dubbing; filler and recap marks were affected by the same mistake

## [0.60.2] - 2026-11-29

### Fixed

- The playback page with many translations (e.g. 44 CVH dubbings) now scrolls after the remote's focus instead of letting it leave the screen

## [0.60.1] - 2026-11-29

### Fixed

- TV focus scrolling in long dubbing and subtitle grids

## [0.60.0] - 2026-11-29

### Changed

- Playback selection to a single source, translation, and episode browser with progress, previews, team badges, source colors, and title return navigation

## [0.59.10] - 2026-11-29

### Added

- Consistent color coding for playback sources, including deterministic colors for unknown sources

## [0.59.9] - 2026-11-29

### Added

- Episode thumbnails in the playback browser with larger numbers for series episodes

## [0.59.8] - 2026-11-29

### Added

- A remote-friendly button in the playback browser for returning directly to the title card

### Fixed

- Returning from playback now restores the selected episode in the source browser; finishing the latest available episode returns to the title card instead

## [0.59.7] - 2026-11-29

### Added

- Local vector badges for popular dubbing and subtitle teams in the playback browser, with alias matching and generated initials for every unknown team

## [0.59.6] - 2026-11-29

### Added

- A single playback browser that filters sources by platform and settings, separates dubbing from subtitles, and shows episodes with watch progress on the same screen

## [0.59.5] - 2026-11-29

### Fixed

- Aksor episodes loaded forever in Lampa's internal player: the Aksor server now gives its video only to its own player; with the self-hosted resolver 1.3.0 they play through it, without it the external player is needed and the viewer is told

## [0.59.4] - 2026-11-28

### Added

- The YA button on a Lampa card widens on focus to read Open in YummyAnime, like the buttons of other sources

### Changed

- A title opened from the extension's catalogue, lists or history shows its YummyAnime page again; Lampa's own card opens with the Open button there

### Fixed

- A click or tap on Open opened the Lampa card twice

## [0.59.3] - 2026-11-28

### Fixed

- Choosing YummyAnime in the Watch menu of a Lampa card crashed on TVs (Cannot read properties of undefined, reading onBack); it now opens the YummyAnime title page

## [0.59.2] - 2026-11-28

### Added

- YummyAnime in the Watch menu of a regular Lampa anime card, opening the dubbing and episode picker
- The external Android player result is recorded: an episode played to the end counts as watched and a late result of an earlier launch is ignored
- One question after the last released episode: rate a finished title or subscribe to new episodes of an ongoing one
- Opening and ending marks on the player timeline and a setting to skip automatically only by YummyAnime's own marks

### Changed

- The usage policy screen explains which data the extension keeps and sends and links to the YummyAnime privacy policy
- Watch history is read in pages of 100 records

## [0.59.1] - 2026-11-28

### Added

- With the self-hosted resolver running, dubbing from the AniDub, Amedia, SameBand and Animebesst sites joins the dubbing list; these Russian sites and AnimeVost are used with a Russian or English interface and not with Ukrainian
- With the resolver running and the extension in Ukrainian, Ukrainian dubbings from the AnimeOn catalogue (Ashdi player), matched by the MyAnimeList id; they are offered only when Ashdi serves the country the resolver is in

## [0.59.0] - 2026-11-28

### Added

- AnimeVost as one more dubbing: episodes come straight from AnimeVost as MP4 in 720p and 480p when they have a release with the same name and year; it can be hidden under Show sources

## [0.58.3] - 2026-11-28

### Fixed

- Sign-in notices showing {site} instead of the YummyAnime website address
- Watch History sending dozens of title requests at once on first opening; episode counts are now looked up four at a time

## [0.58.2] - 2026-11-28

### Fixed

- The YA button and rating missing on Lampa cards whose title YummyAnime spells differently, such as Блам! for Блейм!, Фрирен or Кайджю номер 8 in Ukrainian; Japanese original titles and TMDB alternative titles now take part in the match
- A failed search no longer keeps the YA button off a Lampa card until Lampa is restarted; the next opening of the card searches again

## [0.58.1] - 2026-11-27

### Added

- Synchronization queue status and retry action to the account page

### Changed

- Off-screen card posters now skip layout and paint on supported WebViews while their cards remain measurable for TV focus navigation
- Poster decoding to reduce work during remote-control navigation

### Fixed

- External player return, long playlist handoff and saved catalog position without changing directional focus navigation

## [0.58.0] - 2026-11-27

### Added

- A compact synchronization queue status and manual retry action to the account page

### Changed

- External players to receive a bounded episode window instead of an oversized playlist
- Poster decoding to stay outside remote-control navigation while preserving stable card geometry

### Fixed

- Return from external players to follow Lampa lifecycle events and restore the saved vertical position
- Production API compatibility by retaining only endpoints present in both production and test schemas

## [0.57.1] - 2026-11-19

### Changed

- A native Lampa card with a Kinopoisk, Shikimori or MyAnimeList id now finds its YummyAnime title directly through the catalog id filters instead of a title search

## [0.57.0] - 2026-11-19

### Added

- Opening and ending skipping from YummyAnime's own marks on the video, then from another dubbing with the same runtime, with AniSkip only filling the gaps
- A long OK press on a Watch History tile removes the title until it is watched again
- AniLibria dubbing straight from AniLiberty with qualities up to 1080p and opening marks

### Changed

- The YummyAnime button on standard Lampa cards now settles the match by a Kinopoisk, Shikimori or MyAnimeList id on the card when there is one

## [0.56.0] - 2026-11-19

### Changed

- Continue Watching became Watch History, which also lists finished titles marked Watched alongside the titles in progress, newest first; the account page opens the same list

## [0.55.0] - 2026-11-18

### Added

- Continue Watching now loads more titles when focus reaches the last row instead of stopping at the first 300 history records

## [0.54.0] - 2026-11-18

### Added

- Progress of anime watched in Lampa through other sources is now taken from Lampa's own history and saved to the YummyAnime history and, with automatic sync on, to the account

## [0.53.15] - 2026-11-15

### Added

- Full-poster artwork to personal news and notifications
- Fractional episode contracts for schedule and watch history

### Changed

- Temporarily missing playback sources to remain visible as unavailable
- Title ratings to update optimistically through the mutation queue

## [0.53.14] - 2026-11-15

### Added

- Explicit update reasons to For You cards

### Changed

- Asynchronous card refreshes to wait until remote navigation is idle

## [0.53.13] - 2026-11-15

### Fixed

- Stale duplicate playback badge on Continue Watching cards after progress changes

## [0.53.12] - 2026-11-15

### Changed

- Dashboard remote navigation to move vertically between semantic sections without coordinate-based focus jumps
- The side section rail to focus a section before opening an action

## [0.53.11] - 2026-11-15

### Changed

- Refresh and publish the YummyStatus snapshot every hour without rebuilding the unchanged plugin on scheduled runs

## [0.53.10] - 2026-11-15

### Changed

- Separate release preparation from Git tagging and verify every bundled version before a tag is created or published
- Track the resolver lockfile required by clean Docker builds

### Security

- Update Playwright to 1.65.1 and keep the resolver Docker image on the same patched runtime

## [0.53.9] - 2026-11-11

### Fixed

- Stop Alloha from combining video qualities that belong to different voice tracks

### Security

- Add a protected Docker and HTTPS setup for the optional Alloha resolver, with a private access URL and safe container defaults

## [0.53.8] - 2026-11-11

### Added

- TV-friendly bulk watched controls for the selected episode and every previous episode

### Fixed

- CVH failover retaining the active quality and resume position while refreshing the signed stream

## [0.53.7] - 2026-11-11

### Fixed

- Fix dashboard Up and Down moving sideways between uneven tiles instead of following visual rows

## [0.53.6] - 2026-11-11

### Fixed

- Fix repeated builds changing `dist/index.js` only because the build timestamp used the current clock

## [0.53.5] - 2026-11-11

### Fixed

- Fix short clips being marked complete only because their total duration was below the three-minute credits window

## [0.53.4] - 2026-11-11

### Added

- Compact version, source hash, build date and channel diagnostics under About

### Changed

- Episode completion to accept either more than 81 percent watched or no more than a three-minute credits tail for ordinary episodes, while retaining the 95 percent long-form fallback

## [0.53.3] - 2026-11-11

### Added

- Episode ranges for long title lists with a shortcut to the last watched episode

### Fixed

- Title-card focus restoration waiting until Lampa WebView is active after returning from an external player

## [0.53.2] - 2026-11-11

### Added

- Add an inert first focus target to absorb repeated TV remote OK presses in settings

## [0.53.1] - 2026-11-11

### Added

- Add color-coded section headers and authorized account state styling

### Changed

- Refactor extension settings into visually separated TV-friendly groups

## [0.53.0] - 2026-11-11

### Added

- Add TV-friendly event filters to My Feed
- Add lightweight CSS illustrations for the main dashboard actions

### Changed

- Refactor For You and Updates into one My Feed backed by the existing personal event and related-title sources
- Refactor Account and Notifications into one profile card
- Move service status into a focusable dashboard indicator

### Removed

- Remove the duplicate Updates and Status dashboard tiles while keeping their underlying screens available

## [0.52.2] - 2026-11-11

### Changed

- Refactor GitHub Pages deployment to use GitHub's supported Pages action

### Removed

- Remove the custom Pages deployment helper

### Fixed

- Fix GitHub Pages deployment occasionally missing a freshly uploaded artifact

## [0.52.1] - 2026-11-11

### Removed

- Remove duplicate title tiles from the dashboard | Keep direct routes to Continue Watching, New Releases and Collections

## [0.52.0] - 2026-11-11

### Added

- The built-in player's next and previous episode buttons and Lampa's Next episode setting for every source, by putting the whole dubbing in Lampa's playlist and resolving each episode's stream when it is opened
- The MIT license file back to the repository

## [0.51.1] - 2026-11-11

### Removed

- The per-genre row loader that no screen used

### Fixed

- The root index.js loading source files that are not published, which left installations made with that address without a working plugin; it now loads the production build

## [0.51.0] - 2026-11-11

### Added

- A Continue button on the title page that starts the unfinished episode at its saved position with the same dubbing and source, or the next released episode

## [0.50.8] - 2026-11-11

### Fixed

- Watch progress recorded while the server rejected the session never reaching the account; signing in now pulls the account history and sends this device's history up

## [0.50.7] - 2026-11-11

### Changed

- Moved episode launch (stream resolution, the Alloha and embedded-page policies, and the internal, webOS and external players) from ui.js into ui-playback-launch.js without changing behaviour

## [0.50.6] - 2026-11-11

### Fixed

- The YA button missing on Lampa cards whose title writes a number differently, such as Кайдзю № 8 for Кайдзю номер восемь; number signs, words and full-width digits now compare as the same number

## [0.50.5] - 2026-11-10

### Changed

- Moved the home screen from ui.js into ui-home.js without changing behaviour

## [0.50.4] - 2026-11-10

### Changed

- Continue Watching and watch history tiles to open the title page instead of starting playback, and the title page now shows where the viewer stopped as the episode and percentage, or the next episode and its date for a caught-up ongoing title

## [0.50.3] - 2026-11-10

### Fixed

- Card badges, ratings and watch progress missing on every YummyAnime card list under Lampa 3.4, which passes the Card instance instead of its element to cardRender; Continue Watching, rows, account lists and collections now render through the Card instance

## [0.50.2] - 2026-11-10

### Fixed

- An ongoing title disappearing from Continue Watching once its newest episode was watched; it now stays with a full progress bar and the next episode with its release date, while finished titles move to the watch history

## [0.50.1] - 2026-11-10

### Changed

- The subscription button to read New episode notifications with the number of dubbings subscribed, instead of a subscribe or unsubscribe label that no longer matched the list it opens

## [0.50.0] - 2026-11-10

### Added

- Subscribing to and unsubscribing from every dubbing at once, and the subscription list now reopens after each change so several dubbings can be switched in one visit

## [0.49.9] - 2026-11-10

### Fixed

- An expired session being reported only by a brief notice; the notice now names the settings section to sign in from, and the settings, sign-in and account screens show that the session has expired until the next sign-in

## [0.49.8] - 2026-11-10

### Fixed

- A session the server no longer accepts staying signed in while every request was answered anonymously, which hid watch progress, subscriptions and ratings; a 401 or 403 now signs out with a notice, and the token is checked once at startup

## [0.49.7] - 2026-11-10

### Fixed

- The new-episode subscription button ignoring subscriptions made on the site or another device, and subscribing to an arbitrary dubbing; the state now comes from the server and the dubbing is chosen from a list

## [0.49.6] - 2026-11-10

### Changed

- Moved the catalog, genres and account screens from ui.js into ui-catalog.js, ui-genres.js and ui-account.js without changing behaviour

## [0.49.5] - 2026-11-10

### Changed

- Moved the YummyAnime settings section and the account sign-in and sign-out actions from ui.js into ui-settings.js without changing behaviour

## [0.49.4] - 2026-11-10

### Changed

- Moved the external-player handoff (Android players, YouTube, YummyTV, browser) and the focus restore that follows it from ui.js into ui-external-player.js without changing behaviour

## [0.49.3] - 2026-11-10

### Changed

- Source files grouped into core, playback, cards, home, screens and ui folders without changing the built plugin

## [0.49.2] - 2026-11-10

### Changed

- Moved the internal-player watcher (progress recording, intro skipping, stream recovery, prefetch and auto-next) from ui.js into ui-playback-watcher.js without changing behaviour

## [0.49.1] - 2026-11-08

### Added

- A choice between equally matching titles instead of guessing

### Fixed

- The YA button on native Lampa cards missing titles found through an alternative name and linking to remakes, namesakes, or a film instead of a series

## [0.49.0] - 2026-11-08

### Added

- Filler and recap marks from MyAnimeList in the episode list, with a setting to turn them off

## [0.48.1] - 2026-11-08

### Fixed

- Episodes opened in the internal Lampa player starting from the beginning instead of the saved position

## [0.48.0] - 2026-11-08

### Added

- A preferred-player setting on LG webOS with the same three options as Android: ask, internal Lampa player, or the TV's system webOS player started at the saved position

## [0.47.30] - 2026-11-07

### Fixed

- A recovered internal-player stream restarting the episode from the beginning, and capped stream refreshes per episode so a failing stream cannot loop forever

## [0.47.29] - 2026-11-01

### Added

- Android Moon iframe resolution to direct HLS or MP4 with required request headers
- Platform-safe Moon fallback and document why signed Mikai discovery is not bundled

## [0.47.28] - 2026-11-01

### Added

- Remembered dubbing fallback and preselect it when alternatives are available
- Dashboard episode-data refresh after returning from child screens
- Episode artwork fallback from YummyAnime history through Tenrai to source thumbnails

## [0.47.27] - 2026-11-01

### Added

- Optional automatic Watching and Completed list updates based on real episode progress

### Changed

- General catalog first pages now open from cache and refresh in the background
- Title community ratings and list statistics now load independently

## [0.47.26] - 2026-11-01

### Changed

- Reused one in-flight `/videos` request while moving from a title card to its playback menu

### Fixed

- The selected episode disappearing when a refreshed `/videos` response is temporarily incomplete

## [0.47.25] - 2026-11-01

### Fixed

- VK playback when `video_ext` temporarily returns a stripped page without stream links

## [0.47.24] - 2026-10-28

### Added

- A TV-friendly action for resetting one episode across every dubbing source

### Fixed

- Cleared local progress being restored from cached video metadata

## [0.47.23] - 2026-10-28

### Fixed

- JAM and JAM CLUB being shown as separate dubbings while keeping sources and subtitles isolated

## [0.47.22] - 2026-10-28

### Added

- Staged episode loading with a bounded persistent display cache

### Fixed

- Stale episode snapshots affecting playback or watch progress

## [0.47.21] - 2026-10-21

### Fixed

- Fix interrupted CVH playback by refreshing the signed failover stream up to three times while preserving the current position | Reset the bounded retry budget after playback is stable again

## [0.47.20] - 2026-10-18

### Fixed

- The embedded Alloha player no longer starting by restoring autoplay; the page reads no mute parameter, so removing autoplay only stopped playback

## [0.47.19] - 2026-10-18

### Fixed

- Fix the embedded Alloha player starting muted by removing forced autoplay and stale mute parameters

## [0.47.18] - 2026-10-16

### Added

- Add an enabled-by-default option to place titles started through YummyAnime in Lampa watch history

## [0.47.17] - 2026-10-16

### Fixed

- Fix Continue Watching not refreshing after playback starts from Schedule or after YummyAnime account history is imported
- Fix dashboard history sync missing titles watched on another device by merging the complete YummyAnime account history

## [0.47.16] - 2026-10-16

### Fixed

- Fix partially hidden cards in the last catalog row by bringing the whole focused card into the TV viewport

## [0.47.15] - 2026-10-15

### Changed

- Fix vertical TV focus across all title-detail rows
- Restore stable focus to genre, studio, director, recommendation, and comment items after returning from nested pages

## [0.47.14] - 2026-10-15

### Changed

- Fix delayed title-card focus after closing the internal Lampa player by restoring navigation on the player destroy event

## [0.47.13] - 2026-10-15

### Added

- Add bounded server retry tracking while preserving mutation order

### Changed

- Fix queued progress and list updates being discarded on temporary HTTP 408, 425, and 429 responses

## [0.47.12] - 2026-10-15

### Fixed

- Fix silent CVH startup and mid-playback stalls by performing one bounded refresh through the failover host

## [0.47.11] - 2026-10-15

### Fixed

- Fix CVH recovery by switching named CDN streams to the API-provided failover host after a playback failure
- Fix generic CVH errors for region-blocked playlists by showing a specific unavailable-in-region message
- Add the new Yani `/video/last-watches` endpoint to load the dashboard viewing preview in one request and reconcile the latest eight local positions
- Fix title-page focus restoration on slow devices by retrying until navigation is ready instead of using two fixed delays
- Fix identical dubbing teams on different players implying the same latest episode by showing source-specific episode availability

## [0.47.10] - 2026-10-01

### Fixed

- YouTube trailers failing on Android with "No application can perform this action" by opening a plain https YouTube URL instead of a hand-built intent:// string

## [0.47.9] - 2026-10-01

### Fixed

- YouTube trailers open in the YouTube app, or in the embedded player when that app is unavailable, because Lampa's file player never starts for those links

## [0.47.8] - 2026-09-28

### Fixed

- Fix schedule episode and translation numbers when the API retains `next_date` after the announced season is complete
- Fix invalid previous schedule entries when the API reports no aired episodes

## [0.47.7] - 2026-09-28

### Fixed

- Alloha and CVH iframe playback now suppresses Lampa's idle screensaver and requests a platform screen wake lock until the player is closed
- Alloha and CVH iframe playback no longer retains unusable opening or ending skip controls from Lampa's internal player
- Color remote buttons now act only on the currently open screen instead of triggering filters, schedule days or lists in the parent screen beneath a title card
- Trailer lists now bypass stale empty cache entries and fall back to the title's AniList trailer when YummyAnime returns no playable trailers

## [0.47.6] - 2026-09-27

### Fixed

- Final catalog rows now have an enlarged scroll reserve so posters, multiline titles and focus frames remain fully visible on short TV viewports

## [0.47.5] - 2026-09-24

### Added

- Cached studio logos and director photos in subject catalog headers when Jikan can match them safely
- Initial-based studio and director avatars when an external logo or photo is unavailable
- AniList and Wikimedia image fallbacks for director portraits and studio logos
- Aspect-aware studio logo and director portrait frames that show the complete image without square cropping

### Fixed

- Studio and director catalogs now render their title when the API returns a single anime object instead of an array

## [0.47.4] - 2026-09-23

### Added

- Studios and directors on title pages with direct TV-friendly navigation to their related catalogs
- Subject headers for studio and creator catalogs, enriched from the YummyAnime detail endpoints

## [0.47.3] - 2026-09-23

### Fixed

- Color remote buttons on title pages now toggle the corresponding user list on Android TV and across supported Lampa controller response shapes
- Left and right remote navigation between title-page content and the user-list panel

## [0.47.2] - 2026-09-21

### Added

- Console diagnostics to Continue Watching for a missing sign-in, an unrecognised history response and records without a title id

## [0.47.1] - 2026-09-21

### Added

- Color remote shortcuts on title pages: red for Watching, green for Planned, blue for Completed, and yellow for Favorites
- A persistent mutation queue that retries progress, list, favorite, and rating changes after connectivity returns

### Changed

- User-list controls on title pages moved into a separate dock below the poster to keep them out of the primary Watch-button focus path
- Voice choices to show the number of unique available episodes

### Fixed-

- CVH selection for movies without episode fields and for dubbing labels that do not exactly match `dubbing_code`
- Playback position being lost when the same episode is opened through another voice or source

## [0.47.0] - 2026-09-21

### Changed

- Changelog entries to Keep a Changelog categories
- Signed-stream caching to respect URL expiration

### Fixed

- Interrupted signed streams in the internal Lampa player by refreshing their URL once and resuming playback

## [0.46.43] - 2026-09-21

### Fixed

- Playback progress after current Lampa player lifecycle changes
- Continue Watching refreshing after local progress changes

## [0.46.42] - 2026-09-11

### Added

- A pointer-revealed exit control for platforms with a cursor

### Fixed

- Back not leaving the embedded player on webOS by handing the keys to the page only on Android

## [0.46.41] - 2026-09-10

### Fixed

- Sibnet on Android by opening its embedded page again, since no Lampa engine sends the referrer its file requires

## [0.46.40] - 2026-09-10

### Fixed

- CVH and VK breaking in the internal player after a header check that treated any header as a requirement
- The internal player warning to fire only for streams the resolver marks as unplayable without their headers

## [0.46.39] - 2026-09-07

### Added

- A warning when a stream that needs request headers is opened in the internal player, which cannot send them

## [0.46.38] - 2026-09-07

### Fixed

- Sibnet on Android opening a web page no remote can operate by playing its stream in the platform player instead

## [0.46.37] - 2026-09-07

### Added

- Focus handover into the embedded player so a real remote press reaches its own controls

## [0.46.36] - 2026-09-07

### Removed

- The embedded player back control so the remote reaches the page's own buttons instead of a focus holder that took every press

## [0.46.35] - 2026-09-06

### Fixed

- The embedded Alloha page reporting missing content by opening it through a referrer bridge published with the plugin

## [0.46.34] - 2026-09-06

### Added

- Autoplay to the embedded Alloha page so it starts without a pointer on a remote

## [0.46.33] - 2026-09-06

### Fixed

- Continue Watching waiting on a request per title before drawing by building the list from known history and filling the card badges in afterwards

## [0.46.32] - 2026-09-06

### Fixed

- The wait before Continue Watching appears by fetching history pages together and remembering episode counts between openings

## [0.46.31] - 2026-09-06

### Changed

- The embedded player back control into a small arrow so it stops covering the picture

## [0.46.30] - 2026-09-06

### Removed

- The back button covering the embedded player picture, closing it with the remote Back key alone

## [0.46.29] - 2026-09-06

### Fixed

- Sibnet failing in the internal player by letting a stream that needs request headers use the platform player instead of the built-in engine

## [0.46.28] - 2026-09-06

### Fixed

- Lampa header drawing over the embedded player video

## [0.46.27] - 2026-09-06

### Fixed

- The embedded player showing an empty list instead of the video because a missing translator threw while the component was built

## [0.46.26] - 2026-09-06

### Fixed

- VK streams failing in the internal Android player by signing the link for the agent that plays it
- Sibnet by resolving its redirect to the file that needs no headers

## [0.46.25] - 2026-09-06

### Removed

- The internal player quality cap

### Fixed

- VK playback for the current OK CDN response
- Sibnet playback through its required web player

## [0.46.24] - 2026-09-03

### Added

- README screenshots of the home, title, schedule, and genre screens

## [0.46.23] - 2026-09-03

### Fixed

- Official YummyAnime plugin wording and publish the stable install URL

## [0.46.22] - 2026-08-30

### Fixed

- CVH streams failing in the internal Android player by signing the CDN link for the agent that plays it

## [0.46.21] - 2026-08-30

### Fixed

- Android TV CVH internal playback CORS
- Complete episode and dubbing grouping

## [0.46.20] - 2026-08-30

### Removed

- Expected TMDB fallback warnings

### Fixed

- Android TV CVH player routing

## [0.46.19] - 2026-08-30

### Fixed

- Android TV CVH playback fallback
- Episode list ordering

## [0.46.18] - 2026-08-30

### Changed

- Android TV CVH media metadata

### Fixed

- Episode grouping and numeric ordering

## [0.46.17] - 2026-08-30

### Changed

- CVH platform defaults for LG WebOS

### Fixed

- CVH settings guidance

## [0.46.16] - 2026-08-30

### Added

- Extension hints for CVH quality streams

### Fixed

- CVH detection in the internal Android player

## [0.46.15] - 2026-08-30

### Fixed

- Repeated episode player teardown
- Stale player callbacks restoring focus

## [0.46.14] - 2026-08-30

### Changed

- CVH default for Android

### Fixed

- CVH direct MP4 playback

## [0.46.13] - 2026-08-30

### Changed

- Alloha web playback

### Fixed

- Iframe return focus

## [0.46.12] - 2026-08-30

### Added

- Live authorization status to settings

## [0.46.11] - 2026-08-30

### Added

- VK source visibility setting

### Fixed

- VK playback for wrapper and video_ext pages

## [0.46.10] - 2026-08-28

### Fixed

- YummyTV availability to Android TV only

## [0.46.9] - 2026-08-28

### Added

- Compatibility warnings for experimental sources

### Changed

- Settings into clear sections
- Authorization placement to the top

### Fixed

- Alloha and CVH safe defaults

## [0.46.8] - 2026-08-28

### Added

- Registration guidance to authorization screens

## [0.46.7] - 2026-08-28

### Fixed

- Internal player focus restoration after closing playback

## [0.46.6] - 2026-08-27

### Fixed

- Focus restoration after returning from external players

## [0.46.5] - 2026-08-27

### Fixed

- Focus restoration after returning from YummyTV

## [0.46.4] - 2026-08-27

### Fixed

- Immediate dashboard refresh after account sign-in and sign-out

## [0.46.3] - 2026-08-27

### Added

- Sign-out action to the bottom of dashboard Account

## [0.46.2] - 2026-08-27

### Added

- Dashboard Account authorization with immediate profile refresh

## [0.46.1] - 2026-08-27

### Fixed

- Account authorization state in settings after sign-out

## [0.46.0] - 2026-08-27

### Added

- Related titles from recent viewing-order connections

### Changed

- For You into a personal event feed built from lists, watch history, subscriptions, schedule, new videos, and notifications

## [0.45.13] - 2026-08-27

### Changed

- Collection tiles with prominent two-line titles, a deeper readability gradient and TV-focus accent

## [0.45.12] - 2026-08-27

### Changed

- Account history loading into 30-record pages with partial-result fallback

### Fixed

- Continue Watching appearing empty because a 300-record history request was sent as one unsupported API page

## [0.45.11] - 2026-08-27

### Changed

- Live dashboard refreshes into a coalesced render queue

### Fixed

- Dashboard focus stalls by deferring background DOM updates until remote navigation becomes idle

## [0.45.10] - 2026-08-27

### Added

- A clear playback guide for iframe sources such as Alloha, direct-stream resolvers, Lampac, the embedded fallback, and optional YummyTV integration

## [0.45.9] - 2026-08-25

### Added

- A notice and return to the title card when auto-next reaches the last episode
- Ratings and the last watched episode to Continue Watching cards
- An optional Russian translation as a separate document

### Changed

- The main README into concise English documentation

### Removed

- Premature MIT license references until the project license is chosen

### Fixed

- Continue Watching for YummyAnime history records without video IDs when the episode number is provided in ep_title
- Continue Watching by loading up to 300 recent YummyAnime history records and invalidating the smaller dashboard cache

## [0.45.8] - 2026-08-25

### Fixed

- Counting an episode as watched after 30 seconds of playback

## [0.45.7] - 2026-08-25

### Fixed

- Watch progress staying stale on plugin cards, the title page, and Continue Watching

## [0.45.6] - 2026-08-23

### Added

- Colour bands to the YummyAnime score so it reads at a glance

## [0.45.5] - 2026-08-23

### Added

- Coverage proving account watch history alone fills Continue Watching

### Removed

- The debug breakdown from the viewer's screen

## [0.45.4] - 2026-08-23

### Removed

- The user-list filter from Continue Watching so only a watched last episode ends a title

## [0.45.3] - 2026-08-23

### Added

- A Continue Watching breakdown reporting how many records came from the account and which filter removed each title

## [0.45.2] - 2026-08-23

### Added

- Episode counts resolved from the title so the queue knows when a title is actually over

### Fixed

- A finished episode dropping its whole title from Continue Watching instead of advancing to the next one

## [0.45.1] - 2026-08-23

### Fixed

- One shared 95 percent rule for a finished episode across the detail summary, watched reach and Continue Watching

## [0.45.0] - 2026-08-23

### Added

- The furthest watched episode to history entries and cards
- An account history pull at startup so devices share progress
- Account reporting for the embedded site player

### Fixed

- Continue Watching dropping a title after an episode finishes instead of offering the next one

## [0.44.20] - 2026-08-23

### Removed

- The temporary player resource probe now that the decoder leak is fixed

## [0.44.19] - 2026-08-23

### Fixed

- The automatic episode switch stranding a video decoder per advance by closing the running player first

## [0.44.18] - 2026-08-23

### Added

- A temporary player resource probe to the test build for diagnosing the repeated-playback renderer crash

## [0.44.17] - 2026-08-21

### Added

- Silent background refresh for fresh offline caches

### Fixed

- Live schedule updates while preserving focus and scroll

## [0.44.16] - 2026-08-21

### Fixed

- Collections to render from the first available cached source

## [0.44.15] - 2026-08-21

### Added

- Offline-first cache for collections, genres and schedule

### Fixed

- Focus and scroll restoration after returning from nested pages

## [0.44.14] - 2026-08-20

### Fixed

- Episode numbers normalized across playback, resume history and stream resolvers

## [0.44.13] - 2026-08-19

### Fixed

- Schedule posters increased by 20 percent

## [0.44.12] - 2026-08-19

### Fixed

- Schedule YA ratings loaded from title details when schedule data omits them

## [0.44.11] - 2026-08-19

### Fixed

- Release-order YA ratings aligned to the right edge

## [0.44.10] - 2026-08-19

### Fixed

- Auto-next player cascade by binding each watcher to one video and ignoring stale callbacks

## [0.44.9] - 2026-08-19

### Fixed

- YummyAnime Lampa button to retain native height while remaining 20 percent wider

## [0.44.8] - 2026-08-19

### Added

- YA rating to release order and schedule day lists

### Removed

- Japan labels from dashboard copy

### Fixed

- Auto-next skipping one extra episode because Lampa playlist and plugin both advanced
- Native Lampa YummyAnime rating to YA text in brand color
- YummyAnime Lampa button height and increase width by 20 percent

## [0.44.7] - 2026-08-18

### Removed

- The duplicate YummyAnime API check from Settings

### Fixed

- Schedule dubbing labels to respect enabled playback sources

## [0.44.6] - 2026-08-17

### Fixed

- Dashboard library preview contract after section-rail focus navigation change

## [0.44.5] - 2026-08-17

### Fixed

- Android dashboard focus vanishing for one step on the section rail

## [0.44.4] - 2026-08-17

### Fixed

- Schedule title poster size increased by about 50 percent

## [0.44.3] - 2026-08-17

### Fixed

- Release cut past already published 0.44.1 with schedule crash and translation list fixes

## [0.44.2] - 2026-08-17

### Fixed

- Schedule page crash from a leftover createAvailability call after translation list rewrite

## [0.44.1] - 2026-08-17

### Added

- Per-episode voice and subtitle team lists on the schedule page

### Fixed

- Schedule day focus navigation jumping between chips and titles

## [0.44.0] - 2026-08-17

### Added

- Per-source visibility toggles for Kodik, Alloha, CVH, Sibnet and Aksor

### Changed

- Preferred player to ask / internal Lampa / external Android chooser

### Fixed

- Confusing shared “player” wording by splitting sources and playback players in settings and voice selection
- Preferred-player selection being inactive outside Android and locked to the internal Lampa player

## [0.43.4] - 2026-08-17

### Fixed

- AniSkip suggest-skip buttons being visible but unreachable with a TV remote

## [0.43.3] - 2026-08-17

### Fixed

- Title detail opening with focus on Watch instead of the title name

## [0.43.2] - 2026-08-17

### Fixed

- TV focus not returning to the title page after closing rating or comment-reply Select windows

## [0.43.1] - 2026-08-17

### Fixed

- External Android player options being offered on Tizen, WebOS, and other non-Android platforms

## [0.43.0] - 2026-08-16

### Fixed

- Genre and collection Enter navigation on legacy Lampa Card onEnter
- Native TMDB near-miss matches for similar live-action titles
- Lampa global Search crash from a missing YummyAnime source params object

## [0.42.49] - 2026-08-16

### Fixed

- Lampa global Search crash caused by a YummyAnime source without params

## [0.42.48] - 2026-08-16

### Fixed

- Opening YummyAnime titles in Lampa when a similar live-action TMDB title shares the year
- Native TMDB matching to prefer animation and reject near-miss localized titles

## [0.42.47] - 2026-08-16

### Fixed

- Genre and collection Enter by replacing Lampa Card `onEnter` instead of adding a second DOM handler
- Duplicate Activity entries that required two Back presses and hung after a few opens

## [0.42.46] - 2026-08-16

### Fixed

- Genre and collection opening on Lampa builds that mutate card `params`
- Duplicate navigation without relying on a native click event

## [0.42.45] - 2026-08-16

### Fixed

- Duplicate genre and collection activity entries by using one Lampa-native enter handler per tile
- The tile hub loader after rebuilding a screen evicted from Lampa's activity history

## [0.42.44] - 2026-08-16

### Fixed

- Tile hub return navigation by removing duplicate enter handlers and ignoring late responses after a screen closes
- Loading indicators persisting after genre and collection pages finish or fail

## [0.42.43] - 2026-08-16

### Fixed

- Duplicate genre and collection navigation entries that caused loading screens when returning to tile hubs
- Recommended title focus leaving the visible horizontal row when navigating left

## [0.42.42] - 2026-08-16

### Fixed

- Genre and collection tile clicks to open a separate catalog page with the old working loader

## [0.42.41] - 2026-08-16

### Fixed

- Genre and collection pages hanging on load by isolating catalog query params from Lampa InteractionCategory and always clearing the activity loader

## [0.42.40] - 2026-08-16

### Added

- Readable collection titles directly to catalog tiles

### Fixed

- Genre and collection pages getting stuck when the YummyAnime API is unavailable

## [0.42.39] - 2026-08-16

### Added

- Adaptive TV navigation and responsive tile layouts

### Changed

- Genres and Collections into focused tile catalogs

## [0.42.38] - 2026-08-16

### Fixed

- Search input showing duplicate fields on some devices by preferring Input.edit API and adding double-show guard

## [0.42.37] - 2026-08-16

### Fixed

- Genre and collection tile cards showing portrait — mark items-line row container after build so CSS can style all cards reliably

## [0.42.36] - 2026-08-16

### Fixed

- Genre and collection shortcut cards using Lampa's node-only render callback

## [0.42.35] - 2026-08-16

### Added

- A TV-native collection shortcut row above collection rails

## [0.42.34] - 2026-08-16

### Changed

- Genre shortcuts into a TV-native horizontal card row

## [0.42.33] - 2026-08-16

### Fixed

- Catalog rendering after adding genre shortcut tiles

## [0.42.32] - 2026-08-16

### Added

- Genre shortcut tiles above the Genres hub rows

## [0.42.31] - 2026-08-16

### Added

- Faster parallel genre hub loading and a 15-minute row cache

## [0.42.30] - 2026-08-16

### Fixed

- Genres and Collections hubs by loading all rail rows before render

## [0.42.29] - 2026-08-16

### Fixed

- Rail pagination using the focused DOM row instead of stale Lampa state

## [0.42.28] - 2026-08-16

### Fixed

- Repeated four-row loading without relying on Lampa scroll events

## [0.42.27] - 2026-08-16

### Fixed

- Genres and Collections stopping after the eighth hub row

## [0.42.26] - 2026-08-16

### Fixed

- Genres and Collections hub rows not loading after the first four

## [0.42.25] - 2026-08-16

### Added

- Internal Lampa player to the preferred player setting

## [0.42.24] - 2026-08-16

### Added

- Endings-only and suggest-skip AniSkip modes

## [0.42.23] - 2026-08-16

### Fixed

- Keep YummyTV integration disabled by default

## [0.42.22] - 2026-08-16

### Fixed

- YummyTV integration being disabled by default

## [0.42.21] - 2026-08-16

### Fixed

- Usage policy Close button asking Lampa to exit the app

## [0.42.20] - 2026-08-16

### Fixed

- Watch flow reopening playback choice and killing the player

## [0.42.19] - 2026-08-16

### Fixed

- Refusing a parent TMDB series when YummyAnime is a later season

## [0.42.18] - 2026-08-16

### Fixed

- TMDB card lookup for YummyAnime season sequels like Grand Blue 2

## [0.42.17] - 2026-08-16

### Fixed

- Lampa card lookup from the title page missing English aliases

## [0.42.16] - 2026-08-16

### Fixed

- TV card posters looking pixelated after downscale

## [0.42.15] - 2026-08-15

### Added

- Lazy batch loading to collection rows

## [0.42.14] - 2026-08-15

### Added

- Account-list icons on posters from catalog data

### Fixed

- Focused catalog year overlapping the poster

## [0.42.13] - 2026-08-15

### Fixed

- Continue watching list emptying while the dashboard still shows the last title

## [0.42.12] - 2026-08-15

### Added

- Focusable fullscreen poster viewing on title cards

## [0.42.11] - 2026-08-15

### Added

- Lazy batch loading to genre rows

## [0.42.10] - 2026-08-15

### Fixed

- My lists, collection, and genre cards to render as horizontal Lampa rows

## [0.42.9] - 2026-08-15

### Added

- Collection card rows like my lists
- Genre card rows like my lists

## [0.42.8] - 2026-08-15

### Fixed

- My lists rails to use Lampa card size
- Collections to show collection cards again
- Genres to open the picker again

## [0.42.7] - 2026-08-15

### Fixed

- YummyAnime sidebar item disappearing and not keeping its saved menu place

## [0.42.6] - 2026-08-15

### Fixed

- Trailer playback

## [0.42.5] - 2026-08-15

### Added

- Collection card rows
- Genre card rows

### Fixed

- My lists card rows

## [0.42.4] - 2026-08-14

### Fixed

- Catalog card row spacing

## [0.42.3] - 2026-08-14

### Fixed

- Catalog card size
- Title card grid centering

## [0.42.2] - 2026-08-14

### Fixed

- Catalog poster sharpness

## [0.42.1] - 2026-08-14

### Removed

- Public application key setting
- Official extension wording

## [0.42.0] - 2026-08-14

### Added

- Official YummyAnime extension label

### Removed

- Russian documentation

### Fixed

- Dist bundle newlines
- Linux CI CRLF mismatch

## [0.41.46] - 2026-08-13

### Changed

- Show unread notifications on the home tile even when the counts API returns 0, by checking the notification list and keeping the cache in sync

## [0.41.45] - 2026-08-13

### Changed

- Pull YummyAnime watch progress into local history so title cards, resume and Continue Watching use the account, not only Lampa playback

## [0.41.44] - 2026-08-13

### Changed

- Keep a permanent test install URL at dist/index.js, without a version query that pins Lampa to an old build

## [0.41.43] - 2026-08-13

### Changed

- Stop a sidebar menu error from aborting plugin registration, so settings and YummyAnime screens still load

## [0.41.42] - 2026-08-13

### Changed

- Keep the YummyAnime sidebar item visible and in its saved place on devices where Lampa's menu editor drops plugin buttons

## [0.41.41] - 2026-08-13

### Changed

- Keep a production install URL separate from the experimental dist URL, tag verified releases, and roll production back by promoting an earlier git tag

## [0.41.40] - 2026-08-13

### Added

- A single script that updates the plugin version in src/config.js, README, docs, changelog, the install URL, and the built dist bundle

## [0.41.39] - 2026-08-13

### Changed

- Synchronized Russian and English documentation with the current installation URL
- Documented Ukrainian localization and the title-detail voice-team and subtitle panel
- Updated the documented project structure after extracting the title-detail module

## [0.41.38] - 2026-08-13

### Changed

- Focus the last-watched dubbing in the voice picker when opening Watch, using the previous episode's saved voice when that group is still available

## [0.41.37] - 2026-08-13

### Changed

- Share one cached `/videos` request across catalog cards, title-card episode stats, translation chips, and the Watch menu, with TTL, a bounded cache, and abort when the title card closes

## [0.41.36] - 2026-08-13

### Changed

- Show watched episode numbers on the title card (`10, 13` or `1–100`) instead of a count that looks like the first N episodes; collapse long lists into ranges and truncate sparse ones

## [0.41.35] - 2026-08-13

### Changed

- Open the voice and episode pickers without waiting on Jikan episode titles; reuse the title-page videos request from memory so Watch does not refetch before the dubbing list

## [0.41.34] - 2026-08-13

### Removed

- The remote-focus pause on the dashboard: keep D-pad movement instant, and stop scaling tiles, ambient layers, and intro art on every focus change

## [0.41.33] - 2026-08-13

### Changed

- Extract the YummyAnime title Detail page into `src/ui-detail.js` (`LampaYaniDetail.create`) so the main UI shell delegates detail rendering through injected dependencies

## [0.41.32] - 2026-08-13

### Changed

- Extract shared title-card mapping (`toCard`, ratings, media meta, watched-episode progress) into `src/ui-card-model.js` so catalog, detail, and Lampa card integration share one model

## [0.41.31] - 2026-08-13

### Added

- Portrait / short-height / ultra-wide CSS breakpoints for vertical emulator windows, 720p-class viewports, and 4K reading width

### Changed

- Scale card overlay density by font-relative `em` size so Lampa interface scale, 720p, and 4K do not change when badges collapse

## [0.41.30] - 2026-08-13

### Added

- Shared section states for skeleton loading, API offline, cached data, truly empty lists, and retry across schedule, notifications, status, releases, translations, updates, recommendations, and collections

### Changed

- Mark stale API fallback payloads so screens can show a cached-data banner instead of looking like a live empty failure

## [0.41.29] - 2026-08-13

### Changed

- Unify small-poster card overlays by priority: list status and playback progress stay first, then fresh episode, quality/voices, genre top, and ratings
- When the poster is crowded, secondary badges hide in that order instead of overlapping; top-start media and top-end fresh/history badges keep separate lanes

## [0.41.28] - 2026-08-13

### Changed

- Classify detail-page translations by dubbing labels from real Yani names: voice prefixes like `Озвучка Kazoku Sub` / `Озвучка SubVost` stay in voice teams, while `Субтитры …`, SoftSub/HardSub/сабы variants still go to subtitles

## [0.41.27] - 2026-08-12

### Added

- Anonymized YummyAnime API response fixtures for catalog/detail, videos, schedule, lists, comments, notifications, and history/progress under `tests/fixtures/yani-api/`

### Changed

- Guard those envelopes with a contract test that runs the real normalizers so API shape drift fails CI before a broken release

## [0.41.26] - 2026-08-12

### Changed

- Speed up catalog/dashboard card paints: keep existing rating chips instead of rebuilding them on every Lampa `cardRender`, sync overlay classes once per decorate, and cache local playback history briefly while many cards resolve progress
- Drop per-chip focus shadows that were expensive on weak TV WebViews

## [0.41.25] - 2026-08-12

### Changed

- Gate GitHub Pages deploy on JavaScript syntax checks, the full contract-test suite, a fresh `node build.js`, and a `dist/index.js` freshness check against sources
- Keep the YummyStatus snapshot refresh best-effort (`continue-on-error`) so a status API outage cannot block plugin publishing

## [0.41.24] - 2026-08-12

### Changed

- Unified catalog and title-detail ratings into one compact logo+score chip panel with consistent logo size and clearer card focus
- Keep at most three positive ratings on cards (YummyAnime first) and lift the panel above list, playback, and progress overlays so it no longer collides with quality badges or footer chrome

## [0.41.23] - 2026-08-12

### Changed

- Extracted native Lampa card resolve, reverse Yummy match, and full-detail rating/button decoration into `src/ui-standard-card.js`
- Kept `openYummyDetail` and online-source registration in `ui.js`

## [0.41.22] - 2026-08-12

### Changed

- Extracted playback select menus, return-focus helpers, and video URL/player-key utils into `src/ui-playback-menu.js`
- Left stream launch, Alloha policy, and player watchers in `ui.js` for the next standard-card extraction

## [0.41.21] - 2026-08-12

### Changed

- Extracted local playback history storage and Continue Watching progress UI into `src/ui-playback-history.js`
- Kept player progress watchers and flush callbacks in `ui.js` for the next playback-menu extraction

## [0.41.20] - 2026-08-12

### Changed

- Extracted YummyAnime catalog card bind/open helpers into `src/ui-card-bind.js`
- Left Continue Watching history-card overrides in `ui.js` for the next progress/history extraction

## [0.41.19] - 2026-08-12

### Changed

- Extracted shared YummyAnime card decoration helpers into `src/ui-card-renderers.js`
- Kept catalog card open/bind lifecycle in `ui.js` and wired decoration through `LampaYaniCardRenderers.create`

## [0.41.18] - 2026-08-12

### Changed

- Show only the dubbing or subtitle team name on title-detail translation chips when a team is present
- Keep the generic “Озвучка” / “Субтитры” label only for entries without a team name

## [0.41.17] - 2026-08-12

### Changed

- Show the full genre description in the catalog header instead of clamping it to two lines
- Keep catalog TV-remote focus on title cards only: the sort/filter command deck is no longer a D-pad target and remains reachable via color/number shortcuts and mouse clicks

## [0.41.16] - 2026-08-12

### Added

- A dedicated title-detail panel listing unique voice teams and subtitle releases

### Changed

- Shared the video request with episode statistics and added lightweight reduced-motion-aware presentation

### Removed

- Player names and duplicate translation entries from this informational panel

## [0.41.15] - 2026-08-12

### Added

- Lightweight reveal motion with automatic reduced-motion and weak-device fallbacks

### Changed

- Redesigned video quality and dubbing availability as one compact glass-style card indicator

## [0.41.14] - 2026-08-12

### Added

- Compact episode and playback percentage indicators to YummyAnime cards
- A slim progress bar that updates on visible cards after playback progress changes

## [0.41.13] - 2026-08-12

### Added

- Compact freshness labels to updated title cards: Today, Yesterday, or a localized date

### Changed

- Highlighted recently updated cards without making extra API requests

## [0.41.12] - 2026-08-12

### Added

- Distinct compact colors for ongoing, released and announced title states

### Changed

- Included watched/available episode progress in the card metadata line using account-list data or reliable local playback history without extra API requests

## [0.41.11] - 2026-08-12

### Added

- A compact metadata line below title cards with media type, release status, available episode counts and year when supplied by YummyAnime

### Removed

- The duplicate media-type badge from poster artwork and retained quality, dubbing and genre-top badges

## [0.41.10] - 2026-08-12

### Changed

- Load the full localized genre description from the YummyAnime genre endpoint and keep the bundled description as an offline fallback
- Cache genre details for 24 hours and decode API HTML entities before displaying plain text in the TV catalog header

## [0.41.9] - 2026-08-12

### Added

- A compact trophy badge with the actual top-100 position to cards in a genre catalog

### Changed

- Corrected the Popular sort direction so genre positions are derived from the API's real best-first order; the badge remains self-contained with an embedded SVG

## [0.41.8] - 2026-08-12

### Added

- Localized textual genre descriptions when the YummyAnime API only provides a genre title and identifier

### Changed

- Expanded the genre catalog header to show a readable two-line description instead of truncating it to one line

## [0.41.7] - 2026-08-12

### Changed

- Embedded remote color and number hints into Schedule day/release controls and the actionable More cards in My Lists, removing the separate shortcut legends

## [0.41.6] - 2026-08-12

### Changed

- Replaced the separate catalog remote legend with compact color and number badges embedded directly into the corresponding filter and sorting buttons

## [0.41.5] - 2026-08-12

### Added

- Compact remote-control legends and color-key shortcuts to Schedule and My Lists: day navigation and release focus in Schedule; direct account-list and watch-history access in My Lists

## [0.41.4] - 2026-08-12

### Added

- A compact TV remote legend to catalog controls and color/number shortcuts for catalog modes, sorting, filters and returning to the first row

## [0.41.3] - 2026-08-12

### Fixed

- Catalog remote handlers on Android/TV Lampa builds, where `Controller.enabled()` returns the active controller directly instead of a nested `controller` field

## [0.41.2] - 2026-08-12

### Fixed

- Vertical catalog navigation for Lampa builds that do not expose Down links through `Navigator`: the remote now selects the closest poster in the next grid row and scrolls it into view

## [0.41.1] - 2026-08-12

### Changed

- Kept the last focused poster in sync and added a scroll fallback when the next catalog row is not yet available

### Fixed

- Catalog remote navigation after the new command deck: Down now rebuilds the poster collection before moving focus into it

## [0.41.0] - 2026-08-12

### Added

- One bounded focus-state manager for catalog, search results, account lists, My Lists, schedule and title details

### Changed

- Restored logical focus keys and scroll positions after a screen rerender instead of relying only on stale DOM nodes
- Routed temporary Select and Input returns through the same restoration mechanism
- Kept at most 32 screen states to avoid unbounded memory growth during long TV sessions

## [0.40.5] - 2026-08-12

### Added

- Inline expand, collapse and Back handling while preserving the last focused title

### Changed

- Replaced the permanently expanded account-list sorting row with a compact TV-friendly sorting capsule
- Kept list identity, item count and the active sorting mode visible without taking space from the poster grid

## [0.40.4] - 2026-08-12

### Added

- Predictable navigation from the first card row to sorting and filters, and back to the last focused title

### Changed

- Replaced the floating catalog toolbar with an integrated horizontal command deck designed for TV remotes
- Kept genre title and description above catalog controls and removed the unused right-side layout gap

## [0.40.3] - 2026-08-12

### Added

- A persistent selected-genre header with the genre name and API description, including a localized fallback

### Changed

- Replaced the sorting popup with an inline five-mode TV rail controlled directly by Up, Down, Left, Right and OK
- Kept list cards and sorting inside the same Lampa controller to make remote navigation predictable
- Preserved genre context after sorting and filtering the catalog

## [0.40.2] - 2026-08-12

### Added

- Distinct icons, colors and a clear current-sort marker for every sorting mode

### Changed

- Replaced the generic list sorting popup with a dedicated TV-friendly selector
- Restored focus to the sorting card after Back/Left and removed stale sorting overlays when leaving a list

## [0.40.1] - 2026-08-12

### Added

- Compact list badges and playback progress bars to title posters

### Changed

- Redesigned My Lists with a distinct color and icon for every account list and watch history
- Replaced the generic More poster with a list-specific card showing the list size and destination
- Reworked the single TV-friendly sorting control to show the current list, item count and active sort order

## [0.40.0] - 2026-08-12

### Added

- Regression coverage for dashboard request cancellation, refresh scheduling and responsive state indicators

### Changed

- Finalized the dashboard data lifecycle with chapter-level loading, ready, partial, cached, empty and offline states
- Staggered personal history, list and notification refreshes to reduce startup pressure on low-memory devices
- Cancelled pending dashboard requests and timers when leaving the screen
- Kept chapter state indicators compact on narrow layouts and motion-safe on reduced-motion devices

## [0.39.16] - 2026-08-12

### Added

- Chapter-specific focus contours to dashboard actions

### Changed

- Matched tile accents and navigation arrows to each section color
- Preserved the high-contrast light focus surface required for TV viewing

## [0.39.15] - 2026-08-12

### Changed

- Redesigned the dashboard section rail as a numbered chapter spine
- Expanded the active chapter into a color-coded capsule while keeping inactive chapters compact
- Preserved TV focus labels and added a matching service chapter accent

## [0.39.14] - 2026-08-12

### Added

- Compact color-coded chapter markers to every dashboard section

### Changed

- Structured the dashboard as five stable visual chapters
- Highlighted the current chapter without adding focusable controls or API work

## [0.39.13] - 2026-08-12

### Added

- A live section breadcrumb to the dashboard header

### Changed

- Synchronized header, active-panel and background accents with the focused dashboard group
- Kept the new context entirely local with no additional API requests

## [0.39.12] - 2026-08-12

### Changed

- Recolored the Catalog card-stack illustration to violet, coral, blue, and mint

### Removed

- The repeated white cards and avoided flag-like color associations

## [0.39.11] - 2026-08-12

### Added

- Lightweight section-aware dashboard atmosphere for clearer TV remote navigation context

### Changed

- Dashboard waves and color accents now follow Browse, Episode Flow, Library, Discover, and Service focus groups
- Kept the new visual transitions disabled in reduced-motion mode and covered the behavior with regression tests

## [0.39.10] - 2026-08-12

### Added

- A regression contract for Home lifecycle helper scope

### Changed

- Kept the section rail in the Home controller collection after lifecycle transitions

### Fixed

- The dashboard startup crash caused by the controller collection helper being scoped inside `create()`

## [0.39.9] - 2026-08-12

### Added

- A live library pulse summarizing resumable and tracked titles
- Focus-aware timeline nodes for Continue Watching, My Lists and Updates

### Changed

- Redesigned My Library as a connected activity stream rather than a plain card stack
- Reused existing personal snapshots without adding API traffic

## [0.39.8] - 2026-08-12

### Added

- A layered title portal, animated genre tags and a focused search beam
- Compact artwork scaling for narrow screens

### Changed

- Gave Catalog, Genres and Search distinct visual identities on the dashboard
- Improved the browse panel proportions while preserving all TV actions

## [0.39.7] - 2026-08-12

### Added

- A live service hub that reflects API, degraded, cached and unavailable states
- Responsive and reduced-motion behavior for the new service composition

### Changed

- Redesigned the dashboard service area as a connected profile-and-API constellation
- Kept account, notification and status actions fully focusable while reducing visual weight

## [0.39.6] - 2026-08-12

### Added

- Compact featured-release and featured-collection previews to the dashboard Discover block

### Changed

- Made both previews focusable and directly actionable from a TV remote
- Reused the existing dashboard feed snapshot without adding API requests
- Preserved responsive and low-memory behavior for preview artwork

## [0.39.5] - 2026-08-12

### Added

- Direct navigation from Japan broadcast and waiting stages to Schedule
- Direct navigation from the available translation stage to New Translations
- Focus styling and accessible labels for the flow actions

### Changed

- Made the episode-flow stages focusable from a TV remote

## [0.39.4] - 2026-08-12

### Added

- Direct jumps to the first action in each dashboard group
- An explicit rail focus state and included the rail in Lampa's focus collection

### Changed

- Made the dashboard section rail focusable and usable with a TV remote

## [0.39.3] - 2026-08-12

### Changed

- Used the last real card focus when a Lampa build places its focus class on another element
- Replaced fragile above-card detection with stable first-row geometry
- Passed the sorting button DOM node directly to Lampa's focus controller

### Fixed

- Up navigation from the first account-list card row to the sorting button

## [0.39.2] - 2026-08-12

### Added

- Clear focus, arrow and accessibility states while keeping the compact summary layout

### Changed

- Made the dashboard summary metrics focusable quick actions for a TV remote
- Linked broadcasts today, new translations and Continue Watching directly to their full sections
- Restored the corresponding main dashboard tile as the saved focus destination

## [0.39.1] - 2026-08-12

### Added

- A clear play affordance, progress state, focus styling and contextual header details

### Changed

- Turned the three dashboard Continue Watching previews into TV-focusable quick-resume actions
- Opened the saved episode and playback position directly while retaining the full Continue Watching section
- Reused the merged local and YummyAnime history snapshot without adding another API request

## [0.39.0] - 2026-08-12

### Added

- Local sorting to every YummyAnime account list: recently added, progress, rating, release year and title

### Changed

- Replaced a multi-button toolbar concept with one compact TV-friendly sorting panel
- Made the panel reachable with Up from the first card row and Down returns to the previously focused card
- Kept the selected mode separately for each user list and applied it without another API request
- Preserved pagination after sorting and added Russian, English and Ukrainian labels

## [0.38.2] - 2026-08-12

### Changed

- Cached successful YummyAnime-to-TMDB card matches for 30 days
- Cached unresolved titles briefly to prevent repeated request storms while retaining automatic retries
- Deduplicated concurrent native-card lookups triggered by repeated TV input or Lampa events
- Limited the persistent native-card cache and rejected invalid cached TMDB identifiers

## [0.38.1] - 2026-08-12

### Changed

- Grouped notifications into Today, Yesterday and Earlier sections
- Displayed navigation arrows only for notifications that can really open an anime title
- Kept informational and system notifications focusable for scrolling without implying a broken link
- Preserved date grouping while loading additional notification pages

## [0.38.0] - 2026-08-12

### Added

- A compact notification summary and grouped bulk actions in a dedicated toolbar

### Changed

- Rebuilt notifications as clear TV-friendly cards with type icons, hierarchy and unread state
- Correctly converted YummyAnime `title_html` and `text_html` fields into readable plain text
- Opened new-episode notifications through their catalog slug instead of treating `object_id` as an anime id
- Improved pagination, empty states, focus restoration and read-state feedback

## [0.37.9] - 2026-08-12

### Added

- A five-minute per-account playback snapshot to keep repeated dashboard visits fast

### Changed

- Merged local and YummyAnime server progress in the dashboard Continue Watching summary
- Updated the count, current title and visual preview after the lightweight background refresh
- Deduplicated local and remote records and excluded completed or dropped titles
- Reused fresh list exclusions instead of downloading the user library on every visit

## [0.37.8] - 2026-08-12

### Changed

- Distinguished real zero counts from unavailable dashboard data
- Displayed an em dash and a subdued dashed metric when its API source is unavailable
- Preserved valid zero values when the API successfully returns an empty schedule or feed
- Continued to display cached metrics during partial and complete outages

## [0.37.7] - 2026-08-12

### Changed

- Widened the dashboard summary area so all three metrics remain understandable on TV screens
- Allowed metric labels to wrap to two lines instead of truncating important words
- Rebalanced the contextual header and summary widths at desktop and medium breakpoints
- Preserved the compact icon-and-count layout on narrow screens

## [0.37.6] - 2026-08-12

### Added

- Matching Russian, English and Ukrainian labels

### Changed

- Renamed the ambiguous Today dashboard metric to Broadcasts today
- Clarified that the number represents scheduled Japanese anime broadcasts

## [0.37.5] - 2026-08-12

### Added

- A smart initial dashboard focus based on the existing priority signal
- Fallbacks for hidden or disabled dashboard sections

### Changed

- Preferred continue watching, unread notifications, fresh translations or recommendations on a fresh visit
- Preserved the user's last valid dashboard position ahead of the automatic choice
- Kept asynchronous data refreshes from moving focus after the dashboard is already active

## [0.37.4] - 2026-08-12

### Added

- The nearest broadcast time and title to the daily schedule metric
- The latest title and dubbing to the translation metric
- The current title, episode and progress to the continue-watching metric

### Changed

- Enriched the existing dashboard summary instead of adding duplicate navigation blocks
- Kept the summary non-focusable and hid secondary text on narrow screens

## [0.37.3] - 2026-08-12

### Added

- A regression contract for callback visibility from the Lampa controller `start()` handler

### Changed

- Kept contextual-header and broadcast-countdown callbacks in the full Home component lifecycle
- Cleared retained dashboard callbacks and release data when Home is destroyed

### Fixed

- The dashboard crash after returning from Collections and other child screens

## [0.37.2] - 2026-08-11

### Added

- A localized countdown to the nearest Japanese broadcast in the episode-flow header

### Changed

- Switched the indicator to an aired state when the cached or live release time has passed
- Recalculated the countdown whenever focus returns to the dashboard without a permanent timer
- Reused the existing schedule payload and dashboard snapshot without extra API requests

## [0.37.1] - 2026-08-11

### Added

- A non-focusable curved section rail for orientation on the long dashboard

### Changed

- Highlighted browse, episode flow, library, discovery and service as focus moves
- Restored the correct rail position together with the last dashboard focus
- Hid the rail on narrow screens and removed its transitions in reduced-motion mode

## [0.37.0] - 2026-08-11

### Added

- Focused-section titles, live preview metadata, poster backdrops and group color accents

### Changed

- Turned the dashboard header into a contextual view of the currently focused section
- Updated the header when asynchronous dashboard insights arrive while a tile remains focused
- Disabled contextual artwork on narrow, reduced-motion, low-memory and low-CPU devices

## [0.36.9] - 2026-08-11

### Added

- Current release and featured collection previews to the dashboard discovery panel
- Feed-derived titles, metadata, collection size and poster artwork without extra requests

### Changed

- Preserved discovery previews in the resilient dashboard snapshot during API outages
- Kept artwork disabled on reduced-motion, low-memory and low-CPU devices

## [0.36.8] - 2026-08-11

### Added

- A resilient 24-hour local snapshot for dashboard schedule and feed insights
- Clear live, partial, cached and offline freshness indicators to the dashboard header

### Changed

- Preserved cached schedule or translation data when only one YummyAnime endpoint responds
- Prevented stale counters, previews and artwork from surviving a successful empty refresh

## [0.36.7] - 2026-08-11

### Added

- An at-a-glance dashboard summary for today's releases, new translations and unfinished viewing

### Changed

- Reused existing schedule, feed and local-history data without adding network requests
- Hid summary metrics for dashboard sections disabled in settings
- Kept the summary non-focusable and compact on narrow screens

## [0.36.6] - 2026-08-11

### Added

- A compact three-title continue-watching preview to the personal dashboard panel
- Coverage for preview ordering, progress bounds, empty history and focus persistence

### Changed

- Restored the last focused dashboard tile and its visible scroll position after returning from a section
- Kept the preview non-focusable and disabled its poster artwork on constrained devices

## [0.36.5] - 2026-08-11

### Added

- Poster artwork to the active schedule, translation and continue-watching dashboard tiles
- A deterministic personal priority accent for resume, notifications, fresh translations and recommendations

### Changed

- Disabled dashboard artwork on reduced-motion, low-memory and low-CPU devices
- Reused existing schedule, feed and local-history payloads without adding API data requests

## [0.36.4] - 2026-08-11

### Added

- Cached unread-notification counts to the dashboard for signed-in users
- Live operational, degraded and unavailable states to the YummyAnime status tile

### Changed

- Reused feed and schedule requests for health signals instead of adding another API request
- Kept service indicators non-focusable and resilient to partial endpoint failures

## [0.36.3] - 2026-08-11

### Added

- A compact three-stage episode flow from Japanese broadcast through translation wait to an available dub
- Localized fallback states and a reduced-motion-safe visual timeline without adding TV focus stops

### Changed

- Matched recent broadcasts against translation feed events by YummyAnime title and episode identifiers

## [0.36.2] - 2026-08-11

### Added

- Local continue-watching counts and the latest resumable title to the dashboard
- Cached personal-list and tracked-title counters without loading the full user library
- The signed-in YummyAnime user name to the account dashboard tile

### Changed

- Kept the last successful personal statistics visible when the YummyAnime API is unavailable

## [0.36.1] - 2026-08-11

### Added

- Live dashboard previews for the nearest scheduled broadcast and latest available translation
- Today's schedule count alongside the existing feed counters

### Changed

- Kept dashboard rendering resilient when either the schedule or feed API is unavailable

## [0.36.0] - 2026-08-11

### Added

- A visual dashboard header, responsive panel hierarchy and active-panel focus feedback for TV remotes

### Changed

- Rebuilt the YummyAnime dashboard into clear browse, episode-flow, personal, discovery and service zones
- Combined the Japanese schedule and new translation entry points in one prominent release panel while preserving the full schedule screen
- Restored a deterministic first focus target and added mouse/touch activation to every dashboard tile

## [0.35.2] - 2026-08-11

### Changed

- Extracted trailer loading, rendering and TV navigation into a dedicated UI module
- Preserved external YouTube routing, offline icons and restorable selection dialogs
- Reduced the main UI monolith without changing detail-page trailer behavior

## [0.35.1] - 2026-08-11

### Changed

- Extracted catalog sorting, filtering and TV remote navigation into a dedicated UI module
- Preserved catalog API loading and pagination behavior while reducing the main UI monolith

## [0.35.0] - 2026-08-11

### Added

- TV-friendly catalog filters for anime type, release status and release period
- A compact active-filter counter to the existing catalog toolbar

### Changed

- Kept filter definitions and query transformations in a separate testable module

## [0.34.9] - 2026-08-11

### Changed

- Extracted YummyAnime search integration from the main UI module
- Debounced global Lampa search requests by 400 ms and ignored stale responses
- Ranked results against all known title aliases and added a bounded short-lived search cache
- Preserved dashboard focus when the search input is cancelled

## [0.34.8] - 2026-08-11

### Added

- Compact live counts to New Translations, New Releases and Collections dashboard tiles

### Changed

- Derive every count from the existing cached `/feed` request without blocking dashboard rendering
- Count unique anime and collections instead of raw duplicate feed events
- Keep the dashboard silent and fully interactive when feed insights are unavailable

## [0.34.7] - 2026-08-11

### Changed

- Deduplicate New Translations so each anime appears only once with its latest feed event
- Sort translation cards by event time and show episode, dubbing and player on the newest entry
- Display a compact additional-update count when the feed contains multiple events for one title
- Move translation feed logic out of the main UI module and add a localized empty state

## [0.34.6] - 2026-08-11

### Added

- Lightweight organic decoration without introducing image or animation overhead on low-power devices

### Changed

- Group New Releases, Top Rated, For You and Collections into one wide Discover block on the dashboard
- Keep every destination independently focusable by TV remote and independently configurable in settings
- Use a compact four-column layout on large screens and a two-column layout on narrow devices

## [0.34.5] - 2026-08-11

### Changed

- Rebuild Updates around Watching, Planned, Postponed and subscribed titles only
- Combine user lists, subscriptions, schedule and `/feed` `new_videos` into one latest-change timeline
- Exclude Completed and Dropped titles and keep only the newest video event per anime
- Show episode, dubbing and source details while reusing the cached account-list snapshot

## [0.34.4] - 2026-08-11

### Changed

- Personalize For You with both local playback and authorized YummyAnime watch history
- Deduplicate source titles and recommendations while limiting recommendation fan-out for low-power TV devices
- Explain recommendations with compact “Because you watched” poster badges
- Fall back to the official global top only when no personalized recommendations are available

## [0.34.3] - 2026-08-11

### Added

- A dedicated New Releases dashboard section backed by the official `/feed` `new` payload
- Release status/type badges, localized empty and error states, and a dedicated dashboard icon

### Changed

- Keep new anime separate from Japanese broadcasts and newly published translations or dubs
- Open release cards directly in YummyAnime details and preserve the established My Lists dashboard position

## [0.34.2] - 2026-08-11

### Added

- TV-focusable Overall, TV series, Movies and ONA categories
- Distinct category icons and Russian, English and Ukrainian labels

### Changed

- Turn the Best dashboard tile into a dedicated YummyAnime Top screen
- Keep each category lazily paginated and ranked through the official `/anime` top sorting parameters

## [0.34.1] - 2026-08-11

### Added

- A TV-focusable Collections tile to the YummyAnime dashboard while keeping Search as item 3
- Dedicated, lazily paginated collection pages whose anime cards open directly in YummyAnime details

### Changed

- Load initial collection previews from `/feed` and lazily extend the catalog through `/collection`
- Show compact poster mosaics, anime counts, views and likes on collection cards when available

## [0.34.0] - 2026-08-11

### Added

- A New Translations screen backed by the YummyAnime `/feed` `new_videos` data

### Changed

- Keep Search as dashboard item 3 and preserve the existing Schedule screen
- Visually pair Schedule and New Translations in a wide TV-focusable episode-flow block
- Show episode, dubbing and player information on new-translation cards when available

## [0.33.15] - 2026-08-11

### Added

- The existing Notifications screen as dashboard item 10 for signed-in users

### Changed

- Move My Lists to position 6 on the YummyAnime dashboard
- Place Account at position 11 and Status at position 12

## [0.33.14] - 2026-08-11

### Changed

- Replace the generic dashboard glow with layered curved YummyAnime wave artwork
- Animate wave drawing and small ambient pulses when the dashboard opens
- Give dashboard tiles a softer asymmetric shape and organic focus response
- Keep all decorative motion disabled on reduced-motion and low-power devices

## [0.33.13] - 2026-08-11

### Added

- Staggered tile entrance animations and subtle dashboard ambient highlights
- Focus shine, icon movement and smoother arrow feedback to YummyAnime Home

### Changed

- Disable dashboard motion on reduced-motion, low-memory and two-core devices

## [0.33.12] - 2026-08-11

### Added

- A focusable personal-rating action to the YummyAnime title page

### Changed

- Allow signed-in users to set a score from 1 to 10 or remove the current score
- Update the displayed personal score immediately after a successful API request

## [0.33.11] - 2026-08-11

### Added

- A contract check that prevents duplicate sorting SVG paths

### Changed

- Give every catalog sorting action a distinct icon
- Replace the duplicated popularity star with a trophy icon

## [0.33.10] - 2026-08-11

### Changed

- Show the YummyAnime media type as a compact badge on catalog cards
- Show the full media type separately from the title on the detail page
- Support series, films, short films, OVA, ONA, specials and music videos without modifying title text

## [0.33.9] - 2026-08-11

### Changed

- Remember the exact catalog card used to enter the sorting toolbar
- Return focus from the toolbar to that card with the TV remote left button
- Track toolbar focus independently of Lampa's inconsistent legacy CSS focus marker

## [0.33.8] - 2026-08-11

### Added

- Asynchronously loaded recommendations and comments to the active Lampa detail navigation collection

### Changed

- Restore TV-remote focus for detail sections regardless of whether the title was opened from Schedule, Top Rated, For You, Updates, or Continue Watching
- Route startup token maintenance through the automatic refresh cooldown

## [0.33.7] - 2026-08-10

### Changed

- Automatically refresh an authorized user's Bearer token every 48 hours as recommended by the YummyAnime API
- Deduplicate parallel refresh attempts before authenticated API requests
- Preserve the current token after transient refresh failures and retry after a 3-hour cooldown

## [0.33.6] - 2026-08-10

### Changed

- Install the catalog toolbar controller on Lampa's legacy `InteractionCategory` implementation
- Allow right-edge cards in every visible catalog row to enter the side toolbar with a TV remote
- Keep toolbar selectors attached after the legacy category rebuilds its limited navigation collection

## [0.33.5] - 2026-08-10

### Changed

- Initialize pagination when opening a full account list from the `More` card
- Restore lazy rendering after the first 30 titles in `My Lists`
- Keep the account-list pager compatible with both Lampa pagination method spellings

## [0.33.4] - 2026-08-10

### Changed

- Preserve Lampa's active catalog card when the category refreshes its navigation collection after vertical scrolling
- Append toolbar controls to the native category collection without resetting Navigator focus
- Restore toolbar entry from right-edge cards below the first catalog row

## [0.33.3] - 2026-08-10

### Changed

- When the embedded Alloha player is disabled, list direct and resolvable playback sources before iframe-only choices
- Prioritize Kodik and other supported stream resolvers while retaining unavailable Alloha variants at the bottom
- Apply the same capability-first ordering to both dubbing and episode selections

## [0.33.2] - 2026-08-10

### Changed

- Enter the catalog toolbar from the rightmost visible card of every grid row, including rows reached after vertical scrolling
- Ignore cards mostly hidden underneath the fixed toolbar when determining the visible right edge
- Focus the toolbar action nearest to the originating card instead of always jumping to the first action

## [0.33.1] - 2026-08-10

### Added

- A regression contract preventing legacy screens from returning to the release bundle

### Removed

- Ten unreferenced legacy screen implementations left behind after component extraction
- Obsolete status and schedule formatting helpers from the main UI bundle

## [0.33.0] - 2026-08-10

### Added

- A focusable Return to Lampa control to the legacy embedded player

### Changed

- Put catalog cards and the fixed sorting toolbar into one television navigation collection so a standard remote can enter the toolbar from the right edge
- Preserve focus after authentication, status-period and notification-list re-renders

## [0.32.3] - 2026-08-10

### Changed

- Make the television catalog side toolbar reachable with a standard directional remote from the rightmost visible card of every row
- Return from the toolbar to the exact card that was focused before entering it

## [0.32.2] - 2026-08-10

### Changed

- Keep the focused recommendation card inside its horizontal viewport while navigating both right and left with a television remote

## [0.32.1] - 2026-08-10

### Changed

- Open viewing-order entries directly in YummyAnime detail without showing a misleading failed-Lampa-card fallback notification

## [0.32.0] - 2026-08-10

### Changed

- Replace the television catalog header with a compact fixed right-side toolbar containing sorting actions and Back to top
- Enter the toolbar by pressing Right at the edge of any catalog row and return to the last focused card with Left
- Show icon labels only while focused on television screens, while retaining the horizontal toolbar on narrow touch screens

## [0.31.1] - 2026-08-10

### Changed

- Restore the title-detail controller and focused comment after closing an inline replies dialog
- Preserve the original card navigation context across comments, nested replies and paginated comment lists
- Reopen a parent comments list after its child dialog has fully closed to avoid a frozen Select controller

## [0.31.0] - 2026-08-10

### Added

- A compact fixed catalog toolbar with server-side sorting by popularity, year, rating, rating count, views, title and random order
- Remote-friendly navigation between the sorting toolbar, catalog cards and a floating Back to top control

### Changed

- Preserve active search, genre and filter parameters when changing catalog sorting

## [0.30.5] - 2026-08-10

### Changed

- Ignore temporary SSH known-hosts files, the smoke-test bundle and the removed duplicate detail-sections module

## [0.30.4] - 2026-08-10

### Removed

- An accidentally committed temporary SSH known-hosts file
- The public smoke-test plugin from the release directory
- An unused duplicate detail-sections module from source and the legacy loader

## [0.30.3] - 2026-08-10

### Changed

- Restore the originating controller, collection and focused item after closing temporary YummyAnime lists
- Apply the same return handling to genres, actions, reviews, collections, trailers and comments
- Restore the correct screen after cancelling text input from Home, account and settings screens

## [0.30.2] - 2026-08-10

### Changed

- Open preview titles from My Lists directly in the YummyAnime detail screen
- Prevent successful empty TMDB movie/TV searches from launching a duplicate aggregate lookup
- Give six alternative titles a bounded lookup window while retaining aggregate fallback for actual TMDB client failures

## [0.30.1] - 2026-08-10

### Changed

- Restore poster images in the My Lists watch-history row when local history stores the poster as a plain URL
- Support `large`, `huge` and `url` poster variants returned by YummyAnime history responses
- Merge the server watch-history metadata into local entries and recover missing legacy posters from list or detail data in small batches

## [0.30.0] - 2026-08-10

### Changed

- Restore the YummyAnime Home content controller after cancelling the search input
- Preserve the last focused Home tile so remote, mouse and touch navigation continue working after return

## [0.29.14] - 2026-08-10

### Added

- A final More card to every row which opens the complete list or watch history

### Changed

- Redesign My Lists as native Lampa-style horizontal rows instead of a shortcut grid
- Show up to 10 most recently added titles per account list and the 10 latest locally watched titles
- Keep list counts in row headings and load all previews from one cached YummyAnime list snapshot

## [0.29.13] - 2026-08-10

### Changed

- Open a selected account-list screen immediately and load its titles inside the destination Activity
- Reuse one five-minute user-list snapshot for shortcut counters and list contents instead of downloading the same large payload twice
- Keep cached list contents available when the YummyAnime API is temporarily unavailable

## [0.29.12] - 2026-08-10

### Changed

- Prevent duplicate enter/click events from opening the same user list twice
- Render large account lists in pages of 30 cards instead of constructing every card at once
- Reset the list-navigation lock when returning to Your Lists

## [0.29.11] - 2026-08-10

### Added

- Matching status icons to every Your Lists shortcut

### Changed

- Show the number of titles in each YummyAnime list without issuing a separate request per status
- Show the available local/server watch-history count and keep temporary API failures non-blocking

## [0.29.10] - 2026-08-10

### Added

- A regression contract that prevents modular components from silently returning `undefined`

### Fixed

- The Your Lists Activity factory so it returns a valid Lampa component with `create`, `start`, `render` and `destroy` methods

## [0.29.9] - 2026-08-10

### Changed

- Flush the final internal-player position locally and to YummyAnime when playback closes
- Update the already rendered Continue Watching card immediately after a progress change
- Keep the active card resume metadata synchronized with local playback storage
- Treat 75% playback as completed when no explicit completion state is available

## [0.29.8] - 2026-08-10

### Changed

- Build Continue Watching from merged local Lampa progress and YummyAnime server watch history
- Exclude titles currently placed in the user's Completed or Dropped YummyAnime lists
- Cache the exclusion set so the filter remains available during temporary API failures

## [0.29.7] - 2026-08-10

### Changed

- Separate Continue Watching from the complete YummyAnime watch history
- Keep only the latest unfinished episode for each title and hide completed episodes using duration-aware thresholds
- Persist local episode duration, dubbing and source information so resume cards remain useful after restarting Lampa
- Support nested screenshot URLs from the YummyAnime watch-history response

## [0.29.6] - 2026-08-10

### Changed

- Load every selected list, including Favorites, from its dedicated YummyAnime endpoint and use the complete list only as a network fallback
- Cache the resolved user ID and the six account lists, with stale list data available when both API requests fail
- Normalize direct and nested list response shapes before rendering cards

### Fixed

- Your Lists so a valid empty list no longer triggers a failing second request

## [0.29.5] - 2026-08-10

### Added

- A compact, focusable episode-information row to YummyAnime title details

### Changed

- Show explicit season count when available, total and aired episodes, watched episodes and average unique-episode duration
- Enrich ordinary titles in the background while deferring large video lists until focus to protect low-memory devices

## [0.29.4] - 2026-08-10

### Changed

- Load the authorized user's server-side viewing history and progress from YummyAnime
- Merge server records with local Lampa progress, deduplicate matching videos and keep local history available offline or without authorization
- Load long server histories page by page and resume the exact saved video, episode and position

## [0.29.3] - 2026-08-10

### Added

- Watch History to the Your Lists shortcut screen and reuse the existing Continue Watching component

## [0.29.2] - 2026-08-10

### Changed

- Replace the eager Your Lists API dashboard with a reliable shortcut menu for Watching, Planned, Completed, Dropped, Postponed and Favorites
- Load only the selected account list and fall back to filtering the complete account list when a dedicated endpoint is unavailable

## [0.29.1] - 2026-08-10

### Changed

- Preserve the title-detail controller and focused action throughout the playback selection chain
- Restore title interaction after cancelling source, dubbing, episode or playback-target selection and after returning from internal and external players or YummyTV
- Avoid capturing the temporary Select controller as the external-player return target

## [0.29.0] - 2026-08-09

### Added

- An authorized-only Your Lists section to the YummyAnime home screen

### Changed

- Show Watching, Planned, Completed, Dropped, On hold and Favorites with title counts and watched time
- Open each category through the existing account-list catalog and add a visibility switch for the new section
- Localize the new section in Russian, English and Ukrainian

## [0.28.0] - 2026-08-09

### Added

- Opt-out automatic viewing-progress synchronization for authorized YummyAnime users

### Changed

- Track the internal Lampa player's real position locally every ten seconds and synchronize it to YummyAnime at a bounded interval and on pause or completion
- Keep manual account-page synchronization available when automatic synchronization is disabled
- Clarify that external Android players cannot report their playback position back to Lampa

## [0.27.2] - 2026-08-09

### Changed

- Give a captured Alloha master an assumed lifetime, so the session is refreshed ahead of time even when the player never states one; a 12-minute test showed playback stalling after roughly eight minutes without it
- Stop a request from blocking on a full session refresh for longer than a client will wait, and let that refresh finish in the background

## [0.27.1] - 2026-08-09

### Added

- A test asserting that every key the UI asks for is translated and that all locales cover the Russian reference

### Changed

- Translate the detail-loading error, which used to render its own key name to the user

## [0.27.0] - 2026-08-09

### Changed

- Capture the Alloha session from the browser driver rather than from injected page code, so it is in place before the player issues its first request; this is what makes the resolver actually return a stream
- Offer the full Alloha quality ladder and default to the best rung instead of whatever the offscreen player settled on
- Keep the player's WebSocket alive from an init script so the session token keeps rotating

## [0.26.0] - 2026-08-09

### Added

- An opt-in automatic switch to the next episode at the end of the current one

### Changed

- Resolve the next episode's stream a minute and a half before it is needed, so the switch is not spent waiting on the source's player page
- Keep an automatic switch inside the running player instead of asking again where to play

## [0.25.0] - 2026-08-09

### Added

- A disabled-by-default setting choosing between openings only and openings with endings

### Changed

- Skip openings and endings in the internal player using AniSkip timestamps, resolved from the MyAnimeList id YummyAnime already reports

## [0.24.0] - 2026-08-09

### Changed

- Pass the season, episode and dubbing stated in the YummyAnime player URL into the Lampac Alloha request and its season/episode selection
- Ask Lampac to match by title whenever the title has no IMDb or Kinopoisk id, which is the common case for anime

## [0.23.0] - 2026-08-09

### Added

- A self-hosted resolver service in `server/` that opens a live Alloha session in a headless browser and proxies its HLS stream with the rotating headers the CDN requires
- A resolver client and settings entry, and try the resolver before Lampac when both are configured

### Changed

- Treat every resolved Alloha source as direct, whichever service produced it
- Run the whole test suite in CI instead of a single test file

## [0.22.0] - 2026-08-09

### Changed

- Allow unresolved Alloha sources to fall back to the original embedded site player behind a new opt-in setting
- Keep the embed disabled by default and keep the explicit warning when it is off, because it offers no Lampa timeline and no external player
- Record playback history when the embedded Alloha player actually opens

## [0.21.0] - 2026-08-09

### Changed

- Reduce poster memory pressure by removing duplicate hidden image decoding and preferring medium-size artwork
- Limit and deduplicate fallback-poster, YummyAnime and TMDB requests to avoid network bursts on low-memory devices
- Stop treating every native Lampa title without genre metadata as anime
- Inline and restore the YummyAnime logo on the native Lampa title-card button

### Removed

- An unused duplicate detail-sections module from the production bundle

## [0.20.23] - 2026-08-09

### Added

- An optional settings action for entering or clearing a custom public `X-Application` key

### Changed

- Keep the YummyAnime for Lampa public application key as the default API identity
- Use the selected public application key for login, token refresh, logout and all API requests while keeping the user Bearer token separate
- Do not create developer applications automatically

## [0.20.22] - 2026-08-09

### Changed

- Stop showing the usage policy automatically
- Keep the policy available as an explicit action in YummyAnime settings
- Explain that installing and enabling the extension constitutes agreement with the stated rules

## [0.20.21] - 2026-08-09

### Added

- A localized usage-policy window shown once on first launch
- A settings action for reopening the policy at any time

### Changed

- State that the extension is provided as is, is intended for informational purposes and must not be used for illegal activity

## [0.20.20] - 2026-08-09

### Changed

- Restore an open YummyAnime title after Lampa clears its plugin cache or reloads extensions
- Persist the YummyAnime title id outside the transient card object and recover legacy saved activities from their detail URL
- Return to YummyAnime Home instead of leaving a broken partial card when a restored activity can no longer be loaded

## [0.20.19] - 2026-08-09

### Changed

- Block unresolved Alloha sources from both internal and external media players
- Allow Alloha playback only after a configured Lampac server returns a direct stream
- Replace the iframe fallback with an explicit localized warning and avoid recording blocked attempts as watched

## [0.20.18] - 2026-08-09

### Changed

- Force the built-in Lampa engine with `Lampa.Player.runas('lampa')` when internal playback is selected
- Preserve online-stream, quality, header and poster metadata in the internal player playlist
- Stop silently falling back to an external Android player when internal playback cannot start

## [0.20.17] - 2026-08-09

### Changed

- Merge player and YummyTV actions into one "Watch" button on the YummyAnime title card
- Show the destination picker only when the optional YummyTV integration is enabled and a title ID is available

## [0.20.16] - 2026-08-09

### Changed

- Rename the title-card playback actions to "Watch in player" and "Watch in YummyTV"
- Keep the YummyTV action hidden unless its optional integration is enabled in settings

## [0.20.15] - 2026-08-09

### Added

- An optional self-hosted Lampac adapter for `/lite/alloha` and direct `/lite/alloha/video.m3u8` playback

### Changed

- Open unresolved Alloha sources in the official visible player instead of trying to send iframe URLs to a media player
- Keep direct HLS/DASH/MP4/WebM playback selectable between Lampa and external Android players
- Make the private YummyTV application integration disabled by default and configurable in settings
- Replace the YummyTV episode metadata dependency with Jikan episode data

## [0.20.14] - 2026-08-09

### Added

- A playback target setting and direct-stream picker for choosing between an external Android player and Lampa's internal player

## [0.20.13] - 2026-08-09

### Changed

- Restore Lampa controller focus after returning from external players, browsers, YouTube, or YummyTV deep links

## [0.20.12] - 2026-08-09

### Changed

- Replace unsupported-player fallback with a two-action playback picker: watch in player or watch in YummyTV when the app is installed

## [0.20.11] - 2026-08-09

### Changed

- Shorten Alloha playback handling by opening unsupported Alloha iframe players through Android's external browser bridge instead of first sending them through video-player resolution

## [0.20.10] - 2026-08-09

### Changed

- Reduce trailer navigation by opening a compact trailer picker over the detail card, and open the trailer directly when only one trailer is available

## [0.20.9] - 2026-08-09

### Changed

- Route YouTube trailer intents through the native Android browser bridge before Lampa external media handlers, so trailers open in YouTube or a browser instead of Kodi-like players

## [0.20.8] - 2026-08-09

### Changed

- Launch YummyTV deep links through Lampa's native Android bridge
- Prevent custom `yummytv://` links from opening inside Lampa's WebView

## [0.20.7] - 2026-08-09

### Added

- An Open in YummyTV action using the native `yummytv://details/{animeId}` deep link

### Changed

- Offer YummyTV when a selected source cannot be converted to a direct external-player stream

## [0.20.6] - 2026-08-09

### Added

- VK playback by resolving active embeds to direct MP4 or HLS streams with quality selection

### Changed

- Reject unavailable or deleted VK videos before opening an external player

## [0.20.5] - 2026-08-09

### Added

- Rutube HLS playback with master-playlist quality discovery

### Changed

- Forwarded resolved quality maps to Android players instead of keeping them only in the YummyAnime UI

## [0.20.4] - 2026-08-09

### Added

- Sibnet playback by resolving its player page to a direct MP4 stream

### Changed

- Forwarded source-specific HTTP headers to supported Android external players

## [0.20.3] - 2026-08-09

### Added

- Aksor player resolution and external DASH (`.mpd`) playback support

### Changed

- Show video quality, source host and episode count as a compact subtitle under each dubbing option
- Detect quality information embedded in player URLs

## [0.20.2] - 2026-08-08

### Changed

- Always open dubbing/source and episode selection from the detail-card Watch action
- Keep automatic episode resume exclusive to the dedicated Continue Watching section

## [0.20.1] - 2026-08-08

### Added

- CVH iframe resolution with direct signed MP4 qualities up to 1080p

### Changed

- Resolve player pages through Lampa's native Android request bridge to avoid WebView CORS failures
- Accept extensionless signed media URLs only after a trusted stream resolver has produced them

## [0.20.0] - 2026-08-08

### Changed

- Resolve Kodik iframe/player URLs into direct HLS streams before handing playback to an external Android player
- Keep non-direct unsupported player pages blocked from external playback instead of passing iframe URLs as media files

## [0.19.20] - 2026-08-08

### Changed

- Send episode playback to external players only when the selected source exposes a direct media stream URL
- Use Lampa's Android player bridge before raw Android bridge fallbacks and avoid sending iframe/player pages to VLC/MX-style players

## [0.19.19] - 2026-08-08

### Changed

- Route YummyAnime episode playback to external Android/Lampa player handlers instead of iframe or in-app browser pages
- Pass episode playlist, resume time and poster metadata to the external player handoff

## [0.19.18] - 2026-08-08

### Changed

- Open trailers through a dedicated YummyAnime trailer list with visible YouTube icons
- Route trailer playback to external Android/Lampa handlers instead of the internal iframe player

## [0.19.17] - 2026-08-08

### Changed

- Render the native-card YummyAnime action with a standalone logo image
- Show that action only for cards identified as animation/anime and with a high-confidence YummyAnime title match

## [0.19.16] - 2026-08-08

### Changed

- Render the YummyAnime mark in the native Lampa-card action with an embedded SVG fallback that is independent of Lampa's button typography

## [0.19.15] - 2026-08-08

### Fixed

- Schedule rendering: preserve release metadata while grouping items by day, preventing the page from failing during time sorting

## [0.18.17] - 2026-08-08

### Added

- The Lampa logo to the action that opens a title in the Lampa application

### Changed

- Open recommended titles directly in YummyAnime instead of showing a transient native Lampa-card lookup failure

## [0.18.16] - 2026-08-08

### Changed

- On an unresolved title with a MyAnimeList ID, retry TMDB matching using its English, Japanese and synonym titles

### Fixed

- TMDB resolution when the proxy-aware Lampa source exposes `get` but not `search`

## [0.18.15] - 2026-08-08

### Changed

- Prefer the TMDB source used by Lampa online plugins and Cub TMDB Proxy when resolving YummyAnime titles; retain the modern Lampa TMDB API as fallback

## [0.18.14] - 2026-08-08

### Added

- Concise console diagnostics for native Lampa TMDB resolution, so a failed proxy lookup and a failed card transition are distinguishable

### Removed

- The redundant More information action from the title page

## [0.18.13] - 2026-08-08

### Changed

- Place title actions directly after the synopsis and add a Trailers action that opens its list on demand
- Keep every focused detail selector visible while moving both down and up the page
- Resolve native Lampa cards through direct TV and movie TMDB searches before using Lampa's aggregate search fallback

### Removed

- The permanent trailers section from the title page

## [0.18.12] - 2026-08-08

### Changed

- Use the complete YummyAnime detail aliases, including `other_titles`, before resolving a title through Lampa's native TMDB search
- Keep the original catalog title as a fallback if the YummyAnime detail request is temporarily unavailable

## [0.18.11] - 2026-08-08

### Added

- `YummyAnime` as the YummyAnime extension author in Lampa metadata

## [0.18.10] - 2026-08-08

### Changed

- Reworked YummyAnime-to-TMDB matching to use `Lampa.TMDB.search`, the same resolver as Lampa's own search screen, before opening the shared card and its standard player sources

## [0.18.9] - 2026-08-08

### Added

- YummyAnime as a source in Lampa's global search, with opening through the known YummyAnime title id

### Changed

- Protected Alloha sources now open the official YummyAnime title page in Lampa Browser; this preserves the required referrer and signed-player session instead of failing in a raw iframe

## [0.18.8] - 2026-08-08

### Changed

- Restored safe YummyAnime-to-Lampa card matching through the current `Lampa.TMDB` API; all known title variants are checked and native detail is opened only with a valid TMDB id
- Fall back to the YummyAnime detail page if no reliable TMDB match is available, rather than requesting `movie/undefined`

## [0.18.7] - 2026-08-08

### Changed

- Restored immediate loading of trailers, recommendations and comments on title details; community statistics and collections remain optional

## [0.18.6] - 2026-08-08

### Changed

- Enabled the native Lampa scroll viewport on every custom YummyAnime page, so focus movement scrolls the visible area instead of escaping below it

## [0.18.5] - 2026-08-07

### Changed

- Kept the focused item visible on every YummyAnime page by scrolling to each selector root instead of an inner text or icon node

## [0.18.4] - 2026-08-07

### Added

- A final activity-level guard that redirects YummyAnime cards with a missing TMDB ID to the YummyAnime detail page before Lampa requests `movie/undefined`

## [0.18.3] - 2026-08-07

### Changed

- Prevented YummyAnime card clicks from also invoking Lampa's native TMDB handler with an undefined ID
- Open schedule items in the stable YummyAnime detail page; native Lampa search remains an explicit action
- Deferred optional detail sections until the user requests them, reducing memory and network pressure on Android devices

## [0.18.2] - 2026-08-07

### Changed

- Prevent opening a TMDB detail page when the matched card has no TMDB ID

## [0.18.1] - 2026-08-07

### Changed

- Restored the proven local detail-section renderer to fix card opening

## [0.18.0] - 2026-08-07

### Added

- A detail-page timeout guard to prevent infinite loading

### Changed

- Continued splitting UI pages into independent components

## [0.17.0] - 2026-08-07

### Added

- Collections, personalized updates, watch synchronization and account reviews

### Changed

- Unified the plugin version source in `src/config.js`

## [0.16.1] - 2026-08-07

### Changed

- Standard Lampa card matching now tries alternate YummyAnime titles one by one;
- Matching still validates title similarity and release year before opening the shared card

## [0.16.0] - 2026-08-07

### Changed

- Redesigned the YummyAnime home screen with responsive SVG icons, color accents, depth, arrows and clearer focus styling

## [0.15.2] - 2026-08-07

### Added

- An 8-second timeout for standard Lampa card matching;

### Changed

- Fall back to the YummyAnime detail page instead of leaving an endless loader

## [0.15.1] - 2026-08-07

### Changed

- Action settings to button rows without `Да/Нет` or `undefined` values;
- Moved home-section switches into a visually separated section at the bottom of settings

## [0.15.0] - 2026-08-07

### Added

- Rating-service logos for card and detail rating badges;
- AniList and Shikimori poster fallbacks after the primary/Jikan sources;

### Changed

- Synchronized the README, bilingual documentation and installation URL with the current release

## [0.14.9] - 2026-08-07

### Added

- Configurable visibility switches for YummyAnime home sections

### Changed

- Restored card focus, opening and action menus across supported Lampa card render signatures;

## [0.14.8] - 2026-08-07

### Added

- Home section visibility switches;
- Alternative-title search and poster fallback improvements

## [0.12.1] - 2026-08-06

### Changed

- Failed pagination requests now retry the same offset instead of skipping a page;
- Prevented duplicate requests for an offset already loaded by Lampa

### Fixed

- Premature catalog completion when a full API page contains duplicate titles;

## [0.12.0] - 2026-08-06

### Added

- Read-only nested comment replies through `/comments/{id}/children`;
- 20-item pagination for anime comments and reply threads;
- Comment markup cleanup and dislike counters

## [0.11.0] - 2026-08-06

### Added

- YummyAnime actions to standard Lampa detail cards;
- Comment authors, dates, likes and reply counts;

### Changed

- Comments are now available without account authorization and use the actual `response.comments` payload;
- Consolidated watch, details, comments, favorites, lists and ratings into one reusable action menu

## [0.10.0] - 2026-08-06

### Added

- A Continue Watching catalog for the 20 most recently opened anime;

### Changed

- History cards use standard Lampa detail pages when a safe match exists;
- Standard cards now retain their exact YummyAnime mapping without a second API search

## [0.9.0] - 2026-08-06

### Changed

- YummyAnime catalog and schedule entries now open standard Lampa detail cards;
- Matched titles are resolved through Lampa's built-in TMDB source by title and year;
- Unmatched or ambiguous titles safely fall back to the YummyAnime detail view

## [0.8.0] - 2026-08-06

### Added

- Local playback history for the last 100 anime;
- One-click resume from the last opened episode and player;
- Episode duration and view counts to the episode selector;
- A playback-history reset under YummyAnime settings

## [0.7.0] - 2026-08-06

### Added

- A preferred-player setting;

### Changed

- Remembered the last selected player and placed it first in the source list;
- Kept every available player and dubbing visible for manual selection

## [0.6.0] - 2026-08-06

### Added

- A YummyAnime playback button to matching standard Lampa cards;

### Changed

- Registered YummyAnime with Lampa Online when that module is available;
- Exposed every player, dubbing and episode returned by the YummyAnime API

## [0.5.0] - 2026-08-06

### Added

- YummyAnime dubbing and episode selection;
- Embedded playback for official iframe players;

### Changed

- Direct media URLs are handed to the native Lampa Player with a playlist

## [0.4.1] - 2026-08-06

### Changed

- Clarified that YummyAnime login accepts a nickname or email

## [0.4.0] - 2026-08-06

### Added

- A Russian/English language selector under YummyAnime settings;

### Changed

- Localized the plugin interface, notifications, dates and YummyAnime API language header

## [0.3.1] - 2026-08-06

### Added

- 3-hour, day, week and month switches to the YummyStatus dashboard

## [0.3.0] - 2026-08-06

### Added

- A TV-friendly YummyStatus dashboard with five-minute monitoring snapshots

## [0.2.0] - 2026-08-06

### Changed

- Account settings and read-only profile statistics;
- Verified YummyAnime API request contracts;
- Public catalog requests no longer send stale account Bearer tokens

### Fixed

- Genres, ratings, daily schedule and infinite catalog pagination;

## [0.1.0] - 2026-08-06

### Added

- Read-only YummyAnime account profile and list statistics page;

### Changed

- Initial YummyAnime Lampa extension;
- Anime catalog, search, genres and schedule;
- Seven-day schedule grouped by date with local release time and episode numbers;
- All YummyAnime rating sources on catalog cards and anime details;
- Infinite offset pagination for catalog, search, genres and top-rated lists;
- Audited API routes and fixed JSON login plus numeric user-list IDs;
- Moved YummyAnime login, token refresh and logout to settings;
- Isolated public catalog requests from stale or invalid account Bearer tokens;
- Ratings, favorites and user lists;
- YummyAnime account login and token refresh;
- Read-only comments;
- Anime details, trailers and recommendations;
- Local API cache and API health check;
- Bundled `dist/index.js` for Lampa installation;
- Russian and English documentation;

### Fixed

- YummyAnime genre response parsing and genre filter values;
