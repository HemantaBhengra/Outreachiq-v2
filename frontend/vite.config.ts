import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Read the root .env. Vite exposes only variables that start with VITE_.
  envDir: "..",
  // The Content-Security-Policy refuses fonts that are inlined as data: URLs.
  build: { assetsInlineLimit: 0 },
  // A different port would not match CORS_ORIGINS, so fail instead of moving.
  server: { port: 5173, strictPort: true },
});
