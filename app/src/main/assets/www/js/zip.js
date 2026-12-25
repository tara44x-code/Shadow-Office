// قراءة وكتابة ملفات ZIP، أساس docx و xlsx
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const enc = new TextEncoder(), dec = new TextDecoder();

export function zip(files) {
  const parts = [], cen = []; let off = 0;
  for (const [name, data] of Object.entries(files)) {
    const n = enc.encode(name), d = typeof data === 'string' ? enc.encode(data) : data, c = crc(d);
    const head = (sig, central) => {
      const v = new DataView(new ArrayBuffer(central ? 46 : 30)); let p = 0;
      const w2 = x => { v.setUint16(p, x, true); p += 2; }, w4 = x => { v.setUint32(p, x, true); p += 4; };
      w4(sig); if (central) w2(20); w2(20); w2(0x800); w2(0); w2(0); w2(0x5A21); w4(c); w4(d.length); w4(d.length); w2(n.length); w2(0);
      if (central) { w2(0); w2(0); w2(0); w4(0); w4(off); }
      return new Uint8Array(v.buffer);
    };
    cen.push(head(0x02014b50, true), n);
    const l = head(0x04034b50); parts.push(l, n, d); off += l.length + n.length + d.length;
  }
  const cs = cen.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)), k = Object.keys(files).length;
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, k, true); e.setUint16(10, k, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  const all = [...parts, ...cen, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

export async function unzip(buf) {
  const u = new Uint8Array(buf), v = new DataView(u.buffer, u.byteOffset, u.byteLength);
  let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('ملف غير صالح');
  const idx = {}; let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), us = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
    idx[dec.decode(u.subarray(p + 46, p + 46 + nl))] = { m, cs, us, lo }; p += 46 + nl + xl + cl;
  }
  const bytes = async name => {
    const f = idx[name]; if (!f) return null;
    if (f.us > 150e6) throw new Error('الملف كبير جداً');
    const s = f.lo + 30 + v.getUint16(f.lo + 26, true) + v.getUint16(f.lo + 28, true), d = u.subarray(s, s + f.cs);
    if (f.m === 0) return d;
    if (f.m !== 8) throw new Error('ضغط غير مدعوم');
    return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  };
  const xml = async name => { const b = await bytes(name); return b && new DOMParser().parseFromString(dec.decode(b), 'application/xml'); };
  return { names: Object.keys(idx), bytes, xml };
}
