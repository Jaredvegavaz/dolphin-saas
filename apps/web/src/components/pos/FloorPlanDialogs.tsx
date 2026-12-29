"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
  QuantityStepper,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@dolphin/ui";
import { createFloorAction, createTableAction } from "@/actions/pos-floor";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { TILE_H, TILE_W, cellToPosition, firstFreeCell } from "./floor-layout";
import type { FloorPlanFloorDto, FloorPlanTableDto, TableShapeDto } from "./types";

export function CreateFloorDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [sequence, setSequence] = useState("10");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createFloorAction({
        name,
        sequence: Number.parseInt(sequence, 10) || 10,
        width: 960,
        height: 640,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Salón creado correctamente");
      setName("");
      onOpenChange(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nuevo salón o zona</DialogTitle>
          <DialogDescription>
            Agrega un área como Terraza, Barra o Salón VIP para organizar tus mesas.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <FormField label="Nombre del salón" required>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Terraza Jardín"
              required
            />
          </FormField>
          <FormField label="Orden de visualización">
            <Input
              type="number"
              min={0}
              value={sequence}
              onChange={(e) => setSequence(e.target.value)}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Crear salón
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CreateTableDialog({
  open,
  onOpenChange,
  floors,
  defaultFloorId,
  nextTableNumber,
  tables,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  floors: FloorPlanFloorDto[];
  defaultFloorId: string;
  nextTableNumber: number;
  tables: readonly FloorPlanTableDto[];
}) {
  const router = useRouter();
  const [floorId, setFloorId] = useState(defaultFloorId);
  const [name, setName] = useState(`Mesa ${nextTableNumber}`);
  const [typedNumber, setTypedNumber] = useState<string | null>(null);
  const [seats, setSeats] = useState(4);
  const [shape, setShape] = useState<TableShapeDto>("rect");
  const [saving, setSaving] = useState(false);
  // "Mesa 12" is table number 12, unless someone writes another number.
  const tableNumber = typedNumber ?? /\d{1,3}/.exec(name)?.[0] ?? String(nextTableNumber);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const num = Number.parseInt(tableNumber, 10) || nextTableNumber;
      const targetFloorId = floorId || defaultFloorId || null;
      const freeCell = firstFreeCell(tables.filter((t) => t.floorId === targetFloorId));
      const res = await createTableAction({
        floorId: targetFloorId,
        name,
        tableNumber: num,
        seats,
        shape,
        ...cellToPosition(freeCell.col, freeCell.row),
        width: shape === "circle" ? TILE_H : TILE_W,
        height: TILE_H,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${name.trim()} agregada`);
      onOpenChange(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Nueva mesa</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <FormField label="Nombre" required>
            <Input
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mesa 11"
              required
            />
          </FormField>
          <FormField label="Lugares">
            <QuantityStepper value={seats} min={1} max={30} onValueChange={setSeats} />
          </FormField>
          {floors.length > 1 ? (
            <FormField label="Salón" required>
              <Select value={floorId || defaultFloorId} onValueChange={setFloorId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un salón" />
                </SelectTrigger>
                <SelectContent>
                  {floors.map((fl) => (
                    <SelectItem key={fl.id} value={fl.id}>
                      {fl.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          ) : null}

          <MoreOptions hint="Número y forma">
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Número">
                <Input
                  type="number"
                  min={1}
                  max={999}
                  value={tableNumber}
                  onChange={(e) => setTypedNumber(e.target.value)}
                />
              </FormField>
              <FormField label="Forma">
                <Select value={shape} onValueChange={(v) => setShape(v as TableShapeDto)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rect">Rectangular</SelectItem>
                    <SelectItem value="circle">Redonda</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
          </MoreOptions>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Guardar mesa
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
