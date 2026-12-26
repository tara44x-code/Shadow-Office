// اطلب من كلود: يكتب المستخدم طلبه، ينتقل إلى تطبيق كلود باشتراكه، ثم يرجع الجواب بالنسخ ويتحول إلى ملف
import { tr, raw, en } from './i18n.js';
import { robot } from './art.js';
import { h, ib, icon, sheet, toast, esc, clean, layers, Native } from './util.js';
import { settings as S, setS, getBody, put } from './db.js';
import { LAYOUTS, THEMES, newDeck } from './slides.js';
import { fromCsv } from './xlsx.js';

const TAG = 'SHADOW-OFFICE', MINE = 'طلب من تطبيق Shadow Office', KN = { doc: 'مستند', sheet: 'جدول', slide: 'عرض' };
const FORMAT = {
  doc: `بعد السطر الأول اكتب المستند بصيغة Markdown: عناوين #، و**عريض**، و*مائل*، وقوائم، وجداول |، واقتباس >.`,
  sheet: `بعد السطر الأول اكتب الجدول بصيغة CSV: الصف الأول عناوين الأعمدة، والفاصلة بين الخلايا، والأرقام بلا فواصل آلاف وبلا عملة. استخدم معادلات إكسل بالإنجليزية تبدأ بـ = للمجاميع والحسابات، مثل =SUM(B2:B9)، وضع أي خلية فيها فاصلة بين علامتي تنصيص. الدوال المتاحة: SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, MEDIAN, IF, IFERROR, ROUND, INT, ABS, MOD, AND, OR, NOT, COUNTIF, SUMIF, VLOOKUP, CONCAT, TODAY.`,
  slide: `بعد السطر الأول اكتب سطر theme: واحداً من (${THEMES.map(t => t.id).join(', ')})، ثم الشرائح يفصل بينها سطر فيه --- فقط. الشريحة الأولى: # عنوان العرض ثم سطر فرعي. باقي الشرائح: ## عنوان ثم نقاط قصيرة تبدأ بـ - (ست نقاط كحد أقصى). للمقارنة ضع |||  في سطر وحده بين العمودين. للاقتباس استخدم > ثم سطر اسم القائل. لا تضع صوراً ولا جداول.`,
};
const MINE_EN = 'Request from the Shadow Office app', FORMAT_EN = {
  doc: `After the first line, write the document in Markdown: # headings, **bold**, *italic*, lists, | tables and > quotes.`,
  sheet: `After the first line, write the sheet as CSV: the first row holds the column headers, commas between cells, numbers without thousands separators or currency. Use Excel formulas starting with = for totals and calculations, such as =SUM(B2:B9), and put any cell that contains a comma in double quotes. Available functions: SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, MEDIAN, IF, IFERROR, ROUND, INT, ABS, MOD, AND, OR, NOT, COUNTIF, SUMIF, VLOOKUP, CONCAT, TODAY.`,
  slide: `After the first line, write a theme: line with one of (${THEMES.map(t => t.id).join(', ')}), then the slides, separated by a line with only ---. First slide: # presentation title, then a subtitle line. Other slides: ## title, then short points starting with - (six at most). For a comparison put ||| on its own line between the two columns. For a quote use >, then a line with who said it. No images or tables.`,
};
export function prompt(kind, want, src) {
  if (en) return `${MINE_EN}

What I want: ${want.trim()}

Write the answer as text in this chat, and do not create a file or an artifact. Put the whole answer inside one text code block (\`\`\`) with nothing before or after it. The first line inside it must be exactly:
#${TAG} ${kind} | short title for the file
${FORMAT_EN[kind]}
If there is information you do not know, leave [ ] in its place and do not make it up.${src ? `\n\nThis is the content of my current file “${src.name}”. Return the whole file after the changes:\n<<<\n${src.text}\n>>>` : ''}`;
  return `${MINE}

المطلوب: ${want.trim()}

اكتب الجواب كنص في هذه المحادثة، ولا تنشئ ملفاً أو artifact. ضع الجواب كله داخل كتلة نص واحدة (\`\`\`)، ولا تكتب شيئاً قبلها أو بعدها. السطر الأول داخلها يكون بالضبط:
#${TAG} ${kind} | عنوان قصير للملف
${FORMAT[kind]}
إذا كانت هناك معلومة لا تعرفها فاترك مكانها [ ] ولا تخترعها.${src ? `\n\nهذا محتوى ملفي الحالي «${src.name}». أعد الملف كاملاً بعد التعديل:\n<<<\n${src.text}\n>>>` : ''}`;
}

// ---- قراءة الجواب ----
const inl = s => esc(s).replace(/`([^`]+)`/g, '$1').replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>').replace(/\*\*(.+?)\*\*|__(.+?)__/g, (m, a, b) => `<b>${a || b}</b>`).replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?!\w)/g, '$1<i>$2</i>').replace(/~~(.+?)~~/g, '<s>$1</s>').replace(/==(.+?)==/g, '<span style="background-color:#fff176">$1</span>').replace(/&lt;u&gt;(.+?)&lt;\/u&gt;/g, '<u>$1</u>').replace(/&lt;br\s*\/?&gt;/g, '<br>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
export function mdToHtml(md) {
  const L = md.replace(/\r/g, '').split('\n'); let o = '', i = 0, m; const cells = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
  const list = ind => { const t = /^\s*\d+[.)]\s/.test(L[i]) ? 'ol' : 'ul'; let r = `<${t}>`; while (i < L.length && (m = /^(\s*)(?:[-*+•]|\d+[.)])\s+(.*)$/.exec(L[i]))) { const n = m[1].replace(/\t/g, '    ').length; if (n < ind || (n <= ind + 1 && (/^\s*\d/.test(L[i]) ? 'ol' : 'ul') !== t)) break; if (n > ind + 1 && !r.endsWith(`<${t}>`)) { r = r.replace(/<\/li>$/, '') + list(n) + '</li>'; continue; } i++; r += `<li>${inl(m[2].replace(/^\[( |x)\]\s/i, (a, c) => c === ' ' ? '☐ ' : '☑ '))}</li>`; while (i + 1 < L.length && !L[i].trim() && /^\s*(?:[-*+•]|\d+[.)])\s/.test(L[i + 1])) i++; } return r + `</${t}>`; };
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) i++;
    else if ((m = /^\s*(#{1,6})\s+(.*?)\s*#*$/.exec(l))) { const n = Math.min(3, m[1].length); o += `<h${n}>${inl(m[2])}</h${n}>`; i++; }
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { o += '<hr>'; i++; }
    else if (/^\s*>/.test(l)) { const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(inl(L[i++].replace(/^\s*>\s?/, ''))); o += `<blockquote>${q.join('<br>')}</blockquote>`; }
    else if (/\|/.test(l) && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(L[i + 1] || '')) { const hd = cells(l); i += 2; o += `<table><tbody><tr>${hd.map(c => `<td style="background-color:#fff6b0"><b>${inl(c)}</b></td>`).join('')}</tr>`; while (i < L.length && /\|/.test(L[i]) && L[i].trim()) { const c = cells(L[i++]); o += `<tr>${hd.map((_, k) => `<td>${inl(c[k] || '') || '<br>'}</td>`).join('')}</tr>`; } o += '</tbody></table>'; }
    else if (/^\s*(?:[-*+•]|\d+[.)])\s+/.test(l)) o += list(/^\s*/.exec(l)[0].replace(/\t/g, '    ').length);
    else { const p = []; while (i < L.length && L[i].trim() && !/^\s*(#{1,6}\s|>|(?:[-*+•]|\d+[.)])\s+)/.test(L[i]) && !(p.length && /\|/.test(L[i]))) p.push(inl(L[i++].trim())); if (!p.length) p.push(inl(L[i++])); o += `<p>${p.join('<br>')}</p>`; }
  }
  return clean(o);
}
const fit = (n, w, hh, chars) => { for (const s of [32, 28, 26, 24, 22, 20, 18, 16]) { const per = Math.max(8, w / (s * .52)); if (chars.reduce((a, c) => a + Math.max(1, Math.ceil(c / per)), 0) * s * 1.42 <= hh) return s; } return 14; };
export function mdToDeck(md) {
  const th = /^\s*theme:\s*(\w+)/im.exec(md), d = { theme: THEMES.some(t => t.id === th?.[1]) ? th[1] : 'navy', fx: 'slide', slides: [] }, plain = s => s.replace(/\*\*|__|`|~~|==/g, '').replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '').trim(), ltr = t => !/[\u0600-\u06ff]/.test(t) && /[a-z]/i.test(t);
  for (const part of md.replace(/^\s*theme:.*$/im, '').split(/^\s*-{3,}\s*$/m)) {
    const L = part.split('\n').map(x => x.trim()).filter(Boolean); if (!L.length) continue; const hd = L.find(x => /^#{1,6}\s/.test(x)), title = hd ? plain(hd.replace(/^#+\s*/, '')) : '', rest = L.filter(x => x !== hd), first = !d.slides.length;
    let els; if (rest.length && rest.every((x, i) => x.startsWith('>') || i === rest.length - 1) && rest[0].startsWith('>')) { els = LAYOUTS[3][1](); els[1].v = rest.filter(x => x.startsWith('>')).map(x => plain(x.replace(/^>\s*/, ''))).join('\n'); els[1].s = fit(1, 740, 170, [els[1].v.length]); els[2].v = rest.filter(x => !x.startsWith('>')).map(plain).join(' '); }
    else if (first || (/^#\s/.test(hd || '') && rest.length < 2)) { els = LAYOUTS[0][1](); els[1].v = title || plain(rest.shift() || ''); els[1].s = els[1].v.length > 34 ? 42 : els[1].v.length > 22 ? 50 : 60; els[2].v = rest.map(plain).join('\n'); }
    else { const k = rest.findIndex(x => /^\|{2,}$/.test(x)), body = a => a.map(plain); if (k >= 0) { els = LAYOUTS[2][1](); els[0].v = title; const a = body(rest.slice(0, k)), b = body(rest.slice(k + 1)); els[1].v = a.join('\n'); els[2].v = b.join('\n'); els[1].s = els[2].s = Math.min(fit(1, 370, 340, a.map(x => x.length)), fit(1, 370, 340, b.map(x => x.length))); } else { els = LAYOUTS[1][1](); els[0].v = title; const a = body(rest); els[2].v = a.join('\n'); els[2].s = fit(1, 800, 330, a.map(x => x.length)); if (a.length === 1 && a[0].length > 60) els[2].ul = 0; } if (els[0].v.length > 38) els[0].s = 32; }
    for (const e of els) if (e.k === 't') { if (ltr(e.v)) e.dir = 'ltr'; else delete e.dir; } d.slides.push({ els: els.filter(e => e.k !== 't' || e.v) });
  }
  return d.slides.length ? d : newDeck();
}
export function csvToSheet(t) {
  const s = fromCsv(t.trim() + '\n'), W = {}; let cols = 0; for (const [k, c] of Object.entries(s.cells)) { c.v = c.v.trim(); const [, a, r] = /^([A-Z]+)(\d+)$/.exec(k), i = [...a].reduce((x, y) => x * 26 + y.charCodeAt(0) - 64, 0) - 1; cols = Math.max(cols, i); W[i] = Math.max(W[i] || 0, c.v[0] === '=' ? 8 : c.v.length); if (r === '1') { c.b = 1; c.bg = '#fff6b0'; } else if (c.v[0] === '=' || /^-?(\d{4,}|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(c.v) && !/^(19|20)\d\d$/.test(c.v)) c.f = ','; if (c.v[0] === '=' && /^=(SUM|AVERAGE)\(/i.test(c.v) && r !== '1') c.b = 1; }
  for (const i in W) s.w[i] = Math.max(80, Math.min(280, W[i] * 9 + 26)); return s;
}
// يرجع {kind, name, body} أو null إذا لم يكن النص جواباً لنا
export function parseAnswer(text) {
  if (!text || text.includes(MINE) || text.includes(MINE_EN)) return null; const m = new RegExp(`#?\\s*${TAG}\\s+(doc|sheet|slide)\\s*(?:\\|\\s*(.*))?$`, 'mi').exec(text); if (!m) return null;
  let b = text.slice(m.index + m[0].length).replace(/^\s*\n/, ''); const f = b.search(/^\s*```\s*$/m); if (f >= 0) b = b.slice(0, f); b = b.replace(/^\s*#\s*END\s*$/m, '').trim(); if (!b) return null; const kind = m[1].toLowerCase(), name = (m[2] || '').replace(/[`*#]/g, '').trim().slice(0, 80) || tr(KN[kind]) + tr('x من كلود').slice(1);
  return { kind, name, body: build(kind, b) };
}
const dirOf = t => (t.match(/[\u0600-\u06ff]/g) || []).length * 2 >= (t.match(/[a-z]/gi) || []).length ? 'rtl' : 'ltr';
export const build = (kind, b) => kind === 'doc' ? { html: mdToHtml(b), dir: dirOf(b) } : kind === 'sheet' ? csvToSheet(b) : mdToDeck(b);

// ---- الملف الحالي إلى نص ----
export function htmlToMd(html) {
  const d = new DOMParser().parseFromString(html, 'text/html').body, t = n => [...n.childNodes].map(c => { if (c.nodeType === 3) return c.data.replace(/\s+/g, ' '); if (c.nodeType !== 1) return ''; const x = t(c), g = c.tagName; return g === 'BR' ? '\n' : !x.trim() ? x : /^(B|STRONG)$/.test(g) || +c.style.fontWeight >= 600 || c.style.fontWeight === 'bold' ? `**${x.trim()}**` : /^(I|EM)$/.test(g) ? `*${x.trim()}*` : x; }).join('');
  const w = (n, ind = '') => [...n.childNodes].map(c => { if (c.nodeType === 3) return c.data.trim(); if (c.nodeType !== 1) return ''; const g = c.tagName; if (/^H[1-3]$/.test(g)) return '#'.repeat(+g[1]) + ' ' + t(c).trim(); if (g === 'UL' || g === 'OL') return [...c.children].map((l, i) => { const s = [...l.children].find(x => /^[UO]L$/.test(x.tagName)); const k = l.cloneNode(true); k.querySelectorAll('ul,ol').forEach(x => x.remove()); return `${ind}${g === 'OL' ? i + 1 + '.' : '-'} ${t(k).trim()}${s ? '\n' + w({ childNodes: [s] }, ind + '  ') : ''}`; }).join('\n'); if (g === 'TABLE') { const R = [...c.rows].map((r, q) => '| ' + [...r.cells].map(x => (q ? t(x) : x.textContent).trim().replace(/\n/g, ' ').replace(/\|/g, '\\|')).join(' | ') + ' |'); if (R.length) R.splice(1, 0, '|' + ' --- |'.repeat(c.rows[0].cells.length)); return R.join('\n'); } if (g === 'BLOCKQUOTE') return '> ' + t(c).trim().replace(/\n/g, '\n> '); if (g === 'HR') return '---'; if (g === 'DIV' && c.querySelector('p,h1,h2,h3,ul,ol,table')) return w(c); return t(c).trim(); }).filter(Boolean).join(ind ? '\n' : '\n\n');
  return w(d);
}
export async function fileText(m) {
  const b = await getBody(m.id); if (m.type === 'doc') return htmlToMd(b.html);
  if (m.type === 'sheet') { const { used } = await import('./xlsx.js'), { ref } = await import('./formula.js'), [R, C] = used(b), o = []; for (let r = 0; r < R; r++) o.push([...Array(C)].map((_, c) => { const v = String(b.cells[ref(r, c)]?.v ?? ''); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(',')); return o.join('\n'); }
  return `theme: ${b.theme}\n` + b.slides.map((s, i) => s.els.filter(e => e.k === 't').map((e, k) => k === 0 ? (i ? '## ' : '# ') + e.v.replace(/\n/g, ' ') : e.ul ? e.v.split('\n').map(x => '- ' + x).join('\n') : e.v).join('\n')).join('\n---\n');
}

// ---- الواجهة ----
let nav, create, refresh = () => {}; export const bindAsk = o => { if (o.nav) nav = o.nav; if (o.create) create = o.create; if (o.refresh) refresh = o.refresh; };
const send = p => {
  setS({ ask: { ...p, t: Date.now(), seen: S.ask?.seen }, asks: [{ kind: p.kind, want: p.want }, ...(S.asks || []).filter(x => x.want !== p.want)].slice(0, 25) });
  if (!Native) { navigator.clipboard?.writeText(p.text).catch(() => {}); toast('نُسخ الطلب. الصقه في كلود ثم انسخ الجواب'); return refresh(); }
  const r = Native.askClaude(p.text); if (r === 'copy' || r === 'web') setTimeout(() => toast('نُسخ الطلب. الصقه في كلود واضغط إرسال'), 300); if (r === 'none') toast('ثبّت تطبيق كلود أولاً. الطلب منسوخ'); refresh();
};
export function askUi(file) {
  let kind = file ? file.type : 'doc'; const ta = h('textarea', { class: 'field area', rows: 5, 'aria-label': 'طلبك', placeholder: file ? 'اكتب ماذا يفعل كلود بهذا الملف' : 'اكتب ماذا تريد بالتفصيل' }), kinds = h('div', { class: 'chips wrap' }), hist = h('div', {});
  const draw = () => { kinds.replaceChildren(...Object.entries(KN).map(([k, t]) => h('button', { type: 'button', class: 'chip' + (k === kind ? ' on' : ''), onclick: () => { kind = k; draw(); } }, t))); };
  const past = () => { const L = file ? [] : S.asks || []; hist.replaceChildren(...(L.length ? [h('h3', {}, 'طلباتك السابقة'), h('div', { class: 'toc' }, L.map(x => h('div', { class: 'vrow' }, h('button', { type: 'button', onclick: () => { ta.value = x.want; kind = x.kind; draw(); ta.focus(); } }, h('span', { class: 'clip2' }, raw(x.want)), h('small', {}, KN[x.kind])), ib('x', 'حذف من السجل', () => { setS({ asks: S.asks.filter(y => y !== x) }); past(); }))))] : [])); };
  const go = async () => { const want = ta.value.trim(); if (!want) return ta.focus(); let src; if (file) { const text = await fileText(file); if (text.length > 120000) return toast('الملف أطول من أن يُرسل كنص. قسّمه أولاً'); src = { name: file.name, text }; } close(); send({ kind, want, text: prompt(kind, want, src), from: file?.name }); };
  const close = sheet(file ? 'اطلب من كلود: ' + file.name : 'اطلب من كلود', !file && kinds, ta, h('button', { class: 'btn primary wide2', type: 'button', onclick: go }, 'إرسال إلى كلود'), h('p', { class: 'hint' }, file ? 'يُرسل نص الملف مع طلبك إلى تطبيق كلود، والنتيجة ترجع كملف جديد ويبقى ملفك كما هو.' : 'يفتح تطبيق كلود وطلبك جاهز. اضغط إرسال، ثم نسخ الجواب، ثم ارجع إلى هنا.'), hist);
  if (!file) { draw(); past(); } setTimeout(() => ta.focus(), 60);
}
export function askCard() {
  const p = S.ask; if (!p || Date.now() - p.t > 864e5) return h('button', { type: 'button', class: 'askbar', onclick: () => askUi() }, h('i', { html: icon('spark') }), h('span', {}, h('b', {}, 'اطلب من كلود'), h('small', {}, 'اكتب ما تريد، ويرجع لك ملفاً جاهزاً')), h('i', { class: 'robot', html: robot() }));
  return h('section', { class: 'askwait' }, h('b', {}, 'بانتظار جواب كلود'), h('p', { class: 'clip2' }, raw(p.want)), h('p', { class: 'hint' }, 'انسخ الجواب من كلود وارجع إلى هنا.'), h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => take(true) }, 'لصق الجواب'), h('button', { class: 'btn', type: 'button', onclick: () => { Native ? Native.copy(p.text) : navigator.clipboard?.writeText(p.text); toast('نُسخ الطلب'); } }, 'نسخ الطلب'), h('button', { class: 'btn', type: 'button', onclick: () => { setS({ ask: null }); refresh(); } }, 'إلغاء')));
}
const mark = t => t.length + ':' + [...t.slice(0, 400), ...t.slice(-400)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
export async function open(a) { const from = S.ask?.from, m = await create(a.kind, from ? from + tr('x (كلود)').slice(1) : a.name, a.body); setS({ ask: null }); await nav.go(m.type, m.id); toast('راجع المعلومات والأرقام قبل استخدامها'); return m; }
export async function take(byHand) {
  const p = S.ask; if (!p && !byHand) return; let t = ''; try { t = Native ? Native.clip() : await navigator.clipboard.readText(); } catch { /* رُفض الإذن */ }
  const a = parseAnswer(t);
  if (byHand) { if (a) return open(a); if (!t.trim() || t.includes(MINE) || t.includes(MINE_EN)) return toast('انسخ جواب كلود أولاً، ثم ارجع واضغط لصق'); return open({ kind: p?.kind || 'doc', name: (p?.want || tr('من كلود')).slice(0, 50), body: build(p?.kind || 'doc', t.replace(/^\s*```\w*\s*$/gm, '')) }); }
  if (!a) return; const k = mark(t); if (S.askSeen === k || layers.length) return; setS({ askSeen: k });
  const close = sheet('الجواب جاهز', h('p', {}, h('b', {}, raw(a.name))), h('p', { class: 'hint' }, tr(KN[a.kind]) + tr('x من كلود').slice(1)), h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => { close(); open(a); } }, 'فتح الملف'), h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'لاحقاً')));
}
