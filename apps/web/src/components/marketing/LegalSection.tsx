import type { ReactNode } from "react";
import Link from "next/link";
import { COMPANY } from "@/lib/company";
import { CompanyContact } from "./CompanyContact";

const LINK_CLASS =
  "spatial-focus-ring rounded-[var(--radius-control)] underline decoration-[var(--border-subtle)] underline-offset-4 hover:text-[var(--ink-primary)]";

export function LegalSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-6 first:border-t-0 first:pt-0"
    >
      <h2
        id={id}
        className="scroll-mt-24 text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

export function LegalSubtitle({ children }: { children: ReactNode }) {
  return <h3 className="pt-1 font-medium text-[var(--ink-primary)]">{children}</h3>;
}

export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;
}

export function LegalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={LINK_CLASS}>
      {children}
    </Link>
  );
}

/** Name, address and ways to reach whoever answers for Dolphin, or an honest note while missing. */
export function LegalOwner() {
  const { legalName, address, email, whatsapp } = COMPANY;
  const isComplete = Boolean(legalName && address && (email || whatsapp));
  return (
    <>
      <CompanyContact />
      {isComplete ? null : (
        <p className="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
          Estamos por completar aquí el nombre, el domicilio y los medios de contacto de quien
          responde por Dolphin.
        </p>
      )}
    </>
  );
}

/** Where to write, in the middle of a sentence: "escríbenos {…}". */
export function ContactWays() {
  const { email, whatsapp } = COMPANY;
  if (!email && !whatsapp) return <>por los medios de contacto que aparecen en esta página</>;
  return (
    <>
      {email ? (
        <>
          al correo{" "}
          <a href={`mailto:${email}`} className={LINK_CLASS}>
            {email}
          </a>
        </>
      ) : null}
      {email && whatsapp ? " o " : null}
      {whatsapp ? (
        <>
          por{" "}
          <a href={`https://wa.me/52${whatsapp}`} className={LINK_CLASS}>
            WhatsApp al {whatsapp}
          </a>
        </>
      ) : null}
    </>
  );
}
