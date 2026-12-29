// The drawings of the visitor: sheets of pencil strokes. No canvas in here, so node can test it.
import { FIELD, ball, onField } from '../scene/bounce.ts';

/** The sheet is 1600 x 1000 units, like the pictures of the projects. */
export const WIDTH = 1600, HEIGHT = 1000;
export const MOST = 16;
export type Ink = 0 | 1 | 2 | 3;
export const RUBBER: Ink = 3;
/** points: x, y, width, x, y, width ... as whole numbers */
export interface Stroke { ink: Ink; points: number[] }
export interface Book { sheets: Stroke[][]; at: number }

export const emptyBook = (): Book => ({ sheets: [[]], at: 0 });
export const isEmpty = (book: Book) => book.sheets.every((sheet) => !sheet.length);

/** A new sheet after the present one. */
export function addSheet(book: Book): boolean {
  if (book.sheets.length >= MOST) return false;
  book.sheets.splice(book.at + 1, 0, []);
  book.at++;
  return true;
}

export function removeSheet(book: Book): void {
  book.sheets.splice(book.at, 1);
  if (!book.sheets.length) book.sheets.push([]);
  book.at = Math.min(book.at, book.sheets.length - 1);
}

export function save(book: Book): string {
  return JSON.stringify({ v: 1, at: book.at, sheets: book.sheets.map((sheet) => sheet.map(({ ink, points }) => [ink, points])) });
}

/** Reads a saved book. Anything strange gives an empty one. */
export function read(text: string | null): Book {
  try {
    const raw = JSON.parse(text ?? '');
    if (raw.v !== 1 || !Array.isArray(raw.sheets) || !raw.sheets.length || raw.sheets.length > MOST) return emptyBook();
    const sheets: Stroke[][] = raw.sheets.map((sheet: unknown[]) => sheet.map((stroke) => {
      const [ink, points] = stroke as [Ink, number[]];
      if (![0, 1, 2, 3].includes(ink) || !Array.isArray(points) || points.length % 3 || !points.every(Number.isFinite)) throw new Error('stroke');
      return { ink, points };
    }));
    const at = Number.isInteger(raw.at) ? Math.min(sheets.length - 1, Math.max(0, raw.at)) : 0;
    return { sheets, at };
  } catch { return emptyBook(); }
}

/** An example to start from: the bouncing ball in 12 drawings, with a face that is surprised at each landing. */
export function example(count = 12): Book {
  const last = count - 1;
  const sheets = Array.from({ length: count }, (_, i) => {
    const b = ball(i, last), at = onField(b), r = FIELD.radius * HEIGHT * 1.35;
    const ground = HEIGHT / 2 - FIELD.ground * HEIGHT;
    const cx = WIDTH / 2 + at.x * HEIGHT, cy = HEIGHT / 2 - at.y * HEIGHT - r * b.across;
    const s = Math.sin(-b.angle), c = Math.cos(-b.angle);
    const on = (x: number, y: number) => {
      const px = x * r * b.along, py = y * r * b.across;
      return [Math.round(cx + c * px - s * py), Math.round(cy + s * px + c * py)] as const;
    };
    const round = (turns: number, size: number, from: number, width: number, x = 0, y = 0) => {
      const points: number[] = [];
      for (let k = 0; k <= 40 * turns; k++) {
        const a = from + (k / 40) * Math.PI * 2;
        const wobble = 1 + 0.018 * Math.sin(k * 1.7 + i * 2);
        points.push(...on(x + Math.cos(a) * size * wobble, y + Math.sin(a) * size * wobble), width);
      }
      return points;
    };
    const flat = b.along > 1.1 && b.angle === 0;
    const line: number[] = [];
    for (let x = 190; x <= WIDTH - 190; x += 60) line.push(x, Math.round(ground + 5 + 2 * Math.sin(x * 0.02 + i)), 6);
    const sheet: Stroke[] = [
      { ink: 0, points: line },
      { ink: 2, points: round(2.1, 1, i, 9) },
      { ink: 0, points: round(1, 0.1, 0, 10, -0.05, -0.25) },
      { ink: 0, points: round(1, 0.1, 0, 10, 0.45, -0.25) },
      { ink: 0, points: round(1, flat ? 0.17 : 0.07, 0, 7, 0.2, 0.3) },
    ];
    return sheet;
  });
  return { sheets, at: 0 };
}
