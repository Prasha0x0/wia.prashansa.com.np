// Brings the scene to the page after the first paint, and draws only when something changes.
// Without a usable graphics card nothing happens here, and the page shows its pictures itself.
import type { Table } from '../scene/table.ts';
import type { Probe } from '../scene/gl-probe.ts';
import { easeInOut, moveTime, travel } from '../scene/stack.ts';
import { DURATION } from '../scene/opening.ts';

const root = document.documentElement;
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export class Stage {
  live = false;
  /** Seconds of the opening, or null. */
  opening: number | null = null;
  playing = false;
  onOpening: (state: 'play' | 'pause' | 'end') => void = () => {};

  private table: Table | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private p = 0;
  private move: { from: number; to: number; start: number; time: number } | null = null;
  private raf = 0;
  private before = 0;
  private look = { x: 0, y: 0 };
  private aim = { x: 0, y: 0 };
  private gaps: number[] = [];
  private ratio = 1;
  private readonly windows: HTMLElement[];
  private readonly forced: boolean;

  constructor(windows: HTMLElement[]) {
    this.windows = windows;
    this.forced = new URLSearchParams(location.search).get('gl') === 'software';
  }

  private async usable(): Promise<boolean> {
    if (this.forced) return true;
    if (new URLSearchParams(location.search).get('gl') === 'off') return false;
    const answer = await new Promise<Probe>((resolve) => {
      try {
        const worker = new Worker(new URL('../scene/gl-probe.ts', import.meta.url), { type: 'module' });
        const finish = (probe: Probe) => { worker.terminate(); resolve(probe); };
        worker.onmessage = ({ data }: MessageEvent<Probe>) => finish(data);
        worker.onerror = () => finish('unknown');
        worker.postMessage(0);
        setTimeout(() => finish('no'), 6000);
      } catch { resolve('unknown'); }
    });
    return answer !== 'no';
  }

  /** @returns true when the scene draws */
  async start(index: number): Promise<boolean> {
    if (!(await this.usable())) return false;
    const [{ createTable }] = await Promise.all([import('../scene/table.ts'), document.fonts.ready]);
    const canvas = document.createElement('canvas');
    canvas.id = 'scene';
    canvas.setAttribute('aria-hidden', 'true');
    document.querySelector('main')!.before(canvas);
    this.ratio = this.forced ? 1 : Math.min(2, devicePixelRatio || 1);
    try {
      this.table = createTable(canvas, this.windows.map(({ dataset }) => ({
        small: dataset.small!, large: dataset.large!, label: dataset.label ?? '',
      })), { ratio: this.ratio, changed: () => this.ask(), lost: () => this.stop() });
    } catch {
      canvas.remove();
      return false;
    }
    this.canvas = canvas;
    this.p = index;
    this.measure();
    new ResizeObserver(() => this.measure()).observe(this.windows[0]!);
    addEventListener('resize', () => this.measure());
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      addEventListener('pointermove', (event) => {
        if (this.calm) return;
        this.aim = { x: (event.clientX / innerWidth) * 2 - 1, y: (event.clientY / innerHeight) * 2 - 1 };
        this.ask();
      }, { passive: true });
    }
    document.addEventListener('visibilitychange', () => { this.before = 0; this.ask(); });
    this.live = true;
    this.night = this.nightAim;
    if (this.own) this.table.picture(this.own.index, this.own.canvas);
    this.table.want(index);
    return true;
  }

  /** Reduced motion: no camera, no lift, only a fade. */
  calm = false;

  /** Called with false when the cels begin to move and with true when they lie still. */
  onRest: (rest: boolean) => void = () => {};
  private resting = true;
  private night = 0;
  private nightAim = 0;
  private own: { index: number; canvas: HTMLCanvasElement } | null = null;

  evening(on: boolean): void {
    this.nightAim = on ? 1 : 0;
    if (!this.live || this.calm) this.night = this.nightAim;
    this.ask();
  }

  /** The drawing of the visitor on its cel. */
  picture(index: number, canvas: HTMLCanvasElement): void {
    this.own = { index, canvas };
    this.table?.picture(index, canvas);
    this.ask();
  }

  /** Shows the canvas. Before this, the page shows its own picture. */
  reveal(): void {
    this.paint(performance.now());
    root.dataset.gl = 'live';
  }

  private stop(): void {
    if (!this.table) return;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.live = false;
    delete root.dataset.gl;
    this.table.dispose();
    this.table = null;
    this.canvas?.remove();
    this.move = null;
    this.rest(true);
    if (this.opening !== null) { this.opening = null; this.playing = false; this.onOpening('end'); }
    dispatchEvent(new Event('table:off'));
  }

  measure(): void {
    if (!this.table) return;
    const active = this.windows.find((el) => el.closest('[data-on]')) ?? this.windows[0]!;
    const { left, top, width, height } = active.querySelector('.cel')!.getBoundingClientRect();
    if (width < 2) return;
    const narrow = matchMedia('(max-width: 899px) and (min-height: 521px)').matches;
    this.table.frame({ left, top, width, height }, { width: innerWidth, height: innerHeight }, narrow);
    this.ask();
  }

  ask(): void {
    if (!this.raf && this.table && !document.hidden) this.raf = requestAnimationFrame((now) => this.tick(now));
  }

  private tick(now: number): void {
    this.raf = 0;
    if (!this.table) return;
    const gap = this.before ? now - this.before : 0;
    this.before = now;
    let more = false;

    if (this.opening !== null && this.playing) {
      // A slow frame does not let the opening jump.
      this.opening = Math.min(DURATION, this.opening + Math.min(gap, 80) / 1000);
      if (this.opening >= DURATION) this.endOpening();
      more = true;
      this.pace(gap);
    }
    if (this.move) {
      const t = this.move.time ? Math.min(1, (now - this.move.start) / this.move.time) : 1;
      const { from, to } = this.move, way = to - from;
      // Back is the same film in the other direction.
      const done = Math.abs(way) !== 1 ? easeInOut(t) : way > 0 ? travel(t) : 1 - travel(1 - t);
      this.p = from + way * done;
      if (t >= 1) { this.p = this.move.to; this.move = null; this.table?.want(this.p); }
      more = true;
    }
    if (Math.abs(this.nightAim - this.night) > 0.004) {
      this.night += (this.nightAim - this.night) * (1 - Math.exp(-(gap || 16) / 220));
      more = true;
    } else this.night = this.nightAim;
    this.rest(!this.move && Math.abs(this.p - Math.round(this.p)) < 1e-6);
    const dx = this.aim.x - this.look.x, dy = this.aim.y - this.look.y;
    if (Math.abs(dx) + Math.abs(dy) > 0.002) {
      const step = 1 - Math.exp(-(gap || 16) / 160);
      this.look = { x: this.look.x + dx * step, y: this.look.y + dy * step };
      more = true;
    }
    if (this.paint(now)) more = true;
    if (more) this.ask(); else this.before = 0;
  }

  private rest(still: boolean): void {
    if (still === this.resting) return;
    this.resting = still;
    this.onRest(still);
  }

  private paint(now: number): boolean {
    return this.table?.draw({ p: this.p, opening: this.opening, look: this.look, night: this.night }, now) ?? false;
  }

  /** The opening measures the device. Slow frames make the picture smaller, and very slow ones end the scene. */
  private pace(gap: number): void {
    if (this.forced || !gap || gap > 400) return;
    this.gaps.push(gap);
    if (this.gaps.length < 24) return;
    const middle = this.gaps.sort((a, b) => a - b)[12]!;
    this.gaps = [];
    if (middle < 36) return;
    if (this.ratio > 0.8) {
      this.ratio = Math.max(0.75, this.ratio * 0.72);
      this.table?.sharpness(this.ratio);
    } else if (middle > 90) this.stop();
  }

  /** Goes to a slide. */
  async to(index: number): Promise<void> {
    if (!this.table) return;
    if (this.opening !== null) this.endOpening();
    this.table.want(index);
    if (this.calm) {
      this.move = null;
      root.dataset.fade = '';
      await new Promise((resolve) => setTimeout(resolve, 170));
      this.p = index;
      this.paint(performance.now());
      await frame();
      delete root.dataset.fade;
      this.ask();
      return;
    }
    this.move = { from: this.p, to: index, start: performance.now(), time: moveTime(index - this.p) };
    if (index !== this.p) this.rest(false);
    this.before = 0;
    this.ask();
  }

  /** Stands at a slide at once, without a move. */
  place(index: number): void {
    this.move = null;
    this.p = index;
    this.table?.want(index);
    this.ask();
  }

  /** The stack follows a finger. */
  drag(p: number): void {
    if (this.calm) return;
    this.move = null;
    this.p = p;
    this.ask();
  }

  film(index: number, video: HTMLVideoElement | null): void {
    this.table?.film(index, video);
    this.ask();
  }

  openAt(seconds: number, play: boolean): void {
    this.opening = seconds;
    this.playing = play;
    this.before = 0;
    this.onOpening(play ? 'play' : 'pause');
    this.ask();
  }
  toggleOpening(): void {
    if (this.opening !== null) this.openAt(this.opening, !this.playing);
  }
  endOpening(): void {
    if (this.opening === null) return;
    this.opening = null;
    this.playing = false;
    this.p = 0;
    this.onOpening('end');
    this.ask();
  }

  /** For the screenshots: one exact picture. */
  async still(p: number, opening: number | null): Promise<void> {
    this.move = null;
    this.playing = false;
    this.p = p;
    this.opening = opening;
    this.look = this.aim = { x: 0, y: 0 };
    this.table?.want(Math.round(p));
    for (let i = 0; i < 200 && this.table && !this.table.loaded(); i++) await new Promise((resolve) => setTimeout(resolve, 50));
    await new Promise((resolve) => setTimeout(resolve, 600));
    this.paint(performance.now() + 5000);
    await frame();
  }
}
