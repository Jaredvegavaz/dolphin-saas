import { z } from "zod";

const requiredText = (message: string, max: number) =>
  z.string().trim().min(2, message).max(max, `Máximo ${max} caracteres`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .optional()
    .transform((value) => value || null);

const emailField = z
  .string()
  .trim()
  .min(1, "Ingresa tu correo electrónico")
  .max(160, "Máximo 160 caracteres")
  .email("Ingresa un correo electrónico válido")
  .transform((value) => value.toLowerCase());

export const founderApplicationSchema = z.object({
  restaurantName: requiredText("Ingresa el nombre de tu restaurante", 100),
  contactName: requiredText("Ingresa tu nombre", 80),
  phone: z
    .string()
    .trim()
    .transform((value) => value.replace(/\D/g, "").replace(/^52(?=\d{10}$)/, ""))
    .refine((value) => /^\d{10}$/.test(value), "Ingresa tu WhatsApp a 10 dígitos"),
  email: emailField,
  city: requiredText("Ingresa tu ciudad", 80),
  branchCount: z.coerce
    .number({ message: "Ingresa cuántas sucursales tienes" })
    .int("Ingresa un número entero")
    .min(1, "Ingresa al menos 1 sucursal")
    .max(500, "Ingresa un número menor"),
  currentSystem: optionalText(100),
  notes: optionalText(600),
  acceptsTerms: z.literal(true, { message: "Acepta las condiciones para enviar tu solicitud" }),
});
export type FounderApplicationInput = z.input<typeof founderApplicationSchema>;

export const inviteFounderSchema = z.object({ email: emailField });
export type InviteFounderInput = z.input<typeof inviteFounderSchema>;

export const founderStatusSchema = z.object({
  applicationId: z.string().min(1).max(64),
  status: z.enum(["NEW", "CONTACTED", "DECLINED"]),
});
export type FounderStatusInput = z.input<typeof founderStatusSchema>;
