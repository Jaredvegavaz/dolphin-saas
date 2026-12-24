"use client";

import { useCallback, useMemo, useState } from "react";
import { ChefHat } from "lucide-react";
import { computeWhatToCookNow } from "@dolphin/domain";
import { EmptyState, toast, type PillBarItem } from "@dolphin/ui";
import {
  kdsAckAllergyAction,
  kdsBumpReadyAction,
  kdsStartPrepAction,
  kdsUpdateItemProgressAction,
} from "@/actions/kds";
import {
  kdsDismissMessageAction,
  kdsMarkDeliveredAction,
  kdsPingWaiterAction,
  kdsRecallOrderAction,
} from "@/actions/kds-dispatch";
import { getKdsHistoryAction } from "@/actions/kds-feed";
import {
  applyOptimisticQueueToTickets,
  ticketMatchesStation,
  toDomainKdsOrder,
} from "./kds-domain-adapter";
import { KdsBanners } from "./KdsBanners";
import { KdsHudBar } from "./KdsHudBar";
import {
  KdsHistoryModal,
  KdsPinSwitchDialog,
  KdsShiftSummaryModal,
} from "./KdsModals";
import { KdsReadyDrawer } from "./KdsReadyDrawer";
import { KdsTicketCard } from "./KdsTicketCard";
import type { KdsBoardBootstrap, KdsHistoryEventDto } from "./types";
import { useKdsLiveSync } from "./useKdsLiveSync";

export function KdsWorkspaceClient({
  initialData,
  canOpenMenu,
}: {
  initialData: KdsBoardBootstrap;
  canOpenMenu: boolean;
}) {
  const {
    board,
    setBoard,
    nowMs,
    pendingActionKey,
    setPendingActionKey,
    isOnline,
    isSyncing,
    queuedMutations,
    ttsEnabled,
    setTtsEnabled,
    soundEnabled,
    setSoundEnabled,
    wakeLockStatus,
    toggleWakeLock,
    drainOfflineQueue,
    queueOrRun,
  } = useKdsLiveSync(initialData);

  const [selectedStationId, setSelectedStationId] = useState<string>("ALL");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyEvents, setHistoryEvents] = useState<KdsHistoryEventDto[]>([]);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);

  const mergedTickets = useMemo(
    () => applyOptimisticQueueToTickets(board.tickets, queuedMutations),
    [board.tickets, queuedMutations],
  );

  const stationTickets = useMemo(
    () =>
      mergedTickets.filter(
        (t) =>
          t.kdsStatus !== "DELIVERED" &&
          ticketMatchesStation(t, selectedStationId, board.stations),
      ),
    [mergedTickets, selectedStationId, board.stations],
  );

  const activeQueueTickets = useMemo(
    () =>
      stationTickets.filter(
        (t) => t.kdsStatus === "PENDING" || t.kdsStatus === "IN_PREP",
      ),
    [stationTickets],
  );

  const readyWaitingTickets = useMemo(
    () => stationTickets.filter((t) => t.kdsStatus === "READY"),
    [stationTickets],
  );

  const whatToCookNow = useMemo(
    () =>
      computeWhatToCookNow(activeQueueTickets.map(toDomainKdsOrder), nowMs),
    [activeQueueTickets, nowMs],
  );

  const alertsByOrderId = useMemo(
    () => new Map(whatToCookNow.alerts.map((a) => [a.orderId, a])),
    [whatToCookNow.alerts],
  );

  const orderedActiveTickets = useMemo(() => {
    const rank = new Map(
      whatToCookNow.alerts.map((alert, idx) => [alert.orderId, idx]),
    );
    return [...activeQueueTickets].sort((a, b) => {
      const ra = rank.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const rb = rank.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso);
    });
  }, [activeQueueTickets, whatToCookNow.alerts]);

  const stationPillItems = useMemo<PillBarItem[]>(() => {
    const openCountAll = mergedTickets.filter(
      (t) => t.kdsStatus === "PENDING" || t.kdsStatus === "IN_PREP",
    ).length;

    const items: PillBarItem[] = [
      { id: "ALL", label: "Todas", count: openCountAll },
    ];
    for (const station of board.stations) {
      const count = mergedTickets.filter(
        (t) =>
          (t.kdsStatus === "PENDING" || t.kdsStatus === "IN_PREP") &&
          ticketMatchesStation(t, station.id, board.stations),
      ).length;
      items.push({ id: station.id, label: station.name, count });
    }
    return items;
  }, [board.stations, mergedTickets]);

  const activeStationName = useMemo(
    () =>
      board.stations.find((s) => s.id === selectedStationId)?.name ?? undefined,
    [board.stations, selectedStationId],
  );

  const handleOpenHistory = useCallback(async () => {
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const res = await getKdsHistoryAction({ hoursBack: 24, limit: 100 });
      if (res.ok) {
        setHistoryEvents(res.data.events);
      } else {
        toast.error(res.error);
      }
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const handleDismissMessage = useCallback(
    async (messageId: string) => {
      const res = await kdsDismissMessageAction({ messageId });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setBoard((prev) => ({
        ...prev,
        messages: prev.messages.filter((m) => m.id !== messageId),
      }));
    },
    [setBoard],
  );

  const handlePingWaiter = useCallback(
    async (orderId: string) => {
      if (!isOnline) {
        toast.warning("Se requiere conexión para llamar al mesero");
        return;
      }
      setPendingActionKey(orderId);
      try {
        const res = await kdsPingWaiterAction({
          orderId,
          stationName: activeStationName,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success("Aviso enviado al mesero");
      } finally {
        setPendingActionKey(null);
      }
    },
    [activeStationName, isOnline, setPendingActionKey],
  );

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1680px] flex-col gap-4 px-4 py-4">
      <KdsHudBar
        canOpenMenu={canOpenMenu}
        locationName={board.locationName}
        operator={board.operator}
        stations={stationPillItems}
        selectedStationId={selectedStationId}
        onSelectStation={setSelectedStationId}
        metrics={{
          activeCount: activeQueueTickets.length,
          inPrepCount: activeQueueTickets.filter(
            (t) => t.kdsStatus === "IN_PREP",
          ).length,
          readyWaitingCount: readyWaitingTickets.length,
          averagePrepMinutes: board.shiftSummary.averagePrepMinutes,
        }}
        wakeLockStatus={wakeLockStatus}
        onToggleWakeLock={() => void toggleWakeLock()}
        ttsEnabled={ttsEnabled}
        onToggleTts={() => setTtsEnabled((prev) => !prev)}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((prev) => !prev)}
        isOnline={isOnline}
        queuedCount={queuedMutations.length}
        isSyncing={isSyncing}
        onRetrySync={() => void drainOfflineQueue()}
        onOpenPinSwitch={() => setPinDialogOpen(true)}
        onOpenShiftSummary={() => setSummaryOpen(true)}
        onOpenHistory={() => void handleOpenHistory()}
      />

      <KdsBanners
        messages={board.messages}
        whatToCookNow={whatToCookNow}
        onDismissMessage={(messageId) => void handleDismissMessage(messageId)}
      />

      <main className="flex-1">
        {orderedActiveTickets.length === 0 ? (
          <EmptyState
            icon={<ChefHat className="h-7 w-7" aria-hidden="true" />}
            title="Cocina al corriente"
            description="No hay comandas pendientes o en preparación en esta estación."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {orderedActiveTickets.map((ticket) => (
              <KdsTicketCard
                key={ticket.id}
                ticket={ticket}
                nowMs={nowMs}
                isTopPriority={whatToCookNow.priorityOrderId === ticket.id}
                priorityAlert={alertsByOrderId.get(ticket.id)}
                pendingActionKey={pendingActionKey}
                onStartPrep={(orderId) =>
                  void queueOrRun(orderId, "kds_start_prep", { orderId }, () =>
                    kdsStartPrepAction({
                      orderId,
                      stationName: activeStationName,
                    }),
                  )
                }
                onUpdateItemProgress={(orderId, orderLineId, nextCompletedQty) =>
                  void queueOrRun(
                    orderId,
                    "kds_update_item_units",
                    {
                      orderId,
                      itemId: orderLineId,
                      completedQuantity: nextCompletedQty,
                    },
                    () =>
                      kdsUpdateItemProgressAction({
                        orderId,
                        orderLineId,
                        targetCompletedQty: nextCompletedQty,
                        stationName: activeStationName,
                      }),
                  )
                }
                onAckAllergy={(orderId) =>
                  void queueOrRun(
                    orderId,
                    "kds_ack_allergy",
                    { orderId },
                    () => kdsAckAllergyAction({ orderId }),
                    "Alergia médica confirmada",
                  )
                }
                onBumpReady={(orderId) =>
                  void queueOrRun(
                    orderId,
                    "kds_bump_ready",
                    { orderId },
                    () =>
                      kdsBumpReadyAction({
                        orderId,
                        stationName: activeStationName,
                      }),
                    "Pedido marcado como listo",
                  )
                }
                onPingWaiter={(orderId) => void handlePingWaiter(orderId)}
                onRecallOrder={(orderId) =>
                  void queueOrRun(
                    orderId,
                    "kds_recall",
                    { orderId },
                    () => kdsRecallOrderAction({ orderId }),
                    "Comanda recuperada",
                  )
                }
              />
            ))}
          </div>
        )}
      </main>

      <KdsReadyDrawer
        readyTickets={readyWaitingTickets}
        nowMs={nowMs}
        pendingOrderId={pendingActionKey}
        onMarkDelivered={(orderId) =>
          void queueOrRun(
            orderId,
            "kds_mark_picked_up",
            { orderId },
            () =>
              kdsMarkDeliveredAction({
                orderId,
                stationName: activeStationName,
              }),
            "Pedido marcado como entregado",
          )
        }
        onRecallOrder={(orderId) =>
          void queueOrRun(
            orderId,
            "kds_recall",
            { orderId },
            () => kdsRecallOrderAction({ orderId }),
            "Comanda devuelta a preparación",
          )
        }
        onPingWaiter={(orderId) => void handlePingWaiter(orderId)}
      />

      <KdsShiftSummaryModal
        open={summaryOpen}
        onOpenChange={setSummaryOpen}
        summary={board.shiftSummary}
        locationName={board.locationName}
      />

      <KdsHistoryModal
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        events={historyEvents}
        loading={historyLoading}
        timezone={board.timezone}
        onRefresh={() => void handleOpenHistory()}
        onRecallOrder={(orderId) => {
          setHistoryOpen(false);
          void queueOrRun(
            orderId,
            "kds_recall",
            { orderId },
            () => kdsRecallOrderAction({ orderId }),
            "Comanda devuelta a preparación",
          );
        }}
      />

      <KdsPinSwitchDialog
        open={pinDialogOpen}
        onOpenChange={setPinDialogOpen}
        locationId={board.locationId}
        locationName={board.locationName}
        activeOperator={board.operator}
      />
    </div>
  );
}
