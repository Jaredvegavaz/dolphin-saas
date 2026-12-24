"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  toast,
} from "@dolphin/ui";
import { updateOrderContextAction } from "@/actions/pos-orders";
import { readDeclaredAllergy, writeDeclaredAllergy } from "@/lib/allergy-note";
import type { PosOrderDetailDto } from "./types";

const FIELD_ID = "order-allergy";
const MAX_ALLERGY_LENGTH = 120;

export function AllergyControl({
  order,
  onOrderUpdated,
}: {
  order: PosOrderDetailDto;
  onOrderUpdated: (nextOrder: PosOrderDetailDto) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const declared = readDeclaredAllergy(order.kitchenNote);

  async function save(allergy: string) {
    setSaving(true);
    try {
      const res = await updateOrderContextAction({
        orderId: order.id,
        kitchenNote: writeDeclaredAllergy(order.kitchenNote, allergy),
        hasAllergy: allergy.length > 0,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onOrderUpdated(res.data.order);
      setOpen(false);
      toast.success(allergy ? "Alergia avisada a cocina" : "Aviso de alergia quitado");
    } catch {
      toast.error("No pudimos guardar la alergia. Avisa a cocina en persona.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setDraft(declared);
          setOpen(true);
        }}
        className={
          order.hasAllergy
            ? "spatial-focus-ring flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-3 py-2 text-left text-sm font-semibold text-[var(--ink-primary)]"
            : "spatial-focus-ring flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 py-2 text-left text-sm text-[var(--ink-secondary)]"
        }
      >
        <TriangleAlert
          className="h-4 w-4 shrink-0 text-[var(--status-warning)]"
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 break-words">
          {order.hasAllergy
            ? `Alergia: ${declared || "revisar notas del pedido"}`
            : "¿Alguien tiene alergia?"}
        </span>
        <span className="text-xs font-medium text-[var(--ink-secondary)]">
          {order.hasAllergy ? "Cambiar" : "Avisar"}
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim()) void save(draft.trim());
            }}
          >
            <DialogHeader>
              <DialogTitle>Alergia del cliente</DialogTitle>
              <DialogDescription>
                Cocina verá la alerta y tendrá que confirmarla antes de terminar el pedido.
              </DialogDescription>
            </DialogHeader>
            <FormField label="¿A qué es alérgico?" htmlFor={FIELD_ID}>
              <Input
                id={FIELD_ID}
                autoFocus
                value={draft}
                maxLength={MAX_ALLERGY_LENGTH}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Ej. mariscos, nuez"
              />
            </FormField>
            <DialogFooter>
              {order.hasAllergy ? (
                <Button
                  type="button"
                  variant="glass"
                  disabled={saving}
                  onClick={() => void save("")}
                >
                  Quitar aviso
                </Button>
              ) : null}
              <Button type="submit" variant="primary" loading={saving} disabled={!draft.trim()}>
                Avisar a cocina
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
