# DocOwned Advocacy — Vercel edition

Public Missouri-first physician advocacy dashboard with federal tab, watch list, protected editor, publication history and daily Missouri status proposals. No public login. No SQLite in production. The blue palette is an approximation, not an approved MSMA brand guide. No real legislative records were supplied with the source archive; production starts empty. Never publish unverified data.

## GitHub upload
Back up the existing `docowned/advocacy` repository. Create a new branch (e.g. `vercel-update`), remove obsolete root files `Missouri`, `style.css` and `import-drafts.mjs`, then upload this archive's extracted contents at the repository root, not the ZIP itself or an enclosing folder. Preserve any unrelated project files and review changes. Hidden files `.gitignore` and `.env.example` are included. Commit to the branch. Open a pull request and merge after review. Do not add credentials or real data files.

## Vercel deployment
Import `docowned/advocacy` as a separate project in the existing Vercel team. Framework Other, root repository root, Node 22.x, build `npm run build`, output `dist`, install `npm install`. `vercel.json` supplies build and function routing. A root visit redirects to `/advocacy` on this project only. Do not overwrite the main DocOwned project's configuration with this file.

In the Advocacy project's Storage/Marketplace, provision a dedicated Neon PostgreSQL database (or a dedicated existing compatible PostgreSQL database). Connect it to Advocacy. Set `DATABASE_URL` to its pooled connection string if not automatically created. Use separate preview and production databases. The database user needs CREATE TABLE permission; tables initialize on first API access. Keep provider backups enabled. PostgreSQL is durable external managed storage, not a second web host. No secret values in GitHub.

Set `APP_ORIGIN` to `https://docowned.com` (or actual canonical origin). Set `EXTRA_ORIGINS` to the exact stable Advocacy Vercel URL and any approved preview origin, comma-separated, for editor testing. Set `EDITOR_CODE` to a random 48-character hex secret (`openssl rand -hex 24`); set `CRON_SECRET` separately to another random secret. `OPENSTATES_API_KEY` is required for live checks of tracked bills. Do not set `LOCAL_HTTP`, `DB_PATH`, `DEMO_DATA` or `MEMBER_CODE` in Vercel. Redeploy after env changes. Confirm Vercel deployment protection permits public traffic to the production project. Preview may stay protected.

Open `https://YOUR-ADVOCACY-PROJECT.vercel.app/advocacy`, then `/advocacy/admin`. Test login and logout, anonymous reads, draft privacy, and persistence across a redeploy with a private draft. The first database request initializes schema. No actual database integration or Vercel deployment was tested in this delivery.

## Mount on docowned.com/advocacy
If the main DocOwned website already runs on Vercel, add these entries to its existing `rewrites` array (do not replace unrelated rules):

```json
{"rewrites":[
  {"source":"/advocacy","destination":"https://YOUR-ADVOCACY-PROJECT.vercel.app/advocacy"},
  {"source":"/advocacy/:path*","destination":"https://YOUR-ADVOCACY-PROJECT.vercel.app/advocacy/:path*"}
]}
```

Use the actual stable production URL, not a preview URL. Put these entries before catch-all rules. If the website uses Next.js rewrites, merge into that framework configuration instead where appropriate. Verify canonical origin, cookies, login, POST requests, and static assets via the main domain. Do not move the main domain or alter DNS if already hosted on Vercel. If the main site is not on Vercel, its hosting platform must proxy the path or the main site must be migrated; DNS alone cannot route a URL path. As a fallback a link to a Vercel-hosted subdomain works, but is not the requested exact URL.

## Data and scheduled checks
The original archive includes only two demo records. They are restricted to local testing. The missing 28-record handoff cannot be reconstructed without its source. Enter verified Missouri calendar, scope tracker, bills and federal items from the editor. Each publication requires official sources, action steps and verification. For Missouri checks, add an Open States `ocd-bill/<UUID>` ID to each tracked bill. Cron is daily at 12:00 UTC (6 a.m. CST/7 a.m. CDT), replacing the old hourly local scheduler. Vercel calls `/advocacy/api/cron` with `Authorization: Bearer CRON_SECRET`. Changes go to editor review, not automatic publication. This is a status checker, not new bill discovery, hearing synchronization, federal API ingestion or an email alert service. Review cron logs and duration; very large tracking lists may need batching across runs. Daily cron is compatible with the common once-daily scheduling restriction; timing and function limits depend on plan.

Public pages remain noindex during pilot to preserve original policy; change intentionally only after approval. The shared editor code is not individual MFA; use a long secret, restrict access, rotate if exposed and clear sessions in DB on revocation. For larger editorial teams implement individual accounts and audit identities.

## Local verification
Node 22.16+ (SQLite local test support), `npm install`, `npm test`, `npm run build`. For manual local demo: `LOCAL_HTTP=1 DEMO_DATA=1 EDITOR_CODE=$(openssl rand -hex 24) npm start` then visit `http://localhost:3000/advocacy`. For editor testing set the editor code in your own terminal before starting so you know it. Local test exercises SQLite, not PostgreSQL. Production requires a configured real PostgreSQL database. No live Open States API validation or browser/device acceptance testing performed. Preview before public launch.
