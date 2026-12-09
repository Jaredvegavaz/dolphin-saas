import type { Metadata } from "next";
import { getOrdersBoardBootstrap } from "@/actions/pos-board-query";
import { OrdersBoardClient } from "@/components/pos/OrdersBoardClient";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Pedidos" };
export const dynamic = "force-dynamic";

export default async function PedidosPage() {
  const ctx = await requireTenantContext();
  const bootstrap = await getOrdersBoardBootstrap(ctx);

  return <OrdersBoardClient data={bootstrap} />;
}
