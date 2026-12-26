import { z } from "zod";

export const upsertKitchenStationSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    name: z
      .string()
      .trim()
      .min(2, "Escribe un nombre de al menos 2 letras")
      .max(40, "Usa un nombre de 40 letras o menos"),
    printerId: z.string().trim().min(1).nullable().default(null),
    categoryIds: z.array(z.string().trim().min(1)).max(200).default([]),
    workMode: z.enum(["TEAM", "TEAM_NAMED", "SELF_ASSIGN", "AUTO_ASSIGN"]).default("TEAM"),
    usesScreen: z.boolean().default(true),
    isActive: z.boolean().default(true),
  })
  .refine((kitchen) => kitchen.usesScreen || kitchen.printerId !== null, {
    message: "Elige la impresora de esta cocina",
    path: ["printerId"],
  });

export const setKitchenScreensSchema = z.object({ usesScreens: z.boolean() });

export type SetKitchenScreensInput = z.infer<typeof setKitchenScreensSchema>;

export type UpsertKitchenStationInput = z.infer<typeof upsertKitchenStationSchema>;
