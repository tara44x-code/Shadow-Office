// محرر المستندات
import { tr, raw, en, dir as DIR } from './i18n.js';
import { h, ib, icon, sheet, menu, toast, ask, $$, $, clean, debounce, exportFile, printHtml, safeName, esc } from './util.js';
import { getBody, put } from './db.js';
import { askUi } from './ask.js';
import { toDocx } from './docx.js';
export const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export async function exportDoc(meta, kind, share) {
  const b = await getBody(meta.id), n = safeName(meta.name);
  if (kind === 'pdf') return printHtml(meta.name, b.dir, b.html);
  if (kind === 'docx') return exportFile(n + '.docx', DOCX, await toDocx(b.html, b.dir), share);
  const d = h('div', { html: b.html.replace(/<br>/g, '\n').replace(/<\/(p|div|h\d|li|tr)>/g, '\n</$1>').replace(/<\/td>/g, '\t</td>') });
  exportFile(n + '.txt', 'text/plain', d.textContent, share);
}
export async function openWriter(meta, nav) {
  const body = await getBody(meta.id) || { html: '', dir: 'rtl' };
  const ed = h('article', { class: 'paper edit', contenteditable: 'true', dir: body.dir, role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'نص المستند', spellcheck: 'false', 'data-ph': 'اكتب هنا…' });
  ed.innerHTML = body.html || '<p><br></p>';
  const title = h('button', { class: 'title', type: 'button', onclick: rename }, raw(meta.name)), stat = h('small', { class: 'stat' });
  const cmd = (c, v) => { ed.focus(); document.execCommand('styleWithCSS', false, true); document.execCommand(c, false, v); if (/List$/.test(c)) unnest(); state(); changed(); };
  // المتصفح يضع القائمة داخل فقرة أحياناً، وهذا هيكل غير صالح
  const keepSel = fn => { const s = getSelection(), a = [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset]; fn(); if (a[0]?.isConnected && a[2]?.isConnected) s.setBaseAndExtent(...a); };
  const unnest = () => { const bad = $$('p>ul,p>ol', ed); if (bad.length) keepSel(() => bad.forEach(l => { const p = l.parentNode; if (p?.tagName === 'P') p.replaceWith(...p.childNodes); })); };
  // إدراج عنصر كامل بعد الفقرة أو القائمة الحالية
  const insertBlock = el => { let n = getSelection().anchorNode; while (n && n.parentNode !== ed) n = n.parentNode; const after = h('p', {}, h('br')); if (n) { n.after(el, after); if (n.nodeName === 'P' && !n.textContent.trim() && !n.querySelector('img')) n.remove(); } else ed.append(el, after); };
  const t = (i, l, fn, c) => { const b = ib(i, l, fn); if (c) b.dataset.c = c; return b; };
  const txt = (s, l, c) => h('button', { class: 'ib tx ' + c, type: 'button', 'aria-label': l, title: l, 'data-c': c, onclick: () => cmd(c) }, s);
  const bar = h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'أدوات التنسيق' },
    t('undo', 'تراجع', () => cmd('undo')), t('redo', 'إعادة', () => cmd('redo')), h('hr'),
    h('button', { class: 'ib wide', type: 'button', onclick: styles }, 'النمط'), txt('B', 'عريض', 'bold'), txt('I', 'مائل', 'italic'), txt('U', 'تحته خط', 'underline'), txt('S', 'يتوسطه خط', 'strikeThrough'),
    t('text', 'حجم الخط', sizes), t('color', 'لون النص', () => colors('foreColor')), t('mark', 'قلم تظليل', () => colors('hiliteColor')), h('hr'),
    t('right', 'يمين', () => cmd('justifyRight'), 'justifyRight'), t('center', 'وسط', () => cmd('justifyCenter'), 'justifyCenter'), t('left', 'يسار', () => cmd('justifyLeft'), 'justifyLeft'), t('just', 'ضبط', () => cmd('justifyFull'), 'justifyFull'), h('hr'),
    t('ul', 'قائمة نقطية', () => cmd('insertUnorderedList'), 'insertUnorderedList'), t('ol', 'قائمة مرقمة', () => cmd('insertOrderedList'), 'insertOrderedList'), t('sheet', 'جدول', table), t('image', 'صورة', image), t('dir', 'اتجاه الكتابة', flip), t('clean', 'إزالة التنسيق', () => cmd('removeFormat')));
  bar.addEventListener('mousedown', e => e.preventDefault());
  const scroller = h('div', { class: 'scroll' }, ed);
  const root = h('main', { class: 'editor' }, h('header', { class: 'bar' }, ib('back', 'رجوع', () => nav.back()), h('div', { class: 'ttl' }, title, stat), ib('book', 'وضع القراءة', async () => { await flush(); nav.go('read', meta.id); }), ib('search', 'بحث واستبدال', find), ib('share', 'مشاركة', share), ib('more', 'المزيد', more)), scroller, bar);

  let dirty = false, saving = Promise.resolve();
  const save = () => { if (!dirty) return saving; dirty = false; meta.t = Date.now(); meta.pv = ed.textContent.replace(/\s+/g, ' ').trim().slice(0, 90); return saving = put(meta, { html: ed.innerHTML, dir: ed.dir }).then(count, () => { dirty = true; stat.textContent = tr('لم يُحفظ! المساحة ممتلئة'); }); };
  const lazy = debounce(save, 500), flush = () => { lazy.cancel(); return save(); };
  const changed = () => { dirty = true; stat.textContent = tr('يحفظ…'); lazy(); };
  const count = () => { const w = ed.textContent.trim().split(/\s+/).filter(Boolean).length; stat.textContent = tr(`${w} كلمة، محفوظ`); };
  ed.addEventListener('input', () => { if (!ed.firstChild) ed.innerHTML = '<p><br></p>'; changed(); });
  ed.addEventListener('paste', e => { e.preventDefault(); const d = e.clipboardData, x = d.getData('text/html'); if (x) document.execCommand('insertHTML', false, clean(x)); else document.execCommand('insertText', false, d.getData('text/plain')); });
  ed.addEventListener('click', e => { if (e.target.tagName === 'IMG') imgMenu(e.target); });
  const state = () => { if (!root.isConnected) return; for (const b of $$('[data-c]', bar)) { let on = false; try { on = document.queryCommandState(b.dataset.c); } catch { /* غير مدعوم */ } b.classList.toggle('on', on); } };
  let saved = null;
  const sel = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) saved = s.getRangeAt(0).cloneRange(); state(); };
  const back = () => { ed.focus(); if (saved) { const s = getSelection(); s.removeAllRanges(); s.addRange(saved); } };
  const pick = (title2, items) => { sel(); const close = sheet(title2, h('div', { class: 'chips wrap' }, items.map(([l, fn, st]) => h('button', { type: 'button', class: 'chip', style: st || {}, onclick: () => { close(); back(); fn(); } }, l)))); };
  function styles() { pick('نمط الفقرة', [['نص عادي', () => cmd('formatBlock', 'P')], ['عنوان رئيسي', () => cmd('formatBlock', 'H1'), { fontSize: '1.35rem', fontWeight: 700 }], ['عنوان فرعي', () => cmd('formatBlock', 'H2'), { fontSize: '1.15rem', fontWeight: 700 }], ['عنوان صغير', () => cmd('formatBlock', 'H3'), { fontWeight: 700 }], ['اقتباس', () => cmd('formatBlock', 'BLOCKQUOTE'), { fontStyle: 'italic' }], ['خط فاصل', () => cmd('insertHorizontalRule')]]); }
  function sizes() { pick('حجم الخط', [10, 12, 14, 16, 18, 22, 28, 36, 48].map(n => [String(n), () => { document.execCommand('styleWithCSS', false, false); document.execCommand('fontSize', false, 7); for (const f of $$('font[size="7"]', ed)) { const s = h('span', { style: { fontSize: n + 'pt' } }); s.append(...f.childNodes); for (const k of $$('[style*="font-size"]', s)) k.style.fontSize = ''; f.replaceWith(s); } changed(); }])); }
  function colors(c) {
    const bg = c === 'hiliteColor', L = bg ? ['#fff176', '#c5f0a4', '#a9ecf0', '#ffc9de', '#ffd3a1', '#d9cdfa'] : ['#1c1d1a', '#c62828', '#d2691e', '#9a7b1f', '#2e7d32', '#00796b', '#1565c0', '#6a3fb5', '#ad1457', '#757575'];
    sel(); const close = sheet(bg ? 'لون التظليل' : 'لون النص', h('div', { class: 'dots' }, L.map(x => h('button', { type: 'button', 'aria-label': x, style: { background: x }, onclick: () => { close(); back(); cmd(c, x); } }))), h('button', { class: 'btn', type: 'button', onclick: () => { close(); back(); if (bg) cmd(c, 'transparent'); else { const s = getSelection(); if (s.rangeCount) for (const e of $$('[style*="color"]', ed)) if (s.containsNode(e, true)) e.style.color = ''; changed(); } } }, bg ? 'بدون تظليل' : 'اللون الأصلي'));
  }
  const cellAt = () => { const n = getSelection().anchorNode, e = n?.nodeType === 1 ? n : n?.parentElement, c = e?.closest?.('td,th'); return c && ed.contains(c) ? c : null; };
  function table() {
    sel(); const c = cellAt();
    if (!c) {
      let r = 3, k = 3; const st = (l, get, set) => { const o = h('output', {}, get()); const b = d => () => { set(Math.max(1, Math.min(12, get() + d))); o.textContent = get(); }; return h('div', { class: 'stepper' }, h('span', {}, l), h('button', { type: 'button', 'aria-label': 'تقليل ' + l, onclick: b(-1) }, '−'), o, h('button', { type: 'button', 'aria-label': 'زيادة ' + l, onclick: b(1) }, '+')); };
      const close = sheet('إدراج جدول', st('الصفوف', () => r, v => r = v), st('الأعمدة', () => k, v => k = v), h('button', { class: 'btn primary', type: 'button', onclick: () => { close(); back(); const tb = h('table', { html: `<tbody>${`<tr>${'<td><br></td>'.repeat(k)}</tr>`.repeat(r)}</tbody>` }); insertBlock(tb); const g = getSelection(); g.collapse(tb.rows[0].cells[0], 0); tb.scrollIntoView({ block: 'nearest' }); changed(); } }, 'إدراج')); return;
    }
    const row = c.parentNode, tb = c.closest('table'), i = c.cellIndex, nc = () => h('td', {}, h('br'));
    menu('الجدول', [['plus', 'صف تحت', () => { row.after(h('tr', {}, [...row.cells].map(nc))); changed(); }], ['plus', 'عمود بعده', () => { for (const r of tb.rows) (r.cells[Math.min(i, r.cells.length - 1)]).after(nc()); changed(); }], ['mark', 'لون الخلية', () => { const close = sheet('لون الخلية', h('div', { class: 'dots' }, ['#fff6b0', '#dcf2cf', '#d3e8f7', '#fbdbe4', '#e7e7e2'].map(x => h('button', { type: 'button', 'aria-label': x, style: { background: x }, onclick: () => { c.style.backgroundColor = x; close(); changed(); } }))), h('button', { class: 'btn', type: 'button', onclick: () => { c.style.backgroundColor = ''; close(); changed(); } }, 'بدون لون')); }], ['x', 'حذف الصف', () => { row.remove(); if (!tb.rows.length) tb.remove(); changed(); }], ['x', 'حذف العمود', () => { for (const r of [...tb.rows]) r.cells[i]?.remove(); if (!tb.rows[0]?.cells.length) tb.remove(); changed(); }], ['trash', 'حذف الجدول', () => { tb.remove(); changed(); }, 'danger']]);
  }
  function image() {
    sel(); const f = h('input', { type: 'file', accept: 'image/*', onchange: async () => {
      const file = f.files[0]; if (!file) return;
      try { const im = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(im.width, im.height)), c = h('canvas', { width: Math.round(im.width * k), height: Math.round(im.height * k) }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); back(); document.execCommand('insertHTML', false, `<img src="${c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', .85)}">`); changed(); } catch { toast('تعذّر فتح الصورة'); }
    } }); f.click();
  }
  const imgMenu = im => { ed.blur(); menu('الصورة', [...[25, 50, 75, 100].map(p => ['image', `عرض ${p}%`, () => { im.style.width = p + '%'; changed(); }]), ['trash', 'حذف الصورة', () => { im.remove(); changed(); }, 'danger']]); };
  function flip() { ed.dir = ed.dir === 'rtl' ? 'ltr' : 'rtl'; changed(); toast(ed.dir === 'rtl' ? 'الكتابة من اليمين' : 'الكتابة من اليسار'); }
  async function rename() { const n = await ask('اسم الملف', meta.name); if (n) { meta.name = n; title.textContent = n; await put(meta); } }
  function find() {
    if ($('.find', root)) return $('.find', root).remove();
    const a = h('input', { class: 'field', placeholder: 'ابحث', 'aria-label': 'ابحث' }), b = h('input', { class: 'field', placeholder: 'استبدل بـ', 'aria-label': 'استبدل بـ' }), o = h('output', {}); let at = -1;
    const hits = () => { const q = a.value.toLowerCase(), r = []; if (!q) return r; const w = document.createTreeWalker(ed, 4); while (w.nextNode()) { const s = w.currentNode.data.toLowerCase(); let i = -1; while ((i = s.indexOf(q, i + 1)) >= 0) r.push([w.currentNode, i]); } return r; };
    const next = () => { const x = hits(); if (!x.length) { o.textContent = tr(a.value ? 'لا نتائج' : ''); return; } at = (at + 1) % x.length; const [n, i] = x[at], r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + a.value.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); n.parentElement.scrollIntoView({ block: 'center' }); o.textContent = tr(`${at + 1} من ${x.length}`); };
    const all = () => { const x = hits(), L = a.value.length; let end = null, last = Infinity, k = 0; for (const [n, i] of x.reverse()) { if (n === end && i + L > last) continue; n.replaceData(i, L, b.value); end = n; last = i; k++; } o.textContent = tr(`استُبدل ${k}`); if (k) changed(); };
    a.oninput = () => { at = -1; o.textContent = tr(a.value ? hits().length + ' نتيجة' : ''); };
    scroller.before(h('form', { class: 'find', onsubmit: e => { e.preventDefault(); next(); } }, a, h('button', { class: 'btn', type: 'submit' }, 'التالي'), b, h('button', { class: 'btn', type: 'button', onclick: all }, 'استبدال الكل'), o)); a.focus();
  }
  const exp = (k, s) => async () => { await flush(); try { await exportDoc(meta, k, s); } catch (e) { toast('تعذّر التصدير: ' + e.message); } };
  function share() { menu('مشاركة ' + meta.name, [['doc', 'ملف وورد', exp('docx', true)], ['text', 'نص فقط', exp('txt', true)], ['pdf', 'PDF (احفظه من نافذة الطباعة ثم شاركه)', exp('pdf')]]); }
  function more() { menu(meta.name, [['spark', 'اطلب من كلود', async () => { await flush(); askUi(meta); }], ['save', 'حفظ كملف وورد', exp('docx')], ['pdf', 'طباعة أو حفظ PDF', exp('pdf')], ['doc', 'حفظ كنص', exp('txt')], ['share', 'مشاركة ملف وورد', exp('docx', true)], ['edit', 'إعادة التسمية', rename]]); }
  const vis = () => document.hidden && flush();
  return { root, mounted() { document.addEventListener('selectionchange', sel); document.addEventListener('visibilitychange', vis); document.execCommand('defaultParagraphSeparator', false, 'p'); count(); }, async leave() { document.removeEventListener('selectionchange', sel); document.removeEventListener('visibilitychange', vis); await flush(); } };
}
