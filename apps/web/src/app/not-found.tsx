import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Button, SpatialCanvas } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";

export const metadata: Metadata = { title: esMxMessages.notFound.title };

export default function NotFound() {
  return (
    <SpatialCanvas className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <Image src="/mascota/delfin-derecha.webp" alt="" width={260} height={206} priority />
      <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
        {esMxMessages.notFound.title}
      </h1>
      <p className="max-w-sm text-base text-[var(--ink-secondary)]">
        {esMxMessages.notFound.description}
      </p>
      <Button asChild variant="primary" size="lg" className="mt-3">
        <Link href="/">{esMxMessages.notFound.goHome}</Link>
      </Button>
    </SpatialCanvas>
  );
}
