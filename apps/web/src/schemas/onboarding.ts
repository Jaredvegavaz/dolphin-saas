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

export const onboardingStep1Schema = z.object({
  restaurantName: z
    .string()
    .trim()
    .min(2, "El nombre comercial debe tener al menos 2 caracteres")
    .max(80, "El nombre comercial no debe exceder 80 caracteres"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "La ruta debe tener al menos 2 caracteres")
    .max(60, "La ruta no debe exceder 60 caracteres")
    .regex(
      SLUG_REGEX,
      "Usa solo minúsculas, números y guiones (ej. casa-marea)",
    ),
});

export const onboardingStep2Schema = z.object({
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

export const onboardingStep3Schema = z.object({
  managerPin: z
    .string()
    .trim()
    .regex(PIN_REGEX, "El PIN de gerente debe tener entre 4 y 6 dígitos"),
});

export const onboardingSchema = onboardingStep1Schema
  .merge(onboardingStep2Schema)
  .merge(onboardingStep3Schema);

export type OnboardingInput = z.infer<typeof onboardingSchema>;
