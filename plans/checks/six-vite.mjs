import { createServer } from "vite";
const srv = await createServer({
  configFile: false,
  envFile: false,
  server: {
    host: "127.0.0.1",
    port: 5697,
    strictPort: true,
    proxy: { "/api/": { target: "http://127.0.0.1:5698", ws: true } },
    watch: { ignored: ["**/qa-temp/**"] },
  },
});
await srv.listen();
srv.printUrls();
