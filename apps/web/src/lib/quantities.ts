/** Units people say in thousands: nobody asks for 12,000 g of avocado. */
const BIGGER_UNIT: Record<string, string> = { g: "kg", ml: "L" };
/** Written-out units take an "s"; abbreviations such as kg do not. */
const WORD_UNITS = new Set(["pieza", "porción", "caja", "botella", "paquete", "lata", "bolsa"]);

const quantityFormat = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

function pluralize(unit: string): string {
  return unit.endsWith("ón") ? `${unit.slice(0, -2)}ones` : `${unit}s`;
}

/** A quantity the way a cook says it: "12 kg", "72 piezas", "350 g". */
export function describeQuantity(value: string | number, unit = ""): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "0";
  const bigger = BIGGER_UNIT[unit];
  if (bigger && Math.abs(amount) >= 1000) {
    return `${quantityFormat.format(amount / 1000)} ${bigger}`;
  }
  const label = WORD_UNITS.has(unit) && Math.abs(amount) !== 1 ? pluralize(unit) : unit;
  return `${quantityFormat.format(amount)} ${label}`.trimEnd();
}
