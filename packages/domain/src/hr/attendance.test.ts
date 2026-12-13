import { describe, expect, it } from "vitest";
import {
  AttendanceError,
  DEFAULT_DAILY_SCHEDULED_MINUTES,
  buildPayrollExportCsv,
  computeAttendanceSplit,
  computePayrollGrossEstimateCents,
  escapeCsvCell,
} from "../index";

describe("hr/attendance & payroll CSV engine", () => {
  describe("computeAttendanceSplit", () => {
    it("splits regular and overtime minutes using 480m Mexican daily fallback", () => {
      const split = computeAttendanceSplit({
        checkInAt: "2026-12-10T09:00:00Z",
        checkOutAt: "2026-12-10T19:00:00Z", // 600 min
        breakMinutes: 60,
      });

      expect(split).toEqual({
        totalMinutes: 600,
        breakMinutes: 60,
        workedMinutes: 540,
        scheduledMinutes: DEFAULT_DAILY_SCHEDULED_MINUTES,
        regularMinutes: 480,
        overtimeMinutes: 60,
        regularHoursDecimal: "8.00",
        overtimeHoursDecimal: "1.00",
        workedHoursDecimal: "9.00",
      });
    });

    it("supports custom scheduledMinutes including 0m rest-day shift", () => {
      const nightShift = computeAttendanceSplit({
        checkInAt: new Date("2026-12-10T22:00:00Z"),
        checkOutAt: new Date("2026-12-11T05:30:00Z"), // 450m
        breakMinutes: 30,
        scheduledMinutes: 420,
      });
      expect(nightShift.regularMinutes).toBe(420);
      expect(nightShift.overtimeMinutes).toBe(0);

      const restDay = computeAttendanceSplit({
        checkInAt: "2026-12-10T10:00:00Z",
        checkOutAt: "2026-12-10T14:00:00Z",
        breakMinutes: 0,
        scheduledMinutes: 0,
      });
      expect(restDay.regularMinutes).toBe(0);
      expect(restDay.overtimeMinutes).toBe(240);
    });

    it("rejects invalid dates and breakMinutes outside 0 <= breakMinutes < totalMinutes", () => {
      expect(() =>
        computeAttendanceSplit({
          checkInAt: "2026-12-10T10:00:00Z",
          checkOutAt: "2026-12-10T09:00:00Z",
        })
      ).toThrow(AttendanceError);

      expect(() =>
        computeAttendanceSplit({
          checkInAt: "2026-12-10T10:00:00Z",
          checkOutAt: "2026-12-10T11:00:00Z",
          breakMinutes: 60,
        })
      ).toThrow(/0 <= breakMinutes < totalMinutes/);

      expect(() =>
        computeAttendanceSplit({
          checkInAt: "2026-12-10T10:00:00Z",
          checkOutAt: "2026-12-10T11:00:00Z",
          breakMinutes: -5,
        })
      ).toThrow(/0 <= breakMinutes < totalMinutes/);

      expect(() =>
        computeAttendanceSplit({
          checkInAt: "not-a-date",
          checkOutAt: "2026-12-10T11:00:00Z",
        })
      ).toThrow(AttendanceError);
    });
  });

  describe("buildPayrollExportCsv", () => {
    it("formats hours, gross pay estimate (2x LFT overtime), tips, and preserves leading zeros", () => {
      expect(
        computePayrollGrossEstimateCents({
          regularMinutes: 480,
          overtimeMinutes: 90,
          hourlyRateCents: 10000, // $100.00/hr
        })
      ).toBe(110000); // 8h*$100 + 1.5h*$200 = $800 + $300 = $1,100.00

      const csv = buildPayrollExportCsv([
        {
          employeeId: "emp_1",
          employeeCode: "0042",
          fullName: "María López Hernández",
          rfc: "lohm9001011a2",
          curp: "lohm900101mdflr09",
          nss: "01957812345",
          department: "Cocina",
          regularMinutes: 480,
          overtimeMinutes: 90,
          hourlyRateCents: 10000,
          tipsCents: 25000,
        },
      ]);

      const lines = csv.split("\n");
      expect(lines).toHaveLength(2);
      expect(lines[0]).toBe(
        "codigo_empleado,nombre_completo,rfc,curp,nss,departamento,horas_regulares,horas_extra,horas_totales,salario_hora_mxn,ingreso_bruto_estimado_mxn,propinas_mxn,total_percepciones_mxn"
      );
      expect(lines[1]).toBe(
        "0042,María López Hernández,LOHM9001011A2,LOHM900101MDFLR09,01957812345,Cocina,8.00,1.50,9.50,100.00,1100.00,250.00,1350.00"
      );
    });

    it("neutralizes formula injection and escapes RFC 4180 commas/quotes in names and IDs", () => {
      expect(escapeCsvCell("=CMD('calc')")).toBe("'=CMD('calc')");
      expect(escapeCsvCell('+1+1,"test"')).toBe('"\'+1+1,""test"""');

      const csv = buildPayrollExportCsv(
        [
          {
            employeeId: "emp_2",
            fullName: '=HYPERLINK("http://evil"), "Chef"',
            rfc: "+ABC0101011A1",
            curp: "-CURP01",
            nss: "@01234567890",
            regularMinutes: 240,
            overtimeMinutes: 0,
            hourlyRateCents: 8000,
            tipsCents: 0,
          },
        ],
        { includeBom: true, lineEnding: "\r\n" }
      );

      expect(csv.startsWith("\uFEFF")).toBe(true);
      const rows = csv.slice(1).split("\r\n");
      expect(rows[1]).toContain('"\'=HYPERLINK(""http://evil""), ""Chef"""');
      expect(rows[1]).toContain("'+ABC0101011A1");
      expect(rows[1]).toContain("'-CURP01");
      expect(rows[1]).toContain("'@01234567890");
    });
  });
});
