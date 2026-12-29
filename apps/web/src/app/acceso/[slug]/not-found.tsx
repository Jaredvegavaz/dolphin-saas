import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button, DolphinLogo, GlassPanel, SpatialCanvas } from "@dolphin/ui";

export default function StaffAccessNotFound() {
  return (
    <SpatialCanvas
      as="main"
      className="flex min-h-screen items-center justify-center px-4 py-10"
    >
      <GlassPanel
        plane={2}
        radius="sheet"
        className="flex w-full max-w-md flex-col items-center gap-5 p-6 text-center sm:p-8"
      >
        <DolphinLogo size="md" />
        <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-control)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)]">
          <SearchX className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            No encontramos este restaurante
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            Verifica el enlace de acceso con tu gerente o ingresa manualmente
            con el código de tu restaurante.
          </p>
        </div>
        <Button asChild variant="primary" size="md" className="w-full">
          <Link href="/login">Ir a iniciar sesión</Link>
        </Button>
      </GlassPanel>
    </SpatialCanvas>
  );
}
