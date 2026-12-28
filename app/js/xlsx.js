// Writes a real .xlsx workbook: right-to-left sheet, true dates and times, live totals.
import { parseDay, parseTime, weekday, toMinutes, toAcademic, totals, slashDate, isoDay, roundingNote } from './hours.js';

// ---------- zip (stored, no compression) ----------

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(files, when = new Date()) {
  const enc = new TextEncoder();
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const parts = [], central = [];
  let offset = 0;
  for (const [name, content] of files) {
    const n = enc.encode(name), data = typeof content === 'string' ? enc.encode(content) : content, crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true); head.setUint16(8, 0, true);
    head.setUint16(10, time, true); head.setUint16(12, date, true); head.setUint32(14, crc, true);
    head.setUint32(18, data.length, true); head.setUint32(22, data.length, true); head.setUint16(26, n.length, true);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint16(12, time, true); cen.setUint16(14, date, true); cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true); cen.setUint16(28, n.length, true); cen.setUint32(42, offset, true);
    parts.push(new Uint8Array(head.buffer), n, data);
    central.push(new Uint8Array(cen.buffer), n);
    offset += 30 + n.length + data.length;
  }
  const size = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

// ---------- sheet ----------

/** Text that is safe inside XML: control characters and broken surrogates are dropped. */
export const xml = s => String(s)
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, m => (m.length === 2 ? m : ''))
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const serial = iso => { const d = parseDay(iso); return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 86400000); };
const colName = i => String.fromCharCode(65 + i);
const two = n => Math.round(n * 100) / 100;

// Style ids match the order of <cellXfs> below.
const S = { plain: 0, title: 1, label: 2, value: 3, head: 4, cell: 5, date: 6, time: 7, span: 8, hours: 9, wrap: 10, totalLabel: 11, totalHours: 12, big: 13, center: 14, longHours: 15, name: 16 };

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="hh:mm"/><numFmt numFmtId="166" formatCode="[h]:mm"/></numFmts>
<fonts count="5"><font><sz val="11"/><color rgb="FF1B1B1B"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="18"/><color rgb="FF1B1B1B"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FF1B1B1B"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="13"/><color rgb="FF1B1B1B"/><name val="Arial"/><family val="2"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1B1B1B"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF5C400"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFAF5DE"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFDDD5B0"/></bottom><diagonal/></border><border><left/><right/><top style="medium"><color rgb="FF1B1B1B"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="17">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="0" fillId="4" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" readingOrder="2"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" readingOrder="2"/></xf>
<xf numFmtId="2" fontId="2" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

export const MODE_LABEL = { academic: 'שעות אקדמיות', regular: 'שעות רגילות', window: 'משעה עד שעה' };

const COLUMNS = [
  ['תאריך', 13], ['יום', 12], ['משעה', 9], ['עד שעה', 9], ['זמן רגיל (שעות:דקות)', 14], ['שעות אקדמיות', 12],
  ['אופן הדיווח', 16], ['עיגול', 13], ['נושא', 28], ['מקום', 24], ['הערות', 44],
];
const HOURS_COL = 5;

/** @param {object} state one volunteering @param {Array} reports oldest first */
export function buildXlsx(state, reports, { name = '', now = new Date() } = {}) {
  const strings = [], index = new Map();
  let uses = 0;
  const str = s => { uses++; const k = String(s); if (!index.has(k)) { index.set(k, strings.length); strings.push(k); } return index.get(k); };
  const rows = [], merges = [];
  const cell = (r, c, value, style, formula) => {
    const ref = `${colName(c)}${r}`;
    if (formula) return `<c r="${ref}" s="${style}"><f>${xml(formula)}</f><v>${value}</v></c>`;
    if (value === null || value === undefined || value === '') return `<c r="${ref}" s="${style}"/>`;
    return typeof value === 'number' ? `<c r="${ref}" s="${style}"><v>${value}</v></c>` : `<c r="${ref}" s="${style}" t="s"><v>${str(value)}</v></c>`;
  };
  const row = (r, cells, height) => rows.push(`<row r="${r}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.join('')}</row>`);

  const t = totals(state);
  const summary = [
    ...[['שם', name], ['התנדבות', state.name]].filter(([, value]) => value),
    ['הופק בתאריך', slashDate(isoDay(now))],
    ['יעד (שעות אקדמיות)', state.goal],
    ['נצברו לפני הדיווחים', state.initial],
  ];
  const headRow = 1 + summary.length + 3 + 2;           // title, summary, three live totals, a blank line
  const first = headRow + 1, last = headRow + Math.max(1, reports.length), totalRow = last + 1;
  const sumRef = `${colName(HOURS_COL)}${totalRow}`;
  const goalRow = 1 + summary.length - 1, initialRow = 1 + summary.length;

  row(1, [cell(1, 0, 'דוח שעות התנדבות', S.title)], 30);
  merges.push('A1:F1');
  let r = 2;
  const line = (label, value, style, formula) => {
    const lines = typeof value === 'string' ? Math.ceil(value.length / 34) : 1;
    row(r, [cell(r, 0, label, S.label), cell(r, 1, null, S.label), cell(r, 2, value, style, formula), ...[3, 4, 5].map(c => cell(r, c, null, style))], 4 + lines * 15);
    merges.push(`A${r}:B${r}`, `C${r}:F${r}`);
    r++;
  };
  summary.forEach(([label, value]) => line(label, value, typeof value === 'string' ? S.name : S.value));
  line('סך הדיווחים', two(t.reported), S.value, sumRef);
  line('סה״כ שעות אקדמיות', two(t.done), S.big, `ROUND(C${initialRow}+${sumRef},2)`);
  line('נותרו עד היעד', two(t.left), S.value, `MAX(0,ROUND(C${goalRow}-C${r - 1},2))`);

  row(headRow, COLUMNS.map(([label], c) => cell(headRow, c, label, S.head)), 34);
  reports.forEach((rep, i) => {
    const n = first + i, win = rep.mode === 'window';
    const lines = Math.max(1, ...[[rep.subject, 26], [rep.place, 22], [rep.notes, 42]].map(([s, w]) => s.split('\n').reduce((k, l) => k + Math.max(1, Math.ceil(l.length / w)), 0)));
    row(n, [
      rep.date ? cell(n, 0, serial(rep.date), S.date) : cell(n, 0, 'ללא תאריך', S.center),
      cell(n, 1, rep.date ? weekday(rep.date) : '', S.center),
      cell(n, 2, win ? parseTime(rep.start) / 1440 : null, S.time),
      cell(n, 3, win ? parseTime(rep.end) / 1440 : null, S.time),
      cell(n, 4, Math.round(rep.minutes ?? toMinutes(rep.hours)) / 1440, S.span),
      cell(n, HOURS_COL, rep.hours, Number.isInteger(Math.round(rep.hours * 1e6) / 1e4) ? S.hours : S.longHours),
      cell(n, 6, MODE_LABEL[rep.mode], S.center),
      cell(n, 7, rep.mode === 'academic' ? '' : roundingNote(rep) || 'ללא עיגול', S.center),
      cell(n, 8, rep.subject, S.wrap), cell(n, 9, rep.place, S.wrap), cell(n, 10, rep.notes, S.wrap),
    ], Math.min(300, 6 + lines * 15));
  });
  if (!reports.length) { row(first, [cell(first, 0, 'עוד אין דיווחים', S.cell), ...COLUMNS.slice(1).map((_, c) => cell(first, c + 1, null, S.cell))]); }
  row(totalRow, COLUMNS.map((_, c) => (c === 0 ? cell(totalRow, 0, 'סך הדיווחים', S.totalLabel)
    : c === HOURS_COL ? cell(totalRow, c, two(toAcademic(reports.reduce((s, x) => s + toMinutes(x.hours), 0))), S.totalHours, `ROUND(SUM(${colName(HOURS_COL)}${first}:${colName(HOURS_COL)}${last}),2)`)
      : cell(totalRow, c, null, S.totalLabel))), 24);

  const lastCol = colName(COLUMNS.length - 1);
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${lastCol}${totalRow}"/><sheetViews><sheetView rightToLeft="1" showGridLines="0" tabSelected="1" workbookViewId="0"><pane ySplit="${headRow}" topLeftCell="A${first}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${first}" sqref="A${first}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols>${COLUMNS.map(([, w], i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${reports.length ? `<autoFilter ref="A${headRow}:${lastCol}${last}"/>` : ''}<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;

  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const M = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const filter = reports.length ? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'דיווחים'!$A$${headRow}:$${lastCol}$${last}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'דיווחים'!$${headRow}:$${headRow}</definedName></definedNames>` : '';
  const stampIso = now.toISOString().replace(/\.\d+Z$/, 'Z');
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${M}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${M}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${M}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${M}.sharedStrings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="${P}/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', `${X}<cp:coreProperties xmlns:cp="${P}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(['דוח שעות התנדבות', state.name].filter(Boolean).join(' - '))}</dc:title><dc:creator>${xml(name || 'בשעה טובה')}</dc:creator><dc:language>he-IL</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${stampIso}</dcterms:created></cp:coreProperties>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/></bookViews><sheets><sheet name="דיווחים" sheetId="1" r:id="rId1"/></sheets>${filter}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId3" Type="${R}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ['xl/sharedStrings.xml', () => `${X}<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${uses}" uniqueCount="${strings.length}">${strings.map(s => `<si><t xml:space="preserve">${xml(s)}</t></si>`).join('')}</sst>`],
    ['xl/worksheets/sheet1.xml', sheet],
  ].map(([n, c]) => [n, typeof c === 'function' ? c() : c]), now);
}
