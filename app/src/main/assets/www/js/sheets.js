// محرر الجداول
import { tr, raw, en, dir as DIR } from './i18n.js';
import { h, ib, sheet, menu, toast, ask, debounce, exportFile, printHtml, safeName, esc, $, $$ } from './util.js';
import { getBody, put } from './db.js';
import { evaluator, ref, colName, parseRef, fmt, shift, literal } from './formula.js';
import { askUi } from './ask.js';
import { chartData, chartSvg, chartPng, KINDS } from './charts.js';
import { toXlsx, toCsv, size, used } from './xlsx.js';
export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export async function exportSheet(meta, kind, share) {
  const s = await getBody(meta.id), n = safeName(meta.name);
  if (kind === 'xlsx') return exportFile(n + '.xlsx', XLSX, toXlsx(s), share);
  if (kind === 'csv') return exportFile(n + '.csv', 'text/csv', toCsv(s), share);
  const v = evaluator(s.cells), [R, C] = used(s); let o = `<h1>${esc(meta.name)}</h1><table>`;
  for (let r = 0; r < R; r++) { o += '<tr>'; for (let c = 0; c < C; c++) { const k = ref(r, c), x = s.cells[k] || {}; o += `<td style="${x.b ? 'font-weight:700;' : ''}${x.bg ? 'background:' + x.bg + ';' : ''}${x.al ? 'text-align:' + x.al : ''}">${esc(fmt(v(k), x.f))}</td>`; } o += '</tr>'; }
  printHtml(meta.name, DIR, o + '</table>' + (s.charts || []).map(c => `<div style="break-inside:avoid;margin:18px 0">${chartSvg(c, chartData(s, c.r), { w: 640, h: 380 }).replace(/width="640" height="380" direction/, 'width="100%" direction')}</div>`).join(''));
}
export async function openSheet(meta, nav) {
  let s = await getBody(meta.id) || { cells: {}, w: {} }, [R, C] = size(s), cur = [0, 0], end = [0, 0], range = false, editing = false, undo = [], redo = [], tds = {};
  const inp = h('input', { class: 'fx', 'aria-label': 'محتوى الخلية', dir: 'auto', enterkeyhint: 'next', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }), name = h('output', { class: 'cellname' }, 'A1');
  const title = h('button', { class: 'title', type: 'button', onclick: rename }, raw(meta.name)), stat = h('small', { class: 'stat' }), wrap = h('div', { class: 'scroll grid' });
  const rb = ib('range', 'تحديد مجموعة خلايا', () => { range = !range; rb.classList.toggle('on', range); if (range) toast('اضغط على آخر خلية في المجموعة'); });
  const bar = h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'أدوات الجدول' }, ib('undo', 'تراجع', () => hist(undo, redo)), ib('redo', 'إعادة', () => hist(redo, undo)), h('hr'), rb, ib('sigma', 'دوال', funcs), ib('chart', 'رسم بياني', charts), ib('down', 'تعبئة للأسفل', fillDown), h('hr'),
    h('button', { class: 'ib tx bold', type: 'button', 'aria-label': 'عريض', onclick: () => fmtSel((x, on) => { x.b = on.b ? 0 : 1; }) }, 'B'), ib('mark', 'لون الخلية', bg), ib('right', 'يمين', () => al('right')), ib('center', 'وسط', () => al('center')), ib('left', 'يسار', () => al('left')),
    h('button', { class: 'ib tx', type: 'button', 'aria-label': 'فواصل الآلاف', onclick: () => nf(',') }, '1,000'), h('button', { class: 'ib tx', type: 'button', 'aria-label': 'خانتان عشريتان', onclick: () => nf('.00') }, '.00'), h('button', { class: 'ib tx', type: 'button', 'aria-label': 'نسبة مئوية', onclick: () => nf('%') }, '%'), h('hr'), ib('sort', 'ترتيب', sort), ib('trash', 'مسح الخلايا', () => { snap(); each(k => delete s.cells[k]); done(); }));
  bar.addEventListener('mousedown', e => e.preventDefault());
  const root = h('main', { class: 'editor' }, h('header', { class: 'bar' }, ib('back', 'رجوع', () => nav.back()), h('div', { class: 'ttl' }, title, stat), ib('share', 'مشاركة', share), ib('more', 'المزيد', more)), h('form', { class: 'fxbar', onsubmit: e => { e.preventDefault(); commit(); move(1, 0); inp.focus(); start(); } }, name, inp, ib('check', 'تم', () => { commit(); inp.blur(); })), wrap, bar);

  function build() {
    tds = {}; const f = document.createDocumentFragment(), hd = h('tr', {}, h('th', { class: 'corner' }));
    for (let c = 0; c < C; c++) hd.append(h('th', { 'data-c': c, style: { minWidth: (s.w?.[c] || 96) + 'px' } }, colName(c)));
    f.append(h('thead', {}, hd)); const tb = h('tbody');
    for (let r = 0; r < R; r++) { const tr = h('tr', {}, h('th', { 'data-r': r }, r + 1)); for (let c = 0; c < C; c++) { const k = ref(r, c); tr.append(tds[k] = h('td', { 'data-k': k })); } tb.append(tr); }
    f.append(tb); wrap.replaceChildren(h('table', {}, f), h('button', { class: 'btn addrow', type: 'button', onclick: () => { R += 30; build(); } }, 'إضافة 30 صفاً')); paint();
  }
  function paint() { const v = evaluator(s.cells); for (const k in tds) { const c = s.cells[k], t = tds[k]; if (!c && !t.dataset.f) continue; const x = c ? v(k) : ''; t.dataset.f = c ? 1 : ''; t.textContent = c ? fmt(x, c.f) : ''; t.className = (x?.error ? 'err ' : '') + (typeof x === 'number' ? 'n' : ''); t.style.cssText = c ? `${c.b ? 'font-weight:700;' : ''}${c.bg ? `background:${c.bg};color:#1c1d1a;` : ''}${c.al ? 'text-align:' + c.al : ''}` : ''; } mark(); }
  const box = () => [Math.min(cur[0], end[0]), Math.min(cur[1], end[1]), Math.max(cur[0], end[0]), Math.max(cur[1], end[1])];
  const each = fn => { const [a, b, c, d] = box(); for (let r = a; r <= c; r++) for (let k = b; k <= d; k++) fn(ref(r, k), r, k); };
  const key = () => ref(...cur), first = () => s.cells[key()] || {};
  function mark() {
    $$('.sel,.cur', wrap).forEach(e => e.classList.remove('sel', 'cur')); let sum = 0, n = 0; const v = evaluator(s.cells);
    each(k => { tds[k]?.classList.add('sel'); const x = s.cells[k] && v(k); if (typeof x === 'number') { sum += x; n++; } }); tds[key()]?.classList.add('cur');
    const [a, b, c, d] = box(); name.textContent = a === c && b === d ? key() : `${ref(a, b)}:${ref(c, d)}`; if (!editing) inp.value = s.cells[key()]?.v ?? '';
    stat.textContent = tr(n > 1 ? `المجموع ${fmt(sum, ',')}، المعدل ${fmt(sum / n, ',')}` : 'محفوظ');
  }
  const snap = () => { undo.push(JSON.stringify(s)); if (undo.length > 60) undo.shift(); redo.length = 0; };
  const hist = (a, b) => { if (editing) { commit(); } if (!a.length) return toast('لا يوجد شيء'); b.push(JSON.stringify(s)); s = JSON.parse(a.pop()); [R, C] = size(s, R, C); build(); dirty(); };
  let changed = false, saving = Promise.resolve();
  const save = () => { if (!changed) return saving; changed = false; meta.t = Date.now(); meta.pv = Object.values(s.cells).map(c => c.v).filter(v => v && String(v)[0] !== '=').slice(0, 8).join('، ').slice(0, 90); return saving = put(meta, s).catch(() => { changed = true; toast('لم يُحفظ! المساحة ممتلئة'); }); };
  const lazy = debounce(save, 400), dirty = () => { changed = true; lazy(); }, flush = () => { if (editing) commit(); lazy.cancel(); return save(); };
  const done = () => { paint(); dirty(); };
  const start = () => { editing = true; };
  function commit() { if (!editing) return; editing = false; const k = key(), v = inp.value.trim(), old = s.cells[k]?.v ?? ''; if (String(old) === v) return; snap(); if (v === '' && !Object.keys(s.cells[k] || {}).some(x => x !== 'v')) delete s.cells[k]; else s.cells[k] = { ...s.cells[k], v }; done(); }
  function move(dr, dc) { cur = end = [Math.min(R - 1, cur[0] + dr), Math.min(C - 1, cur[1] + dc)]; mark(); tds[key()]?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  inp.addEventListener('focus', start); inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp && root.isConnected) commit(); }, 120));
  let ins = null; inp.addEventListener('input', () => { ins = null; });
  wrap.addEventListener('mousedown', e => { if (e.target.closest('td') && editing && canRef()) e.preventDefault(); });
  const canRef = () => inp.value[0] === '=' && (ins || /[=(,;،؛+\-*\/^&<>:]\s*$/.test(inp.value.slice(0, inp.selectionStart)));
  wrap.addEventListener('click', e => {
    const t = e.target.closest('td'), cH = e.target.closest('th[data-c]'), rH = e.target.closest('th[data-r]');
    if (cH) return colMenu(+cH.dataset.c); if (rH) { if (editing) commit(); cur = [+rH.dataset.r, 0]; end = [+rH.dataset.r, C - 1]; return mark(); }
    if (!t) return; const k = t.dataset.k;
    if (editing && canRef()) { // أثناء كتابة معادلة: الضغط على خلية يضيف اسمها
      const a = ins ? ins.a : inp.selectionStart, z = ins ? ins.z : inp.selectionEnd, val = ins && range ? `${ins.k}:${k}` : k; inp.value = inp.value.slice(0, a) + val + inp.value.slice(z); ins = { a, z: a + val.length, k: ins && range ? ins.k : k }; inp.focus(); inp.setSelectionRange(ins.z, ins.z); return;
    }
    if (editing) commit(); ins = null; const p = parseRef(k);
    if (range) { end = p; range = false; rb.classList.remove('on'); return mark(); }
    const same = p[0] === cur[0] && p[1] === cur[1]; cur = end = p; mark(); if (same) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  function fmtSel(fn) { if (editing) commit(); snap(); const on = { ...first() }; each(k => { const c = s.cells[k] = { v: '', ...s.cells[k] }; fn(c, on); }); done(); }
  const al = a => fmtSel(c => { c.al = a; }), nf = f => { const same = first().f === f; fmtSel(c => { if (same) delete c.f; else c.f = f; }); };
  function bg() { const L = ['#fff6b0', '#dcf2cf', '#d3e8f7', '#fbdbe4', '#ffdfbd', '#e4dcf8', '#e7e7e2']; const close = sheet('لون الخلية', h('div', { class: 'dots' }, L.map(x => h('button', { type: 'button', 'aria-label': x, style: { background: x }, onclick: () => { close(); fmtSel(c => { c.bg = x; }); } }))), h('button', { class: 'btn', type: 'button', onclick: () => { close(); fmtSel(c => { delete c.bg; }); } }, 'بدون لون')); }
  // الرسوم: من الخلايا المحددة، وتتحدث مع الأرقام
  function charts() {
    if (editing) commit(); const [a, b, c, d] = box(), many = a !== c || b !== d, rg = `${ref(a, b)}:${ref(c, d)}`;
    if (many && chartData(s, rg).series.length) return chartEdit({ t: 'bar', r: rg, title: '' }, -1); if (!(s.charts || []).length) return toast('حدد الجدول أولاً: أول خلية، ثم زر التحديد، ثم آخر خلية');
    chartList();
  }
  const dark = () => document.documentElement.dataset.theme === 'dark', view = q => { const w = Math.min(560, innerWidth - 40), e = h('div', { class: 'chart', html: chartSvg(q, chartData(s, q.r), { w, h: Math.round(w * (q.t === 'pie' && w <= 460 ? 1.05 : .74)), dark: dark() }) }), tip = h('output', { class: 'tip' }); e.append(tip); e.addEventListener('pointerdown', x => { const t = x.target.closest('[data-tip]'); tip.textContent = t ? t.dataset.tip : ''; }); return e; };
  function chartList() { const close = sheet('الرسوم البيانية', ...(s.charts || []).map((q, i) => h('div', { class: 'chartbox' }, view(q), h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => { close(); chartEdit(q, i); } }, 'تعديل'), h('button', { class: 'btn', type: 'button', onclick: async () => exportFile(safeName(q.title || meta.name) + '.png', 'image/png', await chartPng(q, chartData(s, q.r), false), true) }, 'مشاركة كصورة'), h('button', { class: 'btn danger', type: 'button', onclick: () => { close(); snap(); s.charts.splice(i, 1); done(); toast('انحذف الرسم'); } }, 'حذف'))))); }
  function chartEdit(q0, i) {
    const q = { ...q0 }, prev = h('div', {}), kinds = h('div', { class: 'chips wrap' }), tt = h('input', { class: 'field', value: q.title || '', placeholder: 'عنوان الرسم', 'aria-label': 'عنوان الرسم', oninput: e => { q.title = e.target.value; prev.replaceChildren(view(q)); } });
    const draw = () => { kinds.replaceChildren(...Object.entries(KINDS).map(([k, t]) => h('button', { type: 'button', class: 'chip' + (q.t === k ? ' on' : ''), onclick: () => { q.t = k; draw(); } }, t))); prev.replaceChildren(view(q)); };
    const close = sheet(i < 0 ? 'رسم بياني جديد' : 'تعديل الرسم', kinds, prev, h('div', { class: 'ask' }, tt, h('button', { class: 'btn primary', type: 'button', onclick: () => { close(); snap(); s.charts ||= []; if (i < 0) s.charts.push(q); else s.charts[i] = q; done(); chartList(); } }, 'حفظ الرسم')), i < 0 && (s.charts || []).length > 0 && h('button', { class: 'btn', type: 'button', onclick: () => { close(); chartList(); } }, `الرسوم المحفوظة (${s.charts.length})`)); draw();
  }
  function funcs() {
    if (editing) commit(); const [a, b, c, d] = box(), many = a !== c || b !== d;
    const quick = f => { let rg, at = cur; if (many) { rg = `${ref(a, b)}:${ref(c, d)}`; at = [c + 1, b]; if (at[0] >= R) { R += 30; build(); } } else { let r = cur[0] - 1; const v = evaluator(s.cells); while (r >= 0 && typeof v(ref(r, cur[1])) === 'number' && s.cells[ref(r, cur[1])]) r--; if (r === cur[0] - 1) { inp.focus(); inp.value = `=${f}(`; start(); toast('اضغط على الخلايا المطلوبة'); return; } rg = `${ref(r + 1, cur[1])}:${ref(cur[0] - 1, cur[1])}`; } snap(); cur = end = at; s.cells[key()] = { ...s.cells[key()], v: `=${f}(${rg})` }; done(); };
    const put2 = t => { inp.focus(); start(); inp.value = t; inp.setSelectionRange(t.length, t.length); };
    menu('دوال جاهزة', [['sigma', 'المجموع SUM', () => quick('SUM')], ['sigma', 'المعدل AVERAGE', () => quick('AVERAGE')], ['sigma', 'العدد COUNT', () => quick('COUNT')], ['sigma', 'الأكبر MAX', () => quick('MAX')], ['sigma', 'الأصغر MIN', () => quick('MIN')], ['info', 'شرط IF', () => put2('=IF(')], ['info', 'بحث VLOOKUP', () => put2('=VLOOKUP(')], ['info', 'جمع بشرط SUMIF', () => put2('=SUMIF(')]]);
  }
  function fillDown() { if (editing) commit(); const [a, b, c, d] = box(); if (a === c) return toast('حدد مجموعة خلايا أولاً'); snap(); for (let k = b; k <= d; k++) { const x = s.cells[ref(a, k)]; for (let r = a + 1; r <= c; r++) { if (!x) delete s.cells[ref(r, k)]; else s.cells[ref(r, k)] = { ...x, v: String(x.v)[0] === '=' ? shift(String(x.v), r - a, 0) : x.v }; } } done(); }
  function sort() {
    if (editing) commit(); const [a, b, c, d] = box(); if (a === c) return toast('حدد الصفوف المطلوب ترتيبها أولاً');
    const go = m => { const v = evaluator(s.cells), rows = []; for (let r = a; r <= c; r++) { const x = v(ref(r, b)); rows.push({ r, x: x?.error ?? x, c: [...Array(d - b + 1)].map((_, i) => s.cells[ref(r, b + i)]) }); } rows.sort((p, q) => { if (p.x === '' || q.x === '') return (p.x === '') - (q.x === ''); const np = typeof p.x === 'number', nq = typeof q.x === 'number'; return m * (np && nq ? p.x - q.x : np !== nq ? (np ? -1 : 1) : String(p.x).localeCompare(String(q.x), 'ar')); }); snap(); rows.forEach((o, i) => o.c.forEach((x, j) => { const k = ref(a + i, b + j); if (!x) delete s.cells[k]; else s.cells[k] = String(x.v)[0] === '=' ? { ...x, v: shift(String(x.v), a + i - o.r, 0) } : x; })); done(); };
    menu('ترتيب حسب أول عمود محدد', [['sort', 'تصاعدي', () => go(1)], ['sort', 'تنازلي', () => go(-1)]]);
  }
  function colMenu(c) { if (editing) commit(); cur = [0, c]; end = [R - 1, c]; mark(); const w = x => () => { snap(); (s.w ||= {})[c] = Math.max(48, Math.min(320, (s.w[c] || 96) + x)); build(); dirty(); }; menu('العمود ' + colName(c), [['plus', 'توسيع', w(40)], ['x', 'تضييق', w(-30)]]); }
  async function rename() { const n = await ask('اسم الملف', meta.name); if (n) { meta.name = n; title.textContent = n; await put(meta); } }
  const exp = (k, sh) => async () => { await flush(); try { await exportSheet(meta, k, sh); } catch (e) { toast('تعذّر التصدير: ' + e.message); } };
  function share() { menu('مشاركة ' + meta.name, [['sheet', 'ملف إكسل', exp('xlsx', true)], ['text', 'ملف CSV', exp('csv', true)], ['pdf', 'PDF (احفظه من نافذة الطباعة ثم شاركه)', exp('pdf')]]); }
  function more() { menu(meta.name, [['spark', 'اطلب من كلود', async () => { await flush(); askUi(meta); }], ['save', 'حفظ كملف إكسل', exp('xlsx')], ['pdf', 'طباعة أو حفظ PDF', exp('pdf')], ['doc', 'حفظ CSV', exp('csv')], ['share', 'مشاركة ملف إكسل', exp('xlsx', true)], ['edit', 'إعادة التسمية', rename]]); }
  const vis = () => document.hidden && flush();
  return { root, mounted() { document.addEventListener('visibilitychange', vis); build(); }, async leave() { document.removeEventListener('visibilitychange', vis); await flush(); } };
}
