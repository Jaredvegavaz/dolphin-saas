import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@dolphin/ui",
    "@dolphin/domain",
    "@dolphin/printing",
    "@dolphin/i18n",
    "@dolphin/db",
  ],
};

export default nextConfig;
