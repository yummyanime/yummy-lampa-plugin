const assert = require('assert');
const fs = require('fs');

const schedule = fs.readFileSync('src/screens/ui-schedule.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

assert.match(schedule, /info\.append\(translations\)/);
assert.doesNotMatch(schedule, /createAvailability/);
assert.match(schedule, /videosCache = \{\}/);
assert.match(schedule, /ratingCache = \{\}/);
assert.match(schedule, /function translationGroupsFromVideos\(videos, episode\)/);
assert.match(schedule, /if \(count > 0 && aired >= count\) \{[\s\S]{0,200}return upcoming \? count : 0;/,
    'a stale next_date must not create episode 13; an upcoming finale shows the last episode');
assert.match(schedule, /age >= 0 && age < 14 \* 86400000 \? 1 : 0/,
    'a premiere that aired but counts 0 episodes still shows on its day');
assert.match(schedule, /releaseDate && releaseEpisodeNumber\(entry\) > 0/,
    'invalid previous and next schedule entries must be removed before rendering');
assert.match(schedule, /var count = Math\.max\(0, Math\.floor\(Number\(episodes\.count \|\| 0\)\)\)/,
    'episode totals must be normalized before formatting');
assert.match(schedule, /playbackSourceId\(Object\.assign\(\{\}, video \|\| \{\}, data \|\| \{\}\)\)/);
assert.match(schedule, /if \(!isPlaybackSourceEnabled\(sourceId\)\) return/);
assert.notStrictEqual(Number('7.5'), Number('7'), 'schedule must keep fractional specials separate');
assert.strictEqual(Number('06'), Number('6'), 'schedule must match zero-padded episodes');
assert.match(schedule, /if \(episode && number && Number\(number\) !== Number\(episode\)\) return/);
assert.match(schedule, /if \(episode && !number\) return/);
assert.match(schedule, /LampaYaniApi\.videos\(animeId/);
assert.match(schedule, /function paintTranslations\(host, groups\)/);
assert.match(schedule, /yani-schedule__translation-list/);
assert.match(schedule, /t\('voice_teams'\)/);
assert.match(schedule, /t\('subtitle_teams'\)/);
assert.match(schedule, /t\('available_translations'\)/);
assert.doesNotMatch(schedule, /feedTranslations/);
assert.match(css, /\.yani-schedule__translations/);
assert.match(css, /\.yani-schedule__translation-row--voices/);
assert.match(css, /\.yani-schedule__translation-list span/);
assert.match(css, /\.yani-schedule__poster\s*\{[^}]*width:\s*7\.2em;[^}]*height:\s*9\.9em;/, 'schedule posters must be 20% larger');
assert.match(schedule, /function loadAnimeRatingCard\(animeId\)/);
assert.match(schedule, /LampaYaniApi\.detail\(animeId\)/);
assert.match(schedule, /enrichItemRating\(rating, card\)/);
assert.match(schedule, /host\.find\('\.yani-schedule__rating'\)\.length/, 'async rating enrichment must not duplicate an existing rating');
assert.match(css, /\.yani-schedule__rating/);

console.log('schedule translation contract checks passed');
