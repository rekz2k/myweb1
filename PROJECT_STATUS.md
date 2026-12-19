# Project status

Wizzy Cinema runs locally with Node.js. The homepage includes TMDB Today and
This Week, provider collections, history and Global Top 10. TMDB metadata is
fetched server-side. Vidora playback uses TMDB movie or series IDs.

Movie and series previews share the full-window muted trailer treatment and
artwork fallback. Series details include a season selector and episode cards with
stills and summaries when TMDB supplies them.

## Known limitations

Official trailer embeds depend on YouTube and browser autoplay settings.
Vidora availability varies across titles and episodes. The local database and
credentials are provisioned independently on each development machine.

## Verification and repository

- Initialized local Git on `main`. The first commit and push await approval.
- Chrome smoke checks passed for the Global chart, full-window TV backdrop,
  episode stills and descriptions, and mobile Vidora routing to season 2 episode 1.
- Node syntax checks and the esbuild bundle passed. The bundled Codex Node
  rejects the native Lightning CSS add-on because of macOS code signing.
  Build with standalone Node.js 24 to verify the CSS pipeline.

## GitHub and Vercel status

The existing private `rekz2k/Wizzy` GitHub repository was previously checked
and contained only the source ZIP, rather than the extracted project files.
Vercel cannot find a root `package.json` or `vercel.json` in that archive-only
repository, which explains the deployment's missing homepage/build input. The
local repository is initialized on `main` without a commit or configured remote.
System Git is unavailable because Apple Command Line Tools are not installed.

Added `vercel.json` to build and publish `public/`, and route `/watch/...` paths
to the homepage shell. This serves the frontend when the source tree is uploaded
to the configured Vercel root. It does not host the API: the app still needs a
persistent Node.js and SQLite/storage adaptation before its interactive backend
features can work on Vercel. No live Vercel URL has been verified.
