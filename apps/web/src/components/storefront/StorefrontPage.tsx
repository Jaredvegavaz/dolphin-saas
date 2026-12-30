"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { GlassPanel, SpatialCanvas } from "@dolphin/ui";
import type { BrandColorId } from "@/lib/storefront/brand";
import { StorefrontContact } from "./StorefrontIdentity";
import type { PublicStorefrontHeaderDto } from "./types";

/** Background of the pages a customer opens, in the colour the restaurant chose. */
export function StorefrontPage({
  brandColor,
  className,
  children,
}: {
  brandColor: BrandColorId;
  className?: string;
  children: ReactNode;
}) {
  // Sheets and dialogs hang from the document, outside this element.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.brand = brandColor;
    return () => {
      delete root.dataset.brand;
    };
  }, [brandColor]);

  return (
    <SpatialCanvas as="main" data-brand={brandColor} className={className}>
      {children}
    </SpatialCanvas>
  );
}

/** End of the page: where the restaurant is, and who made the page. */
export function StorefrontFooter({
  storefront,
}: {
  storefront: PublicStorefrontHeaderDto;
}) {
  return (
    <footer className="flex flex-col gap-2">
      <GlassPanel plane={2} radius="card" className="empty:hidden">
        <StorefrontContact storefront={storefront} />
      </GlassPanel>
      <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
        Hecho con{" "}
        <Link href="/" className="spatial-focus-ring font-medium underline">
          Dolphin
        </Link>
        {" · "}
        <Link
          href={`/r/${storefront.slug}/privacidad`}
          className="spatial-focus-ring font-medium underline"
        >
          Aviso de privacidad
        </Link>
      </p>
    </footer>
  );
}
