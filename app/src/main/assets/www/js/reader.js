// القارئ: صفحات، تقليب مثل الكتاب، فلاتر، فهرس، تكبير
import { tr, raw, dir as DIR } from './i18n.js';
import { h, ib, icon, sheet, toast, Native, b64, $$, layers, menu, exportFile, safeName } from './util.js';
import { settings as S, setS, getBody, put } from './db.js';
import { exportDoc } from './writer.js';
import { pages, srcOf, nextOf, innerList, margins, parse } from './library.js';
import { importFile } from './home.js';
import { nar, step, voicesUi, whyUi, exportUi } from './speech.js';
import { draw as drawAnn, lines, overlay, editor, stamp } from './annot.js';
import { call } from './native.js';
import { FILTERS, EFFECTS, filterOf, effectOf } from './filters.js';

export async function openReader(meta, nav) {
  const isPdf = meta.type !== 'doc', isMag = meta.type === 'mag', body = isPdf ? null : await getBody(meta.id), sk = isPdf ? 'sr:' + (meta.series || parse(meta.name).series).toLowerCase() : '', mem = (S.series || {})[sk] || {};
  let rtl = isPdf ? (meta.flip || mem.flip || DIR) === 'rtl' : body.dir !== 'ltr', strip = isPdf && !!(meta.strip ?? mem.strip), P = null, N = 1, views = null, scroller = null;
  const wide = new Set(), crops = new Map(), pn = v => views ? views[v]?.[0] ?? 0 : v, vOf = p => views ? Math.max(0, views.findIndex(v => v.includes(p))) : p;
  let W, H, page = meta.page || 0, count = 1, busy = false, chrome = true, scale = 1, px = 0, py = 0, dead = false, heads = [], autoT = 0, audio;

  const mk = () => {
    const inner = h('div', { class: 'pg-in' + (isPdf ? ' pdf' : ' paper'), dir: isPdf ? 'ltr' : body.dir });
    if (!isPdf) inner.innerHTML = body.html;
    const clip = h('div', { class: 'pg-clip' + (isPdf ? ' full' : '') }, inner), sh = h('div', { class: 'pg-shade' }), no = h('div', { class: 'pg-no' });
    const e = h('div', { class: 'pg' }, clip, no, sh);
    e.shade = v => { sh.style.opacity = v; }; e.inner = inner; e.no = no; e.at = -1; return e;
  };
  let A = mk(), B = mk();
  const fold = h('i', { class: 'fold' }), sh1 = h('i', { class: 'sh1' }), sh2 = h('i', { class: 'sh2' }), flap = h('div', { class: 'flap' }, fold), flapSh = h('div', { class: 'flap-sh' }, sh1, sh2);
  const book = h('div', { class: 'book' }, B, A, flapSh, flap);
  const lens = h('div', { class: 'lens' }, book), over = h('div', { class: 'over' }), stage = h('div', { class: 'stage' }, lens, over);
  const range = h('input', { type: 'range', min: 1, value: 1, 'aria-label': 'رقم الصفحة', dir: rtl ? 'rtl' : 'ltr' }), label = h('output', {}, '');
  const shBtn = ib('share', 'مشاركة', () => share());
  const bmBtn = ib('mark2', 'علامة على الصفحة', () => mark());
  const top = h('header', { class: 'bar rd-top' }, ib('back', 'رجوع', () => ed ? penMode(false) : nav.back()), h('h1', {}, raw(meta.name)), ...(meta.type === 'pdf' ? [ib('search', 'بحث في الملف', () => finder())] : []), shBtn, bmBtn, ib('list', 'الفهرس والعلامات', () => toc()));
  const bottom = h('footer', { class: 'rd-bot' }, h('div', { class: 'rd-seek' }, range, label),
    h('div', { class: 'rd-tools' }, tool('filter', 'الفلاتر', filtersUi), tool('page', 'التقليب', effectsUi), ...(meta.type === 'pdf' ? [tool('pen', 'أدوات', () => penMode(true))] : []), isPdf ? tool('view', 'العرض', viewUi) : tool('text', 'الخط', fontUi), tool('auto', 'تلقائي', autoTurn), ...(isMag ? [tool('mag', 'الفصل التالي', () => following(true))] : []), tool('voice', 'صوت', voice)));
  const root = h('main', { class: 'reader' + (isMag ? ' magr' : '') }, stage, top, bottom);
  function tool(i, t, fn) { return h('button', { type: 'button', onclick: fn, html: icon(i) + `<span>${tr(t)}</span>` }); }

  // ---- القراءة بصوت ----
  const LEAF = 'p,h1,h2,h3,li,td,th,blockquote'; let lit = -1, seenP = -1, says = 0; const clean1 = x => x.textContent.replace(/\s+/g, ' ').trim();
  const leaves = e => e.leaves ||= $$(LEAF, e.inner).filter(x => !x.querySelector(LEAF) && x.textContent.trim());
  // ---- تظليل الجملة والكلمة أثناء القراءة ----
  const bookId = isMag ? 'mag:' + (meta.uri ? srcOf(meta) : '') : meta.id, bub = () => (meta.bub ?? mem.bub) === 'rtl', HLS = window.CSS?.highlights && window.Highlight, saidW = new Map(); let spoke = null, sayN = 0;
  root.classList.toggle('nohl', !HLS);
  // مدى داخل فقرة: المواضع محسوبة على النص بعد ضم المسافات، مثل ما يُرسل إلى الصوت
  const rangeOf = (x, a, z) => { const w = document.createTreeWalker(x, 4), r = document.createRange(); let n = 0, gap = false, on = false, any = false; while (w.nextNode()) { const t = w.currentNode.data; for (let i = 0; i < t.length; i++) { if (/\s/.test(t[i])) { gap = any; continue; } if (gap) { n++; gap = false; } any = true; if (n >= z) { return on ? r : null; } if (n >= a) { if (!on) { r.setStart(w.currentNode, i); on = true; } r.setEnd(w.currentNode, i + 1); } n++; } } return on ? r : null; };
  const wordsAt = p => { if (!saidW.has(p)) { const j = call('pageWords', bookId, p, bub()).then(t => JSON.parse(t)).catch(() => []); saidW.set(p, j); if (saidW.size > 8) saidW.delete(saidW.keys().next().value); } return saidW.get(p); };
  async function say(e, word) {
    if (S.follow === false || dead) return unsay(); const k = ++sayN;
    if (!isPdf) { if (!HLS) return; const L = [A, B].map(x => leaves(x)[e.b]).filter(Boolean).map(x => rangeOf(x, e.a, e.z)).filter(Boolean); CSS.highlights.set(word ? 'sayw' : 'say', new Highlight(...L)); if (!word) CSS.highlights.delete('sayw'); return; }
    const w = await wordsAt(e.b); if (k !== sayN || dead || !nar.active) return; let n = 0; const L = []; for (const x of w) { if (n < e.z && n + x[4].length > e.a) L.push(x); n += x[4].length + 1; }
    const old = spoke?.p; spoke = word && spoke?.p === e.b ? { ...spoke, w: L } : { p: e.b, s: lines(L), w: [] }; if (old != null && old !== e.b) relayer(old); relayer(e.b);
    if (strip && L.length) { const s = scroller.children[e.b], y = s.offsetTop + L[0][1] / 1000 * s.offsetWidth; if (y < scroller.scrollTop + 70 || y > scroller.scrollTop + H * .72) scroller.scrollTo({ top: Math.max(0, y - H * .3), behavior: 'smooth' }); }
  }
  function unsay() { sayN++; if (HLS) { CSS.highlights.delete('say'); CSS.highlights.delete('sayw'); } if (spoke) { const p = spoke.p; spoke = null; relayer(p); } }
  const glow = i => { lit = i; if (isPdf) return; for (const e of [A, B]) leaves(e).forEach((x, k) => x.classList.toggle('lit', k === i && S.follow !== false)); };
  // صفحة موضع معين داخل الفقرة، لأن الفقرة الطويلة قد تمتد على صفحتين
  const pageAt = (x, f) => {
    let r = x.getBoundingClientRect(); if (f > 0) { let n = Math.floor(x.textContent.length * f); const w = document.createTreeWalker(x, 4); while (w.nextNode()) { const l = w.currentNode.length; if (n < l) { const g = document.createRange(); g.setStart(w.currentNode, n); g.setEnd(w.currentNode, Math.min(l, n + 1)); const q = g.getClientRects()[0]; if (q) r = q; break; } n -= l; } } else r = x.getClientRects()[0] || r;
    const o = A.inner.getBoundingClientRect(), k = o.width / parseFloat(A.inner.style.width) || 1; return Math.max(0, Math.round((rtl ? o.right - r.right : r.left - o.left) / k / A.step - .3));
  };
  const settle = async () => { while (busy || T) await new Promise(r => setTimeout(r, 60)); };
  const voiceBtn = () => bottom.querySelector('.rd-tools')?.lastChild, reading = () => nar.active;
  const pb = ib('pause', 'إيقاف مؤقت', () => nar.cmd('toggle')), player = h('div', { class: 'player', hidden: true, role: 'toolbar', 'aria-label': 'مشغل القراءة' }, ib('x', 'إنهاء القراءة', () => nar.cmd('stop')), ib('prev', 'السابق', () => nar.cmd('prev')), pb, ib('next', 'التالي', () => nar.cmd('next')), ib('gear', 'إعدادات الصوت', () => voice()));
  let at = null, want = null, moving = false;
  async function follow(jumpy) {
    if (!at || dead || !A.step && !isPdf) return; const p = isPdf ? at.b : pageAt(leaves(A)[at.b] || A.inner, at.f || 0); if (!isPdf) glow(at.b); if (p === seenP && !jumpy) return; seenP = p; want = [p, jumpy]; if (moving) return;
    moving = true; try { while (want && !dead) { const [q, j] = want; want = null; if (strip) { jump(q); continue; } await settle(); if (dead) return; const v = isPdf ? vOf(q) : q; if (v !== page) { j || scale > 1 || v !== page + 1 ? jump(q) : go(1); } await settle(); } } finally { moving = false; }
  }
  function hear(e) {
    if (dead) return;
    if (e.type === 'at') { if (!at && isPdf) $$('.toast').forEach(x => x.remove()); at = e; meta.say = { b: e.b, s: e.s }; if (Date.now() - says > 4000) { says = Date.now(); put(meta); } if (!document.hidden) { follow(); say(e); } }
    if (e.type === 'word' && !document.hidden) say(e, true);
    if (e.type === 'state') { player.hidden = !e.active; root.classList.toggle('talking', e.active); pb.innerHTML = icon(e.playing ? 'pause' : 'play'); pb.title = tr(e.playing ? 'إيقاف مؤقت' : 'تشغيل'); pb.setAttribute('aria-label', pb.title); voiceBtn()?.classList.toggle('on', e.active); Native?.keepOn(!e.playing); Native?.volKeys?.(!e.active && isPdf && !!S.vol); if (!e.active) { glow(-1); unsay(); seenP = -1; } put(meta); }
    if (e.type === 'end') { delete meta.say; put(meta); toast('انتهت القراءة'); if (meta.lib) following(); }
    if (e.type === 'sleep') toast('توقفت القراءة حسب المؤقت'); if (e.type === 'fail') whyUi(e);
  }
  const awake = () => { if (!document.hidden && nar.active) { follow(true); if (at) say(at); } };
  const chapterBlocks = () => isPdf ? (heads || []).map(x => x.p) : leaves(A).map((x, i) => x.closest('h1,h2,h3') ? i : -1).filter(i => i >= 0);
  function speakFrom(b, s = 0) { nar.on = hear; seenP = -1; nar.start({ title: meta.name, blocks: isPdf ? null : leaves(A).map(clean1), n: N, pdf: isPdf ? bookId : '', rtl: bub(), b, s, chapters: chapterBlocks() }); if (!layers.length) show(false); at = null; if (isPdf) setTimeout(() => { if (!at && nar.active && !dead) toast('يبحث عن الكلام في الصفحة…'); }, 1200); }
  const here = () => { if (isPdf) return pn(page); const L = leaves(A), i = L.findIndex(x => pageAt(x, 0) >= page); return i < 0 ? 0 : i; };
  function voice() {
    if (isMag && (!Native || !meta.uri)) return toast('قراءة الكوميكس بصوت تعمل داخل تطبيق الأندرويد فقط'); if (isPdf && !Native) return toast('قراءة PDF بصوت تعمل داخل تطبيق الأندرويد فقط'); const live = nar.active, saved = meta.say, box = h('div', {});
    const sleep = h('div', { class: 'chips wrap' }, [[0, 'بدون'], [15, '15 دقيقة'], [30, '30 دقيقة'], [45, '45 دقيقة'], [60, 'ساعة'], ...(chapterBlocks().length ? [[-1, 'نهاية الفصل']] : [])].map(([m, t]) => h('button', { type: 'button', class: 'chip', onclick: e => { nar.sleep(m); toast(m ? `تتوقف القراءة ${m < 0 ? 'في نهاية الفصل' : 'بعد ' + t}` : 'أُلغي المؤقت'); $$('.on', e.currentTarget.parentNode).forEach(x => x.classList.remove('on')); e.currentTarget.classList.add('on'); } }, t)));
    const close = sheet('القراءة بصوت', !live && h('div', { class: 'col' }, saved && (saved.b || saved.s) ? h('button', { class: 'btn primary', type: 'button', onclick: () => { close(); speakFrom(saved.b, saved.s); } }, 'أكمل من حيث توقفت') : '', h('button', { class: 'btn' + (saved && (saved.b || saved.s) ? '' : ' primary'), type: 'button', onclick: () => { close(); speakFrom(here()); } }, 'اقرأ من هذه الصفحة')), step('السرعة', 'rate', .1, .5, 2.5), step('النبرة', 'pitch', .1, .6, 1.6),
      h('label', { class: 'switch' }, h('span', {}, 'تظليل الكلام أثناء القراءة'), h('input', { type: 'checkbox', ...(S.follow !== false ? { checked: true } : {}), onchange: e => { setS({ follow: e.target.checked }); if (!e.target.checked) { unsay(); glow(-1); } else if (at && nar.active) { glow(at.b); say(at); } nar.config(); } })),
      isPdf && h('h3', {}, 'ترتيب الكلام في الكوميكس'), isPdf && h('div', { class: 'chips wrap' }, [['ltr', 'من اليسار (كوميكس)'], ['rtl', 'من اليمين (مانغا)']].map(([k, t]) => h('button', { type: 'button', class: 'chip' + ((k === 'rtl') === bub() ? ' on' : ''), onclick: e => { if ((k === 'rtl') === bub()) return; keep({ bub: k }); saidW.clear(); $$('.on', e.currentTarget.parentNode).forEach(x => x.classList.remove('on')); e.currentTarget.classList.add('on'); if (nar.active) { const b = at?.b ?? here(); close(); speakFrom(b); } } }, t))), h('div', { class: 'menu' }, h('button', { type: 'button', onclick: () => { close(); voicesUi(); } }, h('i', { html: icon('voice') }), 'اختيار الأصوات'), h('button', { type: 'button', onclick: () => { close(); audio2(); } }, h('i', { html: icon('save') }), 'حفظ كملف صوتي')), live ? h('h3', {}, 'مؤقت النوم') : '', live ? sleep : '', !isPdf && h('p', { class: 'hint' }, 'اضغط مطولاً على أي فقرة لتبدأ القراءة منها.'));
  }
  function audio2() {
    if (nar.playing) nar.cmd('pause');
    if (isPdf) { const p = pn(page), c = (heads || []).filter(x => x.p <= p).pop(), e = c && ((heads.find(x => x.p > c.p)?.p ?? N) - 1), o = [{ t: `صفحة ${p + 1}`, src: { pdf: bookId, rtl: bub(), from: p, to: p } }]; if (c) o.push({ t: c.t, src: { pdf: bookId, rtl: bub(), from: c.p, to: e } }); for (const n of [10, 25]) if (p + n < N) o.push({ t: `الصفحات ${p + 1}-${p + n}`, src: { pdf: bookId, rtl: bub(), from: p, to: p + n - 1 } }); if (N <= 80) o.push({ t: 'الملف كله', src: { pdf: bookId, rtl: bub(), from: 0, to: N - 1 } }); return exportUi(meta.name, o); }
    const L = leaves(A).map(clean1), C = chapterBlocks(), i = here(), len = a => a.reduce((x, y) => x + y.length, 0), o = [], s = C.filter(x => x <= i).pop(); if (s != null) { const e = C.find(x => x > s) ?? L.length, a = L.slice(s, e); o.push({ t: L[s].slice(0, 40), src: { blocks: a }, chars: len(a) }); } o.push({ t: 'الملف كله', src: { blocks: L }, chars: len(L) }); exportUi(meta.name, o);
  }

  const fail = (...x) => { stage.replaceChildren(h('div', { class: 'empty solo' }, ...x)); bottom.remove(); bmBtn.remove(); shBtn.remove(); P = null; };
  async function init() {
    if (isPdf) {
      try { P = await pages(meta); } catch (e) { return fail(h('p', {}, e.message)); }
      if (dead) return P.close?.(); if (!P.n) { const L = innerList(meta, P, nav, importFile); fail(); stage.replaceChildren(L); stage.classList.add('list'); return; }
      N = P.n; heads = P.heads || []; if (page >= N) page = 0; meta.rt = Date.now(); put(meta); Native?.volKeys?.(!!S.vol);
    }
    layout();
  }
  // الصفحات المعروضة سوية: الغلاف وحده، ثم كل صفحتين متقابلتين إذا كانت الشاشة بالعرض
  function group2(two) { const v = []; for (let i = 0; i < N; i++) if (two && i && !wide.has(i) && i + 1 < N && !wide.has(i + 1)) v.push([i, ++i]); else v.push([i]); return v; }
  function layout(keep) {
    const frac = keep && count > 1 ? page / count : null, p0 = isPdf ? (views ? pn(page) : page) : 0;
    const r = stage.getBoundingClientRect(); if (!r.width) return; const two = isPdf && !strip && S.spread && r.width > r.height * 1.15;
    W = Math.min(r.width, two ? r.height * 1.6 : isPdf && !strip ? 1000 : 760); H = r.height; Object.assign(lens.style, { width: W + 'px', height: H + 'px' });
    if (!isPdf) {
      const mx = Math.max(22, W * .07), mt = 64, cw = Math.floor(W - 2 * mx), ch = Math.floor(H - mt - 56), gap = 40;
      for (const e of [A, B]) { Object.assign(e.inner.style, { height: ch + 'px', width: cw + 'px', columnWidth: cw + 'px', columnGap: gap + 'px', fontSize: S.size + 'px', lineHeight: S.lh }); Object.assign(e.inner.parentNode.style, { left: mx + 'px', top: mt + 'px', width: cw + 'px', height: ch + 'px' }); e.inner.style.setProperty('--ch', ch + 'px'); e.step = cw + gap; e.inner.style.transform = 'none'; }
      count = Math.max(1, Math.round((A.inner.scrollWidth + gap) / (cw + gap)));
      const o = A.inner.getBoundingClientRect(), k = o.width / cw || 1;
      heads = $$('h1,h2,h3', A.inner).filter(e => e.textContent.trim()).map(e => { const b = e.getBoundingClientRect(); return { t: e.textContent.trim(), l: +e.tagName[1], p: Math.max(0, Math.round((rtl ? o.right - b.right : b.left - o.left) / k / (cw + gap))) }; });
      if (frac != null) page = Math.round(frac * count);
    }
    if (isPdf) { views = group2(two); count = views.length; page = vOf(Math.min(p0, N - 1)); } else N = count;
    page = Math.min(Math.max(0, page), count - 1); A.at = B.at = -1; if (strip) return layStrip(); rest();
  }
  function fill(e, i) {
    if (e.at === i) return; e.at = i; e.no.textContent = !isPdf && i >= 0 && i < count ? i + 1 : '';
    if (isPdf) { const v = views[i] || []; e.inner.dir = rtl ? 'rtl' : 'ltr'; e.inner.classList.toggle('two', v.length > 1); e.inner.replaceChildren(...v.map((p, k) => { const im = pic(p), s = h('div', { class: im.complete && im.naturalWidth ? 'slot' : 'slot wait', 'data-n': p + 1 }, im); im._side = v.length < 2 ? 'c' : (k === 0) === rtl ? 'l' : 'r'; if (im.complete && im.naturalWidth) requestAnimationFrame(() => place(im)); return s; })); const o = e === A ? B : A; if ($$('.slot', o.inner).some(s => !s.querySelector('img'))) { o.at = -1; } }
    else e.inner.style.transform = `translateX(${(rtl ? 1 : -1) * i * e.step}px)`;
  }
  const cache = new Map(), imgW = () => Math.round(Math.min(2000, W * Math.min(3, devicePixelRatio * 1.4)));
  // دور التحميل: صفحة واحدة في كل مرة، والأقرب لما يراه القارئ أولاً. ما ابتعد عنه يُلغى حتى لا ينتظر خلفه
  let queue = [], loading = 0; const near = im => Math.abs(im._i - pn(page)), stale = im => strip ? !im._on : near(im) > 5;
  const load = (im, i) => { queue = queue.filter(x => x !== im); im._i = i; queue.push(im); pump(); };
  const pump = async () => {
    if (dead || loading >= (isMag ? 2 : 1) || !queue.length) return;
    queue = queue.filter(im => { const s = stale(im); if (s) for (const [k, x] of cache) if (x === im) cache.delete(k); return !s; }).sort((a, b) => near(a) - near(b));
    const im = queue.shift(); if (!im) return; loading++; let out = 0; const end = () => { if (out) return; out = 1; clearTimeout(t); loading--; pump(); }, t = setTimeout(end, 15000); im.addEventListener('load', end, { once: true }); im.addEventListener('error', end, { once: true });
    try { const u = await P.url(im._i, imgW()); im.src = im._try ? u + (u.startsWith('blob:') ? '' : '&r=' + im._try) : u; } catch { im.dispatchEvent(new Event('error')); }
    pump();
  };
  function pic(i) {
    const k = i + ':' + (isMag ? 0 : imgW()); let im = cache.get(k); if (im) return im;
    im = h('img', { alt: `صفحة ${i + 1}`, draggable: 'false', onload: () => { if (!im.naturalWidth) return; if (!wide.has(i) && im.naturalWidth > im.naturalHeight * 1.15) { wide.add(i); if (views?.some(v => v.length > 1) && !T && !busy) layout(true); } place(im); }, onerror: () => { if (dead) return; if ((im._try = (im._try || 0) + 1) < 3) return setTimeout(() => load(im, i), 300); cache.delete(k); const s = im.parentNode; if (s) { s.classList.remove('wait'); s.dataset.err = tr('تعذّر عرض هذه الصفحة'); } } });
    im._i = i; load(im, i); cache.set(k, im); if (cache.size > 12) cache.delete(cache.keys().next().value); return im;
  }
  // وضع الصورة داخل نصف الصفحة أو كلها، مع قص الحواف إن طُلب
  function place(im) {
    const s = im.parentNode; if (!s?.classList.contains('slot')) return; const w = s.clientWidth, hh = s.clientHeight, iw = im.naturalWidth, ih = im.naturalHeight; if (!w || !iw) return; s.classList.remove('wait');
    let c = { l: 0, t: 0, r: 0, b: 0 }; if (S.crop) { c = crops.get(im._i); if (!c) { try { c = margins(im); } catch { c = { l: 0, t: 0, r: 0, b: 0 }; } crops.set(im._i, c); } }
    const cw = (1 - c.l - c.r) * iw, ch = (1 - c.t - c.b) * ih, k = Math.min(w / cw, hh / ch), x = im._side === 'l' ? 0 : im._side === 'r' ? w - cw * k : (w - cw * k) / 2;
    Object.assign(im.style, { width: iw * k + 'px', height: ih * k + 'px', left: x - c.l * iw * k + 'px', top: (hh - ch * k) / 2 - c.t * ih * k + 'px', clipPath: S.crop ? `inset(${c.t * 100}% ${c.r * 100}% ${c.b * 100}% ${c.l * 100}%)` : '' });
    layer(im);
  }
  // ---- الإضافات فوق صفحات PDF ----
  let ed = null, found = null;
  const marksOf = p => (spoke?.p === p ? [...spoke.s.map(r => [...r.slice(0, 4), 2]), ...lines(spoke.w).map(r => [...r.slice(0, 4), 3])] : []).concat((found?.L || []).flatMap((m, i) => m.p === p ? m.r.map(r => [...r, i === found.i]) : []));
  function layer(im) {
    if (!isPdf) return; const p = im._i, box = im.parentNode, has = meta.ann?.[p]?.length || marksOf(p).length; let s = im._svg;
    if (!has && !ed) { s?.remove(); im._svg = null; return; } if (!box || !im.naturalWidth) return;
    if (!s) { s = im._svg = overlay(im.naturalHeight / im.naturalWidth); s.dataset.p = p; } if (s.parentNode !== box) box.append(s);
    if (strip) Object.assign(s.style, { width: im.style.width || '100%', height: im.offsetHeight + 'px', left: 0, right: 0, top: 0, transform: im.style.transform }); else for (const k of ['width', 'height', 'left', 'top', 'clipPath']) s.style[k] = im.style[k];
    drawAnn(s, meta.ann?.[p], marksOf(p));
  }
  const shown = () => strip ? $$('img', scroller).filter(i => i.src && i.naturalWidth) : $$('.slot img', A), relayer = p => { for (const im of strip ? shown() : $$('.slot img', book)) if (p == null || im._i === p) layer(im); };
  function penMode(on) {
    if (on === !!ed) return; if (on && !Native && !window.__pen) return toast('أدوات PDF تعمل داخل تطبيق الأندرويد فقط'); if (T || busy) return;
    if (on) { if (nar.active) nar.cmd('stop'); if (strip) { const p = pn(page); unStrip(); strip = false; views = null; page = p; back2 = true; layout(); applyFilter(); } unzoom(); ed = editor({ meta, svgs: () => shown().map(i => i._svg).filter(Boolean), redraw: relayer, save: () => put(meta), close: () => penMode(false) }); root.classList.add('penning'); root.append(ed.bar); show(true); relayer(); ed.page(); }
    else { ed.stop(); ed.bar.remove(); ed = null; root.classList.remove('penning'); relayer(); if (back2) { back2 = false; const p = pn(page); strip = true; views = null; page = p; layout(); applyFilter(); } if (Object.keys(meta.ann || {}).length) toast('انحفظت الإضافات. من زر المشاركة تطلع بملف جديد'); }
  }
  let back2 = false;
  function finder() {
    if (!Native) return toast('البحث في PDF يعمل داخل تطبيق الأندرويد فقط'); if (root.querySelector('.rd-find')) return endFind(); const inp = h('input', { class: 'field', type: 'search', placeholder: 'ابحث في الملف', 'aria-label': 'ابحث في الملف', enterkeyhint: 'search' }), out = h('output', {}); let run = 0;
    const go2 = i => { const L = found.L; if (!L.length) return; found.i = (i + L.length) % L.length; const m = L[found.i]; out.textContent = tr(`${found.i + 1} من ${L.length}${found.done ? '' : '…'}`); const v = vOf(m.p); if (strip) { jump(m.p); setTimeout(() => relayer(), 500); } else if (v !== page) jump(m.p); relayer(); };
    const go3 = async () => { const q = inp.value.trim(), k = ++run; inp.blur(); if (!q) return; found = { q, L: [], i: -1, done: false }; const from = pn(page); out.textContent = tr('يبحث…'); for (let d = 0; d < N && k === run && !dead && found.L.length < 1000; d += 12) { const a = (from + d) % N, b = Math.min(N, a + 12), r = JSON.parse(await call('pdfFind', meta.id, q, a, b)); if (k !== run || dead) return; if (a + 12 > N) d -= a + 12 - N; const f = found.i < 0 && r.length; found.L.push(...r); if (f) go2(0); else out.textContent = tr(found.i < 0 ? `يبحث… ${Math.min(99, Math.round((d + 12) / N * 100))}%` : `${found.i + 1} من ${found.L.length}…`); } const now = found.L[found.i]; found.L.sort((x, y) => x.p - y.p); found.i = found.L.indexOf(now); found.done = true; out.textContent = tr(found.L.length ? `${found.i + 1} من ${found.L.length}` : 'لا توجد نتائج. الصفحات المصورة لا يمكن البحث فيها'); };
    const f = h('form', { class: 'rd-find', onsubmit: e => { e.preventDefault(); if (found && found.q === inp.value.trim() && found.L.length) go2(found.i + 1); else go3(); } }, ib('x', 'إغلاق البحث', () => endFind()), inp, out, ib('up', 'النتيجة السابقة', () => found?.L.length && go2(found.i - 1)), ib('down', 'النتيجة التالية', () => found?.L.length && go2(found.i + 1))); f._stop = () => { run++; }; root.append(f); show(true); inp.focus();
  }
  function endFind() { const f = root.querySelector('.rd-find'); f?._stop(); f?.remove(); found = null; relayer(); }

  // ---- الشريط الطويل ----
  let io = null, raf = 0;
  function layStrip() {
    io?.disconnect(); book.style.display = 'none'; root.classList.add('strip-on'); const at = page; let quiet2 = true;
    const show2 = im => { if (im.src) return; im.onload = () => { im.style.height = ''; im.classList.remove('wait'); if (S.crop) cropStrip(im); layer(im); }; im.onerror = () => { im.alt = tr('تعذّر عرض هذه الصفحة'); }; load(im, im._i); };
    const old = scroller; scroller = h('div', { class: 'strip' }, [...Array(N).keys()].map(i => { const im = h('img', { class: 'wait', alt: `صفحة ${i + 1}`, draggable: 'false' }); im._i = i; return h('div', { class: 'sp' }, im); }));
    old ? old.replaceWith(scroller) : lens.append(scroller); const I = $$('img', scroller);
    io = new IntersectionObserver(L => { for (const x of L) { const im = x.target.firstChild; im._on = x.isIntersecting; if (x.isIntersecting) show2(im); else if (im.src && im.complete) { im.style.height = im.offsetHeight + 'px'; im.classList.add('wait'); im.onload = im.onerror = null; im.removeAttribute('src'); } } }, { root: scroller, rootMargin: '250% 0px' });
    I.forEach(im => io.observe(im.parentNode));
    const jumpTo = p => { const e = scroller.children[p]; if (e) scroller.scrollTop = e.offsetTop; }; scroller.to = jumpTo; jumpTo(at); requestAnimationFrame(() => { jumpTo(at); setTimeout(() => { quiet2 = false; }, 300); });
    scroller.addEventListener('scroll', () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (dead || quiet2 || !strip) return; const y = scroller.scrollTop + H * .4, c = scroller.children; let lo = 0, hi = c.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; c[m].offsetTop <= y ? lo = m : hi = m - 1; } if (scroller.scrollTop + H >= scroller.scrollHeight - 4) { lo = N - 1; } if (lo !== page) { page = lo; info(); } }); });
    info();
  }
  function cropStrip(im) { let c = crops.get(im._i); if (!c) { try { c = margins(im); } catch { return; } crops.set(im._i, c); } const k = 1 / (1 - c.l - c.r); Object.assign(im.style, { width: k * 100 + '%', maxWidth: 'none', marginInlineStart: '0', transform: `translateX(${(rtlDoc() ? 1 : -1) * (rtlDoc() ? c.r : c.l) * 100}%)` }); }
  const rtlDoc = () => document.documentElement.dir === 'rtl';
  function unStrip() { io?.disconnect(); io = null; scroller?.remove(); scroller = null; book.style.display = ''; root.classList.remove('strip-on'); }

  const reset = e => { for (const p of ['transform', 'opacity', 'clipPath', 'transformOrigin', 'webkitMaskImage', 'maskImage']) e.style[p] = ''; e.shade(0); };
  function rest() {
    reset(A); reset(B); flap.style.display = flapSh.style.display = 'none'; A.style.zIndex = 2; B.style.zIndex = 1; B.style.visibility = 'hidden';
    fill(A, page); if (isPdf) for (const d of [1, -1, 2]) for (const p of views[page + d] || []) pic(p); info(); if (ed) { relayer(); ed.page(); }
  }
  function info() {
    const p = pn(page), v = views?.[page] || [p]; range.max = N; range.value = p + 1; label.textContent = `${v.map(x => x + 1).join('-')} / ${N}`;
    bmBtn.classList.toggle('on', (meta.marks || []).some(x => v.includes(x))); book.dataset.page = p; book.dataset.count = N;
    const last = isPdf && page >= count - 1 ? N - 1 : p; if (meta.page !== last || meta.pages !== N) { meta.page = last; meta.pages = N; put(meta); }
  }
  // تهيئة الانتقال: a الصفحة التي تتحرك، b التي تحتها
  let T = null;
  function begin(d) {
    if (strip) return false;
    if (page + d < 0 || page + d >= count) return false;
    if (d > 0) fill(B, page + 1); else { const t = A; A = B; B = t; fill(A, page - 1); }
    A.style.zIndex = 2; B.style.zIndex = 1; A.style.visibility = B.style.visibility = 'visible';
    T = { d, fx: effectOf(S.effect), s: rtl ? 1 : -1 }; paint(d > 0 ? 0 : 1); return true;
  }
  function paint(p) { T.p = p; reset(A); reset(B); A.style.visibility = B.style.visibility = 'visible'; T.fx.fn ? T.fx.fn(A, B, p, T.s, W, H) : curl(p, T.s); }
  function finish(ok) {
    const d = T.d, to = ok === (d > 0) ? 1 : 0, from = T.p, ms = S.effect === 'none' ? 1 : (S.effect === 'curl' ? 620 : 420) * Math.max(.35, Math.abs(to - from)), t0 = performance.now(); busy = true;
    if (ok) { rustle(); if (!layers.length) show(false); }
    const step = t => {
      if (dead) return; const k = Math.min(1, Math.max(0, (t - t0) / ms)), e = 1 - (1 - k) ** 2.4; paint(from + (to - from) * e);
      if (k < 1) return requestAnimationFrame(step);
      if (ok) page += d; if (A.at !== page) { const x = A; A = B; B = x; } A.style.visibility = 'visible'; T = null; busy = false; rest();
    };
    requestAnimationFrame(step);
  }
  function go(d) { if (seekT) seek(); if (busy || T || (isPdf && !P)) return; if (strip) { if (d > 0 && scroller.scrollTop + H >= scroller.scrollHeight - 4) return edge(1); return scroller.scrollBy({ top: d * H * .85, behavior: 'smooth' }); } if (scale > 1) unzoom(); if (begin(d)) finish(true); else edge(d); }
  function edge(d) { if (d > 0 && isPdf && meta.lib) return following(); toast(d > 0 ? 'هذه آخر صفحة' : 'هذه أول صفحة'); }
  let asked = false;
  async function following(force) {
    if (asked) return; asked = true; const m = await nextOf(meta); asked = false; if (dead) return; if (!m) return toast(force ? 'لا يوجد فصل بعد هذا في مكتبتك' : 'هذه آخر صفحة');
    const close = sheet(force ? 'الفصل التالي' : 'خلص هذا الفصل', h('p', {}, raw(m.name)), h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => { close(); nav.swap('read', m.id); } }, 'اقرأ الفصل التالي'), h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'لاحقاً')));
  }
  function jump(p) { p = Math.min(Math.max(0, p), N - 1); if (strip) { scroller.to(p); return; } const i = isPdf ? vOf(p) : p; if (busy || i === page) return; page = i; rest(); }

  // طي الورقة: خط طي مائل، والجزء المرفوع ينعكس حوله ويظهر ظهر الورقة
  function curl(p, s) {
    if (p <= 0) return; if (p >= 1) { A.style.visibility = 'hidden'; flap.style.display = flapSh.style.display = 'none'; return; }
    const ang = (1 - p) * .32 * Math.min(1, p * 6), nx = Math.cos(ang), ny = -Math.sin(ang);         // العمود على خط الطي
    const ext = W + H * Math.sin(.32), d = -H * Math.sin(ang) + p * (ext + 2);                    // موقع الخط
    const f = ([x, y]) => x * nx + y * ny - d, box = [[0, 0], [W, 0], [W, H], [0, H]];
    const cut = keep => { const o = []; for (let i = 0; i < 4; i++) { const a = box[i], b = box[(i + 1) % 4], fa = f(a) * keep, fb = f(b) * keep; if (fa >= 0) o.push(a); if (fa * fb < 0) { const t = fa / (fa - fb); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
    const mx = ([x, y]) => s > 0 ? [x, y] : [W - x, y], poly = a => a.length > 2 ? `polygon(${a.map(mx).map(q => q[0].toFixed(1) + 'px ' + q[1].toFixed(1) + 'px').join(',')})` : 'polygon(0 0,0 0,0 0)';
    A.style.clipPath = poly(cut(1));
    const lifted = cut(-1).map(q => { const k = 2 * f(q); return [q[0] - k * nx, q[1] - k * ny]; });
    if (lifted.length < 3) { flap.style.display = flapSh.style.display = 'none'; return; }
    // التدرجات ثابتة تُرسم مرة واحدة، وهنا نحركها فقط. إعادة رسمها كل إطار ترهق كرت الشاشة
    const w = Math.max(...lifted.map(q => f(q))), th = Math.atan2(ny, s * nx), dim = Math.min(1, w / 60), sw = 30 * dim + 1;
    const strip = (e, from, len, o) => { const [x, y] = mx([nx * (d + from), ny * (d + from)]); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${th.toFixed(4)}rad) scaleX(${(len / 100).toFixed(4)})`; e.style.opacity = o; };
    flap.style.display = flapSh.style.display = 'block'; flap.style.clipPath = poly(lifted);
    strip(fold, 0, Math.min(w, W * .28), 1); strip(sh1, -sw * 1.4, sw * 1.4 + 1, dim); strip(sh2, w - 1, sw + 1, dim);
  }
  function rustle() {
    if (!S.sound) return;
    try { audio ||= new AudioContext(); const n = audio.sampleRate * .28 | 0, b = audio.createBuffer(1, n, audio.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n) ** 2 * (.5 + .5 * Math.sin(i / 210)); const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(); src.buffer = b; f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = .6; g.gain.value = .22; src.connect(f).connect(g).connect(audio.destination); src.start(); } catch { /* الصوت اختياري */ }
  }

  // اللمس: سحب للتقليب، نقرة للتنقل، أصبعان أو نقرتان للتكبير
  const pts = new Map(); let holdT = 0, g0 = null, tapT = 0, lastTap = 0;
  const zoom = () => { book.style.transform = scale > 1 ? `translate(${px}px,${py}px) scale(${scale})` : ''; };
  const bound = () => { const mx = W * (scale - 1) / 2, my = H * (scale - 1) / 2; px = Math.max(-mx, Math.min(mx, px)); py = Math.max(-my, Math.min(my, py)); zoom(); };
  const unzoom = () => { scale = 1; px = py = 0; zoom(); };
  stage.addEventListener('pointerdown', e => {
    if (strip) { g0 = { x: e.clientX, y: e.clientY, t: e.timeStamp }; return; } if (isPdf && !P) return;
    try { stage.setPointerCapture(e.pointerId); } catch { /* حدث مصطنع */ } pts.set(e.pointerId, e);
    if (ed) { if (pts.size === 1) { g0 = { ed: 1 }; ed.down(e); return; } if (g0?.ed) ed.up(false); }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; if (T && !busy) finish(false); g0 = { pinch: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), sc: scale, mx: (a.clientX + b.clientX) / 2, my: (a.clientY + b.clientY) / 2, px, py }; }
    else if (pts.size === 1) { g0 = { x: e.clientX, y: e.clientY, t: e.timeStamp, px, py, moved: 0 }; const g = g0; clearTimeout(holdT); if (!isPdf) holdT = setTimeout(() => { if (g0 !== g || g.moved > 10 || T || dead || pts.size !== 1) return; const x = document.elementsFromPoint(g.x, g.y).find(n => A.inner.contains(n))?.closest(LEAF), i = x ? leaves(A).indexOf(x) : -1; if (i < 0) return; g.held = 1; navigator.vibrate?.(15); nar.active ? nar.go(i) : speakFrom(i); }, 600); }
  });
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !g0) return; pts.set(e.pointerId, e); if (g0.ed) return ed?.move(e);
    if (g0.pinch) { if (pts.size < 2) return; const [a, b] = [...pts.values()]; scale = Math.max(1, Math.min(4, g0.sc * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / g0.pinch)); px = g0.px + (a.clientX + b.clientX) / 2 - g0.mx; py = g0.py + (a.clientY + b.clientY) / 2 - g0.my; return bound(); }
    const dx = e.clientX - g0.x, dy = e.clientY - g0.y; g0.moved = Math.max(g0.moved, Math.hypot(dx, dy));
    if (scale > 1) { px = g0.px + dx; py = g0.py + dy; return bound(); }
    if (busy || !g0.moved) return;
    if (!T && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) && !g0.dead) { const d = dx * (rtl ? 1 : -1) > 0 ? 1 : -1; if (!begin(d)) { g0.dead = 1; edge(d); } }
    if (T) { const v = Math.max(0, Math.min(1, dx * (rtl ? 1 : -1) * T.d / W)); g0.v = v; paint(T.d > 0 ? v * .98 : 1 - v * .98); }
  });
  const up = e => {
    if (strip) { const g = g0; g0 = null; if (g && e.type === 'pointerup' && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 10 && e.timeStamp - g.t < 500) show(!chrome); return; }
    if (!pts.delete(e.pointerId) || !g0) return; const g = g0; if (pts.size) return; g0 = null; if (g.ed) { ed?.up(e.type === 'pointerup'); return; } clearTimeout(holdT); if (g.held) return;
    if (g.pinch) { if (scale < 1.08) unzoom(); return; }
    // آخر موقع للإصبع قد يصل مع الرفع فقط إذا كان الجهاز بطيئاً
    if (T && !busy && e.type === 'pointerup') g.v = Math.max(0, Math.min(1, (e.clientX - g.x) * (rtl ? 1 : -1) * T.d / W));
    if (T && !busy) return finish(e.type !== 'pointercancel' && (g.v > .22 || (g.v > .04 && e.timeStamp - g.t < 280)));
    if (e.type === 'pointercancel' || g.moved > 10 || e.timeStamp - g.t > 500) return;
    if (e.timeStamp - lastTap < 270) { clearTimeout(tapT); lastTap = 0; if (scale > 1) unzoom(); else { const r = stage.getBoundingClientRect(); scale = 2.2; px = (r.width / 2 - (e.clientX - r.left)) * 1.2; py = (r.height / 2 - (e.clientY - r.top)) * 1.2; bound(); } return; }
    lastTap = e.timeStamp; const fx = (e.clientX - stage.getBoundingClientRect().left) / stage.clientWidth;
    tapT = setTimeout(() => { if (dead) return; if (scale > 1 || (fx > .28 && fx < .72)) show(!chrome); else go((fx < .5) === rtl ? 1 : -1); }, 250);
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  const key = e => { if (e.target.tagName === 'INPUT') return; if (e.key === 'ArrowLeft') go(rtl ? 1 : -1); if (e.key === 'ArrowRight') go(rtl ? -1 : 1); };
  const show = v => { if (!v && (ed || root.querySelector('.rd-find'))) return; chrome = v; root.classList.toggle('bare', !v); };
  // أثناء السحب يتغير الرقم فقط، وتُفتح الصفحة عند التوقف حتى لا تُرسم كل الصفحات التي مرّ عليها
  let seekT = 0; const seek = () => { clearTimeout(seekT); if (!seekT) return; seekT = 0; if (dead) return; if (busy || T) { seekT = setTimeout(seek, 80); return; } jump(range.value - 1); info(); };
  range.addEventListener('input', () => { if (!isPdf) return jump(range.value - 1); label.textContent = `${range.value} / ${N}`; clearTimeout(seekT); seekT = setTimeout(seek, 180); }); range.addEventListener('change', seek);

  function applyFilter() {
    const f = filterOf(S.filter); lens.style.filter = [f.css, S.bright !== 100 && `brightness(${S.bright / 100})`, S.contrast !== 100 && `contrast(${S.contrast / 100})`].filter(Boolean).join(' ') || 'none';
    book.classList.toggle('inv', f.dark); root.classList.toggle('dark-read', f.dark);
    // طبقات اللون فوق الفلتر وليست تحته
    stage.style.setProperty('--tint', f.tint || 'transparent'); stage.style.setProperty('--warm', `rgba(255,150,40,${S.warm / 250})`);
    over.style.width = lens.style.width;  over.style.display = f.tint || f.vig || S.warm ? '' : 'none'; // دمج الألوان مكلف، نشغله عند الحاجة فقط
    over.style.background = f.tint || 'transparent'; over.classList.toggle('vigOn', f.vig);
  }
  function filtersUi() {
    const grid = h('div', { class: 'swatches' }, FILTERS.map(f => h('button', { type: 'button', class: S.filter === f.id ? 'on' : '', 'data-f': f.id, onclick: e => { setS({ filter: f.id }); $$('.on', grid).forEach(x => x.classList.remove('on')); e.currentTarget.classList.add('on'); applyFilter(); } },
      h('i', {}, h('b', { style: { filter: f.css || 'none' } }, 'أبجد'), h('u', { style: { background: f.tint || 'transparent' } })), h('span', {}, f.name))));
    const sl = (k, t, a, b) => h('label', { class: 'slide' }, h('span', {}, t), h('input', { type: 'range', min: a, max: b, value: S[k], oninput: e => { setS({ [k]: +e.target.value }); applyFilter(); } }));
    const adj = () => [sl('bright', 'السطوع', 40, 140), sl('contrast', 'التباين', 60, 160), sl('warm', 'الدفء', 0, 100)];
    const box = h('div', {}, adj());
    sheet('فلاتر القراءة', grid, box, h('button', { class: 'btn', type: 'button', onclick: () => { setS({ filter: 'normal', bright: 100, contrast: 100, warm: 0 }); $$('.on', grid).forEach(x => x.classList.remove('on')); grid.firstChild.classList.add('on'); box.replaceChildren(...adj()); applyFilter(); } }, 'إرجاع الوضع العادي')).el.classList.add('clear');
  }
  function effectsUi() {
    const grid = h('div', { class: 'chips wrap' }, EFFECTS.map(f => h('button', { type: 'button', class: 'chip' + (S.effect === f.id ? ' on' : ''), 'data-e': f.id, onclick: e => { if (busy || T) return; setS({ effect: f.id }); $$('.on', grid).forEach(x => x.classList.remove('on')); e.currentTarget.classList.add('on'); demo(); } }, f.name)));
    sheet('حركة تقليب الصفحات', h('p', { class: 'hint' }, 'اختر حركة وشاهدها على الصفحة فوراً.'), grid,
      h('label', { class: 'switch' }, h('span', {}, 'صوت تقليب الورق'), h('input', { type: 'checkbox', ...(S.sound ? { checked: true } : {}), onchange: e => { setS({ sound: e.target.checked }); rustle(); } })), isPdf && volSwitch()).el.classList.add('clear');
  }
  const demo = () => { if (count > 1) { if (begin(page < count - 1 ? 1 : -1)) finish(true); } };
  function fontUi() {
    const step = (t, k, d, a, b, f) => { const o = h('output', {}, f(S[k])), set = x => { setS({ [k]: +Math.max(a, Math.min(b, S[k] + x)).toFixed(1) }); o.textContent = f(S[k]); layout(true); }; return h('div', { class: 'stepper' }, h('span', {}, t), h('button', { type: 'button', 'aria-label': 'تصغير ' + t, onclick: () => set(-d) }, '−'), o, h('button', { type: 'button', 'aria-label': 'تكبير ' + t, onclick: () => set(d) }, '+')); };
    sheet('الخط', step('حجم الخط', 'size', 1, 13, 34, v => v), step('تباعد الأسطر', 'lh', .1, 1.3, 2.8, v => v.toFixed(1))).el.classList.add('clear');
  }
  const keep = o => { Object.assign(meta, o); put(meta); setS({ series: { ...(S.series || {}), [sk]: { ...((S.series || {})[sk]), ...o } } }); };
  const volSwitch = () => h('label', { class: 'switch' }, h('span', {}, 'التقليب بأزرار الصوت'), h('input', { type: 'checkbox', ...(S.vol ? { checked: true } : {}), onchange: e => { setS({ vol: e.target.checked }); Native?.volKeys?.(S.vol); } }));
  function viewUi() {
    if (T || busy) return; const box = h('div', {}), pick = (L, on, fn) => h('div', { class: 'chips wrap' }, L.map(([v, t]) => h('button', { type: 'button', class: 'chip' + (on === v ? ' on' : ''), onclick: () => { fn(v); draw(); } }, t)));
    const sw = (t, k, fn) => h('label', { class: 'switch' }, h('span', {}, t), h('input', { type: 'checkbox', ...(S[k] ? { checked: true } : {}), onchange: e => { setS({ [k]: e.target.checked }); fn(); } }));
    const draw = () => box.replaceChildren(...[h('h3', {}, 'طريقة العرض'), pick([[false, 'صفحات تنقلب'], [true, 'شريط طويل']], strip, v => { if (v === strip) return; const p = pn(page); if (!v) unStrip(); strip = v; views = null; page = p; unzoom(); layout(); applyFilter(); keep({ strip: v }); }),
      !strip && h('h3', {}, 'اتجاه القراءة'), !strip && pick([[true, 'من اليمين (مانغا، عربي)'], [false, 'من اليسار (كوميكس)']], rtl, v => { if (v === rtl) return; rtl = v; range.dir = v ? 'rtl' : 'ltr'; layout(true); keep({ flip: v ? 'rtl' : 'ltr' }); }),
      sw('قص الحواف البيضاء', 'crop', () => layout(true)), !strip && sw('صفحتان عند تدوير الشاشة بالعرض', 'spread', () => layout(true)), volSwitch(), h('p', { class: 'hint' }, 'يتذكر التطبيق العرض والاتجاه لكل فصول هذه السلسلة.')].filter(Boolean));
    draw(); sheet('العرض', box).el.classList.add('clear');
  }
  function mark() { const m = new Set(meta.marks || []); const pp = pn(page), hit = (views?.[page] || [pp]).filter(x => m.has(x)); hit.length ? hit.forEach(x => m.delete(x)) : m.add(pp); meta.marks = [...m].sort((a, b) => a - b); put(meta); info(); toast(!hit.length ? 'انحفظت العلامة' : 'انحذفت العلامة'); }
  // الصفحة كصورة، أو الملف كله
  async function sharePage(p) { try { const b = await (await fetch(await P.url(p, 1600))).blob(), u = new Uint8Array(await b.arrayBuffer()), x = u[0] === 0x89 ? 'png' : u[0] === 0x52 ? 'webp' : u[0] === 0x47 ? 'gif' : 'jpeg'; exportFile(`${safeName(meta.name)} - ${p + 1}.${x === 'jpeg' ? 'jpg' : x}`, 'image/' + x, u, true); } catch { toast('تعذّرت مشاركة الصفحة'); } }
  function share() {
    if (!isPdf) return menu('مشاركة ' + meta.name, [['doc', 'ملف وورد', () => exportDoc(meta, 'docx', true)], ['text', 'نص فقط', () => exportDoc(meta, 'txt', true)]]); if (!P) return;
    const v = views?.[page] || [pn(page)]; const mine = meta.type === 'pdf' && Object.keys(meta.ann || {}).length > 0, made = async go => { toast('يجهّز الملف…'); try { const m = await stamp(meta); await go(m); } catch (e) { toast(e.message); } };
    menu('مشاركة ' + meta.name, [...(mine ? [['pen', 'الملف مع الإضافات', () => made(async m => { await put(m); Native.shareSrc(srcOf(m), m.name + '.pdf'); })], ['save', 'حفظ نسخة جديدة مع الإضافات', () => made(async m => { await put(m); toast('انحفظت نسخة جديدة في ملفاتك'); })]] : []), ...(strip ? [page] : v).map(p => ['image', `الصفحة ${p + 1} كصورة`, () => sharePage(p)]), meta.uri ? ['share', mine ? 'الملف الأصلي' : 'الملف كله', () => Native.shareSrc(srcOf(meta), meta.src || meta.name + (isMag ? '.cbz' : '.pdf'))] : ['share', 'الملف كله', async () => exportFile(meta.name + (isMag ? '.cbz' : '.pdf'), isMag ? 'application/zip' : 'application/pdf', new Uint8Array(await (await getBody(meta.id)).arrayBuffer()), true)]]);
  }
  function toc() {
    const row = (t, p, c = '') => h('button', { type: 'button', class: c, onclick: () => { close(); jump(p); } }, h('span', {}, t), h('small', {}, p + 1));
    const m = (meta.marks || []).filter(p => p < N);
    const close = sheet('الفهرس والعلامات', m.length ? h('h3', {}, 'علاماتي') : '', h('div', { class: 'toc' }, m.map(p => row('صفحة ' + (p + 1), p))), heads.length ? h('h3', {}, isPdf ? 'الفصول' : 'العناوين') : '', h('div', { class: 'toc' }, heads.map(x => row(x.t, x.p, 'l' + x.l))), !m.length && !heads.length ? h('p', { class: 'hint' }, 'لا توجد عناوين. اضغط على أيقونة العلامة لحفظ صفحة هنا.') : '');
  }
  function autoTurn() {
    if (autoT) { clearInterval(autoT); autoT = 0; return toast('توقف التقليب التلقائي'); }
    const start = s => { close(); show(false); toast(`يقلب كل ${s} ثانية. اضغط «تلقائي» للإيقاف`); autoT = setInterval(() => { if (page >= count - 1 && !strip) { clearInterval(autoT); autoT = 0; } else if (!document.hidden && !T) go(1); }, s * 1000); };
    const close = sheet('التقليب التلقائي', h('div', { class: 'chips wrap' }, [10, 20, 30, 45, 60, 90].map(s => h('button', { class: 'chip', type: 'button', onclick: () => start(s) }, `كل ${s} ثانية`))));
  }
  const volKey = d => { if (dead || layers.length || reading()) return; go(d); };
  let rw = innerWidth; const onRes = () => { if (isPdf && !P) return; if (dead || (Math.abs(innerWidth - rw) < 2 && isPdf && H === stage.clientHeight)) return; rw = innerWidth; if (T) return; layout(true); applyFilter(); };
  return {
    root, back: () => { if (ed) { penMode(false); return true; } if (root.querySelector('.rd-find')) { endFind(); return true; } return false; }, async mounted() { addEventListener('keydown', key); addEventListener('resize', onRes); window.volKey = volKey; document.addEventListener('visibilitychange', awake); root.append(player); Native?.keepOn(true); await init(); applyFilter(); },
    leave() { dead = true; queue = []; clearTimeout(seekT); for (const im of cache.values()) if (!im.complete) im.removeAttribute('src'); cache.clear(); if (nar.active) { nar.cmd('stop'); put(meta); } nar.on = null; document.removeEventListener('visibilitychange', awake); clearInterval(autoT); clearTimeout(tapT); removeEventListener('keydown', key); removeEventListener('resize', onRes); Native?.keepOn(false); Native?.volKeys?.(false); window.volKey = null; io?.disconnect(); P?.close?.(); audio?.close(); if (isPdf && Native) Native.pdfClose(); },
  };
}
