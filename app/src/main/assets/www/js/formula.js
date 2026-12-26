import { tr } from './i18n.js';
// محرك المعادلات
export const colName = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
export const colIdx = s => [...s].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const ref = (r, c) => colName(c) + (r + 1);
export const parseRef = s => { const m = /^\$?([A-Z]{1,3})\$?(\d+)$/.exec(s); return m && [m[2] - 1, colIdx(m[1])]; };
export const digits = s => s.replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/٫/g, '.').replace(/٬/g, ',').replace(/٪/g, '%');
class Err extends Error {}
const bad = m => { throw new Err(m); };
export function literal(raw) {
  const s = digits(String(raw).trim());
  if (/^[+-]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?(e[+-]?\d+)?$/i.test(s) && /\d/.test(s)) return parseFloat(s.replace(/,/g, ''));
  if (/^[+-]?\d+(\.\d+)?%$/.test(s)) return parseFloat(s) / 100;
  return raw;
}
const TOK = /\s*(?:("(?:[^"]|"")*")|(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|(\$?[A-Z]{1,3}\$?\d+)(?![A-Z0-9(])|([A-Z][A-Z0-9.]*)|(<>|<=|>=|[-+*\/^&=<>(),;:%]))/iy;
function lex(s) { const o = []; TOK.lastIndex = 0; let p = 0; s = s.trimEnd(); while (p < s.length) { TOK.lastIndex = p; const m = TOK.exec(s); if (!m) bad('#خطأ!'); p = TOK.lastIndex; o.push(m[1] ? ['s', m[1].slice(1, -1).replace(/""/g, '"')] : m[2] ? ['n', +m[2]] : m[3] ? ['r', m[3].toUpperCase()] : m[4] ? ['f', m[4].toUpperCase()] : ['o', m[5] === ';' ? ',' : m[5]]); } return o; }

export function evaluator(cells) {
  const memo = {}, busy = new Set();
  const cell = k => {
    if (k in memo) { if (memo[k] instanceof Err) throw memo[k]; return memo[k]; }
    const v = cells[k]?.v; if (v == null || v === '') return '';
    if (String(v)[0] !== '=') return memo[k] = literal(v);
    if (busy.has(k)) bad('#دائري!');
    busy.add(k);
    try { return memo[k] = calc(digits(String(v).slice(1)).replace(/؛/g, ',').replace(/،/g, ',')); }
    catch (e) { memo[k] = e instanceof Err ? e : new Err('#خطأ!'); throw memo[k]; }
    finally { busy.delete(k); }
  };
  const num = v => { if (Array.isArray(v)) v = v.flat()[0]; if (v === '' || v == null) return 0; if (typeof v === 'boolean') return +v; if (typeof v === 'number') return v; const n = literal(v); return typeof n === 'number' ? n : bad('#قيمة!'); };
  const one = v => Array.isArray(v) ? v.flat()[0] : v;
  const nums = a => a.flatMap(v => Array.isArray(v) ? v.flat().filter(x => typeof x === 'number') : [num(v)]);
  const crit = c => { c = one(c); const m = /^(<>|<=|>=|=|<|>)(.*)$/.exec(String(c)), op = m ? m[1] : '=', t = literal(m ? m[2] : c); return v => cmp(op, v, t); };
  const cmp = (op, a, b) => { if (typeof a !== typeof b) { if (a === '' && typeof b === 'number') a = 0; else if (b === '' && typeof a === 'number') b = 0; else return op === '<>'; } if (typeof a === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); } return { '=': a === b, '<>': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[op]; };
  const div = (a, b) => b ? a / b : bad('#قسمة/0!');
  const rnd = (x, d) => { const m = 10 ** d; return Math.sign(x) * Math.round(Math.abs(x) * m + 1e-9) / m; };
  const F = {
    SUM: a => nums(a).reduce((x, y) => x + y, 0), PRODUCT: a => nums(a).reduce((x, y) => x * y, 1),
    AVERAGE: a => { const n = nums(a); return div(n.reduce((x, y) => x + y, 0), n.length); },
    MIN: a => nums(a).reduce((x, y) => Math.min(x, y), Infinity), MAX: a => nums(a).reduce((x, y) => Math.max(x, y), -Infinity),
    COUNT: a => a.flat(2).filter(x => typeof x === 'number').length, COUNTA: a => a.flat(2).filter(x => x !== '').length,
    MEDIAN: a => { const n = nums(a).sort((x, y) => x - y), k = n.length; return k ? (n[(k - 1) >> 1] + n[k >> 1]) / 2 : bad('#قيمة!'); },
    ROUND: a => rnd(num(a[0]), num(a[1] ?? 0)), INT: a => Math.floor(num(a[0])), ABS: a => Math.abs(num(a[0])), SQRT: a => { const n = num(a[0]); return n < 0 ? bad('#قيمة!') : Math.sqrt(n); },
    POWER: a => num(a[0]) ** num(a[1]), MOD: a => { const y = num(a[1]), x = num(a[0]); return y ? x - y * Math.floor(x / y) : bad('#قسمة/0!'); },
    AND: a => a.flat(2).every(x => !!x), OR: a => a.flat(2).some(x => !!x), NOT: a => !one(a[0]), PI: () => Math.PI,
    COUNTIF: a => { const f = crit(a[1]); return [a[0]].flat(2).filter(f).length; },
    SUMIF: a => { const f = crit(a[1]), r = [a[0]].flat(2), s = a[2] ? [a[2]].flat(2) : r; return r.reduce((t, v, i) => f(v) && typeof s[i] === 'number' ? t + s[i] : t, 0); },
    VLOOKUP: a => { const k = one(a[0]), r = a[1].find(r => cmp('=', r[0], k)); return r ? r[num(a[2]) - 1] ?? bad('#مرجع!') : bad('#غير موجود'); },
    CONCAT: a => a.flat(2).join(''), CONCATENATE: a => a.flat(2).join(''), LEN: a => String(one(a[0])).length, UPPER: a => String(one(a[0])).toUpperCase(), LOWER: a => String(one(a[0])).toLowerCase(), TRIM: a => String(one(a[0])).trim(),
    TODAY: () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
  };
  function calc(src) {
    const t = lex(src); let i = 0;
    const is = o => t[i]?.[0] === 'o' && t[i][1] === o, eat = o => is(o) ? (i++, true) : false, need = o => eat(o) || bad('#خطأ!');
    // كل دالة تحليل ترجع دالة مؤجلة، حتى IF لا تحسب إلا الفرع المطلوب
    const bin = (next, ops) => () => { let l = next(); while (t[i]?.[0] === 'o' && ops[t[i][1]]) { const f = ops[t[i++][1]], a = l, b = next(); l = () => f(a, b); } return l; };
    const atom = () => {
      const k = t[i++]; if (!k) bad('#خطأ!');
      if (k[0] === 'n' || k[0] === 's') return () => k[1];
      if (k[0] === 'r') {
        const a = k[1].replace(/\$/g, '');
        if (eat(':')) { const e = t[i++]; if (e?.[0] !== 'r') bad('#مرجع!'); const [r1, c1] = parseRef(a), [r2, c2] = parseRef(e[1]); return () => { const o = []; for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) { const w = []; for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) w.push(cell(ref(r, c))); o.push(w); } return o; }; }
        return () => cell(a);
      }
      if (k[0] === 'f') {
        if (k[1] === 'TRUE' && !is('(')) return () => true; if (k[1] === 'FALSE' && !is('(')) return () => false;
        need('('); const a = []; if (!eat(')')) { do a.push(expr()); while (eat(',')); need(')'); }
        if (k[1] === 'IF') return () => one(a[0]()) ? a[1]() : a[2] ? a[2]() : false;
        if (k[1] === 'IFERROR') return () => { try { return a[0](); } catch { return a[1](); } };
        const f = F[k[1]]; if (!f) bad('#اسم؟'); return () => f(a.map(x => x()));
      }
      if (k[1] === '(') { const e = expr(); need(')'); return e; }
      bad('#خطأ!');
    };
    const post = () => { let a = atom(); while (eat('%')) { const b = a; a = () => num(b()) / 100; } return a; };
    const un = () => { if (eat('-')) { const a = un(); return () => -num(a()); } if (eat('+')) return un(); return post(); };
    const pow = bin(un, { '^': (a, b) => num(a()) ** num(b()) });
    const mul = bin(pow, { '*': (a, b) => num(a()) * num(b()), '/': (a, b) => div(num(a()), num(b())) });
    const add = bin(mul, { '+': (a, b) => num(a()) + num(b()), '-': (a, b) => num(a()) - num(b()) });
    const cat = bin(add, { '&': (a, b) => `${one(a())}${one(b())}` });
    const expr = bin(cat, Object.fromEntries(['=', '<>', '<', '>', '<=', '>='].map(o => [o, (a, b) => cmp(o, one(a()), one(b()))])));
    const e = expr(); if (i < t.length) bad('#خطأ!');
    const v = one(e()); if (typeof v === 'number' && !isFinite(v)) bad('#قيمة!'); return v === '' ? 0 : v;
  }
  return k => { try { return cell(k); } catch (e) { return e instanceof Err ? { error: e.message } : { error: '#خطأ!' }; } };
}
export function fmt(v, f) {
  if (v && v.error) return tr(v.error); if (typeof v === 'boolean') return tr(v ? 'صحيح' : 'خطأ'); if (typeof v !== 'number') return String(v ?? '');
  if (f === '%') return +(v * 100).toFixed(2) + '%';
  if (f === ',') return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (f === '.00') return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return String(+v.toPrecision(12));
}
// تحريك المراجع النسبية عند التعبئة
export const shift = (f, dr, dc) => f.replace(/("[^"]*")|(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\dA-Z(])/gi, (m, q, a, c, b, r) => { if (q) return m; const nc = a ? c : colIdx(c.toUpperCase()) + dc, nr = b ? +r : +r + dr; if (nr < 1 || nc < 0) return '#مرجع!'; return a + (a ? c : colName(nc)) + b + nr; });
