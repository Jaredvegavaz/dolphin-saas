"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@dolphin/ui";
import { importMenuAction } from "@/actions/catalog-import";
import { formatMxn } from "@/components/pos/types";
import { PasteImportDialog, type PastePreview } from "@/components/screen/PasteImportDialog";
import { parseMenuPaste, type PastedDish } from "@/lib/menu-paste";
import { nameKey } from "@/lib/paste-table";

const EXAMPLE = `Tacos al pastor\t85\tTacos
Tacos de bistec\t90\tTacos
Agua de jamaica\t35\tBebidas`;

/** The whole menu in one go, copied from Excel or written line by line. */
export function ImportMenuDialog({
  open,
  existingNames,
  onClose,
}: {
  open: boolean;
  existingNames: readonly string[];
  onClose: () => void;
}) {
  const router = useRouter();
  const read = useCallback(
    (text: string): PastePreview<PastedDish[]> => {
      const { dishes, problems } = parseMenuPaste(text);
      const known = new Set(existingNames.map(nameKey));
      const isKnown = (dish: PastedDish) => known.has(nameKey(dish.name));
      const fresh = dishes.filter((dish) => !isKnown(dish));
      return {
        rows: fresh.map((dish, index) => ({
          id: String(index),
          title: dish.name,
          detail: [dish.category ?? "Sin categoría", dish.description].filter(Boolean).join(" · "),
          amount: formatMxn(dish.priceCents),
        })),
        problems: [
          ...problems,
          ...dishes.filter(isKnown).map((dish) => `${dish.name}: ya está en tu menú`),
        ],
        payload: fresh,
      };
    },
    [existingNames],
  );

  async function save(dishes: PastedDish[]): Promise<string | null> {
    const res = await importMenuAction({ dishes });
    if (!res.ok) return res.error;
    toast.success(
      res.data.created === 1
        ? "Se agregó 1 platillo"
        : `Se agregaron ${res.data.created} platillos`,
    );
    router.refresh();
    onClose();
    return null;
  }

  return (
    <PasteImportDialog
      open={open}
      title="Pegar menú desde Excel"
      description="Copia tus platillos y pégalos aquí: nombre, precio y categoría. Los precios van como los paga el cliente, con IVA incluido."
      fieldLabel="Tus platillos"
      example={EXAMPLE}
      read={read}
      saveLabel={(count) => (count === 1 ? "Agregar 1 platillo" : `Agregar ${count} platillos`)}
      onSave={save}
      onClose={onClose}
    />
  );
}
