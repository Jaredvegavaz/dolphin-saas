import { canAccessKds, getKdsBoardBootstrap } from "@/actions/kds-queries";
import { KdsAccessGate } from "@/components/cocina/KdsAccessGate";
import { KdsWorkspaceClient } from "@/components/cocina/KdsWorkspaceClient";
import { canUseMainMenu } from "@/components/shell/nav-items";
import { MEMBER_ROLE_LABELS, POS_ROLE_LABELS } from "@/lib/i18n";
import { requireTenantContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function CocinaPage() {
  const ctx = await requireTenantContext();

  if (!canAccessKds(ctx)) {
    const roleLabel = ctx.operator
      ? POS_ROLE_LABELS[ctx.operator.posRole]
      : MEMBER_ROLE_LABELS[ctx.memberRole];

    return (
      <KdsAccessGate
        locationId={ctx.location.id}
        locationName={ctx.location.name}
        currentRoleLabel={roleLabel}
      />
    );
  }

  const bootstrap = await getKdsBoardBootstrap(ctx);
  return (
    <KdsWorkspaceClient
      initialData={bootstrap}
      canOpenMenu={canUseMainMenu(ctx.memberRole)}
    />
  );
}
