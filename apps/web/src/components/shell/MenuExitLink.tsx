import Link from "next/link";
import { House } from "lucide-react";
import { Button } from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";

/** Way back to the main menu from the full-screen stations; always top left. */
export function MenuExitLink() {
  return (
    <Button asChild variant="glass" size="md" className="shrink-0 px-3">
      <Link href="/app">
        <House className="h-4 w-4" aria-hidden="true" />
        {esMxMessages.navigation.backToMenu}
      </Link>
    </Button>
  );
}
