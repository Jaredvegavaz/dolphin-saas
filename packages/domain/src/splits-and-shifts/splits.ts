import { z } from "zod";
import {
  Cents,
  assertCents,
  assertNonNegativeCents,
  formatCentsToMxn,
  normalizeZero,
  splitEquallyCents,
} from "../money/index";
import { resolvePaymentBucket } from "./shifts";

export const AccountStatusSchema = z.enum(["OPEN", "BILL_REQUESTED", "PAID", "VOID"]);
export type AccountStatus = z.infer<typeof AccountStatusSchema>;

export interface AccountOrderInput {
  id: string;
  orderNumber?: number;
  status: string;
  totalCents: Cents;
}

export interface AccountPaymentInput {
  id?: string;
  method: string;
  amountCents: Cents;
  tipCents?: Cents;
  amountReceivedCents?: Cents | null;
  changeGivenCents?: Cents | null;
  paidItemIds?: readonly string[];
}

export interface SplittableLineItem {
  id: string;
  totalPriceCents: Cents;
  name?: string;
  comboParentLineId?: string | null;
}

export function calculateAccountTotals(orders: readonly AccountOrderInput[]): {
  subtotalCents: Cents;
  totalCents: Cents;
  activeRoundsCount: number;
} {
  const activeOrders = orders.filter((o) => o.status !== "CANCELLED");
  const totalCents = activeOrders.reduce(
    (acc, o) => acc + assertNonNegativeCents(o.totalCents, "order.totalCents"),
    0
  );

  return {
    subtotalCents: totalCents,
    totalCents,
    activeRoundsCount: activeOrders.length,
  };
}

export function calculateBalance(
  totalCents: Cents,
  payments: readonly AccountPaymentInput[]
): Cents {
  const safeTotal = assertNonNegativeCents(totalCents, "totalCents");
  const paidCents = payments.reduce(
    (acc, p) => acc + assertNonNegativeCents(p.amountCents, "payment.amountCents"),
    0
  );
  return Math.max(0, safeTotal - paidCents);
}

/**
 * Splits a pending bill into `parts` equal centavo shares with exact remainder distribution.
 */
export function splitBillEqual(balanceCents: Cents, parts: number): Cents[] {
  return splitEquallyCents(balanceCents, parts);
}

/**
 * Splits a bill by selected item IDs.
 * Fixes the legacy duplicate `selectedItemIds` bug by explicitly rejecting
 * repeated item IDs so an item can never be double-charged in a single split.
 */
export function splitBillByItems(
  items: readonly SplittableLineItem[],
  selectedItemIds: readonly string[],
  alreadyPaidItemIds: readonly string[] = []
): { amountCents: Cents; selectedItemIds: string[] } {
  if (selectedItemIds.length === 0) {
    throw new Error("Debe seleccionar al menos un producto");
  }

  const seenSelected = new Set<string>();
  for (const id of selectedItemIds) {
    if (seenSelected.has(id)) {
      throw new Error(`Producto duplicado en la selección: "${id}"`);
    }
    seenSelected.add(id);
  }

  const paidSet = new Set(alreadyPaidItemIds);
  for (const id of selectedItemIds) {
    if (paidSet.has(id)) {
      throw new Error("Uno o más productos ya han sido pagados");
    }
  }

  const itemMap = new Map(items.map((it) => [it.id, it]));
  let amountCents = 0;

  for (const id of selectedItemIds) {
    const item = itemMap.get(id);
    if (!item) {
      throw new Error("Producto no encontrado en la cuenta");
    }
    if (item.comboParentLineId && !seenSelected.has(item.comboParentLineId)) {
      throw new Error("No se puede dividir un componente de combo sin su combo padre");
    }
    amountCents += assertNonNegativeCents(item.totalPriceCents, "item.totalPriceCents");
  }

  // Ensure combo parents bring all their unpaid children
  for (const item of items) {
    if (
      item.comboParentLineId &&
      seenSelected.has(item.comboParentLineId) &&
      !seenSelected.has(item.id)
    ) {
      throw new Error("Debes incluir todos los componentes del combo seleccionado");
    }
  }

  return {
    amountCents: normalizeZero(amountCents),
    selectedItemIds: [...selectedItemIds],
  };
}

export interface CustomSplitAllocation {
  label?: string;
  amountCents: Cents;
}

export interface CustomSplitResult {
  isValid: boolean;
  totalAllocatedCents: Cents;
  remainingCents: Cents;
  allocations: CustomSplitAllocation[];
  error?: string;
}

/**
 * Validates a custom multi-payer split against `balanceCents`.
 */
export function splitBillCustom(
  balanceCents: Cents,
  allocations: readonly CustomSplitAllocation[]
): CustomSplitResult {
  const safeBalance = assertNonNegativeCents(balanceCents, "balanceCents");
  if (allocations.length === 0) {
    return {
      isValid: false,
      totalAllocatedCents: 0,
      remainingCents: safeBalance,
      allocations: [],
      error: "Debe proporcionar al menos un monto de división",
    };
  }

  let totalAllocated = 0;
  for (const alloc of allocations) {
    const amt = assertCents(alloc.amountCents, "allocation.amountCents");
    if (amt <= 0) {
      return {
        isValid: false,
        totalAllocatedCents: 0,
        remainingCents: safeBalance,
        allocations: [...allocations],
        error: "Cada monto personalizado debe ser mayor a cero",
      };
    }
    totalAllocated += amt;
  }

  const remainingCents = normalizeZero(safeBalance - totalAllocated);
  if (remainingCents !== 0) {
    return {
      isValid: false,
      totalAllocatedCents: totalAllocated,
      remainingCents,
      allocations: [...allocations],
      error: `La suma personalizada (${formatCentsToMxn(totalAllocated)}) no coincide con el saldo (${formatCentsToMxn(safeBalance)})`,
    };
  }

  return {
    isValid: true,
    totalAllocatedCents: totalAllocated,
    remainingCents: 0,
    allocations: [...allocations],
  };
}

export interface AccountPaymentValidationInput {
  accountStatus: AccountStatus;
  pendingBalanceCents: Cents;
  amountCents: Cents;
  method: string;
  amountReceivedCents?: Cents | null;
  tipCents?: Cents;
}

export interface AccountPaymentValidationResult {
  isValid: boolean;
  error?: string;
  changeGivenCents?: Cents;
}

export function validateAccountPayment(
  input: AccountPaymentValidationInput
): AccountPaymentValidationResult {
  if (input.accountStatus === "PAID" || input.accountStatus === "VOID") {
    return { isValid: false, error: "La cuenta ya se encuentra cerrada o anulada" };
  }

  const amount = assertCents(input.amountCents, "amountCents");
  if (amount <= 0) {
    return { isValid: false, error: "El monto a pagar debe ser mayor a cero" };
  }

  const tip = assertCents(input.tipCents ?? 0, "tipCents");
  if (tip < 0) {
    return { isValid: false, error: "La propina no puede ser negativa" };
  }

  const pending = assertNonNegativeCents(input.pendingBalanceCents, "pendingBalanceCents");
  if (amount > pending) {
    return {
      isValid: false,
      error: `El monto a pagar (${formatCentsToMxn(amount)}) excede el saldo pendiente (${formatCentsToMxn(pending)})`,
    };
  }

  const bucket = resolvePaymentBucket(input.method);
  let changeGivenCents = 0;

  if (bucket === "CASH") {
    const totalRequired = amount + tip;
    const received = assertCents(
      input.amountReceivedCents ?? totalRequired,
      "amountReceivedCents"
    );
    if (received < totalRequired) {
      return {
        isValid: false,
        error: `El efectivo recibido (${formatCentsToMxn(received)}) es insuficiente para cubrir el pago y propina (${formatCentsToMxn(totalRequired)})`,
      };
    }
    changeGivenCents = normalizeZero(received - totalRequired);
  }

  return { isValid: true, changeGivenCents };
}

export function canCloseAccount(
  pendingBalanceCents: Cents,
  orders: readonly Pick<AccountOrderInput, "status">[]
): boolean {
  if (pendingBalanceCents > 0) return false;
  for (const order of orders) {
    if (order.status === "CANCELLED") continue;
    if (order.status === "NEW" || order.status === "ACCEPTED" || order.status === "PREPARING") {
      return false;
    }
  }
  return true;
}

export const ALLOWED_ACCOUNT_STATUS_TRANSITIONS: Record<AccountStatus, readonly AccountStatus[]> = {
  OPEN: ["BILL_REQUESTED", "PAID", "VOID"],
  BILL_REQUESTED: ["OPEN", "PAID", "VOID"],
  PAID: [],
  VOID: [],
};

export function canTransitionAccountStatus(current: AccountStatus, next: AccountStatus): boolean {
  if (current === next) return true;
  return ALLOWED_ACCOUNT_STATUS_TRANSITIONS[current].includes(next);
}

export function canCancelRound(role: string, orderStatus: string): boolean {
  if (orderStatus === "CANCELLED") return false;
  if (role === "OWNER" || role === "MANAGER") return true;
  if (role === "STAFF" || role === "CASHIER" || role === "RESTRICTIVE") {
    return orderStatus === "NEW" || orderStatus === "ACCEPTED";
  }
  return false;
}

export function canVoidAccount(role: string): boolean {
  return role === "OWNER" || role === "MANAGER";
}
