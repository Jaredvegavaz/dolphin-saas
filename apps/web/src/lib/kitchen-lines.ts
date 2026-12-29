/** Order lines as the kitchen sees them. Shared by the server and the kitchen screen. */

/** What is actually cooked: a combo is replaced by its dishes. */
export function selectKitchenLines<T extends { id: string; comboParentLineId: string | null }>(
  lines: readonly T[],
): T[] {
  const comboIds = new Set(lines.map((line) => line.comboParentLineId));
  return lines.filter((line) => !comboIds.has(line.id));
}

/** By quantity, so one more unit of a finished dish counts as pending again. */
export function isKitchenLineDone(line: {
  qty: number;
  completedQty: number;
  kdsItemStatus: string;
}): boolean {
  return (
    line.kdsItemStatus === "DELIVERED" ||
    Math.round(line.completedQty) >= Math.max(1, Math.round(line.qty))
  );
}

/** Sent already, but its course waits until the table asks for it. */
export function isHeldLine(
  line: { courseFired: boolean | null },
  orderLines: readonly { courseFired: boolean | null }[],
): boolean {
  return (
    line.courseFired === false && orderLines.some((other) => other.courseFired !== false)
  );
}

/** Kitchens where every dish belongs to one cook, who works on their own screen. */
export function cooksHoldDishes(workMode: string | undefined): boolean {
  return workMode === "SELF_ASSIGN" || workMode === "AUTO_ASSIGN";
}
