# MSMA Missouri Physician Advocacy

Members-only pilot for Missouri state legislation, state rules and federal policy affecting Missouri practice. Built for MSMA editorial control and branded “Powered by DocOwned” in the compact embed view.

## Run locally

Requires Node.js 24+. No package installation is needed. Start with two distinct random access codes:

```sh
export LOCAL_HTTP=1
export MEMBER_CODE="$(openssl rand -hex 24)"
export EDITOR_CODE="$(openssl rand -hex 24)"
export DEMO_DATA=1
printf 'Member code %s\nEditor code %s\n' "$MEMBER_CODE" "$EDITOR_CODE"
npm start
```

Open http://localhost:3000. The editor code opens the dashboard and grants access to /admin. The two examples are local-only and clearly marked. Once a durable database path has been selected, `npm run import-drafts` can load the handoff’s 28 items as private drafts when the separately provided fixture is present. Keep `fixtures/handoff-drafts.json` private. It is ignored by Git and included in the source ZIP. The original prototype arrays were unavailable in the attachment. Drafts need a member blurb, official links, verified status and action steps before publishing. Imported status notes come from the handoff and should be checked again.

## GitHub and verification

Target repository: `docowned/advocacy`. The source ZIP includes the local smoke test and CI configuration. Run `npm test` to check member access, editor permissions, publishing, history, and hiding records. If starting from an empty checkout, copy the source ZIP contents into it, retain the supplied Git ignore rules, and push with an account that has repository write access.

## Editor workflow

- Add a bill or edit its title, member blurb, status line, deadlines and actions. Missouri impact is optional. MSMA editors author member guidance. The checker submits changes for review.
- Enter Tyler’s exact resource URL in Dashboard settings to show it within the physician actions section and in advocacy resources. Add verified allies under “Who are MSMA’s allies.”
- Use **Retire bill** to remove an item from the dashboard while preserving the old member permalink. Use **Hide from members** to remove both the item and member permalink. Drafts are visible solely in the editor.
- Publish the verified Missouri legislative calendar dates and review stale items, new checker proposals and official hearing calendars in the editor workspace.

## Hosting and membership

This uses a dependency-free Node 24 server with SQLite on a persistent volume. It expects one server and a scheduler with access to the same volume. The recommended Next.js/Postgres stack in the original handoff was not used for this pilot. Do not deploy the SQLite configuration to an ephemeral serverless filesystem.

For production, terminate HTTPS at a reverse proxy, set `APP_ORIGIN` to the dashboard's exact HTTPS origin, set `DB_PATH` to an absolute path on a persistent volume, and keep the backend bound to the private network. Configure a random `MEMBER_CODE` and a separate random `EDITOR_CODE` if editing is enabled. Generate the codes as shown above and share them with the appropriate people through a private channel. The dashboard uses a shared code and an eight-hour session. No MSMA account or identity provider is required. Access follows possession of the code, so it does not verify individual membership. For immediate revocation, rotate the affected code and clear existing sessions in the database.

Allow exact parent origins with `EMBED_ORIGINS` (comma-separated). The session cookie is same-site. For an embed on a different site, provide a link to open the protected dashboard in its own tab. Configure database backups and test a restore before launch.

Use `?embed=1` on the iframe URL for a compact header/footer. A parent can listen for `docowned-dashboard-height`, verify both `event.origin` and that `event.source` equals the iframe window, and set a bounded iframe height from the numeric `height` property. For a fixed-height embed, set the iframe to 90vh and give it a descriptive title. For an embedded bill link, pass `bill=<slug>` to the iframe along with `embed=1`.

## Missouri status checks

Configure `OPENSTATES_API_KEY` in the scheduler and fill in the Open States ID on each tracked Missouri bill. Run `npm run check` to check immediately. Run `node checker.mjs --scheduled` hourly from a single scheduler, using the same working directory, Node version and database as the app. The script runs during the 6 a.m. Central hour daily during session, pre-filing and the week after adjournment, and on Mondays in interim. It saves a run report and adds changed Missouri bill actions to the review queue. The editor verifies against the official record and publishes. Receiving a proposal does not reset the last-verified date. [Open States API](https://docs.openstates.org/api-v3/)

Hearing dates are editor-managed in this pilot. The checker reads latest tracked Missouri bill actions and does not synchronize separate hearing calendars, discover new filings, fetch federal actions, or deliver editor email notifications. The lookup links directly to official directories rather than collecting an address. Email subscription, delivery and digests, the full admin/audit workflow, and production hosting and integrations remain outstanding. Live status checks require a configured API key and source IDs. Keep actual member data and secrets outside the repository.
