# Translation team logos

The playback browser bundles small normalized WebP copies of selected translation-team logos so they work offline and do not hotlink third-party servers. Each team has one 96×96px source image; duplicate variants are excluded before bundling.

The initial source images were collected from corresponding project pages on [Fandub Wiki](https://fandub.wiki/wiki/Категория:Озвучивание_аниме). Additional logos were supplied locally by the project maintainer. Fandub Wiki did not expose license, author, or credit metadata for the files collected there on 2026-11-29.

The logos and team names remain the property of their respective owners. Their inclusion is solely for identifying the selected audio track. They are not covered by this repository's MIT license. Unknown teams continue to use generated initials instead of downloaded artwork.

On 2026-12-06 the maintainer supplied a second set: 33 more teams, first images for Reanimedia and SubVost, and new images for AniBaza, Amazing Dubbing, AnimeVost, DEEP, Dream Cast, Freedub and SHIZA Project. Images are converted with ImageMagick (`-resize 96x96 -gravity center -extent 96x96 -strip -quality 82 -define webp:method=6`, transparent margins trimmed first) and shown on a white badge. The older 128px PNG marks (AniLiberty, AniJoy) were re-encoded the same way. A joint release such as "AniStar & DEEP" takes the badge of the first known team. With a slash, as in "РуАниме / DEEP", only the first team counts. Sub-projects and variants ("AniDUB Online", "StudioBand Junior", "SHIZA Project 18+") keep the badge of the team whose name they start with, if that name has at least four letters.

On 2026-12-12 the maintainer added images for ТО Перезапись, SEKAI PROJECT, MC Entertainment, Bezdari Sound, Voice Acting Team, Nineteg Studio, AniMaunt, MedusaSub, Onibaku, TVShows, Манипулятор, AniFilm and Kazoku Project, converted the same way.

On 2026-12-17 the maintainer added images for Сербин, NoNameDUB Project and Студийный Огурчик, converted the same way. On 2026-12-18 images for Видеосервис, ОРТ, Сергей Рябов, AlexFilm, Netflix, badbajo (Андрей Важенин) and BaibaKo TV followed, then XL Media, Sanae, Saturn Union, Paru Project, Dreamland Sound, Project Reviv and a new image for SEKAI PROJECT; Рябов's is a crop of a photo. Later the same day StarFlame Studio, AlFair Studio and YouMiteru followed.
