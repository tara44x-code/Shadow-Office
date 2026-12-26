// دمج ملفات PDF وتقسيمها
import { tr, raw } from './i18n.js';
import { h, sheet, toast, icon, uid, Native, $$ } from './util.js';
import { list, put } from './db.js';
import { call, ensurePdf } from './native.js';
// "1-3، 5" تصبح [0,1,2,4]
export function pages(text, n) {
  const t = text.replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[،؛;\s]+/g, ',').replace(/[–—]/g, '-'), o = [];
  for (const p of t.split(',').filter(Boolean)) { const m = /^(\d+)(?:-(\d+))?$/.exec(p); if (!m) return null; const a = +m[1], b = +(m[2] || a); if (a < 1 || b < 1 || a > n || b > n) return null; for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) o.push(i - 1); }
  return o.length ? o : null;
}
async function make(name, parts) {
  const id = uid(), n = await call('pdfMake', id, JSON.stringify(parts));
  if (!(n > 0)) throw new Error(n === -2 ? 'أحد الملفات محمي بكلمة سر' : 'تعذّر تجهيز الملف');
  const m = { id, type: 'pdf', name, t: Date.now(), pv: '', pages: n, uri: 'local:' + id }; await put(m); return m;
}
const only = () => { if (Native) return true; toast('أدوات PDF تعمل داخل تطبيق الأندرويد فقط'); return false; };
export async function mergeUi(files, refresh, first) {
  const L = files.filter(f => f.type === 'pdf' && !f.del && !f.gone), pick = first ? [first.id] : [];
  if (L.length < 2) return toast('تحتاج ملفي PDF على الأقل. افتح الملفات أولاً ثم ادمجها');
  const inp = h('input', { class: 'field', value: tr('ملف مدموج'), 'aria-label': 'اسم الملف الجديد' }), box = h('div', { class: 'toc' }), go = h('button', { class: 'btn primary', type: 'button', onclick: run }, 'دمج');
  const draw = () => { box.replaceChildren(...L.map(f => { const i = pick.indexOf(f.id); return h('button', { type: 'button', class: 'pickrow' + (i >= 0 ? ' on' : ''), 'aria-pressed': String(i >= 0), onclick: () => { i >= 0 ? pick.splice(i, 1) : pick.push(f.id); draw(); } }, h('em', {}, i >= 0 ? i + 1 : ''), h('span', {}, raw(f.name))); })); go.disabled = pick.length < 2; go.textContent = tr(pick.length < 2 ? 'اختر ملفين أو أكثر' : `دمج ${pick.length} ملفات`); };
  const close = sheet('دمج ملفات PDF', h('p', { class: 'hint' }, 'اضغط على الملفات بالترتيب الذي تريده. الملفات الأصلية تبقى كما هي.'), box, h('div', { class: 'ask' }, inp, go)); draw();
  async function run() { if (!only()) return; go.disabled = true; go.textContent = tr('يدمج…'); try { for (const id of pick) if (await ensurePdf(L.find(f => f.id === id)) < 1) throw new Error('أحد الملفات تالف أو محمي بكلمة سر'); const m = await make(inp.value.trim() || tr('ملف مدموج'), pick.map(id => ({ id }))); close(); await refresh(); toast(`جاهز: ${m.pages} صفحة`); } catch (e) { toast(e.message); draw(); } }
}
export async function splitUi(meta, refresh) {
  if (!only()) return; const n = await ensurePdf(meta); if (n < 1) return toast('تعذّر فتح الملف'); let mode = 'take';
  const inp = h('input', { class: 'field', inputmode: 'text', placeholder: 'مثال: 1-3، 5', 'aria-label': 'أرقام الصفحات', dir: 'ltr' }), seg = h('div', { class: 'chips wrap' }), hint = h('p', { class: 'hint' }), go = h('button', { class: 'btn primary', type: 'button', onclick: run });
  const M = { take: ['استخراج صفحات', 'اكتب الصفحات التي تريدها بملف جديد، وبالترتيب الذي تكتبه.', 'استخراج'], drop: ['حذف صفحات', 'اكتب الصفحات التي تريد إزالتها. الملف الأصلي يبقى كما هو.', 'حذف وحفظ كملف جديد'], every: ['تقسيم متساوٍ', 'اكتب عدد الصفحات في كل ملف.', 'تقسيم'] };
  const draw = () => { seg.replaceChildren(...Object.entries(M).map(([k, v]) => h('button', { type: 'button', class: 'chip' + (mode === k ? ' on' : ''), onclick: () => { mode = k; inp.value = ''; draw(); } }, v[0]))); hint.textContent = tr(`${M[mode][1]} عدد صفحات الملف: ${n}.`); go.textContent = tr(M[mode][2]); inp.placeholder = mode === 'every' ? 'مثال: 5' : 'مثال: 1-3، 5'; };
  const close = sheet('تقسيم ' + meta.name, seg, hint, h('div', { class: 'ask' }, inp, go)); draw();
  async function run() {
    let sets; const p = pages(inp.value, mode === 'every' ? 1e6 : n); if (!p) return toast(`اكتب أرقاماً صحيحة من 1 إلى ${n}`);
    if (mode === 'take') sets = [p]; else if (mode === 'drop') { sets = [[...Array(n).keys()].filter(i => !p.includes(i))]; if (!sets[0].length) return toast('لا يمكن حذف كل الصفحات'); } else { const k = p[0] + 1; if (p.length > 1 || k >= n) return toast(`اكتب رقماً واحداً أصغر من ${n}`); if (n / k > 60) return toast('سينتج أكثر من 60 ملفاً. اختر رقماً أكبر'); sets = []; for (let i = 0; i < n; i += k) sets.push([...Array(Math.min(k, n - i)).keys()].map(x => x + i)); }
    go.disabled = true; go.textContent = tr('يجهّز…'); try { let i = 0; for (const s of sets) await make(sets.length > 1 ? `${meta.name} ${++i}` : meta.name + tr(mode === 'drop' ? 'x (بعد الحذف)' : 'x (صفحات)').slice(1), [{ id: meta.id, pages: s }]); close(); await refresh(); toast(sets.length > 1 ? `جاهز: ${sets.length} ملفات` : 'الملف الجديد جاهز'); } catch (e) { toast(e.message); go.disabled = false; draw(); }
  }
}
