// The deck: which slide is open, and all ways to change it. The words change here, the cels change in the stage.
import { card, draw, end, labels, start, thanks } from '../data/copy.ts';
import { STEP } from '../scene/stack.ts';
import { WheelGate, axis, command, follow, release, wheelPixels, type Axis } from './input.ts';
import { Loops } from './loops.ts';
import { Stage } from './stage.ts';

const root = document.documentElement;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const store = {
  get(key: string, area: 'localStorage' | 'sessionStorage' = 'localStorage') { try { return window[area].getItem(key); } catch { return null; } },
  set(key: string, value: string, area: 'localStorage' | 'sessionStorage' = 'localStorage') { try { window[area].setItem(key, value); } catch { /* Only for this page. */ } },
};

const slides = [...document.querySelectorAll<HTMLElement>('[data-slide]')];
const windows = slides.map((slide) => slide.querySelector<HTMLElement>('[data-window]')!);
const stops = [...document.querySelectorAll<HTMLAnchorElement>('[data-stop]')];
const last = slides.length - 1;
const sheet = $<HTMLDialogElement>('sheet');
const query = new URLSearchParams(location.search);
const pageTitle = document.title;

const stage = new Stage(windows);
// The owner wants the deck to move for everybody, also when the system asks for less motion. Each film and the opening have a pause button.
const loops = new Loops(windows, stage);

const find = (hash: string) => slides.findIndex((slide) => `#${slide.id}` === hash);
let index = Math.max(0, find(location.hash));
let letters = store.get('table-letters') !== 'off';

const drawAt = slides.findIndex((slide) => slide.id === 'draw');
/** "3 of 13", or the name of a slide that is not a project. */
const placeName = (i: number) => (i === 0 ? start.nav : i === drawAt ? draw.nav : i === last ? end.nav : `${i} ${card.of} ${last - 2}`);
function heading(slide: HTMLElement) { return slide.querySelector<HTMLElement>('h1, h2')!; }

/** Brings the page in line with the index. */
function show(say: boolean): void {
  slides.forEach((slide, i) => {
    slide.toggleAttribute('data-on', i === index);
    slide.inert = i !== index;
  });
  stops.forEach((stop, i) => {
    stop.toggleAttribute('data-before', i < index);
    if (i === index) stop.setAttribute('aria-current', 'true'); else stop.removeAttribute('aria-current');
  });
  const slide = slides[index]!, name = heading(slide).textContent ?? '';
  const place = placeName(index);
  document.querySelector('[data-place]')!.textContent = place;
  $<HTMLButtonElement>('back').disabled = index === 0;
  $<HTMLButtonElement>('next').disabled = index === last;
  document.title = index === 0 ? pageTitle : `${name} | ${pageTitle}`;
  document.querySelectorAll('[data-row]').forEach((row) => row.toggleAttribute('data-now', (row as HTMLElement).dataset.row === slide.id));
  if (say) $('live').textContent = `${place}. ${name}`;
}

let settle = 0, restAt = 0;
function go(target: number, { jump = false, focus = false } = {}): void {
  const to = Math.min(last, Math.max(0, target));
  if (sheet.open) sheet.close();
  if (to === index) {
    if (focus) heading(slides[index]!).focus({ preventScroll: true });
    return;
  }
  const inside = slides[index]!.contains(document.activeElement);
  index = to;
  slides[index]!.scrollTop = 0;
  slides[index]!.querySelector('.card')!.scrollTop = 0;
  show(true);
  // The focus was on a button of the old slide, or the reader followed a link. It goes to the new heading.
  if (inside || focus) heading(slides[index]!).focus({ preventScroll: true });
  const address = index === 0 ? location.pathname + location.search : `#${slides[index]!.id}`;
  if (jump) history.pushState(null, '', address); else history.replaceState(null, '', address);
  void stage.to(index);
  void pad();
  // A quick run through the deck does not load every film on the way.
  loops.hold();
  clearTimeout(settle);
  const wait = stage.live ? STEP + 100 : 250;
  restAt = performance.now() + wait;
  settle = window.setTimeout(() => loops.show(index), wait);
}

/* ---- The visitor's own cel ---- */
let sheets: Promise<import('./pad.ts').Pad> | null = null;
/** Loads the drawing sheet one slide before it is needed. */
async function pad(): Promise<void> {
  if (index < drawAt - 1) return;
  sheets ??= import('./pad.ts').then(({ Pad }) => {
    const made = new Pad(slides[drawAt]!);
    // The cel in the scene carries the same drawing, so it can be lifted and turn to red pencil.
    made.onChange = () => stage.picture(drawAt, made.picture);
    if (made.refresh()) stage.picture(drawAt, made.picture);
    return made;
  });
  const made = await sheets;
  if (index !== drawAt) made.stop();
}
stage.onRest = (rest) => { root.toggleAttribute('data-moving', !rest); };

/* ---- Links, buttons, history ---- */
document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const hash = link.getAttribute('href')!;
  if (hash === '#sheet') { event.preventDefault(); openSheet(); return; }
  if (link.classList.contains('skip')) { event.preventDefault(); heading(slides[index]!).focus({ preventScroll: true }); return; }
  const to = find(hash);
  if (to < 0) return;
  event.preventDefault();
  go(to, { jump: true, focus: !link.closest('#bar') });
});
addEventListener('popstate', () => {
  if (location.hash === '#sheet') openSheet();
  else {
    const to = Math.max(0, find(location.hash));
    if (to !== index) go(to);
  }
});
$('back').addEventListener('click', () => go(index - 1));
$('next').addEventListener('click', () => go(index + 1));

/* ---- The exposure sheet ---- */
/** Pictures of slides that nobody opened are not loaded yet. Paper needs them. With time to wait, it gets the large ones. */
async function allPictures(large: boolean): Promise<boolean> {
  const images = [...document.querySelectorAll<HTMLImageElement>(grateful ? '.window img, .credits img' : '.window img')];
  for (const image of images) {
    image.loading = 'eager';
    if (!large || !image.dataset.paper) continue;
    image.removeAttribute('srcset');
    image.src = image.dataset.paper;
  }
  await Promise.allSettled(images.map((image) => image.decode()));
  // A picture that did not arrive is asked for one more time, so that no slide has a hole.
  const again = images.filter((image) => !image.naturalWidth);
  await Promise.allSettled(again.map((image) => {
    image.src = `${image.src.split('?')[0]}?again`;
    return image.decode();
  }));
  return images.every((image) => image.naturalWidth > 0);
}
function openSheet(): void {
  if (sheet.open) return;
  stage.endOpening();
  // Nothing moves behind the sheet.
  clearTimeout(settle);
  loops.hold();
  void sheets?.then((made) => made.stop());
  sheet.showModal();
  sheet.querySelector('[data-now]')?.scrollIntoView({ block: 'nearest' });
}
$('sheet-close').addEventListener('click', () => sheet.close());
sheet.addEventListener('close', () => {
  clearTimeout(settle);
  // A link in the sheet also starts a move. The film waits for its end.
  settle = window.setTimeout(() => loops.show(index), Math.max(300, restAt - performance.now()));
});
sheet.addEventListener('click', (event) => { if (event.target === sheet) sheet.close(); });
const printers = [...document.querySelectorAll<HTMLButtonElement>('[data-print]')];
for (const button of printers) button.addEventListener('click', async () => {
  for (const one of printers) one.disabled = true;
  const whole = await allPictures(true);
  for (const one of printers) one.disabled = false;
  if (whole) window.print();
  else { $('live').textContent = labels.printFailed; button.textContent = labels.printFailed; }
});
addEventListener('beforeprint', () => {
  const line = document.querySelector<HTMLElement>('[data-printed]')!;
  line.textContent = line.dataset.printed!.replace('#', new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));
  void allPictures(false);
});
const letterBox = $<HTMLInputElement>('letters');
letterBox.checked = letters;
letterBox.addEventListener('change', () => { letters = letterBox.checked; store.set('table-letters', letters ? 'on' : 'off'); });

/* ---- Present mode and full screen ---- */
let sleep = 0;
function wake(): void {
  root.dataset.awake = '';
  clearTimeout(sleep);
  sleep = window.setTimeout(() => delete root.dataset.awake, 2200);
}
/** The credits after the last slide. */
const credits = $('credits'), sponsors = $<HTMLButtonElement>('thanks-toggle');
let grateful = store.get('table-thanks') === 'on';
function roll(on: boolean): void {
  if (credits.hidden === !on) return;
  credits.hidden = !on;
  root.toggleAttribute('data-credits', on);
  if (on) { loops.hold(); $('credits-title').focus({ preventScroll: true }); $('live').textContent = thanks.title; }
  else { loops.show(index); heading(slides[index]!).focus({ preventScroll: true }); }
}
function sayThanks(): void {
  root.toggleAttribute('data-thanks', grateful);
  sponsors.setAttribute('aria-pressed', String(grateful));
  sponsors.querySelector('[data-thanks-word]')!.textContent = grateful ? thanks.on : thanks.off;
}
function toggleThanks(): void {
  grateful = !grateful;
  store.set('table-thanks', grateful ? 'on' : 'off');
  sayThanks();
  $('live').textContent = `${thanks.toggle}: ${grateful ? thanks.on : thanks.off}`;
  if (!grateful) roll(false);
}
sayThanks();
sponsors.addEventListener('click', toggleThanks);

/** One step on or back. In a presentation the credits stand behind the last slide. */
function step(way: number): void {
  if (!credits.hidden) { if (way < 0) roll(false); return; }
  if (way > 0 && index === last && grateful && root.hasAttribute('data-present')) roll(true);
  else go(index + way);
}

function present(on: boolean): void {
  roll(false);
  root.toggleAttribute('data-present', on);
  $('show-tools').hidden = !on;
  if (on) { wake(); heading(slides[index]!).focus({ preventScroll: true }); } else $('present').focus();
  stage.measure();
}
$('present').addEventListener('click', () => present(true));
$('leave').addEventListener('click', () => present(false));
addEventListener('pointermove', () => { if (root.hasAttribute('data-present')) wake(); }, { passive: true });
const full = $<HTMLButtonElement>('full');
full.hidden = !document.fullscreenEnabled;
async function toggleFull(): Promise<void> {
  if (!document.fullscreenEnabled) return;
  try { await (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()); } catch { /* The browser said no. */ }
}
full.addEventListener('click', () => void toggleFull());
document.addEventListener('fullscreenchange', () => { full.textContent = document.fullscreenElement ? labels.leaveFull : labels.full; });

/* ---- Keys ---- */
/** The part of the slide that scrolls: the card, or on a phone the slide. */
function canScroll(way: number, from?: Element | null): boolean {
  const slide = slides[index]!;
  const card = slide.querySelector<HTMLElement>('.card')!;
  for (const el of [card, slide]) {
    if (el === card && from !== undefined && !card.contains(from)) continue;
    if (!/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
    const room = el.scrollHeight - el.clientHeight;
    if (room > 2 && (way > 0 ? el.scrollTop < room - 2 : el.scrollTop > 2)) return true;
  }
  return false;
}
addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing) return;
  const target = event.target as HTMLElement;
  if (event.key === 'Escape' && !sheet.open && root.hasAttribute('data-present')) { present(false); return; }
  if (/^(input|textarea|select)$/i.test(target.tagName) || target.isContentEditable) return;
  if (event.key === ' ' && target.closest('button, a, summary')) return;
  const todo = command({ key: event.key, shift: event.shiftKey, other: event.ctrlKey || event.metaKey || event.altKey }, letters);
  if (!todo) return;
  if (sheet.open) {
    if (todo === 'sheet') { event.preventDefault(); sheet.close(); }
    return;
  }
  // Up and down first read the card to its end.
  if ((event.key === 'ArrowDown' && canScroll(1)) || (event.key === 'ArrowUp' && canScroll(-1))) return;
  event.preventDefault();
  if (event.repeat && todo !== 'next' && todo !== 'back') return;
  switch (todo) {
    case 'next': step(1); break;
    case 'back': step(-1); break;
    case 'first': roll(false); go(0); break;
    case 'last': go(last); break;
    case 'sheet': openSheet(); break;
    case 'full': void toggleFull(); break;
    case 'present': present(!root.hasAttribute('data-present')); break;
    case 'thanks': if (root.hasAttribute('data-present')) { wake(); toggleThanks(); } break;
  }
});

/* ---- Wheel and finger ---- */
const gate = new WheelGate();
addEventListener('wheel', (event) => {
  // Ctrl and wheel is the zoom of the browser.
  if (sheet.open || event.ctrlKey) return;
  const raw = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  const delta = wheelPixels(raw, event.deltaMode, innerHeight);
  if (!delta) return;
  if (raw === event.deltaY && canScroll(Math.sign(delta), event.target as Element)) { gate.hold(event.timeStamp); return; }
  const way = gate.push(delta, event.timeStamp);
  if (way) step(way);
}, { passive: true });

let touch: { id: number; x: number; y: number; axis: Axis; lastX: number; lastT: number; speed: number } | null = null;
const main = $('deck');
main.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch' || !event.isPrimary || sheet.open || (event.target as Element).closest('.pad')) return;
  touch = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: 'none', lastX: event.clientX, lastT: event.timeStamp, speed: 0 };
}, { passive: true });
main.addEventListener('pointermove', (event) => {
  if (!touch || event.pointerId !== touch.id) return;
  const dx = event.clientX - touch.x, dy = event.clientY - touch.y;
  if (touch.axis === 'none') {
    touch.axis = axis(dx, dy);
    if (touch.axis === 'x') stage.endOpening();
  }
  if (touch.axis !== 'x') return;
  const time = Math.max(1, event.timeStamp - touch.lastT);
  touch.speed = touch.speed * 0.6 + ((event.clientX - touch.lastX) / time) * 0.4;
  touch.lastX = event.clientX;
  touch.lastT = event.timeStamp;
  stage.drag(index + follow(dx, innerWidth, index, last));
}, { passive: true });
function lift(event: PointerEvent): void {
  if (!touch || event.pointerId !== touch.id) return;
  const { x, axis: way, speed } = touch;
  touch = null;
  if (way !== 'x') return;
  const to = event.type === 'pointercancel' ? index : release(event.clientX - x, speed, innerWidth, index, last);
  if (to === index) {
    void stage.to(index);
    // A pull at the end of the deck leads to the credits.
    if (event.type === 'pointerup' && index === last && event.clientX - x < -60) step(1);
  } else go(to);
}
main.addEventListener('pointerup', lift);
main.addEventListener('pointercancel', lift);

/* ---- The timing chart: a preview, and scrubbing through the whole stack ---- */
const timing = document.querySelector<HTMLElement>('.timing')!;
const peek = $('peek');
function preview(i: number, x?: number): void {
  const image = peek.querySelector('img')!, source = windows[i]!.dataset.small!;
  if (image.getAttribute('src') !== source) image.src = source;
  peek.querySelector('span')!.textContent = `${placeName(i)}${i > 0 && i < drawAt ? `. ${heading(slides[i]!).textContent}` : ''}`;
  peek.hidden = false;
  const box = stops[i]!.getBoundingClientRect(), half = peek.offsetWidth / 2;
  peek.style.left = `${Math.min(innerWidth - half - 8, Math.max(half + 8, x ?? box.left + box.width / 2))}px`;
}
const noPreview = () => { peek.hidden = true; };
/** After a pull, the ball under the pointer does not open its preview again at once. */
let quiet = 0;
stops.forEach((stop, i) => {
  stop.addEventListener('pointerenter', (event) => { if (!scrub && event.pointerType !== 'touch' && event.timeStamp > quiet) preview(i); });
  stop.addEventListener('focus', () => { if (stop.matches(':focus-visible')) preview(i); });
  stop.addEventListener('blur', noPreview);
});
timing.addEventListener('pointerleave', () => { if (!scrub) noPreview(); });
let scrub: { id: number; x: number; on: boolean } | null = null;
/** The place on the chart, from 0 to the last slide, not rounded. */
function chartPlace(x: number): number {
  const a = stops[0]!.getBoundingClientRect(), b = stops[last]!.getBoundingClientRect();
  return Math.min(last, Math.max(0, ((x - a.left - a.width / 2) / (b.left - a.left)) * last));
}
timing.addEventListener('pointerdown', (event) => {
  if (event.button === 0) scrub = { id: event.pointerId, x: event.clientX, on: false };
});
timing.addEventListener('pointermove', (event) => {
  if (!scrub || event.pointerId !== scrub.id) return;
  if (!scrub.on) {
    if (Math.abs(event.clientX - scrub.x) < 7) return;
    scrub.on = true;
    timing.setPointerCapture(event.pointerId);
    stage.endOpening();
    root.dataset.scrub = '';
    loops.hold();
  }
  const p = chartPlace(event.clientX);
  stage.drag(p);
  preview(Math.round(p), event.clientX);
  stops.forEach((stop, i) => stop.toggleAttribute('data-hand', i === Math.round(p)));
});
let scrubbed = false;
function endScrub(event: PointerEvent): void {
  if (!scrub || event.pointerId !== scrub.id) return;
  const { on } = scrub;
  scrub = null;
  if (!on) return;
  scrubbed = true;
  quiet = event.timeStamp + 500;
  setTimeout(() => { scrubbed = false; }, 0);
  delete root.dataset.scrub;
  noPreview();
  stops.forEach((stop) => stop.removeAttribute('data-hand'));
  const to = event.type === 'pointercancel' ? index : Math.round(chartPlace(event.clientX));
  if (to === index) { void stage.to(index); loops.show(index); } else go(to, { jump: true });
}
timing.addEventListener('pointerup', endScrub);
timing.addEventListener('pointercancel', endScrub);
// The click after a pull is not a click on a ball.
timing.addEventListener('click', (event) => { if (scrubbed) { event.preventDefault(); event.stopPropagation(); } }, { capture: true });
timing.addEventListener('dragstart', (event) => event.preventDefault());

/* ---- Paper ---- */
const paper = $('paper-toggle');
const dark = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (root.dataset.paper ? root.dataset.paper === 'dark' : dark.matches);
// With dark paper it is evening: the lamp is lower, and the light of the window comes in.
const paperWord = () => { stage.evening(isDark()); paper.querySelector('[data-paper-word]')!.textContent = isDark() ? labels.light : labels.dark; };
paper.addEventListener('click', () => {
  root.dataset.paper = isDark() ? 'light' : 'dark';
  store.set('table-paper', root.dataset.paper);
  paperWord();
});
dark.addEventListener('change', paperWord);
paperWord();

/* ---- The opening ---- */
const tools = document.querySelector<HTMLElement>('[data-opening-tools]')!;
const pause = $('opening-pause'), skip = $('opening-skip'), again = $('opening-again');
stage.onOpening = (state) => {
  tools.hidden = !stage.live;
  pause.textContent = state === 'pause' ? labels.goOn : labels.pause;
  const inside = tools.contains(document.activeElement);
  pause.hidden = skip.hidden = state === 'end';
  again.hidden = state !== 'end';
  if (state === 'end' && inside) again.focus();
};
pause.addEventListener('click', () => stage.toggleOpening());
skip.addEventListener('click', () => stage.endOpening());
again.addEventListener('click', () => stage.openAt(0, true));

/* ---- Start ---- */
show(false);
root.dataset.deck = '';
if (location.hash === '#sheet') openSheet();

const seen = store.get('table-opening', 'sessionStorage') === 'seen';
const shots = query.has('shots');
const pageIsReady = new Promise<void>((resolve) => {
  if (document.readyState === 'complete') resolve(); else addEventListener('load', () => resolve(), { once: true });
});
void pageIsReady.then(async () => {
  // First the page, then the scene.
  await new Promise<void>((resolve) => ('requestIdleCallback' in window ? requestIdleCallback(() => resolve(), { timeout: 1500 }) : setTimeout(resolve, 60)));
  const live = await stage.start(index).catch(() => false);
  if (live) {
    // The reader can have moved while the scene was loading.
    stage.place(index);
    const open = index === 0 && !sheet.open && !seen && !shots;
    if (open) { stage.openAt(0, true); store.set('table-opening', 'seen', 'sessionStorage'); } else stage.onOpening('end');
    stage.reveal();
  }
  void pad();
  if (!shots) loops.show(index);
  root.dataset.ready = live ? 'scene' : 'pages';
});

declare global {
  interface Window { __table?: { still(p: number, opening?: number | null): Promise<void>; go(i: number): void; last: number } }
}
// For the screenshots and the tests only.
if (shots) window.__table = { still: (p, opening = null) => stage.still(p, opening), go: (i) => go(i), last };
