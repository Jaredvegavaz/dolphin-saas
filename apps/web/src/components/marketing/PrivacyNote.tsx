import Link from "next/link";
import { COMPANY } from "@/lib/company";

/** Short privacy notice next to a form of Dolphin itself; the full one is one tap away. */
export function PrivacyNote({ data, purpose }: { data: string; purpose: string }) {
  const { legalName, address } = COMPANY;
  return (
    <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
      {legalName ? `${legalName} (Dolphin)` : "Dolphin"}
      {address ? `, con domicilio en ${address},` : ""} usa {data} para {purpose}. Contarte novedades
      es opcional y puedes negarte.{" "}
      <Link
        href="/privacidad"
        target="_blank"
        className="spatial-focus-ring rounded-[var(--radius-control)] font-medium underline underline-offset-4"
      >
        Aviso de privacidad y cómo limitar su uso
      </Link>
    </p>
  );
}
