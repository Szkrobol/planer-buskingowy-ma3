// xml.js - generator opisu showfile'a w XML + parser sprawdzający poprawność składni.
// XML to przenośny opis struktury (grupy, strony, executery). Import bezpośredni do
// grandMA3 robi się z Lua - README opisuje różnicę.

function esc(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * @param {object} state
 * @param {object} plan wynik buildPlan()
 * @param {{generatedAt?:string}} [options]
 */
export function generateXml(state, plan, options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const out = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push(
    `<buskingPlan generator="planer-buskingowy-ma3" schemaVersion="1" maVersion="${esc(state.meta.maVersion)}" generated="${esc(generatedAt)}">`
  );
  out.push(`  <show name="${esc(state.meta.showName)}" operator="${esc(state.meta.operator || '')}"/>`);
  out.push(`  <patch universeChannels="512" totalChannels="${plan.totalChannels}">`);
  state.fixtures.forEach((f, i) => {
    const footprint = Math.max(1, f.channels) * Math.max(1, f.count);
    out.push(
      `    <fixture id="${i + 1}" name="${esc(f.name)}" type="${esc(f.type)}" mode="${esc(f.mode)}" ` +
        `channels="${f.channels}" count="${f.count}" universe="${f.universe}" address="${f.address}" footprint="${footprint}"/>`
    );
  });
  out.push('  </patch>');
  out.push('  <groups>');
  for (const g of plan.groups) {
    out.push(`    <group number="${g.number}" name="${esc(g.name)}" short="${esc(g.short)}" type="${esc(g.type)}" channels="${g.channels}">`);
    out.push(`      <members>${g.members.join(' ')}</members>`);
    out.push('    </group>');
  }
  out.push('  </groups>');
  out.push(`  <pages pageSize="${state.meta.pageSize}">`);
  for (const page of plan.pages) {
    out.push(`    <page number="${page.number}" label="${esc(page.label)}">`);
    for (const ex of page.executors) {
      out.push(
        `      <executor slot="${ex.slot}" name="${esc(ex.name)}" layer="${esc(ex.layerKey)}" ` +
          `group="${ex.groupNumber === null ? '' : ex.groupNumber}" control="${esc(ex.control)}" ` +
          `behavior="${esc(ex.behavior)}" color="${esc(ex.color)}"/>`
      );
    }
    out.push('    </page>');
  }
  out.push('  </pages>');
  out.push('</buskingPlan>');
  out.push('');
  return out.join('\n');
}

// --- parser sprawdzający poprawność (well-formedness) -------------------

const NAME_RE = /[A-Za-z_:][A-Za-z0-9._:-]*/y;

function countLines(text) {
  return (text.match(/\n/g) || []).length;
}

/**
 * Sprawdza, czy dokument XML jest poprawnie zbudowany.
 * Nie waliduje schematu (DTD), tylko składnię: znaczniki, atrybuty, encje.
 * @param {string} source
 * @returns {{ok:boolean, errors:Array<{line:number,message:string}>, root:string|null, elements:number}}
 */
export function validateXml(source) {
  const src = String(source || '');
  const errors = [];
  const stack = [];
  let root = null;
  let elements = 0;
  let i = 0;
  let line = 1;

  const fail = (message) => {
    errors.push({ line, message });
    return { ok: false, errors, root, elements };
  };

  const skipWs = () => {
    while (i < src.length && /\s/.test(src[i])) {
      if (src[i] === '\n') line += 1;
      i += 1;
    }
  };

  const readName = () => {
    NAME_RE.lastIndex = i;
    const m = NAME_RE.exec(src);
    if (!m) return null;
    i = NAME_RE.lastIndex;
    return m[0];
  };

  if (!src.trim()) return fail('Dokument jest pusty');

  skipWs();
  if (src.startsWith('<?xml', i)) {
    const end = src.indexOf('?>', i);
    if (end === -1) return fail('Nie zamknięta deklaracja <?xml ... ?>');
    line += countLines(src.slice(i, end));
    i = end + 2;
  }

  while (i < src.length) {
    skipWs();
    if (i >= src.length) break;

    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      if (end === -1) return fail('Nie zamknięty komentarz <!-- -->');
      if (src.slice(i + 4, end).includes('--')) return fail('Komentarz nie może zawierać "--"');
      line += countLines(src.slice(i, end));
      i = end + 3;
      continue;
    }

    if (src.startsWith('<?', i)) {
      const end = src.indexOf('?>', i + 2);
      if (end === -1) return fail('Nie zamknięta instrukcja przetwarzania <? ?>');
      line += countLines(src.slice(i, end));
      i = end + 2;
      continue;
    }

    if (src.startsWith('<![CDATA[', i)) {
      const end = src.indexOf(']]>', i);
      if (end === -1) return fail('Nie zamknięty blok CDATA');
      line += countLines(src.slice(i, end));
      i = end + 3;
      continue;
    }

    if (src.startsWith('</', i)) {
      i += 2;
      const name = readName();
      if (!name) return fail('Zamknięcie znacznika bez nazwy');
      skipWs();
      if (src[i] !== '>') return fail(`Zamknięcie </${name} bez ">"`);
      i += 1;
      const open = stack.pop();
      if (!open) return fail(`Zamknięcie </${name}>, ale żaden znacznik nie jest otwarty`);
      if (open !== name) return fail(`Niedopasowany znacznik: <${open}> zamknięty przez </${name}>`);
      continue;
    }

    if (src[i] === '<') {
      i += 1;
      const name = readName();
      if (!name) return fail('Znacznik bez nazwy');
      elements += 1;
      if (!stack.length && root === null) root = name;
      else if (!stack.length && root !== null) return fail(`Drugi element główny: <${name}>. Dokument może mieć tylko jeden.`);

      const attrs = new Set();
      // atrybuty
      for (;;) {
        skipWs();
        if (src.startsWith('/>', i)) {
          i += 2;
          break;
        }
        if (src[i] === '>') {
          i += 1;
          stack.push(name);
          break;
        }
        if (i >= src.length) return fail(`Nie zamknięty znacznik <${name}>`);
        const attr = readName();
        if (!attr) return fail(`Błędny atrybut w <${name}>: ${JSON.stringify(src.slice(i, i + 12))}`);
        if (attrs.has(attr)) return fail(`Powtórzony atrybut "${attr}" w <${name}>`);
        attrs.add(attr);
        skipWs();
        if (src[i] !== '=') return fail(`Atrybut "${attr}" w <${name}> bez znaku "="`);
        i += 1;
        skipWs();
        const quote = src[i];
        if (quote !== '"' && quote !== "'") return fail(`Wartość atrybutu "${attr}" w <${name}> bez cudzysłowu`);
        i += 1;
        const start = i;
        while (i < src.length && src[i] !== quote) {
          if (src[i] === '<') return fail(`Znak "<" w wartości atrybutu "${attr}" w <${name}>`);
          if (src[i] === '&') {
            const entity = /^&(amp|lt|gt|quot|apos|#\d+|#x[0-9A-Fa-f]+);/.exec(src.slice(i));
            if (!entity) return fail(`Niepoprawna encja w wartości atrybutu "${attr}" w <${name}>`);
            i += entity[0].length;
            continue;
          }
          if (src[i] === '\n') line += 1;
          i += 1;
        }
        if (i >= src.length) return fail(`Nie zamknięta wartość atrybutu "${attr}" w <${name}>`);
        if (i === start) {
          // pusta wartość jest dozwolona
        }
        i += 1;
      }
      continue;
    }

    // tekst
    if (src[i] === '&') {
      const entity = /^&(amp|lt|gt|quot|apos|#\d+|#x[0-9A-Fa-f]+);/.exec(src.slice(i));
      if (!entity) return fail('Niepoprawna encja w tekście');
      i += entity[0].length;
      continue;
    }
    if (src[i] === '>') return fail('Znak ">" w tekście poza sekcją CDATA');
    if (src[i] === '\n') line += 1;
    i += 1;
  }

  if (stack.length) {
    return fail(`Nie zamknięty znacznik <${stack[stack.length - 1]}>`);
  }
  if (!root) return fail('Brak elementu głównego');

  return { ok: errors.length === 0, errors, root, elements };
}
