# Uploading this project to GitHub and Vercel

## Important: upload the extracted project, not the ZIP file

GitHub will store a ZIP uploaded through its web interface as one archive. It
will not extract the project for Vercel. Vercel needs to see `package.json`,
`vercel.json`, `server.mjs`, and the `public/` folder in the repository itself.

1. Download `Vidzy-Website-Vercel.zip` and extract it on your computer.
2. In your existing GitHub repository, upload the extracted files and folders
   so `package.json` and `vercel.json` are at the repository root. Do not upload
   the ZIP as the only repository file.
3. Keep `.env`, databases, `node_modules`, and Git history out of the upload.
   `.env.example` contains placeholders and is safe to include.
4. In Vercel, import or reconnect that same GitHub repository. Set the Root
   Directory to the folder containing `package.json` and `vercel.json`.
   `vercel.json` specifies `npm run build` and `public` as the output directory.

## Backend limitation

This Vercel configuration publishes the homepage and its static assets, and
routes `/watch/...` pages to the homepage shell. The existing app's API is part
of a long-running `server.mjs` process backed by local SQLite and local files.
Static Vercel output does not run that server. As a result, a successful static
deployment does not yet provide working sign-in, catalog APIs, Studio, or other
server-backed features. Those need a separate Vercel Functions and persistent
storage migration before the full app can work online.
