"use server";

import { PermissionDeniedError } from "@dolphin/db";
import type {
  KdsActionResult,
  KdsBoardBootstrap,
  KdsHistoryEventDto,
} from "@/components/cocina/types";
import { requireTenantContext } from "@/lib/session";
import { kdsHistoryQuerySchema, type KdsHistoryQueryInput } from "@/schemas/kds";
import {
  assertCanOperateKds,
  getKdsBoardBootstrap,
  getKdsHistoryEvents,
} from "./kds-queries";

export async function pollKdsBoardAction(): Promise<
  KdsActionResult<KdsBoardBootstrap>
> {
  const ctx = await requireTenantContext();
  try {
    assertCanOperateKds(ctx);
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "No tienes permisos para consultar la pantalla de cocina",
      };
    }
    throw err;
  }

  try {
    const data = await getKdsBoardBootstrap(ctx);
    return { ok: true, data };
  } catch {
    return { ok: false, error: "No pudimos actualizar las comandas" };
  }
}

export async function getKdsHistoryAction(
  rawInput: Partial<KdsHistoryQueryInput> = {},
): Promise<KdsActionResult<{ events: KdsHistoryEventDto[] }>> {
  const parsed = kdsHistoryQuerySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Filtro de historial inválido",
    };
  }

  const ctx = await requireTenantContext();
  try {
    assertCanOperateKds(ctx);
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return {
        ok: false,
        error: "No tienes permisos para ver el historial de cocina",
      };
    }
    throw err;
  }

  try {
    const events = await getKdsHistoryEvents(
      ctx,
      parsed.data.hoursBack,
      parsed.data.limit,
    );
    return { ok: true, data: { events } };
  } catch {
    return { ok: false, error: "No pudimos cargar el historial de cocina" };
  }
}
