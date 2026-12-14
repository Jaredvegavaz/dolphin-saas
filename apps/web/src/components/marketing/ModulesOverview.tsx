import {
  ChefHat,
  Clock3,
  FileCheck2,
  PackageCheck,
  QrCode,
  Store,
} from "lucide-react";

interface ModuleItem {
  id: string;
  title: string;
  description: string;
  icon: typeof Store;
}

const REAL_MODULES: readonly ModuleItem[] = [
  {
    id: "pos-mesas",
    title: "POS y plano de mesas",
    description:
      "Zonas por sucursal, marcha de tiempos, división de cuentas, alertas de alergia y corte de caja X y Z.",
    icon: Store,
  },
  {
    id: "kds-meseros",
    title: "Cocina KDS y meseros offline",
    description:
      "Tablero por estación en modo oscuro de cocina y toma de órdenes que funciona sin internet y sincroniza al volver.",
    icon: ChefHat,
  },
  {
    id: "inventario-recetas",
    title: "Inventario, escandallos y compras",
    description:
      "Existencias por zona, kardex, mermas, conteos físicos ciegos, costo de platillo y órdenes de compra.",
    icon: PackageCheck,
  },
  {
    id: "storefront-qr",
    title: "Tienda en línea y pedidos QR",
    description:
      "Tu menú y pedidos en línea con enlace propio, cobertura por código postal y pedidos directos desde mesa.",
    icon: QrCode,
  },
  {
    id: "sat-cfdi",
    title: "Contabilidad SAT y CFDI 4.0",
    description:
      "Pólizas contables, estado de resultados, factura global automática y portal público de autofacturación.",
    icon: FileCheck2,
  },
  {
    id: "reloj-nomina",
    title: "Reloj checador por PIN y nómina",
    description:
      "Acceso rápido con PIN para entradas y salidas, aprobación de jornadas y exportación en CSV.",
    icon: Clock3,
  },
];

/** Architectural hairline specification grid presenting Dolphin's implemented modules. */
export function ModulesOverview() {
  return (
    <section
      id="modulos"
      aria-labelledby="modulos-titulo"
      className="scroll-mt-24 flex flex-col gap-8"
    >
      <div className="flex max-w-2xl flex-col gap-3">
        <h2
          id="modulos-titulo"
          className="min-w-0 break-words font-sans text-3xl font-medium leading-tight tracking-[-0.02em] text-[var(--ink-primary)] text-balance sm:text-4xl"
        >
          Cada área del restaurante en sincronía
        </h2>
        <p className="text-base leading-relaxed text-[var(--ink-secondary)]">
          Arquitectura multi-sucursal con aislamiento por organización, zonas de
          IVA y control operativo de extremo a extremo.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {REAL_MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <article
              key={mod.id}
              className="flex min-w-0 flex-col gap-2.5 border-t border-[var(--border-subtle)] pt-5"
            >
              <div className="flex items-center gap-2.5">
                <Icon
                  className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <h3 className="text-lg font-medium leading-snug text-[var(--ink-primary)]">
                  {mod.title}
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                {mod.description}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
