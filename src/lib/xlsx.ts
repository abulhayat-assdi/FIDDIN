// Writes a real Excel file on the device: styled cells, fixed headings, filters and totals that add up again when a filter is used.
// A small writer of our own, so the app does not have to load a big library for it.
export type Look = 'text' | 'strong' | 'mute' | 'title' | 'sub' | 'head' | 'headRight' | 'date' | 'money' | 'moneyStrong' | 'qty' | 'pct' | 'total' | 'totalMoney' | 'totalQty' | 'part' | 'partRight';
export type Cell = string | number | null | undefined | { v: string | number | null; look?: Look; f?: string };
export type Sheet = { name: string; cols: number[]; rows: Cell[][]; heights?: Record<number, number>; freeze?: number; filter?: string; merges?: string[]; tall?: boolean };

/** Amounts below zero get looks of their own: Excel and Google Sheets do not agree on the minus sign in a format with lakh groups. */
const MINUS = ['money', 'moneyStrong', 'totalMoney'].flatMap((l) => ['', 'L', 'C'].map((g) => `${l}-${g}`));
const LOOKS: string[] = ['text', 'strong', 'mute', 'title', 'sub', 'head', 'headRight', 'date', 'money', 'moneyStrong', 'qty', 'pct', 'total', 'totalMoney', 'totalQty', 'part', 'partRight', ...MINUS];
const lookOf = (look: Look, v: unknown, lakh: boolean) => LOOKS.indexOf(typeof v === 'number' && v < 0 && MINUS.includes(`${look}-`) ? `${look}-${lakh ? (v <= -1e7 ? 'C' : v <= -1e5 ? 'L' : '') : ''}` : look);
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const letter = (i: number): string => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
/** Excel counts days from the end of 1899. */
export const serial = (iso: string) => Math.round(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / 86400000) + 25569;
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', MAIN = NS + 'spreadsheetml/2006/main', REL = NS + 'officeDocument/2006/relationships';

function styles(colour: string, lakh: boolean) {
  const c = 'FF' + colour.replace('#', '').toUpperCase(), tint = (t: number) => 'FF' + [1, 3, 5].map((i) => { const v = parseInt(colour.slice(i, i + 2), 16); return Math.round(v + (255 - v) * t).toString(16).padStart(2, '0'); }).join('').toUpperCase();
  const amount = lakh ? '[&gt;=10000000]##\\,##\\,##\\,##0.00;[&gt;=100000]##\\,##\\,##0.00;#,##0.00' : '#,##0.00';
  const fonts = ['<sz val="11"/><color rgb="FF15211D"/>', '<b/><sz val="11"/><color rgb="FF15211D"/>', '<sz val="11"/><color rgb="FF5F6B67"/>', '<b/><sz val="18"/><color rgb="FFFFFFFF"/>', '<sz val="11"/><color rgb="FF15211D"/>', '<b/><sz val="11"/><color rgb="FFFFFFFF"/>', `<b/><sz val="13"/><color rgb="${c}"/>`, '<sz val="11"/><color rgb="FFB3261E"/>', '<b/><sz val="11"/><color rgb="FFB3261E"/>'];
  const fills = [null, null, c, tint(0.88), tint(0.94)], line = '<color rgb="FFE1E6E4"/>', none = '<left/><right/><top/>';
  const borders = ['<left/><right/><top/><bottom/><diagonal/>', `${none}<bottom style="thin">${line}</bottom><diagonal/>`, `<left/><right/><top style="medium"><color rgb="${c}"/></top><bottom/><diagonal/>`, `${none}<bottom style="medium"><color rgb="${c}"/></bottom><diagonal/>`];
  const xf = (font: number, fill: number, border: number, fmt = 0, align = '') => `<xf numFmtId="${fmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${align}/></xf>`, right = ' horizontal="right"', left = ' horizontal="left"';
  const map: Record<string, string> = {
    text: xf(0, 0, 1), strong: xf(1, 0, 1), mute: xf(2, 0, 0), title: xf(3, 2, 0, 0, ' indent="1"'), sub: xf(4, 3, 0, 0, ' indent="1"'), head: xf(5, 2, 0), headRight: xf(5, 2, 0, 0, right), date: xf(0, 0, 1, 165, left), money: xf(0, 0, 1, 164), moneyStrong: xf(1, 0, 1, 164),
    qty: xf(0, 0, 1, 166), pct: xf(0, 0, 1, 167), total: xf(1, 4, 2), totalMoney: xf(1, 4, 2, 164), totalQty: xf(1, 4, 2, 166), part: xf(6, 0, 3), partRight: xf(1, 0, 3, 0, right),
  };
  ['', 'L', 'C'].forEach((g, i) => { map[`money-${g}`] = xf(7, 0, 1, 168 + i); map[`moneyStrong-${g}`] = xf(8, 0, 1, 168 + i); map[`totalMoney-${g}`] = xf(8, 4, 2, 168 + i); });
  return `${HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="7"><numFmt numFmtId="164" formatCode="${amount}"/><numFmt numFmtId="165" formatCode="d\\ mmm\\ yyyy"/><numFmt numFmtId="166" formatCode="#,##0.###"/><numFmt numFmtId="167" formatCode="0.##&quot;%&quot;"/><numFmt numFmtId="168" formatCode="#,##0.00"/><numFmt numFmtId="169" formatCode="##\\,##\\,##0.00"/><numFmt numFmtId="170" formatCode="##\\,##\\,##\\,##0.00"/></numFmts>`
    + `<fonts count="${fonts.length}">${fonts.map((f) => `<font>${f}<name val="Calibri"/><family val="2"/></font>`).join('')}</fonts>`
    + `<fills count="${fills.length}">${fills.map((f, i) => `<fill><patternFill patternType="${f ? 'solid' : i ? 'gray125' : 'none'}"${f ? `><fgColor rgb="${f}"/><bgColor indexed="64"/></patternFill>` : '/>'}</fill>`).join('')}</fills>`
    + `<borders count="${borders.length}">${borders.map((b) => `<border>${b}</border>`).join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
    + `<cellXfs count="${LOOKS.length}">${LOOKS.map((l) => map[l]).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

function sheetXml(s: Sheet, first: boolean, lakh: boolean, word: (t: string) => number) {
  const out: string[] = [];
  s.rows.forEach((row, r) => {
    const cells = row.map((x, c) => {
      if (x === undefined) return '';
      const o = x !== null && typeof x === 'object' ? x : { v: x }, at = `${letter(c)}${r + 1}`, look = ` s="${lookOf((o as { look?: Look }).look || 'text', o.v, lakh)}"`, f = (o as { f?: string }).f, v = o.v;
      if (f) return `<c r="${at}"${look}><f>${esc(f)}</f><v>${typeof v === 'number' ? v : 0}</v></c>`;
      if (v === null || v === '') return `<c r="${at}"${look}/>`;
      return typeof v === 'number' ? `<c r="${at}"${look}><v>${v}</v></c>` : `<c r="${at}"${look} t="s"><v>${word(v)}</v></c>`;
    }).join(''), h = s.heights?.[r];
    if (cells || h) out.push(`<row r="${r + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cells}</row>`);
  });
  const pane = s.freeze ? `<pane ySplit="${s.freeze}" topLeftCell="A${s.freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${s.freeze + 1}" sqref="A${s.freeze + 1}"/>` : '';
  return `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0"${first ? ' tabSelected="1"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/>`
    + `<cols>${s.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${out.join('')}</sheetData>${s.filter ? `<autoFilter ref="${s.filter}"/>` : ''}${s.merges?.length ? `<mergeCells count="${s.merges.length}">${s.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}`
    + `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${s.tall ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;A&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter></worksheet>`;
}

/* ---------- the zip an .xlsx file is ---------- */
const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc(b: Uint8Array) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
async function squeeze(b: Uint8Array): Promise<Uint8Array | null> {
  try { const s = new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()); } catch { return null; } // older phones: stored as it is
}
async function zip(files: [string, string][]): Promise<Blob> {
  const text = new TextEncoder(), parts: BlobPart[] = [], index: Uint8Array[] = []; let at = 0;
  for (const [name, body] of files) {
    const n = text.encode(name), raw = text.encode(body), small = await squeeze(raw), data = small || raw, h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)), sum = crc(raw), way = small ? 8 : 0;
    // 0x5c21: 1 January 2026, so the same figures always give the same file
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(8, way, true); h.setUint16(12, 0x5c21, true); h.setUint32(14, sum, true); h.setUint32(18, data.length, true); h.setUint32(22, raw.length, true); h.setUint16(26, n.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(10, way, true); c.setUint16(14, 0x5c21, true); c.setUint32(16, sum, true); c.setUint32(20, data.length, true); c.setUint32(24, raw.length, true); c.setUint16(28, n.length, true); c.setUint32(42, at, true);
    parts.push(h.buffer, n as BlobPart, data as BlobPart); index.push(new Uint8Array(c.buffer), n); at += 30 + n.length + data.length;
  }
  const size = index.reduce((t, x) => t + x.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...(index as BlobPart[]), e.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Excel allows 31 letters and no []:*?/\ in a sheet name, and no name twice. */
function names(sheets: Sheet[]) { const seen = new Set<string>(); return sheets.map((s) => { const base = s.name.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Sheet'; let n = base; for (let i = 2; seen.has(n.toLowerCase()); i++) n = `${base.slice(0, 28)} ${i}`; seen.add(n.toLowerCase()); return n; }); }
export async function workbook(sheets: Sheet[], o: { colour: string; lakh: boolean; title: string; by: string }): Promise<Blob> {
  const words = new Map<string, number>(); let uses = 0; const word = (t: string) => { uses++; let i = words.get(t); if (i === undefined) words.set(t, (i = words.size)); return i; };
  const pages = sheets.map((s, i) => sheetXml(s, !i, o.lakh, word)), n = names(sheets), q = (t: string) => `'${t.replace(/'/g, "''")}'`;
  const defined = sheets.flatMap((s, i) => [s.filter && `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(q(n[i]))}!${s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>`, s.freeze && `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${esc(q(n[i]))}!$${s.freeze}:$${s.freeze}</definedName>`]).filter(Boolean).join('');
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', pack = 'application/vnd.openxmlformats-package.';
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="${pack}relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${type}sharedStrings+xml"/><Override PartName="/docProps/core.xml" ContentType="${pack}core-properties+xml"/>${pages.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="${NS}package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', `${HEAD}<cp:coreProperties xmlns:cp="${NS}package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(o.title)}</dc:title><dc:creator>${esc(o.by)}</dc:creator></cp:coreProperties>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000" tabRatio="850"/></bookViews><sheets>${n.map((x, i) => `<sheet name="${esc(x)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${defined ? `<definedNames>${defined}</definedNames>` : ''}</workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${NS}package/2006/relationships">${n.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n.length + 1}" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId${n.length + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ['xl/styles.xml', styles(o.colour, o.lakh)],
    ...pages.map((x, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, x]),
    ['xl/sharedStrings.xml', `${HEAD}<sst xmlns="${MAIN}" count="${uses}" uniqueCount="${words.size}">${[...words.keys()].map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('')}</sst>`],
  ]);
}
