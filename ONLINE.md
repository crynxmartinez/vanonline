# VanOnline browser PvP

Open Fight → Find Match. Choose a legal Legacy Prem deck and press Search. Both players have 15 seconds to accept. Each player has 15 minutes of decision time. The clock continues during disconnection. Reopen Find Match in the same browser profile to return. For two players on one computer, use separate browser profiles or one private window. Tabs in a single profile share one guest identity.

The browser stores its guest token locally. The server stores a hash, the selected profile, a deck snapshot and the current match. A new queue search removes inactive games older than one day. Clearing site data loses the guest identity. Ranked play and cross-device accounts are outside this browser test.

## Running locally

1. Install Node 24 and run `npm ci`.
2. Apply `server/schema.sql` to a development PostgreSQL database. Use a separate database from production to isolate matchmaking.
3. Set `DATABASE_URL` in the server environment to the pooled Prisma Postgres connection string. Keep this secret out of Git and the browser build. Use a TLS connection with a trusted certificate.
4. Run `npm run dev:server` and `npm run dev` in separate terminals. Open http://127.0.0.1:5197.
5. Run `npm test -- --maxWorkers=1 --testTimeout=60000` and `npm run build` before publishing.

## Hosting

The connected GitHub main branch publishes to Vercel. Set DATABASE_URL as a sensitive production environment variable. Redeploy when rotating the credential. Vite builds the client, and the server build bundles shared game rules for both endpoints. Socket.IO uses WebSocket at /api/fight and retries requests over HTTPS at /api/sync. Each request is validated on the server. The database serializes moves by table and revision. Each seat receives a separate board projection. Socket notifications signal new revisions. Revision checks also work when players land on separate instances.

This is a casual browser test. The request limiter is per instance. Monitor hosting and database usage before expanding access. No APK is built by this project.
