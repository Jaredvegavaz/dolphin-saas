import Link from "next/link";
import { Button, DolphinLogo, GlassPanel } from "@dolphin/ui";

export interface MarketingHeaderProps {
  isAuthenticated?: boolean;
}

/** Edge-aligned floating glass navigation bar for public marketing and legal routes. */
export function MarketingHeader({
  isAuthenticated = false,
}: MarketingHeaderProps) {
  return (
    <header className="sticky top-0 z-30 w-full px-4 pt-4 sm:px-8">
      <div className="mx-auto w-full max-w-[1360px]">
        <GlassPanel plane={2} radius="pill" asChild>
          <nav
            aria-label="Navegación principal"
            className="flex items-center justify-between gap-2 px-3 py-1.5 sm:gap-4 sm:px-5"
          >
            <Link
              href="/"
              aria-label="Ir al inicio de dolphin"
              className="spatial-focus-ring inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-pill)] px-1.5"
            >
              <span className="sm:hidden">
                <DolphinLogo variant="markOnly" size="sm" label="dolphin" />
              </span>
              <span className="hidden sm:inline-flex">
                <DolphinLogo size="md" />
              </span>
            </Link>

            <div className="flex items-center gap-1 sm:gap-2">
              <Link
                href="/#modulos"
                className="spatial-focus-ring hidden min-h-11 items-center rounded-[var(--radius-pill)] px-3.5 text-sm font-medium whitespace-nowrap text-[var(--ink-secondary)] transition-[color,background-color] duration-150 ease-[var(--ease-out)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] motion-reduce:transition-none md:inline-flex"
              >
                Módulos
              </Link>
              <Link
                href="/factura"
                className="spatial-focus-ring hidden min-h-11 items-center rounded-[var(--radius-pill)] px-3.5 text-sm font-medium whitespace-nowrap text-[var(--ink-secondary)] transition-[color,background-color] duration-150 ease-[var(--ease-out)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] motion-reduce:transition-none sm:inline-flex"
              >
                Autofacturación
              </Link>

              {isAuthenticated ? (
                <Button asChild variant="primary" size="sm">
                  <Link href="/app">Ir a mi restaurante</Link>
                </Button>
              ) : (
                <>
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="px-3 sm:px-4"
                  >
                    <Link href="/login">Iniciar sesión</Link>
                  </Button>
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
        </GlassPanel>
      </div>
    </header>
  );
}
