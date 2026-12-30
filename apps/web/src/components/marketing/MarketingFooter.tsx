import Link from "next/link";
import { DolphinLogo } from "@dolphin/ui";
import { CompanyContact } from "./CompanyContact";

const FOOTER_LINKS = [
  { href: "/socios-fundadores", label: "Socios Fundadores" },
  { href: "/login", label: "Iniciar sesión" },
  { href: "/terminos", label: "Términos y condiciones" },
  { href: "/privacidad", label: "Aviso de privacidad" },
  { href: "/datos-del-restaurante", label: "Acuerdo de datos" },
] as const;

/** Clean footer mast with brand mark and required legal and portal routes. */
export function MarketingFooter() {
  return (
    <footer className="mt-16 border-t border-[var(--border-subtle)]">
      <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex flex-col gap-2">
          <Link
            href="/"
            aria-label="Inicio de dolphin"
            className="spatial-focus-ring inline-flex min-h-11 w-fit items-center rounded-[var(--radius-control)] px-1"
          >
            <DolphinLogo size="sm" />
          </Link>
          <p className="text-sm text-[var(--ink-secondary)]">
            Sistema para restaurantes en México
          </p>
          <CompanyContact />
        </div>

        <nav
          aria-label="Enlaces del pie de página"
          className="flex flex-wrap items-center gap-x-4 gap-y-1"
        >
          {FOOTER_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-2 text-sm text-[var(--ink-secondary)] whitespace-nowrap transition-[color] duration-150 ease-[var(--ease-out)] hover:text-[var(--ink-primary)] motion-reduce:transition-none"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
