// القراءة بصوت: صوت الجهاز نفسه، ومتصفح الكمبيوتر أثناء التطوير
import { Native } from './util.js';
import { settings as S } from './db.js';
let done = null, seq = 0;
window.speechEvent = (id, ok) => { if (id === 's' + seq && done) { const d = done; done = null; d(ok); } };
export const split = t => { // جمل قصيرة، لأن محرك الصوت يرفض النص الطويل
  const o = []; for (let s of t.replace(/\s+/g, ' ').trim().match(/[^.!?؟؛…]+[.!?؟؛…]*\s*/g) || []) { while (s.length > 300) { let i = s.lastIndexOf(' ', 300); if (i < 100) i = 300; o.push(s.slice(0, i)); s = s.slice(i); } if (s.trim()) o.push(s); } return o;
};
export const say = t => new Promise(r => {
  const id = 's' + ++seq, lang = /[\u0600-\u06ff]/.test(t) ? 'ar' : 'en'; done = r;
  if (Native) Native.speak(id, t, lang, S.rate || 1);
  else if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(t); u.lang = lang; u.rate = S.rate || 1; u.onend = () => window.speechEvent(id, 1); u.onerror = () => window.speechEvent(id, 0); speechSynthesis.speak(u); } else r(0);
});
export const hush = () => { seq++; const d = done; done = null; Native ? Native.hush() : window.speechSynthesis?.cancel(); d?.(-1); };
