import { z } from "zod";

export const TaxZoneInputSchema = z.enum(["GENERAL_16", "BORDER_8"], {
  message: "Selecciona una zona fiscal válida",
});

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const POSTAL_CODE_REGEX = /^\d{5}$/;
export const PIN_REGEX = /^\d{4,6}$/;

export function slugifyRestaurant(rawName: string): string {
  return rawName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export const onboardingNameSchema = z.object({
  restaurantName: z
    .string()
    .trim()
    .min(2, "Escribe el nombre de tu restaurante")
    .max(80, "El nombre no debe exceder 80 caracteres"),
});

export const onboardingServiceSchema = z.object({
  serviceStyles: z.array(z.enum(["tables", "counter", "delivery"])).min(1, "Elige al menos una"),
});

export const onboardingBranchSchema = z.object({
  locationName: z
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
});

export const onboardingPinSchema = z.object({
  managerPin: z
    .string()
    .trim()
    .regex(PIN_REGEX, "Tu PIN debe tener entre 4 y 6 dígitos"),
});

export const onboardingSchema = onboardingNameSchema
  .merge(onboardingServiceSchema)
  .merge(onboardingBranchSchema)
  .merge(onboardingPinSchema);

export type OnboardingInput = z.infer<typeof onboardingSchema>;
