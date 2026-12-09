import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import {
  ThemeProvider,
  type ThemeMode,
} from "@/components/theme/ThemeProvider";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "dolphin — Operación espacial para restaurantes",
    template: "%s · dolphin",
  },
  description:
    "Plataforma operativa multi-sucursal para restaurantes en México: punto de venta, cocina, inventario y equipo.",
  manifest: "/manifest.json",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const rawTheme = cookieStore.get("dolphin-theme")?.value;
  const initialTheme: ThemeMode =
    rawTheme === "spatial-dark" ? "spatial-dark" : "light";

  return (
    <html
      lang="es-MX"
      data-theme={initialTheme === "spatial-dark" ? "spatial-dark" : undefined}
      className={`${plusJakartaSans.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen font-sans antialiased">
        <ThemeProvider initialTheme={initialTheme}>{children}</ThemeProvider>
      </body>
    </html>
  );
}
