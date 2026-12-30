"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Button, GlassPanel, toast } from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";
import {
  fetchWaiterOrderDetailAction,
  fetchWaiterSnapshotAction,
} from "@/actions/waiter-queries";
import { submitWaiterRoundAction } from "@/actions/waiter-round-actions";
import type {
  WaiterBootstrapDto,
  WaiterSnapshotDto,
  WaiterTableDto,
} from "@/components/meseros/types";
import type { PosOrderDetailDto } from "@/components/pos/types";
import { POS_ROLE_LABELS } from "@/lib/i18n";
import {
  createWaiterOfflineQueue,
  getPendingOfflineLinesForOrder,
  type SubmitWaiterRoundInput,
  type WaiterOfflineRoundLineSummary,
} from "@/schemas/waiter";
import { useOfflineShell } from "@/lib/offline/use-offline-shell";
import { classifyFailure } from "@/lib/action-failure";
import { useReadyAlerts } from "@/lib/ready-alerts/use-ready-alerts";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { KitchenMessagesTab } from "./KitchenMessagesTab";
import { KitchenReadyBanner } from "./KitchenReadyBanner";
import { OpenTableSheet } from "./OpenTableSheet";
import { ReadyAlertsCard } from "./ReadyAlerts";
import { TableOrderWorkspace } from "./TableOrderWorkspace";
import { TablesRadar } from "./TablesRadar";
import { ConnectionNotice, WaiterTabBar, type WaiterTab } from "./WaiterChrome";
import { WaiterMoreTab } from "./WaiterMoreTab";
import { WaiterOperatorModal } from "./WaiterOperatorModal";

function subscribeOnlineStatus(callback: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator !== "undefined" ? navigator.onLine : true;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

export interface WaiterWorkspaceClientProps {
  initialBootstrap: WaiterBootstrapDto;
  initialTableId?: string;
  canOpenMenu: boolean;
  initialTab: WaiterTab;
  /** Null when the restaurant does not ring phones. */
  alertPublicKey: string | null;
}

export function WaiterWorkspaceClient({
  initialBootstrap,
  canOpenMenu,
  initialTab,
  alertPublicKey,
}: WaiterWorkspaceClientProps) {
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );

  const [snapshot, setSnapshot] = useState<WaiterSnapshotDto>(() => ({
    floors: initialBootstrap.floors,
    tables: initialBootstrap.tables,
    readyOrders: initialBootstrap.readyOrders,
    kitchenMessages: initialBootstrap.kitchenMessages,
    operator: initialBootstrap.operator,
    userName: initialBootstrap.userName,
    permissions: initialBootstrap.permissions,
    serverTimeIso: initialBootstrap.serverTimeIso,
  }));
  const [activeOrder, setActiveOrder] = useState<PosOrderDetailDto | null>(
    initialBootstrap.activeOrder,
  );
  const [activeTab, setActiveTab] = useState<WaiterTab>(initialTab);
  const [openingTable, setOpeningTable] = useState<WaiterTableDto | null>(null);
  const [loadingTableId, setLoadingTableId] = useState<string | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [pendingQueueCount, setPendingQueueCount] = useState(0);
  const [nowMs, setNowMs] = useState(
    () => Date.parse(initialBootstrap.serverTimeIso) || Date.now(),
  );

  const refreshSnapshot = useCallback(async () => {
    // Only reads again. Without internet this screen already says so and keeps what it has.
    const res = await fetchWaiterSnapshotAction().catch((error: unknown) => {
      if (classifyFailure(error) === "new-version") throw error;
      return null;
    });
    if (res?.ok) {
      setSnapshot(res.data);
      setNowMs(Date.parse(res.data.serverTimeIso) || Date.now());
    }
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    const queue = createWaiterOfflineQueue();
    const pending = queue.load();
    setPendingQueueCount(pending.length);
    if (pending.length === 0 || (typeof navigator !== "undefined" && !navigator.onLine)) {
      return;
    }

    setSyncingOffline(true);
    try {
      const drainRes = await queue.drain(async (mut) => {
        try {
          const res = await submitWaiterRoundAction(mut.payload.input);
          if (res.ok) {
            if (activeOrder && activeOrder.id === res.data.order.id) {
              setActiveOrder(res.data.order);
            }
            return { status: 200 };
          }
          if (res.error.includes("agotado") || res.error.includes("no encontrada")) {
            return { status: 409, errorMessage: res.error };
          }
          return { status: 500, errorMessage: res.error };
        } catch {
          return { status: 0 };
        }
      });

      setPendingQueueCount(drainRes.remainingCount);
      if (drainRes.syncedCount > 0) {
        toast.success(
          drainRes.syncedCount === 1
            ? "Se envió a cocina la ronda que guardaste sin conexión"
            : `Se enviaron a cocina ${drainRes.syncedCount} rondas que guardaste sin conexión`,
        );
        await refreshSnapshot();
      }
      if (drainRes.conflicts.length > 0) {
        toast.error(drainRes.conflicts[0]?.message ?? "No pudimos enviar una ronda guardada sin conexión");
      }
    } finally {
      setSyncingOffline(false);
    }
  }, [activeOrder, refreshSnapshot]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const initTimer = window.setTimeout(() => {
      setPendingQueueCount(createWaiterOfflineQueue().load().length);
    }, 0);

    const handleOnline = () => {
      void syncOfflineQueue();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncOfflineQueue();
      }
    };

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);

    const clockTimer = window.setInterval(() => setNowMs(Date.now()), 15000);

    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(clockTimer);
    };
  }, [syncOfflineQueue]);

  useOfflineShell("/meseros");
  useLiveRefresh("orders", refreshSnapshot);

  const openReady = useCallback(() => setActiveTab("ready"), []);
  const alerts = useReadyAlerts({
    publicKey: snapshot.permissions.canTakeOrders ? alertPublicKey : null,
    personKey: snapshot.operator?.employeeId ?? snapshot.userName,
    readyOrderIds: snapshot.readyOrders.map((order) => order.id),
    onOpenReady: openReady,
  });

  async function handleSelectTable(table: WaiterTableDto) {
    if (table.status === "FREE" || !table.activeOrderId) {
      setOpeningTable(table);
      return;
    }

    setLoadingTableId(table.id);
    try {
      const res = await fetchWaiterOrderDetailAction(table.activeOrderId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setActiveOrder(res.data.order);
    } finally {
      setLoadingTableId(null);
    }
  }

  async function handleSubmitRound(
    input: SubmitWaiterRoundInput,
    summaries: WaiterOfflineRoundLineSummary[],
  ): Promise<boolean> {
    const queue = createWaiterOfflineQueue();
    const enqueueOffline = () => {
      queue.enqueue({
        entityId: input.orderId,
        action: "SUBMIT_WAITER_ROUND",
        idempotencyKey: input.clientRoundUuid,
        payload: {
          input,
          tableName: activeOrder?.tableName ?? "Mesa",
          lineSummaries: summaries,
          createdAtIso: new Date().toISOString(),
        },
      });
      setPendingQueueCount(queue.load().length);
      toast.info("Sin conexión: ronda guardada localmente para enviar al reconectar");
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueOffline();
      return true;
    }

    try {
      const res = await submitWaiterRoundAction(input);
      if (!res.ok) {
        toast.error(res.error);
        return false;
      }
      setActiveOrder(res.data.order);
      toast.success(
        res.data.alreadySynced
          ? "Ronda ya sincronizada en cocina"
          : "Ronda enviada a cocina",
      );
      await refreshSnapshot();
      return true;
    } catch {
      enqueueOffline();
      return true;
    }
  }

  const activeMessagesCount = snapshot.kitchenMessages.filter(
    (m) => m.status === "ACTIVE",
  ).length;
  const pendingOfflineLines = activeOrder
    ? getPendingOfflineLinesForOrder(createWaiterOfflineQueue().load(), activeOrder.id)
    : [];

  const personName = snapshot.operator?.fullName ?? snapshot.userName;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-[calc(1.25rem+env(safe-area-inset-top))] sm:px-6">
      <ConnectionNotice
        isOnline={isOnline}
        syncing={syncingOffline}
        pendingCount={pendingQueueCount}
        onSync={() => void syncOfflineQueue()}
      />

      {!snapshot.permissions.canTakeOrders ? (
        <GlassPanel
          plane={2}
          radius="sheet"
          className="flex flex-col items-center gap-4 p-6 text-center"
        >
          <h1 className="text-lg font-semibold text-[var(--ink-primary)]">
            {esMxMessages.waiter.roleRestriction.title}
          </h1>
          <p className="max-w-md text-sm text-[var(--ink-secondary)]">
            {esMxMessages.waiter.roleRestriction.description}
          </p>
          <Button type="button" variant="primary" size="lg" onClick={() => setPinModalOpen(true)}>
            {esMxMessages.waiter.roleRestriction.switchUser}
          </Button>
        </GlassPanel>
      ) : activeOrder ? (
        <TableOrderWorkspace
          order={activeOrder}
          categories={initialBootstrap.categories}
          items={initialBootstrap.items}
          permissions={snapshot.permissions}
          isOnline={isOnline}
          pendingOfflineLines={pendingOfflineLines}
          onBack={() => {
            setActiveOrder(null);
            void refreshSnapshot();
          }}
          onOrderUpdated={(updated) => {
            setActiveOrder(updated);
            void refreshSnapshot();
          }}
          onOrderVoided={async () => {
            setActiveOrder(null);
            await refreshSnapshot();
          }}
          onSubmitRound={handleSubmitRound}
        />
      ) : (
        <main className="flex flex-col gap-4">
          {activeTab === "tables" ? <ReadyAlertsCard alerts={alerts} /> : null}
          {activeTab === "tables" ? (
            <TablesRadar
              floors={snapshot.floors}
              tables={snapshot.tables}
              readyOrders={snapshot.readyOrders}
              nowMs={nowMs}
              openingTableId={loadingTableId}
              personName={personName}
              onSelectTable={handleSelectTable}
              onJumpToReady={openReady}
            />
          ) : null}

          {activeTab === "ready" ? (
            <KitchenReadyBanner
              readyOrders={snapshot.readyOrders}
              nowMs={nowMs}
              onOrderClaimed={refreshSnapshot}
            />
          ) : null}

          {activeTab === "messages" ? (
            <KitchenMessagesTab
              tables={snapshot.tables}
              messages={snapshot.kitchenMessages}
              nowMs={nowMs}
              onMessageSent={refreshSnapshot}
            />
          ) : null}

          {activeTab === "more" ? (
            <WaiterMoreTab
              personName={personName}
              personRole={snapshot.operator ? POS_ROLE_LABELS[snapshot.operator.posRole] : null}
              locationName={initialBootstrap.locationName}
              canOpenMenu={canOpenMenu}
              alerts={alerts}
              onChangePerson={() => setPinModalOpen(true)}
            />
          ) : null}
        </main>
      )}

      {snapshot.permissions.canTakeOrders && !activeOrder ? (
        <WaiterTabBar
          activeTab={activeTab}
          readyCount={snapshot.readyOrders.length}
          messagesCount={activeMessagesCount}
          onTabChange={setActiveTab}
        />
      ) : null}

      <OpenTableSheet
        table={openingTable}
        onClose={() => setOpeningTable(null)}
        onTableOpened={(order) => {
          setOpeningTable(null);
          setActiveOrder(order);
          void refreshSnapshot();
        }}
      />

      <WaiterOperatorModal
        open={pinModalOpen}
        onOpenChange={setPinModalOpen}
        locationId={initialBootstrap.locationId}
        locationName={initialBootstrap.locationName}
        activeOperator={snapshot.operator}
        onSwitched={refreshSnapshot}
      />
    </div>
  );
}
