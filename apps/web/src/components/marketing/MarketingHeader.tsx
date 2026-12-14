import Link from "next/link";
import { Button, DolphinLogo } from "@dolphin/ui";

export interface MarketingHeaderProps {
  isAuthenticated?: boolean;
}

/** Edge-aligned sticky navigation bar for public marketing and legal routes. */
export function MarketingHeader({
  isAuthenticated = false,
}: MarketingHeaderProps) {
  return (
    <header className="sticky top-0 z-30 w-full border-b border-[var(--border-subtle)] bg-[var(--glass-plane-2)] [backdrop-filter:var(--glass-blur-2)] [-webkit-backdrop-filter:var(--glass-blur-2)]">
      <nav
        aria-label="Navegación principal"
        className="mx-auto flex w-full max-w-[1360px] items-center justify-between gap-2 px-4 py-2 sm:gap-4 sm:px-8"
      >
        <Link
          href="/"
          aria-label="Ir al inicio de dolphin"
          className="spatial-focus-ring inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-control)] px-1"
        >
          <DolphinLogo size="sm" className="sm:hidden" />
          <DolphinLogo size="md" className="hidden sm:inline-flex" />
        </Link>

        <div className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/#modulos"
            className="spatial-focus-ring hidden min-h-11 items-center rounded-[var(--radius-control)] px-3 text-sm font-medium whitespace-nowrap text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-out)] hover:text-[var(--ink-primary)] motion-reduce:transition-none md:inline-flex"
          >
            Módulos
          </Link>
          <Link
            href="/factura"
            className="spatial-focus-ring hidden min-h-11 items-center rounded-[var(--radius-control)] px-3 text-sm font-medium whitespace-nowrap text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-out)] hover:text-[var(--ink-primary)] motion-reduce:transition-none sm:inline-flex"
          >
            Autofacturación
          </Link>

          {isAuthenticated ? (
            <Button asChild variant="primary" size="sm">
              <Link href="/app">Ir a mi restaurante</Link>
            </Button>
          ) : (
            <>
              <Link
                href="/login"
                className="spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-2 text-sm font-medium whitespace-nowrap text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-out)] hover:text-[var(--ink-primary)] motion-reduce:transition-none sm:px-3"
              >
                Iniciar sesión
              </Link>
              <Button
                asChild
                variant="primary"
                size="sm"
                className="px-3.5 sm:px-4"
              >
                <Link href="/registro">Crear cuenta</Link>
              </Button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
