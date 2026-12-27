"use client";

import { useState } from "react";
import { CheckCircle2, Clock, Megaphone, Send } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  StatusPill,
  Textarea,
  cn,
  toast,
} from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";
import { sendKitchenMessageAction } from "@/actions/waiter-service-actions";
import type {
  WaiterKitchenMessageDto,
  WaiterTableDto,
} from "@/components/meseros/types";
import { formatWaiterTimer } from "@/schemas/waiter";

const QUICK_MESSAGE_TEMPLATES = [
  "Apura bebidas",
  "Apura plato fuerte",
  "Alergia a mariscos",
  "Cliente con prisa",
] as const;

export interface KitchenMessagesTabProps {
  tables: WaiterTableDto[];
  messages: WaiterKitchenMessageDto[];
  nowMs: number;
  onMessageSent: () => Promise<void>;
}

export function KitchenMessagesTab({
  tables,
  messages,
  nowMs,
  onMessageSent,
}: KitchenMessagesTabProps) {
  const occupiedTables = tables.filter(
    (t) => t.parentTableId === null && t.status !== "FREE" && t.activeOrderId,
  );
  const [selectedTableId, setSelectedTableId] = useState<string>("__general__");
  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);

  const selectedTable =
    occupiedTables.find((t) => t.id === selectedTableId) ?? null;

  function applyQuickTemplate(template: string) {
    const prefix = selectedTable ? `${selectedTable.name} ` : "";
    setMessageText(`${prefix}${template.toLowerCase()}`);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = messageText.trim();
    if (clean.length < 2) {
      toast.error("Escribe un aviso para cocina");
      return;
    }

    setSending(true);
    try {
      const res = await sendKitchenMessageAction({
        orderId: selectedTable?.activeOrderId ?? null,
        tableName: selectedTable?.name ?? null,
        message: clean,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(esMxMessages.waiter.messages.sent);
      setMessageText("");
      await onMessageSent();
    } catch {
      toast.error("No pudimos enviar el aviso a cocina");
    } finally {
      setSending(false);
    }
  }

  return (
    <section aria-label={esMxMessages.waiter.tabs.kitchenNotices} className="flex flex-col gap-4">
      <GlassPanel plane={2} radius="card" className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--ink-primary)]">
            {esMxMessages.waiter.messages.toKitchen}
          </h2>
          <Badge variant="occupied">Tiempo real</Badge>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Mesa del aviso">
          <button
            type="button"
            onClick={() => setSelectedTableId("__general__")}
            className={cn(
              "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] border px-3.5 text-xs font-semibold transition-colors",
              selectedTableId === "__general__"
                ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]"
                : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)] text-[var(--ink-secondary)]",
            )}
          >
            Aviso general
          </button>
          {occupiedTables.map((tbl) => (
            <button
              key={tbl.id}
              type="button"
              onClick={() => setSelectedTableId(tbl.id)}
              className={cn(
                "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] border px-3.5 text-xs font-semibold transition-colors",
                selectedTableId === tbl.id
                  ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]"
                  : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)] text-[var(--ink-secondary)]",
              )}
            >
              {tbl.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2" aria-label="Atajos rápidos">
          {QUICK_MESSAGE_TEMPLATES.map((tpl) => (
            <button
              key={tpl}
              type="button"
              onClick={() => applyQuickTemplate(tpl)}
              className="spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--ink-primary)] spatial-hover-surface"
            >
              + {tpl}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <Textarea
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder={esMxMessages.waiter.messages.placeholder}
            maxLength={200}
            aria-label={esMxMessages.waiter.messages.toKitchen}
            className="min-h-20"
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={sending}
            className="min-h-12 w-full"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.waiter.messages.send}</span>
          </Button>
        </form>
      </GlassPanel>

      <div className="flex flex-col gap-2.5">
        <h3 className="text-sm font-semibold text-[var(--ink-secondary)]">
          Avisos recientes a cocina
        </h3>

        {messages.length === 0 ? (
          <GlassPanel plane={2} radius="card">
            <EmptyState
              icon={<Megaphone className="h-6 w-6" aria-hidden="true" />}
              title={esMxMessages.waiter.messages.empty}
              description="Tus avisos aparecerán en las pantallas de cocina y podrás ver cuando los atiendan."
            />
          </GlassPanel>
        ) : (
          messages.map((msg) => {
            const isDismissed = msg.status === "DISMISSED";
            return (
              <GlassPanel
                key={msg.id}
                plane={2}
                radius="card"
                className="flex flex-col gap-2 border border-[var(--border-subtle)] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusPill variant={isDismissed ? "available" : "warning"}>
                      {isDismissed ? "Atendido" : "Activo en cocina"}
                    </StatusPill>
                    {msg.tableName ? (
                      <Badge variant="occupied">{msg.tableName}</Badge>
                    ) : null}
                  </div>
                  <span className="tabular-nums inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatWaiterTimer(msg.createdAtIso, nowMs)}
                  </span>
                </div>

                <p className="text-sm font-medium text-[var(--ink-primary)]">
                  {msg.message}
                </p>

                <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                  <span>Enviado por {msg.sentByName}</span>
                  {isDismissed ? (
                    <span className="inline-flex items-center gap-1 text-[var(--status-available)]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirmado
                    </span>
                  ) : null}
                </div>
              </GlassPanel>
            );
          })
        )}
      </div>
    </section>
  );
}
