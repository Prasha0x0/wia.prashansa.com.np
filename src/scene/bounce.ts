// The bouncing ball, the first exercise of every animator. Each slide of the deck is one drawing of it,
// so the scene, the drawing on the first cel, the navigation and the exposure sheet all use this one curve.

export interface Ball {
  /** Way along the ground, 0 to 1. */
  x: number;
  /** Height above the ground, 0 to 1. */
  y: number;
  /** Half axes, where 1 is the ball at rest. The first one lies along the angle. */
  along: number;
  across: number;
  /** Direction of travel in radians, counter-clockwise from the ground. */
  angle: number;
}

/** From, to, height. The first arc starts at its top, the last one ends at rest. */
const ARCS = [
  [-0.22, 0.22, 1],
  [0.22, 0.58, 0.6],
  [0.58, 0.84, 0.3],
  [0.84, 1, 0.1],
] as const;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function height(u: number): number {
  for (const [from, to, top] of ARCS) {
    if (u > to) continue;
    const s = (2 * (u - from)) / (to - from) - 1;
    return Math.max(0, top * (1 - s * s));
  }
  return 0;
}

/** Drawing number i of a bounce that has `last` + 1 drawings. */
export function ball(i: number, last: number): Ball {
  const u = clamp(i / Math.max(1, last), 0, 1);
  const y = height(u);
  if (u >= 1) return { x: 1, y: 0, along: 1, across: 1, angle: 0 };
  const e = 0.004;
  const from = Math.max(0, u - e), to = Math.min(1, u + e);
  const rise = (height(to) - height(from)) / (to - from);
  const contact = Math.min(...ARCS.slice(0, -1).map(([, hit]) => Math.abs(u - hit)));
  // On the ground the ball is flat. Just before and after it, the ball is long and points along its way.
  if (contact < 0.018) return { x: u, y, along: 1.24, across: 0.78, angle: 0 };
  const stretch = clamp(Math.abs(rise) / 9, 0, 1) * 0.24;
  return { x: u, y, along: 1 + stretch, across: 1 / (1 + stretch), angle: Math.atan2(rise * 0.53, 1) };
}

/** Where the ball stands in the picture area of a cel. The picture is 1.6 x 1 units with its centre at 0, 0. */
export const FIELD = { left: -0.6, width: 1.2, ground: -0.33, rise: 0.6, radius: 0.068 } as const;

export function onField(b: Ball): { x: number; y: number } {
  return { x: FIELD.left + FIELD.width * b.x, y: FIELD.ground + FIELD.rise * b.y };
}
