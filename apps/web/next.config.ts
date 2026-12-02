import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Root workspace TypeScript 7.x conflicts with hoisted eslint-config-next/@typescript-eslint during next build
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
