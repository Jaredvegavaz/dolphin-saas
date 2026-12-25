import type { Metadata } from "next";
import { SpatialCanvas } from "@dolphin/ui";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = {
  title: "Crear cuenta",
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ codigo?: string | string[]; correo?: string | string[] }>;
}) {
  const { codigo, correo } = await searchParams;
  return (
    <SpatialCanvas
      as="main"
      className="flex min-h-screen items-center justify-center px-4 py-10"
    >
      <RegisterForm
        initialCode={typeof codigo === "string" ? codigo : ""}
        initialEmail={typeof correo === "string" ? correo : ""}
      />
    </SpatialCanvas>
  );
}
