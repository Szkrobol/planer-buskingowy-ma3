// pdf.js - ściąga operatora jako PDF, budowana od zera (bez bibliotek).
// Fonty bazowe Helvetica (kodowanie WinAnsi), więc polskie znaki diakrytyczne,
// których nie ma w cp1252, są upraszczane do ASCII. Reszta tekstu zostaje bez zmian.

const PAGE_W = 595.28; // A4 w punktach
const PAGE_H = 841.89;
const MARGIN = 40;

const TRANSLIT = {
  ą: 'a', Ą: 'A', ć: 'c', Ć: 'C', ę: 'e', Ę: 'E', ł: 'l', Ł: 'L',
  ń: 'n', Ń: 'N', ś: 's', Ś: 'S', ź: 'z', Ź: 'Z', ż: 'z', Ż: 'Z',
  Ą̨: 'A', '„': '"', '”': '"', '’': "'", '‘': "'", '–': '-', '—': '-',
  '·': '-', '…': '...', '→': '->', '•': '-', '×': 'x', '≥': '>=', '≤': '<=',
};

export function pdfSafe(text) {
  let out = '';
  for (const ch of String(text)) {
    if (TRANSLIT[ch]) {
      out += TRANSLIT[ch];
      continue;
    }
    const code = ch.codePointAt(0);
    out += code <= 0xff ? ch : '?';
  }
  return out;
}

function escPdf(text) {
  return pdfSafe(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function encodeLatin1(str) {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) bytes[i] = str.charCodeAt(i) & 0xff;
  return bytes;
}

class Sheet {
  constructor() {
    this.pages = [];
    this.newPage();
  }

  newPage() {
    this.ops = [];
    this.y = PAGE_H - MARGIN;
    this.pages.push(this.ops);
  }

  ensure(space) {
    if (this.y - space < MARGIN) {
      this.newPage();
      return true;
    }
    return false;
  }

  text(text, options = {}) {
    const size = options.size || 10;
    const bold = Boolean(options.bold);
    const mono = Boolean(options.mono);
    const font = mono ? 'F3' : bold ? 'F2' : 'F1';
    const x = options.x !== undefined ? options.x : MARGIN;
    const gap = options.gap !== undefined ? options.gap : size * 1.55;
    this.ensure(gap);
    this.y -= gap;
    this.ops.push(`BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${this.y.toFixed(2)} Tm (${escPdf(text)}) Tj ET`);
  }

  space(height = 8) {
    this.ensure(height);
    this.y -= height;
  }

  rule() {
    this.ensure(8);
    this.y -= 6;
    this.ops.push(`0.7 G 0.6 w ${MARGIN} ${this.y.toFixed(2)} m ${(PAGE_W - MARGIN).toFixed(2)} ${this.y.toFixed(2)} l S`);
    this.y -= 2;
  }

  stream() {
    return this.ops.join('\n');
  }
}

/**
 * Buduje ściągę PDF dla operatora.
 * @param {object} state
 * @param {object} plan wynik buildPlan()
 * @param {{generatedAt?:string}} [options]
 * @returns {Uint8Array}
 */
export function buildCheatSheet(state, plan, options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const sheet = new Sheet();
  const stamp = generatedAt.replace('T', ' ').slice(0, 16);

  sheet.text('Planer buskingowy grandMA3', { size: 20, bold: true, gap: 28 });
  sheet.text('Sciaga operatora', { size: 13, gap: 20 });
  sheet.text(`Show: ${state.meta.showName}`, { size: 11, bold: true, gap: 18 });
  sheet.text(`Wersja MA3: ${state.meta.maVersion}   |   Wygenerowano: ${stamp} UTC`, { size: 9, gap: 15 });
  if (state.meta.operator) sheet.text(`Operator: ${state.meta.operator}`, { size: 9, gap: 15 });
  sheet.space(4);

  const universes = Object.entries(plan.perUniverse)
    .map(([u, used]) => `U${u}: ${used}/512`)
    .join('   ');
  sheet.text(`Patch: ${state.fixtures.length} fixtur, ${plan.totalChannels} kanalow  (${universes || 'brak'})`, { size: 9 });
  sheet.text(`Grupy: ${plan.groups.length}   Executory: ${plan.executors.length}   Strony: ${plan.pages.length}`, { size: 9 });
  sheet.space(6);

  sheet.text('GRUPY', { size: 12, bold: true, gap: 22 });
  sheet.rule();
  sheet.text('Nr  Nazwa                     Kanaly  Fixtury', { size: 8.5, mono: true, gap: 13 });
  for (const g of plan.groups) {
    const num = String(g.number).padEnd(6, ' ');
    const name = g.name.slice(0, 24).padEnd(26, ' ');
    sheet.text(`${num}${name}${String(g.channels).padEnd(8, ' ')}${g.members.join(', ')}`, { size: 9, mono: true, gap: 13 });
  }
  sheet.space(6);

  for (const page of plan.pages) {
    sheet.text(`STRONA ${page.number} - ${page.label}`, { size: 12, bold: true, gap: 22 });
    sheet.rule();
    sheet.text('Slot  Nazwa                    Warstwa     Funkcja  Grupa', { size: 8.5, mono: true, gap: 13 });
    for (const ex of page.executors) {
      const slot = String(ex.slot).padEnd(6, ' ');
      const name = ex.name.slice(0, 24).padEnd(25, ' ');
      const layer = ex.layerLabel.slice(0, 11).padEnd(12, ' ');
      const behavior = ex.behavior.padEnd(9, ' ');
      const group = ex.groupNumber === null ? '-' : `${ex.groupNumber} ${ex.target || ''}`;
      sheet.text(`${slot}${name}${layer}${behavior}${group}`, { size: 9, mono: true, gap: 13 });
    }
    sheet.space(4);
  }

  sheet.space(6);
  sheet.text('LEGENDA', { size: 12, bold: true, gap: 22 });
  sheet.rule();
  sheet.text('temp   - przycisk chwilowy: dziala tylko przy trzymaniu', { size: 9, gap: 13 });
  sheet.text('toggle - przelacznik: zostaje po puszczeniu', { size: 9, gap: 13 });
  sheet.text('flash  - blysk: pojedyncze uderzenie przy wcisnieciu', { size: 9, gap: 13 });
  sheet.space(4);
  sheet.text('Kolejnosc startu: wgraj plugin Lua, sprawdz grupy, potem strony i executery.', { size: 9 });
  sheet.text('Kolory przyciskow ustaw recznie - patrz tabela kolorow w pliku XML.', { size: 9 });
  sheet.text('PDF bez osadzonego fontu: polskie znaki diakrytyczne uproszczone do ASCII.', { size: 8 });

  // --- składanie pliku ---
  const pageCount = sheet.pages.length;
  const objects = [];
  const add = (content) => {
    objects.push(content);
    return objects.length;
  };

  const catalogId = add('');
  const pagesId = add('');
  const fontRegular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const fontMono = add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');

  const kids = [];
  for (const ops of sheet.pages) {
    const stream = ops.join('\n');
    const contentId = add(`<< /Length ${encodeLatin1(stream).length} >>\nstream\n${stream}\nendstream`);
    const pageId = add(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] ` +
        `/Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R /F3 ${fontMono} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    kids.push(`${pageId} 0 R`);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pageCount} >>`;

  let body = '%PDF-1.4\n';
  const offsets = [];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(encodeLatin1(body).length);
    body += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = encodeLatin1(body).length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    body += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return encodeLatin1(body);
}

/**
 * Lekki test struktury PDF: nagłówek, trailer, xref.
 * @param {Uint8Array} bytes
 */
export function checkPdf(bytes) {
  const text = Array.from(bytes.slice(0, 8)).map((b) => String.fromCharCode(b)).join('');
  const tail = Array.from(bytes.slice(-32)).map((b) => String.fromCharCode(b)).join('');
  const all = Array.from(bytes).map((b) => String.fromCharCode(b)).join('');
  return {
    ok: text.startsWith('%PDF-1.') && tail.includes('%%EOF') && all.includes('startxref'),
    header: text,
  };
}
