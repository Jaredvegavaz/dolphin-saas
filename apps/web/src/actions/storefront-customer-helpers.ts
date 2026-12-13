import { createId, type TenantTxClient } from "@dolphin/db";

export async function upsertStorefrontCustomerAndVisit(
  tx: TenantTxClient,
  params: {
    organizationId: string;
    locationId: string;
    customerName: string;
    customerEmail: string | null;
    phoneE164: string;
    serviceType: "TAKEOUT" | "DELIVERY";
    posOrderId: string;
    totalCents: number;
    visitedAt: Date;
  },
): Promise<void> {
  const existingCustomer = await tx.customer.findFirst({
    where: { phoneE164: params.phoneE164 },
    select: { id: true, email: true },
  });

  const customerId = existingCustomer
    ? (
        await tx.customer.update({
          where: { id: existingCustomer.id },
          data: {
            fullName: params.customerName,
            preferredLocationId: params.locationId,
            ...(params.customerEmail && !existingCustomer.email
              ? { email: params.customerEmail }
              : {}),
            totalVisits: { increment: 1 },
            totalSpendCents: { increment: params.totalCents },
            lastVisitAt: params.visitedAt,
          },
          select: { id: true },
        })
      ).id
    : (
        await tx.customer.create({
          data: {
            id: createId(),
            organizationId: params.organizationId,
            preferredLocationId: params.locationId,
            fullName: params.customerName,
            email: params.customerEmail,
            phoneE164: params.phoneE164,
            totalVisits: 1,
            totalSpendCents: params.totalCents,
            lastVisitAt: params.visitedAt,
            tags: [
              "storefront",
              params.serviceType === "DELIVERY" ? "delivery" : "pickup",
            ],
          },
          select: { id: true },
        })
      ).id;

  await tx.customerVisit.create({
    data: {
      id: createId(),
      organizationId: params.organizationId,
      locationId: params.locationId,
      customerId,
      source:
        params.serviceType === "DELIVERY"
          ? "STOREFRONT_DELIVERY"
          : "STOREFRONT_PICKUP",
      posOrderId: params.posOrderId,
      spentCents: params.totalCents,
      pointsEarned: 0,
      pointsRedeemed: 0,
      visitedAt: params.visitedAt,
    },
  });
}
