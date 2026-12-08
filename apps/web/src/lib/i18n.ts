import { createTranslator, DEFAULT_LOCALE, esMxMessages } from "@dolphin/i18n";
import type { EmployeePosRole, MemberRole, TaxZone } from "@dolphin/db";

export const { t } = createTranslator(DEFAULT_LOCALE);
export { esMxMessages };

export const MEMBER_ROLE_LABELS: Record<MemberRole, string> = {
  owner: esMxMessages.roles.owner,
  admin: esMxMessages.roles.admin,
  manager: esMxMessages.roles.manager,
  cashier: esMxMessages.roles.cashier,
  waiter: esMxMessages.roles.waiter,
  kitchen: esMxMessages.roles.kitchen,
};

export const POS_ROLE_LABELS: Record<EmployeePosRole, string> = {
  MANAGER: "Gerente",
  CASHIER: "Cajero",
  RESTRICTIVE: "Cajero limitado",
  SUPERVISED: "Mesero",
  KITCHEN: "Cocina",
};

export const TAX_ZONE_LABELS: Record<TaxZone, string> = {
  GENERAL_16: "IVA General 16%",
  BORDER_8: "Zona Fronteriza 8%",
};

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) return "DL";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}
