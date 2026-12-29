# StratSEO strategist workspace

## Accounts and access

Each registered account has its own private workspace: projects, saved audits, scans and Ahrefs connections are scoped to the signed-in user. Accounts do not share projects; create one private account for each client. The legacy guest and demo sign-ins are disabled. Legacy guest data is not automatically transferred to a new account.

Sessions are random, stored as hashes in PostgreSQL, expire after seven days, and are revoked at sign-out or password change. Cookies are HTTP-only, SameSite Strict and Secure in production. Authentication attempts are limited per account in the database. Ahrefs API keys are encrypted with `AUTH_SECRET` and never sent back to the browser.

**Deployment prerequisites:** Signup is currently open and email ownership is not verified. Password recovery and email verification require a verified sender and are not yet configured. Optional authenticator MFA has been added but needs database-backed end-to-end testing before release. There is no invitation flow or infrastructure-wide rate limiting. Use a trusted identity provider and restrict signup before a public or client production deployment. Use HTTPS, protect the database, and configure a persistent high-entropy `AUTH_SECRET` of at least 32 characters. Changing this secret makes existing encrypted Ahrefs credentials unreadable. Keep backups and test migrations on a copy first.

## Local setup

Set `DATABASE_URL` and `AUTH_SECRET` in the server environment. Install packages with `npm install`. For an existing database, apply the SQL files in [migrations](migrations) in order after taking a backup. For a new development database, create the tables from `src/db/schema.ts` with Drizzle. Start with `npm run dev` and open `/login`. Create a separate account for each client.

## Ahrefs

Connect Ahrefs MCP in a supported AI client. To analyze its result in the app, open **Backlink intelligence**, enter the domain, copy the request, run it in the connected MCP client and paste its JSON response. Results are analyzed in the browser and not saved as tracked backlink records. The app validates backlink destinations against the entered domain; imported provenance cannot be independently verified.

For direct in-app retrieval, create a compatible Ahrefs API v3 key and save it under **Ahrefs integration** inside the relevant client account. MCP-scoped credentials and API v3 credentials are different. Each account must use its own saved API connection. The former shared `AHREFS_API_KEY` environment fallback is disabled. API access and usage charges depend on the Ahrefs plan. The app requests up to 100 similar-link groups, including subdomains.

Ahrefs does not permit custom standalone bridges to its hosted MCP endpoint: https://docs.ahrefs.com/en/mcp/docs/introduction. API reference: https://docs.ahrefs.com/en/api/reference/site-explorer/get-all-backlinks.

An Ahrefs spam flag or shared footprint is a signal for human investigation, not proof of a PBN or a reason by itself to disavow a link.
# Link farm checker and publisher prices

Open **Link farm checker** and enter a publisher domain or a specific public page. The page scan examines static HTML and shows outbound links, followed links, content and other review signals. It examines one page, not the whole website. Link counts, shared hosting and availability of paid placements do not prove that a domain is a link farm.

For domain-wide outbound statistics, use the saved Ahrefs API v3 connection or copy the shown `site-explorer-outlinks-stats` request into an Ahrefs-connected MCP client and paste the response. Ahrefs describes this endpoint as beta. User imports are not independently verified against the domain. MCP is used through a supported client; this application does not directly bridge to Ahrefs MCP.

To compare publisher placement prices, generate a FatGrid API key from FatGrid profile settings, then save it in Link farm checker. The key is encrypted per account with `AUTH_SECRET`; it is never returned by the application. A lookup uses the documented `POST /api/public/search-domains` endpoint. Each requested domain consumes a FatGrid unit, including a domain with no matching listing. The app shows marketplace price separately from FatGrid selling price and preserves offer type and update time when provided. Prices and availability can change. The app does not order or purchase placements.

Sources: https://fatgrid.com/blog/api-access-instructions/ and https://docs.ahrefs.com/en/mcp/docs/introduction.

## Review and evidence updates

Disavow exports require explicit manual selection for a single site origin and contain source-page URLs. Scores are uncalibrated review indicators and cannot establish that a link is harmful. Ahrefs fields record their source, scope, and observation time where available; older values may have unknown provenance. Link monitoring reflects on-demand static HTML checks, not scheduled or rendered-browser monitoring. Apply migrations 003 and 004 only after testing on an isolated database copy.

## Cloudflare preview

The Cloudflare Worker uses D1 and is configured for an isolated preview database. It contains a verified point-in-time copy of the previous PostgreSQL data. Preview writes do not sync to the original application and must not be treated as production data. Do not perform a production cutover without a write freeze or a verified final sync, backup, and rollback plan.

`scripts/copy-postgres-to-d1.cjs` is a one-time, environment-specific snapshot tool. It checks the exact source project and empty target before inserting data, and compares rows after transfer. It requires local Cloudflare CLI and PostgreSQL credentials; do not commit credentials or generated data. Existing encrypted integration tokens need their original `AUTH_SECRET`; when that secret is unavailable, the integration must be reconnected.
