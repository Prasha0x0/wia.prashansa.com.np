// Where each cel is, as a pure function of the place in the stack. No three.js in here, so node can test it.
//
// p is the place of the reader: 0 is the first slide, 1.5 is half way from slide 1 to slide 2.
// d = i - p is the distance of cel i. Cels with d > 0 still lie on the pegs, deeper in the stack and drawn in blue pencil.
// The cel with d = 0 is inked and painted. Cels with d < 0 were lifted off and lie beside the table, in red pencil.

export const PICTURE = { width: 1.6, height: 1 } as const;
/** The cel around the picture. The strip with the peg holes is at the bottom. */
export const CEL = { width: 1.84, top: 0.6, bottom: -0.78, strip: 0.19, pegY: -0.665, slotX: 0.56 } as const;
/** Distance from one cel to the next, along the pegs. */
export const GAP = 0.42;
/** A deep stack gets denser towards the glass, so the light of the table is near enough to shine through it. */
const DEEPEST = 1.9;
export const depth = (d: number) => DEEPEST * (1 - Math.exp((-d * GAP) / DEEPEST));
/** Distance from the camera to the front cel. */
export const DISTANCE = 5.2;

export interface Pose {
  x: number;
  y: number;
  z: number;
  turnY: number;
  turnZ: number;
  /** How far the free end of the sheet curls towards the camera. */
  bend: number;
  /** 0 is a pencil drawing, 1 is the painted cel. */
  paint: number;
  /** Strength of the pencil lines. */
  line: number;
  /** -1 is red (before), 1 is blue (after). */
  tint: number;
  alpha: number;
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * One step has two parts. First the front cel goes away and the stack comes up. Then the new cel lies still, a while as
 * a blue drawing, and only then the paint comes. SEAT is where the first part ends.
 */
const SEAT = 0.6;
export const seat = (p: number) => Math.floor(p) + smooth(0, SEAT, p - Math.floor(p));

/** @param aside how far a lifted cel moves to the left, in units */
export function pose(d: number, aside = 1.74): Pose {
  if (d >= 0) {
    // How far this step has come, from the distance alone.
    const come = Math.ceil(d) - d;
    return {
      x: 0, y: 0, z: -depth(Math.ceil(d) - smooth(0, SEAT, come)), turnY: 0, turnZ: 0, bend: 0,
      paint: d >= 1 ? 0 : smooth(0.66, 1, come) + (d === 0 ? 1 : 0),
      // The next drawing is clear. The ones under it step back, so that it can be seen alone before the paint comes.
      line: d === 0 ? 0 : d <= 1 ? 1 - smooth(0.8, 1, come) : (1 - 0.74 * smooth(1, 1.34, d)) / (1 + 0.35 * Math.max(0, d - 1.34)),
      tint: 1,
      alpha: d <= 1 ? 1 : clamp01(1 / (1 + 0.3 * (d - 1))) * (1 - smooth(6.5, 9, d)),
    };
  }
  const lift = -d;
  const first = Math.min(1, lift / (SEAT + 0.06));
  // First straight up, off the pegs. Then over to the side in a low arc.
  const up = smooth(0, 0.32, first);
  const over = easeInOut(clamp01((first - 0.14) / 0.86));
  const later = Math.max(0, lift - 1);
  return {
    x: -aside * over - 0.5 * later,
    y: 0.2 * Math.sin(Math.PI * over) - 0.12 * over - 0.05 * later,
    z: 0.24 * up + 0.16 * over + 0.05 * later,
    turnY: 0.42 * Math.sin(Math.PI * over),
    turnZ: 0.075 * over + 0.05 * later,
    bend: Math.sin(Math.PI * Math.min(1, first * 1.12)) * 0.85,
    paint: 1 - smooth(0.3, 0.8, first),
    line: smooth(0.2, 0.65, first),
    tint: -1,
    alpha: (1 - 0.3 * smooth(0.6, 1, first)) * (1 - smooth(0.2, 1.1, later)),
  };
}

/** The glass lies under the last cel. At the end of the deck the reader has reached it. */
export function tableDepth(p: number, last: number): number {
  return -(depth(Math.max(0, last - seat(p))) + 0.09);
}

export interface Rect { left: number; top: number; width: number; height: number }

/**
 * A lens with shift, like a view camera. The front cel fills the picture frame of the page exactly and stays a true
 * rectangle, and the stack behind it runs up and to the right. Returns the frustum at the distance of the front cel.
 */
export function lens(rect: Rect, view: { width: number; height: number }, eye: { x: number; y: number }) {
  const unit = rect.width / PICTURE.width;
  const left = -PICTURE.width / 2 - rect.left / unit;
  const top = PICTURE.height / 2 + rect.top / unit;
  return {
    left: left - eye.x, right: left + view.width / unit - eye.x,
    top: top - eye.y, bottom: top - view.height / unit - eye.y,
  };
}

/** One whole step takes its time: lift, look at the blue drawing, paint. Forward from 0 to 1, for a time from 0 to 1. */
export function travel(t: number): number {
  const ease = (v: number) => v * v * (3 - 2 * v);
  if (t < 0.45) return 0.61 * ease(t / 0.45);
  if (t < 0.66) return 0.61 + 0.05 * ((t - 0.45) / 0.21);
  return 0.66 + 0.34 * ease(Math.min(1, (t - 0.66) / 0.34));
}
export const STEP = 2100;

/** Time for a move, in ms. A long way is a quick riffle through the stack, not many slow steps. */
export function moveTime(steps: number): number {
  const n = Math.abs(steps);
  return n <= 0 ? 0 : n === 1 ? STEP : Math.min(2300, 900 + 120 * n);
}
