import type { NextConfig } from "next";

// Every page in Rumi Pocket is per-user and reads the session cookie, so we keep
// classic dynamic rendering instead of Cache Components.
const nextConfig: NextConfig = {
  cacheComponents: false,
  // Builds PowerPoint files on the server; keep it out of the bundle.
  serverExternalPackages: ["pptxgenjs"],
  // The PDF report reads its font files at runtime: ship them with that route.
  outputFileTracingIncludes: {
    "/p/\\[pocketId\\]/report/pdf": ["./node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-*-normal.woff"],
  },
};

export default nextConfig;
