import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import {
  ThemeProvider,
  type ThemeMode,
} from "@/components/theme/ThemeProvider";
import { appIdentity, appViewport } from "@/lib/apps";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist",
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
    default: "Dolphin: software para restaurantes",
    template: "%s · dolphin",
  },
  description:
    "Plataforma operativa multi-sucursal para restaurantes en México: punto de venta, cocina, inventario y equipo.",
  ...appIdentity("dolphin"),
};

export const viewport: Viewport = appViewport("dolphin");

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
      className={`${geistSans.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen font-sans antialiased">
        <ThemeProvider initialTheme={initialTheme}>{children}</ThemeProvider>
      </body>
    </html>
  );
}
