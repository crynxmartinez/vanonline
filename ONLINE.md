# VanOnline browser PvP

Open Fight → Find Match. Choose a legal Legacy Prem deck and press Search. Both players have 15 seconds to accept. Each player has 15 minutes of decision time. The clock continues during disconnection. Reopen Find Match in the same browser profile to return. For two players on one computer, use separate browser profiles or one private window. Tabs in a single profile share one guest identity.

The browser stores its guest token locally. The server stores a hash, the selected profile, a deck snapshot and the current match. A new queue search removes inactive games older than one day. Clearing site data loses the guest identity. Ranked play and cross-device accounts are outside this browser test.

## Disposable local multiplayer test

For a local match without an external database, install the development dependencies and run the following in a fresh PowerShell terminal from VanOnline.

```powershell
$env:VANONLINE_ISOLATED = '1'
npm.cmd run dev:server
```

Check for the startup message **Isolated in-memory PostgreSQL**. In a second terminal run `npm.cmd run dev` and open http://127.0.0.1:5197 in two different browser profiles. Use **Fight → Find Match** and accept on both sides. Refresh one player during guard and choose **Resume online match** from Home in the same profile. Open the gear and compare Fight Log event numbers. Closing the server discards its database.

This path runs the schema on a new PGlite cluster, ignoring the configured PostgreSQL connection. It serializes connections. The disposable tests cover command retries and restoring a database snapshot. They cannot measure a remote pool, production TLS or competing live database connections. Use `npm.cmd test -- server --maxWorkers=1 --testTimeout=60000` for the server checks. The normal Vite proxy targets 5198. If you override `VANONLINE_TEST_PORT`, also point the test proxy at that port.

## Running locally

1. Install Node 24 and run `npm ci`.
2. Apply `server/schema.sql` to a development PostgreSQL database. Existing development installations also need the additive event_cursor column and vo_decisions table before testing this version. Use a separate database from production to isolate matchmaking.
3. Set `DATABASE_URL` in the server environment to the pooled Prisma Postgres connection string. Keep this secret out of Git and the browser build. Use a TLS connection with a trusted certificate.
4. Run `npm run dev:server` and `npm run dev` in separate terminals. Open http://127.0.0.1:5197.
5. Run `npm test -- --maxWorkers=1 --testTimeout=60000` and `npm run build` before publishing.

## Player reports

Apply the updated `server/schema.sql` before enabling reports on an existing database. The migration is additive and can be rerun. Open **Settings → Report & feedback** from Home or through the match gear. Sending requires the server, even for an offline match. The isolated server discards reports when it shuts down.

The `report` operation on `POST /api/sync` stores the category, plain text details, menu or match source, server timestamp, a report-specific hash of the guest token and a retry ID in `vo_reports`. Each browser identity can send five new reports per ten minutes. Reports survive match cleanup. There is no public read operation. Treat details as untrusted plain text when building the review site.

## Hosting

The connected GitHub main branch publishes to Vercel. Set DATABASE_URL as a sensitive production environment variable. Redeploy when rotating the credential. Vite builds the client, and the server build bundles shared game rules for both endpoints. Socket.IO uses WebSocket at /api/fight and retries requests over HTTPS at /api/sync. Each request is validated on the server. The database serializes moves by table and revision. Each seat receives a separate board projection. Socket notifications signal new revisions. Revision checks also work when players land on separate instances.

This is a casual browser test. The request limiter is per instance. Monitor hosting and database usage before expanding access. No APK is built by this project.
