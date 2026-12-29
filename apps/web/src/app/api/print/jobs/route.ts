import { NextResponse } from "next/server";
import { getTenantDb } from "@dolphin/db";
import { PRINT_JOB_INCLUDE, toPrintJobItem } from "@/lib/print-jobs";
import { getPrintApiContext } from "../_auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const authResult = await getPrintApiContext();
  if (!authResult.ok) {
    return authResult.response;
  }

  const { ctx } = authResult;
  const db = getTenantDb(ctx.tenantCtx);

  const jobs = await db.printJob.findMany({
    where: { locationId: ctx.locationId },
    include: PRINT_JOB_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    locationId: ctx.locationId,
    jobs: jobs.map(toPrintJobItem),
  });
}
