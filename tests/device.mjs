// فحص على محاكي أندرويد حقيقي عبر adb
import { execFileSync as x } from 'node:child_process'; import { createServer } from 'node:http'; import { readFileSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { writeFileSync, mkdirSync, readdirSync } from 'node:fs';
const OUT = 'tests/out/device'; mkdirSync(OUT, { recursive: true });
const adb = (...a) => x('adb', a, { maxBuffer: 5e7, timeout: 60000, killSignal: 'SIGKILL' }).toString(), W = ms => new Promise(r => setTimeout(r, ms)), PKG = 'com.shadowoffice.app';
const shot = n => writeFileSync(`${OUT}/${n}.png`, x('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7, timeout: 60000, killSignal: 'SIGKILL' }));
process.exitCode = 1; // يبقى فاشلاً إلى أن تكتمل كل الفحوص
let fail = 0; const ok = (n, c, i = '') => { if (!c) fail++; console.log(c ? '✓' : '✗', n, c ? '' : i); };
const apk = t => `tests/apk/${t}.apk`;
const top = () => adb('shell', 'dumpsys', 'activity', 'activities').split('\n').filter(l => /ResumedActivity/.test(l)).join('\n');
async function connect() {
  let pid; for (let i = 0; i < 30 && !pid; i++) { try { pid = adb('shell', 'pidof', PKG).trim(); } catch { await W(1000); } }
  for (let i = 0; i < 40; i++) {
    try {
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      const t = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(p => p.url.includes('shadowoffice')), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      let id = 0; const wait = {}; ws.onclose = () => { for (const k in wait) wait[k]({ dead: 1 }); wait.closed = 1; }; ws.onmessage = e => { const m = JSON.parse(e.data); wait[m.id]?.(m); };
      const ev = js => new Promise((res, rej) => { if (wait.closed) return rej(new Error('انقطع الاتصال بالتطبيق')); const k = ++id; const t = setTimeout(() => rej(new Error('انتهت المهلة')), 30000); wait[k] = m => { delete wait[k]; clearTimeout(t); if (m.dead) return rej(new Error('انقطع الاتصال بالتطبيق')); const r = m.result; r?.exceptionDetails ? rej(new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)) : res(r?.result?.value); }; ws.send(JSON.stringify({ id: k, method: 'Runtime.evaluate', params: { expression: js, awaitPromise: true, returnByValue: true, userGesture: true } })); });
      for (let k = 0; k < 40; k++) { if (await ev('!!window.appReady')) return ev; await W(500); }
    } catch { /* لم يجهز بعد */ } await W(1500);
  } throw new Error('الواجهة لم تعمل');
}
const pdf = n => { const o = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${n}/Kids[${[...Array(n)].map((_, i) => `${4 + i * 2} 0 R`).join(' ')}]>>`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']; for (let i = 0; i < n; i++) { const s = `BT /F1 60 Tf 90 600 Td (PDF page ${i + 1}) Tj ET`; o.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`, `<</Length ${s.length}>>stream\n${s}\nendstream`); } let b = '%PDF-1.4\n'; const at = []; o.forEach((s, i) => { at.push(b.length); b += `${i + 1} 0 obj${s}endobj\n`; }); const xr = b.length; b += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`; return b; };
// ينتظر حتى يتحقق الشرط ويطبع الزمن
const until = async (ev, js, re, ms = 12000) => { const t = Date.now(); let v; do { v = String(await ev(js)); if (re.test(v)) { console.log(`   (${Date.now() - t}ms)`); return true; } await W(150); } while (Date.now() - t < ms); console.log('   آخر قيمة:', v, 'الأحداث:', await ev('JSON.stringify(window.__ev||[])')); return false; };
// بعد إقلاع المحاكي قد لا تصل اللمسات للنافذة، فنعيد الإرسال فقط إذا لم يصل أي حدث
const swipe = async (ev, ...a) => { for (let i = 0; i < 4; i++) { const n = await ev('__ev.length'); adb('shell', 'input', 'swipe', ...a, 250); await W(300); if (await ev('__ev.length') > n) return; console.log('   لم تصل اللمسة، إعادة'); await W(3000); } };
const START = ['shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`, '--es', 'updateBase', 'http://127.0.0.1:8765'];
const ui = () => { for (let i = 0; i < 4; i++) { try { adb('shell', 'uiautomator', 'dump', '/sdcard/u.xml'); return adb('shell', 'cat', '/sdcard/u.xml'); } catch { /* الشاشة تتحرك */ } } return ''; };
const tap = (xml, re) => { const m = [...xml.matchAll(/<node [^>]*>/g)].map(x => x[0]).find(n => re.test(n)); const b = m && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(m); if (!b) return false; adb('shell', 'input', 'tap', (+b[1] + +b[3]) >> 1, (+b[2] + +b[4]) >> 1); return true; };
const pin = async s => { const x = ui(); for (const c of [...s, 'تم']) { if (!tap(x, new RegExp(`content-desc="${c}"`))) console.log('   زر غير موجود', c); await W(150); } await W(2500); };
const nat = (fn, ...a) => `(async()=>{const n=await import('./js/native.js');return n.call(${[fn, ...a].map(x => JSON.stringify(x)).join(',')})})()`;
const extras = async ev => {
  // دمج وتقسيم PDF مع بقاء النص
  const mk = n => `(async()=>{const m=await shadow.importFile(new File([${JSON.stringify(pdf(n))}],'f${n}.pdf'));const {ensurePdf}=await import('./js/native.js');await ensurePdf(m.id);return m.id})()`;
  const a = await ev(mk(3)), b = await ev(mk(2)), t = (id, i) => ev(nat('pdfText', id, i));
  ok('دمج PDF', await ev(nat('pdfMake', 'merged1', JSON.stringify([{ id: b }, { id: a }]))) === 5); ok('ترتيب الدمج والنص باقٍ', /page 2/.test(await t('merged1', 1)) && /page 3/.test(await t('merged1', 4)), [await t('merged1', 1), await t('merged1', 4)]);
  ok('تقسيم PDF', await ev(nat('pdfMake', 'split1', JSON.stringify([{ id: a, pages: [2, 0] }]))) === 2 && /page 3/.test(await t('split1', 0)) && /page 1/.test(await t('split1', 1))); ok('ملف تالف لا يوقف التطبيق', await ev("(Native.pdfBegin('bad1'),Native.pdfChunk('bad1','aGVsbG8='),1)") && await ev(nat('pdfMake', 'x1', JSON.stringify([{ id: 'bad1' }]))) === -1);
  await ev(`(async()=>{for(const id of ['${a}','${b}']){const {put,getMeta}=await import('./js/db.js');const m=await getMeta(id);m.del=1;await put(m)}})()`);
  // الصوت
  const v = await ev("(async()=>{const s=await import('./js/speech.js');return Promise.race([s.say('hello'),new Promise(r=>setTimeout(()=>r('late'),20000))])})()"); ok('محرك الصوت يرد', v === 1 || v === 0, v); console.log('   صوت إنجليزي:', v, '، عربي:', await ev("(async()=>{const s=await import('./js/speech.js');return Promise.race([s.say('مرحبا'),new Promise(r=>setTimeout(()=>r('late'),20000))])})()"));
  // العروض
  await ev("(async()=>{const s=await import('./js/slides.js');const m=await shadow.create('slide','عرض',s.newDeck());await shadow.nav.go('slide',m.id)})()"); await W(1200); shot('9-slides'); await ev("document.querySelector('[aria-label=\"بدء العرض\"]').click()"); await W(3500); ok('العرض ملء الشاشة وبالعرض', await ev('innerWidth>innerHeight&&!!document.querySelector(".present")'), await ev('innerWidth+"x"+innerHeight')); shot('10-present'); adb('shell', 'input', 'keyevent', '4'); await W(3000); ok('الرجوع من العرض', await ev('innerHeight>innerWidth&&!document.querySelector(".present")')); adb('shell', 'input', 'keyevent', '4'); await W(1200);
  // المطور
  await ev("(async()=>{(await import('./js/about.js')).developer()})()"); await W(2500); shot('11-dev'); adb('shell', 'input', 'keyevent', '4'); await W(800); ok('إغلاق صفحة المطور', await ev("!document.querySelector('.dev')"));
  // القفل
  const L = /اكتب الرمز|رمز خاطئ|انتظر/; ok("الشاشة قبل القفل بلا رمز", !L.test(ui())); await ev("window.__l=null;import('./js/native.js').then(n=>n.call('lockSet')).then(v=>__l=v);1"); await W(1200); shot('14-lock'); await pin('2580'); await pin('2580'); ok('تفعيل القفل', await ev('__l') === true && await ev('Native.lockOn()'));
  adb('shell', 'input', 'keyevent', '3'); await W(1500); adb(...START); await W(1500); ok('يُقفل عند الخروج', L.test(ui())); await pin('1111'); ok('رفض الرمز الخاطئ', /رمز خاطئ/.test(ui())); adb('shell', 'input', 'keyevent', '4'); await W(1200); ok('زر الرجوع لا يتجاوز القفل', !top().includes(PKG)); adb(...START); await W(1500); ok('ما زال مقفلاً', L.test(ui())); await pin('2580'); ok('الفتح بالرمز الصحيح', !L.test(ui()));
  adb('shell', 'am', 'force-stop', PKG); adb(...START); ev = await connect(); await W(1500); ok('مقفل عند التشغيل من جديد', L.test(ui())); for (let i = 0; i < 5; i++) await pin('9999'); ok('إيقاف المحاولات المتكررة', /انتظر/.test(ui())); await pin('2580'); ok('الرمز الصحيح مرفوض أثناء الانتظار', L.test(ui()) || /انتظر/.test(ui())); await W(33000); await pin('2580'); if (L.test(ui())) { console.log('   نص الشاشة:', [...ui().matchAll(/text="([^"]{3,})"/g)].map(m => m[1]).join(' | ')); await pin('2580'); } ok('يفتح بعد الانتظار', !L.test(ui()) && !/انتظر/.test(ui()));
  await ev("window.__l=null;import('./js/native.js').then(n=>n.call('lockRemove')).then(v=>__l=v);1"); await W(1200); await pin('2580'); ok('تعطيل القفل', await ev('Native.lockOn()') === false);
  // التحديث: ملف مزيف التوقيع، ملف معدّل، ثم تحديث صحيح
  let file = 'evil', hash = true; const srv = createServer((q, r) => { const d = readFileSync(apk(file)); if (q.url === '/latest') { r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ tag_name: 'v1.0.9999999', body: 'تجربة', assets: [{ name: 'Shadow-Office.apk', size: d.length, digest: 'sha256:' + (hash ? createHash('sha256').update(d).digest('hex') : '0'.repeat(64)), browser_download_url: 'http://127.0.0.1:8765/a/Shadow-Office.apk' }] })); } r.setHeader('content-length', d.length); r.end(d); }).listen(8765, '127.0.0.1');
  adb('reverse', 'tcp:8765', 'tcp:8765'); adb('shell', 'appops', 'set', PKG, 'REQUEST_INSTALL_PACKAGES', 'allow'); const chk = () => ev(nat('updateCheck')), ins = () => ev(nat('updateInstall'));
  ok('اكتشاف نسخة جديدة', JSON.parse(await chk()).newer === true); let m = await ins(); ok('رفض ملف بتوقيع مزيف', /توقيع/.test(m), m); file = 'newer'; hash = false; await chk(); m = await ins(); ok('رفض ملف معدّل', /معدّل/.test(m), m);
  hash = true; await chk(); m = await ins(); ok('قبول التحديث الصحيح', m === '', m); await W(4000); shot('12-update'); const n0 = await ev('(async()=>(await shadow.list()).length)()'); let x = ui(); ok('نافذة تثبيت أندرويد', /packageinstaller/i.test(x), x.slice(0, 300)); tap(x, /text="(Update|UPDATE|Install)"/); const ver = () => +(/versionCode=(\d+)/.exec(adb('shell', 'dumpsys', 'package', PKG)) || [])[1], v0 = +process.env.BUILD_NO; for (let i = 0; i < 25 && ver() <= v0; i++) await W(1500); ok('تثبّت التحديث', ver() > v0, [ver(), v0]); await W(2500); adb('shell', 'input', 'keyevent', '3'); adb(...START); ev = await connect(); ok('الملفات باقية بعد التحديث', await ev('(async()=>(await shadow.list()).length)()') === n0); srv.close(); return ev;
};
const run = async () => {
  adb('shell', 'wm', 'size', '720x1560'); adb('shell', 'wm', 'density', '280'); adb('shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1'); adb('install', '-r', apk('debug')); adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1'); adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed'); adb('logcat', '-c'); for (let i = 0; i < 40; i++) { const l = parseFloat(adb('shell', 'cat', '/proc/loadavg')); if (l < 4) break; await W(3000); } console.log('حمل المحاكي', adb('shell', 'cat', '/proc/loadavg').trim()); adb(...START);
  let ev = await connect(); await W(6000); shot('1-home'); console.log('WebView', await ev('navigator.userAgent.match(/Chrome\\/\\d+/)[0]'));
  const dpr = await ev('devicePixelRatio'), [sw, sh] = [720, 1560];
  ok('الأشرطة لا تغطي الواجهة', await ev('innerHeight*devicePixelRatio') < sh - 20, [await ev('innerHeight'), dpr, sh]);
  const book = "(()=>{const b=document.querySelector('.book');return b?b.dataset.page+'/'+b.dataset.count:'none'})()";
  await ev("(async()=>{const g=(await shadow.list())[0];await shadow.nav.go('read',g.id)})()"); await W(3000); ok('القارئ', /^0\/[2-9]/.test(await ev(book)), await ev(book)); shot('2-reader');
  await ev("window.__ev=[];for(const t of ['pointerdown','pointermove','pointerup','pointercancel'])addEventListener(t,e=>__ev.push(t.slice(7)+Math.round(e.clientX)+'@'+Math.round(e.timeStamp)),true);1"); console.log('إطارات/ثانية', await ev("new Promise(r=>{let n=0;const t=performance.now();const f=()=>{n++;performance.now()-t<2000?requestAnimationFrame(f):r(n/2)};f()})"));
  const x1 = Math.round(sw * .15), x2 = Math.round(sw * .85), y = Math.round(sh * .5);
  await swipe(ev, x1, y, x2, y); ok('السحب باللمس يقلب الصفحة', await until(ev, book, /^1\//)); shot('3-turned');
  await swipe(ev, x2, y, x1, y); ok('السحب للخلف', await until(ev, book, /^0\//));
  for (let i = 0; i < 24; i++) { await ev(`dispatchEvent(new KeyboardEvent('keydown',{key:'${i % 2 ? 'ArrowRight' : 'ArrowLeft'}'}));1`); await W(900); } ok('24 تقليبة كتاب متتالية', /^0\//.test(await ev(book)));
  adb('shell', 'input', 'keyevent', '4'); await W(900); ok('زر الرجوع', await ev("document.querySelector('#app').dataset.screen") === 'home');
  await ev(`(async()=>{const m=await shadow.importFile(new File([${JSON.stringify(pdf(3))}],'test.pdf'));await shadow.nav.go('read',m.id)})()`); await W(2500);
  ok('فتح PDF', await ev(book) === '0/3', await ev(book)); ok('رسم صفحة PDF', await ev("(document.querySelector('.pg[style*=\"visibility: visible\"] img')||document.querySelector('.pg img'))?.naturalWidth||0") > 300); shot('4-pdf');
  await swipe(ev, x1, y, x2, y); ok('تقليب PDF', await until(ev, book, /^1\/3/)); shot('5-pdf2'); adb('shell', 'input', 'keyevent', '4'); await W(800);
  await ev("(async()=>{const m=await shadow.create('doc','كيبورد',{html:'<p><br></p>',dir:'rtl'});await shadow.nav.go('doc',m.id)})()"); await W(800); const full = await ev('innerHeight');
  adb('shell', 'input', 'tap', Math.round(sw / 2), Math.round(sh * .25)); await W(2500); adb('shell', 'input', 'text', 'hello'); await W(1200); ok('الكتابة بالكيبورد', /hello/.test(await ev("document.querySelector('.edit').innerText"))); const small = await ev('innerHeight'); shot('6-keyboard'); ok('الأدوات فوق الكيبورد', small < full - 100, [full, small]);
  await W(800); adb('shell', 'am', 'force-stop', PKG); adb(...START); ev = await connect(); ok('الملفات تبقى بعد إغلاق التطبيق', await ev("(async()=>{const l=await shadow.list();return l.length===3&&l.some(m=>/hello/.test(m.pv))})()"));
  const ext = async (n, js, re) => { await ev(js); await W(4000); const t = top(); ok(n, re.test(t), t); shot(n.replace(/ /g, '-')); adb('shell', 'input', 'keyevent', '4'); await W(1500); if (!top().includes(PKG)) { adb('shell', 'input', 'keyevent', '4'); await W(1500); } };
  await ext('نافذة الحفظ', "Native.saveFile('a.txt','text/plain','aGk=')", /documentsui/i); await ext('نافذة المشاركة', "Native.shareFile('a.txt','text/plain','aGk=')", /chooser|resolver/i); await ext('نافذة PDF', "Native.printHtml('t','<p dir=rtl>مرحبا</p>',false)", /print/i); await ext('نافذة PDF مرة ثانية', "Native.printHtml('t','<p dir=rtl>مرحبا</p>',false)", /print/i);
  adb('shell', 'cmd', 'uimode', 'night', 'yes'); await W(1500); ok('الثيم يتبع الجهاز', await ev("document.documentElement.dataset.theme") === 'dark'); ok('الشريط السفلي ثابت بعد تغيير الثيم', await until(ev, `Math.abs(innerHeight-${full})<3`, /true/)); shot('7-dark');
  adb('shell', 'cmd', 'uimode', 'night', 'no'); await W(1500); ev = await extras(ev);
  adb('uninstall', PKG); adb('install', apk('release')); await W(4000); let up = false; for (let i = 0; i < 2 && !up; i++) { adb(...START); await W(7000); up = top().includes(PKG); } shot('8-release'); ok('النسخة النهائية تعمل', up);
  adb('shell', 'input', 'keyevent', '3'); await W(1500); adb('shell', 'input', 'swipe', 360, 1250, 360, 300, 300); await W(2500); shot('13-launcher');
  const log = adb('logcat', '-d'); writeFileSync(`${OUT}/logcat.txt`, log); ok('بدون انهيار', !new RegExp(`FATAL EXCEPTION[\\s\\S]{0,300}${PKG}`).test(log));
};
run().catch(e => { console.error(e); fail++; try { shot('error'); writeFileSync(`${OUT}/logcat.txt`, adb('logcat', '-d')); } catch { /* المحاكي متوقف */ } }).finally(() => { if (fail) { try { console.log(adb('devices')); console.log(adb('logcat', '-b', 'crash', '-d').slice(-6000)); console.log(adb('logcat', '-d').split('\n').filter(l => /ANR in|Reason:|Load:|% .*shadowoffice|not responding/.test(l)).slice(-12).join('\n')); console.log(adb('logcat', '-d').split('\n').filter(l => /shadowoffice|chromium/.test(l) && !/WindowManagerShell|Transition/.test(l)).slice(-40).map(l => l.slice(0, 260)).join('\n')); } catch (e) { console.log('adb: ' + e.message.slice(0, 300)); } }
  console.log(fail ? `فشل ${fail}` : 'كل الفحوص نجحت'); process.exit(fail ? 1 : 0); });
