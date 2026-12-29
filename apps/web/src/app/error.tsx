"use client";

import { ScreenError } from "@/components/errors/ScreenError";

export default function RootError({ reset }: { reset: () => void }) {
  return <ScreenError reset={reset} className="min-h-dvh" />;
}
