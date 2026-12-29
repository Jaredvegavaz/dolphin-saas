"use client";

import { useState } from "react";
import { Flame } from "lucide-react";
import { Button, toast } from "@dolphin/ui";
import { fireCourseAction } from "@/actions/pos-courses";
import { updateOrderLineAction } from "@/actions/pos-order-items";
import { PosTicketLine } from "./PosTicketLine";
import {
  type PosOrderCourseDto,
  type PosOrderDetailDto,
  type PosOrderLineDto,
} from "./types";

export function PosTicketLines({
  order,
  allergensByItem,
  onOrderUpdated,
  onVoid,
  onDiscount,
}: {
  order: PosOrderDetailDto;
  allergensByItem: ReadonlyMap<string, readonly string[]>;
  onOrderUpdated: (nextOrder: PosOrderDetailDto) => void;
  /** Taking off what the kitchen already has is never done silently. */
  onVoid: (line: PosOrderLineDto, keepQty: number) => void;
  onDiscount: (line: PosOrderLineDto) => void;
}) {
  const [openLineId, setOpenLineId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visibleLines = order.lines.filter(
    (l) => !l.comboParentLineId && (l.qty > 0 || Math.abs(l.unsentDeltaQty) >= 0.0001),
  );
  const childrenByParent = new Map<string, PosOrderLineDto[]>();
  for (const l of order.lines) {
    if (l.comboParentLineId) {
      const list = childrenByParent.get(l.comboParentLineId) ?? [];
      list.push(l);
      childrenByParent.set(l.comboParentLineId, list);
    }
  }

  async function handleQtyChange(line: PosOrderLineDto, nextQty: number) {
    if (nextQty < line.sentQty - 0.0001) {
      onVoid(line, nextQty);
      return;
    }
    setBusyId(line.id);
    try {
      const res = await updateOrderLineAction({
        orderId: order.id,
        lineId: line.id,
        qty: nextQty,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onOrderUpdated(res.data.order);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveNote(lineId: string, note: string) {
    setBusyId(lineId);
    try {
      const res = await updateOrderLineAction({
        orderId: order.id,
        lineId,
        kitchenNote: note.trim() || null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onOrderUpdated(res.data.order);
      setOpenLineId(null);
    } finally {
      setBusyId(null);
    }
  }

  async function handleFireCourse(course: PosOrderCourseDto) {
    setBusyId(course.id);
    try {
      const res = await fireCourseAction({
        orderId: order.id,
        courseId: course.id,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Tiempo "${course.name}" marchado a cocina`);
      onOrderUpdated(res.data.order);
    } finally {
      setBusyId(null);
    }
  }

  function renderLine(line: PosOrderLineDto) {
    return (
      <PosTicketLine
        key={line.id}
        line={line}
        comboChildren={childrenByParent.get(line.id) ?? []}
        allergens={allergensByItem.get(line.menuItemId) ?? []}
        busy={busyId === line.id}
        open={openLineId === line.id}
        onToggle={() => setOpenLineId(openLineId === line.id ? null : line.id)}
        onQtyChange={(qty) => void handleQtyChange(line, qty)}
        onSaveNote={(note) => void handleSaveNote(line.id, note)}
        onDiscount={() => onDiscount(line)}
        onRemove={() => void handleQtyChange(line, 0)}
      />
    );
  }

  if (visibleLines.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-[var(--ink-muted)]">
        Toca los platillos que pidan.
      </p>
    );
  }

  const courseGroups = order.courses.map((course) => ({
    course,
    lines: visibleLines.filter((l) => l.orderCourseId === course.id),
  }));
  // With a single course there is nothing to hold back or to name.
  const usesCourses = courseGroups.filter(({ lines }) => lines.length > 0).length > 1;
  if (!usesCourses) return <ul className="shrink-0">{visibleLines.map(renderLine)}</ul>;

  const unassignedLines = visibleLines.filter(
    (l) => !l.orderCourseId || !order.courses.some((c) => c.id === l.orderCourseId),
  );

  return (
    <div className="flex shrink-0 flex-col gap-3">
      {courseGroups.map(({ course, lines }) =>
        lines.length > 0 ? (
          <section key={course.id} aria-label={course.name}>
            <div className="flex min-h-11 items-center justify-between gap-2 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-semibold text-[var(--ink-muted)]">{course.name}</h3>
              {course.fired ? (
                <span className="text-sm text-[var(--status-available)]">En cocina</span>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  loading={busyId === course.id}
                  onClick={() => handleFireCourse(course)}
                  className="px-3"
                >
                  <Flame className="h-4 w-4" aria-hidden="true" />
                  Marchar
                </Button>
              )}
            </div>
            <ul>{lines.map(renderLine)}</ul>
          </section>
        ) : null,
      )}

      {unassignedLines.length > 0 ? (
        <ul>{unassignedLines.map(renderLine)}</ul>
      ) : null}
    </div>
  );
}
