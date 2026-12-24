"use client";

import Link from "next/link";
import { ArrowLeft, Maximize2, Moon, Sun, UserCheck } from "lucide-react";
import { Badge, Button, GlassPanel, StatusPill } from "@dolphin/ui";
import { MenuExitLink } from "@/components/shell/MenuExitLink";
import { useTheme } from "@/components/theme/ThemeProvider";
import { OpenAccountsMenu } from "./OpenAccountsMenu";
import type { PosWorkspaceBootstrap } from "./types";

export function PosWorkspaceHeader({
  bootstrap,
  mode,
  tableName,
  activeOrderId,
  canOpenMenu,
}: {
  bootstrap: PosWorkspaceBootstrap;
  mode: "table" | "fullscreen";
  tableName: string | null;
  activeOrderId: string | null;
  canOpenMenu: boolean;
}) {
  const { theme, toggleTheme } = useTheme();
  const isFullscreen = mode === "fullscreen";

  return (
    <GlassPanel
      plane={2}
      radius="sheet"
      className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        {isFullscreen && canOpenMenu ? <MenuExitLink /> : null}
        {!isFullscreen || canOpenMenu ? (
          <Button asChild variant="glass" size="md">
            <Link href="/app/mesas">
              {isFullscreen ? null : <ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              Mesas
            </Link>
          </Button>
        ) : null}
        <div>
          <h1 className="text-base font-semibold text-[var(--ink-primary)]">
            {tableName ?? "Vender"}
          </h1>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
            {isFullscreen ? <span>{bootstrap.locationName}</span> : null}
            {bootstrap.activeOperatorName ? (
              <Badge variant="available">
                <UserCheck className="h-3 w-3" aria-hidden="true" />
                {bootstrap.activeOperatorName}
              </Badge>
            ) : null}
            <StatusPill variant={bootstrap.activeSession ? "available" : "warning"}>
              {bootstrap.activeSession
                ? "Caja abierta"
                : "Sin turno de caja"}
            </StatusPill>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isFullscreen && bootstrap.openOrders.length > 0 ? (
          <OpenAccountsMenu orders={bootstrap.openOrders} activeOrderId={activeOrderId} />
        ) : null}

        {!isFullscreen && activeOrderId ? (
          <Button asChild variant="glass" size="sm">
            <Link href={`/pos?orderId=${activeOrderId}`}>
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
              Pantalla completa
            </Link>
          </Button>
        ) : null}

        {isFullscreen ? (
          <Button
            type="button"
            variant="glass"
            size="icon"
            aria-label="Cambiar tema"
            onClick={toggleTheme}
          >
            {theme === "spatial-dark" ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        ) : null}
      </div>
    </GlassPanel>
  );
}
