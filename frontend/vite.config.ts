import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 40121,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:50021",
        changeOrigin: true,
        timeout: 120000,
      },
      "/docs": {
        target: "http://127.0.0.1:50021",
        changeOrigin: true,
      },
      "/openapi.json": {
        target: "http://127.0.0.1:50021",
        changeOrigin: true,
      },
      "/docs/oauth2-redirect": {
        target: "http://127.0.0.1:50021",
        changeOrigin: true,
      },
      "/redoc": {
        target: "http://127.0.0.1:50021",
        changeOrigin: true,
      },
    },
  },
});


