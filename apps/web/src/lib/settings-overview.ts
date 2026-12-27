import { getTenantDb, hasMemberPermission } from "@dolphin/db";
import { canManageCatalogContext } from "@/actions/catalog-shared";
import type { SettingsLinkId } from "@/components/settings/SettingsMenu";
import { DOLPHIN_APPS } from "@/lib/apps";
import { readDeviceMemory } from "@/lib/device-cookie";
import { TAX_ZONE_LABELS } from "@/lib/i18n";
import { RESTAURANT_FEATURE_INFO, type RestaurantFeature } from "@/lib/restaurant-features";
import type { TenantSessionContext } from "@/lib/session";

function countLabel(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function describeKitchens(
  stations: { usesScreen: boolean; printerId: string | null }[],
): string {
  if (stations.length === 0) return "Sin cocinas";
  const onScreen = stations.filter((station) => station.usesScreen || !station.printerId).length;
  const onPaper = stations.filter((station) => station.printerId).length;
  const output =
    onPaper === 0 ? "con pantalla" : onScreen === 0 ? "solo con impresora" : "pantalla e impresora";
  return `${countLabel(stations.length, "cocina", "cocinas")} · ${output}`;
}

function describeFeatures(hidden: readonly RestaurantFeature[]): string {
  if (hidden.length === 0) return "Usas todo Dolphin";
  const names = RESTAURANT_FEATURE_INFO.filter((info) => hidden.includes(info.id)).map(
    (info) => info.title,
  );
  return `Enciende ${names.join(", ")}`;
}

/** What each setting is set to, only for the ones this person can open. */
export async function getSettingsSummaries(
  ctx: TenantSessionContext,
): Promise<Partial<Record<SettingsLinkId, string>>> {
  const db = getTenantDb(ctx.tenantCtx);
  const locationId = ctx.location.id;
  const active = { locationId, isActive: true };
  const [stations, printers, methods, storefront, device] = await Promise.all([
    db.kitchenStation.findMany({ where: active, select: { usesScreen: true, printerId: true } }),
    db.kitchenPrinter.count({ where: active }),
    db.paymentMethodConfig.findMany({
      where: active,
      orderBy: { sequence: "asc" },
      select: { name: true },
    }),
    db.storefrontConfig.findFirst({ where: { locationId }, select: { isPublished: true } }),
    readDeviceMemory(),
  ]);

  const printerSummary =
    printers === 0 ? "Sin impresoras" : countLabel(printers, "impresora", "impresoras");
  const storefrontSummary = storefront?.isPublished ? "Publicada" : "Sin publicar";
  const deviceSummary = device?.use
    ? `Se usa para ${DOLPHIN_APPS[device.use].name}`
    : "Elige si es la caja, la cocina o una tableta de meseros";
  if (!canManageCatalogContext(ctx)) {
    return { device: deviceSummary, printers: printerSummary, storefront: storefrontSummary };
  }
  return {
    device: deviceSummary,
    branch: `${ctx.location.name} · ${TAX_ZONE_LABELS[ctx.location.taxZone]}`,
    ...(hasMemberPermission(ctx.memberRole, "canManageTeam")
      ? { features: describeFeatures(ctx.organization.hiddenFeatures) }
      : {}),
    kitchens: describeKitchens(stations),
    printers: printerSummary,
    ticket:
      ctx.location.ticketHeader || ctx.location.ticketFooter
        ? "Con tu mensaje"
        : "Nombre, dirección y mensaje al cliente",
    checkout: methods.map((method) => method.name).join(", ") || "Sin formas de pago",
    taxes: "IVA, IEPS y listas de precios",
    ...(ctx.organization.hiddenFeatures.includes("online")
      ? {}
      : { storefront: storefrontSummary }),
  };
}
