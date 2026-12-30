import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

const localDevHosts = Object.values(networkInterfaces())
  .flat()
  .filter((i): i is NonNullable<typeof i> => !!i && i.family === "IPv4" && !i.internal)
  .map((i) => i.address);

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: localDevHosts,
  cacheComponents: true,
  partialPrefetching: true,
  // pdf-parse loads pdf.js and its worker at runtime; keep it out of the server bundle.
  serverExternalPackages: ["pdf-parse", "pdfjs-dist", "@napi-rs/canvas"],
  // pdf.js loads @napi-rs/canvas (and its native Linux binary) by name at runtime, so the
  // file tracer misses it and PDF reading crashed on Vercel ("DOMMatrix is not defined").
  outputFileTracingIncludes: {
    "/api/parse-file": ["./node_modules/@napi-rs/**/*"],
    "/api/portfolios": ["./node_modules/@napi-rs/**/*"],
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
