import { describe, expect, it } from "vitest";
import {
  PANEL_REST,
  bandPath,
  bodyPath,
  createEdge,
  edgeAt,
  pushEdge,
  stepEdge,
  surfacePath,
} from "./tide";

const AMPLITUDE = 64;

function run(edge: ReturnType<typeof createEdge>, base: number, seconds: number) {
  for (let step = 0; step < seconds * 120; step += 1) {
    stepEdge(edge, base, step / 120, AMPLITUDE, 45);
  }
}

describe("tide", () => {
  it("carries the edge to the other side and settles there", () => {
    const edge = createEdge(PANEL_REST.right.start, AMPLITUDE);
    run(edge, PANEL_REST.left.start, 3);
    for (const x of edge.position) {
      expect(Math.abs(x - PANEL_REST.left.start)).toBeLessThan(AMPLITUDE * 2);
    }
  });

  it("keeps the outer edge outside the card at rest", () => {
    const start = createEdge(PANEL_REST.left.start, AMPLITUDE);
    const end = createEdge(PANEL_REST.right.end, AMPLITUDE);
    run(start, PANEL_REST.left.start, 5);
    run(end, PANEL_REST.right.end, 5);
    expect(Math.max(...start.position)).toBeLessThan(0);
    expect(Math.min(...end.position)).toBeGreaterThan(1000);
  });

  it("recovers from a push", () => {
    const pushed = createEdge(500, AMPLITUDE);
    const calm = createEdge(500, AMPLITUDE);
    pushEdge(pushed, 0.5, 900);
    run(pushed, 500, 0.1);
    run(calm, 500, 0.1);
    expect(edgeAt(pushed, 0.5) - edgeAt(calm, 0.5)).toBeGreaterThan(5);
    run(pushed, 500, 4);
    run(calm, 500, 4);
    expect(Math.abs(edgeAt(pushed, 0.5) - edgeAt(calm, 0.5))).toBeLessThan(1);
  });

  it("draws closed paths without invalid numbers", () => {
    const edge = createEdge(500, AMPLITUDE);
    for (const path of [
      bodyPath(edge.position, edge.position),
      bandPath(edge.position),
      surfacePath(800, 1, 10),
    ]) {
      expect(path).toMatch(/^M .* Z$/);
      expect(path).not.toMatch(/NaN|undefined/);
    }
  });
});
