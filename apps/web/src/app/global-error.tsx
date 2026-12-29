"use client";

import { ScreenError } from "@/components/errors/ScreenError";
import "./globals.css";

/** Only when the page frame itself fails, so it brings its own. */
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="es-MX">
      <body className="min-h-screen font-sans antialiased">
        <title>Esta pantalla no cargó</title>
        <ScreenError reset={reset} className="min-h-dvh" />
      </body>
    </html>
  );
}
