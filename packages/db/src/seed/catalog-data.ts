import { MenuItemType } from "@prisma/client";

export interface CategorySeed {
  key: string;
  name: string;
  description: string;
  sequence: number;
  colorToken: string;
  courseKey: string | null;
}

export interface MenuItemSeed {
  sku: string;
  categoryKey: string;
  name: string;
  description: string;
  itemType: MenuItemType;
  basePriceCents: number;
  costCents: number;
  prepTimeMinutes: number;
  hasMedicalAllergyWarning: boolean;
  allergenTags: string[];
  isFavorite: boolean;
  sequence: number;
  taxCodes: string[];
  satClaveProdServ?: string;
}

export const COURSE_TEMPLATES = [
  { key: "entradas", name: "Entradas", sequence: 10 },
  { key: "fuertes", name: "Fuertes", sequence: 20 },
  { key: "postres", name: "Postres", sequence: 30 },
] as const;

export const CATEGORIES: readonly CategorySeed[] = [
  {
    key: "entradas",
    name: "Entradas y Botanas",
    description: "Para abrir apetito y compartir al centro",
    sequence: 10,
    colorToken: "amber",
    courseKey: "entradas",
  },
  {
    key: "tacos",
    name: "Tacos y Aguachiles",
    description: "Mariscos frescos del Pacífico y tacos al comal",
    sequence: 20,
    colorToken: "teal",
    courseKey: "fuertes",
  },
  {
    key: "fuertes",
    name: "Platos Fuertes",
    description: "Brasas, zarandeados y especialidades de la casa",
    sequence: 30,
    colorToken: "coral",
    courseKey: "fuertes",
  },
  {
    key: "bebidas",
    name: "Bebidas y Coctelería",
    description: "Aguas frescas artesanales, cerveza y mezcalitas",
    sequence: 40,
    colorToken: "sky",
    courseKey: null,
  },
  {
    key: "postres",
    name: "Postres",
    description: "Dulces mexicanos hechos en casa",
    sequence: 50,
    colorToken: "rose",
    courseKey: "postres",
  },
];

export const MENU_ITEMS: readonly MenuItemSeed[] = [
  {
    sku: "CM-GUAC",
    categoryKey: "entradas",
    name: "Guacamole con Chicharrón",
    description: "Aguacate Hass machacado en molcajete con chicharrón norteño",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 18500,
    costCents: 5200,
    prepTimeMinutes: 6,
    hasMedicalAllergyWarning: false,
    allergenTags: [],
    isFavorite: true,
    sequence: 10,
    taxCodes: ["IVA_16"],
  },
  {
    sku: "CM-TOST-ATUN",
    categoryKey: "entradas",
    name: "Tostadas de Atún Sellado",
    description: "Láminas de atún aleta azul con poro frito y alioli de chipotle",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 24500,
    costCents: 8400,
    prepTimeMinutes: 8,
    hasMedicalAllergyWarning: true,
    allergenTags: ["pescado", "soya", "ajonjolí"],
    isFavorite: true,
    sequence: 20,
    taxCodes: ["IVA_16"],
  },
  {
    sku: "CM-AGUACHILE",
    categoryKey: "tacos",
    name: "Aguachile Verde de Camarón",
    description: "Camarón crudo curtido en limón, chile serrano, cilantro y pepino",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 29500,
    costCents: 10500,
    prepTimeMinutes: 10,
    hasMedicalAllergyWarning: true,
    allergenTags: ["mariscos"],
    isFavorite: true,
    sequence: 30,
    taxCodes: ["IVA_16"],
  },
  {
    sku: "CM-TACOS-GOB",
    categoryKey: "tacos",
    name: "Tacos Gobernador (3 pzas)",
    description: "Camarón salteado con queso Menonita fundido en tortilla dorada",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 23500,
    costCents: 7800,
    prepTimeMinutes: 10,
    hasMedicalAllergyWarning: true,
    allergenTags: ["mariscos", "lácteos"],
    isFavorite: true,
    sequence: 40,
    taxCodes: ["IVA_16"],
  },
  {
    sku: "CM-TACOS-BAJA",
    categoryKey: "tacos",
    name: "Tacos de Pescado Baja (3 pzas)",
    description: "Pesca del día capeada con col morada y aderezo de la casa",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 21000,
    costCents: 6900,
    prepTimeMinutes: 11,
    hasMedicalAllergyWarning: true,
    allergenTags: ["pescado", "gluten"],
    isFavorite: false,
    sequence: 50,
    taxCodes: ["IVA_16"],
  },
  {
    sku: "CM-PESCADO",
    categoryKey: "fuertes",
    name: "Pescado Zarandeado",
    description: "Huachinango a las brasas con adobo nayarita y arroz blanco",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 42000,
    costCents: 15800,
    prepTimeMinutes: 18,
    hasMedicalAllergyWarning: true,
    allergenTags: ["pescado"],
    isFavorite: true,
    sequence: 60,
    taxCodes: ["IVA_16"],
  },
  {
    sku: "CM-PULPO",
    categoryKey: "fuertes",
    name: "Pulpo a las Brasas",
    description: "Tentáculo de pulpo marinado en recado negro con papas cambray",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 46000,
    costCents: 17500,
    prepTimeMinutes: 16,
    hasMedicalAllergyWarning: true,
    allergenTags: ["mariscos"],
    isFavorite: false,
    sequence: 70,
    taxCodes: ["IVA_16"],
  },
  {
    sku: "CM-HORCHATA",
    categoryKey: "bebidas",
    name: "Agua de Horchata Artesanal",
    description: "Arroz tostado, canela de Ceilán y toque de vainilla de Papantla",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 6500,
    costCents: 1200,
    prepTimeMinutes: 2,
    hasMedicalAllergyWarning: false,
    allergenTags: [],
    isFavorite: true,
    sequence: 80,
    taxCodes: ["IVA_16"],
  },
  {
    sku: "CM-CERVEZA",
    categoryKey: "bebidas",
    name: "Cerveza Artesanal Pacífico Clara",
    description: "Botella 355 ml bien fría con vaso escarchado opcional",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 8500,
    costCents: 2800,
    prepTimeMinutes: 2,
    hasMedicalAllergyWarning: true,
    allergenTags: ["gluten"],
    isFavorite: false,
    sequence: 90,
    taxCodes: ["IEPS_8", "IVA_16"],
    satClaveProdServ: "50202201",
  },
  {
    sku: "CM-MEZCALITA",
    categoryKey: "bebidas",
    name: "Mezcalita de Tamarindo",
    description: "Mezcal espadín artesanal, pulpa de tamarindo y sal de gusano",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 19500,
    costCents: 5400,
    prepTimeMinutes: 4,
    hasMedicalAllergyWarning: false,
    allergenTags: [],
    isFavorite: true,
    sequence: 100,
    taxCodes: ["IEPS_8", "IVA_16"],
    satClaveProdServ: "50202206",
  },
  {
    sku: "CM-FLAN",
    categoryKey: "postres",
    name: "Flan de Cajeta de Celaya",
    description: "Flan horneado con cajeta artesanal y nuez garapiñada",
    itemType: MenuItemType.CONSUMABLE,
    basePriceCents: 14500,
    costCents: 3800,
    prepTimeMinutes: 4,
    hasMedicalAllergyWarning: true,
    allergenTags: ["lácteos", "huevo", "nueces"],
    isFavorite: false,
    sequence: 110,
    taxCodes: ["IVA_16"],
  },
  {
    sku: "CM-COMBO-MAREA",
    categoryKey: "fuertes",
    name: "Combo Mar y Tierra Casa Marea",
    description: "Entrada a elegir + plato fuerte + bebida fresca o cerveza",
    itemType: MenuItemType.COMBO,
    basePriceCents: 49500,
    costCents: 16500,
    prepTimeMinutes: 15,
    hasMedicalAllergyWarning: true,
    allergenTags: ["mariscos", "pescado"],
    isFavorite: true,
    sequence: 120,
    taxCodes: ["IVA_16"],
  },
];
