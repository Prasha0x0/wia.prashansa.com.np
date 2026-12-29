// The opening as a pure function of the time: a lamp goes on in a dark studio, the pegs drop in, the cels slide in one
// after another, somebody flips through them and the ball bounces, and then the first drawing is ready.
import { type Pose, clamp01, easeOut, pose, smooth } from './stack.ts';

export const DURATION = 13.6;
const PEGS = [1.15, 1.45, 1.75] as const;
const FALL = 0.46;
const LAMP = 0.12;
const FIRST = 3.0;
const SLIDE = 0.95;
const DEAL = 5.1;
const FLIP = 9.35;
const FLIP_TIME = 1.35;
const FLIPS = 2;
const PAINT = 12.15;

export interface OpeningFrame {
  /** Height of each peg above its place. */
  pegs: [number, number, number];
  /** Brightness of the lamp, 0 to 1. */
  lamp: number;
  /** Colour of the lamp: 0 is a cold start in orange, 1 is warm white. */
  warm: number;
  /** 1 when the reader stands far away in the dark room, 0 at the table. */
  away: number;
  /** The place in the stack. It runs from the glass up to the first cel. */
  p: number;
  /** Which drawing the hand shows while it flips, or -1. */
  flip: number;
  /** 0 while the cels carry the ball, 1 when they carry their pictures. */
  picture: number;
  /** How many cels are on the pegs. */
  landed: number;
}

const step = (last: number) => DEAL / Math.max(1, last);
/** When cel i is on the pegs. The last cel comes first. */
export const landing = (i: number, last: number) => FIRST + SLIDE + (last - i) * step(last);

function pegHeight(t: number, start: number): number {
  const s = (t - start) / FALL;
  if (s <= 0) return 2.6;
  if (s < 1) return 2.6 * (1 - s * s);
  // One small jump, then still.
  const after = (s - 1) / 0.55;
  return after < 1 ? 0.1 * 4 * after * (1 - after) : 0;
}

function lampAt(t: number): number {
  const s = t - LAMP;
  if (s <= 0) return 0;
  // Two soft attempts, then the tube holds. There are never more than two changes in one second.
  const tries = 0.4 * Math.max(0, 1 - Math.abs(s - 0.12) / 0.12) + 0.5 * Math.max(0, 1 - Math.abs(s - 0.44) / 0.14);
  return Math.max(tries, 0.6 * smooth(0.56, 0.95, s) + 0.4 * smooth(1.1, 2.7, s));
}

export function openingAt(time: number, last: number): OpeningFrame {
  const t = Math.min(DURATION, Math.max(0, time));
  const along = clamp01((t - landing(last, last)) / DEAL) * Math.max(1, last);
  const whole = Math.floor(along);
  // The stack goes down one step when the next cel lands on it.
  const gone = whole + smooth(0.35, 1, along - whole);
  const f = (t - FLIP) / FLIP_TIME;
  let landed = 0;
  for (let i = 0; i <= last; i++) if (t >= landing(i, last)) landed++;
  return {
    pegs: [pegHeight(t, PEGS[0]), pegHeight(t, PEGS[1]), pegHeight(t, PEGS[2])],
    lamp: lampAt(t),
    warm: smooth(1, FIRST + 1.8, t),
    away: 1 - smooth(0.7, FIRST + 0.5, t),
    p: last < 1 ? 0 : Math.max(0, last - gone),
    flip: f >= 0 && f < FLIPS ? Math.min(last, Math.floor((f % 1) * (last + 1))) : -1,
    picture: smooth(PAINT, DURATION - 0.1, t),
    landed,
  };
}

export interface OpeningPose extends Pose {
  /** Strength of the ball on this cel. */
  ball: number;
}

export function openingPose(i: number, time: number, last: number, frame = openingAt(time, last)): OpeningPose {
  const enter = clamp01((time - (landing(i, last) - SLIDE)) / SLIDE);
  const rest = pose(Math.max(0, i - frame.p));
  const away = 1 - easeOut(enter);
  // Before the flip all drawings shine through each other. During the flip one drawing is strong.
  const strong = frame.flip < 0 ? 0.85 : frame.flip === i ? 1 : 0.13;
  return {
    ...rest,
    x: rest.x + 2.9 * away,
    y: rest.y + 0.75 * away,
    z: rest.z + 0.9 * away,
    turnY: -0.35 * away,
    turnZ: -0.3 * away * (i % 2 ? 1 : 0.6),
    bend: 0.7 * Math.sin(Math.PI * enter),
    paint: rest.paint * frame.picture,
    line: rest.line * frame.picture,
    // While the cels carry the ball, the deepest ones are clear too. The whole bounce must be there.
    alpha: enter > 0 ? (rest.alpha + (Math.max(rest.alpha, frame.flip === i ? 1 : 0.5) - rest.alpha) * (1 - frame.picture)) * Math.min(1, enter * 4) : 0,
    ball: strong * (1 - frame.picture),
  };
}
