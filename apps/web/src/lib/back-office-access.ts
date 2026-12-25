import type { TenantSessionContext } from "./session";

/** Same rule as the page guard: waiters and cooks do not see customers or settings. */
export function canSeeBackOffice(ctx: Pick<TenantSessionContext, "memberRole">): boolean {
  return ctx.memberRole !== "waiter" && ctx.memberRole !== "kitchen";
}
