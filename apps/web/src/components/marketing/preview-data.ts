export type PreviewModuleId = "mesas" | "cocina" | "cfdi";

export type TableState = "available" | "occupied" | "warning";

export interface SampleTable {
  id: string;
  name: string;
  zone: string;
  guests: number;
  state: TableState;
  stateLabel: string;
  totalMxn: string;
  courses: ReadonlyArray<{
    course: string;
    item: string;
    priceMxn: string;
  }>;
}

export type KdsTicketState = "pending" | "inProgress" | "ready";

export interface SampleKdsTicket {
  id: string;
  folio: string;
  origin: string;
  elapsed: string;
  allergyNote?: string;
  initialState: KdsTicketState;
  lines: readonly string[];
}

export interface SampleRecipeCost {
  id: string;
  dish: string;
  portion: string;
  costMxn: string;
  priceMxn: string;
  foodCostPct: string;
  marginMxn: string;
}

export const INITIAL_TABLES: readonly SampleTable[] = [
  {
    id: "mesa-1",
    name: "Mesa 1",
    zone: "Terraza",
    guests: 0,
    state: "available",
    stateLabel: "Libre",
    totalMxn: "$0.00",
    courses: [],
  },
  {
    id: "mesa-4",
    name: "Mesa 4",
    zone: "Salón principal",
    guests: 4,
    state: "occupied",
    stateLabel: "Ocupada",
    totalMxn: "$740.00",
    courses: [
      { course: "Entradas", item: "Guacamole clásico", priceMxn: "$185.00" },
      { course: "Platos fuertes", item: "2x Tacos de ribeye", priceMxn: "$440.00" },
      { course: "Bebidas", item: "2x Agua de jamaica", priceMxn: "$115.00" },
    ],
  },
  {
    id: "mesa-7",
    name: "Mesa 7",
    zone: "Salón principal",
    guests: 2,
    state: "warning",
    stateLabel: "Cuenta solicitada",
    totalMxn: "$495.00",
    courses: [
      { course: "Platos fuertes", item: "Enchiladas suizas", priceMxn: "$265.00" },
      { course: "Platos fuertes", item: "Sopa de tortilla", priceMxn: "$145.00" },
      { course: "Bebidas", item: "Café de olla", priceMxn: "$85.00" },
    ],
  },
  {
    id: "barra-2",
    name: "Barra 2",
    zone: "Barra",
    guests: 2,
    state: "occupied",
    stateLabel: "Ocupada",
    totalMxn: "$310.00",
    courses: [
      { course: "Entradas", item: "Tostadas de atún", priceMxn: "$210.00" },
      { course: "Bebidas", item: "Limonada mineral", priceMxn: "$100.00" },
    ],
  },
];

export const INITIAL_KDS_TICKETS: readonly SampleKdsTicket[] = [
  {
    id: "kds-104",
    folio: "Comanda #104",
    origin: "Mesa 4",
    elapsed: "06:18",
    allergyNote: "Alergia: nuez",
    initialState: "pending",
    lines: ["2x Tacos de ribeye", "1x Ensalada verde sin nuez"],
  },
  {
    id: "kds-105",
    folio: "Comanda #105",
    origin: "Para llevar",
    elapsed: "03:42",
    initialState: "inProgress",
    lines: ["1x Chilaquiles verdes", "2x Café de olla"],
  },
];

export const SAMPLE_RECIPES: readonly SampleRecipeCost[] = [
  {
    id: "ribeye",
    dish: "Tacos de ribeye",
    portion: "180 g",
    costMxn: "$68.40",
    priceMxn: "$240.00",
    foodCostPct: "28.5%",
    marginMxn: "$171.60",
  },
  {
    id: "chilaquiles",
    dish: "Chilaquiles verdes",
    portion: "320 g",
    costMxn: "$42.00",
    priceMxn: "$175.00",
    foodCostPct: "24.0%",
    marginMxn: "$133.00",
  },
];
