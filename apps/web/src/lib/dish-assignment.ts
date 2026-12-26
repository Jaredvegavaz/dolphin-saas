/** How Dolphin shares out the dishes of one order in one kitchen. */

/** Extra work a cook may carry so that one table's dishes stay in the same hands. */
export const KEEP_TOGETHER_MINUTES = 20;

export interface AssignableCook {
  employeeId: string;
  pendingMinutes: number;
  /** Already cooks something of this order. */
  hasThisOrder: boolean;
  /** Null when nothing was given to them lately. */
  lastDishAt: Date | null;
}

/** Returns who cooks each dish. Empty when there is nobody to give them to. */
export function planDishAssignments(
  cooks: readonly AssignableCook[],
  dishes: readonly { id: string; minutes: number }[],
): Map<string, string> {
  const plan = new Map<string, string>();
  if (cooks.length === 0) return plan;
  const state = cooks.map((cook) => ({ ...cook }));
  // With the same work, whoever has waited longest; otherwise the first name would get every dish.
  const byLoad = (a: AssignableCook, b: AssignableCook) =>
    a.pendingMinutes - b.pendingMinutes ||
    (a.lastDishAt?.getTime() ?? 0) - (b.lastDishAt?.getTime() ?? 0) ||
    a.employeeId.localeCompare(b.employeeId);

  for (const dish of [...dishes].sort((a, b) => b.minutes - a.minutes)) {
    const sorted = [...state].sort(byLoad);
    const freest = sorted[0]!;
    const sameTable = sorted.find((cook) => cook.hasThisOrder);
    const chosen =
      sameTable && sameTable.pendingMinutes - freest.pendingMinutes < KEEP_TOGETHER_MINUTES
        ? sameTable
        : freest;
    chosen.pendingMinutes += dish.minutes;
    chosen.hasThisOrder = true;
    plan.set(dish.id, chosen.employeeId);
  }
  return plan;
}
