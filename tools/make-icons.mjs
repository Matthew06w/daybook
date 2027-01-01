// Draws the app icon (a progress ring around a tick, on green) as PNGs with no dependencies.
// Run: node tools/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * Math.min(1, Math.max(0, t)));
const LIME = [0x36, 0x82, 0x24], DEEP = [0x06, 0x3a, 0x1e], TEAL = [0x07, 0x46, 0x50], MINT = [0x5c, 0xec, 0x98], WHITE = [255, 255, 255];
const toSegment = (x, y, [ax, ay], [bx, by]) => {
  const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
};
const R = 0.29, W = 0.032; // ring radius and half its thickness
const END = 0.78;          // how much of the ring is filled

// Colour of the point (x, y) in 0..1 space.
function shade(x, y) {
  if (Math.min(toSegment(x, y, [0.385, 0.51], [0.465, 0.59]), toSegment(x, y, [0.465, 0.59], [0.62, 0.42])) < 0.036) return WHITE;
  const t = (x + y) / 2;
  const back = t < 0.5 ? mix(LIME, DEEP, t * 2) : mix(DEEP, TEAL, t * 2 - 1);
  const dx = x - 0.5, dy = y - 0.5;
  const turn = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1;
  const cap = (a) => Math.hypot(dx - R * Math.sin(a * 2 * Math.PI), dy + R * Math.cos(a * 2 * Math.PI)) < W;
  const onRing = Math.abs(Math.hypot(dx, dy) - R) < W;
  if ((onRing && turn <= END) || cap(0) || cap(END)) return MINT;
  return onRing ? mix(back, WHITE, 0.16) : back;
}

function png(size) {
  const SS = 4; // supersampling for smooth edges
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let py = 0; py < size; py++) {
    raw[py * (size * 3 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const c = shade((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size);
        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
      }
      const o = py * (size * 3 + 1) + 1 + px * 3;
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(acc[i] / (SS * SS));
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../icons/', import.meta.url);
mkdirSync(out, { recursive: true });
for (const s of [180, 192, 512]) writeFileSync(new URL(`icon-${s}.png`, out), png(s));

const a = END * 2 * Math.PI;
writeFileSync(new URL('icon.svg', out), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#368224"/><stop offset=".5" stop-color="#063a1e"/><stop offset="1" stop-color="#074650"/></linearGradient></defs>
<rect width="100" height="100" rx="22" fill="url(#g)"/>
<g fill="none" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="50" cy="50" r="29" stroke="#fff" opacity=".16"/>
<path d="M50 21A29 29 0 1 1 ${(50 + 29 * Math.sin(a)).toFixed(2)} ${(50 - 29 * Math.cos(a)).toFixed(2)}" stroke="#5cec98"/><path d="m38.5 51 8 8L62 42" stroke="#fff" stroke-width="7.2"/></g>
</svg>
`);
console.log('icons written');
