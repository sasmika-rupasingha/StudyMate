import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    // API from `docker compose up` listens on :8001. Same origin keeps the SameSite=Strict cookies working.
    proxy: { "/api": "http://localhost:8001" },
  },
  test: { environment: "node" },
});
