import type { Metadata } from "next";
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
    <RegisterForm
      initialCode={typeof codigo === "string" ? codigo : ""}
      initialEmail={typeof correo === "string" ? correo : ""}
    />
  );
}
