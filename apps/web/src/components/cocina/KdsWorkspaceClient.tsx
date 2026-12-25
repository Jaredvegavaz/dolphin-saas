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
import {
  applyOptimisticQueueToTickets,
  toDomainKdsOrder,
} from "./kds-domain-adapter";
import { KdsCookPicker, useCookQuestion } from "./KdsCookPicker";
import { KdsBanners } from "./KdsBanners";
import { KdsHudBar } from "./KdsHudBar";
import {
  KdsHistoryModal,
  KdsPinSwitchDialog,
  KdsShiftSummaryModal,
} from "./KdsModals";
import { KdsReadyDrawer } from "./KdsReadyDrawer";
import { KdsTicketCard } from "./KdsTicketCard";
import {
  ALL_STATIONS,
  STATION_COOKIE,
  getRecallLineIds,
  resolveStationId,
  viewTicketFromStation,
} from "./kds-station-view";
import type { KdsBoardBootstrap, KdsTicketLineDto } from "./types";
import { KdsStationChooser } from "./KdsStationChooser";
import { useKdsHistory } from "./useKdsHistory";
import { useKdsLiveSync } from "./useKdsLiveSync";

export function KdsWorkspaceClient({
  initialData,
  initialStationId,
  askStation,
  canOpenMenu,
}: {
  initialData: KdsBoardBootstrap;
  initialStationId: string;
  /** The cook who signed in has no kitchen assigned today and has to pick one. */
  askStation: boolean;
  canOpenMenu: boolean;
}) {
  const [requestedStationId, setRequestedStationId] = useState(initialStationId);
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
  } = useKdsLiveSync(initialData, requestedStationId);

  // A kitchen can be turned off while its screen is open; the screen then shows all of them.
  const selectedStationId = resolveStationId(requestedStationId, board.stations);
  const { historyOpen, setHistoryOpen, historyLoading, historyEvents, handleOpenHistory } =
    useKdsHistory();
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [choosingStation, setChoosingStation] = useState(askStation);

  const mergedTickets = useMemo(
    () => applyOptimisticQueueToTickets(board.tickets, queuedMutations),
    [board.tickets, queuedMutations],
  );

  const viewsById = useMemo(
    () =>
      new Map(
        mergedTickets.map((ticket) => [
          ticket.id,
          viewTicketFromStation(ticket, selectedStationId, board.stations),
        ]),
      ),
    [mergedTickets, selectedStationId, board.stations],
  );
  const { cooking, waiting, ready } = useMemo(() => {
    const views = [...viewsById.values()];
    return {
      cooking: views.filter((view) => view.phase === "cooking"),
      waiting: views.filter((view) => view.phase === "waiting"),
      ready: views.filter((view) => view.phase === "ready"),
    };
  }, [viewsById]);

  const whatToCookNow = useMemo(
    () =>
      computeWhatToCookNow(
        cooking.map(({ ticket, lines }) => toDomainKdsOrder({ ...ticket, lines })),
        nowMs,
      ),
    [cooking, nowMs],
  );

  const orderedActiveTickets = useMemo(() => {
    const rank = new Map(
      whatToCookNow.alerts.map((alert, idx) => [alert.orderId, idx]),
    );
    return [...cooking].sort(({ ticket: a }, { ticket: b }) => {
      const ra = rank.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const rb = rank.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso);
    });
  }, [cooking, whatToCookNow.alerts]);

  const stationPillItems = useMemo<PillBarItem[]>(() => {
    const countFor = (stationId: string) =>
      mergedTickets.filter(
        (ticket) => viewTicketFromStation(ticket, stationId, board.stations).phase === "cooking",
      ).length;
    return [
      { id: ALL_STATIONS, label: "Todas", count: countFor(ALL_STATIONS) },
      ...board.stations.map(({ id, name }) => ({ id, label: name, count: countFor(id) })),
    ];
  }, [board.stations, mergedTickets]);

  const stationId = selectedStationId === ALL_STATIONS ? undefined : selectedStationId;
  const { question, askCook, closeQuestion } = useCookQuestion(board.stations, stationId);

  const handleSelectStation = useCallback((nextId: string) => {
    setRequestedStationId(nextId);
    document.cookie = `${STATION_COOKIE}=${encodeURIComponent(nextId)}; path=/; max-age=31536000; samesite=lax`;
    // The link that opened this screen may name another kitchen.
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const getStationLabel = useCallback(
    (line: KdsTicketLineDto) => {
      if (board.stations.length === 0) return null;
      if (line.stationId === null) return "Sin cocina asignada";
      if (stationId || board.stations.length === 1) return null;
      return board.stations.find((station) => station.id === line.stationId)?.name ?? null;
    },
    [board.stations, stationId],
  );

  const recallOrder = (orderId: string, successMessage: string) => {
    const view = viewsById.get(orderId);
    const scope = { orderId, stationId, lineIds: view && getRecallLineIds(view, selectedStationId) };
    void queueOrRun(
      orderId,
      "kds_recall",
      scope,
      () => kdsRecallOrderAction(scope),
      successMessage,
    );
  };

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
          stationId,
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
    [stationId, isOnline, setPendingActionKey],
  );

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1680px] flex-col gap-4 px-4 py-4">
      <KdsHudBar
        canOpenMenu={canOpenMenu}
        locationName={board.locationName}
        operator={board.operator}
        stations={stationPillItems}
        selectedStationId={selectedStationId}
        onSelectStation={handleSelectStation}
        metrics={{
          inPrepCount: cooking.filter(({ ticket }) => ticket.kdsStatus === "IN_PREP").length,
          readyWaitingCount: ready.length,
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
            description="No hay pedidos pendientes o en preparación en esta estación."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {orderedActiveTickets.map((view) => (
              <KdsTicketCard
                key={view.ticket.id}
                view={view}
                getStationLabel={getStationLabel}
                nowMs={nowMs}
                isTopPriority={whatToCookNow.priorityOrderId === view.ticket.id}
                pendingActionKey={pendingActionKey}
                onStartPrep={(orderId) => {
                  const scope = { orderId, stationId, lineIds: view.lines.map((l) => l.id) };
                  void queueOrRun(orderId, "kds_start_prep", scope, () =>
                    kdsStartPrepAction(scope),
                  );
                }}
                onUpdateItemProgress={(orderId, orderLineId, nextCompletedQty) => {
                  const finished = view.lines.filter(
                    (line) => line.id === orderLineId && nextCompletedQty > line.completedQty,
                  );
                  askCook(finished, (cookId) => {
                    const scope = { orderId, stationId, cookId };
                    void queueOrRun(
                      orderId,
                      "kds_update_item_units",
                      { ...scope, itemId: orderLineId, completedQuantity: nextCompletedQty },
                      () =>
                        kdsUpdateItemProgressAction({
                          ...scope,
                          orderLineId,
                          targetCompletedQty: nextCompletedQty,
                        }),
                    );
                  });
                }}
                onAckAllergy={(orderId) =>
                  void queueOrRun(
                    orderId,
                    "kds_ack_allergy",
                    { orderId },
                    () => kdsAckAllergyAction({ orderId }),
                    "Alergia médica confirmada",
                  )
                }
                onBumpReady={(orderId) => {
                  const targets = view.lines.filter((l) => view.targetLineIds.includes(l.id));
                  askCook(targets, (cookId) => {
                    const scope = { orderId, stationId, cookId, lineIds: view.targetLineIds };
                    void queueOrRun(
                      orderId,
                      "kds_bump_ready",
                      scope,
                      () => kdsBumpReadyAction(scope),
                      stationId && view.waitingFor.length > 0
                        ? `Tu parte está lista. Falta: ${view.waitingFor.join(", ")}`
                        : "Pedido marcado como listo",
                    );
                  });
                }}
                onPingWaiter={(orderId) => void handlePingWaiter(orderId)}
                onRecallOrder={(orderId) => recallOrder(orderId, "Pedido recuperado")}
              />
            ))}
          </div>
        )}
      </main>

      <KdsReadyDrawer
        readyTickets={ready}
        waitingTickets={waiting}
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
                stationId,
              }),
            "Pedido marcado como entregado",
          )
        }
        onRecallOrder={(orderId) => recallOrder(orderId, "Pedido devuelto a preparación")}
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
          recallOrder(orderId, "Pedido devuelto a preparación");
        }}
      />

      <KdsPinSwitchDialog
        open={pinDialogOpen}
        onOpenChange={setPinDialogOpen}
        locationId={board.locationId}
        locationName={board.locationName}
        activeOperator={board.operator}
        onSwitched={({ stationId: assignedId, mustChoose }) => {
          if (assignedId) handleSelectStation(assignedId);
          setChoosingStation(mustChoose);
        }}
      />

      <KdsCookPicker question={question} crew={board.crew} onClose={closeQuestion} />

      <KdsStationChooser
        open={choosingStation && board.stations.length > 1}
        stations={board.stations}
        onChoose={(nextId) => {
          handleSelectStation(nextId);
          setChoosingStation(false);
        }}
      />
    </div>
  );
}
