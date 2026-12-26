import { getTenantDb } from "@dolphin/db";
import { canManageCatalogContext } from "@/actions/catalog-shared";
import type { TenantSessionContext } from "@/lib/session";

export interface FirstStep {
  id: "menu" | "tables" | "kitchen" | "staff" | "cash" | "sale";
  title: string;
  description: string;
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

  return [
    {
      id: "menu",
      title: "Agrega tus platillos",
      description: "Con su nombre, precio y categoría.",
      href: "/app/menu",
      done: dish !== null,
    },
    {
      id: "tables",
      title: "Acomoda tus mesas",
      description: "Si solo vendes para llevar, sáltate este paso.",
      href: "/app/mesas",
      done: table !== null,
    },
    {
      id: "kitchen",
      title: "Elige cómo recibe pedidos tu cocina",
      description: "En pantalla, en papel o en ambas; por equipo o por persona.",
      href: "/app/cocinas",
      done: kitchenChange !== null,
    },
    {
      id: "staff",
      title: "Da de alta a tu personal",
      description: "Cada quien entra con su PIN.",
      href: "/app/equipo",
      done: employees > 1,
    },
    {
      id: "cash",
      title: "Abre tu caja",
      description: "Cuenta el efectivo con el que empiezas el día.",
      href: "/app/caja",
      done: shift !== null,
    },
    {
      id: "sale",
      title: "Cobra tu primera cuenta",
      description: "Haz una de prueba para ver todo el recorrido.",
      href: "/pos",
      done: false,
    },
  ];
}
