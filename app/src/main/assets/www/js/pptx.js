// تصدير واستيراد ملفات باوربوينت
import { zip, unzip } from './zip.js';
import { esc, b64 } from './util.js';
import { themeOf, col } from './slides.js';
const HD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', E = 12700, A = 'http://schemas.openxmlformats.org/drawingml/2006/main', P = 'http://schemas.openxmlformats.org/presentationml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS = `xmlns:a="${A}" xmlns:r="${R}" xmlns:p="${P}"`, GRP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const rel = L => HD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${L.map(([i, t, g]) => `<Relationship Id="${i}" Type="${R}/${t}" Target="${g}"/>`).join('')}</Relationships>`, hx = c => c.slice(1).toUpperCase(), fill = c => `<a:solidFill><a:srgbClr val="${hx(c)}"/></a:solidFill>`;
export function toPptx(d) {
  const t = themeOf(d), files = {}, ct = []; let img = 0;
  d.slides.forEach((s, n) => {
    const rels = [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']], xf = x => `<a:xfrm><a:off x="${Math.round(x.x * E)}" y="${Math.round(x.y * E)}"/><a:ext cx="${Math.max(1, Math.round(x.w * E))}" cy="${Math.max(1, Math.round(x.h * E))}"/></a:xfrm>`;
    const body = s.els.map((x, i) => {
      const id = i + 2;
      if (x.k === 'i') { const m = /^data:image\/(png|jpeg|gif);base64,(.+)$/.exec(x.v); if (!m) return ''; const f = `image${++img}.${m[1]}`; files['ppt/media/' + f] = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0)); rels.push(['rImg' + id, 'image', '../media/' + f]); return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Image ${id}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rImg${id}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xf(x)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`; }
      if (x.k === 'r') return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Shape ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xf(x)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill(col(x.c, t))}<a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
      const rtl = x.dir !== 'ltr', al = x.al === 'center' ? 'ctr' : x.al === 'left' ? 'l' : x.al === 'right' ? 'r' : rtl ? 'r' : 'l';
      const ps = String(x.v).split('\n').map(l => `<a:p><a:pPr${x.ul ? (rtl ? ' marR="342900" indent="-342900"' : ' marL="342900" indent="-342900"') : ''} algn="${al}"${rtl ? ' rtl="1"' : ''}>${x.ul ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : '<a:buNone/>'}</a:pPr>${l ? `<a:r><a:rPr lang="${rtl ? 'ar-IQ' : 'en-US'}" sz="${Math.round(x.s * 100)}"${x.b ? ' b="1"' : ''}${x.i ? ' i="1"' : ''}>${fill(col(x.c, t))}<a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr><a:t>${esc(l)}</a:t></a:r>` : ''}</a:p>`).join('');
      return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xf(x)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>${ps}</p:txBody></p:sp>`;
    }).join('');
    files[`ppt/slides/slide${n + 1}.xml`] = HD + `<p:sld ${NS}><p:cSld><p:bg><p:bgPr>${fill(s.bg || t.bg)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${GRP}${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    files[`ppt/slides/_rels/slide${n + 1}.xml.rels`] = rel(rels); ct.push(`<Override PartName="/ppt/slides/slide${n + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`);
  });
  const N = d.slides.length, clr = (n, c) => `<a:${n}><a:srgbClr val="${hx(c)}"/></a:${n}>`, ov = (p, y) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.${y}+xml"/>`, gf = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  return zip({
    '[Content_Types].xml': HD + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/>${ov('/ppt/presentation.xml', 'presentationml.presentation.main')}${ov('/ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster')}${ov('/ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout')}${ov('/ppt/theme/theme1.xml', 'theme')}${ct.join('')}</Types>`,
    '_rels/.rels': rel([['rId1', 'officeDocument', 'ppt/presentation.xml']]),
    'ppt/presentation.xml': HD + `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rM"/></p:sldMasterIdLst><p:sldIdLst>${d.slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rS${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${960 * E}" cy="${540 * E}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': rel([['rM', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rT', 'theme', 'theme/theme1.xml'], ...[...Array(N)].map((_, i) => ['rS' + (i + 1), 'slide', `slides/slide${i + 1}.xml`])]),
    'ppt/slideMasters/slideMaster1.xml': HD + `<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr>${fill(t.bg)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${GRP}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rel([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]),
    'ppt/slideLayouts/slideLayout1.xml': HD + `<p:sldLayout ${NS} type="blank"><p:cSld name="Blank"><p:spTree>${GRP}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rel([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]),
    'ppt/theme/theme1.xml': HD + `<a:theme xmlns:a="${A}" name="Shadow"><a:themeElements><a:clrScheme name="Shadow">${clr('dk1', t.ink)}${clr('lt1', t.bg)}${clr('dk2', t.ink)}${clr('lt2', t.bg)}${[1, 2, 3, 4, 5, 6].map(i => clr('accent' + i, t.acc)).join('')}${clr('hlink', t.acc)}${clr('folHlink', t.acc)}</a:clrScheme><a:fontScheme name="Shadow"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:minorFont></a:fontScheme><a:fmtScheme name="Shadow"><a:fillStyleLst>${gf.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${`<a:ln w="9525">${gf}</a:ln>`.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${gf.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`,
    ...files,
  });
}
// الاستيراد: النصوص والصور والأشكال المستطيلة ومواقعها. الحركات والمخططات لا تُستورد
export async function fromPptx(buf) {
  const z = await unzip(buf), pr = await z.xml('ppt/presentation.xml'); if (!pr) throw new Error('ليس ملف باوربوينت صالحاً');
  const all = (d, n) => d ? [...d.getElementsByTagName('*')].filter(e => e.localName === n) : [], one = (d, n) => all(d, n)[0], kid = (e, n) => e && [...e.children].find(c => c.localName === n), at = (e, n) => e && [...e.attributes].find(a => a.localName === n && a.name !== 'id')?.value;
  const path = (base, t) => { if (t.startsWith('/')) return t.slice(1); const o = base.split('/').slice(0, -1); for (const s of t.split('/')) s === '..' ? o.pop() : s !== '.' && o.push(s); return o.join('/'); };
  const rels = async p => { const o = {}, x = await z.xml(p.replace(/([^/]+)$/, '_rels/$1.rels')); for (const r of all(x, 'Relationship')) o[r.getAttribute('Id')] = { t: path(p, r.getAttribute('Target')), y: r.getAttribute('Type').split('/').pop() }; return o; };
  const sz = one(pr, 'sldSz'), W = +sz?.getAttribute('cx') || 12192000, H = +sz?.getAttribute('cy') || 6858000, k = Math.min(960 / W, 540 / H), ox = (960 - W * k) / 2, oy = (540 - H * k) / 2, pt = 12700 * k;
  const sch = {}, load = async (map, th) => { const c = one(await z.xml(th), 'clrScheme'); for (const e of c?.children || []) map[e.localName] = '#' + (at(e.firstElementChild, 'lastClr') || at(e.firstElementChild, 'val') || '000000'); Object.assign(map, { bg1: map.lt1, tx1: map.dk1, bg2: map.lt2, tx2: map.dk2 }); };
  const PR = await rels('ppt/presentation.xml'), th = Object.values(PR).find(r => r.y === 'theme'); if (th) await load(sch, th.t);
  const clr = e => { const f = kid(e, 'solidFill'), c = f?.firstElementChild; if (!c) return null; const v = c.localName === 'srgbClr' ? '#' + at(c, 'val') : c.localName === 'schemeClr' ? sch[at(c, 'val')] : null; return /^#[0-9a-f]{6}$/i.test(v || '') ? v.toLowerCase() : null; };
  const pos = s => { const x = one(kid(s, 'spPr'), 'xfrm'); if (!x) return null; const o = kid(x, 'off'), e = kid(x, 'ext'); return { x: Math.round(at(o, 'x') * k + ox), y: Math.round(at(o, 'y') * k + oy), w: Math.max(4, Math.round(at(e, 'cx') * k)), h: Math.max(2, Math.round(at(e, 'cy') * k)) }; };
  const bgOf = x => clr(one(kid(one(x, 'cSld'), 'bg'), 'bgPr')), slides = [];
  for (const id of all(pr, 'sldId').slice(0, 300)) {
    const rid = [...id.attributes].find(a => a.name.endsWith(':id'))?.value, p = PR[rid]?.t, x = p && await z.xml(p); if (!x) continue;
    const r = await rels(p), lp = Object.values(r).find(q => q.y === 'slideLayout')?.t, lx = lp && await z.xml(lp), mp = lp && Object.values(await rels(lp)).find(q => q.y === 'slideMaster')?.t, mx = mp && await z.xml(mp), els = [];
    const inh = (type, idx) => { for (const d of [lx, mx]) for (const s of all(d, 'sp')) { const ph = one(s, 'ph'); if (ph && ((idx && at(ph, 'idx') === idx) || (at(ph, 'type') || 'body').replace('ctrTitle', 'title') === type.replace('ctrTitle', 'title'))) { const q = pos(s); if (q) return q; } } return null; };
    for (const s of all(x, 'sp').concat(all(x, 'pic'))) {
      if (s.localName === 'pic') { const f = r[[...(one(s, 'blip')?.attributes || [])].find(a => a.localName === 'embed')?.value]?.t, m = /\.(png|jpe?g|gif)$/i.exec(f || ''), b = m && await z.bytes(f), q = pos(s); if (b && q) els.push({ k: 'i', ...q, v: `data:image/${m[1].toLowerCase().replace('jpg', 'jpeg')};base64,${b64(b)}` }); continue; }
      const ph = one(s, 'ph'), ty = ph ? at(ph, 'type') || 'body' : '', q = pos(s) || (ph && inh(ty, ph.getAttribute('idx'))) || { x: 60, y: /title/i.test(ty) ? 40 : 150, w: 840, h: /title/i.test(ty) ? 90 : 330 }; if (/^(dt|ftr|sldNum)$/.test(ty)) continue;
      const ps = all(kid(s, 'txBody'), 'p').map(e => ({ e, t: [...e.children].map(c => c.localName === 'br' ? '\n' : kid(c, 't')?.textContent || '').join('') })), v = ps.map(e => e.t).join('\n').replace(/\s+$/, ''), f = clr(kid(s, 'spPr'));
      if (f) els.push({ k: 'r', ...q, c: f }); if (!v.trim()) continue;
      const rp = one(kid(s, 'txBody'), 'rPr'), p0 = kid(ps.find(e => e.t)?.e, 'pPr'), ar = /[\u0600-\u06ff]/.test(v), al = { ctr: 'center', l: 'left', r: 'right' }[at(p0, 'algn')], ti = /title/i.test(ty), o = { k: 't', ...q, s: Math.round((+at(rp, 'sz') / 100 || (ti ? 40 : ty ? 24 : 18)) * pt), v, dir: ar ? 'rtl' : 'ltr' };
      if (at(rp, 'b') === '1' || ti) o.b = 1; if (at(rp, 'i') === '1') o.i = 1; if (al) o.al = al; else if (ty === 'ctrTitle' || ty === 'subTitle') o.al = 'center'; const c = clr(rp) || (ph || !f ? sch.tx1 : '#ffffff'); if (c && /^#[0-9a-f]{6}$/i.test(c)) o.c = c; if (kid(p0, 'buChar') || kid(p0, 'buAutoNum') || (ty === 'body' && !kid(p0, 'buNone') && ps.length > 1)) o.ul = 1; els.push(o);
    }
    slides.push({ bg: bgOf(x) || bgOf(lx) || bgOf(mx) || (/^#[0-9a-f]{6}$/i.test(sch.bg1 || '') ? sch.bg1 : '#ffffff'), els });
  }
  if (!slides.length) throw new Error('العرض فارغ'); return { theme: 'paper', fx: 'slide', slides };
}
