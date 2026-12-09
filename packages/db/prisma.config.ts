import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "prisma/config";

function loadFallbackEnv(): void {
  if (process.env.DATABASE_URL) {
    return;
  }
  const candidates = [resolve(".env"), resolve("../..", ".env")];
  for (const envPath of candidates) {
    if (existsSync(envPath)) {
      process.loadEnvFile(envPath);
      return;
    }
  }
}

loadFallbackEnv();

export default defineConfig({
  schema: "prisma/schema",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
});
