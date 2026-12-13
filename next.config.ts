import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  images: {
    // Sample catalogue imagery. Replace with your own CDN when real products
    // land; remotePatterns is an allowlist, so nothing else can be optimized.
    //
    // `search` is deliberately omitted rather than "": the URL-shorthand form
    // (`new URL(...)`) pins search to the empty string, which rejects every
    // Unsplash URL, since the crop is expressed as query parameters. Omitting
    // it allows any query string on this one host.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
    ],
  },
  partialPrefetching: true,
  turbopack: {
    // Pin the workspace root; otherwise Turbopack walks up and can infer the
    // home directory when a stray lockfile sits above the project.
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
