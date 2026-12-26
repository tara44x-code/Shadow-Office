// قراءة ملفات وورد القديمة (doc، من Word 97 إلى 2003): النص والتنسيق والجداول والصور. الحفظ يكون docx
import { esc, clean, b64 } from './util.js';
const BAD = 'ليس ملف وورد صالحاً';

// الحاوية: ملف داخله ملفات صغيرة
export function cfb(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf); if (buf.byteLength < 1536 || v.getUint32(0) !== 0xD0CF11E0) throw new Error(BAD);
  const ss = 1 << v.getUint16(30, true), ms = 1 << v.getUint16(32, true), cut = v.getUint32(56, true), max = Math.ceil(buf.byteLength / ss) + 1, at = s => (s + 1) * ss, i32 = o => o + 4 <= buf.byteLength ? v.getUint32(o, true) : 0xFFFFFFFE, fats = [];
  for (let i = 0; i < 109; i++) { const s = i32(76 + i * 4); if (s < 0xFFFFFFFA) fats.push(s); }
  for (let d = i32(68), n = 0; d < 0xFFFFFFFA && n < max; n++) { for (let i = 0; i < ss / 4 - 1; i++) { const s = i32(at(d) + i * 4); if (s < 0xFFFFFFFA) fats.push(s); } d = i32(at(d) + ss - 4); }
  const fat = s => { const f = fats[Math.floor(s / (ss / 4))]; return f == null ? 0xFFFFFFFE : i32(at(f) + (s % (ss / 4)) * 4); };
  const read = (s, size) => { const L = []; for (let n = 0; s < 0xFFFFFFFA && n < max; n++) { L.push(u8.subarray(at(s), at(s) + ss)); s = fat(s); } const o = new Uint8Array(L.reduce((a, x) => a + x.length, 0)); let p = 0; for (const x of L) { o.set(x, p); p += x.length; } return size == null ? o : o.subarray(0, size); };
  const dir = read(i32(48)), dv = new DataView(dir.buffer), E = []; for (let o = 0; o + 128 <= dir.length; o += 128) { const n = dv.getUint16(o + 64, true); if (dir[o + 66]) E.push({ name: String.fromCharCode(...Array.from({ length: Math.max(0, Math.min(32, n / 2) - 1) }, (_, i) => dv.getUint16(o + i * 2, true))), type: dir[o + 66], start: dv.getUint32(o + 116, true), size: dv.getUint32(o + 120, true) }); }
  const root = E.find(e => e.type === 5), mini = root ? read(root.start) : new Uint8Array(0), mf = read(i32(60)), mv = new DataView(mf.buffer);
  return name => { const e = E.find(x => x.type === 2 && x.name === name); if (!e) return null; if (e.size >= cut) return read(e.start, e.size); const o = new Uint8Array(e.size); let p = 0; for (let s = e.start, n = 0; s < 0xFFFFFFFA && p < e.size && n < 1e6; n++) { const x = mini.subarray(s * ms, s * ms + Math.min(ms, e.size - p)); o.set(x, p); p += ms; s = s * 4 + 4 <= mf.length ? mv.getUint32(s * 4, true) : 0xFFFFFFFE; } return o; };
}

const CP = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ', ICO = ['', '#000000', '#0000ff', '#00ffff', '#00ff00', '#ff00ff', '#ff0000', '#ffff00', '#ffffff', '#000080', '#008080', '#008000', '#800080', '#800000', '#808000', '#808080', '#c0c0c0'], HL = ['', '#dddddd', '#a8c4ff', '#a0f0f0', '#a5f2a0', '#f7a8f0', '#ff9a9a', '#fff176', '', '#a8c4ff', '#a0f0f0', '#a5f2a0', '#f7a8f0', '#ff9a9a', '#fff176', '#dddddd', '#dddddd'];
// أوامر التنسيق
function sprms(b, o, end, f) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); while (o + 2 <= end) { const k = v.getUint16(o, true), t = k >> 13; o += 2; let n = [1, 1, 2, 4, 2, 2, 0, 3][t], p = o; if (t === 6) { if (k === 0xD608 || k === 0xD606) { n = v.getUint16(o, true) - 1; p = o + 2; } else { n = b[o]; p = o + 1; if (k === 0xC615 && n === 255) return; } } if (p + n > b.length) return; f(k, n === 1 ? b[p] : n === 2 ? v.getUint16(p, true) : n === 4 ? v.getUint32(p, true) : 0, p, n); o = p + n; }
}

export function fromDoc(buf) {
  const file = cfb(buf), W = file('WordDocument'); if (!W || W.length < 0x1AA) throw new Error(BAD); const v = new DataView(W.buffer, W.byteOffset, W.byteLength), u = o => v.getUint32(o, true), fl = v.getUint16(10, true);
  if (v.getUint16(0, true) !== 0xA5EC || v.getUint16(2, true) < 193) throw new Error('هذا الملف من نسخة وورد أقدم من 97 ولا يمكن فتحه'); if (fl & 0x100) throw new Error('الملف محمي بكلمة سر');
  const T = file(fl & 0x200 ? '1Table' : '0Table'); if (!T) throw new Error(BAD); const tv = new DataView(T.buffer, T.byteOffset, T.byteLength), D = file('Data'), ccp = u(0x4C);
  // قطع النص
  let c = u(0x1A2), P = []; const ce = c + u(0x1A6); while (c < ce && T[c] === 1) c += 3 + tv.getUint16(c + 1, true); if (T[c] !== 2) throw new Error(BAD);
  { const l = tv.getUint32(c + 1, true), n = (l - 4) / 12, b = c + 5; for (let i = 0; i < n; i++) { const fc = tv.getUint32(b + (n + 1) * 4 + i * 8 + 2, true); P.push({ a: tv.getUint32(b + i * 4, true), z: tv.getUint32(b + i * 4 + 4, true), one: !!(fc & 0x40000000), fc: fc & 0x40000000 ? (fc & 0x3FFFFFFF) / 2 : fc }); } }
  // الأنماط: العناوين
  const sty = []; { let o = u(0xA2), n = u(0xA6); if (n > 4) { const e = o + n, cb = tv.getUint16(o, true), k = tv.getUint16(o + 2, true); o += 2 + cb; for (let i = 0; i < k && o + 2 <= e; i++) { const l = tv.getUint16(o, true); sty.push(l >= 2 ? tv.getUint16(o + 2, true) & 0xFFF : -1); o += 2 + l; } } }
  // جداول التنسيق: صفحات من 512 بايت
  const runs = (fc, lcb, read) => { const o = u(fc), n = (u(lcb) - 4) / 8, R = []; for (let i = 0; i < n; i++) { const g = (tv.getUint32(o + (n + 1) * 4 + i * 4, true) & 0x3FFFFF) * 512, k = W[g + 511]; if (g + 512 > W.length) continue; for (let j = 0; j < k; j++) R.push({ a: u(g + j * 4), z: u(g + j * 4 + 4), ...read(g, k, j) }); } return R.sort((x, y) => x.a - y.a); };
  const chr = runs(0xFA, 0xFE, (g, k, j) => { const w = W[g + (k + 1) * 4 + j] * 2, s = {}; if (w) sprms(W, g + w + 1, g + w + 1 + W[g + w], (q, x, p) => {
    if (q === 0x0835 || q === 0x085C) s.b = x & 1; else if (q === 0x0836 || q === 0x085D) s.i = x & 1; else if (q === 0x0837) s.s = x & 1; else if (q === 0x2A3E) s.u = x && x !== 5; else if (q === 0x4A43) s.z = x; else if (q === 0x4A61) s.zb = x; else if (q === 0x2A42) s.c = ICO[x]; else if (q === 0x6870) s.c = x >>> 24 === 255 ? '' : '#' + [W[p], W[p + 1], W[p + 2]].map(y => y.toString(16).padStart(2, '0')).join(''); else if (q === 0x2A0C) s.h = HL[x]; else if (q === 0x083C || q === 0x0800) s.hide = x & 1; else if (q === 0x6A03) s.pic = x; else if (q === 0x0855) s.spec = x & 1; else if (q === 0x085A) s.rtl = x & 1;
  }); return { s }; });
  const par = runs(0x102, 0x106, (g, k, j) => { const w = W[g + (k + 1) * 4 + j * 13] * 2, s = { st: 0 }; if (w) { let o = g + w, n = W[o]; if (n) { n = n * 2 - 1; o++; } else { n = W[o + 1] * 2; o += 2; } s.st = v.getUint16(o, true); sprms(W, o + 2, Math.min(W.length, o + n), (q, x) => {
    if (q === 0x2416) s.tbl = x; else if (q === 0x2417) s.end = x; else if (q === 0x2461) s.jl = x; else if (q === 0x2403) s.jp = x; else if (q === 0x2441) s.bidi = x; else if (q === 0x460B) s.list = x; else if (q === 0x6649) s.deep = x; else if (q === 0x244B) s.cell = x; else if (q === 0x244C) s.rowIn = x;
  }); } return { s }; });
  const find = R => { let i = 0; return f => { if (!R.length) return {}; if (f < R[i].a) { let a = 0, z = i; while (a < z) { const m = (a + z + 1) >> 1; if (R[m].a <= f) a = m; else z = m - 1; } i = a; } while (i + 1 < R.length && f >= R[i].z) i++; return f >= R[i].a && f < R[i].z ? R[i].s : {}; }; }, cOf = find(chr), pOf = find(par);
  const pic = o => { try { if (!D || o + 68 > D.length) return ''; const d = new DataView(D.buffer, D.byteOffset), l = d.getUint32(o, true), h = d.getUint16(o + 4, true), e = Math.min(D.length, o + l); for (let i = o + h; i + 8 < e; i++) { const png = D[i] === 0x89 && D[i + 1] === 0x50 && D[i + 2] === 0x4E && D[i + 3] === 0x47, jpg = D[i] === 0xFF && D[i + 1] === 0xD8 && D[i + 2] === 0xFF; if (png || jpg) return `<img src="data:image/${png ? 'png' : 'jpeg'};base64,${b64(D.subarray(i, e))}">`; } } catch { /* صورة غير مفهومة */ } return ''; };

  // المرور على النص: فقرات وخلايا وصفوف
  let out = '', cells = [], rows = [], cell = '', cur = '', txt = '', st = null, key = '', skip = 0, lost = 0, open = '', rtlN = 0, ltrN = 0; const field = [];
  const put = () => { if (!txt) return; let t = txt; txt = ''; const s = st || {}, q = [], ar = /[\u0590-\u06ff]/.test(t), z = ar ? s.zb || s.z : s.z || s.zb; if (s.c && s.c !== '#000000') q.push('color:' + s.c); if (z && z !== 24 && z !== 20) q.push(`font-size:${z / 2}pt`); if (s.h) q.push('background-color:' + s.h); if (q.length) t = `<span style="${q.join(';')}">${t}</span>`; if (s.b) t = `<b>${t}</b>`; if (s.i) t = `<i>${t}</i>`; if (s.u) t = `<u>${t}</u>`; if (s.s) t = `<s>${t}</s>`; cur += t; };
  const shut = () => { if (open) { out += `</${open}>`; open = ''; } }, table = () => { if (rows.length) { shut(); const m = Math.max(...rows.map(r => r.length)); out += '<table><tbody>' + rows.map(r => '<tr>' + r.map((x, i) => `<td${i === r.length - 1 && r.length < m ? ` colspan="${m - r.length + 1}"` : ''}>${x || '<br>'}</td>`).join('') + '</tr>').join('') + '</tbody></table>'; } rows = []; cells = []; cell = ''; };
  const block = p => { put(); const t = cur, w = t.replace(/<[^>]*>/g, ''); cur = ''; const ar = (w.match(/[\u0590-\u06ff]/g) || []).length, la = (w.match(/[a-z]/gi) || []).length, bidi = p.bidi ?? (ar > la ? 1 : 0); if (w.trim()) bidi ? rtlN++ : ltrN++; const j = p.jl ?? p.jp ?? 0, al = j === 1 ? 'center' : j === 3 ? 'justify' : j === 2 ? (bidi ? (p.jl === 2 ? 'left' : '') : 'right') : '', a = (al ? ` style="text-align:${al}"` : '') + ` dir="${bidi ? 'rtl' : 'ltr'}"`, k = sty[p.st], hd = k >= 1 && k <= 9 ? Math.min(3, k) : k === 62 ? 1 : 0; return hd && w.trim() ? [`<h${hd}${a}>${t}</h${hd}>`] : p.list && w.trim() ? [`<li${a}>${t}</li>`, 'ul'] : [`<p${a}>${t || '<br>'}</p>`]; };
  let last = null; for (const s of P) {
    for (let cp = s.a; cp < Math.min(s.z, ccp); cp++) {
      const f = s.fc + (cp - s.a) * (s.one ? 1 : 2); if (f + (s.one ? 1 : 2) > W.length) break; let n = s.one ? W[f] : v.getUint16(f, true); if (s.one && n >= 128 && n < 160) n = CP.charCodeAt(n - 128);
      if (n === 13 || n === 7 || n === 12) {
        const p = pOf(f); last = p; if (n === 12 && !cur && !txt && !p.tbl) continue; if (n === 7 && p.end) { put(); cur = ''; if (cells.length) rows.push(cells); cells = []; cell = ''; continue; }
        const [b, l] = block(p), inT = p.tbl || p.deep > 0; if (!inT) { table(); if (l !== open) { shut(); if (l) { out += `<${l}>`; open = l; } } out += b; continue; }
        const q = l ? `<ul>${b}</ul>` : b; if (n === 7) { const x = cell + q; cells.push(/^<p[^>]*>([\s\S]*)<\/p>$/.test(x) && x.indexOf('</p>') === x.length - 4 && !/text-align/.test(x) ? x.replace(/^<p[^>]*>|<\/p>$/g, '') : x); cell = ''; } else if (p.cell || p.rowIn) cell += q; else cell += q; continue;
      }
      if (n === 0x13) { field.push(1); skip++; continue; } if (n === 0x14) { if (field.length && field[field.length - 1]) { field[field.length - 1] = 0; skip--; } continue; } if (n === 0x15) { if (field.pop()) skip--; continue; } if (skip > 0) continue;
      const x = cOf(f); if (x.hide) continue; const k = JSON.stringify([x.b, x.i, x.u, x.s, x.c, x.z, x.zb, x.h]); if (k !== key) { put(); key = k; st = x; }
      if (n === 1 && x.spec) { const g = x.pic != null ? pic(x.pic) : ''; if (g) { put(); cur += g; } else lost++; continue; } if (n === 8 && x.spec) { lost++; continue; }
      if (n === 11) txt += '<br>'; else if (n === 9) txt += '&emsp;'; else if (n === 0x1E) txt += '-'; else if (n >= 32 && !(n >= 0xF000 && n < 0xF100)) txt += esc(String.fromCharCode(n));
    }
  }
  put(); if (cur) out += block(last || {})[0]; table(); shut(); const dir = rtlN >= ltrN ? 'rtl' : 'ltr';
  return { html: clean(out).replaceAll(` dir="${dir}"`, '') || '<p><br></p>', dir, lost };
}
