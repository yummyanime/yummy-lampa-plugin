# The id table

`id-map/id-map.json` says which TMDB card belongs to which YummyAnime title. The plugin asks it first, in both directions, then Wikidata, then the IMDb id YummyAnime gives (YummyAnime title → Lampa card only), then searches by names.

- `scripts/update-id-map.js` builds it from Wikidata (CC0) only. Do not add sources without a free licence.
- `.github/workflows/id-map.yml` runs it once a week (or by hand with "Run workflow"), `pages.yml` publishes the result right after it. The committed copy is only a reserve.
- The plugin keeps a copy on the device and renews it once a day.

## Correcting a wrong card

Add the title to `id-map/overrides.json`, commit and push. No plugin release is needed. Devices pick it up within about a day.

```json
{
    "7670": {"tv": 94936, "note": "BLAME! (2003): Wikidata does not link it to TMDB"},
    "123": {"movie": 456},
    "124": {"search": true, "note": "Wikidata names a wrong card, names work better"}
}
```

The key is the YummyAnime id (`anime_id` in the API). The value has exactly one of:

- `tv` or `movie`: the number in the address of the TMDB page (`themoviedb.org/tv/94936`). The plugin opens that card without further checks.
- `search: true`: ignore the ids and search by names.

`note` is for people only. Check the file with `node scripts/update-id-map.js --manual`.
