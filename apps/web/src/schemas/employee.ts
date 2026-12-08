import { z } from "zod";
import { PIN_REGEX } from "./onboarding";

export const EmployeePosRoleInputSchema = z.enum(
  ["MANAGER", "CASHIER", "RESTRICTIVE", "SUPERVISED", "KITCHEN"],
  {
    message: "Selecciona un rol operativo válido",
  },
);

export const pinCodeSchema = z
  .string()
  .trim()
  .regex(PIN_REGEX, "El PIN debe tener entre 4 y 6 dígitos numéricos");

export const createEmployeeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(80, "El nombre no debe exceder 80 caracteres"),
  posRole: EmployeePosRoleInputSchema,
  locationId: z.string().trim().min(1, "Selecciona una sucursal"),
  pin: pinCodeSchema,
  email: z
    .string()
    .trim()
    .email("Ingresa un correo electrónico válido")
    .optional()
    .or(z.literal("")),
  phone: z
    .string()
    .trim()
    .max(24, "El teléfono no debe exceder 24 caracteres")
    .optional()
    .or(z.literal("")),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

export const resetEmployeePinSchema = z.object({
  employeeId: z.string().trim().min(1, "Empleado requerido"),
  pin: pinCodeSchema,
});

export type ResetEmployeePinInput = z.infer<typeof resetEmployeePinSchema>;

export const toggleEmployeeActiveSchema = z.object({
  employeeId: z.string().trim().min(1, "Empleado requerido"),
  isActive: z.boolean(),
});

export type ToggleEmployeeActiveInput = z.infer<
  typeof toggleEmployeeActiveSchema
>;

export const switchOperatorPinSchema = z.object({
  pin: pinCodeSchema,
  locationId: z.string().trim().min(1).optional(),
});

export type SwitchOperatorPinInput = z.infer<typeof switchOperatorPinSchema>;
