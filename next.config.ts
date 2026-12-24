import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Classic caching model (revalidate + unstable_cache) is used for data snapshots.
  cacheComponents: false,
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
