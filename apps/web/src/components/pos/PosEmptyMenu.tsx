import Link from "next/link";
import { UtensilsCrossed } from "lucide-react";
import { Button, EmptyState } from "@dolphin/ui";

/** Before the first dish exists there is nothing to sell: only the way to add it. */
export function PosEmptyMenu({ canAddDishes }: { canAddDishes: boolean }) {
  return (
    <EmptyState
      icon={<UtensilsCrossed className="h-6 w-6" aria-hidden="true" />}
      title="Todavía no hay platillos"
      description={
        canAddDishes
          ? "Con nombre y precio basta. En cuanto los agregues, aparecen aquí para venderlos."
          : "En cuanto los agreguen al menú, aparecen aquí."
      }
      action={
        canAddDishes ? (
          <Button asChild variant="primary">
            <Link href="/app/menu">Agregar platillos</Link>
          </Button>
        ) : null
      }
    />
  );
}
