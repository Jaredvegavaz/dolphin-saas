export interface KitchenStationItem {
  id: string;
  name: string;
  printerId: string | null;
  printerName: string | null;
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
