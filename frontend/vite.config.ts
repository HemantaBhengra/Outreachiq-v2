import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Read the root .env. Vite exposes only variables that start with VITE_.
  envDir: "..",
  // A different port would not match CORS_ORIGINS, so fail instead of moving.
  server: { port: 5173, strictPort: true },
});
