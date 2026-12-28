// الشاشة الرئيسية: الملفات، المجلات، الإعدادات
import { hero, waves } from './art.js';
import { lang } from './i18n.js';
import { tr, raw, en, locale, dir as DIR } from './i18n.js';
import { h, ib, icon, menu, sheet, toast, ask, confirmBox, uid, exportFile, esc, clean, b64, Native, $$, layers } from './util.js';
import { list, getBody, put, del, settings as S, setS, putAll } from './db.js';
import { fromDocx } from './docx.js';
import { fromXlsx, fromCsv } from './xlsx.js';
import { exportDoc } from './writer.js';
import { exportSheet } from './sheets.js';
import { exportSlides, newDeck, scaled } from './slides.js';
import { fromDoc } from './doc97.js';
import { cleanAnn } from './annot.js';
import { fromPptx } from './pptx.js';
import { shelves, continueRow, isMag, link, BIG, srcOf } from './library.js';
import { call } from './native.js';
import { askUi, askCard, bindAsk } from './ask.js';
import { mergeUi, splitUi } from './pdftools.js';
import { REPO, developer, checkUpdate, lockUi, version, lockText, openText } from './about.js';
import { applyTheme } from './app.js';

const KIND = { doc: 'مستند', sheet: 'جدول', slide: 'عرض', pdf: 'PDF', mag: 'مجلة' };
const EXT = { doc: 'docx', sheet: 'xlsx', slide: 'pptx', pdf: 'pdf' }, EXPORT = { doc: (...a) => exportDoc(...a), sheet: (...a) => exportSheet(...a), slide: (...a) => exportSlides(...a) };
export async function create(type, name, body) { const m = { id: uid(), type, name, t: Date.now(), pv: '' }; await put(m, body); return m; }
export async function importFile(file) {
  const n = file.name || 'ملف', ext = (/\.([a-z0-9]+)$/i.exec(n)?.[1] || '').toLowerCase(), base = n.replace(/\.[^.]+$/, ''), head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (/^(cbz|zip)$/.test(ext)) { const m = await create('mag', base, new Blob([await file.arrayBuffer()])); m.lib = 1; await put(m); return m; }
  if (file.size > 80e6) throw new Error('الملف أكبر من 80 ميغابايت');
  if (String.fromCharCode(...head) === '%PDF-') return create('pdf', base, new Blob([await file.arrayBuffer()], { type: 'application/pdf' }));
  const magic = [...head.slice(0, 4)].map(x => x.toString(16).padStart(2, '0')).join('');
  if (/^(doc|dot)$/.test(ext) && magic === 'd0cf11e0') { const { lost, ...b } = fromDoc(await file.arrayBuffer()), m = await create('doc', base, b); if (lost) setTimeout(() => toast('انفتح الملف، لكن بعض الصور أو الرسوم لم تنتقل'), 600); return m; }
  if (ext === 'docx' || (ext === 'doc' && magic === '504b0304')) { const m = await create('doc', base, await fromDocx(await file.arrayBuffer())); return m; }
  if (ext === 'pptx') return create('slide', base, await fromPptx(await file.arrayBuffer()));
  if (ext === 'xlsx' || ext === 'xlsm') { const a = await fromXlsx(await file.arrayBuffer()); if (!a.length) throw new Error('الملف فارغ'); let f; for (const s of a) { const m = await create('sheet', a.length > 1 ? `${base} - ${s.name}` : base, s.data); f ||= m; } if (a.length > 1) toast(`فُتحت ${a.length} أوراق كملفات منفصلة`); return f; }
  if (ext === 'csv' || ext === 'tsv') return create('sheet', base, fromCsv(await file.text()));
  if (/^(txt|md|text|log)$/.test(ext) || file.type.startsWith('text/plain')) { const t = await file.text(); return create('doc', base, { html: t.split(/\r?\n/).map(l => `<p>${esc(l) || '<br>'}</p>`).join(''), dir: /[\u0600-\u06ff]/.test(t) || !/[a-z]/i.test(t) ? 'rtl' : 'ltr' }); }
  if (/^(doc|dot)$/.test(ext)) throw new Error('هذا الملف ليس وورد حقيقياً رغم اسمه'); if (ext === 'xls' || ext === 'ppt') throw new Error('صيغة قديمة. احفظ الملف بصيغة xlsx أو pptx أولاً');
  throw new Error('هذا النوع غير مدعوم');
}
export async function openHome(nav, tab = 'files') {
  const all = async () => (await list()).filter(m => !m.gone && !m.hid);
  let files = await all(), q = '', kind = 'all';
  const main = h('div', { class: 'scroll home' });
  const themeBtn = ib('sun', 'تغيير الثيم', () => { setS({ theme: document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark' }); applyTheme(); if (tab === 'settings') draw(); }, 'themepill');
  themeBtn.innerHTML = icon('sun') + icon('moon'); const logo = h('span', { class: 'logo', onclick: () => { logo.classList.remove('pop'); void logo.offsetWidth; logo.classList.add('pop'); }, onanimationend: e => { if (e.animationName === 'pop') logo.classList.remove('pop'); } }, h('img', { src: 'img/cup.png', alt: '' }));
  const navb = h('nav', { class: 'nav' });
  const root = h('main', { class: 'homeroot' }, waves(), h('header', { class: 'brand' }, logo, h('h1', {}, 'Shadow ', h('mark', {}, 'Office')), themeBtn), main, navb);
  const open = m => nav.go(m.type === 'pdf' || m.type === 'mag' ? 'read' : m.type, m.id);
  const refresh = async () => { files = await all(); if (pick) for (const id of [...pick]) if (!files.some(m => m.id === id)) pick.delete(id); draw(); };
  function drawNav() { const b = (id, ic, t) => h('button', { type: 'button', class: tab === id ? 'on' : '', 'aria-current': tab === id ? 'page' : null, onclick: () => { tab = id; kind = id === 'mags' ? 'mag' : kind === 'mag' ? 'all' : kind; draw(); main.scrollTop = 0; } }, h('i', { html: icon(ic) }), t); navb.replaceChildren(b('files', 'files', 'الملفات'), b('mags', 'mag', 'المجلات'), h('button', { type: 'button', class: 'add', 'aria-label': 'ملف جديد', html: icon('plus'), onclick: add }), b('trash', 'trash', 'المحذوفات'), b('settings', 'gear', 'الإعدادات')); }
  function draw() { root.classList.remove('blank'); if (pick && !['files', 'mags', 'trash'].includes(tab)) pick = null; root.classList.toggle('choosing', !!pick); navb.classList.remove('picking'); shownL = []; if (!pick) drawNav(); main.replaceChildren(...({ files: drawFiles, mags: drawFiles, trash: drawTrash, settings: drawS }[tab]())); if (pick) pickBar(); }
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'الآن' : m < 60 ? `قبل ${m} دقيقة` : m < 1440 ? `قبل ${Math.round(m / 60)} ساعة` : new Date(t).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }); };
  // ---- تحديد عدة ملفات: بالضغط المطوّل أو من زر «تحديد» ----
  let pick = null, shownL = []; const again = () => { const y = main.scrollTop; draw(); main.scrollTop = y; }, startPick = m => { pick = new Set(m ? [m.id] : []); again(); }, endPick = () => { pick = null; again(); };
  const hold = m => { let t = 0, x = 0, y = 0, hit = false; const off = () => clearTimeout(t); return { onpointerdown: e => { hit = false; x = e.clientX; y = e.clientY; off(); t = setTimeout(() => { hit = true; if (!pick) startPick(m); }, 480); }, onpointermove: e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) off(); }, onpointerup: off, onpointercancel: off, onpointerleave: off, oncontextmenu: e => e.preventDefault(), skip: () => hit }; };
  const chosen = () => files.filter(m => pick?.has(m.id));
  const toTrash = async L => { const t = Date.now(); await putAll(L.map(m => { m.del = t; return m; })); pick = null; await refresh(); toast(L.length > 1 ? `انتقل ${L.length} ملفات إلى المحذوفات` : 'انتقل إلى المحذوفات', 'تراجع', async () => { await putAll(L.map(m => { delete m.del; return m; })); refresh(); }); };
  const forever = async L => { if (!L.length || !await confirmBox(L.length > 1 ? `حذف ${L.length} ملفات نهائياً` : 'حذف نهائي', 'تُحذف من التطبيق مع كل ما كتبته أو عدّلته هنا، ولا يمكن استرجاعها. أما الملفات التي فتحتها من جهازك فتبقى نسختها الأصلية في مكانها.', 'حذف نهائي')) return; for (const m of L) await wipe(m); pick = null; await refresh(); toast(L.length > 1 ? `انحذف ${L.length} ملفات` : 'انحذف الملف'); };
  function pickBar() {
    const n = pick.size, all = shownL.length > 0 && shownL.every(m => pick.has(m.id)), b = (ic, t, f, c = '') => h('button', { type: 'button', class: c, disabled: !n, onclick: f }, h('i', { html: icon(ic) }), t);
    navb.classList.add('picking'); navb.replaceChildren(h('div', { class: 'pickhead' }, ib('x', 'إلغاء التحديد', endPick), h('b', { 'aria-live': 'polite' }, n ? `تم تحديد ${n}` : 'اختر الملفات'), h('button', { type: 'button', class: 'btn', onclick: () => { for (const m of shownL) all ? pick.delete(m.id) : pick.add(m.id); again(); } }, all ? 'إلغاء الكل' : 'تحديد الكل')),
      h('div', { class: 'pickacts' }, tab === 'trash' ? b('restore', 'استرجاع', async () => { const L = chosen(); await putAll(L.map(m => { delete m.del; return m; })); pick = null; await refresh(); toast(`رجع ${L.length} ملف`); }) : b('trash', 'نقل للمحذوفات', () => toTrash(chosen())), b('erase', 'حذف نهائي', () => forever(chosen()), 'danger')));
  }
  const listHead = L => { shownL = L; return L.length > 0 && !pick && h('div', { class: 'listhead' }, h('small', {}, `${L.length} ملف`), h('button', { type: 'button', class: 'btn', onclick: () => startPick() }, h('i', { html: icon('check') }), 'تحديد')); };
  const pickRow = m => { const on = () => pick.has(m.id), e = h('li', { class: 'file ' + m.type }, h('button', { type: 'button', class: 'main', role: 'checkbox', onclick: () => { on() ? pick.delete(m.id) : pick.add(m.id); mark(); pickBar(); } }, h('i', { class: 'tick', html: icon('check') }), h('i', { class: 'thumb', html: icon(m.type) }), h('span', {}, h('b', {}, raw(m.name)), h('small', {}, `${KIND[m.type]}، ${ago(m.t)}`)))), mark = () => { e.classList.toggle('sel', on()); e.firstChild.setAttribute('aria-checked', String(on())); }; mark(); return e; };
  const row = (m, act) => { if (pick) return pickRow(m); const { skip, ...press } = hold(m); return rowOf(m, act, press, skip); };
  const rowOf = (m, act, press, skip) => h('li', { class: 'file ' + m.type }, h('button', { type: 'button', class: 'main', ...press, onclick: () => skip() ? 0 : tab === 'trash' ? act() : open(m) }, h('i', { class: 'thumb', html: icon(m.type) }), h('span', {}, h('b', {}, raw(m.name)), h('small', {}, `${KIND[m.type]}، ${ago(m.t)}${m.pages > 1 && m.page ? `، وصلت ${m.page + 1} من ${m.pages}` : ''}`))), m.star && h('i', { class: 'starred', html: icon('star') }), ib('more', 'خيارات ' + m.name, act));
  function drawFiles() {
    const box = h('div', {});
    const inp = h('input', { type: 'search', placeholder: 'ابحث في ملفاتك', 'aria-label': 'ابحث في ملفاتك', value: q, oninput: e => { q = e.target.value; fill(); if (pick) pickBar(); } });
    const chips = h('div', { class: 'chips' }, [['all', 'الكل', 'grid'], ['doc', 'مستندات', 'doc'], ['sheet', 'جداول', 'sheet'], ['slide', 'عروض', 'slide'], ['pdf', 'PDF', 'pdf'], ['star', 'المفضلة', 'star']].map(([k, t, ic]) => h('button', { type: 'button', class: 'chip' + (kind === k ? ' on' : ''), onclick: () => { kind = k; draw(); } }, h('i', { class: 'k-' + k, html: icon(ic) }), t)));
    const fill = () => {
      const has = f => (f.name + ' ' + (f.pv || '') + ' ' + (f.series || '')).toLowerCase().includes(q.trim().toLowerCase());
      if (kind === 'mag' && pick) { const M = files.filter(f => !f.del && isMag(f) && has(f)).sort((a, b) => a.name.localeCompare(b.name, 'ar', { numeric: true })); shownL = M; box.replaceChildren(h('ul', { class: 'files' }, M.map(pickRow))); return; }
      if (kind === 'mag') return box.replaceChildren(...[!q && continueRow(files, open), files.some(f => !f.del && isMag(f) && has(f)) && listHead(files.filter(f => !f.del && isMag(f) && has(f))), shelves(files.filter(f => !f.del && isMag(f) && has(f)), open, opts, refresh)].filter(Boolean));
      const L = files.filter(f => !f.del && (kind !== 'all' || q || !f.tree) && (kind === 'all' || (kind === 'star' ? f.star : f.type === kind)) && (f.name + ' ' + (f.pv || '')).toLowerCase().includes(q.trim().toLowerCase())).sort(S.sort === 'name' ? (a, b) => a.name.localeCompare(b.name, 'ar') : (a, b) => b.t - a.t);
      box.replaceChildren(kind === 'all' && !q && !pick && continueRow(files, open) || '', listHead(L) || '', L.length ? h('ul', { class: 'files' }, L.map(m => row(m, () => opts(m)))) : h('div', { class: 'empty big' }, hero(), h('p', {}, q ? 'لا يوجد ملف بهذا الاسم أو المحتوى.' : 'لا توجد ملفات هنا.'), !q && h('small', {}, 'ابدأ بإنشاء ملف جديد أو افتح ملفاً من جهازك'), !q && h('button', { class: 'btn primary go', type: 'button', onclick: add }, h('i', { html: icon('plus') }), 'أنشئ ملفاً'))); root.classList.toggle('blank', !L.length);
    }; fill();
    return [kind !== 'mag' && h('div', { class: 'quick' }, ...[['doc', 'مستند', () => fresh('doc')], ['sheet', 'جدول', () => fresh('sheet')], ['slide', 'عرض', () => fresh('slide')], ['open', 'فتح ملف', pickFile]].map(([i, t, f]) => h('button', { type: 'button', class: i, onclick: f }, h('i', { html: icon(i) }), t))), kind !== 'mag' && askCard(),
      h('label', { class: 'search' }, h('i', { html: icon('search') }), inp, ib('sort', 'ترتيب الملفات', () => menu('ترتيب الملفات', [['sort', 'الأحدث أولاً' + (S.sort !== 'name' ? ' ✓' : ''), () => { setS({ sort: 'recent' }); draw(); }], ['sort', 'حسب الاسم' + (S.sort === 'name' ? ' ✓' : ''), () => { setS({ sort: 'name' }); draw(); }]]))), kind !== 'mag' && chips, box].filter(Boolean);
  }
  const fresh = async type => { const n = files.filter(f => f.type === type).length + 1; open(await create(type, tr(KIND[type]) + ' ' + n, type === 'doc' ? { html: '<p><br></p>', dir: DIR } : type === 'slide' ? newDeck() : { cells: {}, w: {} })); };
  async function pickNative() {
    const L = JSON.parse(await call('pickFiles')); let last, n = 0;
    for (const f of L) try { if (BIG.test(f.name)) last = await link(f); else { const r = await fetch('src?s=' + encodeURIComponent(f.uri)); if (!r.ok) throw new Error('تعذّر فتح الملف'); last = await importFile(new File([await r.blob()], f.name)); } n++; } catch (e) { toast(`${f.name}: ${e.message}`); }
    if (n === 1) open(last); else if (n) { if (isMag(last)) { tab = 'mags'; kind = 'mag'; } refresh(); }
  }
  function pickFile() { if (Native) return pickNative(); const f = h('input', { type: 'file', multiple: true, accept: '.cbz,.zip,.doc,.docx,.xlsx,.xlsm,.pptx,.pdf,.txt,.md,.csv,.tsv,application/pdf,text/plain,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', onchange: async () => { let last, n = 0; for (const x of f.files) try { last = await importFile(x); n++; } catch (e) { toast(`${x.name}: ${e.message}`); } if (n === 1) open(last); else if (n) refresh(); } }); f.click(); }
  function add() { menu('جديد', [['spark', 'اطلب من كلود', () => askUi()], ['doc', 'مستند فارغ', () => fresh('doc')], ['sheet', 'جدول فارغ', () => fresh('sheet')], ['slide', 'عرض تقديمي', () => fresh('slide')], ['merge', 'دمج ملفات PDF', () => mergeUi(files, refresh)], ['open', 'فتح ملف من الجهاز', pickFile]]); }
  function opts(m) {
    if (m.uri || m.type === 'mag') return menu(m.name, [['book', 'قراءة', () => open(m)], ['star', m.star ? 'إزالة من المفضلة' : 'إضافة للمفضلة', async () => { m.star = !m.star; await put(m); refresh(); }], m.page > 0 && ['restore', 'البدء من الأول', async () => { m.page = 0; await put(m); refresh(); }], ['edit', 'إعادة التسمية داخل التطبيق', async () => { const n = await ask('اسم الملف', m.name); if (n) { m.name = n; await put(m); refresh(); } }], ['mag', 'تغيير السلسلة', async () => { const n = await ask('اسم السلسلة', m.series || ''); if (n) { m.series = n; m.lib = 1; await put(m); refresh(); } }],
      m.type === 'pdf' && ['cut', 'تقسيم أو حذف صفحات', () => splitUi(m, refresh)], m.type === 'pdf' && ['merge', 'دمج مع ملفات أخرى', () => mergeUi(files, refresh, m)], m.uri && ['share', 'مشاركة', () => Native.shareSrc(srcOf(m), m.src || m.name + (m.type === 'pdf' ? '.pdf' : '.cbz'))], ['trash', 'إزالة من التطبيق', () => toTrash([m]), 'danger'], ['erase', 'حذف نهائي', () => forever([m]), 'danger']]);
    const ex = (k, s) => async () => { try { if (m.type === 'pdf') { const u = new Uint8Array(await (await getBody(m.id)).arrayBuffer()); exportFile(m.name + '.pdf', 'application/pdf', u, s); } else await EXPORT[m.type](m, k, s); } catch (e) { toast('تعذّر التصدير: ' + e.message); } };
    menu(m.name, [m.type === 'doc' && ['book', 'وضع القراءة', () => nav.go('read', m.id)], ['star', m.star ? 'إزالة من المفضلة' : 'إضافة للمفضلة', async () => { m.star = !m.star; await put(m); refresh(); }], ['edit', 'إعادة التسمية', async () => { const n = await ask('اسم الملف', m.name); if (n) { m.name = n; await put(m); refresh(); } }],
      ['copy', 'إنشاء نسخة', async () => { await put({ ...m, id: uid(), name: m.name + tr('x (نسخة)').slice(1), t: Date.now(), star: false }, await getBody(m.id)); refresh(); }], ['save', 'حفظ في الجهاز', ex(EXT[m.type])], m.type === 'pdf' && ['mag', 'إضافة إلى المجلات', async () => { m.lib = 1; await put(m); refresh(); toast('تلقاه في قسم المجلات'); }], m.type === 'pdf' && ['cut', 'تقسيم أو حذف صفحات', () => splitUi(m, refresh)], m.type === 'pdf' && ['merge', 'دمج مع ملفات أخرى', () => mergeUi(files, refresh, m)], EXPORT[m.type] && ['spark', 'اطلب من كلود', () => askUi(m)], m.type !== 'pdf' && ['pdf', 'طباعة أو حفظ PDF', ex('pdf')], ['share', 'مشاركة', ex(EXT[m.type], true)],
      ['trash', 'نقل للمحذوفات', () => toTrash([m]), 'danger'], ['erase', 'حذف نهائي', () => forever([m]), 'danger']]);
  }
  // مجلة من مجلد: نخفيها فقط حتى لا يعيدها الفحص التالي
  const wipe = async m => { if (m.uri) Native?.forget(m.id, srcOf(m)); else Native?.pdfForget(m.id); if (m.tree) { m.hid = 1; await put(m); } else await del(m.id); };
  function drawTrash() {
    const L = files.filter(f => f.del).sort((a, b) => b.del - a.del), act = m => menu(raw(m.name), [['restore', 'استرجاع', async () => { delete m.del; await put(m); refresh(); }], ['trash', 'حذف نهائي', async () => { if (await confirmBox('حذف نهائي', m.uri?.startsWith('content:') ? `يُزال «${m.name}» من التطبيق، ويبقى ملفك الأصلي على الجهاز.` : `سيُحذف «${m.name}» ولا يمكن استرجاعه.`, 'حذف')) { await wipe(m); refresh(); } }, 'danger']]);
    return [h('h2', { class: 'sec' }, 'المحذوفات'), listHead(L), L.length ? h('ul', { class: 'files' }, L.map(m => row(m, () => act(m)))) : h('div', { class: 'empty' }, h('p', {}, 'لا يوجد شيء هنا. الملفات المحذوفة تبقى في هذه الصفحة حتى تحذفها نهائياً.')), L.length > 1 && !pick && h('button', { class: 'btn danger', type: 'button', onclick: async () => { if (await confirmBox('إفراغ المحذوفات', `سيُحذف ${L.length} ملفات نهائياً.`, 'إفراغ')) { for (const m of L) await wipe(m); refresh(); } } }, 'إفراغ المحذوفات')].filter(Boolean);
  }
  function drawS() {
    return [h('h2', { class: 'sec' }, 'المظهر'), h('div', { class: 'seg', role: 'group', 'aria-label': 'الثيم' }, [['light', 'sun', 'فاتح'], ['dark', 'moon', 'داكن'], ['auto', 'auto', 'حسب الجهاز']].map(([k, i, t]) => h('button', { type: 'button', class: S.theme === k ? 'on' : '', onclick: () => { setS({ theme: k }); applyTheme(); draw(); } }, h('i', { html: icon(i) }), t))),
      h('h2', { class: 'sec' }, h('span', {}, raw('اللغة  Language'))), h('div', { class: 'seg', role: 'group', 'aria-label': 'اللغة' }, [['ar', 'العربية'], ['en', 'English']].map(([k, t]) => h('button', { type: 'button', class: lang === k ? 'on' : '', 'aria-pressed': String(lang === k), onclick: () => { if (lang === k) return; setS({ lang: k }); location.reload(); } }, raw(t)))),
      h('h2', { class: 'sec' }, 'الحماية'), lockUi(() => { if (tab === 'settings') draw(); }),
      h('h2', { class: 'sec' }, 'النسخ الاحتياطي'), h('p', { class: 'hint' }, 'ملفاتك محفوظة على هذا الجهاز فقط. حذف التطبيق يحذفها، فاحفظ نسخة في مكان آمن. المجلات وملفات PDF الكبيرة يُحفظ منها اسمها وصفحتك وعلاماتك فقط، أما الملفات نفسها فاحتفظ بها.'), h('div', { class: 'menu card' }, h('button', { type: 'button', onclick: backup }, h('i', { html: icon('save') }), 'حفظ نسخة احتياطية'), h('button', { type: 'button', onclick: restore }, h('i', { html: icon('restore') }), 'استرجاع من نسخة')),
      h('h2', { class: 'sec' }, 'التحديث'), h('div', { class: 'card' }, h('label', { class: 'switch' }, h('span', {}, 'ابحث عن نسخة جديدة كل يوم'), h('input', { type: 'checkbox', ...(S.update !== false ? { checked: true } : {}), onchange: e => setS({ update: e.target.checked }) })), h('button', { class: 'btn', type: 'button', onclick: () => { toast('يبحث عن تحديث…'); checkUpdate(); } }, 'ابحث الآن')),
      h('h2', { class: 'sec' }, 'عن التطبيق'), h('button', { class: 'btn shareapp', type: 'button', onclick: () => { const u = REPO + '/releases/latest'; if (Native) Native.shareText('Shadow Office: مستندات وجداول وعروض ومجلات وكتاب صوتي، بدون إعلانات.\n' + u); else { navigator.clipboard?.writeText(u); toast('نُسخ رابط التطبيق'); } } }, 'مشاركة التطبيق مع أصدقائك'), h('button', { class: 'devcard', type: 'button', onclick: developer }, h('small', {}, 'تطوير'), h('b', { class: 'shine' }, 'مهند سات لنك')), h('p', { class: 'hint' }, `Shadow Office ${version()}. بدون إعلانات وبدون حساب. يتصل بالإنترنت للبحث عن التحديثات فقط. ولا يخرج نص أي ملف إلا إذا أرسلته أنت إلى كلود، أو اخترت صوت قراءة يحتاج إنترنت.`)];
  }
  async function backup() { const pw = await new Promise(res => { let out = null; const i = h('input', { class: 'field', type: 'password', autocomplete: 'new-password', placeholder: 'كلمة سر (اختياري)', 'aria-label': 'كلمة سر النسخة' }); const close = sheet('حماية النسخة', h('p', { class: 'hint' }, 'اكتب كلمة سر لتشفير النسخة، أو اتركها فارغة. إذا نسيتها لا يمكن فتح النسخة.'), h('form', { class: 'ask', onsubmit: e => { e.preventDefault(); out = i.value; close(); } }, i, h('button', { class: 'btn primary', type: 'submit' }, 'حفظ النسخة'))); close.onclose = () => res(out); }); if (pw === null) return; toast('يجهّز النسخة…'); const o = []; for (const { pw: _, ...m } of await list()) { if (m.type === 'mag' || m.uri) { if (m.uri?.startsWith('local:') && m.type === 'pdf') { const f = await (await fetch('src?s=' + encodeURIComponent(m.uri))).blob().catch(() => null); if (f && f.size > 0 && f.size < 40e6) { delete m.uri; o.push({ m, b: { pdf: b64(new Uint8Array(await f.arrayBuffer())) } }); continue; } } if (m.uri) o.push({ m, b: null }); continue; } let b = await getBody(m.id); if (b instanceof Blob) b = { pdf: b64(new Uint8Array(await b.arrayBuffer())) }; o.push({ m, b }); } const d = new Date(); exportFile(`Shadow-Office-${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}.json`, 'application/json', await (async t => pw ? lockText(t, pw, b64) : t)(JSON.stringify({ app: 'shadow-office', v: 1, files: o }))); }
  function restore() { const f = h('input', { type: 'file', accept: '.json,application/json,application/octet-stream', onchange: async () => { try { let t = await f.files[0].text(); const o = JSON.parse(t); if (o.enc) { const p = await ask('كلمة سر النسخة', '', 'فتح'); if (!p) return; try { t = await openText(o, p); } catch { return toast('كلمة السر غير صحيحة'); } } const n = await restoreText(t); await refresh(); toast(`رجع ${n} ملف`); } catch { toast('هذا الملف ليس نسخة احتياطية صالحة'); } } }); f.click(); }
  bindAsk({ refresh: () => { if (root.isConnected) refresh(); } }); draw();
  const still = () => root.classList.remove('beat'), beat = () => { if (document.hidden || !root.isConnected || layers.length || Native?.locked?.() === true) return; root.classList.add('beat'); setTimeout(() => root.classList.remove('beat'), 2900); }; let beats = 0;
  return { root, back: () => { if (!pick) return false; endPick(); return true; }, mounted() { addEventListener('blur', still); setTimeout(beat, 1200); beats = setInterval(beat, 7000); }, leave() { clearInterval(beats); removeEventListener('blur', still); }, refresh };
}
export async function restoreText(t) {
  const o = JSON.parse(t); if (o.app !== 'shadow-office' || !Array.isArray(o.files)) throw 0; const have = new Set((await list()).map(x => x.id)); let n = 0;
  for (const { m, b } of o.files) {
    if (m && !b && ['pdf', 'mag'].includes(m.type) && /^(content:\/\/|local:[a-z0-9]+$)/.test(m.uri || '') && /^[a-z0-9]{6,24}$/.test(m.id)) { if (!have.has(m.id)) { const x = { id: m.id, type: m.type, uri: m.uri, name: String(m.name), t: +m.t || Date.now(), rt: +m.rt || 0, pv: '', star: !!m.star, page: +m.page || 0, pages: +m.pages || 0, size: +m.size || 0, marks: (m.marks || []).map(Number), series: String(m.series || ''), num: m.num == null ? null : +m.num, lib: m.lib ? 1 : 0 }; for (const k of ['inner', 'tree', 'dir', 'src', 'flip']) if (typeof m[k] === 'string') x[k] = m[k]; if (typeof m.strip === 'boolean') x.strip = m.strip; if (m.ann) x.ann = cleanAnn(m.ann); for (const k of ['del', 'gone', 'hid']) if (m[k]) x[k] = +m[k] || 1; await put(x); n++; } continue; }
    if (!m || !b || !['doc', 'sheet', 'slide', 'pdf'].includes(m.type)) continue; const okId = /^[a-z0-9]{6,24}$/.test(m.id) && !have.has(m.id);
    const meta = { id: okId ? m.id : uid(), type: m.type, name: String(m.name) + (okId ? '' : tr('x (مسترجع)').slice(1)), t: +m.t || Date.now(), pv: String(m.pv || ''), star: !!m.star, marks: Array.isArray(m.marks) ? m.marks.map(Number) : [], page: +m.page || 0 }; if (m.del) meta.del = +m.del; if (m.type === 'pdf' && m.ann) meta.ann = cleanAnn(m.ann);
    let body; if (m.type === 'pdf') body = new Blob([Uint8Array.from(atob(b.pdf), c => c.charCodeAt(0))], { type: 'application/pdf' }); else if (m.type === 'doc') body = { html: clean(String(b.html)), dir: b.dir === 'ltr' ? 'ltr' : 'rtl' };
    else if (m.type === 'slide') body = cleanDeck(b);
    else { body = { cells: {}, w: {} }; for (const [k, c] of Object.entries(b.cells || {})) if (/^[A-Z]{1,3}\d{1,5}$/.test(k)) { const x = { v: String(c.v ?? '') }; if (c.b) x.b = 1; if (/^#[0-9a-f]{6}$/i.test(c.bg)) x.bg = c.bg; if (/^(left|right|center)$/.test(c.al)) x.al = c.al; if ([',', '.00', '%'].includes(c.f)) x.f = c.f; body.cells[k] = x; } for (const [k, v] of Object.entries(b.w || {})) body.w[+k] = +v; if (Array.isArray(b.charts)) body.charts = b.charts.filter(c => c && ['bar', 'line', 'pie'].includes(c.t) && /^[A-Z]{1,3}\d{1,5}:[A-Z]{1,3}\d{1,5}$/.test(c.r)).map(c => ({ t: c.t, r: c.r, title: String(c.title || '').slice(0, 120) })); }
    await put(meta, body); n++;
  } return n;
}
function cleanDeck(b) {
  const num = (v, d) => Number.isFinite(+v) ? +v : d, c = v => /^(#[0-9a-f]{6}|acc|ink)$/i.test(v || '') ? v : undefined;
  const els = s => (s.els || []).filter(x => x && ['t', 'r', 'i'].includes(x.k) && (x.k !== 'i' || /^data:image\/(png|jpeg|gif|webp);/.test(x.v))).map(x => { const o = { k: x.k, x: num(x.x, 0), y: num(x.y, 0), w: num(x.w, 100), h: num(x.h, 50) }; if (x.k !== 'r') o.v = String(x.v); if (x.k === 't') { o.s = num(x.s, 28); for (const q of ['b', 'i', 'ul']) if (x[q]) o[q] = 1; if (/^(left|right|center)$/.test(x.al)) o.al = x.al; if (x.dir === 'ltr') o.dir = 'ltr'; } if (c(x.c)) o.c = x.c; return o; });
  const slides = (b.slides || []).map(s => ({ ...(/^#[0-9a-f]{6}$/i.test(s.bg) ? { bg: s.bg } : {}), els: els(s) })); return { theme: String(b.theme || 'paper'), fx: String(b.fx || 'slide'), slides: slides.length ? slides : newDeck().slides };
}
