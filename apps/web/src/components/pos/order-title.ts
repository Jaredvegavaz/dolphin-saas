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

/** Title plus the short daily folio, e.g. "Mesa 4 · #11". */
export function getOrderTitleWithFolio(order: OrderTitleInput & { dailyFolio: number }): string {
  return `${getOrderTitle(order)} · #${order.dailyFolio}`;
}
