import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { NextConfig } from "next";

const rootEnvPath = resolve(process.cwd(), "../../.env");
if (!process.env.DATABASE_URL && existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

const nextConfig: NextConfig = {
  transpilePackages: [
    "@dolphin/ui",
    "@dolphin/domain",
    "@dolphin/printing",
    "@dolphin/i18n",
    "@dolphin/db",
  ],
  serverExternalPackages: ["@node-rs/argon2"],
};

export default nextConfig;
