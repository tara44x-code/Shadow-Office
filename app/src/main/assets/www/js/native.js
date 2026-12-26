// نداءات غير متزامنة إلى كود الأندرويد
import { Native, b64 } from './util.js';
import { getBody } from './db.js';
let n = 0; const wait = {};
window.nativeDone = (id, v) => { const w = wait[id]; delete wait[id]; w?.(v); };
export const call = (fn, ...a) => new Promise(r => { const id = 'j' + ++n; wait[id] = r; Native[fn](id, ...a); });
// نسخة PDF مؤقتة يقرأها الأندرويد. ترجع عدد الصفحات
export async function ensurePdf(m, body) {
  const id = m.id; if (m.uri) { Native.pdfLink(id, m.uri + (m.inner ? '\u0001' + m.inner : '')); return Native.pdfOpen(id); }
  let c = Native.pdfOpen(id); if (c > 0) return c;
  const u = new Uint8Array(await (body || await getBody(id)).arrayBuffer()); Native.pdfBegin(id);
  for (let i = 0; i < u.length; i += 786432) { Native.pdfChunk(id, b64(u.subarray(i, i + 786432))); await 0; }
  return Native.pdfOpen(id);
}
