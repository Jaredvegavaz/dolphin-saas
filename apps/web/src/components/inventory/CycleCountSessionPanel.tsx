"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Save, Send } from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { BackButton } from "@/components/screen/ScreenHeader";
import { cancelStockCountAction, postStockCountAction } from "@/actions/inventory-count-post";
import {
  saveStockCountLinesAction,
  submitStockCountReviewAction,
} from "@/actions/inventory-counts";
import { CountLineRow, type DraftCountLine } from "./CountLineRow";
import { CycleCountReviewTable } from "./CycleCountReviewTable";
import {
  COUNT_STATE_LABELS,
  COUNT_STATE_VARIANTS,
  formatInventoryTimestamp,
  formatQty,
  getCompatibleUomsForItem,
} from "./inventory-utils";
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

function buildInitialDrafts(session: StockCountSessionDto): Record<string, DraftCountLine> {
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
  onClose,
}: CycleCountSessionPanelProps) {
  const router = useRouter();
  const [lineFilter, setLineFilter] = useState("");
  const [draftLines, setDraftLines] = useState<Record<string, DraftCountLine>>(() =>
    buildInitialDrafts(session),
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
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
    const dirty = JSON.stringify(draftLines) !== JSON.stringify(buildInitialDrafts(session));
    if (isCapturing && canOperateFloor && dirty) {
      setBusyAction("leave");
      try {
        if (!(await saveLines())) return;
        toast.success("Avance de conteo guardado");
        router.refresh();
      } finally {
        setBusyAction(null);
      }
    }
    onClose();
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
      toast.success("Conteo cancelado");
      setConfirmCancelOpen(false);
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <BackButton label="Conteos" onClick={handleBack} loading={busyAction === "leave"} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">{session.name}</h2>
            {session.blindMode ? (
              <Badge variant="occupied">
                Sin ver lo esperado
              </Badge>
            ) : null}
            <StatusPill variant={COUNT_STATE_VARIANTS[session.state]}>
              {COUNT_STATE_LABELS[session.state]}
            </StatusPill>
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            {session.zoneName ?? "Todas las zonas"} · Iniciado{" "}
            {formatInventoryTimestamp(session.snapshotAt, timezone)} por {session.createdByName}
          </p>
        </div>

        <Badge variant="neutral" size="md" className="tabular-nums">
          {countedProgress.done} de {countedProgress.total} contados
        </Badge>
      </div>

      {isCapturing ? (
        <>
          <ListToolbar
            search={{ value: lineFilter, label: "Buscar en este conteo", onChange: setLineFilter }}
          />

          <div className="flex flex-col gap-2">
            {filteredLines.map((line) => (
              <CountLineRow
                key={line.id}
                line={line}
                draft={draftLines[line.id] ?? { countedQty: "", countUomId: line.countUomId }}
                uoms={getCompatibleUomsForItem(itemById.get(line.itemId), uoms)}
                blindMode={session.blindMode}
                disabled={!canOperateFloor}
                onChange={(draft) => setDraftLines((prev) => ({ ...prev, [line.id]: draft }))}
              />
            ))}
          </div>
        </>
      ) : (
        <CycleCountReviewTable
          session={session}
          canManageInventory={canManageInventory}
          busyAction={busyAction}
          onPostAdjustments={handlePostAdjustments}
        />
      )}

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
