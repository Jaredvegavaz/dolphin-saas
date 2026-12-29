import type { ReactNode } from "react";
import Link from "next/link";
import {
  ChevronRight,
  CookingPot,
  Globe,
  MonitorSmartphone,
  Percent,
  Printer,
  ReceiptText,
  Store,
  ToggleRight,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { GlassPanel } from "@dolphin/ui";

export type SettingsLinkId =
  | "features"
  | "device"
  | "branch"
  | "kitchens"
  | "printers"
  | "ticket"
  | "checkout"
  | "taxes"
  | "storefront";

interface SettingsLink {
  id: SettingsLinkId;
  href: string;
  title: string;
  icon: LucideIcon;
}

const GROUPS: readonly { label: string; links: readonly SettingsLink[] }[] = [
  {
    label: "Tu restaurante",
    links: [
      { id: "branch", href: "/app/configuracion/sucursal", title: "Datos de la sucursal", icon: Store },
      { id: "features", href: "/app/configuracion/funciones", title: "Funciones", icon: ToggleRight },
    ],
  },
  {
    label: "Equipos e impresión",
    links: [
      { id: "device", href: "/app/configuracion/este-equipo", title: "Este equipo", icon: MonitorSmartphone },
      { id: "kitchens", href: "/app/cocinas", title: "Cocinas", icon: CookingPot },
      { id: "printers", href: "/app/impresoras", title: "Impresoras", icon: Printer },
      { id: "ticket", href: "/app/configuracion/ticket", title: "Ticket del cliente", icon: ReceiptText },
    ],
  },
  {
    label: "Cobro",
    links: [
      { id: "checkout", href: "/app/configuracion/caja", title: "Caja y formas de pago", icon: Wallet },
      { id: "taxes", href: "/app/menu?seccion=impuestos", title: "Precios e impuestos", icon: Percent },
    ],
  },
  {
    label: "Pedidos en línea",
    links: [
      { id: "storefront", href: "/app/configuracion/tienda", title: "Página para pedir", icon: Globe },
    ],
  },
];

function SettingsRow({ link, summary }: { link: SettingsLink; summary: ReactNode }) {
  const Icon = link.icon;
  return (
    <li>
      <Link
        href={link.href}
        className="spatial-focus-ring flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-[var(--surface-subtle)]"
      >
        <Icon className="h-5 w-5 shrink-0 text-[var(--accent-secondary)]" aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold text-[var(--ink-primary)]">{link.title}</span>
          <span className="text-xs text-[var(--ink-secondary)]">{summary}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** Every setting in one place, each with what it is set to now. */
export function SettingsMenu({
  summaries,
}: {
  /** Links without a summary are hidden: this person cannot open them. */
  summaries: Partial<Record<SettingsLinkId, string>>;
}) {
  const groups = GROUPS.map((group) => ({
    ...group,
    links: group.links.filter((link) => summaries[link.id] !== undefined),
  })).filter((group) => group.links.length > 0);

  return (
    <div className="gap-5 lg:columns-2">
      {groups.map((group) => (
        <section key={group.label} aria-label={group.label} className="mb-5 flex break-inside-avoid flex-col gap-2">
          <h2 className="px-1 text-sm font-semibold text-[var(--ink-secondary)]">{group.label}</h2>
          <GlassPanel plane={1} radius="card" className="overflow-hidden">
            <ul className="divide-y divide-[var(--border-subtle)]">
              {group.links.map((link) => (
                <SettingsRow key={link.id} link={link} summary={summaries[link.id]} />
              ))}
            </ul>
          </GlassPanel>
        </section>
      ))}
    </div>
  );
}
