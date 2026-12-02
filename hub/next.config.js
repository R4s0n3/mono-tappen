/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
await import("./src/env.js");

/** @type {import("next").NextConfig} */
const config = {
  images: {
    domains: ["lh3.googleusercontent.com", "cdn.discordapp.com"],
  },
  async redirects() {
    return [
      { source: "/shop", destination: "/skins", permanent: false },
      { source: "/shop/skin", destination: "/skins", permanent: false },
      { source: "/shop/skin/:skinId", destination: "/skins", permanent: false },
      { source: "/shop/bundle", destination: "/skins", permanent: false },
      { source: "/shop/bundle/:bundleId", destination: "/skins", permanent: false },
    ];
  },
};

export default config;
