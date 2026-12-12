# YummyAnime for Lampa

The official YummyAnime plugin for Lampa: the YummyAnime catalogue, schedule, your lists and watch history right on your TV, all with the remote.

**English** · [Русский](docs/README.ru.md) · [Українська](docs/README.uk.md) · [Illustrated guide](https://yummyanime.github.io/yummy-lampa-plugin/guide/#en)

Current version: `0.64.11` · Official website: [yummyani.me](https://yummyani.me)

<p align="center">
  <img src="assets/yummyanime-home.webp" alt="YummyAnime home screen in Lampa" width="720">
</p>

<table>
  <tr>
    <td><img src="assets/yummyanime-title.webp" alt="Title page with dubbings and ratings"></td>
    <td><img src="assets/yummyanime-watch.webp" alt="Choosing a source, a dubbing and an episode"></td>
  </tr>
  <tr>
    <td><img src="assets/yummyanime-schedule.webp" alt="Schedule in local time"></td>
    <td><img src="assets/yummyanime-lampa-anime.webp" alt="YummyAnime rows and the anime search button in Lampa's Anime section"></td>
  </tr>
</table>

## How to install

1. Open Lampa on your TV or TV box.
2. Go to **Settings → Extensions** and choose **Add plugin**.
3. Enter the link:

   `https://yummyanime.github.io/yummy-lampa-plugin/stable/index.js`

4. Restart Lampa. **YummyAnime** appears in the menu on the left.

> A long link is awkward to type with a remote. It is easier to plug a keyboard or mouse into the TV box, or to add the extension in Lampa on your phone: if the TV and the phone are signed in to the same Lampa account, the extension shows up on the TV too.

There is nothing to update by hand: a new version is picked up when Lampa restarts.

## Sign in to keep everything

You can watch without an account. Signing in lets the extension remember your lists, ratings and where you stopped, the same on the website, your phone and your TV.

To sign in: **Settings → YummyAnime → Sign in to YummyAnime**, then your YummyAnime login or email and password. No account yet? Register at [en.yummyani.me](https://en.yummyani.me/).

> If a message about a captcha appears, wait a few minutes and try again. Lampa cannot show captchas, and the website sometimes asks for one.

## What you can do

- **Find something to watch** — a catalogue with filters, top titles, genres, collections and search by any title.
- **Follow new episodes** — a schedule in your local time and notifications when your titles get new episodes.
- **Keep your lists** — Watching, Planned, Completed and more, plus ratings from 1 to 10.
- **Pick up where you left off** — watch history remembers the episode and the minute you stopped at.

YummyAnime also shows up in Lampa itself: the main screen gets Continue Watching and New episodes, and regular anime cards get the YummyAnime rating and a button that opens the title. Each of these can be turned off in the settings.

<p align="center">
  <img src="assets/yummyanime-lampa-card.webp" alt="YummyAnime rating and button on a regular Lampa card" width="720">
</p>

## How to watch

1. Open a title and choose **Watch**.
2. Pick a dubbing, then an episode. The cursor already sits on the episode you stopped at.
3. Enjoy. Watched episodes are marked on their own.

Handy options under **Settings → YummyAnime**:

- **Skip openings and endings** — automatically or with a button.
- **Auto-play the next episode** — the next episode starts on its own.
- **Marathon mode** — episodes run back to back without openings. It is under All YummyAnime settings.

If a dubbing does not start, pick another one: there are usually several.

## Which devices it works on

| Device | How well |
|---|---|
| **Android TV and Google TV** — TVs of any brand running this system, and TV boxes | Best: everything works, including other video player apps |
| **Smart TVs on webOS and Tizen** — LG and Samsung TVs | Almost everything; a few dubbings may be missing |
| **Computer and phone** — in a browser at [lampa.mx](http://lampa.mx) | The essentials; handy for setting things up |
| **Apple TV, iPhone and iPad** — the Lampa app or the browser | The essentials should work, but we have not checked them on Apple devices yet |

## If your TV is slow

The extension has a **light mode**: no animations or extra pictures, everything opens faster. It usually turns on by itself. If menus still lag, turn it on yourself: **Settings → YummyAnime → All YummyAnime settings → Light mode → On**.

## If something goes wrong

1. Restart Lampa — that fixes most problems.
2. Try another dubbing.
3. Open **Settings → YummyAnime → All YummyAnime settings → Self-check**: it shows what exactly is not working.
4. Tell us what you did, which TV or box you use, and add a photo of the screen:
   - Discord, bugs and ideas forum: [discord.gg/y6XzsCwQKU](https://discord.gg/y6XzsCwQKU)
   - Telegram support: [@YummyAnime_support](https://t.me/YummyAnime_support)

## For advanced users

- **Test version** with the newest changes, which may still have bugs. Install it instead of the stable one, not next to it: `https://yummyanime.github.io/yummy-lampa-plugin/dist/index.js`
- Playback sources, a self-hosted resolver server, Lampac, a CORS proxy, Anime4K and every setting are described in the [technical documentation](docs/README.en.md).
- What changed in each version: [CHANGELOG](CHANGELOG.md).

Official plugin by YummyAnime
