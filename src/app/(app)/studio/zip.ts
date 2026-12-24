/** A zip file with nothing compressed: pictures already are, so this is all it takes. */
export interface ZipEntry { name: string; bytes: Uint8Array }

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = TABLE[(c ^ x) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(files: ZipEntry[], when = new Date()): Uint8Array<ArrayBuffer> {
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const entries = files.map(f => ({ ...f, name: new TextEncoder().encode(f.name), crc: crc32(f.bytes), at: 0 }));
  const size = entries.reduce((n, e) => n + 76 + e.name.length * 2 + e.bytes.length, 22);
  const out = new Uint8Array(new ArrayBuffer(size)), v = new DataView(out.buffer);
  let p = 0;
  const u16 = (...n: number[]) => { for (const x of n) { v.setUint16(p, x, true); p += 2; } };
  const u32 = (...n: number[]) => { for (const x of n) { v.setUint32(p, x, true); p += 4; } };
  const put = (b: Uint8Array) => { out.set(b, p); p += b.length; };
  // 0x0800 says the names are UTF-8.
  const shared = (e: typeof entries[number]) => { u16(20, 0x0800, 0, time, date); u32(e.crc, e.bytes.length, e.bytes.length); u16(e.name.length, 0); };
  for (const e of entries) { e.at = p; u32(0x04034b50); shared(e); put(e.name); put(e.bytes); }
  const start = p;
  for (const e of entries) { u32(0x02014b50); u16(20); shared(e); u16(0, 0, 0); u32(0, e.at); put(e.name); }
  const length = p - start;
  u32(0x06054b50); u16(0, 0, entries.length, entries.length); u32(length, start); u16(0);
  return out;
}
