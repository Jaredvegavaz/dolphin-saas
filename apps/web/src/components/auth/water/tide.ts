/**
 * Damped-spring water surface. Every edge is a row of nodes pulled towards a
 * moving wave and towards their neighbours, so a push travels along the edge.
 * Coordinates live in a 1000 x 1000 box that the SVG stretches to its panel.
 */
export type PanelSide = "left" | "right";

export interface TideEdge {
  position: number[];
  velocity: number[];
}

export const TIDE_SIZE = 1000;
export const TIDE_STEP = 1 / 120;
const NODE_COUNT = 18;
const COUPLING = 210;

/** Resting place of both panel edges; the outer one stays outside the card. */
export const PANEL_REST: Record<
  PanelSide,
  { start: number; end: number; center: number }
> = {
  left: { start: -190, end: 466, center: 218 },
  right: { start: 534, end: 1190, center: 782 },
};

export function waveOffset(index: number, time: number, amplitude: number): number {
  return (
    Math.sin(index * 0.42 + time * 0.9) * amplitude +
    Math.sin(index * 0.95 - time * 0.6) * amplitude * 0.3
  );
}

export function createEdge(base: number, amplitude: number): TideEdge {
  return {
    position: Array.from(
      { length: NODE_COUNT },
      (_, index) => base + waveOffset(index, 0, amplitude),
    ),
    velocity: Array.from({ length: NODE_COUNT }, () => 0),
  };
}

export function stepEdge(
  edge: TideEdge,
  base: number,
  time: number,
  amplitude: number,
  stiffness: number,
): void {
  const { position, velocity } = edge;
  const damping = 1.5 * Math.sqrt(stiffness);
  const previous = [...position];
  for (let index = 0; index < previous.length; index += 1) {
    const x = previous[index] ?? base;
    const above = previous[index - 1] ?? x;
    const below = previous[index + 1] ?? x;
    const target = base + waveOffset(index, time, amplitude);
    const force = stiffness * (target - x) + COUPLING * (above + below - 2 * x);
    const v = velocity[index] ?? 0;
    const nextVelocity = v + (force - damping * v) * TIDE_STEP;
    velocity[index] = nextVelocity;
    position[index] = x + nextVelocity * TIDE_STEP;
  }
}

/** Pushes the nodes around `at` (0 to 1 along the edge). */
export function pushEdge(edge: TideEdge, at: number, impulse: number): void {
  const center = at * (edge.velocity.length - 1);
  edge.velocity.forEach((v, index) => {
    edge.velocity[index] = v + impulse * Math.exp(-((index - center) ** 2) / 4);
  });
}

export function edgeAt(edge: TideEdge, at: number): number {
  const index = Math.round(at * (edge.position.length - 1));
  return edge.position[index] ?? 0;
}

type Axis = "vertical" | "horizontal";

function point(across: number, along: number, axis: Axis): string {
  const [x, y] = axis === "vertical" ? [across, along] : [along, across];
  return `${x.toFixed(1)} ${y.toFixed(1)}`;
}

/** Smooth curve through the midpoints of the nodes, without the first move. */
function curve(nodes: readonly number[], axis: Axis, reverse = false): string {
  const gap = TIDE_SIZE / (nodes.length - 1);
  const points = nodes.map((across, index) => ({ across, along: index * gap }));
  if (reverse) points.reverse();
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return "";
  let path = point(first.across, first.along, axis);
  for (let index = 1; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    if (!current || !next) continue;
    const middle = point(
      (current.across + next.across) / 2,
      (current.along + next.along) / 2,
      axis,
    );
    path += ` Q ${point(current.across, current.along, axis)} ${middle}`;
  }
  return `${path} L ${point(last.across, last.along, axis)}`;
}

export function linePath(nodes: readonly number[], axis: Axis): string {
  return `M ${curve(nodes, axis)}`;
}

/** Closed body of water between two vertical edges. */
export function bodyPath(
  start: readonly number[],
  end: readonly number[],
): string {
  return `M ${curve(start, "vertical")} L ${curve(end, "vertical", true)} Z`;
}

/** Closed body of water that hangs from the top edge, used on phones. */
export function bandPath(bottom: readonly number[]): string {
  return `M 0 0 L ${curve(bottom, "horizontal")} L ${TIDE_SIZE} 0 Z`;
}

/** Closed body of water that fills everything below a horizontal surface. */
export function surfacePath(level: number, time: number, amplitude: number): string {
  const nodes = Array.from(
    { length: NODE_COUNT },
    (_, index) => level + waveOffset(index * 1.9, time, amplitude),
  );
  return `M ${curve(nodes, "horizontal")} L ${TIDE_SIZE} ${TIDE_SIZE} L 0 ${TIDE_SIZE} Z`;
}
