import { z } from "zod";

export const deviceUseSchema = z.object({
  use: z.enum(["caja", "cocina", "meseros"], { message: "Elige para qué se usa este equipo" }),
  /** Closes the manager's own session, so the team signs in with their PIN. */
  signOut: z.boolean(),
});

export type DeviceUseInput = z.infer<typeof deviceUseSchema>;
