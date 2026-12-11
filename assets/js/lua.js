// lua.js - generator pluginu Lua dla grandMA3 + własny walidator składni.
// Walidator nie jest kompilatorem: sprawdza nawiasy, łańcuchy znaków i parowanie
// słów kluczowych bloków. Wystarcza, żeby złapać literówkę przed wgraniem na konsolę.

function esc(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
}

export function hexToRgb(hex) {
  const clean = String(hex || '#ffffff').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return [r, g, b];
}

function luaColor(hex) {
  const [r, g, b] = hexToRgb(hex);
  return `{ ${(r / 255).toFixed(2)}, ${(g / 255).toFixed(2)}, ${(b / 255).toFixed(2)} }`;
}

function luaList(numbers) {
  return `{ ${numbers.join(', ')} }`;
}

/**
 * Generuje plugin Lua. Struktura: CONFIG (dane) + funkcje pomocnicze + main().
 * @param {object} state
 * @param {object} plan wynik buildPlan()
 * @param {{generatedAt?:string}} [options]
 */
export function generateLua(state, plan, options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const lines = [];

  lines.push('--[[');
  lines.push('  Planer buskingowy grandMA3 - warstwa buskingowa');
  lines.push(`  Show: ${state.meta.showName}`);
  lines.push(`  Wersja MA3: ${state.meta.maVersion}`);
  if (state.meta.operator) lines.push(`  Operator: ${state.meta.operator}`);
  lines.push(`  Wygenerowano: ${generatedAt}`);
  lines.push('');
  lines.push('  Plik wygenerowany automatycznie przez planer-buskingowy-ma3.');
  lines.push('  Przed uruchomieniem: sprawdź patch, numery grup i stron executorów.');
  lines.push('  Funkcje przycisków (temp / toggle / flash) ustawia się na konsoli -');
  lines.push('  na końcu uruchomienia plugin wypisze listę, czego dotyczy.');
  lines.push(']]');
  lines.push('');
  lines.push('local CONFIG = {');
  lines.push(`  showName = "${esc(state.meta.showName)}",`);
  lines.push(`  maVersion = "${esc(state.meta.maVersion)}",`);
  lines.push(`  pageSize = ${state.meta.pageSize},`);
  lines.push('  groups = {');
  for (const g of plan.groups) {
    lines.push(`    { number = ${g.number}, name = "${esc(g.name)}", short = "${esc(g.short)}", members = ${luaList(g.members)} },`);
  }
  lines.push('  },');
  lines.push('  executors = {');
  for (const e of plan.executors) {
    const group = e.groupNumber === null ? 'nil' : String(e.groupNumber);
    lines.push(
      `    { page = ${e.page}, slot = ${e.slot}, name = "${esc(e.name)}", group = ${group}, ` +
        `control = "${esc(e.control)}", behavior = "${esc(e.behavior)}", color = ${luaColor(e.color)} },`
    );
  }
  lines.push('  },');
  lines.push('  pages = {');
  for (const p of plan.pages) {
    lines.push(`    { number = ${p.number}, label = "${esc(p.label)}" },`);
  }
  lines.push('  },');
  lines.push('}');
  lines.push('');
  lines.push('local function emit(command)');
  lines.push('  Cmd(command)');
  lines.push('end');
  lines.push('');
  lines.push('local function label(target, name)');
  lines.push('  emit("Label " .. target .. " \\"" .. name .. "\\"")');
  lines.push('end');
  lines.push('');
  lines.push('-- Grupy: jeden typ fixture\'a = jedna grupa.');
  lines.push('local function makeGroups()');
  lines.push('  for _, group in ipairs(CONFIG.groups) do');
  lines.push('    emit("Store Group " .. group.number .. " /overwrite")');
  lines.push('    label("Group " .. group.number, group.name)');
  lines.push('  end');
  lines.push('end');
  lines.push('');
  lines.push('-- Executory: przypisanie grupy, nazwa, kolor w CONFIG (kolor ustaw ręcznie).');
  lines.push('local function makeExecutors()');
  lines.push('  for _, executor in ipairs(CONFIG.executors) do');
  lines.push('    local target = "Executor " .. executor.page .. "." .. executor.slot');
  lines.push('    if executor.group then');
  lines.push('      emit("Assign Group " .. executor.group .. " At " .. target)');
  lines.push('    end');
  lines.push('    label(target, executor.name)');
  lines.push('  end');
  lines.push('end');
  lines.push('');
  lines.push('local function makePages()');
  lines.push('  for _, page in ipairs(CONFIG.pages) do');
  lines.push('    label("Page " .. page.number, page.label)');
  lines.push('  end');
  lines.push('end');
  lines.push('');
  lines.push('-- Podpowiedź dla operatora: które przyciski mają dostać jaką funkcję.');
  lines.push('local function behaviorHints()');
  lines.push('  local buckets = { temp = {}, toggle = {}, flash = {} }');
  lines.push('  for _, executor in ipairs(CONFIG.executors) do');
  lines.push('    local bucket = buckets[executor.behavior]');
  lines.push('    if bucket then');
  lines.push('      table.insert(bucket, executor.page .. "." .. executor.slot)');
  lines.push('    end');
  lines.push('  end');
  lines.push('  for _, behavior in ipairs({ "temp", "toggle", "flash" }) do');
  lines.push('    local bucket = buckets[behavior]');
  lines.push('    if #bucket > 0 then');
  lines.push('      Echo(behavior .. ": " .. table.concat(bucket, ", "))');
  lines.push('    end');
  lines.push('  end');
  lines.push('end');
  lines.push('');
  lines.push('local function main()');
  lines.push('  Echo("Planer buskingowy grandMA3 - start: " .. CONFIG.showName)');
  lines.push('  makeGroups()');
  lines.push('  makeExecutors()');
  lines.push('  makePages()');
  lines.push(
    `  Echo("Grupy: " .. #CONFIG.groups .. ", executery: " .. #CONFIG.executors .. ", strony: " .. #CONFIG.pages)`
  );
  lines.push('  behaviorHints()');
  lines.push('  Echo("Gotowe. Ustaw kolory i funkcje przycisków według ściągi.")');
  lines.push('end');
  lines.push('');
  lines.push('main()');
  lines.push('');

  return lines.join('\n');
}

// --- walidator składni Lua ---------------------------------------------

function readLongBracket(src, i) {
  // i wskazuje na '['. Zwraca {end, level} albo null.
  let level = 0;
  let j = i + 1;
  while (src[j] === '=') {
    level += 1;
    j += 1;
  }
  if (src[j] !== '[') return null;
  return { level, start: j + 1 };
}

function findLongBracketEnd(src, from, level) {
  const closer = `]${'='.repeat(level)}]`;
  const idx = src.indexOf(closer, from);
  return idx === -1 ? -1 : idx + closer.length;
}

function tokenize(src) {
  const tokens = [];
  const errors = [];
  let i = 0;
  let line = 1;

  const push = (type, value, tokenLine) => tokens.push({ type, value, line: tokenLine });

  while (i < src.length) {
    const ch = src[i];

    if (ch === '\n') {
      line += 1;
      i += 1;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\f' || ch === '\v') {
      i += 1;
      continue;
    }

    // komentarz
    if (ch === '-' && src[i + 1] === '-') {
      const longStart = src[i + 2] === '[' ? readLongBracket(src, i + 2) : null;
      if (longStart) {
        const end = findLongBracketEnd(src, longStart.start, longStart.level);
        if (end === -1) {
          errors.push({ line, message: 'Niedomknięty komentarz blokowy --[[' });
          return { tokens, errors };
        }
        line += (src.slice(i, end).match(/\n/g) || []).length;
        i = end;
        continue;
      }
      while (i < src.length && src[i] !== '\n') i += 1;
      continue;
    }

    // łańcuch znaków
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const startLine = line;
      let j = i + 1;
      let closed = false;
      while (j < src.length) {
        const c = src[j];
        if (c === '\\') {
          if (src[j + 1] === '\n') line += 1;
          j += 2;
          continue;
        }
        if (c === '\n') {
          errors.push({ line: startLine, message: `Niedomknięty łańcuch znaków (${quote})` });
          return { tokens, errors };
        }
        if (c === quote) {
          closed = true;
          j += 1;
          break;
        }
        j += 1;
      }
      if (!closed) {
        errors.push({ line: startLine, message: `Niedomknięty łańcuch znaków (${quote})` });
        return { tokens, errors };
      }
      push('string', src.slice(i, j), startLine);
      i = j;
      continue;
    }

    // długi łańcuch
    if (ch === '[') {
      const longStart = readLongBracket(src, i);
      if (longStart) {
        const end = findLongBracketEnd(src, longStart.start, longStart.level);
        if (end === -1) {
          errors.push({ line, message: 'Niedomknięty łańcuch długi [[ ... ]]' });
          return { tokens, errors };
        }
        line += (src.slice(i, end).match(/\n/g) || []).length;
        push('string', src.slice(i, end), line);
        i = end;
        continue;
      }
    }

    // nazwa / słowo kluczowe
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j += 1;
      push('name', src.slice(i, j), line);
      i = j;
      continue;
    }

    // liczba
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let j = i + 1;
      while (j < src.length && /[0-9A-Fa-fxXpPeE._]/.test(src[j])) j += 1;
      push('number', src.slice(i, j), line);
      i = j;
      continue;
    }

    // operatory i nawiasy
    if ('()[]{}'.includes(ch)) {
      push('bracket', ch, line);
      i += 1;
      continue;
    }
    if (src.startsWith('...', i)) {
      push('op', '...', line);
      i += 3;
      continue;
    }
    if (src.startsWith('..', i)) {
      push('op', '..', line);
      i += 2;
      continue;
    }
    if (src.startsWith('==', i) || src.startsWith('~=', i) || src.startsWith('<=', i) || src.startsWith('>=', i) || src.startsWith('::', i) || src.startsWith('//', i)) {
      push('op', src.slice(i, i + 2), line);
      i += 2;
      continue;
    }
    if ('+-*/%^#&~|<>=:;,.'.includes(ch)) {
      push('op', ch, line);
      i += 1;
      continue;
    }

    errors.push({ line, message: `Nieznany znak: ${JSON.stringify(ch)}` });
    i += 1;
  }

  return { tokens, errors };
}

/**
 * Sprawdza składnię wygenerowanego Lua.
 * @param {string} source
 * @returns {{ok:boolean, errors:Array<{line:number,message:string}>}}
 */
export function validateLua(source) {
  const { tokens, errors } = tokenize(String(source || ''));
  const stack = [];
  const bracketStack = [];

  const bracketPairs = { ')': '(', ']': '[', '}': '{' };

  for (const token of tokens) {
    if (token.type === 'bracket') {
      if ('([{'.includes(token.value)) {
        bracketStack.push(token);
      } else {
        const open = bracketStack.pop();
        if (!open) {
          errors.push({ line: token.line, message: `Zamknięcie ${token.value} bez otwarcia` });
          continue;
        }
        if (bracketPairs[token.value] !== open.value) {
          errors.push({
            line: token.line,
            message: `Niedopasowany nawias: ${open.value} z linii ${open.line} zamknięty przez ${token.value}`,
          });
        }
      }
      continue;
    }

    if (token.type !== 'name') continue;

    const top = stack[stack.length - 1];

    if (token.value === 'then') {
      if (top && top.type === 'if') top.thenSeen = true;
      continue;
    }

    if (token.value === 'do') {
      if (top && (top.type === 'for' || top.type === 'while') && !top.doSeen) {
        // 'do' domyka nagłówek pętli, nie otwiera osobnego bloku
        top.doSeen = true;
      } else {
        stack.push({ type: 'do', line: token.line, doSeen: true, thenSeen: false });
      }
      continue;
    }

    if (token.value === 'function' || token.value === 'if' || token.value === 'for' || token.value === 'while' || token.value === 'repeat') {
      stack.push({ type: token.value, line: token.line, doSeen: false, thenSeen: false });
      continue;
    }

    if (token.value === 'end') {
      if (!stack.length) {
        errors.push({ line: token.line, message: 'Nadmiarowe "end" - nie ma otwartego bloku' });
        continue;
      }
      const block = stack.pop();
      if (block.type === 'repeat') {
        errors.push({ line: token.line, message: `"end" zamyka blok "repeat" z linii ${block.line} - powinno być "until"` });
      } else if (block.type === 'if' && !block.thenSeen) {
        errors.push({ line: block.line, message: `Blok "if" z linii ${block.line} nie ma "then"` });
      } else if ((block.type === 'for' || block.type === 'while') && !block.doSeen) {
        errors.push({ line: block.line, message: `Blok "${block.type}" z linii ${block.line} nie ma "do"` });
      }
      continue;
    }

    if (token.value === 'until') {
      if (!stack.length) {
        errors.push({ line: token.line, message: 'Nadmiarowe "until" - nie ma otwartego "repeat"' });
        continue;
      }
      const block = stack.pop();
      if (block.type !== 'repeat') {
        errors.push({ line: token.line, message: `"until" zamyka blok "${block.type}" z linii ${block.line}, a nie "repeat"` });
      }
      continue;
    }
  }

  for (const open of bracketStack) {
    errors.push({ line: open.line, message: `Niedomknięty nawias ${open.value}` });
  }
  for (const block of stack) {
    errors.push({
      line: block.line,
      message: `Niedomknięty blok "${block.type}" - brakuje "${block.type === 'repeat' ? 'until' : 'end'}"`,
    });
  }

  errors.sort((a, b) => a.line - b.line);
  return { ok: errors.length === 0, errors };
}
