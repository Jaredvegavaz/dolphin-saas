/** Units people say in thousands: nobody asks for 12,000 g of avocado. */
const BIGGER_UNIT: Record<string, string> = { g: "kg", ml: "L" };
/** And nobody asks for 0.35 kg of cilantro. */
const SMALLER_UNIT: Record<string, string> = { kg: "g", L: "ml" };
/** Written-out units take an "s"; abbreviations such as kg do not. */
const WORD_UNITS = new Set(["pieza", "porción", "caja", "botella", "paquete", "lata", "bolsa"]);

const quantityFormat = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

function pluralize(unit: string): string {
  return unit.endsWith("ón") ? `${unit.slice(0, -2)}ones` : `${unit}s`;
}

/** The unit a price is said in, and how many stock units it holds: grams are priced by the kilo. */
export function getPricingUnit(unit: string): { unit: string; factor: number } {
  const bigger = BIGGER_UNIT[unit];
  return bigger ? { unit: bigger, factor: 1000 } : { unit, factor: 1 };
}

/** A quantity the way a cook says it: "12 kg", "72 piezas", "350 g". */
export function describeQuantity(value: string | number, unit = ""): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "0";
  const bigger = BIGGER_UNIT[unit];
  if (bigger && (amount === 0 || Math.abs(amount) >= 1000)) {
    return `${quantityFormat.format(amount / 1000)} ${bigger}`;
  }
  const smaller = SMALLER_UNIT[unit];
  if (smaller && amount !== 0 && Math.abs(amount) < 1) {
    return `${quantityFormat.format(amount * 1000)} ${smaller}`;
  }
  const label = WORD_UNITS.has(unit) && Math.abs(amount) !== 1 ? pluralize(unit) : unit;
  return `${quantityFormat.format(amount)} ${label}`.trimEnd();
}
