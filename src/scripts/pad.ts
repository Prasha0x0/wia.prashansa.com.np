// The last cel: the visitor draws, the sheet before shines through, and a flip shows the result.
import { draw as words } from '../data/copy.ts';
import { type Book, HEIGHT, type Ink, MOST, RUBBER, type Stroke, WIDTH, addSheet, emptyBook, example, isEmpty, read, removeSheet, save } from '../lib/flipbook.ts';
import { type Colour, gif, pencilPalette } from '../lib/gif.ts';

const INKS: readonly Colour[] = [[42, 44, 46], [43, 98, 180], [190, 52, 38]];
const PAPER: Colour = [244, 236, 216];
const RATE = 8;
const css = ([r, g, b]: Colour) => `rgb(${r} ${g} ${b})`;
const KEY = 'table-drawings';

function canvas(width: number, height: number, reads = false): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  return [el, el.getContext('2d', { willReadFrequently: reads })!];
}

/** Pencil lead on rough paper: a pattern with small holes. The same on each visit. */
function lead(colour: Colour): HTMLCanvasElement {
  const [el, pen] = canvas(128, 128);
  const image = pen.createImageData(128, 128);
  let seed = 7;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const grain = seed / 2147483647;
    image.data.set([...colour, grain < 0.2 ? 90 : grain < 0.45 ? 185 : 246], i);
  }
  pen.putImageData(image, 0, 0);
  return el;
}

export class Pad {
  /** The picture of the present sheet, for the cel in the scene. */
  readonly picture: HTMLCanvasElement;
  onChange: () => void = () => {};

  private book: Book;
  private ink: Ink = 0;
  private readonly view: HTMLCanvasElement;
  private readonly pen: CanvasRenderingContext2D;
  private readonly picturePen: CanvasRenderingContext2D;
  private readonly leads: CanvasPattern[];
  private readonly done = new Map<Stroke[], HTMLCanvasElement>();
  private stroke: Stroke | null = null;
  private pointer = -1;
  private before = { x: 0, y: 0, t: 0, w: 7 };
  private timer = 0;
  private frame = 0;
  private asked = 0;
  private readonly root: HTMLElement;
  private readonly chart = new Image();

  constructor(root: HTMLElement) {
    this.root = root;
    this.view = root.querySelector('canvas')!;
    this.view.width = 1200;
    this.view.height = 750;
    this.pen = this.view.getContext('2d')!;
    [this.picture, this.picturePen] = canvas(960, 600);
    this.leads = INKS.map((colour) => this.pen.createPattern(lead(colour), 'repeat')!);
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* No memory. */ }
    this.book = read(saved);
    this.chart.src = root.querySelector('img')!.src;
    void this.chart.decode().then(() => this.show()).catch(() => {});

    this.view.addEventListener('pointerdown', (event) => this.down(event));
    this.view.addEventListener('pointermove', (event) => this.move(event));
    for (const name of ['pointerup', 'pointercancel'] as const) this.view.addEventListener(name, (event) => this.up(event));
    root.querySelectorAll<HTMLInputElement>('[name="pencil"]').forEach((input) => {
      input.addEventListener('change', () => { if (input.checked) this.ink = Number(input.value) as Ink; });
      if (input.checked) this.ink = Number(input.value) as Ink;
    });
    const on = (name: string, run: () => void) => this.button(name).addEventListener('click', run);
    on('add', () => { this.stop(); addSheet(this.book); this.changed(true); });
    on('earlier', () => this.turn(-1));
    on('later', () => this.turn(1));
    on('undo', () => { this.stop(); this.sheet.pop(); this.done.delete(this.sheet); this.changed(); });
    on('remove', () => { this.stop(); removeSheet(this.book); this.changed(true); });
    on('flip', () => { if (this.timer) { this.stop(); this.show(); } else this.flip(); });
    on('example', () => { this.stop(); this.done.clear(); this.book = example(); this.changed(true); this.flip(); });
    on('clear', () => { this.stop(); this.done.clear(); this.book = emptyBook(); this.changed(true); });
    on('save', () => this.export());
    this.show();
  }

  private button(name: string) { return this.root.querySelector<HTMLButtonElement>(`[data-pad="${name}"]`)!; }
  private get sheet(): Stroke[] { return this.book.sheets[this.book.at]!; }

  /* ---- Drawing ---- */
  private place(event: PointerEvent) {
    const box = this.view.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * WIDTH, y: ((event.clientY - box.top) / box.height) * HEIGHT };
  }
  private down(event: PointerEvent): void {
    if (event.button !== 0 || this.pointer !== -1) return;
    event.preventDefault();
    this.stop();
    this.pointer = event.pointerId;
    this.view.setPointerCapture(event.pointerId);
    const { x, y } = this.place(event);
    this.before = { x, y, t: event.timeStamp, w: 7 };
    this.stroke = { ink: this.ink, points: [] };
    this.sheet.push(this.stroke);
    this.add(event);
    this.ask();
  }
  private add(event: PointerEvent): void {
    const { x, y } = this.place(event);
    const far = Math.hypot(x - this.before.x, y - this.before.y);
    if (this.stroke!.points.length && far < 2.5) return;
    // A pen gives its pressure. With a finger or a mouse, a quick line is thinner.
    const speed = far / Math.max(1, event.timeStamp - this.before.t);
    const wish = event.pointerType === 'pen' && event.pressure ? 3 + 13 * event.pressure : 11 - Math.min(6, speed * 1.5);
    const w = this.before.w + (wish - this.before.w) * 0.35;
    this.before = { x, y, t: event.timeStamp, w };
    this.stroke!.points.push(Math.round(x), Math.round(y), Math.round((this.ink === RUBBER ? 56 : w) * 10) / 10);
  }
  private move(event: PointerEvent): void {
    if (event.pointerId !== this.pointer || !this.stroke) return;
    for (const part of event.getCoalescedEvents?.() ?? [event]) this.add(part);
    this.done.delete(this.sheet);
    this.ask();
  }
  private up(event: PointerEvent): void {
    if (event.pointerId !== this.pointer) return;
    this.pointer = -1;
    this.stroke = null;
    this.done.delete(this.sheet);
    this.changed();
  }

  private paint(sheet: Stroke[], pen: CanvasRenderingContext2D, scale: number): void {
    pen.save();
    pen.scale(scale, scale);
    pen.lineCap = pen.lineJoin = 'round';
    for (const { ink, points } of sheet) {
      pen.globalCompositeOperation = ink === RUBBER ? 'destination-out' : 'source-over';
      pen.strokeStyle = pen.fillStyle = ink === RUBBER ? '#000' : this.leads[ink]!;
      if (points.length === 3) {
        pen.beginPath();
        pen.arc(points[0]!, points[1]!, points[2]! / 2 + 1, 0, 7);
        pen.fill();
        continue;
      }
      // Through the middle of each pair of points, so the line has no corners.
      let x = points[0]!, y = points[1]!;
      for (let i = 3; i < points.length; i += 3) {
        const px = points[i - 3]!, py = points[i - 2]!, qx = points[i]!, qy = points[i + 1]!;
        const end = i + 3 >= points.length;
        const mx = end ? qx : (px + qx) / 2, my = end ? qy : (py + qy) / 2;
        pen.lineWidth = points[i + 2]!;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.quadraticCurveTo(px, py, mx, my);
        pen.stroke();
        x = mx;
        y = my;
      }
    }
    pen.restore();
  }

  /** One sheet on clear film. */
  private film(sheet: Stroke[]): HTMLCanvasElement {
    let el = this.done.get(sheet);
    if (!el) {
      let pen: CanvasRenderingContext2D;
      [el, pen] = canvas(960, 600);
      this.paint(sheet, pen, 960 / WIDTH);
      this.done.set(sheet, el);
    }
    return el;
  }
  private tinted(sheet: Stroke[], colour: Colour, pen: CanvasRenderingContext2D, alpha: number): void {
    const [el, own] = canvas(960, 600);
    own.drawImage(this.film(sheet), 0, 0);
    own.globalCompositeOperation = 'source-in';
    own.fillStyle = css(colour);
    own.fillRect(0, 0, 960, 600);
    pen.globalAlpha = alpha;
    pen.drawImage(el, 0, 0, pen.canvas.width, pen.canvas.height);
    pen.globalAlpha = 1;
  }

  private compose(pen: CanvasRenderingContext2D, at: number, skins: boolean): void {
    const { width, height } = pen.canvas;
    pen.fillStyle = css(PAPER);
    pen.fillRect(0, 0, width, height);
    if (this.chart.complete && this.chart.naturalWidth) pen.drawImage(this.chart, 0, 0, width, height);
    const { sheets } = this.book;
    if (skins) {
      if (sheets[at - 2]) this.tinted(sheets[at - 2]!, INKS[2]!, pen, 0.13);
      if (sheets[at - 1]) this.tinted(sheets[at - 1]!, INKS[2]!, pen, 0.36);
      if (sheets[at + 1]) this.tinted(sheets[at + 1]!, INKS[1]!, pen, 0.3);
    }
    pen.drawImage(this.film(sheets[at]!), 0, 0, width, height);
  }

  /* ---- Sheets ---- */
  private ask(): void { this.asked ||= requestAnimationFrame(() => { this.asked = 0; this.compose(this.pen, this.book.at, true); this.hint(); }); }
  private hint(): void { this.root.querySelector<HTMLElement>('[data-pad-hint]')!.hidden = !isEmpty(this.book) || this.book.sheets.length > 1; }

  private show(at = this.book.at, skins = true): void {
    this.compose(this.pen, at, skins);
    const total = this.book.sheets.length;
    this.root.querySelector('[data-pad-count]')!.textContent = words.count.replace('#', String(at + 1)).replace('#', String(total));
    if (skins) {
      this.view.setAttribute('aria-label', words.canvas.replace('#', String(at + 1)).replace('#', String(total)));
      this.button('earlier').disabled = at === 0;
      this.button('later').disabled = at === total - 1;
      this.button('add').disabled = total >= MOST;
      this.button('undo').disabled = !this.sheet.length;
      this.button('remove').disabled = total < 2;
      this.button('flip').disabled = total < 2;
      this.button('save').disabled = this.button('clear').disabled = isEmpty(this.book);
    }
    this.hint();
  }
  private changed(say = false): void {
    this.show();
    if (say) document.getElementById('live')!.textContent = this.view.getAttribute('aria-label');
    this.compose(this.picturePen, this.book.at, false);
    this.onChange();
    try { localStorage.setItem(KEY, save(this.book)); } catch { /* The drawing stays until the page closes. */ }
  }
  /** The scene asks for the picture when it is ready. */
  refresh(): boolean {
    if (isEmpty(this.book)) return false;
    this.compose(this.picturePen, this.book.at, false);
    return true;
  }
  private turn(way: number): void {
    this.stop();
    this.book.at = Math.min(this.book.sheets.length - 1, Math.max(0, this.book.at + way));
    this.changed(true);
  }

  flip(): void {
    this.stop();
    this.root.toggleAttribute('data-flips', true);
    this.button('flip').textContent = words.stop;
    this.frame = 0;
    const run = () => {
      this.show(this.frame, false);
      this.frame = (this.frame + 1) % this.book.sheets.length;
      this.timer = window.setTimeout(run, 1000 / RATE);
    };
    run();
  }
  stop(): void {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = 0;
    this.root.removeAttribute('data-flips');
    this.button('flip').textContent = words.flip;
    this.show();
  }

  /** A GIF of the whole cel, with its punched strip. */
  private export(): void {
    const width = 640, picture = 400, strip = 46, height = picture + strip;
    const [, pen] = canvas(width, height, true);
    const [, sheetPen] = canvas(width, picture);
    const { palette, index } = pencilPalette(PAPER, INKS);
    const frames = this.book.sheets.map((_, at) => {
      this.compose(sheetPen, at, false);
      pen.fillStyle = css(PAPER);
      pen.fillRect(0, 0, width, height);
      pen.drawImage(sheetPen.canvas, 0, 0);
      pen.fillStyle = css(INKS[0]!);
      pen.fillRect(0, picture, width, 2);
      pen.beginPath();
      pen.arc(width / 2, picture + 25, 9, 0, 7);
      pen.roundRect(118, picture + 19, 42, 12, 6);
      pen.roundRect(width - 160, picture + 19, 42, 12, 6);
      pen.fill();
      pen.font = '500 14px Archivo, sans-serif';
      pen.textAlign = 'center';
      pen.fillText(location.hostname, 398, picture + 30);
      pen.fillText(`${at + 1}`, 238, picture + 30);
      const { data } = pen.getImageData(0, 0, width, height);
      const out = new Uint8Array(width * height);
      for (let i = 0; i < out.length; i++) out[i] = index(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!);
      return out;
    });
    const url = URL.createObjectURL(new Blob([gif(width, height, palette, frames, Math.round(100 / RATE))], { type: 'image/gif' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'my-flipbook.gif';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    document.getElementById('live')!.textContent = words.saved;
  }
}
