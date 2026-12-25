// تصدير واستيراد ملفات وورد
import { zip, unzip } from './zip.js';
import { esc, b64, clean } from './util.js';
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const HD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const hex = c => { const m = /rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)(?:[,/ ]+([\d.]+))?/.exec(c); if (m) return m[4] === '0' ? null : [1, 2, 3].map(i => (+m[i]).toString(16).padStart(2, '0')).join('').toUpperCase(); return /^#[0-9a-f]{6}$/i.test(c) ? c.slice(1).toUpperCase() : null; };
const BLOCK = /^(P|DIV|H1|H2|H3|UL|OL|LI|TABLE|BLOCKQUOTE|HR)$/;

export async function toDocx(html, dir) {
  const host = document.createElement('div'); host.innerHTML = html;
  const rtl0 = dir === 'rtl'; let maxW = 5700000; const media = {}, rels = []; let imgN = 0, listN = 1; const nums = [];
  for (const im of host.querySelectorAll('img')) await im.decode?.().catch(() => {});

  const rpr = (s, rtl) => `<w:rPr>${s.b ? '<w:b/><w:bCs/>' : ''}${s.i ? '<w:i/><w:iCs/>' : ''}${s.s ? '<w:strike/>' : ''}${s.c ? `<w:color w:val="${s.c}"/>` : ''}${s.z ? `<w:sz w:val="${s.z}"/><w:szCs w:val="${s.z}"/>` : ''}${s.u ? '<w:u w:val="single"/>' : ''}${s.h ? `<w:shd w:val="clear" w:color="auto" w:fill="${s.h}"/>` : ''}${s.v ? `<w:vertAlign w:val="${s.v}"/>` : ''}${rtl ? '<w:rtl/>' : ''}</w:rPr>`;
  const st = (e, s) => {
    const o = { ...s }, t = e.tagName, y = e.style;
    if (/^(B|STRONG|TH)$/.test(t) || y.fontWeight === 'bold' || +y.fontWeight >= 600) o.b = 1;
    if (y.fontWeight === 'normal' || y.fontWeight === '400') o.b = 0;
    if (/^(I|EM)$/.test(t) || y.fontStyle === 'italic') o.i = 1;
    if (t === 'U' || /underline/.test(y.textDecorationLine || y.textDecoration)) o.u = 1;
    if (/^(S|STRIKE|DEL)$/.test(t) || /line-through/.test(y.textDecorationLine || y.textDecoration)) o.s = 1;
    if (t === 'SUB') o.v = 'subscript'; if (t === 'SUP') o.v = 'superscript';
    const c = hex(y.color || e.getAttribute('color') || ''); if (c) o.c = c;
    const g = hex(y.backgroundColor || ''); if (g) o.h = g;
    const z = /^([\d.]+)(pt|px)$/.exec(y.fontSize); if (z) o.z = Math.round(z[1] * (z[2] === 'px' ? 1.5 : 2));
    return o;
  };
  const image = im => {
    const m = /^data:image\/(png|jpe?g|gif);base64,(.+)$/.exec(im.getAttribute('src') || ''); if (!m) return '';
    const n = ++imgN, ext = m[1] === 'jpg' ? 'jpeg' : m[1]; media[`word/media/image${n}.${ext}`] = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
    rels.push(`<Relationship Id="rImg${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${n}.${ext}"/>`);
    const w0 = im.naturalWidth || 600, h0 = im.naturalHeight || 400, pc = /^([\d.]+)%$/.exec(im.style.width);
    const w = Math.round((pc ? maxW * Math.min(100, pc[1]) / 100 : Math.min(maxW, w0 * 9525))), k = w / w0, hh = Math.round(h0 * k);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w}" cy="${hh}"/><wp:docPr id="${n}" name="Image ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="Image ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rImg${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${hh}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  const runs = (n, s, rtl) => {
    if (n.nodeType === 3) { const t = n.data.replace(/[\n\t ]+/g, ' '); return t ? `<w:r>${rpr(s, rtl)}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>` : ''; }
    if (n.nodeType !== 1) return '';
    if (n.tagName === 'BR') return '<w:r><w:br/></w:r>';
    if (n.tagName === 'IMG') return image(n);
    const o = st(n, s); return [...n.childNodes].map(c => runs(c, o, rtl)).join('');
  };
  const para = (nodes, s, x) => {
    while (nodes.length && nodes[nodes.length - 1].nodeName === 'BR') nodes = nodes.slice(0, -1);
    let j = ''; const al = x.al;
    // في الفقرات العربية معنى left/right معكوس داخل ملف وورد
    if (al === 'center') j = 'center'; else if (al === 'justify') j = 'both'; else if (al === 'left') j = x.rtl ? 'right' : 'left'; else if (al === 'right') j = x.rtl ? 'left' : 'right';
    return `<w:p><w:pPr>${x.style ? `<w:pStyle w:val="${x.style}"/>` : ''}${x.num ? `<w:numPr><w:ilvl w:val="${x.lvl}"/><w:numId w:val="${x.num}"/></w:numPr>` : ''}${x.hr ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="888888"/></w:pBdr>' : ''}${x.rtl ? '<w:bidi/>' : ''}${j ? `<w:jc w:val="${j}"/>` : ''}</w:pPr>${nodes.map(n => runs(n, s, x.rtl)).join('')}</w:p>`;
  };
  const blocks = (e, s, x) => {
    let out = '', buf = [];
    const flush = () => { if (buf.some(n => n.nodeType === 1 || n.data?.trim())) out += para(buf, s, x); buf = []; };
    for (const c of e.childNodes) {
      if (c.nodeType !== 1 || !BLOCK.test(c.tagName)) { buf.push(c); continue; }
      flush();
      const y = { ...x, al: c.style.textAlign || x.al, rtl: c.dir ? c.dir === 'rtl' : x.rtl }, t = c.tagName;
      if (t === 'HR') out += para([], s, { ...y, hr: 1 });
      else if (t === 'UL' || t === 'OL') {
        const id = listN++; nums.push([id, t === 'UL' ? 0 : 1]); const lvl = x.num ? x.lvl + 1 : 0;
        out += blocks(c, s, { ...y, num: id, lvl: Math.min(lvl, 8) });
      } else if (t === 'TABLE') out += table(c, s, y);
      else {
        if (/^H\d$/.test(t)) y.style = 'Heading' + t[1]; if (t === 'BLOCKQUOTE') y.style = 'Quote';
        out += [...c.children].some(k => BLOCK.test(k.tagName)) ? blocks(c, st(c, s), y) : para([...c.childNodes], st(c, s), y);
      }
    }
    flush(); return out;
  };
  const table = (t, s, x) => {
    const rows = [...t.rows], cols = Math.max(1, ...rows.map(r => [...r.cells].reduce((a, c) => a + c.colSpan, 0))), cw = Math.floor(9000 / cols), y = { ...x, num: 0, style: '', al: '' };
    return `<w:tbl><w:tblPr>${x.rtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${cw}"/>`.repeat(cols)}</w:tblGrid>${rows.map(r => `<w:tr>${[...r.cells].map(c => {
      const old = maxW; maxW = Math.max(300000, cw * c.colSpan * 635 - 150000); const bg = hex(c.style.backgroundColor || ''), inner = blocks(c, { ...st(c, s), h: null }, { ...y, al: c.style.textAlign });
      maxW = old;
      return `<w:tc><w:tcPr><w:tcW w:w="${cw * c.colSpan}" w:type="dxa"/>${c.colSpan > 1 ? `<w:gridSpan w:val="${c.colSpan}"/>` : ''}${bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>` : ''}</w:tcPr>${inner.endsWith('</w:p>') ? inner : inner + '<w:p/>'}</w:tc>`;
    }).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`;
  };
  const body = blocks(host, {}, { rtl: rtl0, lvl: 0 });
  const absn = (id, ol) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${[...Array(9)].map((_, l) => `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${ol ? 'decimal' : 'bullet'}"/><w:lvlText w:val="${ol ? `%${l + 1}.` : '•'}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (l + 1)}" w:hanging="360"/></w:pPr></w:lvl>`).join('')}</w:abstractNum>`;
  const hs = (n, z) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="${z}"/><w:szCs w:val="${z}"/></w:rPr></w:style>`;
  return zip({
    '[Content_Types].xml': HD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>',
    '_rels/.rels': HD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': HD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>${rels.join('')}</Relationships>`,
    'word/styles.xml': HD + `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US" w:bidi="ar-IQ"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="320" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${hs(1, 44)}${hs(2, 32)}${hs(3, 26)}<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="567"/></w:pPr><w:rPr><w:i/><w:iCs/></w:rPr></w:style></w:styles>`,
    'word/numbering.xml': HD + `<w:numbering ${NS}>${absn(0, 0)}${absn(1, 1)}${nums.map(([i, a]) => `<w:num w:numId="${i}"><w:abstractNumId w:val="${a}"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`,
    'word/document.xml': HD + `<w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/>${rtl0 ? '<w:bidi/>' : ''}</w:sectPr></w:body></w:document>`,
    ...media,
  });
}

export async function fromDocx(buf) {
  const z = await unzip(buf), doc = await z.xml('word/document.xml'); if (!doc) throw new Error('ليس ملف وورد صالحاً');
  const kid = (e, n) => e && [...e.children].find(c => c.localName === n), val = e => e && [...e.attributes].find(a => a.localName === 'val')?.value;
  const attr = (e, n) => e && [...e.attributes].find(a => a.localName === n)?.value, on = e => !!e && !/^(0|false|none)$/.test(val(e) || '');
  const rel = {}, rx = await z.xml('word/_rels/document.xml.rels'); if (rx) for (const r of rx.documentElement.children) rel[r.getAttribute('Id')] = r.getAttribute('Target');
  const heads = {}, sx = await z.xml('word/styles.xml');
  if (sx) for (const s of sx.documentElement.children) if (s.localName === 'style') { const m = /^(heading (\d)|title)$/i.exec(val(kid(s, 'name')) || ''); if (m) heads[attr(s, 'styleId')] = Math.min(3, +(m[2] || 1)); }
  const abs = {}, num = {}, nx = await z.xml('word/numbering.xml');
  if (nx) for (const n of nx.documentElement.children) {
    if (n.localName === 'abstractNum') abs[attr(n, 'abstractNumId')] = val(kid(kid(n, 'lvl'), 'numFmt'));
    if (n.localName === 'num') num[attr(n, 'numId')] = abs[val(kid(n, 'abstractNumId'))];
  }
  const HL = { yellow: '#fff176', green: '#a5f2a0', cyan: '#a0f0f0', magenta: '#f7a8f0', red: '#ff9a9a', blue: '#a8c4ff', lightGray: '#ddd' };
  let rtlN = 0, ltrN = 0;
  const run = async r => {
    const p = kid(r, 'rPr'); let t = '';
    for (const c of r.children) {
      if (c.localName === 't') t += esc(c.textContent); else if (c.localName === 'tab') t += '&emsp;'; else if (c.localName === 'br' || c.localName === 'cr') t += '<br>';
      else if (c.localName === 'drawing') {
        const bl = [...c.getElementsByTagName('*')].find(e => e.localName === 'blip'), tg = rel[attr(bl, 'embed')];
        if (tg) { const path = tg.startsWith('/') ? tg.slice(1) : 'word/' + tg, b = await z.bytes(path), x = /\.(png|jpe?g|gif|webp)$/i.exec(path); if (b && x) t += `<img src="data:image/${x[1].toLowerCase().replace('jpg', 'jpeg')};base64,${b64(b)}">`; }
      }
    }
    if (!t || !p) return t;
    const s = [], col = val(kid(p, 'color')), sz = +(val(kid(p, 'szCs')) || val(kid(p, 'sz')) || 0), hl = HL[val(kid(p, 'highlight'))], fill = attr(kid(p, 'shd'), 'fill');
    if (/^[0-9a-f]{6}$/i.test(col || '') && col !== '000000') s.push('color:#' + col);
    if (sz && sz !== 24 && sz !== 22) s.push(`font-size:${sz / 2}pt`);
    if (hl) s.push('background-color:' + hl); else if (/^[0-9a-f]{6}$/i.test(fill || '') && fill.toUpperCase() !== 'FFFFFF') s.push('background-color:#' + fill);
    if (s.length) t = `<span style="${s.join(';')}">${t}</span>`;
    if (on(kid(p, 'b')) || on(kid(p, 'bCs'))) t = `<b>${t}</b>`; if (on(kid(p, 'i'))) t = `<i>${t}</i>`; if (on(kid(p, 'u'))) t = `<u>${t}</u>`; if (on(kid(p, 'strike'))) t = `<s>${t}</s>`;
    return t;
  };
  const inl = async e => { let o = ''; for (const c of e.children) { if (c.localName === 'r') o += await run(c); else if (/^(hyperlink|ins|smartTag|sdt|sdtContent)$/.test(c.localName)) o += await inl(c); } return o; };
  const blk = async e => {
    let o = '', open = ''; const shut = () => { if (open) { o += `</${open}>`; open = ''; } };
    for (const c of e.children) {
      if (c.localName === 'p') {
        const p = kid(c, 'pPr'), t = await inl(c), bidi = on(kid(p, 'bidi')); if (t) bidi ? rtlN++ : ltrN++;
        const hd = heads[val(kid(p, 'pStyle'))], np = kid(p, 'numPr'), nid = np && val(kid(np, 'numId')); let j = val(kid(p, 'jc')), al = '';
        if (j === 'center') al = 'center'; else if (j === 'both') al = 'justify'; else if (/^(right|end)$/.test(j || '')) al = bidi ? 'left' : 'right'; else if (/^(left|start)$/.test(j || '') && 0) al = '';
        const a = (al ? ` style="text-align:${al}"` : '') + ` dir="${bidi ? 'rtl' : 'ltr'}"`;
        if (nid && nid !== '0' && !hd) { const w = num[nid] === 'bullet' ? 'ul' : 'ol'; if (open !== w) { shut(); o += `<${w}>`; open = w; } o += `<li${a}>${t}</li>`; }
        else { shut(); const g = hd ? 'h' + hd : 'p'; o += `<${g}${a}>${t || '<br>'}</${g}>`; }
      } else if (c.localName === 'tbl') {
        shut(); o += '<table><tbody>';
        for (const r of c.children) if (r.localName === 'tr') { o += '<tr>'; for (const d of r.children) if (d.localName === 'tc') { const pr = kid(d, 'tcPr'), sp = val(kid(pr, 'gridSpan')), f = attr(kid(pr, 'shd'), 'fill'); o += `<td${sp ? ` colspan="${+sp || 1}"` : ''}${/^[0-9a-f]{6}$/i.test(f || '') ? ` style="background-color:#${f}"` : ''}>${await blk(d)}</td>`; } o += '</tr>'; }
        o += '</tbody></table>';
      } else if (/^(sdt|sdtContent)$/.test(c.localName)) { shut(); o += await blk(c); }
    }
    shut(); return o;
  };
  const html = await blk(kid(doc.documentElement, 'body')), dir = rtlN >= ltrN ? 'rtl' : 'ltr';
  return { html: clean(html).replaceAll(` dir="${dir}"`, ''), dir };
}
