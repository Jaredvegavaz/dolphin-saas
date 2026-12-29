"use client";

import { ScreenError } from "@/components/errors/ScreenError";

/** Inside the shell: the menu stays, so the person can go somewhere else. */
export default function OfficeError({ reset }: { reset: () => void }) {
  return <ScreenError reset={reset} />;
}
