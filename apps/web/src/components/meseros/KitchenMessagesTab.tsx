"use client";

import { useState } from "react";
import { Megaphone, Send } from "lucide-react";
import { Button, EmptyState, GlassPanel, PillBar, Textarea, cn, toast } from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";
import { sendKitchenMessageAction } from "@/actions/waiter-service-actions";
import type {
  WaiterKitchenMessageDto,
  WaiterTableDto,
} from "@/components/meseros/types";
import { describeElapsed } from "@/lib/elapsed";

const WHOLE_FLOOR = "__general__";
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
  const [selectedTableId, setSelectedTableId] = useState(WHOLE_FLOOR);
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
      <header>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          {esMxMessages.waiter.tabs.kitchenNotices}
        </h1>
        <p className="text-sm text-[var(--ink-muted)]">Salen al momento en su pantalla</p>
      </header>

      <GlassPanel asChild plane={2} radius="card" className="flex flex-col gap-4 p-4">
        <form onSubmit={handleSubmit}>
          <PillBar
            ariaLabel="Mesa del aviso"
            value={selectedTableId}
            onValueChange={setSelectedTableId}
            items={[
              { id: WHOLE_FLOOR, label: "General" },
              ...occupiedTables.map((table) => ({ id: table.id, label: table.name })),
            ]}
            className="w-full"
          />

          <div className="flex flex-wrap gap-2" role="group" aria-label="Avisos rápidos">
            {QUICK_MESSAGE_TEMPLATES.map((template) => (
              <Button
                key={template}
                type="button"
                variant="glass"
                size="sm"
                onClick={() => applyQuickTemplate(template)}
              >
                {template}
              </Button>
            ))}
          </div>

          <Textarea
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder={esMxMessages.waiter.messages.placeholder}
            maxLength={200}
            aria-label={esMxMessages.waiter.messages.toKitchen}
            className="min-h-20"
          />

          <Button type="submit" variant="primary" size="lg" loading={sending} className="w-full">
            <Send className="h-5 w-5" aria-hidden="true" />
            {esMxMessages.waiter.messages.send}
          </Button>
        </form>
      </GlassPanel>

      <GlassPanel plane={2} radius="card" className="overflow-hidden">
        {messages.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="h-6 w-6" aria-hidden="true" />}
            title={esMxMessages.waiter.messages.empty}
            description="Aquí verás cuándo los atienden."
          />
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {messages.map((message) => {
              const isDismissed = message.status === "DISMISSED";
              return (
                <li key={message.id} className="flex items-start gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-base text-[var(--ink-primary)]">{message.message}</p>
                    <p className="text-sm text-[var(--ink-muted)]">
                      {[
                        message.tableName,
                        message.sentByName,
                        describeElapsed(message.createdAtIso, nowMs),
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 text-sm font-medium",
                      isDismissed
                        ? "text-[var(--status-available)]"
                        : "text-[var(--status-warning)]",
                    )}
                  >
                    {isDismissed ? "Atendido" : "Sin atender"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </GlassPanel>
    </section>
  );
}
