"use client";

import { ListPlus, MoreHorizontal, Pencil, Receipt, Split, TriangleAlert } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@dolphin/ui";

/** What an account needs only now and then, away from the buttons used on every sale. */
export function AccountOptions({
  hasBill,
  busy,
  hasAllergy,
  atTable,
  onSplit,
  onPrintBill,
  onEditService,
  onAllergy,
  onAddCourse,
}: {
  hasBill: boolean;
  busy: boolean;
  hasAllergy: boolean;
  atTable: boolean;
  onSplit: () => void;
  onPrintBill: () => void;
  onEditService: () => void;
  onAllergy: () => void;
  onAddCourse: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          loading={busy}
          aria-label="Opciones de la cuenta"
          title="Opciones de la cuenta"
          className="-mr-2 shrink-0"
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {hasBill ? (
          <>
            <DropdownMenuItem onSelect={onSplit}>
              <Split className="h-4 w-4" aria-hidden="true" />
              Dividir la cuenta
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onPrintBill}>
              <Receipt className="h-4 w-4" aria-hidden="true" />
              Imprimir la cuenta
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuItem onSelect={onEditService}>
          <Pencil className="h-4 w-4" aria-hidden="true" />
          {atTable ? "Cambiar mesa, personas o precio" : "Cambiar nombre, servicio o precio"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onAllergy}>
          <TriangleAlert className="h-4 w-4" aria-hidden="true" />
          {hasAllergy ? "Cambiar la alergia" : "Avisar una alergia"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onAddCourse}>
          <ListPlus className="h-4 w-4" aria-hidden="true" />
          Agregar un tiempo
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
