import { describe, expect, it } from "vitest";
import { pickCoursesToFire, servesByCourses } from "../order-courses";

const COURSES = ["entradas", "fuertes", "postres"];

function line(id: string, courseId: string, { fired = false, done = false } = {}) {
  return {
    id,
    courseId,
    courseFired: fired,
    qty: 1,
    completedQty: done ? 1 : 0,
    kdsItemStatus: done ? "READY" : "IN_PREP",
  };
}

const pick = (lines: ReturnType<typeof line>[], sentLineIds: string[], byCourses = true) =>
  pickCoursesToFire({ courseIds: COURSES, lines, sentLineIds, servesByCourses: byCourses });

describe("pickCoursesToFire", () => {
  it("starts with the starters and leaves the main dishes waiting", () => {
    const lines = [line("arrachera", "fuertes"), line("sopa", "entradas")];
    expect(pick(lines, ["arrachera", "sopa"])).toEqual(["entradas"]);
  });

  it("starts the main dishes when nobody ordered starters", () => {
    expect(pick([line("arrachera", "fuertes")], ["arrachera"])).toEqual(["fuertes"]);
  });

  it("starts a later round by itself once what came before is ready", () => {
    const main = line("arrachera", "fuertes");
    const ready = line("sopa", "entradas", { fired: true, done: true });
    expect(pick([ready, main], ["arrachera"])).toEqual(["fuertes"]);
    const cooking = line("sopa", "entradas", { fired: true });
    expect(pick([cooking, main], ["arrachera"])).toEqual([]);
  });

  it("does not hold back anything that goes out together", () => {
    const lines = [line("arrachera", "fuertes"), line("sopa", "entradas")];
    expect(pick(lines, ["arrachera", "sopa"], false)).toEqual(["entradas", "fuertes"]);
    expect(servesByCourses({ serviceType: "TAKEOUT", source: "POS" })).toBe(false);
    expect(servesByCourses({ serviceType: "DINE_IN", source: "MOBILE_QR" })).toBe(false);
    expect(servesByCourses({ serviceType: "DINE_IN", source: "WAITER" })).toBe(true);
  });
});
