import { defineConfig } from "vite";

export default defineConfig({
  server: {
    watch: { ignored: ["**/qa-temp/**", "**/docs/art-studies/**"] },
    proxy: { "/api/": { target: "http://127.0.0.1:5198", ws: true } },
  },
});
