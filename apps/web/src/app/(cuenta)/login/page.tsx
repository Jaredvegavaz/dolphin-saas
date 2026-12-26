import type { Metadata } from "next";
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
    <LoginForm
      demoPresets={showDemo ? DEMO_ACCOUNT_PRESETS : []}
      demoPassword={showDemo ? DEMO_DEFAULT_PASSWORD : undefined}
    />
  );
}
