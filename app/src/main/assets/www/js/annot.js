// أدوات PDF: تظليل، قلم، نص، توقيع. تُحفظ فوق الصفحة ولا تغيّر الملف الأصلي، ثم تُطبع داخل نسخة جديدة عند المشاركة
// كل القياسات بوحدة واحدة: عرض الصفحة = 1000
import { tr } from './i18n.js';
import { h, ib, icon, sheet, toast, esc, uid, Native, $$ } from './util.js';
import { settings as S, setS } from './db.js';
import { call } from './native.js';
const NS = 'http://www.w3.org/2000/svg', el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
const path = p => p.length < 2 ? `M${p[0][0]} ${p[0][1]}l.1 0` : 'M' + p.map(q => q.join(' ')).join('L'), HL = ['#ffe94a', '#a6ee8f', '#8fe3f5', '#ffb3d1', '#ffc27a'], INK = ['#1a1b18', '#1f4fd1', '#c62828', '#2e7d32', '#7a3fb5'];

export function draw(svg, items, extra) {
  svg.replaceChildren(); for (const r of extra || []) svg.append(el('rect', { x: r[0] - 2, y: r[1] - 2, width: r[2] + 4, height: r[3] + 4, rx: 3, ...(r[4] === 2 ? { fill: '#ffe94a', 'fill-opacity': .4, class: 'say' } : r[4] === 3 ? { fill: '#ff8a00', 'fill-opacity': .5, class: 'sayw' } : { fill: r[4] ? '#ff8a00' : '#ffd54a', 'fill-opacity': r[4] ? .6 : .45 }) }));
  (items || []).forEach((x, i) => {
    let e; if (x.k === 'hl') { e = el('g', { fill: x.c, style: 'mix-blend-mode:multiply' }); for (const r of x.r) e.append(el('rect', { x: r[0], y: r[1], width: r[2], height: r[3], rx: 2 })); }
    else if (x.k === 'ink') e = el('path', { d: path(x.p), fill: 'none', stroke: x.c, 'stroke-width': x.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...(x.m ? { 'stroke-opacity': .5, style: 'mix-blend-mode:multiply' } : {}) });
    else if (x.k === 'sig') { e = el('g', { fill: 'none', stroke: x.c, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: `translate(${x.x} ${x.y}) scale(${x.w / x.vw})` }); for (const s of x.st) e.append(el('path', { d: path(s) })); }
    else { e = el('foreignObject', { x: x.x, y: x.y, width: x.w, height: 2000 }); const d = h('div', { dir: 'auto', style: { fontSize: x.s + 'px', color: x.c, lineHeight: 1.3, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }); d.textContent = x.v; e.append(d); }
    e.dataset.i = i; svg.append(e);
  });
}
// كلمات متتالية إلى مستطيل لكل سطر
export const lines = L => { const o = []; for (const w of L) { const l = o[o.length - 1]; if (l && Math.min(l[1] + l[3], w[1] + w[3]) - Math.max(l[1], w[1]) > Math.min(l[3], w[3]) * .5) { const r = Math.max(l[0] + l[2], w[0] + w[2]), b = Math.max(l[1] + l[3], w[1] + w[3]); l[0] = Math.min(l[0], w[0]); l[1] = Math.min(l[1], w[1]); l[2] = r - l[0]; l[3] = b - l[1]; } else o.push(w.slice(0, 4)); } return o; };
export const overlay = ratio => el('svg', { viewBox: `0 0 1000 ${(1000 * ratio).toFixed(1)}`, class: 'ann', preserveAspectRatio: 'none' });
export function cleanAnn(a) {
  const n = (v, d = 0) => Number.isFinite(+v) ? +v : d, c = v => /^#[0-9a-f]{6}$/i.test(v) ? v : '#1a1b18', pts = p => (Array.isArray(p) ? p : []).slice(0, 5000).map(q => [n(q?.[0]), n(q?.[1])]), o = {};
  for (const [k, L] of Object.entries(a || {})) if (/^\d+$/.test(k) && Array.isArray(L)) { const r = L.map(x => x?.k === 'hl' ? { k: 'hl', c: c(x.c), t: String(x.t || ''), r: (x.r || []).map(q => q.slice(0, 4).map(v => n(v))) } : x?.k === 'ink' && pts(x.p).length ? { k: 'ink', c: c(x.c), w: n(x.w, 4), p: pts(x.p), ...(x.m ? { m: 1 } : {}) } : x?.k === 'sig' ? { k: 'sig', c: c(x.c), x: n(x.x), y: n(x.y), w: n(x.w, 200), h: n(x.h, 80), vw: n(x.vw, 600) || 600, st: (x.st || []).map(pts).filter(s => s.length) } : x?.k === 'txt' ? { k: 'txt', c: c(x.c), x: n(x.x), y: n(x.y), w: n(x.w, 300), s: n(x.s, 28), v: String(x.v) } : null).filter(Boolean); if (r.length) o[k] = r; } return o;
}
const boxOf = (x, svg, i) => { if (x.k === 'sig') return [x.x, x.y, x.w, x.h]; if (x.k === 'txt') { const d = svg.querySelector(`[data-i="${i}"] div`); return [x.x, x.y, x.w, d ? d.offsetHeight : x.s * 1.3]; } const P = x.k === 'hl' ? x.r.flatMap(r => [[r[0], r[1]], [r[0] + r[2], r[1] + r[3]]]) : x.p, X = P.map(p => p[0]), Y = P.map(p => p[1]), m = x.k === 'ink' ? x.w / 2 : 0; return [Math.min(...X) - m, Math.min(...Y) - m, Math.max(...X) - Math.min(...X) + 2 * m, Math.max(...Y) - Math.min(...Y) + 2 * m]; };

// محرر الصفحة. ctx: {meta, svgs(): [svg]، redraw(p)، save()، close()}
export function editor(ctx) {
  const { meta } = ctx; let mode = 'hl', hc = S.hc || HL[0], ic = S.ic || INK[0], cur = null, sel = null, g = null; const undo = [], words = new Map(), A = p => (meta.ann ||= {})[p] || (meta.ann[p] = []);
  const bar = h('div', { class: 'rd-pen' }), snap = p => { undo.push([p, JSON.stringify(meta.ann?.[p] || [])]); if (undo.length > 60) undo.shift(); }, done = p => { if (!meta.ann[p]?.length) delete meta.ann[p]; ctx.redraw(p); frame(); ctx.save(); };
  const load = p => { if (!words.has(p)) words.set(p, Native ? call('pdfWords', meta.id, p).then(t => { const w = JSON.parse(t); words.set(p, w); return w; }) : Promise.resolve([])); return words.get(p); };
  const at = e => { for (const s of ctx.svgs()) { const r = s.getBoundingClientRect(); if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return { s, p: +s.dataset.p, x: +((e.clientX - r.left) / r.width * 1000).toFixed(1), y: +((e.clientY - r.top) / r.width * 1000).toFixed(1) }; } return null; };
  const near = (W, x, y) => { let b = -1, d = 26; W.forEach((w, i) => { const dx = Math.max(w[0] - x, 0, x - w[0] - w[2]), dy = Math.max(w[1] - y, 0, y - w[1] - w[3]), q = Math.hypot(dx, dy * 1.6); if (q < d) { d = q; b = i; } }); return b; };
  const hit = (q, all) => { const L = meta.ann?.[q.p] || []; for (let i = L.length - 1; i >= 0; i--) { const x = L[i]; if (!all && x.k !== 'txt' && x.k !== 'sig') continue; const pad = 14; if (x.k === 'ink') { if (x.p.some(p => Math.hypot(p[0] - q.x, p[1] - q.y) < pad + x.w / 2)) return i; continue; } if (x.k === 'hl') { if (x.r.some(r => q.x > r[0] - 4 && q.x < r[0] + r[2] + 4 && q.y > r[1] - 4 && q.y < r[1] + r[3] + 4)) return i; continue; } const b = boxOf(x, q.s, i); if (q.x > b[0] - pad && q.x < b[0] + b[2] + pad && q.y > b[1] - pad && q.y < b[1] + b[3] + pad) return i; } return -1; };
  function frame() { for (const s of ctx.svgs()) { s.querySelectorAll('.frame').forEach(x => x.remove()); if (sel && +s.dataset.p === sel.p && meta.ann?.[sel.p]?.[sel.i]) { const b = boxOf(meta.ann[sel.p][sel.i], s, sel.i), f = el('g', { class: 'frame' }); f.append(el('rect', { x: b[0] - 6, y: b[1] - 6, width: b[2] + 12, height: b[3] + 12, fill: 'none', stroke: '#7c4dff', 'stroke-width': 3, 'stroke-dasharray': '10 7' }), el('circle', { cx: b[0] + b[2] + 6, cy: b[1] + b[3] + 6, r: 15, fill: '#ffc857', stroke: '#1a1430', 'stroke-width': 3 })); s.append(f); } } paint(); }
  const live = x => { const s = ctx.svgs().find(v => +v.dataset.p === cur.p); draw(s, [...(meta.ann?.[cur.p] || []), x]); };
  const api = {
    bar, async down(e) {
      const q = at(e); if (!q) return; cur = q; g = null;
      if (mode === 'erase') { snap(q.p); g = { k: 'erase', n: 0 }; return api.move(e); }
      if (mode === 'move') { if (sel && sel.p === q.p && A(q.p)[sel.i]) { const b = boxOf(A(q.p)[sel.i], q.s, sel.i); if (Math.hypot(q.x - b[0] - b[2] - 6, q.y - b[1] - b[3] - 6) < 40) { snap(q.p); g = { k: 'size', o: { ...A(q.p)[sel.i] }, q }; return; } } const i = hit(q), was = sel && sel.p === q.p && sel.i === i; sel = i < 0 ? null : { p: q.p, i }; if (sel) g = { k: 'drag', o: { ...A(q.p)[i] }, q, was }; frame(); return; }
      if (mode === 'txt') { g = { k: 'tap', q }; return; }
      if (mode === 'ink') { g = { k: 'ink', x: { k: 'ink', c: ic, w: 5, p: [[q.x, q.y]] } }; return live(g.x); }
      if (mode === 'hl') { const W = Array.isArray(words.get(q.p)) ? words.get(q.p) : [], i = near(W, q.x, q.y); g = i >= 0 ? { k: 'hl', W, a: i, b: i } : { k: 'ink', x: { k: 'ink', m: 1, c: hc, w: 30, p: [[q.x, q.y]] } }; if (i >= 0) live({ k: 'hl', c: hc, r: lines([W[i]]) }); else load(q.p); }
    },
    move(e) {
      if (!g || !cur) return; const q = at(e); if (!q || q.p !== cur.p) return;
      if (g.k === 'ink') { const l = g.x.p[g.x.p.length - 1]; if (Math.hypot(q.x - l[0], q.y - l[1]) > 2) { g.x.p.push([q.x, q.y]); live(g.x); } }
      if (g.k === 'hl') { const i = near(g.W, q.x, q.y); if (i >= 0 && i !== g.b) { g.b = i; live({ k: 'hl', c: hc, r: lines(g.W.slice(Math.min(g.a, g.b), Math.max(g.a, g.b) + 1)) }); } }
      if (g.k === 'erase') { const i = hit(q, true); if (i >= 0) { A(q.p).splice(i, 1); g.n++; sel = null; ctx.redraw(q.p); } }
      if (g.k === 'drag') { const x = A(cur.p)[sel.i], dx = q.x - g.q.x, dy = q.y - g.q.y; if (!g.on) { if (Math.hypot(dx, dy) < 6) return; g.on = 1; snap(cur.p); } x.x = +(g.o.x + dx).toFixed(1); x.y = +(g.o.y + dy).toFixed(1); ctx.redraw(cur.p); frame(); }
      if (g.k === 'size') { const x = A(cur.p)[sel.i], w = Math.max(40, Math.min(1000, g.o.w + q.x - g.q.x)); if (x.k === 'sig') { x.h = g.o.h * w / g.o.w; } x.w = w; ctx.redraw(cur.p); frame(); }
    },
    up(ok = true) {
      const k = g; g = null; if (!k || !cur) return; const p = cur.p; if (!ok) { ctx.redraw(p); frame(); return; }
      if (k.k === 'ink') { snap(p); const o = k.x.p; if (k.x.m && o.length > 3 && Math.max(...o.map(q => q[1])) - Math.min(...o.map(q => q[1])) < 26) { const y = o.reduce((a, q) => a + q[1], 0) / o.length; k.x.p = [[Math.min(...o.map(q => q[0])), +y.toFixed(1)], [Math.max(...o.map(q => q[0])), +y.toFixed(1)]]; } A(p).push(k.x); done(p); }
      if (k.k === 'hl') { snap(p); const L = k.W.slice(Math.min(k.a, k.b), Math.max(k.a, k.b) + 1); A(p).push({ k: 'hl', c: hc, r: lines(L), t: L.map(w => w[4]).join(' ') }); done(p); }
      if (k.k === 'erase') { if (k.n) done(p); else undo.pop(); }
      if (k.k === 'drag') { if (k.on) done(p); else if (k.was && A(p)[sel.i].k === 'txt') write(p, sel.i); } if (k.k === 'size') done(p);
      if (k.k === 'tap') { const i = hit(k.q); if (i >= 0 && A(p)[i].k === 'txt') write(p, i); else write(p, -1, k.q); }
    },
    page() { sel = null; for (const s of ctx.svgs()) load(+s.dataset.p); frame(); }, stop() { sel = null; for (const s of ctx.svgs()) s.querySelectorAll('.frame').forEach(x => x.remove()); }, set: m => { mode = m; sel = null; frame(); },
  };
  function write(p, i, q) {
    const o = i >= 0 ? A(p)[i] : null, ta = h('textarea', { class: 'field area', rows: 4, 'aria-label': 'النص', value: o?.v || '', placeholder: 'اكتب النص الذي يظهر على الصفحة' });
    const close = sheet(o ? 'تعديل النص' : 'نص على الصفحة', ta, h('button', { class: 'btn primary wide2', type: 'button', onclick: () => { const v = ta.value.trim(); close(); if (!v && !o) return; snap(p); if (!v) A(p).splice(i, 1); else if (o) o.v = v; else { const s = 28, w = Math.round(Math.min(860, Math.max(120, Math.max(...v.split('\n').map(l => l.length)) * s * .62 + 16))); A(p).push({ k: 'txt', c: ic, s, w, v, x: +Math.max(10, Math.min(990 - w, q.x - w / 2)).toFixed(1), y: +(q.y - s * .7).toFixed(1) }); i = A(p).length - 1; } mode = 'move'; sel = v ? { p, i } : null; done(p); } }, 'تم')); setTimeout(() => ta.focus(), 60);
  }
  function sign() {
    const put1 = g2 => { const s = ctx.svgs()[0], p = +s.dataset.p, vb = s.viewBox.baseVal.height; snap(p); A(p).push({ k: 'sig', c: g2.c, st: g2.st, vw: g2.vw, x: 360, y: +(vb * .72).toFixed(1), w: 280, h: +(280 * g2.vh / g2.vw).toFixed(1) }); mode = 'move'; sel = { p, i: A(p).length - 1 }; done(p); };
    const L = S.sigs || [], pad = el('svg', { viewBox: '0 0 600 260', class: 'sigpad' }), st = []; let on = null, c = INK[1];
    const re = () => { pad.replaceChildren(el('path', { d: 'M40 205H560', stroke: '#b9bbb2', 'stroke-width': 2, 'stroke-dasharray': '6 6' })); for (const s of st) pad.append(el('path', { d: path(s), fill: 'none', stroke: c, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); }, pt = e => { const r = pad.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width * 600).toFixed(1), +((e.clientY - r.top) / r.height * 260).toFixed(1)]; };
    pad.addEventListener('pointerdown', e => { pad.setPointerCapture?.(e.pointerId); on = [pt(e)]; st.push(on); re(); }); pad.addEventListener('pointermove', e => { if (on) { on.push(pt(e)); re(); } }); pad.addEventListener('pointerup', () => { on = null; }); pad.addEventListener('pointercancel', () => { on = null; }); re();
    const use = () => { const P = st.flat(); if (P.length < 3) return toast('وقّع داخل المربع أولاً'); const x0 = Math.min(...P.map(q => q[0])) - 6, y0 = Math.min(...P.map(q => q[1])) - 6, s = { c, vw: +(Math.max(...P.map(q => q[0])) + 6 - x0).toFixed(1), vh: +(Math.max(...P.map(q => q[1])) + 6 - y0).toFixed(1), st: st.map(t => t.map(q => [+(q[0] - x0).toFixed(1), +(q[1] - y0).toFixed(1)])) }; setS({ sigs: [s, ...L].slice(0, 4) }); close(); put1(s); };
    const mini = s => { const v = el('svg', { viewBox: `0 0 ${s.vw} ${s.vh}`, class: 'sigmini' }), q = el('g', { fill: 'none', stroke: s.c, 'stroke-width': 5, 'stroke-linecap': 'round' }); for (const t of s.st) q.append(el('path', { d: path(t) })); v.append(q); return v; };
    const close = sheet('التوقيع', L.length > 0 && h('div', { class: 'sigs' }, L.map(s => h('div', { class: 'vrow' }, h('button', { type: 'button', 'aria-label': 'استخدام التوقيع المحفوظ', onclick: () => { close(); put1(s); } }, mini(s)), ib('trash', 'حذف التوقيع', () => { setS({ sigs: (S.sigs || []).filter(x => x !== s) }); close(); sign(); })))), pad, h('div', { class: 'dots' }, INK.slice(0, 3).map((x, i) => h('button', { type: 'button', 'aria-label': `لون ${i + 1}`, style: { background: x }, onclick: () => { c = x; re(); } }))), h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: use }, 'إضافة للصفحة'), h('button', { class: 'btn', type: 'button', onclick: () => { st.length = 0; re(); } }, 'مسح')), h('p', { class: 'hint' }, 'يُحفظ التوقيع على هذا الجهاز لتستخدمه مرة ثانية.'));
  }
  function paint() {
    const x = sel && meta.ann?.[sel.p]?.[sel.i], b = (m, i, t) => h('button', { type: 'button', class: mode === m ? 'on' : '', 'aria-pressed': String(mode === m), onclick: () => { if (m === 'sig') return sign(); mode = m; sel = null; frame(); } }, h('i', { html: icon(i) }), h('span', {}, t)), C = x && x.k !== 'hl' ? INK : mode === 'hl' ? HL : /ink|txt/.test(mode) ? INK : [], now = x ? x.c : mode === 'hl' ? hc : ic;
    bar.replaceChildren(h('div', { class: 'pencol' }, h('div', { class: 'penset' }, ...C.map((c, i) => h('button', { type: 'button', class: c === now ? 'on' : '', 'aria-label': `لون ${i + 1}`, style: { background: c }, onclick: () => { if (x) { snap(sel.p); x.c = c; done(sel.p); } else { mode === 'hl' ? setS({ hc: hc = c }) : setS({ ic: ic = c }); paint(); } } })), ...(x?.k === 'txt' ? [[4, 'A+', 'تكبير'], [-4, 'A−', 'تصغير']].map(([d, t, l]) => h('button', { type: 'button', class: 'ib tx', 'aria-label': l, onclick: () => { snap(sel.p); const o = x.s; x.s = Math.max(12, Math.min(120, x.s + d)); x.w = Math.min(980, x.w * x.s / o); done(sel.p); } }, t)) : []), ...(x ? [ib('trash', 'حذف العنصر', () => { snap(sel.p); A(sel.p).splice(sel.i, 1); const p = sel.p; sel = null; done(p); })] : []), !C.length && !x ? h('small', {}, mode === 'erase' ? 'مرر إصبعك على ما تريد مسحه' : 'اضغط على نص أو توقيع لتحريكه') : ''), ib('undo', 'تراجع', () => { const u = undo.pop(); if (!u) return toast('لا يوجد شيء'); (meta.ann ||= {})[u[0]] = JSON.parse(u[1]); sel = null; done(u[0]); }), h('button', { class: 'btn primary', type: 'button', onclick: () => ctx.close() }, 'تم')), h('div', { class: 'pentools' }, b('hl', 'mark', 'تظليل'), b('ink', 'pen', 'قلم'), b('txt', 'text', 'نص'), b('sig', 'sign', 'توقيع'), b('move', 'move', 'تحريك'), b('erase', 'erase', 'ممحاة')));
  }
  paint(); return api;
}
// نسخة جديدة من الملف وفيها كل الإضافات. ترجع بيانات الملف الجديد
export async function stamp(meta) { const id = uid(), n = await call('pdfStamp', meta.id, id, JSON.stringify(cleanAnn(meta.ann))); if (!(n > 0)) throw new Error(n === -2 ? 'الملف محمي بكلمة سر' : 'تعذّر تجهيز الملف'); return { id, type: 'pdf', name: meta.name + tr('x (معدّل)').slice(1), t: Date.now(), pv: '', pages: n, uri: 'local:' + id }; }
