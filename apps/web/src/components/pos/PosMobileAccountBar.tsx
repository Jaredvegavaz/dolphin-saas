"use client";

import { useEffect, useState, type RefObject } from "react";
import { ReceiptText } from "lucide-react";
import { Button, cn, useSpatialReducedMotion } from "@dolphin/ui";
import { formatMxn, type PosOrderDetailDto } from "./types";

/** Phone and portrait-tablet shortcut to the account, which sits below the dishes. */
export function PosMobileAccountBar({
  order,
  ticketRef,
  aboveAppNav,
}: {
  order: PosOrderDetailDto;
  ticketRef: RefObject<HTMLDivElement | null>;
  aboveAppNav: boolean;
}) {
  const reducedMotion = useSpatialReducedMotion();
  const [ticketVisible, setTicketVisible] = useState(false);
  const itemCount = order.lines
    .filter((line) => !line.comboParentLineId)
    .reduce((sum, line) => sum + line.qty, 0);

  useEffect(() => {
    const ticket = ticketRef.current;
    if (!ticket) return;
    const observer = new IntersectionObserver(
      ([entry]) => setTicketVisible(entry?.isIntersecting ?? false),
      { rootMargin: "0px 0px -120px 0px" },
    );
    observer.observe(ticket);
    return () => observer.disconnect();
  }, [ticketRef]);

  if (ticketVisible) return null;

  return (
    <div
      className={cn(
        "fixed inset-x-3 z-30 lg:hidden",
        aboveAppNav
          ? "bottom-[calc(5.75rem+env(safe-area-inset-bottom))]"
          : "bottom-[calc(0.75rem+env(safe-area-inset-bottom))]",
      )}
    >
      <Button
        type="button"
        variant="primary"
        size="lg"
        className="w-full justify-between shadow-[var(--elevation-3)]"
        onClick={() =>
          ticketRef.current?.scrollIntoView({
            behavior: reducedMotion ? "auto" : "smooth",
            block: "start",
          })
        }
      >
        <span className="inline-flex items-center gap-2">
          <ReceiptText className="h-5 w-5" aria-hidden="true" />
          Ver cuenta ({itemCount})
        </span>
        <span className="tabular-nums">
          {formatMxn(Math.max(0, order.totalCents - order.tipCents))}
        </span>
      </Button>
    </div>
  );
}
