import { StorageZoneUsage, UomDimension } from "@prisma/client";

export interface UomSeed {
  key: string;
  name: string;
  symbol: string;
  dimension: UomDimension;
  referenceKey: string | null;
  relativeFactor: string;
  absoluteFactor: string;
  roundingScale: number;
}

export interface StorageZoneSeed {
  key: string;
  name: string;
  usage: StorageZoneUsage;
  isDefaultStock: boolean;
}

export interface IngredientSeed {
  sku: string;
  name: string;
  categoryName: string;
  menuItemSku?: string;
  isIngredient: boolean;
  stockUomKey: string;
  purchaseUomKey: string;
  zoneKey: string;
  initialQty: string;
  avgUnitCostCents: number;
  incomingQty: string;
  minQty: string;
  maxQty: string;
  supplierKey: string;
  vendorPriceCents: number;
  vendorSku: string;
}

export interface RecipeSeed {
  key: string;
  name: string;
  menuItemSku: string;
  outputUomKey: string;
  prepMinutes: number;
  notes: string;
  lines: ReadonlyArray<{
    itemSku: string;
    netQty: string;
    yieldPct: string;
    uomKey: string;
    sortOrder: number;
  }>;
}

export const UOM_SEEDS: readonly UomSeed[] = [
  { key: "g", name: "Gramo", symbol: "g", dimension: UomDimension.WEIGHT, referenceKey: null, relativeFactor: "1", absoluteFactor: "1", roundingScale: 2 },
  { key: "kg", name: "Kilogramo", symbol: "kg", dimension: UomDimension.WEIGHT, referenceKey: "g", relativeFactor: "1000", absoluteFactor: "1000", roundingScale: 4 },
  { key: "ml", name: "Mililitro", symbol: "ml", dimension: UomDimension.VOLUME, referenceKey: null, relativeFactor: "1", absoluteFactor: "1", roundingScale: 2 },
  { key: "L", name: "Litro", symbol: "L", dimension: UomDimension.VOLUME, referenceKey: "ml", relativeFactor: "1000", absoluteFactor: "1000", roundingScale: 4 },
  { key: "pieza", name: "Pieza", symbol: "pieza", dimension: UomDimension.UNIT, referenceKey: null, relativeFactor: "1", absoluteFactor: "1", roundingScale: 2 },
  { key: "Caja 12pz", name: "Caja 12 piezas", symbol: "Caja 12pz", dimension: UomDimension.UNIT, referenceKey: "pieza", relativeFactor: "12", absoluteFactor: "12", roundingScale: 2 },
];

export const STORAGE_ZONE_SEEDS: readonly StorageZoneSeed[] = [
  { key: "camara-fria", name: "Cámara Fría", usage: StorageZoneUsage.INTERNAL, isDefaultStock: true },
  { key: "almacen-seco", name: "Almacén Seco", usage: StorageZoneUsage.INTERNAL, isDefaultStock: false },
  { key: "barra", name: "Barra", usage: StorageZoneUsage.INTERNAL, isDefaultStock: false },
  { key: "cocina", name: "Cocina", usage: StorageZoneUsage.INTERNAL, isDefaultStock: false },
  { key: "proveedor", name: "Proveedor", usage: StorageZoneUsage.VENDOR, isDefaultStock: false },
  { key: "clientes", name: "Clientes", usage: StorageZoneUsage.CUSTOMER, isDefaultStock: false },
  { key: "merma", name: "Merma", usage: StorageZoneUsage.WASTE_MERMA, isDefaultStock: false },
  { key: "ajuste-inventario", name: "Ajuste Inventario", usage: StorageZoneUsage.INVENTORY_LOSS, isDefaultStock: false },
  { key: "produccion", name: "Producción", usage: StorageZoneUsage.PRODUCTION, isDefaultStock: false },
];

export const WASTE_REASON_SEEDS = [
  { name: "Caducidad", sortOrder: 10 },
  { name: "Error de preparación", sortOrder: 20 },
  { name: "Daño / derrame", sortOrder: 30 },
  { name: "Cortesía / degustación", sortOrder: 40 },
] as const;

export const SUPPLIER_SEEDS = [
  {
    key: "mariscos-pacifico",
    name: "Mariscos del Pacífico S.A. de C.V.",
    taxId: "MPA180312KL9",
    email: "pedidos@mariscospacifico.mx",
    phone: "+52 55 4120 8800",
    paymentDays: 15,
    leadDays: 1,
    notes: "Entregas refrigeradas martes y viernes antes de 09:00",
  },
  {
    key: "abastos-gourmet",
    name: "Central de Abastos Gourmet CDMX",
    taxId: "CAG200504MN3",
    email: "ventas@abastosgourmet.mx",
    phone: "+52 55 5694 2211",
    paymentDays: 7,
    leadDays: 1,
    notes: "Frutas, verduras, secos y bebidas para Roma Norte",
  },
] as const;

export const INGREDIENT_SEEDS: readonly IngredientSeed[] = [
  {
    sku: "ING-CAMARON",
    name: "Camarón U-15 limpio",
    categoryName: "Mariscos",
    isIngredient: true,
    stockUomKey: "g",
    purchaseUomKey: "kg",
    zoneKey: "camara-fria",
    initialQty: "8000.0000",
    avgUnitCostCents: 38,
    incomingQty: "5000.0000",
    minQty: "3000.0000",
    maxQty: "12000.0000",
    supplierKey: "mariscos-pacifico",
    vendorPriceCents: 38000,
    vendorSku: "MP-CAM-U15",
  },
  {
    sku: "ING-ATUN",
    name: "Atún Aleta Azul Saku",
    categoryName: "Mariscos",
    isIngredient: true,
    stockUomKey: "g",
    purchaseUomKey: "kg",
    zoneKey: "camara-fria",
    initialQty: "5000.0000",
    avgUnitCostCents: 52,
    incomingQty: "3000.0000",
    minQty: "2000.0000",
    maxQty: "8000.0000",
    supplierKey: "mariscos-pacifico",
    vendorPriceCents: 52000,
    vendorSku: "MP-ATUN-SAKU",
  },
  {
    sku: "ING-AGUACATE",
    name: "Aguacate Hass",
    categoryName: "Frutas y Verduras",
    isIngredient: true,
    stockUomKey: "g",
    purchaseUomKey: "kg",
    zoneKey: "camara-fria",
    initialQty: "12000.0000",
    avgUnitCostCents: 9,
    incomingQty: "0.0000",
    minQty: "4000.0000",
    maxQty: "15000.0000",
    supplierKey: "abastos-gourmet",
    vendorPriceCents: 9000,
    vendorSku: "CAG-AGU-HASS",
  },
  {
    sku: "ING-LIMON",
    name: "Limón Colima",
    categoryName: "Frutas y Verduras",
    isIngredient: true,
    stockUomKey: "g",
    purchaseUomKey: "kg",
    zoneKey: "camara-fria",
    initialQty: "10000.0000",
    avgUnitCostCents: 5,
    incomingQty: "0.0000",
    minQty: "3000.0000",
    maxQty: "12000.0000",
    supplierKey: "abastos-gourmet",
    vendorPriceCents: 5000,
    vendorSku: "CAG-LIM-COL",
  },
  {
    sku: "ING-PEPINO",
    name: "Pepino Persa",
    categoryName: "Frutas y Verduras",
    isIngredient: true,
    stockUomKey: "g",
    purchaseUomKey: "kg",
    zoneKey: "camara-fria",
    initialQty: "6000.0000",
    avgUnitCostCents: 4,
    incomingQty: "0.0000",
    minQty: "2000.0000",
    maxQty: "8000.0000",
    supplierKey: "abastos-gourmet",
    vendorPriceCents: 4000,
    vendorSku: "CAG-PEP-PER",
  },
  {
    sku: "ING-SERRANO",
    name: "Chile Serrano",
    categoryName: "Frutas y Verduras",
    isIngredient: true,
    stockUomKey: "g",
    purchaseUomKey: "kg",
    zoneKey: "cocina",
    initialQty: "3000.0000",
    avgUnitCostCents: 6,
    incomingQty: "0.0000",
    minQty: "1000.0000",
    maxQty: "4000.0000",
    supplierKey: "abastos-gourmet",
    vendorPriceCents: 6000,
    vendorSku: "CAG-CHI-SER",
  },
  {
    sku: "ING-CILANTRO",
    name: "Cilantro Fresco",
    categoryName: "Frutas y Verduras",
    isIngredient: true,
    stockUomKey: "g",
    purchaseUomKey: "kg",
    zoneKey: "camara-fria",
    initialQty: "2500.0000",
    avgUnitCostCents: 4,
    incomingQty: "0.0000",
    minQty: "1000.0000",
    maxQty: "4000.0000",
    supplierKey: "abastos-gourmet",
    vendorPriceCents: 4000,
    vendorSku: "CAG-CIL-FRE",
  },
  {
    sku: "ING-TOSTADA",
    name: "Tostada de Maíz Horneada",
    categoryName: "Secos y Tortillería",
    isIngredient: true,
    stockUomKey: "pieza",
    purchaseUomKey: "Caja 12pz",
    zoneKey: "almacen-seco",
    initialQty: "240.0000",
    avgUnitCostCents: 350,
    incomingQty: "0.0000",
    minQty: "60.0000",
    maxQty: "360.0000",
    supplierKey: "abastos-gourmet",
    vendorPriceCents: 4200,
    vendorSku: "CAG-TOST-12",
  },
  {
    sku: "ING-CHICHARRON",
    name: "Chicharrón Norteño",
    categoryName: "Secos y Carnes",
    isIngredient: true,
    stockUomKey: "g",
    purchaseUomKey: "kg",
    zoneKey: "almacen-seco",
    initialQty: "4000.0000",
    avgUnitCostCents: 28,
    incomingQty: "0.0000",
    minQty: "1500.0000",
    maxQty: "6000.0000",
    supplierKey: "abastos-gourmet",
    vendorPriceCents: 28000,
    vendorSku: "CAG-CHI-NOR",
  },
  {
    sku: "ING-CERVEZA-PAC",
    name: "Cerveza Pacífico Clara 355ml",
    categoryName: "Bebidas",
    menuItemSku: "CM-CERVEZA",
    isIngredient: false,
    stockUomKey: "pieza",
    purchaseUomKey: "Caja 12pz",
    zoneKey: "barra",
    initialQty: "72.0000",
    avgUnitCostCents: 2800,
    incomingQty: "0.0000",
    minQty: "24.0000",
    maxQty: "120.0000",
    supplierKey: "abastos-gourmet",
    vendorPriceCents: 33600,
    vendorSku: "CAG-PAC-12",
  },
];

export const RECIPE_SEEDS: readonly RecipeSeed[] = [
  {
    key: "aguachile",
    name: "Escandallo Aguachile Verde de Camarón",
    menuItemSku: "CM-AGUACHILE",
    outputUomKey: "pieza",
    prepMinutes: 10,
    notes: "Merma de limón calculada por rendimiento de jugo 45%",
    lines: [
      { itemSku: "ING-CAMARON", netQty: "180.0000", yieldPct: "90.0000", uomKey: "g", sortOrder: 10 },
      { itemSku: "ING-LIMON", netQty: "90.0000", yieldPct: "45.0000", uomKey: "g", sortOrder: 20 },
      { itemSku: "ING-PEPINO", netQty: "80.0000", yieldPct: "85.0000", uomKey: "g", sortOrder: 30 },
      { itemSku: "ING-SERRANO", netQty: "15.0000", yieldPct: "90.0000", uomKey: "g", sortOrder: 40 },
      { itemSku: "ING-CILANTRO", netQty: "10.0000", yieldPct: "80.0000", uomKey: "g", sortOrder: 50 },
      { itemSku: "ING-TOSTADA", netQty: "3.0000", yieldPct: "100.0000", uomKey: "pieza", sortOrder: 60 },
    ],
  },
  {
    key: "guacamole",
    name: "Escandallo Guacamole con Chicharrón",
    menuItemSku: "CM-GUAC",
    outputUomKey: "pieza",
    prepMinutes: 6,
    notes: "Aguacate con rendimiento de pulpa 75% (hueso y cáscara)",
    lines: [
      { itemSku: "ING-AGUACATE", netQty: "220.0000", yieldPct: "75.0000", uomKey: "g", sortOrder: 10 },
      { itemSku: "ING-LIMON", netQty: "25.0000", yieldPct: "45.0000", uomKey: "g", sortOrder: 20 },
      { itemSku: "ING-SERRANO", netQty: "10.0000", yieldPct: "90.0000", uomKey: "g", sortOrder: 30 },
      { itemSku: "ING-CILANTRO", netQty: "8.0000", yieldPct: "80.0000", uomKey: "g", sortOrder: 40 },
      { itemSku: "ING-CHICHARRON", netQty: "60.0000", yieldPct: "100.0000", uomKey: "g", sortOrder: 50 },
      { itemSku: "ING-TOSTADA", netQty: "4.0000", yieldPct: "100.0000", uomKey: "pieza", sortOrder: 60 },
    ],
  },
  {
    key: "tostadas-atun",
    name: "Escandallo Tostadas de Atún Sellado",
    menuItemSku: "CM-TOST-ATUN",
    outputUomKey: "pieza",
    prepMinutes: 8,
    notes: "Láminas de saku sellado sobre guacamole base",
    lines: [
      { itemSku: "ING-ATUN", netQty: "140.0000", yieldPct: "95.0000", uomKey: "g", sortOrder: 10 },
      { itemSku: "ING-AGUACATE", netQty: "70.0000", yieldPct: "75.0000", uomKey: "g", sortOrder: 20 },
      { itemSku: "ING-LIMON", netQty: "20.0000", yieldPct: "45.0000", uomKey: "g", sortOrder: 30 },
      { itemSku: "ING-SERRANO", netQty: "5.0000", yieldPct: "90.0000", uomKey: "g", sortOrder: 40 },
      { itemSku: "ING-TOSTADA", netQty: "3.0000", yieldPct: "100.0000", uomKey: "pieza", sortOrder: 50 },
    ],
  },
];
