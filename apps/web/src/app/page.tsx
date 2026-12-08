import Link from "next/link";
import { ArrowRight, Layers, ShieldCheck, Store } from "lucide-react";
import {
  Button,
  DolphinLogo,
  GlassPanel,
  SpatialCanvas,
  StatusPill,
} from "@dolphin/ui";
import { getServerSession } from "@/lib/session";

export default async function HomePage() {
  const session = await getServerSession().catch(() => null);

  return (
    <SpatialCanvas
      as="main"
      className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-8"
    >
      <div className="w-full max-w-4xl">
        <GlassPanel
          plane={2}
          radius="window"
          className="flex flex-col gap-8 p-6 sm:p-10"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <DolphinLogo size="lg" />
            <StatusPill variant="occupied" size="md">
              México · es-MX
            </StatusPill>
          </div>

          <div className="flex flex-col gap-4">
            <h1 className="max-w-2xl font-sans text-3xl font-semibold leading-tight tracking-[-0.02em] text-[var(--ink-primary)] sm:text-4xl">
              Control operativo claro y ágil para cada sucursal de tu
              restaurante
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-[var(--ink-secondary)]">
              Organiza tus sucursales, zonas fiscales de IVA y turnos de equipo
              con cambio rápido por PIN en una interfaz espacial pensada para
              mostrador, piso y cocina.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {session ? (
              <Button asChild variant="primary" size="lg">
                <Link href="/app">
                  <span>Ir a mi restaurante</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="primary" size="lg">
                  <Link href="/registro">
                    <span>Crear restaurante</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="glass" size="lg">
                  <Link href="/login">Iniciar sesión</Link>
                </Button>
              </>
            )}
          </div>

          <div className="grid gap-4 pt-2 sm:grid-cols-3">
            <GlassPanel
              plane={1}
              radius="card"
              className="flex flex-col gap-2 p-4"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
                <Store className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Multi-sucursal nativo
              </h2>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                Cambia entre sucursales con zona fiscal IVA 16% o Frontera 8%
                desde el encabezado.
              </p>
            </GlassPanel>

            <GlassPanel
              plane={1}
              radius="card"
              className="flex flex-col gap-2 p-4"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Cambio de operador por PIN
              </h2>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                Desbloqueo táctil rápido con PIN cifrado en Argon2 para tabletas
                compartidas en barra y salón.
              </p>
            </GlassPanel>

            <GlassPanel
              plane={1}
              radius="card"
              className="flex flex-col gap-2 p-4"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-[var(--status-available-soft)] text-[var(--status-available)]">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Aislamiento por restaurante
              </h2>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                Separación estricta de organización, roles y bitácora de
                auditoría en cada movimiento.
              </p>
            </GlassPanel>
          </div>
        </GlassPanel>
      </div>
    </SpatialCanvas>
  );
}
