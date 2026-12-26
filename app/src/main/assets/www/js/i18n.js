// لغة الواجهة. النصوص مكتوبة بالعربية في الكود، وتُترجم وقت العرض
import { EN } from './en.js';
let S = {}; try { S = JSON.parse(localStorage.getItem('settings') || '{}'); } catch { /* التخزين غير متاح */ }
let old = false; try { old = !!localStorage.getItem('seen'); } catch { /* التخزين غير متاح */ }
// من كان يستخدم التطبيق تبقى واجهته عربية. والتنصيب الجديد يتبع لغة الجهاز
export const lang = S.lang || (old || /^(ar|fa|ur|ku|ckb)/.test((window.Native?.lang?.() || navigator.language || 'ar').toLowerCase()) ? 'ar' : 'en');
export const en = lang === 'en', dir = en ? 'ltr' : 'rtl', locale = en ? 'en-GB' : 'ar-IQ-u-nu-latn';
document.documentElement.lang = lang; document.documentElement.dir = dir; window.Native?.setLang?.(lang);

const AR = /[\u0600-\u06ff]/, P = [];
if (en) for (const [k, v] of Object.entries(EN)) if (/\{\d\}|#\d|\*\d/.test(k)) { const ids = []; P.push([new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{(\d)\\\}|#(\d)|\\\*(\d)/g, (m, a, b, c) => { ids.push([a ?? b ?? c, c != null]); return b != null ? '([\\d.,٠-٩]+)' : '([\\s\\S]+?)'; }) + '$'), ids, v]); }
export function tr(s) {
  if (!en || typeof s !== 'string' || !AR.test(s)) return s;
  const t = s.trim(), a = s.slice(0, s.indexOf(t)), z = s.slice(a.length + t.length); if (EN[t]) return a + EN[t] + z;
  for (const [re, ids, v] of P) { const m = re.exec(t); if (m) return a + ids.reduce((o, [n, sub], i) => o.split(sub ? '*' + n : new RegExp('\\{' + n + '\\}|#' + n)).join(sub ? tr(m[i + 1]) : m[i + 1]), v).replace(/(^|\D)1 (\w+)\(s\)/, '$11 $2').replace('(s)', 's') + z; }
  if (t.includes('، ')) return a + t.split('، ').map(tr).join(', ') + z;
  return s;
}
// اسم كتبه المستخدم: يظهر كما هو حتى لو طابق كلمة من الواجهة
export const raw = s => new String(s ?? '');
