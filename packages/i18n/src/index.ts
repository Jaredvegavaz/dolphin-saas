import { z } from "zod";

export const LocaleSchema = z.enum(["es-MX", "en"]);
export type Locale = z.infer<typeof LocaleSchema>;
export const DEFAULT_LOCALE: Locale = "es-MX";
