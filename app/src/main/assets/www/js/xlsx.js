// تصدير واستيراد ملفات إكسل و CSV
import { en } from './i18n.js';
import { zip, unzip } from './zip.js';
import { xlsxCharts } from './charts.js';
import { esc } from './util.js';
import { evaluator, parseRef, ref, digits } from './formula.js';
const HD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NF = { ',': 3, '.00': 4, '%': 10 };
export function toXlsx(s) {
  const val = evaluator(s.cells), xf = ['|||'], fills = [], rows = {};
  for (const [k, c] of Object.entries(s.cells)) { const [r] = parseRef(k); (rows[r] ||= []).push([parseRef(k)[1], k, c]); }
  const sty = (c, v) => { const k = [c.b ? 1 : '', c.bg || '', c.al || '', c.f === ',' && typeof v === 'number' && !Number.isInteger(v) ? '.00' : c.f || ''].join('|'); let i = xf.indexOf(k); if (i < 0) i = xf.push(k) - 1; return i; };
  const data = Object.keys(rows).map(Number).sort((a, b) => a - b).map(r => `<row r="${r + 1}">${rows[r].sort((a, b) => a[0] - b[0]).map(([, k, c]) => {
    const v = val(k), i = sty(c, v), raw = String(c.v ?? ''), f = raw[0] === '=' ? `<f>${esc(digits(raw.slice(1)).replace(/[؛،;]/g, ','))}</f>` : '';
    if (raw === '') return `<c r="${k}" s="${i}"/>`;
    if (v?.error) return `<c r="${k}" s="${i}">${f}</c>`;
    if (typeof v === 'number') return `<c r="${k}" s="${i}">${f}<v>${v}</v></c>`;
    if (typeof v === 'boolean') return `<c r="${k}" s="${i}" t="b">${f}<v>${+v}</v></c>`;
    return f ? `<c r="${k}" s="${i}" t="str">${f}<v>${esc(v)}</v></c>` : `<c r="${k}" s="${i}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const xfs = xf.map(k => { const [b, bg, al, f] = k.split('|'); let fi = 0; if (bg) { fi = fills.indexOf(bg); if (fi < 0) fi = fills.push(bg) - 1; fi += 2; } return `<xf numFmtId="${NF[f] || 0}" fontId="${b ? 1 : 0}" fillId="${fi}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1">${al ? `<alignment horizontal="${al}"/>` : ''}</xf>`; }).join('');
  const w = Object.entries(s.w || {}).sort((a, b) => a[0] - b[0]).map(([c, x]) => `<col min="${+c + 1}" max="${+c + 1}" width="${(x / 7.5).toFixed(1)}" customWidth="1"/>`).join('');
  const ch = xlsxCharts(s, used(s)[1]);
  return zip({
    '[Content_Types].xml': HD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + (ch?.types || '') + '</Types>',
    '_rels/.rels': HD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': HD + `<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="ورقة1" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels': HD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': HD + `<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.map(c => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c.slice(1).toUpperCase()}"/></patternFill></fill>`).join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xf.length}">${xfs}</cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': HD + `<worksheet xmlns="${M}"><sheetViews><sheetView rightToLeft="${en ? 0 : 1}" workbookViewId="0"/></sheetViews>${w ? `<cols>${w}</cols>` : ''}<sheetData>${data}</sheetData>${ch ? `<drawing xmlns:r="${R}" r:id="rId1"/>` : ''}</worksheet>`,
    ...(ch?.files || {}),
  });
}
export async function fromXlsx(buf) {
  const z = await unzip(buf), wb = await z.xml('xl/workbook.xml'); if (!wb) throw new Error('ليس ملف إكسل صالحاً');
  const all = (d, n) => d ? [...d.getElementsByTagName('*')].filter(e => e.localName === n) : [], rel = {};
  for (const r of all(await z.xml('xl/_rels/workbook.xml.rels'), 'Relationship')) rel[r.getAttribute('Id')] = r.getAttribute('Target');
  const ss = all(await z.xml('xl/sharedStrings.xml'), 'si').map(e => all(e, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join(''));
  const st = await z.xml('xl/styles.xml'), nf = {}; for (const n of all(st, 'numFmt')) nf[n.getAttribute('numFmtId')] = n.getAttribute('formatCode');
  const fonts = all(all(st, 'fonts')[0], 'font'), fills = all(all(st, 'fills')[0], 'fill');
  const xfs = all(all(st, 'cellXfs')[0], 'xf').map(x => {
    const id = +x.getAttribute('numFmtId'), code = (nf[id] || '').replace(/"[^"]*"|\[[^\]]*\]/g, ''), o = {};
    o.date = (id >= 14 && id <= 17) || id === 22 || /[yd]/i.test(code); if (id === 9 || id === 10 || /%/.test(code)) o.f = '%'; else if (id === 4) o.f = '.00'; else if (id === 3 || /#,##/.test(code)) o.f = ',';
    if (all(fonts[+x.getAttribute('fontId')], 'b').some(b => b.getAttribute('val') !== '0')) o.b = 1;
    const c = all(fills[+x.getAttribute('fillId')], 'fgColor')[0]?.getAttribute('rgb'); if (c && c.length === 8) o.bg = '#' + c.slice(2).toLowerCase();
    const h = all(x, 'alignment')[0]?.getAttribute('horizontal'); if (/^(left|right|center)$/.test(h || '')) o.al = h; return o;
  });
  const out = [];
  for (const sh of all(wb, 'sheet')) {
    const t = rel[[...sh.attributes].find(a => a.localName === 'id' && a.name !== 'sheetId')?.value]; if (!t) continue;
    const d = await z.xml(t.startsWith('/') ? t.slice(1) : 'xl/' + t), cells = {}, w = {}, sf = {};
    for (const c of all(d, 'col')) { const x = Math.round(c.getAttribute('width') * 7.5); if (x > 20) for (let i = +c.getAttribute('min'); i <= Math.min(+c.getAttribute('max'), 60); i++) w[i - 1] = Math.min(x, 320); }
    for (const c of all(d, 'c')) {
      const k = c.getAttribute('r'), p = k && parseRef(k); if (!p || p[0] >= 2000 || p[1] >= 60) continue;
      const ty = c.getAttribute('t'), x = xfs[+c.getAttribute('s')] || {}, f = [...c.children].find(e => e.localName === 'f'); let v = [...c.children].find(e => e.localName === 'v')?.textContent ?? '';
      if (ty === 's') v = ss[+v] ?? ''; else if (ty === 'inlineStr') v = all(c, 't').map(e => e.textContent).join(''); else if (ty === 'b') v = v === '1' ? 'صحيح' : 'خطأ';
      else if (x.date && v !== '' && !f) v = new Date(Math.round((+v - 25569) * 864e5)).toISOString().slice(0, 10);
      if (f && f.textContent && !/[!\[{]/.test(f.textContent) && f.getAttribute('t') !== 'array') v = '=' + f.textContent;
      const o = { v }; for (const q of ['b', 'bg', 'al', 'f']) if (x[q]) o[q] = x[q]; if (v !== '' || o.bg) cells[k] = o;
    }
    out.push({ name: sh.getAttribute('name'), data: { cells, w } });
  }
  return out;
}
export function size(s, minR = 40, minC = 12) { let r = minR, c = minC; for (const k in s.cells) { const p = parseRef(k); r = Math.max(r, p[0] + 6); c = Math.max(c, p[1] + 3); } return [r, c]; }
export function used(s) { let r = -1, c = -1; for (const k in s.cells) if (s.cells[k].v !== '' && s.cells[k].v != null) { const p = parseRef(k); r = Math.max(r, p[0]); c = Math.max(c, p[1]); } return [r + 1, c + 1]; }
export function toCsv(s) {
  const v = evaluator(s.cells), [R2, C2] = used(s), o = [];
  for (let r = 0; r < R2; r++) { const l = []; for (let c = 0; c < C2; c++) { let x = v(ref(r, c)); x = x?.error ?? String(x); l.push(/[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x); } o.push(l.join(',')); }
  return '\ufeff' + o.join('\r\n');
}
export function fromCsv(t) {
  t = t.replace(/^\ufeff/, ''); const head = t.split('\n')[0], sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0], cells = {}; let r = 0, c = 0, q = false, v = '';
  const put = () => { if (v !== '' && r < 2000 && c < 60) cells[ref(r, c)] = { v }; v = ''; c++; };
  for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += ch; } else if (ch === '"' && v === '') q = true; else if (ch === sep) put(); else if (ch === '\n') { put(); r++; c = 0; } else if (ch !== '\r') v += ch; }
  put(); return { cells, w: {} };
}
