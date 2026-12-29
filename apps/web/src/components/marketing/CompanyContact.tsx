import { COMPANY } from "@/lib/company";

const LINK_CLASS =
  "spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] underline decoration-[var(--border-subtle)] underline-offset-4 hover:text-[var(--ink-primary)]";

/** Who answers for Dolphin and how to reach them. Shows only what is already filled in. */
export function CompanyContact() {
  const { legalName, address, email, whatsapp, supportHours } = COMPANY;
  if (!legalName && !address && !email && !whatsapp) return null;
  return (
    <address className="flex flex-col text-sm text-[var(--ink-secondary)] not-italic">
      {legalName ? <span>{legalName}</span> : null}
      {address ? <span>{address}</span> : null}
      {whatsapp ? (
        <a href={`https://wa.me/52${whatsapp}`} className={LINK_CLASS}>
          WhatsApp {whatsapp}
        </a>
      ) : null}
      {email ? (
        <a href={`mailto:${email}`} className={LINK_CLASS}>
          {email}
        </a>
      ) : null}
      {supportHours ? <span>Atendemos {supportHours}</span> : null}
    </address>
  );
}
