import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const api = "http://localhost:8000";

export default defineConfig({
  plugins: [react()],
  // For `npm run dev`: pass API calls to the running API.
  server: { proxy: { "/web/check": api, "/admin/api": api } },
});
