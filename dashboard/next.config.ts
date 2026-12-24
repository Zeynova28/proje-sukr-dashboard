import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      { source: "/hakedis", destination: "/hakedis-yonetimi", permanent: true },
      { source: "/metraj", destination: "/zincir", permanent: true },
      { source: "/atacman", destination: "/yesil-defter?drawer=atacman", permanent: true },
      { source: "/atasman", destination: "/yesil-defter?drawer=atacman", permanent: true },
      { source: "/kesintiler", destination: "/hakedis-hesabi?tab=kesintiler", permanent: true },
      { source: "/puantaj", destination: "/ajans", permanent: true },
      { source: "/depo", destination: "/warehouses", permanent: true },
      { source: "/raporlar", destination: "/haftalik", permanent: true },
    ];
  },
};

export default nextConfig;
