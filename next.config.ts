import type { NextConfig } from "next";

// Every page in Rumi Pocket is per-user and reads the session cookie, so we keep
// classic dynamic rendering instead of Cache Components.
const nextConfig: NextConfig = {
  cacheComponents: false,
};

export default nextConfig;
