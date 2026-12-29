// The short films of the projects. Each one loads when its slide is open, and only that one plays.
import { labels } from '../data/copy.ts';
import type { Stage } from './stage.ts';

type Watcher = HTMLVideoElement & { requestVideoFrameCallback?: (run: () => void) => number };

export class Loops {
  private paused: boolean;
  private now: { index: number; video: Watcher } | null = null;
  private readonly windows: HTMLElement[];
  private readonly stage: Stage;

  constructor(windows: HTMLElement[], stage: Stage, still: boolean) {
    this.windows = windows;
    this.stage = stage;
    // Reduced motion and data saving: the reader starts the film.
    this.paused = still || Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
    windows.forEach((el, index) => {
      el.querySelector('[data-loop-toggle]')?.addEventListener('click', () => {
        const plays = this.now?.index === index && !this.now.video.paused;
        this.paused = plays;
        if (plays) this.now!.video.pause(); else this.play(index);
        this.words();
      });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.now?.video.pause();
      else if (this.now && !this.paused) void this.now.video.play().catch(() => {});
    });
    // The scene can stop. Then the film shows on the page itself, where it already plays.
    addEventListener('table:off', () => this.words());
  }

  /** The reader moves on. The film stops, and its last picture stays on the cel until the move is over. */
  hold(): void { this.now?.video.pause(); }

  /** The slide is open. The film of the slide before is removed. */
  show(index: number): void {
    if (this.now && this.now.index !== index) {
      this.stage.film(this.now.index, null);
      const { video } = this.now;
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
      this.now = null;
    }
    const button = this.windows[index]?.querySelector<HTMLButtonElement>('[data-loop-toggle]');
    if (button) button.hidden = false;
    if (!this.paused) this.play(index);
    this.words();
  }

  private play(index: number): void {
    const el = this.windows[index], source = el?.dataset.loop;
    if (!el || !source) return;
    if (this.now?.index !== index) {
      const video = document.createElement('video') as Watcher;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.disablePictureInPicture = true;
      video.setAttribute('aria-hidden', 'true');
      video.tabIndex = -1;
      video.src = source;
      this.now = { index, video };
      for (const name of ['play', 'pause'] as const) video.addEventListener(name, () => this.words());
      // The film covers the poster only when it has a picture.
      video.addEventListener('loadeddata', () => {
        if (this.now?.video !== video) return;
        el.querySelector('.cel')!.append(video);
        this.stage.film(index, video);
        this.watch(video);
      }, { once: true });
    }
    void this.now!.video.play().catch(() => { /* The browser does not allow it. The button stays. */ });
  }

  /** The scene draws again for each new frame of the film. */
  private watch(video: Watcher): void {
    const run = () => {
      if (this.now?.video !== video) return;
      this.stage.ask();
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(run);
      else setTimeout(run, video.paused ? 400 : 40);
    };
    run();
  }

  private words(): void {
    this.windows.forEach((el, index) => {
      const word = el.querySelector('[data-loop-word]');
      if (!word) return;
      const plays = this.now?.index === index && !this.now.video.paused;
      word.textContent = plays ? labels.pause : labels.play;
      el.toggleAttribute('data-plays', plays);
    });
  }
}
