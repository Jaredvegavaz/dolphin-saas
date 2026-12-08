import type { Metadata } from "next";
import { SpatialCanvas } from "@dolphin/ui";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = {
  title: "Crear cuenta",
};

export default function RegisterPage() {
  return (
    <SpatialCanvas
      as="main"
      className="flex min-h-screen items-center justify-center px-4 py-10"
    >
      <RegisterForm />
    </SpatialCanvas>
  );
}
