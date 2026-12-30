import Link from "next/link";
import type { PublicStorefrontHeaderDto } from "./types";

/** Short privacy notice shown where a customer writes their data; the full one is one tap away. */
export function StorefrontPrivacyNote({
  storefront,
  uses,
}: {
  storefront: PublicStorefrontHeaderDto;
  uses: string;
}) {
  const { organizationName, address, slug } = storefront;
  return (
    <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
      {organizationName}
      {address ? `, con domicilio en ${address},` : ""} usa {uses}. Si escribes una alergia, que es un
      dato de salud, aceptas que se use para preparar este pedido. No se usan para publicidad sin tu
      permiso.{" "}
      <Link
        href={`/r/${slug}/privacidad`}
        target="_blank"
        className="spatial-focus-ring rounded-[var(--radius-control)] font-medium underline underline-offset-4"
      >
        Aviso de privacidad y cómo limitar su uso
      </Link>
    </p>
  );
}
