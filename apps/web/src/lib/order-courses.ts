import type { PosOrderSource, TenantTxClient } from "@dolphin/db";
import { isHeldLine, isKitchenLineDone } from "./kitchen-lines";

/** Only a table with somebody serving it waits between courses; the rest goes out together. */
export function servesByCourses(order: { serviceType: string; source: PosOrderSource }): boolean {
  return order.serviceType === "DINE_IN" && (order.source === "POS" || order.source === "WAITER");
}

interface CourseLine {
  id: string;
  courseId: string | null;
  courseFired: boolean | null;
  qty: number;
  completedQty: number;
  kdsItemStatus: string;
}

/**
 * Which courses start cooking by themselves when these lines are sent: the first of them, unless
 * something ordered before it is still being cooked. The others wait for the waiter.
 */
export function pickCoursesToFire(input: {
  /** In serving order. */
  courseIds: readonly string[];
  lines: readonly CourseLine[];
  sentLineIds: readonly string[];
  servesByCourses: boolean;
}): string[] {
  const { courseIds, lines, sentLineIds } = input;
  const sent = lines.filter((line) => sentLineIds.includes(line.id));
  const waiting = courseIds.filter((id) =>
    sent.some((line) => line.courseId === id && line.courseFired === false),
  );
  if (!input.servesByCourses) return waiting;
  const first = waiting[0];
  if (!first) return [];
  const earlier = courseIds.slice(0, courseIds.indexOf(first));
  const isSomethingBefore = lines.some(
    (line) =>
      line.qty > 0 &&
      line.kdsItemStatus !== "CANCELLED" &&
      line.courseId !== null &&
      earlier.includes(line.courseId) &&
      !isKitchenLineDone(line),
  );
  return isSomethingBefore ? [] : [first];
}

async function loadCourseLines(tx: TenantTxClient, orderId: string) {
  const order = await tx.posOrder.findFirst({
    where: { id: orderId },
    select: {
      serviceType: true,
      source: true,
      kdsStatus: true,
      courses: {
        orderBy: [{ index: "asc" }, { createdAt: "asc" }],
        select: { id: true, fired: true },
      },
      lines: {
        select: {
          id: true,
          orderCourseId: true,
          qty: true,
          completedQty: true,
          kdsItemStatus: true,
        },
      },
    },
  });
  if (!order || order.courses.length === 0) return null;
  const firedById = new Map(order.courses.map((course) => [course.id, course.fired]));
  return {
    ...order,
    lines: order.lines.map((line) => ({
      ...line,
      courseId: line.orderCourseId,
      courseFired: line.orderCourseId ? (firedById.get(line.orderCourseId) ?? null) : null,
      qty: Number(line.qty),
      completedQty: Number(line.completedQty),
    })),
  };
}

async function fireCourses(tx: TenantTxClient, courseIds: readonly string[]): Promise<void> {
  if (courseIds.length === 0) return;
  await tx.orderCourse.updateMany({
    where: { id: { in: [...courseIds] } },
    data: { fired: true, firedAt: new Date() },
  });
}

/** Nobody has to tell the kitchen to start with the starters: sending them is enough. */
export async function fireCoursesOnSend(
  tx: TenantTxClient,
  orderId: string,
  sentLineIds: readonly string[],
): Promise<void> {
  const order = await loadCourseLines(tx, orderId);
  if (!order) return;
  await fireCourses(
    tx,
    pickCoursesToFire({
      courseIds: order.courses.map((course) => course.id),
      lines: order.lines,
      sentLineIds,
      servesByCourses: servesByCourses(order),
    }),
  );
}

/** Paid before eating: nobody will come back to ask for the next course. */
export async function fireCoursesOnPayment(tx: TenantTxClient, orderId: string): Promise<void> {
  const order = await loadCourseLines(tx, orderId);
  if (!order || (order.kdsStatus !== "PENDING" && order.kdsStatus !== "IN_PREP")) return;
  const held = order.lines.filter((line) => line.qty > 0 && isHeldLine(line, order.lines));
  await fireCourses(tx, [...new Set(held.flatMap((line) => line.courseId ?? []))]);
}
