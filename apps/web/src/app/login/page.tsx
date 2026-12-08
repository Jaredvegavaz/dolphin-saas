import type { Metadata } from "next";
import { SpatialCanvas } from "@dolphin/ui";
import { LoginForm } from "@/components/auth/LoginForm";
import {
  DEMO_ACCOUNT_PRESETS,
  DEMO_DEFAULT_PASSWORD,
  isDemoAccessEnabled,
} from "@/lib/demo-auth";

export const metadata: Metadata = {
  title: "Iniciar sesión",
};

export default function LoginPage() {
  const showDemo = isDemoAccessEnabled();

  return (
    <SpatialCanvas
      as="main"
      className="flex min-h-screen items-center justify-center px-4 py-10"
    >
      <LoginForm
        demoPresets={showDemo ? DEMO_ACCOUNT_PRESETS : []}
        demoPassword={showDemo ? DEMO_DEFAULT_PASSWORD : undefined}
      />
    </SpatialCanvas>
  );
}
