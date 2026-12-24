import { z } from "zod";
import { hhmmTimeSchema, isoDateSchema } from "./hr";

const id = (message: string) => z.string().trim().min(1, message);

export const saveLineupShiftSchema = z
  .object({
    employeeId: id("Selecciona un colaborador"),
    shiftDate: isoDateSchema,
    /** Null when the person had no shift that day. */
    assignmentId: id("Turno inválido").nullable(),
    shift: z.union([
      z.object({ scheduleId: id("Horario inválido") }),
      z.object({ startTimeHHMM: hhmmTimeSchema, endTimeHHMM: hhmmTimeSchema }),
    ]),
  })
  .refine(
    ({ shift }) => "scheduleId" in shift || shift.startTimeHHMM !== shift.endTimeHHMM,
    { message: "La hora de salida debe ser distinta a la de entrada" },
  );
export type SaveLineupShiftInput = z.infer<typeof saveLineupShiftSchema>;

export const setLineupKitchenSchema = z.object({
  assignmentId: id("Turno inválido"),
  kitchenStationId: id("Cocina inválida").nullable(),
});
export type SetLineupKitchenInput = z.infer<typeof setLineupKitchenSchema>;

export const removeLineupShiftSchema = z.object({ assignmentId: id("Turno inválido") });
export type RemoveLineupShiftInput = z.infer<typeof removeLineupShiftSchema>;
