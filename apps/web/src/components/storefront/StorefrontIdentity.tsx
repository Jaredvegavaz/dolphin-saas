"use client";

import type { ReactNode } from "react";
import {
  CalendarClock,
  Clock,
  ExternalLink,
  MapPin,
  Megaphone,
  MessageCircle,
  Phone,
} from "lucide-react";
import { StatusPill, cn } from "@dolphin/ui";
import { formatPhone } from "@/lib/phone";
import {
  brandInitials,
  facebookUrl,
  instagramUrl,
  whatsappUrl,
} from "@/lib/storefront/brand";
import type { PublicStorefrontHeaderDto } from "./types";

type Identity = Pick<
  PublicStorefrontHeaderDto,
  | "organizationName"
  | "branchName"
  | "tagline"
  | "announcement"
  | "hoursText"
  | "logoUrl"
  | "coverUrl"
  | "isOpen"
  | "prepTimeMinutesDefault"
>;

type Contact = Pick<
  PublicStorefrontHeaderDto,
  "address" | "phone" | "instagram" | "facebook" | "whatsapp"
>;

/** The restaurant's logo, or its initials while it has none. */
export function StorefrontLogo({
  name,
  logoUrl,
  className,
}: {
  name: string;
  logoUrl: string | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-card)] bg-[var(--glass-plane-2)] shadow-[var(--surface-line)]",
        className,
      )}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- already reduced, served with a long cache
        <img src={logoUrl} alt="" className="h-full w-full object-contain" />
      ) : (
        <span
          aria-hidden="true"
          className="grid h-full w-full place-items-center bg-[var(--accent-primary-soft)] text-xl font-semibold text-[var(--accent-primary)]"
        >
          {brandInitials(name)}
        </span>
      )}
    </span>
  );
}

const FACT_ICON = "h-4 w-4 shrink-0 text-[var(--ink-muted)]";
const LINK =
  "spatial-focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] px-3 text-sm font-medium text-[var(--accent-primary)] shadow-[var(--surface-line)] hover:bg-[var(--accent-primary-soft)]";

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-1.5">
      <span className="mt-0.5">{icon}</span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** Who the restaurant is: photos, name and what it says today. */
export function StorefrontIdentity({
  storefront,
  children,
}: {
  storefront: Identity;
  /** How to order, or the table where the guest is. */
  children?: ReactNode;
}) {
  const hasCover = storefront.coverUrl !== null;
  const showsBranch = storefront.branchName !== storefront.organizationName;

  return (
    <div className="overflow-hidden rounded-[inherit]">
      {storefront.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- already reduced, served with a long cache
        <img
          src={storefront.coverUrl}
          alt=""
          className="h-36 w-full bg-[var(--surface-subtle)] object-cover sm:h-52"
        />
      ) : null}
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <div
          className={cn(
            "flex gap-3.5",
            hasCover ? "flex-col sm:flex-row" : "items-center",
          )}
        >
          <StorefrontLogo
            name={storefront.organizationName}
            logoUrl={storefront.logoUrl}
            className={cn(
              hasCover &&
                "relative -mt-12 h-20 w-20 shadow-[0_0_0_4px_var(--glass-plane-2)] sm:-mt-14 sm:h-24 sm:w-24",
            )}
          />
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                {storefront.organizationName}
              </h1>
              <StatusPill
                variant={storefront.isOpen ? "available" : "warning"}
                size="sm"
              >
                {storefront.isOpen ? "Abierto ahora" : "Cerrado"}
              </StatusPill>
            </div>
            {showsBranch ? (
              <p className="text-sm text-[var(--ink-muted)]">
                {storefront.branchName}
              </p>
            ) : null}
            {storefront.tagline ? (
              <p className="text-base text-[var(--ink-secondary)]">
                {storefront.tagline}
              </p>
            ) : null}
          </div>
        </div>

        {storefront.announcement ? (
          <p className="flex items-start gap-2.5 rounded-[var(--radius-control)] bg-[var(--accent-primary-soft)] px-3.5 py-2.5 text-sm font-medium text-[var(--accent-primary)]">
            <Megaphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">{storefront.announcement}</span>
          </p>
        ) : null}

        <ul className="flex flex-col gap-1.5 text-sm text-[var(--ink-secondary)] sm:flex-row sm:flex-wrap sm:gap-x-5">
          <Fact icon={<Clock className={FACT_ICON} aria-hidden="true" />}>
            Listo en unos {storefront.prepTimeMinutesDefault} min
          </Fact>
          {storefront.hoursText ? (
            <Fact
              icon={<CalendarClock className={FACT_ICON} aria-hidden="true" />}
            >
              {storefront.hoursText}
            </Fact>
          ) : null}
        </ul>

        {children}
      </div>
    </div>
  );
}

function ContactLink({ href, label, icon }: { href: string; label: string; icon?: ReactNode }) {
  const opensSite = href.startsWith("https:");
  return (
    <a
      href={href}
      target={opensSite ? "_blank" : undefined}
      rel={opensSite ? "noreferrer" : undefined}
      className={LINK}
    >
      {icon}
      {label}
      {icon ? null : <ExternalLink className="h-4 w-4" aria-hidden="true" />}
    </a>
  );
}

/** Where the restaurant is and how to reach it. Goes after the menu, so the dishes come first. */
export function StorefrontContact({ storefront }: { storefront: Contact }) {
  const { address, phone, whatsapp, instagram, facebook } = storefront;
  if (!address && !phone && !whatsapp && !instagram && !facebook) return null;

  return (
    <section aria-label="Contacto" className="flex flex-col gap-3 p-4 sm:px-6">
      {address ? (
        <p className="flex items-start gap-1.5 text-sm text-[var(--ink-secondary)]">
          <MapPin className={cn(FACT_ICON, "mt-0.5")} aria-hidden="true" />
          <span className="min-w-0">{address}</span>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {phone ? (
          <ContactLink
            href={`tel:${phone.replace(/[^\d+]/g, "")}`}
            label={formatPhone(phone)}
            icon={<Phone className="h-4 w-4" aria-hidden="true" />}
          />
        ) : null}
        {whatsapp ? (
          <ContactLink
            href={whatsappUrl(whatsapp)}
            label="WhatsApp"
            icon={<MessageCircle className="h-4 w-4" aria-hidden="true" />}
          />
        ) : null}
        {instagram ? <ContactLink href={instagramUrl(instagram)} label="Instagram" /> : null}
        {facebook ? <ContactLink href={facebookUrl(facebook)} label="Facebook" /> : null}
      </div>
    </section>
  );
}
