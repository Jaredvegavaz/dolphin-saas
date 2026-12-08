import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SpatialCanvas } from "@dolphin/ui";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import {
  getOnboardingStatusForUser,
  requireAuthenticatedUser,
} from "@/lib/session";

export const metadata: Metadata = {
  title: "Configurar restaurante",
};

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const authed = await requireAuthenticatedUser();
  const status = await getOnboardingStatusForUser(authed.user.id);

  if (status.hasCompletedOrg) {
    redirect("/app");
  }

  return (
    <SpatialCanvas
      as="main"
      className="flex min-h-screen items-center justify-center px-4 py-10"
    >
      <OnboardingWizard userName={authed.user.name} />
    </SpatialCanvas>
  );
}
