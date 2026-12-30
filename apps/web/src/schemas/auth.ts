import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Ingresa tu correo electrónico")
    .email("Ingresa un correo electrónico válido")
    .transform((val) => val.toLowerCase()),
  password: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres")
    .max(128, "La contraseña no debe exceder 128 caracteres"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Ingresa tu nombre completo")
      .max(80, "El nombre no debe exceder 80 caracteres"),
    email: z
      .string()
      .trim()
      .min(1, "Ingresa tu correo electrónico")
      .email("Ingresa un correo electrónico válido")
      .transform((val) => val.toLowerCase()),
    password: z
      .string()
      .min(8, "La contraseña debe tener al menos 8 caracteres")
      .max(128, "La contraseña no debe exceder 128 caracteres"),
    confirmPassword: z.string().min(1, "Confirma tu contraseña"),
    invitationCode: z
      .string()
      .trim()
      .min(1, "Ingresa tu código de invitación")
      .max(40, "Revisa tu código de invitación"),
    // No account exists without it, so its creation date tells which texts were accepted.
    acceptsTerms: z.literal(true, {
      message: "Para crear tu cuenta necesitas aceptar los términos",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Las contraseñas no coinciden",
  });

export type RegisterInput = z.infer<typeof registerSchema>;
