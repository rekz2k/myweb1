# Wizzy Cinema development

Use Node.js 24 and run commands from this directory. Install dependencies with
`npm ci`, start with `node --env-file=.env server.mjs`, and build with
`npm run build`. Copy the names from `.env.example` into a private `.env`
and configure credentials locally. Use port 3496 for the current local preview.

## Architecture

- `server.mjs` serves the site and API, stores local state in SQLite, and uses
  `schema.sql` for the database schema.
- `providers.mjs` handles server-side TMDB data. Chart and discovery modules
  supply homepage collections and streaming availability.
- `public/app.js` handles navigation and watch pages. `public/cinema.js`
  handles TMDB title details, previews and collections. `public/episodes.js`
  handles the existing local-catalog episode guide.
- `public/home.js`, `public/services.js`, `public/home.css` and
  `public/glass.css` render the homepage, providers and theme.
- `player.jsx` and `player.css` compile into the local player assets.
  Vidora embeds use the confirmed TMDB ID and exact season and episode.

## Workflow

Keep changes focused. Reuse shared components, escape external text, validate
media IDs and keep calls that require credentials on the server. Respect reduced
motion and preserve back navigation, mobile layouts and existing player behavior.

Run the build and Node syntax checks, then smoke-test changed flows in Chrome.
Record completed changes in CHANGELOG.md, update PROJECT_STATUS.md and keep
TODO.md current. Obtain owner approval before committing or pushing. Review
staged files for secrets. Exclude credentials, SQLite data, local screenshots and
export archives. Use only a private GitHub repository. Deploy only the approved
main branch after the owner identifies a host and authorizes deployment.
