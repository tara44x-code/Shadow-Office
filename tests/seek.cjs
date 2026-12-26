// فحص القفز بشريط الصفحات:  node tests/seek.cjs
// خادم يرسم الصفحات واحدة واحدة ببطء مثل PdfRenderer
const { chromium } = require('playwright'),http=require('http'),fs=require('fs'),path=require('path');const R=path.join(__dirname,'../app/src/main/assets/www'),J=fs.readFileSync(path.join(__dirname,'fixtures/pdf/p-1.jpg'));let bad=0;const ok=(n,c)=>{console.log(c?'✓':'✗',n);if(!c)bad++};const M={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
let q=Promise.resolve(),n=0,done=[];
(async()=>{const s=http.createServer((a,r)=>{const m=/^\/pdf\/[^/]+\/(\d+)/.exec(a.url);if(m){n++;q=q.then(()=>new Promise(k=>setTimeout(k,250))).then(()=>{done.push(+m[1]);r.writeHead(200,{'content-type':'image/jpeg'});r.end(J)});return}const f=path.join(R,a.url==='/'?'index.html':a.url.split('?')[0]);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':M[path.extname(f)]});r.end(fs.readFileSync(f))}).listen(8131);
const b=await chromium.launch(),c=await b.newContext({viewport:{width:393,height:830},locale:'ar-IQ'}),p=await c.newPage();
await p.addInitScript(()=>{const N={pdfOpen:()=>57,isDark:()=>false,version:()=>'1',lockOn:()=>false,canBio:()=>false,incomingName:()=>null,lang:()=>'ar'};window.Native=new Proxy(N,{get:(t,k)=>t[k]||(()=>'')})});
await p.goto('http://localhost:8131/');await p.waitForFunction(()=>window.appReady);
const id=await p.evaluate(async()=>(await shadow.importFile(new File(['%PDF-1.4'],'a.pdf'))).id);await p.evaluate(i=>shadow.nav.go('read',i),id);await p.waitForTimeout(2000);
const vis=()=>p.evaluate(()=>{const g=[...document.querySelectorAll('.book .pg')].find(x=>x.style.zIndex==='2'),i=g?.querySelector('img');return !!i&&i.naturalWidth>0&&i.offsetWidth>50});
const drag=async(a,z)=>{n=0;done=[];const t0=Date.now();await p.evaluate(async([a,z])=>{const r=document.querySelector('.rd-seek input');for(let i=a;i!==z;i+=Math.sign(z-a)){r.value=i;r.dispatchEvent(new Event('input'));await new Promise(k=>setTimeout(k,25))}r.value=z;r.dispatchEvent(new Event('input'));r.dispatchEvent(new Event('change'))},[a,z]);const t=Date.now();let v=false;while(Date.now()-t<40000&&!(v=await vis()))await p.waitForTimeout(50);console.log(`${a}→${z}: ظهرت=${v} بعد ${((Date.now()-t)/1000).toFixed(1)} ثانية، طلبات=${n}`,await p.evaluate(()=>document.querySelector('.rd-seek output').innerText));ok(`الصفحة ${z} تظهر بسرعة`,v&&Date.now()-t<2500);await p.waitForTimeout(1500)};
await drag(3,46);await drag(46,12);await drag(12,35);
// إصبع بطيء: وقفات أثناء السحب
await p.evaluate(async()=>{const r=document.querySelector('.rd-seek input');for(const i of [40,44,50,3,8]){r.value=i;r.dispatchEvent(new Event('input'));await new Promise(k=>setTimeout(k,230))}});await p.waitForTimeout(1500);ok('سحب بوقفات',await vis());
// نفس الصفحة بالوجهين: 11 ثم سحب إلى 10 ثم 11 ثم رجوع
const key=async k=>{await p.keyboard.press(k);await p.waitForTimeout(1100)},to=async i=>{await p.evaluate(i=>{const r=document.querySelector('.rd-seek input');r.value=i;r.dispatchEvent(new Event('input'));r.dispatchEvent(new Event('change'))},i);await p.waitForTimeout(900)};
await to(10);await key('ArrowLeft');await to(10);await to(11);await key('ArrowRight');ok('الرجوع بعد القفز لا يعطي صفحة بيضاء',await vis());
await b.close();process.exit(bad?1:0)})()
