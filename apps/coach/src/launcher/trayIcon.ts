import { crc32, deflateSync } from "node:zlib";

const COLORS = {
  green: [46, 204, 113],
  yellow: [241, 196, 15],
  red: [231, 76, 60],
  grey: [149, 165, 166],
} as const;

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}

const cache = new Map<string, string>();

/** A 16×16 RGBA PNG of a filled circle, as a data URL. No binary assets in the repo. */
export function trayIconDataUrl(health: keyof typeof COLORS, size = 16): string {
  const key = `${health}:${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const [r, g, b] = COLORS[health];
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const c = (size - 1) / 2;
  const rad = size / 2 - 1;
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c);
      const a = Math.max(0, Math.min(1, rad - d + 0.5));
      const o = row + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = Math.round(a * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  const url = `data:image/png;base64,${png.toString("base64")}`;
  cache.set(key, url);
  return url;
}
