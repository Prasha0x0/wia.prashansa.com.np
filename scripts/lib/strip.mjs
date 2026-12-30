// Four moments of an animated WebP side by side, like a strip of film. For the printed slides, where nothing moves.
import sharp from 'sharp';

const FRAME = { width: 480, height: 300 }, GAP = 12, COUNT = 4;

/** @returns {Promise<Buffer | null>} null when the picture does not move */
export async function filmStrip(bytes) {
  const { pages = 1 } = await sharp(bytes, { animated: true }).metadata();
  if (pages < COUNT) return null;
  const frames = await Promise.all(Array.from({ length: COUNT }, async (_, i) => ({
    input: await sharp(bytes, { page: Math.floor(((i + 0.5) / COUNT) * pages) }).resize({ ...FRAME, fit: 'cover' }).png().toBuffer(),
    left: GAP + i * (FRAME.width + GAP), top: GAP,
  })));
  return sharp({ create: { width: COUNT * (FRAME.width + GAP) + GAP, height: FRAME.height + 2 * GAP, channels: 3, background: '#17181a' } })
    .composite(frames).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
}
