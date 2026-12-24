"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, Save, Search, Send } from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusPill,
  toast,
} from "@dolphin/ui";
import {
  cancelStockCountAction,
  postStockCountAction,
} from "@/actions/inventory-count-post";
import {
  saveStockCountLinesAction,
  submitStockCountReviewAction,
} from "@/actions/inventory-counts";
import { CycleCountReviewTable } from "./CycleCountReviewTable";
import {
  COUNT_STATE_LABELS,
  formatInventoryTimestamp,
  formatQty,
  getCompatibleUomsForItem,
} from "./inventory-utils";
import type { InventoryItemDto, StockCountSessionDto, UomDto } from "./types";

interface DraftCountLine {
  countedQty: string;
  countUomId: string;
}

interface CycleCountSessionPanelProps {
  session: StockCountSessionDto;
  items: InventoryItemDto[];
  uoms: UomDto[];
  timezone: string;
  canManageInventory: boolean;
  canOperateFloor: boolean;
}

function buildInitialDrafts(
  session: StockCountSessionDto,
): Record<string, DraftCountLine> {
  const next: Record<string, DraftCountLine> = {};
  for (const line of session.lines) {
    next[line.id] = {
      countedQty: line.countedQty !== null ? formatQty(line.countedQty, 4) : "",
      countUomId: line.countUomId,
    };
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
}: CycleCountSessionPanelProps) {
  const router = useRouter();
  const [lineFilter, setLineFilter] = useState("");
  const [draftLines, setDraftLines] = useState<Record<string, DraftCountLine>>(
    () => buildInitialDrafts(session),
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const itemById = useMemo(
    () => new Map(items.map((it) => [it.id, it])),
    [items],
  );

  const filteredLines = useMemo(() => {
    const needle = lineFilter.trim().toLowerCase();
    if (!needle) return session.lines;
    return session.lines.filter((line) =>
      `${line.itemName} ${line.itemSku ?? ""} ${line.zoneName}`
        .toLowerCase()
        .includes(needle),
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

  async function handleSaveProgress() {
    setBusyAction("save");
    try {
      const ok = await saveLines();
      if (ok) {
        toast.success("Avance de conteo guardado");
        router.refresh();
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSubmitReview() {
    setBusyAction("review");
    try {
      const ok = await saveLines();
      if (!ok) return;
      const res = await submitStockCountReviewAction({ sessionId: session.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Conteo enviado a revisión");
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
      toast.success(
        `Conteo aplicado: ${res.data.adjustMoveCount} ajustes registrados en inventario`,
      );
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
      toast.success("Sesión de conteo cancelada");
      setConfirmCancelOpen(false);
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  }

  const stateVariant =
    session.state === "POSTED"
      ? "available"
      : session.state === "REVIEW"
        ? "warning"
        : session.state === "CANCELLED"
          ? "danger"
          : "occupied";

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
              {session.name}
            </h2>
            {session.blindMode ? (
              <Badge variant="occupied">
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Contar sin ver la existencia esperada</span>
              </Badge>
            ) : null}
            <StatusPill variant={stateVariant}>
              {COUNT_STATE_LABELS[session.state]}
            </StatusPill>
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            {session.zoneName ?? "Todas las zonas"} · Captura{" "}
            {formatInventoryTimestamp(session.snapshotAt, timezone)} por{" "}
            {session.createdByName}
          </p>
        </div>

        <Badge variant="neutral" size="md" className="tabular-nums">
          {countedProgress.done} / {countedProgress.total} capturados
        </Badge>
      </div>

      {session.state === "COUNTING" || session.state === "DRAFT" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
              <Input
                value={lineFilter}
                onChange={(e) => setLineFilter(e.target.value)}
                placeholder="Filtrar insumos del conteo..."
                aria-label="Filtrar insumos del conteo"
                className="pl-10"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {canManageInventory ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmCancelOpen(true)}
                  disabled={busyAction !== null}
                >
                  Cancelar
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="glass"
                loading={busyAction === "save"}
                disabled={!canOperateFloor || busyAction !== null}
                onClick={handleSaveProgress}
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Guardar avance</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                loading={busyAction === "review"}
                disabled={!canOperateFloor || busyAction !== null}
                onClick={handleSubmitReview}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Enviar a revisión</span>
              </Button>
            </div>
          </div>

          <div className="flex max-h-[540px] flex-col gap-2 overflow-y-auto pr-1">
            {filteredLines.map((line) => {
              const draft = draftLines[line.id] ?? {
                countedQty: "",
                countUomId: line.countUomId,
              };
              const compatible = getCompatibleUomsForItem(
                itemById.get(line.itemId),
                uoms,
              );
              return (
                <GlassPanel
                  key={line.id}
                  plane={2}
                  radius="control"
                  className="grid items-center gap-3 p-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-5">
                    <div className="text-sm font-semibold text-[var(--ink-primary)]">
                      {line.itemName}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
                      <span>{line.zoneName}</span>
                      {!session.blindMode && line.theoreticalQty !== null ? (
                        <span className="tabular-nums">
                          · Esperado: {formatQty(line.theoreticalQty, 2)} {line.stockUomSymbol}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="sm:col-span-4">
                    <Input
                      tabularNums
                      inputMode="decimal"
                      placeholder="Cantidad contada"
                      aria-label={`Cantidad contada de ${line.itemName}`}
                      value={draft.countedQty}
                      disabled={!canOperateFloor}
                      onChange={(e) =>
                        setDraftLines((prev) => ({
                          ...prev,
                          [line.id]: { ...draft, countedQty: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Select
                      value={draft.countUomId}
                      disabled={!canOperateFloor}
                      onValueChange={(val) =>
                        setDraftLines((prev) => ({
                          ...prev,
                          [line.id]: { ...draft, countUomId: val },
                        }))
                      }
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {compatible.map((u) => (
                          <SelectItem key={u.id} value={u.id}>{u.symbol}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </GlassPanel>
              );
            })}
          </div>
        </>
      ) : (
        <CycleCountReviewTable
          session={session}
          canManageInventory={canManageInventory}
          busyAction={busyAction}
          onRequestCancel={() => setConfirmCancelOpen(true)}
          onPostAdjustments={handlePostAdjustments}
        />
      )}

      <Dialog open={confirmCancelOpen} onOpenChange={setConfirmCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar conteo físico</DialogTitle>
            <DialogDescription>
              Esta sesión quedará marcada como cancelada y no aplicará ajustes al inventario.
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
              Confirmar cancelación
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
