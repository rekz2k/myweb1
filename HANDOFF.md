# Wizzy Cinema handoff

## Current source

The current project is in this directory. The latest local version is served by
`node --env-file=.env server.mjs` on port 3496. The private TMDB access token
lives only in the ignored local `.env` file. Never copy it into source, GitHub,
a deployment archive, or a chat message.

## Completed features

- TMDB daily and weekly movie and series charts, title detail lookup, artwork,
  episode data, and regional streaming providers.
- Vidora playback by TMDB ID, with series season and episode IDs.
- Homepage liquid glass styling, muted full-background official trailers,
  episode stills and descriptions, and mobile layouts.
- Private project handoff files and secret exclusions.

## GitHub status

The existing private repository is `https://github.com/rekz2k/Wizzy`.
It previously contained only a ZIP archive, not the extracted source tree. The
local project directory has an initialized Git repository on `main`, but no
commit or remote. The Mac currently has no functioning Git CLI because Apple
Command Line Tools are absent. To deploy, extract/upload the project files at
the repository root and include `vercel.json`; keep `.env`, local SQLite data,
media uploads, archives, screenshots, and `node_modules` out.

## Vercel status and compatibility

Vercel's existing project import workflow points to the existing GitHub
repository. `vercel.json` now builds the frontend into `public` and rewrites
watch pages to the homepage shell. The repository must contain the extracted
source files for this build configuration to take effect. There is no verified
Wizzy deployment URL yet.

The current app is a long-running Node HTTP server using local SQLite, local
filesystem uploads, background discovery timers, and static-file serving. The
Vercel static configuration can serve the frontend shell, but not the server's
API. Vercel Functions do not preserve a process or writable local database
between requests. A complete deployment needs a function-compatible request
handler, persistent database, and persistent object storage for uploaded
media/subtitles. Until those are configured, use the local Node server or a host
that supports persistent Node processes and disk.

## Environment configuration

For local development, copy `.env.example` to `.env` and set values privately.

- `TMDB_TOKEN` is the secret TMDB API Read Access Token.
- `TMDB_REGION` is the two-letter region for provider availability.
- `ADMIN_PASSWORD` is the site's administrator password.
- `AUTHORIZED_FEED` is optional and should only be set to an authorized HTTPS feed.
- `PORT`, `HOST`, `DATA`, `MINUTES`, `FFMPEG`, and `SECURE` control the
  local server and storage configuration.

For a future Vercel version, configure only the variables still needed by that
adapted deployment in Vercel Project Settings. Do not configure `PORT` or
`HOST` as function settings. Keep the token and administrator password marked
as secrets. Configure persistent database and object-storage bindings separately.

## Verification and pending work

Node syntax checks and the player esbuild bundle passed in the current environment.
The CSS build could not run because the bundled Mac Node runtime rejected the
native Lightning CSS add-on's code signature. Re-run `npm ci`, `npm run build`,
and homepage/player checks with standalone Node.js 24.

- Restore a working Git CLI and authenticate the Git client with GitHub.
- Confirm the existing repository remains empty before the first source commit.
- Commit and push the reviewed source to `main`, excluding secrets and local data.
- Adapt and test persistent storage and Node request handling for Vercel.
- Import the populated main branch into the existing Vercel team project.
- Add required environment variables in Vercel and verify the resulting deployment URL.
- Select a persistent database and file storage compatible with the intended hosting plan.
