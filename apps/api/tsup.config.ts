import { defineConfig } from "tsup";

// Bundles the API (and the workspace's shared package) into dist/server.js; npm dependencies stay external.
export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  platform: "node",
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  noExternal: ["@makershub/shared"],
});
