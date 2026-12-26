// التخزين المحلي: IndexedDB للملفات و localStorage للإعدادات
let dbp;
const open = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('shadow-office', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('body'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (mode, fn) => {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(['meta', 'body'], mode); let out;
    fn(t.objectStore('meta'), t.objectStore('body'), r => { r.onsuccess = () => { out = r.result; }; });
    t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error);
  });
};
export const list = () => run('readonly', (m, b, get) => get(m.getAll()));
export const getMeta = id => run('readonly', (m, b, get) => get(m.get(id)));
export const getBody = id => run('readonly', (m, b, get) => get(b.get(id)));
export const put = (meta, body) => run('readwrite', (m, b) => { m.put(meta); if (body !== undefined) b.put(body, meta.id); });
export const putAll = L => run('readwrite', m => { for (const x of L) m.put(x); });
export const del = id => run('readwrite', (m, b) => { m.delete(id); b.delete(id); });

const DEF = { theme: 'auto', filter: 'normal', effect: 'curl', bright: 100, contrast: 100, warm: 0, size: 19, lh: 1.9, sound: false, sort: 'recent', crop: false, spread: true, vol: true };
let S; try { S = { ...DEF, ...JSON.parse(localStorage.getItem('settings') || '{}') }; } catch { S = { ...DEF }; }
export const settings = S;
export function setS(o) { Object.assign(S, o); try { localStorage.setItem('settings', JSON.stringify(S)); } catch { /* التخزين غير متاح */ } }
