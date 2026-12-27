import { getTenantDb } from "@dolphin/db";
import { canManageCatalogContext } from "@/actions/catalog-shared";
import type { TenantSessionContext } from "@/lib/session";

export interface FirstStep {
  id: "menu" | "tables" | "kitchen" | "staff" | "cash" | "sale";
  title: string;
  description: string;
  /** What the button of the next step says. */
  action: string;
  href: string;
  done: boolean;
}

/** What a new restaurant still has to do to sell. Null once it has charged its first bill. */
export async function getFirstSteps(ctx: TenantSessionContext): Promise<FirstStep[] | null> {
  if (!canManageCatalogContext(ctx)) return null;
  const db = getTenantDb(ctx.tenantCtx);
  const locationId = ctx.location.id;

  const sale = await db.posOrder.findFirst({
    where: { locationId, state: { in: ["PAID", "POSTED"] } },
    select: { id: true },
  });
  if (sale) return null;

  const [dish, table, kitchenChange, employees, shift] = await Promise.all([
    db.menuItem.findFirst({ where: { isActive: true }, select: { id: true } }),
    db.restaurantTable.findFirst({ where: { locationId, isActive: true }, select: { id: true } }),
    db.auditLog.findFirst({
      where: { locationId, action: { startsWith: "kitchen_station." } },
      select: { id: true },
    }),
    db.employee.count({ where: { isActive: true } }),
    db.posSession.findFirst({ where: { locationId }, select: { id: true } }),
  ]);

  const steps: FirstStep[] = [
    {
      id: "menu",
      title: "Agrega tus platillos",
      description: "Con nombre y precio basta. Empieza con los que más vendes.",
      action: "Agregar platillos",
      href: "/app/menu",
      done: dish !== null,
    },
    {
      id: "tables",
      title: "Acomoda tus mesas",
      description: "Dibuja tu salón para abrir cuentas por mesa.",
      action: "Acomodar mesas",
      href: "/app/mesas",
      done: table !== null,
    },
    {
      id: "kitchen",
      title: "Elige cómo recibe pedidos tu cocina",
      description: "En una pantalla, en papel o en ambas.",
      action: "Elegir",
      href: "/app/cocinas",
      done: kitchenChange !== null,
    },
    {
      id: "staff",
      title: "Agrega a tu equipo",
      description: "Cada quien entra con su PIN. Si trabajas solo, déjalo para después.",
      action: "Agregar personas",
      href: "/app/equipo",
      done: employees > 1,
    },
    {
      id: "cash",
      title: "Abre tu caja",
      description: "Cuenta el efectivo con el que empiezas el día.",
      action: "Abrir caja",
      href: "/app/caja",
      done: shift !== null,
    },
    {
      id: "sale",
      title: "Cobra tu primera cuenta",
      description: "Haz una de prueba para ver todo el recorrido.",
      action: "Vender",
      href: "/pos",
      done: false,
    },
  ];
  const usesTables = !ctx.organization.hiddenFeatures.includes("tables");
  return steps.filter((step) => step.id !== "tables" || usesTables);
}
