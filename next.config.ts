import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    serverActions: {
      // Product photography is uploaded through a Server Action, where the
      // whole body is held in memory and capped at 1 MB by default — a 5 MiB
      // frame would be rejected by the framework before any of this project's
      // own checks ran. Raised just past the limit in
      // `src/lib/validation/media.ts` to leave room for multipart overhead;
      // the 5 MiB rule is still enforced server-side, and this is the ceiling
      // that keeps a larger body from being buffered at all. Beyond this size
      // the documented route is a Route Handler or direct-to-storage upload.
      bodySizeLimit: "6mb",
    },
  },
  images: {
    // Sample catalogue imagery. Replace with your own CDN when real products
    // land; remotePatterns is an allowlist, so nothing else can be optimized.
    // Uploaded frames are served from this origin as `/media/{uuid}.webp`,
    // which is a local path and needs no entry here.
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
