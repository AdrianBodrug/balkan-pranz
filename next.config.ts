import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Embedded Postgres (used for local development) ships WASM files and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: {
    serverActions: { bodySizeLimit: "4mb" }, // menu photo uploads (already resized in the browser)
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
