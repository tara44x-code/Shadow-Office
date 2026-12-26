// القراءة بصوت. في الأندرويد المحرك أصلي (Narrator) ويعمل والشاشة مطفأة، وفي المتصفح بديل بسيط للتطوير
import { tr, raw, en } from './i18n.js';
import { h, icon, sheet, toast, Native, layers, $$ } from './util.js';
import { settings as S, setS } from './db.js';
import { call } from './native.js';

export const split = t => { const o = []; let at = 0; t = t.replace(/\s+/g, ' ').trim(); for (const s of t.match(/[^.!?؟؛…]+[.!?؟؛…]*\s*/g) || []) { if (/[\p{L}\d]/u.test(s)) o.push({ t: s, at }); at += s.length; } return o; };
const cfg = () => JSON.stringify({ rate: S.rate || 1, pitch: S.pitch || 1, voices: S.voices || {}, follow: S.follow !== false });

// بديل المتصفح: نفس الأحداث
const web = (() => {
  let L = [], b = 0, s = 0, on = false, g = 0, fire = () => {}, chap = new Set(), stopAt = false, timer = 0;
  const step = () => { if (!on) return; while (b < L.length && s >= split(L[b]).length) { b++; s = 0; if (stopAt && chap.has(b)) { stopAt = false; on = false; fire({ type: 'state', playing: false, active: true }); return fire({ type: 'sleep' }); } } if (b >= L.length) { on = false; fire({ type: 'end' }); return fire({ type: 'state', playing: false, active: false }); }
    const x = split(L[b])[s], k = g, u = new SpeechSynthesisUtterance(x.t); u.lang = /[\u0600-\u06ff]/.test(x.t) ? 'ar' : 'en'; u.rate = S.rate || 1; fire({ type: 'at', b, s, f: x.at / Math.max(1, L[b].length) }); u.onend = () => { if (k === g) { s++; step(); } }; speechSynthesis.speak(u); };
  const stop = () => { g++; speechSynthesis.cancel(); };
  return { bind: f => { fire = f; }, load(o) { stop(); L = o.blocks; b = o.b; s = o.s; chap = new Set(o.chapters); on = true; fire({ type: 'state', playing: true, active: true }); step(); },
    cmd(c) { stop(); if (c === 'stop') { on = false; clearTimeout(timer); return fire({ type: 'state', playing: false, active: false }); } if (c === 'toggle') { on = !on; fire({ type: 'state', playing: on, active: true }); } else { b = Math.max(0, Math.min(L.length - 1, b + (c === 'next' ? 1 : -1))); s = 0; } if (on) step(); else fire({ type: 'at', b, s, f: 0 }); },
    go(n) { stop(); b = n; s = 0; on = true; fire({ type: 'state', playing: true, active: true }); step(); }, sleep(m) { clearTimeout(timer); stopAt = m < 0; if (m > 0) timer = setTimeout(() => { stop(); on = false; fire({ type: 'state', playing: false, active: true }); fire({ type: 'sleep' }); }, m * 6e4); } };
})();

export const nar = {
  active: false, playing: false, on: null,
  start(o) { window.speechEvent = e => { if (e.type === 'state') { nar.active = e.active; nar.playing = e.playing; } nar.on?.(e); }; if (Native) { Native.speakConfig(cfg()); Native.speakLoad(JSON.stringify({ title: o.title, blocks: o.blocks, n: o.n, b: o.b, s: o.s, rtl: !!o.rtl, chapters: o.chapters || [] }), o.pdf || ''); } else { web.bind(window.speechEvent); web.load(o); } },
  cmd(c) { Native ? Native.speakCmd(c) : web.cmd(c); }, go(b) { Native ? Native.speakGo(b) : web.go(b); }, sleep(m) { Native ? Native.speakSleep(m) : web.sleep(m); },
  config() { Native?.speakConfig(cfg()); },
};

const LN = new Intl.DisplayNames([en ? 'en' : 'ar'], { type: 'language' }), RN = new Intl.DisplayNames([en ? 'en' : 'ar'], { type: 'region' }), nm = (f, c) => { try { return c && f.of(c) || c; } catch { return c; } };
const SAY = { ar: 'مرحباً، هكذا سيقرأ لك هذا الصوت كتابك.', en: 'Hello, this is how this voice will read your book.', fr: 'Bonjour, voici comment cette voix lira votre livre.', de: 'Hallo, so liest diese Stimme dein Buch vor.', es: 'Hola, así leerá tu libro esta voz.', tr: 'Merhaba, bu ses kitabını böyle okuyacak.', it: 'Ciao, questa voce leggerà così il tuo libro.', pt: 'Olá, esta voz vai ler o seu livro assim.', ru: 'Привет, так этот голос будет читать книгу.', fa: 'سلام، این صدا کتاب شما را این‌طور می‌خواند.', hi: 'नमस्ते, यह आवाज़ आपकी किताब ऐसे पढ़ेगी।', ur: 'سلام، یہ آواز آپ کی کتاب ایسے پڑھے گی۔', ja: 'こんにちは。この声で本を読みます。', zh: '你好，这个声音会这样读你的书。', ko: '안녕하세요, 이 목소리로 책을 읽어 드립니다.' };
export const step = (t, k, d, a, b) => { const o = h('output', {}, (S[k] || 1).toFixed(1)), set = x => { setS({ [k]: +Math.max(a, Math.min(b, (S[k] || 1) + x)).toFixed(1) }); o.textContent = S[k].toFixed(1); nar.config(); }; return h('div', { class: 'stepper' }, h('span', {}, t), h('button', { type: 'button', 'aria-label': 'تقليل ' + t, onclick: () => set(-d) }, '−'), o, h('button', { type: 'button', 'aria-label': 'زيادة ' + t, onclick: () => set(d) }, '+')); };
export async function voicesUi() {
  if (!Native) return toast('اختيار الصوت يعمل داخل تطبيق الأندرويد فقط');
  const box = h('div', {}, h('p', { class: 'hint' }, 'يجلب أصوات الجهاز…')); sheet('الأصوات', box); const all = JSON.parse(await call('voices'));
  if (!box.isConnected) return; const open = () => Native.voiceSettings(), more = h('button', { class: 'btn', type: 'button', onclick: open }, 'تنزيل أصوات أكثر من إعدادات الجهاز');
  if (!all.length) return box.replaceChildren(h('p', {}, 'لا يوجد محرك كلام على هذا الجهاز، أو أنه متوقف.'), more);
  const G = {}; for (const v of all) (G[v.l] ||= []).push(v); const pin = ['ar', 'en', 'fr', 'tr', 'de', 'es', 'fa', 'ku', 'ru', 'it'], langs = Object.keys(G).sort((a, b) => ((pin.indexOf(a) + 1) || 99) - ((pin.indexOf(b) + 1) || 99) || nm(LN, a).localeCompare(nm(LN, b), 'ar')); let cur = langs[0];
  const draw = () => {
    const L = G[cur].sort((a, b) => a.off - b.off || a.net - b.net || b.q - a.q || a.n.localeCompare(b.n)), sel = (S.voices || {})[cur];
    const pick = n => { const v = { ...(S.voices || {}) }; n ? v[cur] = n : delete v[cur]; setS({ voices: v }); nar.config(); draw(); };
    const row = (t, sub, n, v) => h('div', { class: 'vrow' }, h('button', { type: 'button', class: 'pickrow' + ((sel || '') === n ? ' on' : ''), 'aria-pressed': String((sel || '') === n), onclick: () => pick(n) }, h('em', {}, (sel || '') === n ? '✓' : ''), h('span', {}, t, h('small', {}, sub))), v && !v.off && h('button', { class: 'ib', type: 'button', 'aria-label': 'تجربة ' + t, html: icon('play'), onclick: () => Native.speakSample(v.n, cur, SAY[cur] || SAY.en) }), v?.off && h('button', { class: 'btn', type: 'button', onclick: open }, 'تنزيل'));
    box.replaceChildren(h('div', { class: 'chips' }, langs.map(l => h('button', { type: 'button', class: 'chip' + (l === cur ? ' on' : ''), onclick: () => { cur = l; draw(); } }, nm(LN, l)))), row('الصوت الأساسي للجهاز', 'حسب إعدادات جهازك', ''), ...L.map((v, i) => row(`صوت ${i + 1}`, [nm(RN, v.c), v.net ? 'يحتاج إنترنت' : v.off ? 'غير منزّل' : 'يعمل بدون إنترنت'].filter(Boolean).join('، '), v.n, v)), more);
  }; draw();
}

const WHY = { lang: l => `صوت اللغة (${nm(LN, l)}) غير موجود في جهازك.`, engine: () => 'محرك الكلام غير متوفر أو متوقف في جهازك.', voice: () => 'الصوت المختار لا يعمل. إذا كان يحتاج إنترنت فتأكد من الاتصال، أو اختر صوتاً آخر.', empty: () => 'لم أجد كلاماً يمكن قراءته. قراءة الكلام من داخل الصور تعمل مع الإنجليزية واللغات القريبة منها فقط، وليس مع العربية.', file: () => 'تعذّر تجهيز الملف الصوتي. قد تكون المساحة ممتلئة.' };
export function whyUi(e) { const close = sheet('توقفت القراءة', h('p', {}, (WHY[e.why || e.error] || WHY.engine)(e.lang)), !/empty|file/.test(e.why || e.error) && h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => { close(); Native?.voiceSettings(); } }, 'إعدادات الأصوات'), h('button', { class: 'btn', type: 'button', onclick: () => { close(); voicesUi(); } }, 'اختيار صوت'))); }

// حفظ كملف صوتي. src: قائمة خيارات [العنوان، نص الكتل أو {pdf, from, to}، عدد الحروف التقريبي]
export function exportUi(name, opts) {
  if (!Native) return toast('حفظ الصوت يعمل داخل تطبيق الأندرويد فقط');
  const box = h('div', {}), close = sheet('حفظ كملف صوتي', box); let going = false; close.onclose = () => { if (going) { Native.audioCancel(); toast('أُلغي تجهيز الملف الصوتي'); } };
  const run = async o => {
    going = true; const bar = h('progress', { max: 100, value: 0, 'aria-label': 'التقدم' }), msg = h('p', { class: 'hint', role: 'status' }, 'يجهّز الصوت…'); window.audioProgress = p => { bar.value = p; msg.textContent = `جاهز ${p}%`; };
    box.replaceChildren(h('p', {}, 'اترك التطبيق مفتوحاً حتى يكتمل. إغلاق هذه النافذة يلغي العملية.'), bar, msg); const r = JSON.parse(await call('audioMake', JSON.stringify(o.src))); going = false; if (r.error === 'cancel') return; if (r.error) { close(); return whyUi(r); }
    box.replaceChildren(h('p', {}, `الملف جاهز: ${Math.floor(r.secs / 60)}:${String(r.secs % 60).padStart(2, '0')} دقيقة، ${(r.size / 1048576).toFixed(1)} ميغابايت.`), h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => { close(); Native.audioSave(`${name} - ${o.t}`.slice(0, 70) + '.m4a'); } }, 'حفظ في الجهاز')));
  };
  box.replaceChildren(h('p', { class: 'hint' }, 'بالصوت والسرعة التي اخترتها. الملف يعمل على أي مشغل.'), h('div', { class: 'menu' }, opts.map(o => h('button', { type: 'button', onclick: () => run(o) }, h('i', { html: icon('voice') }), h('span', {}, o.t), o.chars && h('small', { class: 'end dim' }, `حوالي ${Math.max(1, Math.round(o.chars / 800 / (S.rate || 1)))} د`)))));
}
