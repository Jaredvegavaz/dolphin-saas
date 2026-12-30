import type { PosServiceType, ReadyAlertAudience } from "@dolphin/db";

/** What the phone receives. `public/sw.js` reads it. */
export interface ReadyAlertMessage {
  title: string;
  body: string;
  /** One alert per order: a new round replaces the previous one instead of piling up. */
  tag: string;
  url: string;
}

export const READY_ALERT_URL = "/meseros?vista=recoger";
/** As long as a PIN lasts signed in: after that the phone belongs to nobody on shift. */
export const READY_ALERT_DEVICE_MS = 12 * 60 * 60_000;
const MAX_DISHES = 6;
const SERVICE_LABELS: Record<PosServiceType, string> = {
  DINE_IN: "Pedido",
  TAKEOUT: "Para llevar",
  DELIVERY: "Domicilio",
};

export interface AlertDeviceOwner {
  employeeId: string | null;
  userId: string | null;
}

/** An order with nobody to pick it up is worse than one alert too many, so there is always someone. */
export function pickAlertDevices<T extends AlertDeviceOwner>(
  devices: readonly T[],
  audience: ReadyAlertAudience,
  order: { operatorEmployeeId: string | null; createdByUserId: string | null },
): T[] {
  if (audience === "OFF") return [];
  if (audience === "ALL_WAITERS") return [...devices];
  const mine = devices.filter((device) =>
    order.operatorEmployeeId
      ? device.employeeId === order.operatorEmployeeId
      : device.employeeId === null &&
        device.userId !== null &&
        device.userId === order.createdByUserId,
  );
  return mine.length > 0 ? mine : [...devices];
}

export interface ReadyOrderSummary {
  id: string;
  dailyFolio: number;
  serviceType: PosServiceType;
  tableName: string | null;
  hasAllergy: boolean;
  dishes: readonly { name: string; qty: number }[];
}

export function describeReadyOrder(order: ReadyOrderSummary): ReadyAlertMessage {
  const place = order.tableName ?? `${SERVICE_LABELS[order.serviceType]} ${order.dailyFolio}`;
  const shown = order.dishes.slice(0, MAX_DISHES).map(({ name, qty }) => `${qty} ${name}`);
  const hidden = order.dishes.length - shown.length;
  if (hidden > 0) shown.push(`y ${hidden} más`);
  const dishes = shown.join(", ") || "Pásalo a recoger a cocina";
  return {
    title: `Listo: ${place}`,
    body: order.hasAllergy ? `Alergia en la mesa. ${dishes}` : dishes,
    tag: `ready-${order.id}`,
    url: READY_ALERT_URL,
  };
}
