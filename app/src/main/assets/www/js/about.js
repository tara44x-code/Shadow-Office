// صفحة المطور والتحديث والقفل
import { h, icon, sheet, toast, confirmBox, layers, Native } from './util.js';
import { settings as S, setS } from './db.js';
import { call } from './native.js';
export const REPO = 'https://github.com/tara44x-code/Shadow-Office';
export const version = () => Native ? Native.version() : 'تجريبية';

export function developer() {
  const snow = h('div', { class: 'snow', 'aria-hidden': 'true' }, [...Array(26)].map((_, i) => h('i', { style: { left: (i * 37 % 100) + '%', animationDuration: 6 + i * 7 % 8 + 's', animationDelay: -(i * 1.7 % 12) + 's', width: 3 + i % 4 * 1.6 + 'px', opacity: .5 + i % 5 / 10 } })));
  const name = [...'مهند سات لنك'.split(' ')].map((w, i) => h('span', { style: { animationDelay: i * .18 + 's' } }, w));
  const root = h('main', { class: 'dev', role: 'dialog', 'aria-label': 'المطور' }, h('div', { class: 'dev-img' }), snow, h('button', { class: 'ib dev-x', type: 'button', 'aria-label': 'إغلاق', html: icon('x'), onclick: () => close() }),
    h('div', { class: 'dev-in' }, h('small', {}, 'تطوير'), h('h1', { class: 'shine', dir: 'rtl' }, name), h('a', { class: 'btn primary', href: REPO, target: '_self' }, h('i', { html: icon('code') }), 'المشروع على GitHub')));
  const close = () => { const i = layers.indexOf(close); if (i < 0) return; layers.splice(i, 1); root.remove(); }; document.body.append(root); layers.push(close);
}

// ---- التحديث ----
export async function checkUpdate(quiet) {
  if (!Native) return quiet || toast('التحديث يعمل داخل تطبيق الأندرويد فقط');
  const r = JSON.parse(await call('updateCheck')); setS({ checked: Date.now() });
  if (r.error) return quiet ? null : toast(r.error); if (!r.newer) return quiet ? null : toast('عندك أحدث نسخة');
  if (layers.length && quiet) return;
  const bar = h('progress', { max: 100, value: 0, hidden: true, 'aria-label': 'تقدّم التنزيل' }), msg = h('p', { class: 'hint', role: 'status' }), go = h('button', { class: 'btn primary', type: 'button', onclick: run }, `تنزيل وتثبيت (${(r.size / 1048576).toFixed(1)} ميغابايت)`);
  const close = sheet('نسخة جديدة ' + r.name, h('p', { class: 'notes' }, r.notes || ''), bar, msg, h('div', { class: 'row' }, go, h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'لاحقاً')));
  window.updateProgress = p => { bar.hidden = false; bar.value = p; msg.textContent = `ينزّل… ${p}%`; };
  async function run() { go.disabled = true; msg.textContent = 'يبدأ التنزيل…'; const e = await call('updateInstall'); go.disabled = false; bar.hidden = true; msg.textContent = e || 'اضغط «تحديث» في نافذة أندرويد. ملفاتك تبقى كما هي.'; }
}
export const autoUpdate = () => { if (Native && S.update !== false && Date.now() - (S.checked || 0) > 20 * 36e5) checkUpdate(true).catch(() => {}); };

// ---- القفل ----
export function lockUi(redraw) {
  if (!Native) return h('p', { class: 'hint' }, 'قفل التطبيق يعمل داخل تطبيق الأندرويد فقط.');
  const on = Native.lockOn(), sw = (t, v, fn) => h('label', { class: 'switch' }, h('span', {}, t), h('input', { type: 'checkbox', ...(v ? { checked: true } : {}), onchange: fn }));
  return h('div', { class: 'card' }, sw('قفل التطبيق برمز', on, async e => { e.target.checked = on; if (!on && !await confirmBox('تفعيل القفل', 'احفظ الرمز جيداً. إذا نسيته فلا توجد طريقة لاسترجاعه، والحل الوحيد مسح بيانات التطبيق مع كل ملفاتك. اعمل نسخة احتياطية أولاً.', 'متابعة')) return; await call(on ? 'lockRemove' : 'lockSet'); redraw(); }),
    on && Native.canBio() && sw('الفتح بالبصمة أيضاً', Native.bioOn(), e => Native.setBio(e.target.checked)), on && h('button', { class: 'btn', type: 'button', onclick: async () => { await call('lockSet'); redraw(); } }, 'تغيير الرمز'), on && h('p', { class: 'hint' }, 'يُقفل عند الخروج من التطبيق، ويُخفى محتواه من شاشة التطبيقات الأخيرة ومن تصوير الشاشة.'));
}

// ---- تشفير النسخة الاحتياطية ----
const U = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), key = async (p, s) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: s, iterations: 310000 }, await crypto.subtle.importKey('raw', new TextEncoder().encode(p), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
export async function lockText(t, p, b64) { const s = crypto.getRandomValues(new Uint8Array(16)), i = crypto.getRandomValues(new Uint8Array(12)); return JSON.stringify({ app: 'shadow-office', enc: 1, s: b64(s), i: b64(i), d: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: i }, await key(p, s), new TextEncoder().encode(t)))) }); }
export async function openText(o, p) { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: U(o.i) }, await key(p, U(o.s)), U(o.d))); }
