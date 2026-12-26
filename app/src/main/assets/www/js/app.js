// تشغيل التطبيق والتنقل بين الشاشات
import { $, Native, layers, toast } from './util.js';
import { settings as S, setS, getMeta, getBody, list, put } from './db.js';
import { openHome, create, importFile, restoreText } from './home.js';
import { openWriter } from './writer.js';
import { openSheet } from './sheets.js';
import { openSlides } from './slides.js';
import { link, scanAll, pages, parse } from './library.js';
import { bindAsk, parseAnswer, take, open as openAnswer, build } from './ask.js';
import { autoUpdate } from './about.js';
import { openReader } from './reader.js';
import { tr, en } from './i18n.js';
import { GUIDE, GUIDE_EN } from './guide.js';

const mq = matchMedia('(prefers-color-scheme: dark)');
export function applyTheme() {
  const dark = S.theme === 'dark' || (S.theme === 'auto' && (Native ? Native.isDark() : mq.matches));
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'; Native?.setBars(dark); dispatchEvent(new Event('themechange'));
}
mq.addEventListener('change', applyTheme); window.appTheme = applyTheme;

const app = $('#app'); let view = null, stack = [], moving = Promise.resolve();
const OPEN = { doc: openWriter, sheet: openSheet, slide: openSlides, read: openReader };
const show = v => moving = moving.then(async () => {
  while (layers.length) layers[layers.length - 1]();
  await view?.leave(); view = null;
  try {
    let next; if (!v) next = await openHome(nav); else { const m = await getMeta(v.id); if (!m) throw new Error('الملف غير موجود'); next = await OPEN[v.s](m, nav); }
    view = next; app.replaceChildren(view.root); app.dataset.screen = v ? v.s : 'home'; await view.mounted();
  } catch (e) { console.error(e); toast('حدث خطأ: ' + e.message); stack = []; view = await openHome(nav); app.replaceChildren(view.root); app.dataset.screen = 'home'; }
});
export const nav = { go(s, id) { stack.push({ s, id }); return show({ s, id }); }, swap(s, id) { stack.pop(); return nav.go(s, id); }, back() { stack.pop(); return show(stack[stack.length - 1]); } };
// زر الرجوع في الأندرويد
window.appBack = () => { if (layers.length) { layers[layers.length - 1](); return true; } if (view?.back?.()) return true; if (stack.length) { nav.back(); return true; } return false; };
// ملف مفتوح من تطبيق آخر
window.appIncoming = async () => { const j = Native?.incomingName(); if (!j) return; try { const o = JSON.parse(j), n = o.name; if (o.text) { const a = parseAnswer(o.text); stack = []; if (a) return openAnswer(a); const m = await create('doc', n && n !== 'null' ? n : tr('نص مشارك'), build('doc', o.text)); return nav.go('doc', m.id); } if (o.uri) { const m = await linkIncoming(o); stack = []; return nav.go('read', m.id); } const r = await fetch('incoming?' + Date.now()), b = await r.blob(); const m = await importFile(new File([b], n)); stack = []; await nav.go(m.type === 'pdf' ? 'read' : m.type, m.id); } catch (e) { toast(e.message); } };
async function linkIncoming(o) { if (o.uri.startsWith('local:')) { const x = (await list()).find(m => m.uri?.startsWith('local:') && m.size === o.size && m.src === o.name && !m.del); if (x) { Native.forget('tmp', o.uri); return x; } } const m = await link(o); if (!m.src) { m.src = o.name; await put(m); } return m; }
bindAsk({ nav, create }); window.appFocus = () => { if (window.appReady) take(); };
const setLang = l => { setS({ lang: l }); location.reload(); };
window.shadow = { setLang, getBody, getMeta, put, link, pages, parse, create, nav, list, importFile, restoreText, settings: S };

(async () => {
  applyTheme(); navigator.storage?.persist?.().catch(() => {});
  let first = false; try { first = !localStorage.getItem('seen'); localStorage.setItem('seen', '1'); } catch { /* التخزين غير متاح */ }
  try { if (first && !(await list()).length) await create('doc', tr('دليل Shadow Office'), { html: en ? GUIDE_EN : GUIDE, dir: en ? 'ltr' : 'rtl' }); } catch (e) { toast('التخزين غير متاح على هذا الجهاز'); }
  // الدليل يتبع اللغة ما دام المستخدم لم يعدّله
  try { const A = ['دليل Shadow Office', GUIDE, 'rtl'], B = ['Shadow Office guide', GUIDE_EN, 'ltr'], [from, to] = en ? [A, B] : [B, A]; for (const m of await list()) if (m.type === 'doc' && m.name === from[0] && (await getBody(m.id))?.html === from[1]) { m.name = to[0]; m.pv = ''; await put(m, { html: to[1], dir: to[2] }); } } catch (e) { console.warn(e); }
  await show(); window.appReady = true; window.appIncoming(); window.appFocus(); setTimeout(autoUpdate, 4000);
  if (Native && S.folders?.length) setTimeout(async () => { try { if (await scanAll() && !stack.length && !layers.length) view?.refresh?.(); } catch (e) { console.warn(e); } }, 1500);
})();
