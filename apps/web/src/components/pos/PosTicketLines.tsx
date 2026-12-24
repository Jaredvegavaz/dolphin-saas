"use client";

import { useState } from "react";
import { Check, Flame, MessageSquare, Pencil } from "lucide-react";
import {
  Badge,
  Button,
  Input,
  QuantityStepper,
  toast,
} from "@dolphin/ui";
import { fireCourseAction } from "@/actions/pos-courses";
import { updateOrderLineAction } from "@/actions/pos-order-items";
import {
  formatMxn,
  type PosOrderCourseDto,
  type PosOrderDetailDto,
  type PosOrderLineDto,
  type PosPermissionsDto,
} from "./types";

export function PosTicketLines({
  order,
  permissions,
  onOrderUpdated,
}: {
  order: PosOrderDetailDto;
  permissions: PosPermissionsDto;
  onOrderUpdated: (nextOrder: PosOrderDetailDto) => void;
}) {
  const [editingNoteLineId, setEditingNoteLineId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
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
    if (nextQty < line.sentQty - 0.0001 && !permissions.canVoidOrDiscount) {
      toast.error("Requiere PIN de cajero o gerente para cancelar ítems ya enviados");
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

  async function handleSaveNote(lineId: string) {
    setBusyId(lineId);
    try {
      const res = await updateOrderLineAction({
        orderId: order.id,
        lineId,
        kitchenNote: noteDraft.trim() || null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onOrderUpdated(res.data.order);
      setEditingNoteLineId(null);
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
    const comboChildren = childrenByParent.get(line.id) ?? [];
    const displayTotal =
      comboChildren.length > 0
        ? comboChildren.reduce((s, c) => s + c.subtotalInclCents, 0)
        : line.subtotalInclCents;
    const minAllowed = permissions.canVoidOrDiscount ? 0 : Math.ceil(line.sentQty);

    return (
      <div
        key={line.id}
        className="flex flex-col gap-1.5 border-b border-[var(--border-subtle)] py-2.5 last:border-b-0"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-medium text-[var(--ink-primary)]">
                {line.productNameSnapshot}
              </span>
              {line.unsentDeltaQty > 0.0001 ? (
                <Badge variant="warning">
                  {line.unsentDeltaQty < line.qty ? `${line.unsentDeltaQty} sin enviar` : "Sin enviar"}
                </Badge>
              ) : line.unsentDeltaQty < -0.0001 ? (
                <Badge variant="warning">{line.unsentDeltaQty} cancelar</Badge>
              ) : null}
              {line.discountBps > 0 ? (
                <Badge variant="neutral">-{Math.round(line.discountBps / 100)}%</Badge>
              ) : null}
            </div>

            {line.modifiers.length > 0 ? (
              <p className="text-xs text-[var(--ink-secondary)]">
                {line.modifiers.map((m) => m.name).join(", ")}
              </p>
            ) : null}

            {comboChildren.length > 0 ? (
              <p className="text-xs text-[var(--ink-secondary)]">
                {comboChildren
                  .map(({ productNameSnapshot, modifiers }) =>
                    modifiers.length > 0
                      ? `${productNameSnapshot} (${modifiers.map((m) => m.name).join(", ")})`
                      : productNameSnapshot,
                  )
                  .join(" · ")}
              </p>
            ) : null}

            {line.kitchenNote ? (
              <p className="flex items-center gap-1 text-xs text-[var(--status-warning)]">
                <MessageSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
                {line.kitchenNote}
              </p>
            ) : null}
          </div>

          <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
            {formatMxn(displayTotal)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <QuantityStepper
            size="sm"
            value={line.qty}
            min={minAllowed}
            max={999}
            disabled={busyId === line.id}
            onValueChange={(q) => handleQtyChange(line, q)}
          />

          <button
            type="button"
            aria-label={`Nota para ${line.productNameSnapshot}`}
            onClick={() => {
              if (editingNoteLineId === line.id) {
                setEditingNoteLineId(null);
              } else {
                setEditingNoteLineId(line.id);
                setNoteDraft(line.kitchenNote ?? "");
              }
            }}
            className="spatial-focus-ring inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-xs text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {editingNoteLineId === line.id ? (
          <div className="flex items-center gap-2 pt-1">
            <Input
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Nota cocina / alergia..."
              className="h-9 text-xs"
            />
            <Button
              type="button"
              size="icon"
              variant="brand"
              loading={busyId === line.id}
              onClick={() => handleSaveNote(line.id)}
              aria-label="Guardar nota"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  if (visibleLines.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <p className="text-sm font-medium text-[var(--ink-secondary)]">
          Cuenta vacía
        </p>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Toca cualquier platillo del menú para agregarlo en 1 paso.
        </p>
      </div>
    );
  }

  const courseGroups = order.courses.map((course) => ({
    course,
    lines: visibleLines.filter((l) => l.orderCourseId === course.id),
  }));
  const unassignedLines = visibleLines.filter(
    (l) => !l.orderCourseId || !order.courses.some((c) => c.id === l.orderCourseId),
  );

  return (
    <div className="flex shrink-0 flex-col gap-3">
      {courseGroups.map(({ course, lines }) =>
        lines.length > 0 ? (
          <div key={course.id} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-2.5 py-1.5">
              <span className="text-xs font-semibold text-[var(--ink-primary)]">
                {course.name}
              </span>
              {course.fired ? (
                <Badge variant="available">Marchado</Badge>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="glass"
                  loading={busyId === course.id}
                  onClick={() => handleFireCourse(course)}
                  className="px-3"
                >
                  <Flame className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  Marchar
                </Button>
              )}
            </div>
            {lines.map(renderLine)}
          </div>
        ) : null,
      )}

      {unassignedLines.length > 0 ? (
        <div className="flex flex-col gap-1">{unassignedLines.map(renderLine)}</div>
      ) : null}
    </div>
  );
}
