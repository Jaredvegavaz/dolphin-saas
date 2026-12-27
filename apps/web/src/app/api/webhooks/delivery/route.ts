import { NextResponse, type NextRequest } from "next/server";
import { Prisma, prisma, withTenantTransaction } from "@dolphin/db";
import {
  buildDeliveryOrderUuid,
  deliveryWebhookPayloadSchema,
} from "@/schemas/crm";
import { verifyDeliveryWebhookSignature } from "./hmac";
import { ingestDeliveryWebhookOrder } from "./order-builder";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const storefrontSlug = request.headers
    .get("x-dolphin-storefront-slug")
    ?.trim();

  if (!storefrontSlug) {
    return NextResponse.json(
      { ok: false, error: "Falta header x-dolphin-storefront-slug" },
      { status: 400 },
    );
  }

  const signatureHeader = request.headers.get("x-dolphin-signature");
  const rawBody = await request.text();

  // The delivery app keeps the address it was given, even if the restaurant changed it later.
  const alias = await prisma.storefrontSlugAlias.findUnique({
    where: { slug: storefrontSlug },
    select: { locationId: true },
  });
  const storefront = await prisma.storefrontConfig.findFirst({
    where: alias ? { locationId: alias.locationId } : { slug: storefrontSlug },
    include: {
      organization: { select: { id: true, name: true } },
      location: { select: { id: true, slug: true, timezone: true } },
    },
  });

  if (!storefront) {
    return NextResponse.json(
      { ok: false, error: "Sucursal no encontrada para ese slug" },
      { status: 404 },
    );
  }

  const isSignatureValid = verifyDeliveryWebhookSignature(
    rawBody,
    signatureHeader,
    storefront.deliveryWebhookSecret,
  );

  if (!isSignatureValid) {
    return NextResponse.json(
      { ok: false, error: "Firma HMAC inválida" },
      { status: 401 },
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { ok: false, error: "El cuerpo JSON del webhook es inválido" },
      { status: 400 },
    );
  }

  const parsedPayload = deliveryWebhookPayloadSchema.safeParse(parsedJson);
  if (!parsedPayload.success) {
    return NextResponse.json(
      {
        ok: false,
        error:
          parsedPayload.error.issues[0]?.message ??
          "Payload de entrega inválido",
      },
      { status: 400 },
    );
  }

  const tenantCtx = {
    organizationId: storefront.organizationId,
    locationId: storefront.locationId,
  };

  const target = {
    organizationId: storefront.organizationId,
    locationId: storefront.locationId,
    organizationName: storefront.organization.name,
    locationSlug: storefront.location.slug,
    locationTimezone: storefront.location.timezone,
  };

  try {
    const result = await withTenantTransaction(tenantCtx, (tx) =>
      ingestDeliveryWebhookOrder(tx, target, parsedPayload.data),
    );

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.status },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        idempotent: result.idempotent,
        order: result.order,
      },
      { status: result.idempotent ? 200 : 201 },
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const orderUuid = buildDeliveryOrderUuid(
        parsedPayload.data.platform,
        parsedPayload.data.externalOrderId,
      );
      const existing = await withTenantTransaction(tenantCtx, (tx) =>
        tx.posOrder.findFirst({
          where: { uuid: orderUuid },
          select: {
            id: true,
            orderNumber: true,
            ticketCode: true,
            dailyFolio: true,
            totalCents: true,
            state: true,
          },
        }),
      );
      if (existing) {
        return NextResponse.json(
          { ok: true, idempotent: true, order: existing },
          { status: 200 },
        );
      }
    }

    return NextResponse.json(
      { ok: false, error: "Error interno al procesar webhook de entrega" },
      { status: 500 },
    );
  }
}
