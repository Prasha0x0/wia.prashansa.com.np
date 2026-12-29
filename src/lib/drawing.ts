// The two pencil drawings of the deck, the first and the last sheet, as SVG. The page shows them as pictures,
// and the scene puts the same files on its cels. The ball stands exactly where the scene draws it.
import { FIELD, ball, onField } from '../scene/bounce.ts';

const W = 1600, H = 1000;
const PAPER = '#f4ecd8', GRAPHITE = '#2a2c2e', BLUE = '#3f6fb8', RED = '#b5352a', BALL = '#e14e2c';
const sx = (x: number) => W / 2 + x * H;
const sy = (y: number) => H / 2 - y * H;
const n = (v: number) => String(Math.round(v * 10) / 10);

/** The field chart: twelve frames inside each other, with a cross. Animators use it to plan the camera. */
function field(): string {
  let out = '';
  for (let i = 2; i <= 12; i += 2) {
    const w = (W - 120) * (i / 12), h = (H - 90) * (i / 12);
    out += `<rect x="${n((W - w) / 2)}" y="${n((H - h) / 2)}" width="${n(w)}" height="${n(h)}" stroke-opacity="${i === 12 ? 0.75 : 0.24}"/>`;
    if (i < 12) out += `<text x="${n(W / 2 + 8)}" y="${n((H - h) / 2 + 22)}" font-size="20" fill="${BLUE}" fill-opacity=".6" stroke="none">${i}</text>`;
  }
  return `<g fill="none" stroke="${BLUE}" stroke-width="2">${out}<path d="M60 ${H / 2}H${W - 60}M${W / 2} 45V${H - 45}" stroke-opacity=".34"/></g>`;
}

/** One ball in pencil: two loose outlines and some hatching. The present drawing is painted, the others are ghosts. */
function pencilBall(i: number, last: number, strong: boolean, label: boolean, ghost = BLUE): string {
  const b = ball(i, last), at = onField(b), r = FIELD.radius * H;
  const x = sx(at.x), y = sy(at.y) - r;
  const turn = -b.angle * 180 / Math.PI;
  const rx = r * b.along, ry = r * b.across;
  const hatch = [-0.1, 0.18, 0.46].map((s) =>
    `M${n(rx * s)} ${n(ry * 0.78 * Math.sqrt(1 - s * s))}L${n(rx * (s + 0.3))} ${n(-ry * 0.1)}`).join('');
  const number = label
    ? `<text x="${n(x)}" y="${n(sy(FIELD.ground) + 58)}" text-anchor="middle" font-size="29" font-weight="${strong ? 700 : 400}" fill="${GRAPHITE}" stroke="none">${i + 1}</text>` +
      `<path d="M${n(x)} ${n(sy(FIELD.ground) + 8)}v18" stroke-width="2.5"/>`
    : '';
  return `<g stroke="${GRAPHITE}" fill="none" stroke-linecap="round">` +
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)})" stroke="${strong ? GRAPHITE : ghost}" stroke-opacity="${strong ? 1 : 0.85}">` +
    `<ellipse rx="${n(rx)}" ry="${n(ry)}" stroke-width="${strong ? 6 : 3.6}" fill="${strong ? BALL : ghost}" fill-opacity="${strong ? 1 : 0.09}"/>` +
    (strong ? `<ellipse cx="${n(-rx * 0.3)}" cy="${n(-ry * 0.36)}" rx="${n(rx * 0.26)}" ry="${n(ry * 0.17)}" fill="#fff" fill-opacity=".5" stroke="none"/>` : '') +
    `<ellipse cx="1.5" cy="-1" rx="${n(rx * 1.03)}" ry="${n(ry * 0.97)}" stroke-width="1.4" transform="rotate(8)"/>` +
    `<path d="${hatch}" stroke-width="2.4"/></g>${number}</g>`;
}

function path(last: number): string {
  let d = '';
  for (let i = 0; i <= 240; i++) {
    const at = onField(ball(i, 240));
    d += `${i ? 'L' : 'M'}${n(sx(at.x))} ${n(sy(at.y) - FIELD.radius * H)}`;
  }
  return last ? `<path d="${d}" fill="none" stroke="${GRAPHITE}" stroke-width="3.5" stroke-dasharray="1 12" stroke-linecap="round"/>` : '';
}

const ground = `<path d="M150 ${n(sy(FIELD.ground))}C520 ${n(sy(FIELD.ground) - 3)} 1040 ${n(sy(FIELD.ground) + 4)} ${W - 150} ${n(sy(FIELD.ground))}" fill="none" stroke="${GRAPHITE}" stroke-width="4" stroke-linecap="round"/>`;

function sheet(content: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Archivo, 'Arial Narrow', Arial, sans-serif">` +
    `<rect width="${W}" height="${H}" fill="${PAPER}"/>${field()}${content}</svg>\n`;
}

export function startDrawing(last: number): string {
  let balls = '';
  // The first drawing is on top of the pile, as on the table.
  for (let i = last; i >= 0; i--) balls += pencilBall(i, last, i === 0, true);
  return sheet(path(last) + ground + balls);
}

/** An empty sheet for the visitor. */
export const drawDrawing = () => sheet('');

export function endDrawing(last: number): string {
  // All drawings before this one, in red pencil.
  let balls = '';
  for (let i = 0; i < last; i++) balls += pencilBall(i, last, false, false, RED);
  // A pencil that somebody put down.
  const pencil = `<g transform="translate(560 228) rotate(-5)" stroke="${GRAPHITE}" stroke-width="4" stroke-linejoin="round">` +
    `<path d="M0 0H560V44H0Z" fill="${BLUE}" fill-opacity=".85"/><path d="M0 15H560M0 30H560" stroke-width="2" stroke-opacity=".5"/>` +
    `<path d="M560 0L640 22L560 44Z" fill="#e2c79a"/><path d="M618 16L640 22L618 28Z" fill="${GRAPHITE}"/>` +
    `<path d="M0 0H-34V44H0Z" fill="#b9b7ae"/><path d="M-34 0H-66V44H-34Z" fill="${RED}" fill-opacity=".8"/></g>`;
  return sheet(path(last) + ground + balls + pencilBall(last, last, true, true) + pencil);
}
