import path from "node:path";
import { defineConfig } from "vitest/config";

// One runner for the restaurant app, the bridge, the contracts and the guest
// app. "@/" is the restaurant's src (as in both tsconfigs), "~/" the guest app.
export default defineConfig({
  resolve: {
    alias: {
      "@/": path.resolve(__dirname, "src") + "/",
      "~/": path.resolve(__dirname, "apps/tavola") + "/",
    },
  },
  test: {
    include: [
      "src/**/*.test.ts",
      "scripts/bridge/**/*.test.ts",
      "packages/**/*.test.ts",
      "apps/tavola/**/*.test.ts",
    ],
    exclude: ["**/node_modules/**", "**/.next/**"],
    environment: "node",
  },
});
