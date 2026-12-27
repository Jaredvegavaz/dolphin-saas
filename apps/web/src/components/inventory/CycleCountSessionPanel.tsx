"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from "@dolphin/ui";
import { FormError } from "@/components/screen/FormError";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { BackButton } from "@/components/screen/ScreenHeader";
import { formatMoment } from "@/lib/moments";
import { joinFacts } from "@/lib/text";
import { cancelStockCountAction, postStockCountAction } from "@/actions/inventory-count-post";
import {
  saveStockCountLinesAction,
  submitStockCountReviewAction,
} from "@/actions/inventory-counts";
import { CountLineRow, type DraftCountLine } from "./CountLineRow";
import { CycleCountReviewTable } from "./CycleCountReviewTable";
import { formatQty, getCompatibleUomsForItem, getSpokenUomId } from "./inventory-utils";
import type { InventoryItemDto, StockCountSessionDto, UomDto } from "./types";

interface CycleCountSessionPanelProps {
  session: StockCountSessionDto;
  items: InventoryItemDto[];
  uoms: UomDto[];
  timezone: string;
  canManageInventory: boolean;
  canOperateFloor: boolean;
  onClose: () => void;
}

function buildInitialDrafts(
  session: StockCountSessionDto,
  items: readonly InventoryItemDto[],
  uoms: readonly UomDto[],
): Record<string, DraftCountLine> {
  const next: Record<string, DraftCountLine> = {};
  for (const line of session.lines) {
    const item = items.find((candidate) => candidate.id === line.itemId);
    next[line.id] =
      line.countedQty === null
        ? { countedQty: "", countUomId: item ? getSpokenUomId(item, uoms) : line.countUomId }
        : { countedQty: formatQty(line.countedQty, 4), countUomId: line.countUomId };
  }
  return next;
}

export function CycleCountSessionPanel({
  session,
  items,
  uoms,
  timezone,
  canManageInventory,
  canOperateFloor,
  onClose,
}: CycleCountSessionPanelProps) {
  const router = useRouter();
  const [lineFilter, setLineFilter] = useState("");
  const [draftLines, setDraftLines] = useState<Record<string, DraftCountLine>>(() =>
    buildInitialDrafts(session, items, uoms),
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const itemById = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);

  const filteredLines = useMemo(() => {
    const needle = lineFilter.trim().toLowerCase();
    if (!needle) return session.lines;
    return session.lines.filter((line) =>
      `${line.itemName} ${line.itemSku ?? ""} ${line.zoneName}`.toLowerCase().includes(needle),
    );
  }, [lineFilter, session.lines]);

  const countedProgress = useMemo(() => {
    const total = session.lines.length;
    const done = session.lines.filter(
      (line) => (draftLines[line.id]?.countedQty ?? "").trim().length > 0,
    ).length;
    return { done, total };
  }, [draftLines, session.lines]);

  async function saveLines(): Promise<boolean> {
    const payload = session.lines.map((line) => {
      const draft = draftLines[line.id];
      const rawQty = draft?.countedQty.trim() ?? "";
      return {
        lineId: line.id,
        countedQty: rawQty.length > 0 ? rawQty : null,
        countUomId: draft?.countUomId ?? line.countUomId,
      };
    });

    const res = await saveStockCountLinesAction({
      sessionId: session.id,
      lines: payload,
    });
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    return true;
  }

  const isCapturing = session.state === "COUNTING" || session.state === "DRAFT";

  /** Leaving keeps what was typed, so nobody has to count twice. */
  async function handleBack() {
    const dirty = JSON.stringify(draftLines) !== JSON.stringify(buildInitialDrafts(session, items, uoms));
    if (isCapturing && canOperateFloor && dirty) {
      setBusyAction("leave");
      try {
        if (!(await saveLines())) return;
        toast.success("Guardamos lo que llevas");
        router.refresh();
      } finally {
        setBusyAction(null);
      }
    }
    onClose();
  }

  async function handleSubmitReview() {
    const missing = countedProgress.total - countedProgress.done;
    if (missing > 0) {
      setError(
        `${missing === 1 ? "Falta 1 insumo" : `Faltan ${missing} insumos`} por contar. Si no hay nada, escribe 0.`,
      );
      return;
    }
    setBusyAction("review");
    try {
      const ok = await saveLines();
      if (!ok) return;
      const res = await submitStockCountReviewAction({ sessionId: session.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePostAdjustments() {
    setBusyAction("post");
    try {
      const res = await postStockCountAction({ sessionId: session.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Inventario corregido");
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmCancel() {
    setBusyAction("cancel");
    try {
      const res = await cancelStockCountAction({ sessionId: session.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Conteo cancelado");
      setConfirmCancelOpen(false);
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  }

  // Opening it, or going from counting to the result, starts at the top.
  const topRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if ((topRef.current?.getBoundingClientRect().top ?? 0) < 0) topRef.current?.scrollIntoView();
  }, []);

  return (
    <div ref={topRef} className="flex scroll-mt-20 flex-col gap-4">
      <BackButton label="Conteos" onClick={handleBack} loading={busyAction === "leave"} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--ink-primary)]">{session.name}</h2>
          <p className="text-sm text-[var(--ink-secondary)]">
            {joinFacts([
              session.state === "CANCELLED" && "cancelado",
              `lo empezó ${session.createdByName}`,
              formatMoment(session.snapshotAt, timezone),
            ])}
          </p>
        </div>
        {isCapturing ? (
          <p className="tabular-nums text-sm font-medium text-[var(--ink-primary)]">
            Llevas {countedProgress.done} de {countedProgress.total}
          </p>
        ) : null}
      </div>

      {isCapturing ? (
        <>
          <ListToolbar
            itemCount={session.lines.length}
            search={{ value: lineFilter, label: "Buscar insumo", onChange: setLineFilter }}
          />

          <ul className="flex flex-col divide-y divide-[var(--border-subtle)]">
            {filteredLines.map((line) => (
              <CountLineRow
                key={line.id}
                line={line}
                draft={draftLines[line.id] ?? { countedQty: "", countUomId: line.countUomId }}
                uoms={getCompatibleUomsForItem(itemById.get(line.itemId), uoms)}
                showsZone={session.zoneName === null}
                blindMode={session.blindMode}
                disabled={!canOperateFloor}
                onChange={(draft) => {
                  setError(null);
                  setDraftLines((prev) => ({ ...prev, [line.id]: draft }));
                }}
              />
            ))}
          </ul>
        </>
      ) : (
        <CycleCountReviewTable
          session={session}
          canManageInventory={canManageInventory}
          busyAction={busyAction}
          onPostAdjustments={handlePostAdjustments}
        />
      )}

      <FormError message={error} />
      {isCapturing || (session.state === "REVIEW" && canManageInventory) ? (
        <div className="flex flex-col-reverse gap-4 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:items-center">
          {canManageInventory ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="self-start"
              onClick={() => setConfirmCancelOpen(true)}
              disabled={busyAction !== null}
            >
              Cancelar conteo
            </Button>
          ) : null}
          {isCapturing ? (
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              <Button
                type="button"
                variant="glass"
                loading={busyAction === "leave"}
                disabled={!canOperateFloor || busyAction !== null}
                onClick={handleBack}
              >
                Seguir después
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={busyAction === "review"}
                disabled={!canOperateFloor || busyAction !== null}
                onClick={handleSubmitReview}
              >
                Terminar
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <Dialog open={confirmCancelOpen} onOpenChange={setConfirmCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cancelar el conteo?</DialogTitle>
            <DialogDescription>
              El conteo quedará cancelado y no cambiará las existencias.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="glass"
              onClick={() => setConfirmCancelOpen(false)}
              disabled={busyAction !== null}
            >
              Volver
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={busyAction === "cancel"}
              onClick={handleConfirmCancel}
            >
              Sí, cancelar conteo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
