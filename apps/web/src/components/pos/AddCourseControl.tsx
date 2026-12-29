"use client";

import { useState } from "react";
import { Button, Input, toast } from "@dolphin/ui";
import { createOrderCourseAction } from "@/actions/pos-courses";
import type { PosOrderDetailDto } from "./types";

/** Adds a course ("tiempo") to the account. */
export function AddCourseControl({
  orderId,
  onClose,
  onOrderUpdated,
}: {
  orderId: string;
  onClose: () => void;
  onOrderUpdated: (nextOrder: PosOrderDetailDto) => void;
}) {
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
      onClose();
      onOrderUpdated(res.data.order);
    } finally {
      setSaving(false);
    }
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
      <Button type="button" size="sm" variant="ghost" onClick={onClose}>
        Cancelar
      </Button>
      <Button type="submit" size="sm" variant="glass" disabled={!name.trim()} loading={saving}>
        Agregar
      </Button>
    </form>
  );
}
