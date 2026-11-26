// Word (.docx) atzinuma melnraksta ģenerēšana pārlūkā, bez interneta un bāzēm.
// .docx ir ZIP arhīvs ar XML failiem; šeit ir minimāls ZIP rakstītājs (bez saspiešanas).

import { GENERAL_FIELDS } from './template.js';
import { noteText, fmtDate } from './report.js';

// ---------- ZIP ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 nosaukumi
    local.setUint16(8, 0, true); // bez saspiešanas
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    chunks.push(local.buffer, name, data);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(cd.buffer, name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, c) => s + c.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

// ---------- WordprocessingML palīgi ----------

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  // XML neatļautās kontrolrakstzīmes (var ielīst no kopēta teksta)
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

function run(text, { b, i, sz, color } = {}) {
  const props = [b && '<w:b/>', i && '<w:i/>', color && `<w:color w:val="${color}"/>`, sz && `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`]
    .filter(Boolean).join('');
  // Rindu pārnesumi tekstā → <w:br/>
  const body = String(text ?? '').split('\n').map(t => `<w:t xml:space="preserve">${esc(t)}</w:t>`).join('<w:br/>');
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${body}</w:r>`;
}

function para(content, { align, style, spacingAfter, keepNext } = {}) {
  const props = [
    style && `<w:pStyle w:val="${style}"/>`,
    keepNext && '<w:keepNext/>',
    spacingAfter != null && `<w:spacing w:after="${spacingAfter}"/>`,
    align && `<w:jc w:val="${align}"/>`,
  ].filter(Boolean).join('');
  const runs = typeof content === 'string' ? run(content) : content.join('');
  return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${runs}</w:p>`;
}

function cell(paras, width, { shade, span } = {}) {
  const props = [
    `<w:tcW w:w="${width}" w:type="dxa"/>`,
    span && `<w:gridSpan w:val="${span}"/>`,
    shade && `<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>`,
  ].filter(Boolean).join('');
  const body = (Array.isArray(paras) ? paras : [paras]).map(p => (p.startsWith('<w:p') ? p : para(p, { spacingAfter: 0 }))).join('');
  return `<w:tc><w:tcPr>${props}</w:tcPr>${body}</w:tc>`;
}

function table(widths, rows) {
  const border = '<w:top w:val="single" w:sz="4" w:color="808080"/><w:left w:val="single" w:sz="4" w:color="808080"/><w:bottom w:val="single" w:sz="4" w:color="808080"/><w:right w:val="single" w:sz="4" w:color="808080"/><w:insideH w:val="single" w:sz="4" w:color="808080"/><w:insideV w:val="single" w:sz="4" w:color="808080"/>';
  return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>`
    + `<w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
    + rows.map(r => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r}</w:tr>`).join('')
    + '</w:tbl>';
}

const EMU_PER_CM = 360000;

function image(relId, docPrId, w, h, maxWcm = 15, maxHcm = 11) {
  const scale = Math.min(maxWcm * EMU_PER_CM / w, maxHcm * EMU_PER_CM / h);
  const cx = Math.round(w * scale), cy = Math.round(h * scale);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${docPrId}" name="Foto ${docPrId}"/>`
    + '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
    + `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="foto${docPrId}.jpg"/><pic:cNvPicPr/></pic:nvPicPr>`
    + `<pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
    + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>`
    + '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
}

// ---------- Atzinuma saturs ----------

const COLS = [800, 6600, 1900]; // Nr. | apraksts | nolietojums (kopā ~16,4 cm)
const GREY = 'E7E6E6';

function caption(text) {
  return para([run(text, { i: true, sz: 16, color: '595959' })], { align: 'center', spacingAfter: 120 });
}

function underlineLine(value, label) {
  return para([run(value || ' ', { b: !!value })], { align: 'center', spacingAfter: 0 })
    + para('__________________________________________________________________________', { align: 'center', spacingAfter: 0 })
    + caption(label);
}

export async function buildDocx(report) {
  const { survey: s, chapters, photos } = report;
  const body = [];

  body.push(underlineLine(s.inspector, '(apsekotājs un tā rekvizīti – licences vai sertifikāta numurs, adrese, tālruņa numurs, e-pasta adrese)'));
  body.push(para([run('Tehniskās apsekošanas atzinums', { b: true, sz: 32 })], { align: 'center', spacingAfter: 240 }));
  body.push(underlineLine([s.name, s.cadastre, s.address].filter(Boolean).join(', '), '(būves nosaukums, kadastra numurs un adrese)'));
  body.push(underlineLine(s.client, '(pasūtītājs, līguma datums un numurs)'));
  body.push(underlineLine(s.task, '(apsekošanas uzdevums, tā izsniegšanas datums)'));
  body.push(para(`Atzinums izsniegts ${fmtDate(s.issuedDate) || '________.gada _____.______________'} ${s.issuedTo || ''}`, { spacingAfter: 0 }));
  body.push(caption('(fiziskās personas vārds un uzvārds vai juridiskās personas nosaukums)'));

  // 1. Vispārīgas ziņas
  body.push(para([run('1. Vispārīgas ziņas par būvi', { b: true, sz: 24 })], { keepNext: true, spacingAfter: 120 }));
  body.push(table([800, 4300, 4200], GENERAL_FIELDS.map(([nr, label]) =>
    cell(nr, 800) + cell(label, 4300) + cell([para([run(s.general?.[nr] || '', { b: true })], { spacingAfter: 0 })], 4200))));

  // 2.–6. sadaļas: tikai apsekotās daļas
  for (const ch of chapters) {
    body.push(para('', { spacingAfter: 0 }));
    body.push(para([run(`${ch.nr}. ${ch.title}`, { b: true, sz: 24 })], { keepNext: true, spacingAfter: 120 }));
    const rows = [
      cell([para([run('Nr.', { b: true, sz: 18 })], { spacingAfter: 0 })], COLS[0], { shade: GREY })
      + cell([para([run('Apsekošanas objekta nosaukums. Īss konstatēto bojājumu un to cēloņu apraksts, tehniskā stāvokļa novērtējums. Atbilstība normatīvo aktu prasībām', { b: true, sz: 18 })], { spacingAfter: 0 })], COLS[1], { shade: GREY })
      + cell([para([run('Tehniskais nolietojums (%)', { b: true, sz: 18 })], { align: 'center', spacingAfter: 0 })], COLS[2], { shade: GREY }),
    ];
    for (const it of ch.items) {
      const paras = [para([run(it.name, { b: true })], { spacingAfter: 60 })];
      for (const n of it.notes) paras.push(para(noteText(n), { spacingAfter: 60 }));
      if (it.worst) paras.push(para([run(`Kopējais tehniskais stāvoklis: ${it.worst.label.toLowerCase()}.`, { i: true })], { spacingAfter: 0 }));
      rows.push(cell(`${it.nr}.`, COLS[0]) + cell(paras, COLS[1]) + cell([para(it.wear !== '' ? `${it.wear}` : '', { align: 'center', spacingAfter: 0 })], COLS[2]));
    }
    body.push(table(COLS, rows));
  }

  // 7. Kopsavilkums
  body.push(para('', { spacingAfter: 0 }));
  body.push(para([run('7. Kopsavilkums', { b: true, sz: 24 })], { keepNext: true, spacingAfter: 120 }));
  body.push(table([800, 8500], [
    cell('7.1.', 800) + cell([para([run('būves tehniskais nolietojums', { b: true })], { spacingAfter: 60 }), para(s.summaryWear || '', { spacingAfter: 0 })], 8500),
    cell('7.2.', 800) + cell([para([run('secinājumi un ieteikumi', { b: true })], { spacingAfter: 60 }), para(s.summaryConclusions || '', { spacingAfter: 0 })], 8500),
  ]));

  body.push(para('', { spacingAfter: 240 }));
  body.push(para(`Tehniskā apsekošana veikta ${fmtDate(s.date) || '_______.gada _____.________________'}`, { spacingAfter: 480 }));
  body.push(para('__________________________________________', { spacingAfter: 0 }));
  body.push(caption('(izpildītāja paraksts un spiedogs (vārds, uzvārds, sertifikāta numurs))'));
  body.push(para('Z.v.', { spacingAfter: 480 }));
  body.push(para('__________________________________________', { spacingAfter: 0 }));
  body.push(caption('(juridiskās personas vadītāja vārds, uzvārds un paraksts)'));

  // Pielikums: fotofiksācija
  const media = [];
  const rels = [];
  if (photos.length) {
    body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    body.push(para([run('Pielikums. Fotofiksācija', { b: true, sz: 28 })], { align: 'center', spacingAfter: 240 }));
    for (const p of photos) {
      const relId = `rIdImg${p.num}`;
      media.push({ name: `word/media/foto${p.num}.jpg`, data: new Uint8Array(await p.blob.arrayBuffer()) });
      rels.push(`<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/foto${p.num}.jpg"/>`);
      body.push(para([image(relId, p.num, p.w, p.h)], { align: 'center', keepNext: true, spacingAfter: 60 }));
      const text = [`Foto Nr. ${p.num}.`, `${p.sectionNr}.`, p.note.element, p.caption].filter(Boolean).join(' ');
      body.push(para([run(text, { i: true, sz: 18 })], { align: 'center', spacingAfter: 240 }));
    }
  }

  const sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr>';
  const documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'
    + `<w:body>${body.join('')}${sect}</w:body></w:document>`;

  return zip([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/_rels/document.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${rels.join('')}</Relationships>` },
    { name: 'word/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="lv-LV"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>' },
    { name: 'word/document.xml', data: documentXml },
    ...media,
  ]);
}
