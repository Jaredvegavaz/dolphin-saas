import type { KitchenWorkMode, ReadyAlertAudience } from "@dolphin/db";

/** Where a kitchen sees its orders. */
export type KitchenOutput = "SCREEN" | "PRINTER" | "BOTH";

export interface KitchenStationItem {
  id: string;
  name: string;
  printerId: string | null;
  printerName: string | null;
  /** False: it works from paper only. */
  usesScreen: boolean;
  workMode: KitchenWorkMode;
  isActive: boolean;
  categoryIds: string[];
  /** Dishes sent here one by one, apart from their category. */
  dishNames: string[];
}

export interface KitchenCategoryOption {
  id: string;
  name: string;
}

export interface KitchenPrinterOption {
  id: string;
  name: string;
}

export interface ReadyAlertsSummary {
  audience: ReadyAlertAudience;
  /** Who has a phone connected today. */
  phones: string[];
}
