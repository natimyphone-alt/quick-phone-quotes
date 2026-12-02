import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// El Hub se publica como página estática (SPA) en Hostinger: no necesita servidor Node.
// npm run build deja todo en dist/client (index.html + assets).
export default defineConfig({
  nitro: false,
  tanstackStart: {
    server: { entry: "server" },
    spa: { enabled: true, prerender: { outputPath: "/index.html" } },
  },
  vite: {
    preview: { host: "127.0.0.1" },
  },
});
