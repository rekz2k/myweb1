# Wizzy streaming upgrade

This is a separate upgrade of the Wizzy local preview. The original installation is untouched. Use Node 24. From this folder run

    node server.mjs

Visit http://127.0.0.1:3489 and sign in as admin with the password printed on first boot. Keep that password private. The compiled browser files are included. No package install is needed to run them. For configuration copy .env.example to .env, choose a free PORT, set ADMIN_PASSWORD before first boot and run node --env-file=.env server.mjs. Use the configured port instead of 3489. Never publish .env or data.

To preserve accounts and progress, stop the old server, back up its entire data directory, and use a separate copy of that directory as DATA before first launch. Do not share a live database. Migration retains the eight original sample sources and places other pre-upgrade titles in review with cleared URLs. Re-enter verified direct sources from your backup. Test on a copy first. An existing database retains its admin password.

## Studio
Sign in as admin. Choose Studio and Add title or an existing record. Enter title and artwork, TMDB ID where applicable, and positive season and episode numbers for TV. Use zero for both on films. Optional TMDB_TOKEN enables metadata import. This product uses the TMDB API but is not endorsed or certified by TMDB. Check TMDB licensing and attribution before launch.

Upload MP4 or enter a direct CORS-enabled HTTPS media URL. Enter MP4, DASH or HLS, your documented distribution permission and active, disabled or review. Test source starts playback and closes the form, so save edits first. Delete source clears the URL and keeps metadata. One source per episode or movie can carry adaptive variants. Rights records are administrator declarations. Verify licenses independently. Disabled titles remain visible as unavailable. Review titles are hidden from viewers.

Upload authorized UTF-8 SRT or VTT with language si, en or ta, a source name and release. Approve a version to publish it. The file picker beside an existing version replaces it. Use Edit text for corrections. Reapprove changes. Conversion runs when cues are served. Sign in for synced progress. On small screens swipe the controls sideways for more settings.

## Development and verification
Run npm ci and npm run build to rebuild the React player. Run node check.mjs with Chrome installed, port 3973 free and FFmpeg on PATH or set FFMPEG to its executable. Tests generate HLS from Wizzy footage and use disposable SQLite data. Numeric IDs in the tests are isolated route fixtures.

Chrome passed MP4, HLS, caption switching, Sinhala and English active cues, fullscreen, resume, touch pause at 390px, previous/next navigation, movie and TV routes, disabled title handling, source permission validation and Tamil caption CRUD via API. Sinhala and English glyphs were also inspected in browser captures during development. Untested areas include physical devices, DASH, multitrack audio, manual adaptive quality, thumbnail manifests, live TMDB, network recovery and migration of a populated production database.

Keep this local until deployment review. Source URLs are visible to viewers and uploaded files remain accessible by known URL after delisting. Use protected storage and signed delivery for restricted media. Configure TLS, secure cookies, rate limits, backups and storage cleanup before public use. No Supabase project was configured in Wizzy.

The homepage checks /state every five seconds when visible and no dialog is open. Published titles appear in Recently added. To publish, choose Studio, Add title, upload the video and artwork, enter permission details and set status to active, then Save title. External provider uploads are not synced.

## Public catalog update
Normal startup imports public Cinemeta top movie and series metadata at launch and every six hours. Set DISCOVERY=off to disable it. Only series with a listed first episode are imported. Wizzy assigns Vidora to imported titles under the site owner’s authorization. CATALOG_PLAYER=off stops automatic assignment for new imports. Availability varies by title. The original samples are private on existing installations and seeded only in test mode for new databases. Vidora upload synchronization is not connected. Confirm metadata and artwork terms before publishing.

## Optional Vidora playback
In Studio choose a permitted movie or episode, expand Movie or episode, verify TMDB ID and season/episode, choose Use Vidora, enter the permission record and save. This replaces any direct source for that record. Vidora controls its iframe, availability, ads and subtitle choices. Wizzy's local subtitle tracks remain for Shaka playback. The iframe sandbox excludes popups and top navigation and may affect provider compatibility. The automated test simulates the provider response and does not verify live media.

## Watch pages
Poster clicks open a dedicated watch page. At 850px and below, the facts panel moves underneath the player. IMDb scores and credits come from Cinemeta. Worldwide theatrical revenue uses Wikidata P2142 marked worldwide and denominated in USD, taking the highest non-deprecated amount available. Missing figures are labeled. More Like This uses shared title prefixes, cast members, directors and genres. Popular on Cinemeta uses catalog order, not viewer history. Catalog imports now default to Vidora under the site owner's authorization.

## Expanded library
Open /?browse=movies or /?browse=tv for the grid. A fresh installation fetches up to 50 pages of 50 listings per category, then checks the first page every six hours after the initial library reaches 4,000 entries. The exact counts depend on the upstream data. Regional metadata supplements the popular lists. languages.json contains original-language labels from Wikidata P364, joined by IMDb ID. Unknown languages are not inferred from country. Hollywood and Bollywood use country plus language as approximations. Series open at S1 E1 by default. Availability depends on Vidora.

With no filters applied, entering at least three characters in search also queries Cinemeta. Selecting an external match resolves its TMDB ID and imports it if supported. The grid appends 48 cards per batch. With Chrome and playwright-core installed, run node grid-check.mjs against the live server on port 3491. The source archive excludes the local database, accounts and private files.

## Home and charts
For you, Recommendations and History use Vidora playback events or direct player progress. Signed-in viewers use account history. Guest viewing is stored locally for up to 200 entries. The global list sorts a snapshot of TMDB popularity scores supplied by Cinemeta for matched catalog entries. Services use original broadcaster or distributor labels from Wikidata and TVmaze (https://www.tvmaze.com/, CC BY-SA). These are editorial collections, not current regional availability. Netflix weekly charts are checked every six hours during discovery using https://www.netflix.com/tudum/top10/data/all-weeks-global.tsv with a dated local fallback. Unmatched Netflix titles open a catalog search. Run node home-check.mjs against the live local site on port 3491 for the simulated post-watch and mobile checks.

Streaming provider lists and availability filters use TMDB's watch-provider and discover endpoints. Configure `TMDB_TOKEN` and optionally `TMDB_REGION` (two-letter country code, defaults to `US`) in the server environment. Provider filters intersect TMDB availability with Wizzy's catalog and can be combined with language, genre, year and rating filters.

## TV episodes
Open an imported show to fetch numbered seasons and regular episodes from TVmaze and Cinemeta using its IMDb ID. Wizzy caches guides for six hours and retains the last cached guide during outages. TVmaze episode listings are credited on the watch page under CC BY-SA (https://www.tvmaze.com/api). Special episodes without positive season and episode numbers are omitted. Thumbnail and synopsis coverage varies. Guide numbering may differ from Vidora. Local uploads use the entries defined in Studio.

Autoplay next is on by default and stored locally. Vidora must send an ended event and the browser must allow embedded autoplay. Use Next episode manually if a browser blocks automatic playback. The last episode has no next action. Run node series-check.mjs against the live local server on port 3491 to test Breaking Bad with simulated provider events.
