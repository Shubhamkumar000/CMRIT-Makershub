import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    // Localhost only by default. Run `npm run dev -- --host` to expose it on your network deliberately.
    port: 8080,
    // The API is reached at /api on the same origin (as in production via Vercel), so the session cookie works.
    proxy: {
      "/api": { target: process.env.VITE_DEV_API_TARGET ?? "http://localhost:5000", changeOrigin: true },
    },
    hmr: {
      overlay: false,
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  build: {
    rollupOptions: {
      output: {
        // Libraries in their own files: they change rarely, so browsers keep them cached across releases.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/.test(id))
            return "react";
          if (id.includes("@tanstack")) return "query";
          if (id.includes("@radix-ui") || id.includes("cmdk")) return "radix";
          if (id.includes("motion") || id.includes("framer-motion")) return "motion";
          if (id.includes("zod")) return "zod";
          return undefined;
        },
      },
    },
  },
});
