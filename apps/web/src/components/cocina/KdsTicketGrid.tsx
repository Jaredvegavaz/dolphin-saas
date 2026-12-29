"use client";

import { useState } from "react";
import { Button, toast } from "@dolphin/ui";
import {
  kdsAckAllergyAction,
  kdsBumpReadyAction,
  kdsStartPrepAction,
  kdsUpdateItemProgressAction,
} from "@/actions/kds";
import { kdsAssignDishAction } from "@/actions/kds-assign";
import { kdsTakeDishesAction } from "@/actions/kds-take";
import { isKitchenLineDone } from "@/lib/kitchen-lines";
import type { KitchenCrewMember } from "@/lib/kitchen-crew";
import { KdsAssignPicker } from "./KdsAssignPicker";
import type { useCookQuestion } from "./KdsCookPicker";
import { KdsTicketCard, type TakeIntent } from "./KdsTicketCard";
import { getDishHolder, getTicketTasks } from "./kds-cook";
import type { KdsStationTicket } from "./kds-station-view";
import type { KdsStationDto, KdsTicketLineDto } from "./types";
import type { useKdsLiveSync } from "./useKdsLiveSync";

export interface KdsTicketGridProps {
  /** Orders to cook, the most urgent first. */
  views: readonly KdsStationTicket[];
  stations: readonly KdsStationDto[];
  stationId: string | undefined;
  operatorId: string | null;
  isOnline: boolean;
  nowMs: number;
  priorityOrderId: string | null;
  pendingActionKey: string | null;
  queueOrRun: ReturnType<typeof useKdsLiveSync>["queueOrRun"];
  askCook: ReturnType<typeof useCookQuestion>["askCook"];
  crew: readonly KitchenCrewMember[];
  /** Pending dishes per cook, shown when a manager moves one. */
  pendingByCook: ReadonlyMap<string, number>;
  canAssignDishes: boolean;
  onNeedPin: () => void;
  onPingWaiter: (orderId: string) => void;
  onRecallOrder: (orderId: string) => void;
}

export function KdsTicketGrid({
  views,
  stations,
  stationId,
  operatorId,
  isOnline,
  nowMs,
  priorityOrderId,
  pendingActionKey,
  queueOrRun,
  askCook,
  crew,
  pendingByCook,
  canAssignDishes,
  onNeedPin,
  onPingWaiter,
  onRecallOrder,
}: KdsTicketGridProps) {
  const holderOf = (line: KdsTicketLineDto) =>
    getDishHolder(line, { stationId, stations, operatorId, isOnline });
  // One's own dishes first, then what anybody can take. What others have stays visible at the end
  // in case somebody needs help.
  const rankOf = (view: KdsStationTicket) => {
    const pending = view.askedLines.filter((line) => !isKitchenLineDone(line));
    if (pending.some((line) => line.takenByEmployeeId !== null && holderOf(line) === "mine")) {
      return 0;
    }
    return getTicketTasks(view.askedLines, view.targetLineIds, holderOf).isOthersWork ? 2 : 1;
  };
  const ordered = [...views].sort((a, b) => rankOf(a) - rankOf(b));

  const getStationLabel = (line: KdsTicketLineDto) => {
    if (stations.length === 0) return null;
    if (line.stationId === null) return "Sin cocina asignada";
    if (stationId || stations.length === 1) return null;
    return stations.find((station) => station.id === line.stationId)?.name ?? null;
  };

  const takeDishes = (orderId: string, lineIds: string[], intent: TakeIntent) => {
    if (!operatorId) {
      onNeedPin();
      return;
    }
    if (!isOnline) {
      toast.warning("Se requiere conexión para cambiar quién hace el platillo");
      return;
    }
    void queueOrRun(orderId, null, {}, () =>
      kdsTakeDishesAction({ orderId, lineIds, stationId, intent }),
    );
  };

  const [moving, setMoving] = useState<{ orderId: string; line: KdsTicketLineDto } | null>(null);
  const assignDish = (employeeId: string) => {
    if (!moving) return;
    const { orderId, line } = moving;
    setMoving(null);
    void queueOrRun(orderId, null, {}, () =>
      kdsAssignDishAction({ orderId, lineId: line.id, employeeId, stationId }),
    );
  };
  const needsPin =
    !operatorId && views.some((view) => view.lines.some((line) => holderOf(line) !== null));

  return (
    <>
      {needsPin ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] bg-[var(--surface-subtle)] px-4 py-3">
          <p className="text-base text-[var(--ink-primary)]">
            Entra con tu PIN para ver primero tus platillos.
          </p>
          <Button type="button" variant="primary" onClick={onNeedPin}>
            Poner mi PIN
          </Button>
        </div>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {ordered.map((view) => (
          <KdsTicketCard
            key={view.ticket.id}
            view={view}
            // Seen from every kitchen at once, each dish already says whose it is.
            waitingFor={stationId ? view.waitingFor : []}
            getStationLabel={getStationLabel}
            nowMs={nowMs}
            isTopPriority={priorityOrderId === view.ticket.id}
            pendingActionKey={pendingActionKey}
            holderOf={holderOf}
            onTakeDishes={takeDishes}
            onAssignDish={
              canAssignDishes && isOnline
                ? (line) => setMoving({ orderId: view.ticket.id, line })
                : undefined
            }
            onStartPrep={(orderId) => {
              const { finishLineIds: lineIds } = getTicketTasks(
                view.askedLines,
                view.askedLines.map((line) => line.id),
                holderOf,
              );
              const scope = { orderId, stationId, lineIds };
              void queueOrRun(orderId, "kds_start_prep", scope, () => kdsStartPrepAction(scope));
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
            onBumpReady={(orderId, lineIds) => {
              const targets = view.lines.filter((line) => lineIds.includes(line.id));
              const leavesOthers = lineIds.length < view.targetLineIds.length;
              askCook(targets, (cookId) => {
                const scope = { orderId, stationId, cookId, lineIds };
                void queueOrRun(
                  orderId,
                  "kds_bump_ready",
                  scope,
                  () => kdsBumpReadyAction(scope),
                  stationId && view.waitingFor.length > 0
                    ? `Tu parte está lista. Falta: ${view.waitingFor.join(", ")}`
                    : leavesOthers
                      ? "Tu parte está lista"
                      : "Pedido marcado como listo",
                );
              });
            }}
            onPingWaiter={onPingWaiter}
            onRecallOrder={onRecallOrder}
          />
        ))}
      </div>
      {moving ? (
        <KdsAssignPicker
          dish={moving.line}
          stationId={moving.line.stationId ?? stationId}
          crew={crew}
          pendingByCook={pendingByCook}
          onPick={assignDish}
          onClose={() => setMoving(null)}
        />
      ) : null}
    </>
  );
}
