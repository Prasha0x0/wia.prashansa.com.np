// Reads the size and the kind of a WebP picture or an MP4 film from its bytes. No packages, so the import runs anywhere.

/** @returns {{ width: number, height: number } | null} */
export function webpSize(bytes) {
  if (bytes.length < 30 || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') return null;
  const kind = bytes.toString('latin1', 12, 16);
  if (kind === 'VP8X') return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
  if (kind === 'VP8 ') return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

function* boxes(bytes, start, end) {
  let at = start;
  while (at + 8 <= end) {
    let size = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    let head = 8;
    if (size === 1 && at + 16 <= end) { size = Number(bytes.readBigUInt64BE(at + 8)); head = 16; }
    if (size === 0) size = end - at;
    if (size < head || at + size > end) return;
    yield { type, start: at + head, end: at + size };
    at += size;
  }
}

/** @returns {{ width: number, height: number, h264: boolean, sound: boolean } | null} */
export function mp4Info(bytes) {
  const top = [...boxes(bytes, 0, bytes.length)];
  if (top[0]?.type !== 'ftyp') return null;
  const moov = top.find((box) => box.type === 'moov');
  if (!moov) return null;
  const info = { width: 0, height: 0, h264: false, sound: false };
  for (const trak of boxes(bytes, moov.start, moov.end)) {
    if (trak.type !== 'trak') continue;
    const inside = bytes.subarray(trak.start, trak.end);
    if (inside.includes('soun')) info.sound = true;
    if (!inside.includes('vide')) continue;
    if (inside.includes('avc1') || inside.includes('avc3')) info.h264 = true;
    for (const box of boxes(bytes, trak.start, trak.end)) {
      if (box.type !== 'tkhd') continue;
      // The last two fields of the track header are the size as 16.16 fixed point.
      info.width = bytes.readUInt32BE(box.end - 8) / 65536;
      info.height = bytes.readUInt32BE(box.end - 4) / 65536;
    }
  }
  return info;
}
