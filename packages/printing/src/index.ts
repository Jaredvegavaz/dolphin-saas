import { z } from "zod";

export const PaperWidthSchema = z.union([z.literal(58), z.literal(80)]);
export type PaperWidth = z.infer<typeof PaperWidthSchema>;
