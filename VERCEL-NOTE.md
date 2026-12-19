# Vercel hosting note

`vercel.json` configures the Vercel build to run `npm run build`, publish the
generated `public` directory, and route `/watch/...` pages to the homepage shell.
That fixes the missing static homepage and client-side watch routes only when
the actual source files (including `package.json`, `server.mjs`, and `public/`)
are present at the Vercel project's root.

The current app also starts a long-running Node HTTP server and stores accounts,
progress, and catalog data in a local SQLite database. Vercel static output does
not run `server.mjs`, so its API endpoints, sign-in, Studio, catalog, and playback
operations that rely on the server will not work from this configuration alone.
Vercel Functions also do not preserve a process or writable local SQLite storage
between requests. A complete Vercel deployment needs the server adapted to
functions and persistent database and media storage configured separately.

The GitHub repository previously checked for deployment contained only a ZIP
archive, not the extracted project root. Vercel cannot run the build from that
archive-only repository. Upload the extracted source tree to the existing
repository's `main` branch, then set the Vercel Root Directory to the folder
containing this `vercel.json` and `package.json`. Do not upload `.env` or local
data. Use the local setup described in README.md for development until the
backend and persistence have been adapted.
