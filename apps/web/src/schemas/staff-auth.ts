import { z } from "zod";
import { pinCodeSchema } from "./employee";

export const staffPinLoginSchema = z.object({
  restaurantCode: z
    .string()
    .trim()
    .min(2, "Ingresa el código de tu restaurante")
    .max(64, "El código de restaurante es demasiado largo")
    .transform((val) => val.toLowerCase()),
  pin: pinCodeSchema,
});

export type StaffPinLoginInput = z.infer<typeof staffPinLoginSchema>;
