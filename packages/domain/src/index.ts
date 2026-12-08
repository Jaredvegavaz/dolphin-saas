import Decimal from "decimal.js";
import { z } from "zod";

export const CentsSchema = z.number().int();
export type Cents = z.infer<typeof CentsSchema>;

export function toDecimal(value: Decimal.Value): Decimal {
  return new Decimal(value);
}
