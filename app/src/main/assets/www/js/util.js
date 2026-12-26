// أدوات مشتركة: عناصر الواجهة، الأيقونات، النوافذ، التصدير
import { tr, raw } from './i18n.js';
export { tr, raw };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const Native = window.Native || null;

export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : /^(aria-label|title|placeholder|alt)$/.test(k) ? tr(v) : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(tr(c));
  return e;
}

const P = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  more: '<g fill="currentColor" stroke="none"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></g>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.500 10.500z"/>',
  auto: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17a8.500 8.500 0 0 0 0-17z" fill="currentColor"/>',
  files: '<path d="M4 6.500A1.500 1.500 0 0 1 5.500 5h4l2 2.500h7A1.500 1.500 0 0 1 20 9v8.500a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500z"/>',
  grid: '<rect x="4" y="4" width="7" height="9" rx="1.500"/><rect x="13" y="4" width="7" height="5" rx="1.500"/><rect x="4" y="15" width="7" height="5" rx="1.500"/><rect x="13" y="11" width="7" height="9" rx="1.500"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  doc: '<path d="M6 3.500h8l4 4v13H6z"/><path d="M9 11h6M9 14h6M9 17h4"/>',
  sheet: '<rect x="4" y="4.500" width="16" height="15" rx="1.500"/><path d="M4 9.500h16M4 14.500h16M10 4.500v15"/>',
  pdf: '<path d="M6 3.500h8l4 4v13H6z"/><path d="M14 3.500v4h4"/><path d="M9 17c2-3 3-5.500 3-7.500 0 3 1.500 5 3.500 5.500-2 0-4.500.7-6.500 2z"/>',
  open: '<path d="M12 15V4M8 8l4-4 4 4M5 14v5h14v-5"/>',
  star: '<path d="m12 4 2.500 5.200 5.700.7-4.200 3.900 1.100 5.600L12 16.700l-5.100 2.700L8 13.800 3.800 9.900l5.700-.7z"/>',
  trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7M10.500 10.500v6M13.500 10.500v6"/>',
  copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="1.500"/><path d="M15.500 8.500v-4h-11v11h4"/>',
  edit: '<path d="M5 19l1-4L16.500 4.500l3 3L9 18z"/>',
  share: '<circle cx="6" cy="12" r="2.200"/><circle cx="17.500" cy="6" r="2.200"/><circle cx="17.500" cy="18" r="2.200"/><path d="m8 11 7.500-4M8 13l7.500 4"/>',
  save: '<path d="M12 4v11M8 11l4 4 4-4M5 19.500h14"/>',
  print: '<path d="M7 9V4h10v5M7 17H4.500V9.500h15V17H17M7 14h10v6H7z"/>',
  book: '<path d="M12 6.500C10 5 7 4.500 3.500 5v13c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500v13"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11H9"/>',
  redo: '<path d="m16 5 4 4-4 4M20 9H10a5.500 5.500 0 0 0 0 11h5"/>',
  ul: '<path d="M4 7h11M4 12h11M4 17h11"/><g fill="currentColor" stroke="none"><circle cx="19" cy="7" r="1.500"/><circle cx="19" cy="12" r="1.500"/><circle cx="19" cy="17" r="1.500"/></g>',
  ol: '<path d="M4 7h10M4 12h10M4 17h10M18 5l1.500-.8V9M17.500 14.500c.3-1.200 2.800-1.200 2.800.3 0 1.200-2.800 2-2.800 3.700h3"/>',
  right: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
  center: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
  left: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
  just: '<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="1.500"/><circle cx="9" cy="10" r="1.500"/><path d="m5 17 4.500-4 3 2.500L16 12l4 4"/>',
  color: '<path d="m7 16 5-12 5 12M9 12h6"/><path d="M5 20.500h14" stroke-width="3"/>',
  mark: '<path d="m9 14 7-9.500 4 3L13 17H9zM9 14v3l-3 2h5"/><path d="M4 21.500h16"/>',
  dir: '<path d="M14 4v11M10 4v11M17 4h-7.500a3.500 3.500 0 0 0 0 7M18 19H6M8.500 16.500 6 19l2.500 2.500"/>',
  text: '<path d="M5 7V5h14v2M12 5v14M9.500 19h5"/>',
  filter: '<circle cx="9.500" cy="9.500" r="5"/><circle cx="14.500" cy="9.500" r="5"/><circle cx="12" cy="14.500" r="5"/>',
  page: '<path d="M5 4h14v9l-6 7H5z"/><path d="M19 13h-6v7"/>',
  mark2: '<path d="M7 4h10v16l-5-4-5 4z"/>',
  list: '<path d="M4 6h16M8 12h12M8 18h12"/>',
  restore: '<path d="M4 5v5h5M4.500 10A8 8 0 1 1 4 14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  sigma: '<path d="M17.500 7V4.500h-11l6 7.500-6 7.500h11V17"/>',
  range: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" /><rect x="8.500" y="8.500" width="7" height="7"/>',
  down: '<path d="M12 4v14M7 13l5 5 5-5"/>',
  sort: '<path d="M7 5v14M4 16l3 3 3-3M13 7h7M13 12h5M13 17h3"/>',
  info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5.500M12 7.500v.5"/>',
  slide: '<rect x="3.5" y="5" width="17" height="11.500" rx="1.500"/><path d="M12 16.500V20M8.500 20h7M7.500 9h6M7.500 12h9"/>',
  play: '<path d="M7 4.500v15l12.500-7.500z" fill="currentColor"/>',
  rect: '<rect x="4" y="6.500" width="16" height="11" rx="1.500" fill="currentColor"/>',
  front: '<rect x="9" y="4" width="11" height="11" rx="1.500" fill="currentColor"/><path d="M6.500 9H4.500v11h11v-2"/>',
  up: '<path d="M12 20V6M7 11l5-5 5 5"/>',
  lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
  merge: '<path d="M5 4v4c0 4 7 3 7 8v4M19 4v4c0 4-7 3-7 8M8.500 17l3.500 3.500 3.500-3.500"/>',
  cut: '<circle cx="7" cy="6.500" r="2.500"/><circle cx="7" cy="17.500" r="2.500"/><path d="M9 8l11 9M9 16l11-9"/>',
  voice: '<path d="M4 9.500v5h3.500l5 4v-13l-5 4zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14"/>',
  mag: '<path d="M5 4.500h10.500a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2zM17.500 7H19v13"/><path d="M8 8h6.500v5H8zM8 16h6.500"/>',
  view: '<rect x="4" y="5" width="7" height="14" rx="1"/><rect x="13" y="5" width="7" height="14" rx="1"/>',
  spark: '<path d="M11 4c.8 4.500 2.500 6.200 7 7-4.500.8-6.200 2.500-7 7-.8-4.500-2.500-6.200-7-7 4.500-.8 6.200-2.500 7-7zM18.500 15.500c.3 1.700 1 2.400 2.700 2.700-1.700.3-2.400 1-2.700 2.700-.3-1.700-1-2.400-2.700-2.700 1.700-.3 2.400-1 2.700-2.700z"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.500"/>',
  next: '<path d="M6 5.500v13l9-6.500z" fill="currentColor"/><path d="M18 5.500v13" stroke-width="2.500"/>',
  prev: '<path d="M18 5.500v13L9 12z" fill="currentColor"/><path d="M6 5.500v13" stroke-width="2.500"/>',
  chart: '<path d="M4 4v16h16"/><path d="M8.500 16v-5M12.500 16V7M16.500 16v-3" stroke-width="2.600"/>',
  pen: '<path d="M4 20c2-5 4-6 6-4s3 3 5 0 3-3 5-2"/><path d="m13 10 5.500-5.500 2 2L15 12l-2.500.500z"/>',
  sign: '<path d="M3 16c3-9 6-11 6.500-8S6 17 8 17s3-4 4.500-4 0 4 2 4 3-2 6.500-2"/><path d="M4 20.500h16"/>',
  erase: '<path d="m8 19-4-4 9.500-9.500 6 6L12 19zM9 10l6 6M8 19h12"/>',
  move: '<path d="M12 3v18M3 12h18M12 3 9.500 5.500M12 3l2.500 2.500M12 21l-2.500-2.500M12 21l2.500-2.500M3 12l2.500-2.500M3 12l2.500 2.500M21 12l-2.500-2.500M21 12l-2.500 2.500"/>',
  globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>',
  clean: '<path d="M6 5h12M12 5l-2 9M5 20 19 9"/>',
};
export const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
export const ib = (n, label, onclick, cls = '') =>
  h('button', { class: 'ib ' + cls, 'aria-label': label, title: label, 'data-i': n, type: 'button', onclick, html: icon(n) });

let toastT;
export function toast(msg, action, fn) {
  $('.toast')?.remove(); clearTimeout(toastT);
  const t = h('div', { class: 'toast', role: 'status' }, h('span', {}, msg),
    action && h('button', { type: 'button', onclick: () => { t.remove(); fn(); } }, action));
  document.body.append(t);
  toastT = setTimeout(() => t.remove(), action ? 5000 : 2600);
}

// طبقات مفتوحة، حتى يغلقها زر الرجوع بالترتيب
export const layers = [];
export function sheet(title, ...body) {
  $('.toast')?.remove();
  const close = () => { const i = layers.indexOf(close); if (i < 0) return; layers.splice(i, 1); wrap.remove(); close.onclose?.(); };
  const wrap = h('div', { class: 'scrim', onclick: e => e.target === wrap && close() },
    h('section', { class: 'sheet', role: 'dialog', 'aria-label': title },
      h('header', {}, h('h2', {}, title), ib('x', 'إغلاق', () => close())),
      h('div', { class: 'sheet-body' }, ...body)));
  document.body.append(wrap); layers.push(close);
  close.el = wrap;
  return close;
}
export function menu(title, items) {
  const close = sheet(title, h('div', { class: 'menu' }, items.filter(Boolean).map(([ic, label, fn, cls]) =>
    h('button', { type: 'button', class: cls || '', onclick: () => { close(); fn(); } }, h('i', { html: icon(ic) }), label))));
  return close;
}
export function ask(title, value = '', ok = 'حفظ') {
  return new Promise(res => {
    let out = null;
    const inp = h('input', { class: 'field', value, 'aria-label': title, enterkeyhint: 'done' });
    const form = h('form', { class: 'ask', onsubmit: e => { e.preventDefault(); out = inp.value.trim() || null; close(); } },
      inp, h('button', { class: 'btn primary', type: 'submit' }, ok));
    const close = sheet(title, form);
    close.onclose = () => res(out);
    inp.focus(); inp.select();
  });
}
export function confirmBox(title, text, ok) {
  return new Promise(res => {
    let out = false;
    const close = sheet(title, h('p', {}, text), h('div', { class: 'row' },
      h('button', { class: 'btn danger', type: 'button', onclick: () => { out = true; close(); } }, ok),
      h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'إلغاء')));
    close.onclose = () => res(out);
  });
}

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const debounce = (fn, ms) => { let t; const f = (...a) => { clearTimeout(t); t = setTimeout(() => { t = 0; fn(...a); }, ms); }; f.cancel = () => clearTimeout(t); return f; };

export function b64(bytes) {
  let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return btoa(s);
}
export const safeName = s => (s || tr('ملف')).replace(/[\\/:*?"<>|\n\r]+/g, ' ').trim().slice(0, 80) || tr('ملف');
export function exportFile(name, mime, data, share) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  if (Native) return share ? Native.shareFile(name, mime, b64(bytes)) : Native.saveFile(name, mime, b64(bytes));
  const a = h('a', { href: URL.createObjectURL(new Blob([bytes], { type: mime })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function printHtml(title, dir, body, wide) {
  const html = `<!doctype html><html dir="${dir}" lang="ar"><meta charset="utf-8"><title>${esc(title)}</title><style>
@page{size:A4;margin:18mm}body{font:12pt/1.75 sans-serif;color:#111;margin:0;overflow-wrap:anywhere}
h1{font-size:22pt;line-height:1.35}h2{font-size:16pt}h3{font-size:13pt}h1,h2,h3{margin:.8em 0 .3em;break-after:avoid}p{margin:0 0 .6em}
table{border-collapse:collapse;width:100%;margin:.6em 0}td,th{border:1px solid #999;padding:4px 7px;vertical-align:top}tr{break-inside:avoid}
img{max-width:100%;height:auto}blockquote{margin:.6em 0;padding-inline-start:1em;border-inline-start:3px solid #999}</style><body>${body}</body></html>`;
  if (Native) return Native.printHtml(safeName(title), html, !!wide);
  const f = h('iframe', { style: 'position:fixed;width:0;height:0;border:0', srcdoc: html });
  f.onload = () => { f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
  document.body.append(f);
}

// تنظيف أي HTML يأتي من خارج التطبيق (لصق، ملف وورد، نسخة احتياطية)
const OK = new Set('P,DIV,BR,SPAN,B,STRONG,I,EM,U,S,STRIKE,DEL,H1,H2,H3,UL,OL,LI,TABLE,TBODY,THEAD,TR,TD,TH,IMG,BLOCKQUOTE,HR,A,FONT,SUB,SUP'.split(','));
const STY = /^(color|background-color|text-align|font-size|font-weight|font-style|text-decoration(-line)?|width|direction)$/;
export function clean(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  const walk = n => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 8) { c.remove(); continue; }
      if (c.nodeType !== 1) continue;
      if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|MATH|TEMPLATE|META|LINK|TITLE|NOSCRIPT)$/i.test(c.tagName)) { c.remove(); continue; }
      walk(c);
      if (!OK.has(c.tagName)) { c.replaceWith(...c.childNodes); continue; }
      const style = [...c.style].filter(p => STY.test(p)).map(p => `${p}:${c.style.getPropertyValue(p)}`).filter(s => !/url\(/i.test(s)).join(';');
      for (const a of [...c.attributes]) {
        const n2 = a.name.toLowerCase();
        const keep = (n2 === 'src' && c.tagName === 'IMG' && /^data:image\/(png|jpe?g|gif|webp);/i.test(a.value)) ||
          (n2 === 'href' && /^(https?:|mailto:|tel:)/i.test(a.value)) || (n2 === 'dir' && /^(rtl|ltr|auto)$/.test(a.value)) ||
          ((n2 === 'colspan' || n2 === 'rowspan') && /^\d+$/.test(a.value)) || (n2 === 'color' && c.tagName === 'FONT');
        if (!keep) c.removeAttribute(a.name);
      }
      if (style) c.setAttribute('style', style);
      if (c.tagName === 'IMG' && !c.getAttribute('src')) c.remove();
    }
  };
  walk(d.body);
  return d.body.innerHTML;
}
