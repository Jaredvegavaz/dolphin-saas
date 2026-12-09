"use client";

import { Flame, MessageSquare, Sparkles, X } from "lucide-react";
import type { KdsWhatToCookNowResult } from "@dolphin/domain";
import { Badge, Button, GlassPanel } from "@dolphin/ui";
import type { KdsKitchenMessageDto } from "./types";

export interface KdsBannersProps {
  messages: KdsKitchenMessageDto[];
  whatToCookNow: KdsWhatToCookNowResult;
  onDismissMessage: (messageId: string) => void;
}

export function KdsBanners({
  messages,
  whatToCookNow,
  onDismissMessage,
}: KdsBannersProps) {
  return (
    <>
      {messages.length > 0 ? (
        <section
          aria-label="Avisos de piso para cocina"
          className="flex flex-col gap-2"
        >
          {messages.map((msg) => (
            <GlassPanel
              key={msg.id}
              plane={2}
              radius="card"
              className="flex flex-wrap items-center justify-between gap-3 border border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] px-4 py-2.5"
            >
              <div className="flex items-center gap-3">
                <MessageSquare
                  className="h-4 w-4 shrink-0 text-[var(--accent-secondary)]"
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {msg.tableName ? (
                    <Badge variant="occupied">{msg.tableName}</Badge>
                  ) : null}
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {msg.message}
                  </span>
                  <span className="text-xs text-[var(--ink-secondary)]">
                    — {msg.sentByName}
                  </span>
                </div>
              </div>
              <Button
                type="button"
                variant="glass"
                size="sm"
                onClick={() => onDismissMessage(msg.id)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Enterado</span>
              </Button>
            </GlassPanel>
          ))}
        </section>
      ) : null}

      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-wrap items-center justify-between gap-3 border border-[var(--border-subtle)] px-4 py-3"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
            {whatToCookNow.isLate ? (
              <Flame className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <p className="text-sm font-semibold text-[var(--ink-primary)]">
              {whatToCookNow.headline}
            </p>
            <p className="text-xs text-[var(--ink-secondary)]">
              {whatToCookNow.subtext}
            </p>
          </div>
        </div>
        {whatToCookNow.isLate ? (
          <Badge variant="danger" dot>
            Atención prioritaria
          </Badge>
        ) : null}
      </GlassPanel>
    </>
  );
}
