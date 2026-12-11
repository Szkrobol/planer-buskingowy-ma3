// export.js - składa wszystkie artefakty (Lua, XML, PDF, JSON, README) i ZIP.

import { buildPlan } from './plan.js';
import { validate } from './validate.js';
import { generateLua, validateLua } from './lua.js';
import { generateXml, validateXml } from './xml.js';
import { buildCheatSheet, checkPdf } from './pdf.js';
import { buildZip } from './zip.js';

export function slugify(text) {
  const map = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z', Ą: 'A', Ć: 'C', Ę: 'E', Ł: 'L', Ń: 'N', Ó: 'O', Ś: 'S', Ź: 'Z', Ż: 'Z' };
  return String(text || 'show')
    .replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, (c) => map[c] || c)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'show';
}

function readmeTxt(state, plan, generatedAt) {
  return [
    'Planer buskingowy grandMA3 - paczka startowa',
    '============================================',
    '',
    `Show: ${state.meta.showName}`,
    `Wersja MA3: ${state.meta.maVersion}`,
    `Wygenerowano: ${generatedAt}`,
    '',
    'Co jest w paczce',
    '---------------',
    '*.lua          - plugin do uruchomienia na konsoli (Cmd / Plugin)',
    '*.xml          - opis struktury: patch, grupy, strony, executery',
    '*-sciaga.pdf   - ściąga dla operatora: co leży na którym executorze',
    '*.json         - konfiguracja do ponownego wczytania w planerze',
    '',
    'Jak uruchomić na konsoli',
    '------------------------',
    '1. Skopiuj plik .lua na pendrive lub do folderu importu.',
    '2. W grandMA3: Menu > Import > wskaż plik, albo wgraj jako plugin.',
    '3. Sprawdź patch (Setup > Patch) przed uruchomieniem pluginu.',
    '4. Uruchom plugin i sprawdź grupy, strony oraz nazwy executorów.',
    '5. Ustaw funkcje przycisków (temp / toggle / flash) według ściągi.',
    '',
    'Uwagi',
    '-----',
    '- Plik nie zawiera sekretów ani połączeń sieciowych.',
    '- Składnia poleceń bywa różna między wersjami MA3 - testowane na wersji podanej wyżej.',
    '- Jeśli konsola zgłosi błąd polecenia, popraw je w pliku .lua; CONFIG na górze pliku zawiera wszystkie dane.',
    '',
    `Podsumowanie: ${plan.groups.length} grup, ${plan.executors.length} executorów, ${plan.pages.length} stron.`,
    '',
  ].join('\n');
}

/**
 * Buduje komplet artefaktów.
 * @param {object} state
 * @param {{generatedAt?:string}} [options]
 */
export function buildArtifacts(state, options = {}) {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const plan = buildPlan(state);
  const validation = validate(state);
  const lua = generateLua(state, plan, { generatedAt });
  const xml = generateXml(state, plan, { generatedAt });
  const pdf = buildCheatSheet(state, plan, { generatedAt });
  const slug = slugify(state.meta.showName);

  const files = [
    { name: `${slug}.lua`, data: lua },
    { name: `${slug}.xml`, data: xml },
    { name: `${slug}-sciaga.pdf`, data: pdf },
    { name: `${slug}.json`, data: JSON.stringify(state, null, 2) },
    { name: 'README.txt', data: readmeTxt(state, plan, generatedAt) },
  ];

  const zip = buildZip(files, { date: new Date(generatedAt) });

  return {
    generatedAt,
    slug,
    plan,
    validation,
    lua,
    xml,
    pdf,
    zip,
    files,
    checks: {
      lua: validateLua(lua),
      xml: validateXml(xml),
      pdf: checkPdf(pdf),
    },
  };
}
