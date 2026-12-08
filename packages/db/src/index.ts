import { createId } from "@paralleldrive/cuid2";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";

export { PrismaClient } from "@prisma/client";
export type { HealthCheck } from "@prisma/client";

export const HealthCheckInputSchema = z.object({
  status: z.string().min(1).default("ok"),
});

export function newId(): string {
  return createId();
}

export function createPrismaClient(): PrismaClient {
  return new PrismaClient();
}
