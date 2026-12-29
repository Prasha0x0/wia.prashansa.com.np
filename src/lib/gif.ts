// A small GIF writer for the drawings of the visitor. It runs in the browser, so no drawing leaves the device.

/** Packs the pixels with the LZW of the GIF format. bits is the size of one pixel. */
export function lzw(pixels: Uint8Array, bits: number): Uint8Array {
  const clear = 1 << bits, end = clear + 1;
  const out: number[] = [];
  let buffer = 0, filled = 0;
  let size = bits + 1, next = end + 1;
  let table = new Map<number, number>();
  const put = (code: number) => {
    buffer |= code << filled;
    filled += size;
    while (filled >= 8) { out.push(buffer & 255); buffer >>>= 8; filled -= 8; }
  };
  put(clear);
  let prefix = pixels[0] ?? 0;
  for (let i = 1; i < pixels.length; i++) {
    const pixel = pixels[i]!, key = (prefix << 8) | pixel;
    const known = table.get(key);
    if (known !== undefined) { prefix = known; continue; }
    put(prefix);
    if (next < 4096) {
      table.set(key, next);
      // The reader is one code behind, so the size grows one step later than the table.
      if (next === 1 << size && size < 12) size++;
      next++;
    } else {
      put(clear);
      table = new Map();
      size = bits + 1;
      next = end + 1;
    }
    prefix = pixel;
  }
  put(prefix);
  put(end);
  if (filled) out.push(buffer & 255);
  return Uint8Array.from(out);
}

export type Colour = readonly [number, number, number];

/** @param frames one palette index for each pixel. @param delay hundredths of a second for each frame */
export function gif(width: number, height: number, palette: readonly Colour[], frames: readonly Uint8Array[], delay: number): Uint8Array<ArrayBuffer> {
  const bits = Math.max(2, Math.ceil(Math.log2(palette.length)));
  const bytes: number[] = [];
  const word = (v: number) => bytes.push(v & 255, (v >> 8) & 255);
  const text = (s: string) => { for (const c of s) bytes.push(c.charCodeAt(0)); };
  text('GIF89a');
  word(width);
  word(height);
  bytes.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);
  for (let i = 0; i < 1 << bits; i++) bytes.push(...(palette[i] ?? [0, 0, 0]));
  // Play again without end.
  bytes.push(0x21, 0xff, 11);
  text('NETSCAPE2.0');
  bytes.push(3, 1, 0, 0, 0);
  const parts: Uint8Array[] = [Uint8Array.from(bytes)];
  for (const frame of frames) {
    if (frame.length !== width * height) throw new Error('A frame has the wrong size');
    parts.push(Uint8Array.from([0x21, 0xf9, 4, 4, delay & 255, delay >> 8, 0, 0, 0x2c, 0, 0, 0, 0,
      width & 255, width >> 8, height & 255, height >> 8, 0, bits]));
    const data = lzw(frame, bits);
    for (let at = 0; at < data.length; at += 255) {
      const block = data.subarray(at, at + 255);
      parts.push(Uint8Array.from([block.length]), block);
    }
    parts.push(Uint8Array.from([0]));
  }
  parts.push(Uint8Array.from([0x3b]));
  const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { whole.set(part, at); at += part.length; }
  return whole;
}

/** The colours from the paper to each pencil, and the index of the nearest one for a pixel. */
export function pencilPalette(paper: Colour, inks: readonly Colour[], total = 64): { palette: Colour[]; index: (r: number, g: number, b: number) => number } {
  const steps = Math.floor((total - 1) / inks.length);
  const palette: Colour[] = [paper];
  for (const ink of inks) for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    palette.push([0, 1, 2].map((c) => Math.round(paper[c as 0]! + (ink[c as 0]! - paper[c as 0]!) * t)) as unknown as Colour);
  }
  const known = new Map<number, number>();
  return {
    palette,
    index(r, g, b) {
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      let best = known.get(key);
      if (best !== undefined) return best;
      best = 0;
      let nearest = Infinity;
      palette.forEach(([x, y, z], i) => {
        const far = (x - r) ** 2 + (y - g) ** 2 + (z - b) ** 2;
        if (far < nearest) { nearest = far; best = i; }
      });
      known.set(key, best);
      return best;
    },
  };
}
