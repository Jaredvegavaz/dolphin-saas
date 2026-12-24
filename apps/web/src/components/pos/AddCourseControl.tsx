"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button, Input, toast } from "@dolphin/ui";
import { createOrderCourseAction } from "@/actions/pos-courses";
import type { PosOrderDetailDto } from "./types";

/** Adds a course ("tiempo") to the account; the field only shows when asked for. */
export function AddCourseControl({
  orderId,
  onOrderUpdated,
}: {
  orderId: string;
  onOrderUpdated: (nextOrder: PosOrderDetailDto) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await createOrderCourseAction({ orderId, name: name.trim() });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Tiempo "${name.trim()}" agregado`);
      setName("");
      setOpen(false);
      onOrderUpdated(res.data.order);
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="shrink-0 self-start px-2"
        onClick={() => setOpen(true)}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Agregar tiempo
      </Button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex shrink-0 items-center gap-2">
      <Input
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Ej. Bebidas"
        aria-label="Nombre del tiempo"
      />
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Cancelar
      </Button>
      <Button type="submit" size="sm" variant="glass" disabled={!name.trim()} loading={saving}>
        Agregar
      </Button>
    </form>
  );
}
