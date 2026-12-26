// مكتبة المجلات: الملفات المقروءة من مكانها، المجلدات، السلاسل، والفصل التالي
import { tr, raw, en } from './i18n.js';
import { h, ib, icon, menu, sheet, toast, ask, confirmBox, Native } from './util.js';
import { list, getMeta, getBody, put, putAll, settings as S, setS } from './db.js';
import { call, ensurePdf } from './native.js';
import { unzip } from './zip.js';

export const IN = '\u0001', srcOf = m => m.uri + (m.inner ? IN + m.inner : '');
export const BIG = /\.(cbz|cbr|zip|rar|pdf)$/i, MAG = /\.(cbz|cbr|zip|rar)$/i, IMG = /\.(jpe?g|png|gif|webp|bmp|avif)$/i, JUNK = /(^|\/)(__MACOSX\/|\.[^/]*$|Thumbs\.db$)/;
export const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare;
export const isMag = m => m.type === 'mag' || !!m.lib;
const base = n => n.split('/').pop().replace(/\.[^.]+$/, '');
const sha = async s => 'u' + [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].slice(0, 10).map(b => b.toString(16).padStart(2, '0')).join('');

// "One Piece - Chapter 1085 [HQ]" تصبح سلسلة One Piece والرقم 1085
export function parse(name, dir) {
  let n = name.replace(/\.(cbz|cbr|zip|rar|pdf)$/i, '').replace(/\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g, ' ').replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || name;
  n = n.replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660);
  const vol = /(?:^|[\s\-.,])(?:v|vol(?:ume)?\.?|مجلد|المجلد)\s*(\d+)/i.exec(n), ch = /(?:^|[\s\-.,\d])(?:c|ch(?:apter|ap)?\.?|ep(?:isode)?\.?|#|فصل|الفصل|حلقة|الحلقة|عدد|العدد)\s*(\d+(?:\.\d+)?)/i.exec(n);
  let cut = Math.min(vol ? vol.index : Infinity, ch ? ch.index : Infinity), num;
  if (cut < Infinity) num = (vol ? +vol[1] * (ch ? 1e5 : 1) : 0) + (ch ? +ch[1] : 0);
  else { const m = [...n.matchAll(/(?:^|[\s\-.,])(\d+(?:\.\d+)?)(?=$|[\s\-.,])/g)].pop(); if (m) { cut = m.index; num = +m[1]; } }
  let series = (cut < Infinity ? n.slice(0, cut) : n).replace(/[\s\-.,:]+$/, '').trim();
  if (!series) series = dir || (num != null ? 'فصول متفرقة' : n);
  return { series, num: num ?? null };
}
const seriesOf = m => m.series || (m.series = parse(m.name, m.dir).series), numOf = m => m.num ?? parse(m.name, m.dir).num ?? Infinity;
export const byNum = (a, b) => (numOf(a) - numOf(b)) || natural(a.name, b.name);
export function group(files) {
  const g = new Map(); for (const m of files) { const s = seriesOf(m), k = s.toLowerCase(); if (!g.has(k)) g.set(k, { name: s, list: [] }); g.get(k).list.push(m); }
  for (const x of g.values()) { x.list.sort(byNum); x.t = Math.max(...x.list.map(m => m.rt || m.t || 0)); }
  return [...g.values()];
}
export const done = m => m.pages > 0 && (m.page || 0) >= m.pages - 1;
export async function nextOf(m) { const L = (await list()).filter(x => isMag(x) && !x.del && !x.gone && seriesOf(x).toLowerCase() === seriesOf(m).toLowerCase()).sort(byNum), i = L.findIndex(x => x.id === m.id); return i >= 0 ? L[i + 1] : null; }

const record = async (f, inner, old) => {
  const uri = f.uri, id = await sha(uri + (inner ? IN + inner : '')), n = inner || f.name, p = parse(n.split('/').pop(), inner?.includes('/') ? inner.split('/').slice(-2)[0] : f.dir);
  const o = old ? old.get(id) : await getMeta(id); if (o && !o.gone && !o.hid && !o.del) return [o, false];
  const m = { ...(o || { t: f.mod || Date.now(), pv: '' }), id, type: /\.pdf$/i.test(n) ? 'pdf' : 'mag', name: o?.name || base(n), uri, size: f.size, series: p.series, num: p.num };
  if (inner) m.inner = inner; if (f.dir) m.dir = f.dir; if (f.tree) m.tree = f.tree; if (f.pw) m.pw = f.pw; if (m.type === 'mag' || f.tree || inner) m.lib = 1; delete m.gone; delete m.hid; delete m.del; return [m, true];
};
export async function link(f, inner) { const [m, fresh] = await record(f, inner); if (fresh) await put(m); return m; }

// ---- المجلدات ----
export async function scan(T) {
  const r = JSON.parse(await call('scan', T.tree)); if (r.error) return null;
  const all = new Map((await list()).map(m => [m.id, m])), seen = new Set(), out = []; let n = 0;
  for (const f of r.files) { const id = await sha(f.uri), o = all.get(id); seen.add(id); if (o && !o.gone) continue; const [m, fresh] = await record({ ...f, tree: T.tree }, '', all); if (fresh) { out.push(m); n++; } }
  for (const m of all.values()) if (m.tree === T.tree && !m.inner && !m.gone && !seen.has(m.id)) { m.gone = 1; out.push(m); }
  if (out.length) await putAll(out); return n;
}
export async function scanAll() { let n = 0; for (const T of S.folders || []) n += await scan(T) || 0; return n; }
export async function addFolder() {
  if (!Native) return toast('إضافة المجلدات تعمل داخل تطبيق الأندرويد فقط');
  const [T] = JSON.parse(await call('pickFolder')); if (!T) return;
  if (!(S.folders || []).some(x => x.tree === T.tree)) setS({ folders: [...(S.folders || []), T] });
  toast('يفحص المجلد…'); const n = await scan(T); toast(n === null ? 'تعذّرت قراءة المجلد' : n ? `انضافت ${n} مجلة` : 'لا توجد مجلات جديدة في هذا المجلد'); return n;
}
export function foldersUi(refresh) {
  const L = S.folders || [], close = sheet('مجلدات المجلات', h('p', { class: 'hint' }, 'كل مجلة جديدة تنزل في هذه المجلدات تظهر هنا وحدها عند فتح التطبيق.'), h('div', { class: 'menu' }, L.map(T => h('button', { type: 'button', onclick: async () => {
    close(); if (!await confirmBox('إزالة المجلد', `تختفي مجلات «${T.name}» من التطبيق، وتبقى ملفاتك في مكانها على الجهاز.`, 'إزالة')) return;
    setS({ folders: L.filter(x => x !== T) }); Native?.release(T.tree); await putAll((await list()).filter(m => m.tree === T.tree).map(m => ({ ...m, gone: 1 }))); refresh();
  } }, h('i', { html: icon('files') }), T.name, h('small', { class: 'end' }, 'إزالة')))), h('button', { class: 'btn primary', type: 'button', onclick: async () => { close(); if (await addFolder() != null) refresh(); } }, 'إضافة مجلد'));
}

// ---- صفحات المجلة أو PDF ----
const ERR = { missing: 'الملف غير موجود. قد يكون حُذف أو انتقل من مكانه، أو انتهى الإذن. أضف الملف أو مجلده مرة ثانية.', volumes: 'هذا جزء من ملف RAR مقسّم إلى عدة أجزاء. ادمج الأجزاء أولاً.', old: 'ملفات RAR تحتاج أندرويد 8 أو أحدث.', memory: 'الملف يحتاج ذاكرة أكبر من المتوفرة في هذا الجهاز.', bad: 'تعذّر فتح الملف. قد يكون تالفاً أو بصيغة غير مدعومة.' };
export async function pages(m) {
  if (m.type === 'pdf') {
    if (!Native) throw new Error('عرض ملفات PDF يعمل داخل تطبيق الأندرويد فقط.');
    const n = await ensurePdf(m, m.uri ? null : await getBody(m.id)); if (n === -3) throw new Error(ERR.missing); if (n < 1) throw new Error('تعذّر فتح الملف. قد يكون تالفاً أو محمياً بكلمة سر.');
    return { n, img: (i, w) => h('img', { src: `pdf/${m.id}/${i}?w=${w}` }), url: (i, w) => `pdf/${m.id}/${i}?w=${w}` };
  }
  if (Native && m.uri) {
    const s = srcOf(m), q = encodeURIComponent(s);
    for (let bad = false; ;) {
      const r = JSON.parse(await call('magOpen', s, m.pw || ''));
      if (r.error === 'password') { const p = await ask(bad ? 'كلمة السر غير صحيحة، حاول مرة ثانية' : 'هذا الملف محمي بكلمة سر', '', 'فتح'); if (!p) throw new Error('الملف محمي بكلمة سر.'); m.pw = p; bad = true; continue; }
      if (r.error) throw new Error(ERR[r.error] || ERR.bad); if (bad) await put(m);
      return { n: r.n, heads: r.heads, inner: r.inner, url: i => `page?s=${q}&i=${i}` };
    }
  }
  const z = await unzip(await (await getBody(m.id)).arrayBuffer()), L = z.names.filter(n => IMG.test(n) && !JUNK.test(n)).sort(natural), U = {}, heads = []; let last = null;
  L.forEach((n, i) => { const d = n.includes('/') ? n.split('/').slice(0, -1).join('/') : ''; if (d !== last) { last = d; if (d) heads.push({ t: d.split('/').pop(), p: i, l: 1 }); } });
  return { n: L.length, heads: heads.length > 1 ? heads : null, inner: z.names.filter(n => /\.(cbz|zip|pdf|docx|xlsx|pptx|txt|csv)$/i.test(n) && !JUNK.test(n)).map(name => ({ name })), url: async i => U[i] ||= URL.createObjectURL(new Blob([await z.bytes(L[i])])), bytes: z.bytes, close: () => Object.values(U).forEach(u => URL.revokeObjectURL(u)) };
}

// ---- عرض المكتبة ----
const cover = m => { const e = h('span', { class: 'cov', html: icon(m.type) }); if (Native && m.uri && !m.nocov) { const im = h('img', { loading: 'lazy', alt: '', src: `cover/${m.id}?s=${encodeURIComponent(srcOf(m))}${m.type === 'pdf' ? '&pdf=1' : ''}`, onload: () => e.classList.add('ok'), onerror: () => im.remove() }); e.append(im); } return e; };
const bar = m => h('i', { class: 'prog' }, h('u', { style: { width: (m.pages ? Math.round(((m.page || 0) + 1) / m.pages * 100) : 0) + '%' } }));
export function continueRow(files, open) {
  const L = files.filter(m => m.rt && !m.del && !m.gone && m.pages > 1 && !done(m)).sort((a, b) => b.rt - a.rt).slice(0, 12); if (!L.length) return null;
  return h('section', { class: 'cont' }, h('h2', { class: 'sec' }, 'أكمل القراءة'), h('div', { class: 'shelf' }, L.map(m => h('button', { type: 'button', class: 'card2', onclick: () => open(m), 'aria-label': `أكمل ${m.name}` }, cover(m), bar(m), h('b', {}, raw(m.name)), h('small', {}, `${m.page + 1} من ${m.pages}`)))));
}
export function shelves(files, open, opts, refresh) {
  const G = group(files).sort((a, b) => S.sort === 'name' ? natural(a.name, b.name) : b.t - a.t);
  const acts = h('div', { class: 'row magacts' }, h('button', { class: 'btn', type: 'button', onclick: async () => { if (await addFolder() != null) refresh(); } }, 'إضافة مجلد'), (S.folders || []).length > 0 && h('button', { class: 'btn', type: 'button', onclick: () => foldersUi(refresh) }, 'مجلداتي'), (S.folders || []).length > 0 && ib('restore', 'تحديث المكتبة', async () => { toast('يبحث عن مجلات جديدة…'); const n = await scanAll(); refresh(); toast(n ? `انضافت ${n} مجلة` : 'لا يوجد جديد'); }));
  if (!G.length) return h('div', {}, acts, h('div', { class: 'empty' }, h('p', {}, 'لا توجد مجلات بعد. أضف مجلد المجلات مرة واحدة، أو افتح ملف CBZ أو CBR أو ZIP أو RAR أو PDF.')));
  const series = g => { const close = sheet(g.name, h('ul', { class: 'files chap' }, g.list.map(m => h('li', { class: 'file' + (done(m) ? ' read' : '') }, h('button', { type: 'button', class: 'main', onclick: () => { close(); open(m); } }, cover(m), h('span', {}, h('b', {}, raw(m.name)), h('small', {}, done(m) ? 'مقروءة' : m.page ? `وصلت ${m.page + 1} من ${m.pages}` : 'لم تبدأ'))), ib('more', 'خيارات ' + m.name, () => { close(); opts(m); }))))); };
  return h('div', {}, acts, h('div', { class: 'shelves' }, G.map(g => { const next = g.list.find(m => !done(m)) || g.list[0], one = g.list.length === 1; return h('div', { class: 'ser' }, h('button', { type: 'button', class: 'card2', onclick: () => one ? open(next) : series(g) }, cover(g.list[0]), one ? bar(next) : h('em', {}, g.list.length), h('b', {}, one ? raw(next.name) : g.name === 'فصول متفرقة' ? g.name : raw(g.name)), h('small', {}, one ? (next.page ? `${next.page + 1} من ${next.pages}` : 'لم تبدأ') : `${g.list.filter(done).length} مقروءة`)), one && ib('more', 'خيارات ' + next.name, () => opts(next))); })));
}
// محتويات أرشيف فيه ملفات بدل الصور
export function innerList(m, P, nav, importFile) {
  const go = async x => {
    try {
      if (Native && m.uri) { if (BIG.test(x.name)) return nav.go('read', (await link({ uri: m.uri, name: x.name, size: x.size, pw: '' }, x.name)).id); const b = await (await fetch('src?s=' + encodeURIComponent(m.uri + IN + x.name))).blob(), d = await importFile(new File([b], x.name.split('/').pop())); return nav.go(d.type === 'pdf' ? 'read' : d.type, d.id); }
      const d = await importFile(new File([await P.bytes(x.name)], x.name.split('/').pop())); nav.go(/pdf|mag/.test(d.type) ? 'read' : d.type, d.id);
    } catch (e) { toast('تعذّر فتح الملف: ' + e.message); }
  };
  const L = P.inner.filter(x => !m.inner || !MAG.test(x.name)).sort((a, b) => natural(a.name, b.name));
  return h('div', { class: 'innerlist' }, h('h2', { class: 'sec' }, L.length ? `بداخل هذا الملف ${L.length} ملفات` : 'لا يوجد في هذا الملف صور أو مستندات يمكن فتحها'), h('div', { class: 'toc' }, L.map(x => h('button', { type: 'button', onclick: () => go(x) }, h('i', { html: icon(MAG.test(x.name) ? 'mag' : /\.pdf$/i.test(x.name) ? 'pdf' : 'doc') }), h('span', {}, x.name.replaceAll('/', ' / ')), x.size > 0 && h('small', {}, (x.size / 1048576).toFixed(1) + ' م.ب')))));
}

// قص الحواف: يقارن الحافة بلون زاوية الصفحة ويرجع نسب القص
export function margins(im) {
  const w = 150, hh = Math.max(1, Math.min(600, Math.round(im.naturalHeight * w / im.naturalWidth))), c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, hh);
  const d = x.getImageData(0, 0, w, hh).data, lum = (i, j) => { const k = (j * w + i) * 4; return (d[k] * 3 + d[k + 1] * 6 + d[k + 2]) / 10; }, bg = [lum(1, 1), lum(w - 2, 1), lum(1, hh - 2), lum(w - 2, hh - 2)].sort((a, b) => a - b)[2];
  const blank = (n, f) => { let k = 0; for (let i = 0; i < n; i++) if (Math.abs(f(i) - bg) > 34) k++; return k <= n * .012; }, run = (n, len, f) => { let i = 0; while (i < n * .24 && blank(len, q => f(i, q))) i++; return Math.max(0, i - 1) / n; };
  return { t: run(hh, w, (j, i) => lum(i, j)), b: run(hh, w, (j, i) => lum(i, hh - 1 - j)), l: run(w, hh, (i, j) => lum(i, j)), r: run(w, hh, (i, j) => lum(w - 1 - i, j)) };
}
