// محرر العروض التقديمية ووضع العرض
import { tr, raw, en, dir as DIR } from './i18n.js';
import { h, ib, icon, sheet, menu, toast, ask, debounce, exportFile, printHtml, safeName, layers, esc, Native, $, $$ } from './util.js';
import { getBody, put } from './db.js';
import { EFFECTS, effectOf } from './filters.js';
import { askUi } from './ask.js';
import { toPptx } from './pptx.js';
export const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
export const SW = 960, SH = 540;
export const THEMES = [['paper', 'ورق', '#ffffff', '#1c1d1a', '#80632f'], ['night', 'ليلي', '#171916', '#f0f1ea', '#dfee4e'], ['navy', 'كحلي', '#14233d', '#f3f6fb', '#ffb547'], ['green', 'أخضر', '#123d2d', '#f1f7f2', '#f3cf6b'], ['rose', 'وردي', '#fbeef0', '#4a1f2b', '#b5475a'], ['sky', 'سماوي', '#e9f3fb', '#17324d', '#1f6fb2'], ['wine', 'عنابي', '#47172a', '#fdf3f5', '#f0b98d']].map(([id, name, bg, ink, acc]) => ({ id, name, bg, ink, acc }));
export const themeOf = d => THEMES.find(t => t.id === d.theme) || THEMES[0];
export const col = (c, t) => c === 'acc' ? t.acc : !c || c === 'ink' ? t.ink : c;
const T = (x, y, w, hh, s, v, o = {}) => ({ k: 't', x, y, w, h: hh, s, v: tr(v), ...(en ? { dir: 'ltr' } : {}), ...o }), R = (x, y, w, hh, c = 'acc') => ({ k: 'r', x, y, w, h: hh, c });
export const LAYOUTS = [
  ['عنوان', () => [R(400, 330, 160, 6), T(80, 180, 800, 130, 60, 'عنوان العرض', { b: 1, al: 'center' }), T(80, 355, 800, 60, 26, 'اسمك أو التاريخ', { al: 'center' })]],
  ['نقاط', () => [T(60, 40, 840, 80, 42, 'عنوان الشريحة', { b: 1 }), R(780, 122, 120, 5), T(60, 155, 840, 330, 28, 'النقطة الأولى\nالنقطة الثانية\nالنقطة الثالثة', { ul: 1 })]],
  ['عمودان', () => [T(60, 40, 840, 80, 42, 'مقارنة', { b: 1 }), T(500, 150, 400, 340, 26, 'العمود الأول', { ul: 1 }), T(60, 150, 400, 340, 26, 'العمود الثاني', { ul: 1 })]],
  ['اقتباس', () => [R(860, 150, 8, 220), T(90, 150, 740, 170, 40, 'اكتب الاقتباس هنا', { i: 1 }), T(90, 330, 740, 50, 24, 'اسم القائل', { c: 'acc' })]],
  ['فارغة', () => []],
];
// بالإنكليزية تنعكس القوالب لأن القراءة من اليسار
if (en) for (const l of LAYOUTS) { const f = l[1]; l[1] = () => f().map(e => ({ ...e, x: SW - e.x - e.w })); }
export const newDeck = () => ({ theme: 'night', fx: 'slide', slides: [{ els: LAYOUTS[0][1]() }] });

export function render(d, s) {
  const t = themeOf(d), e = h('div', { class: 'sl', style: { background: s.bg || t.bg, color: t.ink } });
  s.els.forEach((x, i) => {
    const st = { left: x.x + 'px', top: x.y + 'px', width: x.w + 'px', height: x.h + 'px' }; let n;
    if (x.k === 'i') n = h('img', { src: x.v, alt: '', draggable: 'false' });
    else if (x.k === 'r') { n = h('div'); st.background = col(x.c, t); }
    else { n = h('div', { class: 'tx2' + (x.ul ? ' ul' : ''), dir: x.dir || 'rtl' }); Object.assign(st, { fontSize: x.s + 'px', color: col(x.c, t), fontWeight: x.b ? 700 : 400, fontStyle: x.i ? 'italic' : '', textAlign: x.al || '' }); fillText(n, x); }
    n.classList.add('el'); n.dataset.i = i; Object.assign(n.style, st); e.append(n);
  });
  return e;
}
const fillText = (n, x) => n.replaceChildren(...String(x.v).split('\n').map(l => h('p', {}, l || h('br'))));
export function scaled(d, s, w) { const e = render(d, s), k = w / SW; e.style.transform = `scale(${k})`; return h('div', { class: 'slw', style: { width: w + 'px', height: SH * k + 'px' } }, e); }
export async function exportSlides(meta, kind, share) {
  const d = await getBody(meta.id), n = safeName(meta.name);
  if (kind === 'pptx') return exportFile(n + '.pptx', PPTX, toPptx(d), share);
  const css = '<style>@page{size:A4 landscape;margin:0}body{margin:0}.pg{width:1122px;height:780px;display:flex;align-items:center;break-after:page;overflow:hidden}.pg:last-child{break-after:auto}.z{width:960px;height:540px;transform:scale(1.168);transform-origin:0 50%;direction:ltr}.sl{position:relative;width:960px;height:540px;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}.el{position:absolute;box-sizing:border-box}.tx2{line-height:1.4;overflow-wrap:anywhere}.tx2 p{margin:0!important}.tx2.ul p{padding-inline-start:1.1em;position:relative}.tx2.ul p:before{content:"•";position:absolute;inset-inline-start:0}img.el{object-fit:contain}</style>';
  printHtml(meta.name, 'ltr', css + d.slides.map(s => `<div class="pg"><div class="z">${render(d, s).outerHTML}</div></div>`).join(''), true);
}

export async function openSlides(meta, nav) {
  let d = await getBody(meta.id) || newDeck(), at = 0, sel = -1, undo = [], redo = [], editing = false;
  const title = h('button', { class: 'title', type: 'button', onclick: rename }, raw(meta.name)), stat = h('small', { class: 'stat' }, 'محفوظ');
  const stage = h('div', { class: 'sl-stage' }), strip = h('div', { class: 'sl-strip' }), bar = h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'أدوات العرض' });
  const root = h('main', { class: 'editor slides' }, h('header', { class: 'bar' }, ib('back', 'رجوع', () => nav.back()), h('div', { class: 'ttl' }, title, stat), ib('play', 'بدء العرض', async () => { await flush(); present(d, at); }), ib('share', 'مشاركة', share), ib('more', 'المزيد', more)), stage, strip, bar);
  const cur = () => d.slides[at], el = () => cur().els[sel];
  let changed = false, saving = Promise.resolve();
  const save = () => { if (!changed) return saving; changed = false; meta.t = Date.now(); meta.pv = d.slides.flatMap(s => s.els).filter(x => x.k === 't').map(x => x.v).join(' ').replace(/\s+/g, ' ').slice(0, 90); return saving = put(meta, d).then(() => { stat.textContent = tr(`${d.slides.length} شرائح، محفوظ`); }, () => { changed = true; stat.textContent = tr('لم يُحفظ! المساحة ممتلئة'); }); };
  const lazy = debounce(save, 500), flush = () => { endEdit(); lazy.cancel(); return save(); }, dirty = () => { changed = true; stat.textContent = tr('يحفظ…'); lazy(); };
  const snap = () => { undo.push(JSON.stringify(d)); if (undo.length > 30) undo.shift(); redo.length = 0; };
  const hist = (a, b) => { endEdit(); if (!a.length) return toast('لا يوجد شيء'); b.push(JSON.stringify(d)); d = JSON.parse(a.pop()); at = Math.min(at, d.slides.length - 1); sel = -1; draw(); dirty(); };
  const act = fn => () => { endEdit(); snap(); fn(); draw(); dirty(); };
  let k = 1, node;
  function drawStage() {
    const w = Math.min(stage.clientWidth - 20, (stage.clientHeight - 20) * SW / SH) || 340; k = w / SW;
    const box = scaled(d, cur(), w); node = box.firstChild; stage.replaceChildren(box);
    if (el()) { const n = $(`.el[data-i="${sel}"]`, node); n.classList.add('pick'); node.append(h('i', { class: 'grip', 'aria-label': 'تغيير الحجم', style: { left: el().x + 'px', top: el().y + el().h + 'px', transform: `translate(-50%,-50%) scale(${1 / k})` } })); }
  }
  function draw() { drawStage(); drawStrip(); drawBar(); }
  function drawStrip() { strip.replaceChildren(...d.slides.map((s, i) => h('button', { type: 'button', class: i === at ? 'on' : '', 'aria-label': 'شريحة ' + (i + 1), onclick: () => { endEdit(); if (i === at) return slideMenu(); at = i; sel = -1; draw(); } }, scaled(d, s, 104), h('small', {}, i + 1))), h('button', { type: 'button', class: 'addsl', 'aria-label': 'شريحة جديدة', html: icon('plus'), onclick: addSlide })); $('.on', strip)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  function drawBar() {
    const x = el(), t = (s, l, fn, on) => h('button', { class: 'ib tx' + (on ? ' on' : ''), type: 'button', 'aria-label': l, onclick: fn }, s), tg = (a, v) => act(() => { x[a] = x[a] === v ? 0 : v; });
    const base = [ib('undo', 'تراجع', () => hist(undo, redo)), ib('redo', 'إعادة', () => hist(redo, undo)), h('hr')];
    if (!x) bar.replaceChildren(...base, ib('text', 'إضافة نص', act(() => { cur().els.push(T(230, 200, 500, 80, 32, 'نص جديد')); sel = cur().els.length - 1; })), ib('image', 'إضافة صورة', image), ib('rect', 'إضافة شكل', act(() => { cur().els.push(R(380, 220, 200, 100)); sel = cur().els.length - 1; })), ib('color', 'ثيم العرض', theme), ib('page', 'حركة الانتقال', fx), ib('copy', 'تكرار الشريحة', act(dup)), ib('trash', 'حذف الشريحة', delSlide));
    else bar.replaceChildren(...base, ...(x.k === 't' ? [ib('edit', 'تعديل النص', edit), t('A+', 'تكبير', act(() => { x.s = Math.min(140, x.s + 4); })), t('A−', 'تصغير', act(() => { x.s = Math.max(12, x.s - 4); })), t('B', 'عريض', tg('b', 1), x.b), t('I', 'مائل', tg('i', 1), x.i), ib('ul', 'نقاط', tg('ul', 1), x.ul ? 'on' : ''), ib('right', 'يمين', act(() => { x.al = 'right'; })), ib('center', 'وسط', act(() => { x.al = 'center'; })), ib('left', 'يسار', act(() => { x.al = 'left'; }))] : []), x.k !== 'i' && ib('color', 'اللون', color), ib('front', 'إلى الأمام', act(() => { cur().els.push(...cur().els.splice(sel, 1)); sel = cur().els.length - 1; })), ib('copy', 'نسخ العنصر', act(() => { cur().els.push({ ...x, x: Math.min(SW - 60, x.x + 24), y: Math.min(SH - 40, x.y + 24) }); sel = cur().els.length - 1; })), ib('trash', 'حذف العنصر', act(() => { cur().els.splice(sel, 1); sel = -1; })));
    for (const f of [...bar.childNodes]) if (f.nodeType === 3) f.remove();
  }
  // السحب وتغيير الحجم والاختيار
  let g = null;
  stage.addEventListener('pointerdown', e => {
    if (editing && e.target.closest('[contenteditable]')) return; endEdit();
    const gr = e.target.closest('.grip'), n = e.target.closest('.el'); if (!gr && !n) { if (sel >= 0) { sel = -1; draw(); } return; }
    const i = gr ? sel : +n.dataset.i, was = i === sel; if (!was) { sel = i; draw(); } const x = el(); g = { x: e.clientX, y: e.clientY, o: { ...x }, gr, was, m: false }; try { stage.setPointerCapture(e.pointerId); } catch { /* حدث مصطنع */ }
  });
  stage.addEventListener('pointermove', e => {
    if (!g) return; const dx = (e.clientX - g.x) / k, dy = (e.clientY - g.y) / k; if (!g.m) { if (Math.hypot(dx, dy) * k < 6) return; g.m = true; snap(); } const x = el(), o = g.o;
    if (g.gr) { const w = Math.max(30, Math.min(o.x + o.w, o.w - dx)); x.h = Math.max(8, x.k === 'i' ? o.h * w / o.w : o.h + dy); x.w = w; x.x = o.x + o.w - w; }
    else { x.x = Math.max(20 - o.w, Math.min(SW - 20, o.x + dx)); x.y = Math.max(20 - o.h, Math.min(SH - 20, o.y + dy)); const c = x.x + x.w / 2 - SW / 2; if (Math.abs(c) < 8) x.x -= c; }
    for (const q of ['x', 'y', 'w', 'h']) x[q] = Math.round(x[q]); drawStage();
  });
  const up = e => { if (!g) return; const q = g; g = null; if (q.m) { draw(); dirty(); } else if (e.type === 'pointerup' && q.was && el()?.k === 't') edit(); };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  function edit() { const n = $(`.el[data-i="${sel}"]`, node); if (!n || editing) return; editing = true; $('.grip', node)?.remove(); n.classList.remove('ul'); n.style.height = 'auto'; n.textContent = el().v; n.setAttribute('contenteditable', 'plaintext-only'); n.focus(); const s = getSelection(); s.selectAllChildren(n); }
  function endEdit() { if (!editing) return; editing = false; const n = $('[contenteditable]', node), x = el(); if (!n || !x) return; const v = n.innerText.replace(/\n$/, ''); if (v !== x.v) { snap(); x.v = v; x.h = Math.min(SH, Math.max(x.h, n.scrollHeight)); dirty(); } n.blur(); draw(); }
  function addSlide() { endEdit(); const w = 150, close = sheet('شريحة جديدة', h('div', { class: 'lay' }, LAYOUTS.map(([n, f]) => h('button', { type: 'button', onclick: () => { close(); snap(); d.slides.splice(++at, 0, { els: f() }); sel = -1; draw(); dirty(); } }, scaled(d, { els: f() }, w), h('span', {}, n))))); }
  const dup = () => { d.slides.splice(at + 1, 0, JSON.parse(JSON.stringify(cur()))); at++; sel = -1; };
  function delSlide() { if (d.slides.length < 2) return toast('لا يمكن حذف آخر شريحة'); act(() => { d.slides.splice(at, 1); at = Math.min(at, d.slides.length - 1); sel = -1; })(); }
  function slideMenu() { const mv = n => act(() => { const [s] = d.slides.splice(at, 1); at += n; d.slides.splice(at, 0, s); }); menu('الشريحة ' + (at + 1), [at > 0 && ['up', 'تقديم', mv(-1)], at < d.slides.length - 1 && ['down', 'تأخير', mv(1)], ['copy', 'تكرار', act(dup)], ['mark', 'لون خلفية الشريحة', bg], ['trash', 'حذف', delSlide, 'danger']]); }
  const dots = (t, L, fn, none) => { const close = sheet(t, h('div', { class: 'dots' }, L.map(x => h('button', { type: 'button', 'aria-label': x, style: { background: x }, onclick: () => { close(); act(() => fn(x))(); } }))), none && h('button', { class: 'btn', type: 'button', onclick: () => { close(); act(() => fn(null))(); } }, none)); };
  function bg() { dots('خلفية الشريحة', ['#ffffff', '#171916', '#14233d', '#123d2d', '#47172a', '#fbeef0', '#e9f3fb', '#fff6b0', '#dcf2cf', '#e4dcf8'], x => { if (x) cur().bg = x; else delete cur().bg; }, 'حسب الثيم'); }
  function color() { const x = el(), t = themeOf(d); dots('اللون', [t.acc, '#ffffff', '#1c1d1a', '#c62828', '#d2691e', '#ffb547', '#2e7d32', '#1565c0', '#6a3fb5', '#ad1457'], c => { x.c = c === t.acc ? 'acc' : c || 'ink'; }, 'لون النص الأساسي'); }
  function theme() { endEdit(); const close = sheet('ثيم العرض', h('div', { class: 'lay' }, THEMES.map(t => h('button', { type: 'button', onclick: () => { close(); act(() => { d.theme = t.id; for (const s of d.slides) delete s.bg; })(); } }, scaled({ theme: t.id }, { els: LAYOUTS[0][1]() }, 150), h('span', {}, t.name))))); }
  function fx() { endEdit(); const close = sheet('حركة الانتقال بين الشرائح', h('div', { class: 'chips wrap' }, EFFECTS.filter(f => f.fn).map(f => h('button', { type: 'button', class: 'chip' + (d.fx === f.id ? ' on' : ''), onclick: () => { close(); d.fx = f.id; dirty(); toast('اضغط زر العرض لمشاهدة الحركة'); } }, f.name)))); }
  function image() { endEdit(); const f = h('input', { type: 'file', accept: 'image/*', onchange: async () => { const file = f.files[0]; if (!file) return; try { const im = await createImageBitmap(file), q = Math.min(1, 1400 / Math.max(im.width, im.height)), c = h('canvas', { width: Math.round(im.width * q), height: Math.round(im.height * q) }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const z = Math.min(520 / im.width, 380 / im.height), w = Math.round(im.width * z), hh = Math.round(im.height * z); act(() => { cur().els.push({ k: 'i', x: Math.round((SW - w) / 2), y: Math.round((SH - hh) / 2), w, h: hh, v: c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', .85) }); sel = cur().els.length - 1; })(); } catch { toast('تعذّر فتح الصورة'); } } }); f.click(); }
  async function rename() { const n = await ask('اسم الملف', meta.name); if (n) { meta.name = n; title.textContent = n; await put(meta); } }
  const exp = (kk, s) => async () => { await flush(); try { await exportSlides(meta, kk, s); } catch (e) { toast('تعذّر التصدير: ' + e.message); } };
  function share() { menu('مشاركة ' + meta.name, [['slide', 'ملف باوربوينت', exp('pptx', true)], ['pdf', 'PDF (احفظه من نافذة الطباعة ثم شاركه)', exp('pdf')]]); }
  function more() { menu(meta.name, [['spark', 'اطلب من كلود', async () => { await flush(); askUi(meta); }], ['save', 'حفظ كملف باوربوينت', exp('pptx')], ['pdf', 'طباعة أو حفظ PDF', exp('pdf')], ['share', 'مشاركة ملف باوربوينت', exp('pptx', true)], ['edit', 'إعادة التسمية', rename]]); }
  const vis = () => document.hidden && flush(), res = () => { if (!editing) drawStage(); };
  return { root, mounted() { document.addEventListener('visibilitychange', vis); addEventListener('resize', res); draw(); stat.textContent = tr(`${d.slides.length} شرائح، محفوظ`); }, async leave() { document.removeEventListener('visibilitychange', vis); removeEventListener('resize', res); await flush(); } };
}

export function present(d, at = 0) {
  const root = h('div', { class: 'present' }), no = h('output', {}); let busy = false, A, w, hh;
  const close = () => { const i = layers.indexOf(close); if (i < 0) return; layers.splice(i, 1); root.remove(); removeEventListener('resize', fit); removeEventListener('keydown', key); Native?.present(false); };
  const mk = i => { const s = scaled(d, d.slides[i], w), sh = h('div', { class: 'pg-shade' }); const e = h('div', { class: 'pr' }, s, sh); Object.assign(e.style, { width: w + 'px', height: hh + 'px' }); e.shade = v => { sh.style.opacity = v; }; return e; };
  const fit = () => { w = Math.min(innerWidth, innerHeight * SW / SH); hh = w * SH / SW; if (!busy) rest(); };
  const rest = () => { A = mk(at); root.replaceChildren(A, no); no.textContent = `${at + 1} / ${d.slides.length}`; root.dataset.at = at; };
  function go(n) {
    if (busy) return; if (at + n < 0) return; if (at + n >= d.slides.length) return toast('انتهى العرض', 'إغلاق', close);
    busy = true; const fx = effectOf(d.fx).fn || effectOf('fade').fn, B = mk(at + n), a = n > 0 ? A : B, b = n > 0 ? B : A; root.append(B); a.style.zIndex = 2; b.style.zIndex = 1; no.style.zIndex = 5; const t0 = performance.now();
    const step = t => { const q = Math.min(1, Math.max(0, (t - t0) / 480)), e = 1 - (1 - q) ** 2.4, p = n > 0 ? e : 1 - e; a.shade(0); b.shade(0); fx(a, b, p, 1, w, hh); if (q < 1 && root.isConnected) return requestAnimationFrame(step); at += n; busy = false; rest(); }; requestAnimationFrame(step);
  }
  const key = e => { if (e.key === 'ArrowLeft' || e.key === ' ') go(1); if (e.key === 'ArrowRight') go(-1); if (e.key === 'Escape') close(); };
  let x0 = 0; root.addEventListener('pointerdown', e => { x0 = e.clientX; }); root.addEventListener('pointerup', e => { const dx = e.clientX - x0; if (Math.abs(dx) > 40) go(dx > 0 ? 1 : -1); else go(e.clientX > innerWidth * .7 ? -1 : 1); });
  document.body.append(root); layers.push(close); Native?.present(true); addEventListener('resize', fit); addEventListener('keydown', key); fit();
}
