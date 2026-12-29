import { z } from "zod";
import { PASTE_UNITS } from "@/lib/recipe-paste";

export const importMenuSchema = z.object({
  dishes: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(120),
        priceCents: z.number().int().min(0).max(100_000_000),
        category: z.string().trim().min(1).max(80).nullable(),
        description: z.string().trim().max(500).nullable(),
      }),
    )
    .min(1, "Pega al menos un platillo")
    .max(500, "Pega hasta 500 platillos a la vez"),
});

export type ImportMenuInput = z.infer<typeof importMenuSchema>;

export const importRecipesSchema = z.object({
  recipes: z
    .array(
      z.object({
        dish: z.string().trim().min(2).max(120),
        lines: z
          .array(
            z.object({
              ingredient: z.string().trim().min(2).max(120),
              qty: z.string().regex(/^\d{1,8}(\.\d+)?$/, "Cantidad inválida"),
              unit: z.enum(PASTE_UNITS),
            }),
          )
          .min(1)
          .max(60),
      }),
    )
    .min(1, "Pega al menos una receta")
    .max(60, "Pega hasta 60 recetas a la vez"),
});

export type ImportRecipesInput = z.infer<typeof importRecipesSchema>;
