import { z } from "zod";
import { POSTAL_CODE_REGEX, TaxZoneInputSchema } from "./onboarding";

export const switchBranchSchema = z.object({
  locationId: z.string().trim().min(1, "Sucursal requerida"),
});

export type SwitchBranchInput = z.infer<typeof switchBranchSchema>;

export const createBranchSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre de la sucursal debe tener al menos 2 caracteres")
    .max(80, "El nombre de la sucursal no debe exceder 80 caracteres"),
  postalCode: z
    .string()
    .trim()
    .regex(POSTAL_CODE_REGEX, "El código postal debe tener 5 dígitos"),
  taxZone: TaxZoneInputSchema,
  address: z
    .string()
    .trim()
    .max(200, "La dirección no debe exceder 200 caracteres")
    .optional()
    .or(z.literal("")),
  phone: z
    .string()
    .trim()
    .max(24, "El teléfono no debe exceder 24 caracteres")
    .optional()
    .or(z.literal("")),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;

export const toggleBranchOpenSchema = z.object({
  locationId: z.string().trim().min(1, "Sucursal requerida"),
  isOpen: z.boolean(),
});

export type ToggleBranchOpenInput = z.infer<typeof toggleBranchOpenSchema>;
