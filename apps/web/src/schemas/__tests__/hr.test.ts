import { describe, expect, it } from "vitest";
import {
  buildPayrollExportCsv,
  computeAttendanceSplit,
  computePayrollGrossEstimateCents,
} from "@dolphin/domain";
import {
  attendanceFilterSchema,
  buildShiftDateTimeBounds,
  bulkValidateAttendanceSchema,
  clockInEmployeeSchema,
  clockOutEmployeeSchema,
  computeNetScheduledMinutes,
  computeShiftDurationMinutes,
  createShiftAssignmentSchema,
  exportPayrollBatchSchema,
  forceCheckoutAttendanceSchema,
  formatMinutesAsHours,
  parseHHMMToMinutes,
  payrollPreviewSchema,
  refuseAttendanceSchema,
  shiftScheduleUpsertSchema,
  updateAttendanceDraftSchema,
  updateEmployeeHourlyRateSchema,
  updateShiftAssignmentStatusSchema,
  validateAttendanceSchema,
} from "../hr";

describe("HR kiosk PIN clock-in & clock-out schemas", () => {
  it("validates 4-to-6 digit PINs and normalizes notes on clock-in", () => {
    const parsed = clockInEmployeeSchema.parse({
      employeeId: " emp_1 ",
      locationId: " loc_1 ",
      pin: " 1234 ",
      notes: "  Entrada turno matutino  ",
    });

    expect(parsed).toEqual({
      employeeId: "emp_1",
      locationId: "loc_1",
      pin: "1234",
      notes: "Entrada turno matutino",
    });

    expect(
      clockInEmployeeSchema.safeParse({
        employeeId: "emp_1",
        locationId: "loc_1",
        pin: "12a4",
      }).success,
    ).toBe(false);

    expect(
      clockInEmployeeSchema.safeParse({
        employeeId: "emp_1",
        locationId: "loc_1",
        pin: "123",
      }).success,
    ).toBe(false);
  });

  it("enforces kiosk breakMinutes within 0..120 and defaults to 0", () => {
    const defaulted = clockOutEmployeeSchema.parse({
      employeeId: "emp_1",
      locationId: "loc_1",
      pin: "456789",
    });
    expect(defaulted.breakMinutes).toBe(0);

    const withBreak = clockOutEmployeeSchema.parse({
      employeeId: "emp_1",
      locationId: "loc_1",
      pin: "4567",
      breakMinutes: "30",
    });
    expect(withBreak.breakMinutes).toBe(30);

    expect(
      clockOutEmployeeSchema.safeParse({
        employeeId: "emp_1",
        locationId: "loc_1",
        pin: "4567",
        breakMinutes: 121,
      }).success,
    ).toBe(false);

    expect(
      clockOutEmployeeSchema.safeParse({
        employeeId: "emp_1",
        locationId: "loc_1",
        pin: "4567",
        breakMinutes: -1,
      }).success,
    ).toBe(false);
  });
});

describe("HR attendance review, approval, and refusal schemas", () => {
  it("validates attendance filter date order and states", () => {
    const ok = attendanceFilterSchema.parse({
      dateFrom: "2026-12-01",
      dateTo: "2026-12-15",
      state: "DRAFT",
    });
    expect(ok.state).toBe("DRAFT");

    expect(
      attendanceFilterSchema.safeParse({
        dateFrom: "2026-12-20",
        dateTo: "2026-12-10",
      }).success,
    ).toBe(false);
  });

  it("validates draft updates, auto-checkout, approvals, bulk validate, and refusal reason", () => {
    expect(
      updateAttendanceDraftSchema.parse({
        attendanceId: "att_1",
        breakMinutes: "45",
        notes: "Comida extendida",
      }).breakMinutes,
    ).toBe(45);

    expect(
      forceCheckoutAttendanceSchema.parse({
        attendanceId: "att_1",
        checkOutAtIso: "2026-12-12T23:30:00.000Z",
        breakMinutes: 30,
      }).breakMinutes,
    ).toBe(30);

    expect(
      validateAttendanceSchema.parse({
        attendanceId: "att_1",
      }).attendanceId,
    ).toBe("att_1");

    expect(
      bulkValidateAttendanceSchema.safeParse({ attendanceIds: [] }).success,
    ).toBe(false);
    expect(
      bulkValidateAttendanceSchema.parse({
        attendanceIds: ["att_1", "att_2"],
      }).attendanceIds,
    ).toHaveLength(2);

    expect(
      refuseAttendanceSchema.safeParse({
        attendanceId: "att_1",
        notes: "no",
      }).success,
    ).toBe(false);
    expect(
      refuseAttendanceSchema.parse({
        attendanceId: "att_1",
        notes: "Marca duplicada",
      }).notes,
    ).toBe("Marca duplicada");
  });
});

describe("HR ShiftSchedule & ShiftAssignment schemas and timezone helpers", () => {
  it("deduplicates and sorts daysOfWeek, supports overnight shifts, and guards break < duration", () => {
    const morning = shiftScheduleUpsertSchema.parse({
      locationId: "loc_roma",
      name: "Matutino",
      startTimeHHMM: "08:00",
      endTimeHHMM: "16:30",
      unpaidBreakMinutes: 30,
      daysOfWeek: [6, 1, 3, 1, 5, 2, 4],
    });
    expect(morning.daysOfWeek).toEqual([1, 2, 3, 4, 5, 6]);
    expect(computeShiftDurationMinutes("08:00", "16:30")).toBe(510);
    expect(computeNetScheduledMinutes("08:00", "16:30", 30)).toBe(480);

    const night = shiftScheduleUpsertSchema.parse({
      locationId: "loc_roma",
      name: "Nocturno",
      startTimeHHMM: "22:00",
      endTimeHHMM: "05:30",
      unpaidBreakMinutes: 30,
      daysOfWeek: [5, 6],
    });
    expect(night.name).toBe("Nocturno");
    expect(computeShiftDurationMinutes("22:00", "05:30")).toBe(450);
    expect(computeNetScheduledMinutes("22:00", "05:30", 30)).toBe(420);

    expect(
      shiftScheduleUpsertSchema.safeParse({
        locationId: "loc_roma",
        name: "Inválido",
        startTimeHHMM: "09:00",
        endTimeHHMM: "09:00",
        unpaidBreakMinutes: 0,
        daysOfWeek: [1],
      }).success,
    ).toBe(false);

    expect(
      shiftScheduleUpsertSchema.safeParse({
        locationId: "loc_roma",
        name: "Descanso excesivo",
        startTimeHHMM: "09:00",
        endTimeHHMM: "10:00",
        unpaidBreakMinutes: 60,
        daysOfWeek: [1],
      }).success,
    ).toBe(false);
  });

  it("maps local Mexico City shift dates and overnight shift bounds to UTC accurately", () => {
    expect(parseHHMMToMinutes("15:30")).toBe(930);
    expect(formatMinutesAsHours(510)).toBe("8.50 h");

    const dayBounds = buildShiftDateTimeBounds(
      "2026-12-12",
      "08:00",
      "16:00",
      "America/Mexico_City",
    );
    expect(dayBounds.shiftDate.toISOString()).toBe("2026-12-12T00:00:00.000Z");
    expect(dayBounds.startsAt.toISOString()).toBe("2026-12-12T14:00:00.000Z");
    expect(dayBounds.endsAt.toISOString()).toBe("2026-12-12T22:00:00.000Z");

    const overnightBounds = buildShiftDateTimeBounds(
      "2026-12-12",
      "22:00",
      "05:30",
      "America/Mexico_City",
    );
    expect(overnightBounds.startsAt.toISOString()).toBe(
      "2026-12-13T04:00:00.000Z",
    );
    expect(overnightBounds.endsAt.toISOString()).toBe(
      "2026-12-13T11:30:00.000Z",
    );

    const assignment = createShiftAssignmentSchema.parse({
      locationId: "loc_roma",
      employeeId: "emp_1",
      scheduleId: "",
      shiftDate: "2026-12-12",
      startTimeHHMM: "08:00",
      endTimeHHMM: "16:30",
      unpaidBreakMinutes: 30,
    });
    expect(assignment.employeeId).toBe("emp_1");

    expect(
      updateShiftAssignmentStatusSchema.parse({
        assignmentId: "asg_1",
        status: "COMPLETED",
      }).status,
    ).toBe("COMPLETED");
  });
});

describe("HR Payroll preview, CSV export, and hourly rate schemas", () => {
  it("validates payroll period, multiplier, metadata, and hourly rate bounds", () => {
    const preview = payrollPreviewSchema.parse({
      periodStart: "2026-12-01",
      periodEnd: "2026-12-15",
      onlyValidated: true,
      overtimeMultiplier: 2,
    });
    expect(preview.overtimeMultiplier).toBe(2);

    expect(
      payrollPreviewSchema.safeParse({
        periodStart: "2026-12-16",
        periodEnd: "2026-12-01",
      }).success,
    ).toBe(false);

    const exported = exportPayrollBatchSchema.parse({
      periodStart: "2026-12-01",
      periodEnd: "2026-12-15",
      includeBom: true,
      employeeMetadata: [
        {
          employeeId: "emp_1",
          rfc: "LOHM9001011A2",
          curp: "LOHM900101MDFLR09",
          nss: "01957812345",
        },
      ],
    });
    expect(exported.employeeMetadata).toHaveLength(1);

    expect(
      updateEmployeeHourlyRateSchema.parse({
        employeeId: "emp_1",
        hourlyRatePesos: 125.5,
      }).hourlyRatePesos,
    ).toBe(125.5);
  });

  it("integrates scheduled net minutes with @dolphin/domain split and CSV export", () => {
    const scheduledMinutes = computeNetScheduledMinutes("08:00", "16:30", 30);
    const split = computeAttendanceSplit({
      checkInAt: "2026-12-12T14:00:00.000Z",
      checkOutAt: "2026-12-12T23:30:00.000Z", // 570m total
      breakMinutes: 30,
      scheduledMinutes,
    });
    expect(split.workedMinutes).toBe(540);
    expect(split.regularMinutes).toBe(480);
    expect(split.overtimeMinutes).toBe(60);

    const gross = computePayrollGrossEstimateCents({
      regularMinutes: split.regularMinutes,
      overtimeMinutes: split.overtimeMinutes,
      hourlyRateCents: 12000,
    });
    expect(gross).toBe(120000);

    const csv = buildPayrollExportCsv(
      [
        {
          employeeId: "emp_1",
          employeeCode: "CM-CSH-01",
          fullName: "Sofía Mendoza",
          rfc: "mems920514abc",
          regularMinutes: split.regularMinutes,
          overtimeMinutes: split.overtimeMinutes,
          hourlyRateCents: 12000,
          tipsCents: 9000,
          grossEstimateCents: gross,
        },
      ],
      { includeBom: true, lineEnding: "\r\n" },
    );

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain(
      "CM-CSH-01,Sofía Mendoza,MEMS920514ABC,,,,8.00,1.00,9.00,120.00,1200.00,90.00,1290.00",
    );
  });
});
