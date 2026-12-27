"use client";

import { ListPlus, MoreHorizontal, Receipt, TriangleAlert, Users } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@dolphin/ui";

/** What an account needs only now and then, away from the buttons used on every sale. */
export function AccountOptions({
  canPrintBill,
  busy,
  hasAllergy,
  onPrintBill,
  onEditService,
  onAllergy,
  onAddCourse,
}: {
  canPrintBill: boolean;
  busy: boolean;
  hasAllergy: boolean;
  onPrintBill: () => void;
  onEditService: () => void;
  onAllergy: () => void;
  onAddCourse: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="glass" loading={busy} className="shrink-0 px-3">
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          Opciones
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem disabled={!canPrintBill} onSelect={onPrintBill}>
          <Receipt className="h-4 w-4" aria-hidden="true" />
          Imprimir pre-cuenta
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onEditService}>
          <Users className="h-4 w-4" aria-hidden="true" />
          Mesa, personas y precios
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onAllergy}>
          <TriangleAlert className="h-4 w-4" aria-hidden="true" />
          {hasAllergy ? "Cambiar la alergia" : "Avisar una alergia"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onAddCourse}>
          <ListPlus className="h-4 w-4" aria-hidden="true" />
          Agregar tiempo
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
