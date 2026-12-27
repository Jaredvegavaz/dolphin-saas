import Link from "next/link";
import { cn } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";

const SCREENS = [
  { id: "kitchens", label: esMxMessages.navigation.kitchens, href: "/app/cocinas" },
  { id: "printers", label: esMxMessages.navigation.printers, href: "/app/impresoras" },
] as const;

/** Kitchens and printers share one entry in the menu: this moves between the two. */
export function KitchenPrinterLinks({ current }: { current: (typeof SCREENS)[number]["id"] }) {
  return (
    <nav
      aria-label="Cocinas e impresoras"
      className="flex gap-6 border-b border-[var(--border-subtle)]"
    >
      {SCREENS.map((screen) => (
        <Link
          key={screen.id}
          href={screen.href}
          aria-current={screen.id === current ? "page" : undefined}
          className={cn(
            "spatial-focus-ring -mb-px inline-flex min-h-11 items-center border-b-2 text-sm font-medium",
            screen.id === current
              ? "border-[var(--accent-primary)] text-[var(--ink-primary)]"
              : "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]",
          )}
        >
          {screen.label}
        </Link>
      ))}
    </nav>
  );
}
