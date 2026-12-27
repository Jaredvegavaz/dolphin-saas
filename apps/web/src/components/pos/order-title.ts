import type { PosServiceTypeDto } from "./types";

export const SERVICE_LABELS: Record<PosServiceTypeDto, string> = {
  DINE_IN: "Comer aquí",
  TAKEOUT: "Para llevar",
  DELIVERY: "Domicilio",
};

interface OrderTitleInput {
  tableName: string | null;
  customerName: string | null;
  serviceType: PosServiceTypeDto;
}

/** Name staff say out loud: the table, else the customer, else the kind of service. */
export function getOrderTitle(order: OrderTitleInput): string {
  return order.tableName?.trim() || order.customerName?.trim() || SERVICE_LABELS[order.serviceType];
}

interface AccountInput extends OrderTitleInput {
  dailyFolio: number;
  guestCount: number;
  operatorName: string | null;
  pricelistName: string | null;
}

/** Second line of an account: "Cuenta 11, 2 personas, atiende Luis". */
export function describeAccount(order: AccountInput): string {
  const title = getOrderTitle(order);
  return [
    `Cuenta ${order.dailyFolio}`,
    SERVICE_LABELS[order.serviceType] === title || order.serviceType === "DINE_IN"
      ? null
      : SERVICE_LABELS[order.serviceType].toLowerCase(),
    order.customerName && order.customerName.trim() !== title ? order.customerName.trim() : null,
    order.serviceType === "DINE_IN"
      ? order.guestCount === 1
        ? "1 persona"
        : `${order.guestCount} personas`
      : null,
    order.operatorName ? `atiende ${order.operatorName}` : null,
    order.pricelistName ? `precios ${order.pricelistName}` : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Title plus the short daily folio, e.g. "Mesa 4 · #11". */
export function getOrderTitleWithFolio(order: OrderTitleInput & { dailyFolio: number }): string {
  return `${getOrderTitle(order)} · #${order.dailyFolio}`;
}
