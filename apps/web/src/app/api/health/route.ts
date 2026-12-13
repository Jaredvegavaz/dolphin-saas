import { NextResponse } from "next/server";
import { prisma } from "@dolphin/db";

export const dynamic = "force-dynamic";

interface HealthResponseBody {
  ok: boolean;
  status: "healthy" | "degraded";
  timestamp?: string;
}

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

export async function GET(): Promise<NextResponse<HealthResponseBody>> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      {
        ok: true,
        status: "healthy",
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: NO_STORE_HEADERS,
      },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        status: "degraded",
      },
      {
        status: 503,
        headers: NO_STORE_HEADERS,
      },
    );
  }
}
