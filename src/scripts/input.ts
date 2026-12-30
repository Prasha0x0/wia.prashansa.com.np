// Reads the wheel, a finger and the keys. Pure functions and small state, so that node can test them.

/** One turn of the wheel is one slide. The inertia of a trackpad does not count as a new turn. */
export class WheelGate {
  private sum = 0;
  private last = -Infinity;
  private locked = false;
  private lockedAt = 0;
  private readonly threshold: number;
  private readonly quiet: number;
  private readonly rest: number;

  constructor(threshold = 70, quiet = 150, rest = 620) {
    this.threshold = threshold;
    this.quiet = quiet;
    this.rest = rest;
  }

  /** @returns -1, 0 or 1 */
  push(delta: number, now: number): number {
    const pause = now - this.last;
    this.last = now;
    if (pause > this.quiet) {
      this.sum = 0;
      if (now - this.lockedAt > this.rest) this.locked = false;
    }
    if (this.locked) return 0;
    if (Math.sign(delta) !== Math.sign(this.sum)) this.sum = 0;
    this.sum += delta;
    if (Math.abs(this.sum) < this.threshold) return 0;
    const way = Math.sign(this.sum);
    this.sum = 0;
    this.locked = true;
    this.lockedAt = now;
    return way;
  }

  /** The text scrolled, so this gesture belongs to the text. */
  hold(now: number): void {
    this.sum = 0;
    this.last = now;
    this.locked = true;
    this.lockedAt = now;
  }
}

/** WheelEvent.deltaMode: pixels, lines or pages. */
export function wheelPixels(delta: number, mode: number, page: number): number {
  return mode === 1 ? delta * 18 : mode === 2 ? delta * page : delta;
}

export type Axis = 'none' | 'x' | 'y';
export function axis(dx: number, dy: number, slack = 10): Axis {
  if (Math.hypot(dx, dy) < slack) return 'none';
  return Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
}

/** How far the stack follows the finger, in slides. At both ends it resists. */
export function follow(dx: number, width: number, index: number, last: number): number {
  const way = (-dx / Math.max(1, width)) * 0.95;
  const blocked = (way < 0 && index === 0) || (way > 0 && index === last);
  return blocked ? Math.sign(way) * Math.min(0.08, Math.abs(way) * 0.18) : Math.max(-1, Math.min(1, way));
}

/** The slide after the finger is up. speed is in pixels for each ms. */
export function release(dx: number, speed: number, width: number, index: number, last: number): number {
  const far = Math.abs(dx) > width * 0.2;
  const quick = Math.abs(speed) > 0.45 && Math.sign(speed) === Math.sign(dx) && Math.abs(dx) > 24;
  if (!far && !quick) return index;
  return Math.max(0, Math.min(last, index + (dx < 0 ? 1 : -1)));
}

export type Command = 'next' | 'back' | 'first' | 'last' | 'sheet' | 'full' | 'present' | 'thanks';
export interface Key { key: string; shift: boolean; other: boolean }

/** @param letters false when the reader switched the letter keys off */
export function command({ key, shift, other }: Key, letters: boolean): Command | null {
  if (other) return null;
  switch (key) {
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': return 'next';
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': return 'back';
    case ' ': return shift ? 'back' : 'next';
    case 'Home': return 'first';
    case 'End': return 'last';
  }
  if (!letters || shift) return null;
  switch (key.toLowerCase()) {
    case 'o': return 'sheet';
    case 'f': return 'full';
    case 'p': return 'present';
    case 's': return 'thanks';
  }
  return null;
}
