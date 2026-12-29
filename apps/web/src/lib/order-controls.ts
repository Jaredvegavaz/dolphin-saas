/** Who may make a bill cheaper alone, and when a manager has to put their PIN. */
export interface OrderControls {
  /** Cancelling what the kitchen already has, or giving money back, needs a manager. */
  voidNeedsManager: boolean;
  /** Largest discount a cashier gives alone. */
  maxSoloDiscountBps: number;
}

export interface OrderAuthority {
  isManager: boolean;
  /** Cashiers have it; waiters and limited cashiers do not. */
  canVoidOrDiscount: boolean;
}

/** What the screens need to know before asking for a PIN. The server decides again. */
export interface OrderAllowanceDto {
  canVoidAlone: boolean;
  maxDiscountBpsAlone: number;
}

export const FULL_DISCOUNT_BPS = 10_000;

/** Used while a branch has no register configured. */
export const DEFAULT_ORDER_CONTROLS: OrderControls = {
  voidNeedsManager: true,
  maxSoloDiscountBps: 1_000,
};

export function resolveOrderAllowance(
  authority: OrderAuthority,
  controls: OrderControls = DEFAULT_ORDER_CONTROLS,
): OrderAllowanceDto {
  if (authority.isManager) {
    return { canVoidAlone: true, maxDiscountBpsAlone: FULL_DISCOUNT_BPS };
  }
  if (!authority.canVoidOrDiscount) return { canVoidAlone: false, maxDiscountBpsAlone: 0 };
  return {
    canVoidAlone: !controls.voidNeedsManager,
    maxDiscountBpsAlone: controls.maxSoloDiscountBps,
  };
}
