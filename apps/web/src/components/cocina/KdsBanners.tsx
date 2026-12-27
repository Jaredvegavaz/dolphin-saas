"use client";

import { Megaphone } from "lucide-react";
import type { KdsWhatToCookNowResult } from "@dolphin/domain";
import { Button } from "@dolphin/ui";
import type { KdsKitchenMessageDto } from "./types";

export interface KdsBannersProps {
  messages: KdsKitchenMessageDto[];
  whatToCookNow: KdsWhatToCookNowResult;
  onDismissMessage: (messageId: string) => void;
}

/** What the floor is asking for, and which dish goes first when there is more than one order. */
export function KdsBanners({ messages, whatToCookNow, onDismissMessage }: KdsBannersProps) {
  const first = whatToCookNow.alerts[0];
  return (
    <>
      {messages.length > 0 ? (
        <ul aria-label="Avisos de piso para cocina" className="flex flex-col gap-2">
          {messages.map((message) => (
            <li
              key={message.id}
              className="flex min-h-16 items-center gap-4 rounded-[var(--radius-card)] bg-[var(--accent-primary-soft)] px-4 py-2.5"
            >
              <Megaphone
                className="h-6 w-6 shrink-0 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-lg font-semibold text-[var(--ink-primary)]">
                  {message.message}
                </span>
                <span className="text-sm text-[var(--ink-secondary)]">
                  {[message.tableName, message.sentByName].filter(Boolean).join(", ")}
                </span>
              </span>
              <Button
                type="button"
                variant="glass"
                onClick={() => onDismissMessage(message.id)}
                className="shrink-0"
              >
                Enterado
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {first && whatToCookNow.alerts.length > 1 ? (
        <p className="text-base text-[var(--ink-secondary)]">
          Empieza por{" "}
          <span className="font-semibold text-[var(--ink-primary)]">
            {first.affectedDishSummary}, {first.displayTitle}
          </span>
        </p>
      ) : null}
    </>
  );
}
