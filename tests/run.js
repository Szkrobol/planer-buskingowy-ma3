// tests/run.js - testy logiki bez żadnych zależności: `node tests/run.js`
// Sprawdzają model, walidację, generator Lua/XML/PDF/ZIP i parser składni.

import { PRESETS, presetByKey, emptyState, normalizeState, makeFixture, layoutAddresses, FIXTURE_TYPES, typeByKey } from '../assets/js/model.js';
import { buildPlan, executorCount } from '../assets/js/plan.js';
import { validate } from '../assets/js/validate.js';
import { generateLua, validateLua } from '../assets/js/lua.js';
import { generateXml, validateXml } from '../assets/js/xml.js';
import { buildCheatSheet, checkPdf } from '../assets/js/pdf.js';
import { buildZip, readZip, crc32 } from '../assets/js/zip.js';
import { snapshot, diffSnapshots, diffText } from '../assets/js/diff.js';
import { buildArtifacts, slugify } from '../assets/js/export.js';

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok   ${name}`);
  } catch (error) {
    failures.push({ name, message: error.message });
    console.log(`  FAIL ${name}\n       ${error.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message || 'warunek nie jest spełniony');
}

function equal(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message || 'wartość'}: oczekiwano ${JSON.stringify(expected)}, jest ${JSON.stringify(actual)}`);
}

function decode(bytes) {
  return new TextDecoder().decode(bytes);
}

console.log('\n== model i presety ==');

test('każdy typ fixture\'a ma dodatnią liczbę kanałów', () => {
  for (const type of FIXTURE_TYPES) {
    assert(type.channels >= 1, `typ ${type.key} ma ${type.channels} kanałów`);
  }
});

test('preset klub ma 8 fixtur', () => {
  equal(presetByKey('klub').fixtures.length, 8);
});

test('preset koncert ma 24 fixtury', () => {
  equal(presetByKey('koncert').fixtures.length, 24);
});

test('preset teatr ma 16 fixtur', () => {
  equal(presetByKey('teatr').fixtures.length, 16);
});

test('presety nie mają błędów walidacji', () => {
  for (const preset of PRESETS) {
    const state = preset.build();
    const v = validate(state);
    assert(v.ok, `${preset.key}: ${v.errors.map((e) => e.message).join('; ')}`);
  }
});

test('preset teatr używa wersji MA3 2.4.2.2 z konfiguracji', () => {
  equal(presetByKey('teatr').meta.maVersion, '2.4.2.2');
});

test('pusty stan nie ma fixtur i przechodzi normalizację', () => {
  const state = emptyState();
  equal(state.fixtures.length, 0);
  equal(state.layers.length, 5);
  const normalized = normalizeState(JSON.parse(JSON.stringify(state)));
  equal(normalized.layers.length, 5);
});

test('layoutAddresses zawija na kolejny universe po 512 kanałach', () => {
  const fixtures = [
    makeFixture({ name: 'A', channels: 100, count: 1, address: 1, universe: 1 }),
    makeFixture({ name: 'B', channels: 100, count: 1, address: 1, universe: 1 }),
  ];
  const placed = layoutAddresses(fixtures, 1);
  equal(placed[0].address, 1);
  equal(placed[1].address, 101);
  const big = [
    makeFixture({ name: 'A', channels: 300, count: 1 }),
    makeFixture({ name: 'B', channels: 300, count: 1 }),
  ];
  const wrapped = layoutAddresses(big, 1);
  equal(wrapped[1].universe, 2);
  equal(wrapped[1].address, 1);
});

console.log('\n== walidacja ==');

test('kolizja adresów jest błędem z konkretnym wskazaniem miejsca', () => {
  const state = presetByKey('klub');
  state.fixtures[1].universe = state.fixtures[0].universe;
  state.fixtures[1].address = state.fixtures[0].address;
  const v = validate(state);
  const collision = v.errors.find((e) => e.code === 'kolizja-dmx');
  assert(collision, 'brak błędu kolizji');
  assert(/universe 1, kanał 1/.test(collision.message), `komunikat bez miejsca: ${collision.message}`);
  assert(collision.message.includes(state.fixtures[0].name), 'komunikat bez nazwy pierwszej fixtury');
  assert(!v.ok, 'walidacja powinna być nieok');
});

test('przekroczenie 512 kanałów jest błędem', () => {
  const state = emptyState();
  state.fixtures = [makeFixture({ name: 'Długa', channels: 100, count: 3, address: 400, universe: 1 })];
  const v = validate(state);
  assert(v.errors.some((e) => e.code === 'przekroczenie-universe'), 'brak błędu przekroczenia');
});

test('duplikat nazwy fixtury jest błędem', () => {
  const state = presetByKey('klub');
  state.fixtures[1].name = state.fixtures[0].name;
  const v = validate(state);
  assert(v.errors.some((e) => e.code === 'duplikat-nazwy-fixtury'), 'brak błędu duplikatu');
});

test('pusta warstwa (0 executorów) jest błędem', () => {
  const state = presetByKey('klub');
  state.layers[0].count = 0;
  const v = validate(state);
  assert(v.errors.some((e) => e.code === 'pusta-warstwa'), 'brak błędu pustej warstwy');
});

test('wszystkie warstwy wyłączone to błąd', () => {
  const state = presetByKey('klub');
  state.layers.forEach((l) => {
    l.enabled = false;
  });
  const v = validate(state);
  assert(v.errors.some((e) => e.code === 'brak-warstw'), 'brak błędu braku warstw');
});

test('pusty patch jest błędem', () => {
  const v = validate(emptyState());
  assert(v.errors.some((e) => e.code === 'brak-fixturow'), 'brak błędu pustego patchu');
});

test('adres 0 jest odrzucany', () => {
  const state = presetByKey('klub');
  state.fixtures[0].address = 0;
  const v = validate(state);
  assert(v.errors.some((e) => e.code === 'adres'), 'brak błędu adresu');
});

test('kolizja blokuje eksport (ok=false)', () => {
  const state = presetByKey('klub');
  state.fixtures[2].address = state.fixtures[0].address;
  state.fixtures[2].universe = state.fixtures[0].universe;
  const artifacts = buildArtifacts(state);
  assert(!artifacts.validation.ok, 'eksport powinien być zablokowany');
});

console.log('\n== generator Lua ==');

test('Lua z każdego presetu przechodzi walidator składni', () => {
  for (const preset of PRESETS) {
    const state = preset.build();
    const plan = buildPlan(state);
    const lua = generateLua(state, plan, { generatedAt: '2026-12-11T08:00:00.000Z' });
    const result = validateLua(lua);
    assert(result.ok, `${preset.key}: ${result.errors.map((e) => `linia ${e.line}: ${e.message}`).join('; ')}`);
  }
});

test('Lua zawiera sekcję CONFIG i wywołanie main()', () => {
  const state = presetByKey('klub');
  const lua = generateLua(state, buildPlan(state), { generatedAt: '2026-12-11T08:00:00.000Z' });
  assert(lua.includes('local CONFIG = {'), 'brak CONFIG');
  assert(lua.includes('main()'), 'brak wywołania main()');
  assert(lua.includes('Cmd(command)'), 'brak wywołania Cmd');
});

test('Lua nie zawiera undefined ani NaN', () => {
  for (const preset of PRESETS) {
    const state = preset.build();
    const lua = generateLua(state, buildPlan(state), { generatedAt: '2026-12-11T08:00:00.000Z' });
    assert(!lua.includes('undefined'), `${preset.key}: undefined w Lua`);
    assert(!lua.includes('NaN'), `${preset.key}: NaN w Lua`);
  }
});

test('walidator Lua łapie niedomknięty blok', () => {
  const result = validateLua('local function main()\n  Echo("x")\n');
  assert(!result.ok, 'powinien zgłosić błąd');
  assert(result.errors.some((e) => /Niedomknięty blok/.test(e.message)), 'zły komunikat');
});

test('walidator Lua łapie nadmiarowe end', () => {
  const result = validateLua('local a = 1\nend\n');
  assert(!result.ok, 'powinien zgłosić błąd');
});

test('walidator Lua łapie if bez then', () => {
  const result = validateLua('if a > 1\n  Echo("x")\nend\n');
  assert(!result.ok, 'powinien zgłosić błąd');
  assert(result.errors.some((e) => /then/.test(e.message)), 'komunikat o then');
});

test('walidator Lua łapie niedomknięty nawias i łańcuch', () => {
  assert(!validateLua('local t = { 1, 2\n').ok, 'nawias klamrowy');
  assert(!validateLua('local s = "abc\n').ok, 'łańcuch znaków');
});

test('walidator Lua akceptuje poprawny fragment z komentarzem blokowym', () => {
  const src = '--[[ komentarz\nblokowy ]]\nlocal t = { a = 1 }\nfor i = 1, 2 do\n  Echo("x" .. i)\nend\n';
  const result = validateLua(src);
  assert(result.ok, result.errors.map((e) => e.message).join('; '));
});

test('walidator Lua akceptuje repeat/until', () => {
  const src = 'local i = 0\nrepeat\n  i = i + 1\nuntil i > 3\n';
  assert(validateLua(src).ok, 'repeat/until powinno przejść');
});

console.log('\n== generator XML ==');

test('XML z każdego presetu jest poprawny składniowo', () => {
  for (const preset of PRESETS) {
    const state = preset.build();
    const xml = generateXml(state, buildPlan(state), { generatedAt: '2026-12-11T08:00:00.000Z' });
    const result = validateXml(xml);
    assert(result.ok, `${preset.key}: ${result.errors.map((e) => `linia ${e.line}: ${e.message}`).join('; ')}`);
    equal(result.root, 'buskingPlan', 'element główny');
  }
});

test('XML escapuje znaki specjalne', () => {
  const state = presetByKey('klub');
  state.meta.showName = 'Rock & Roll <live> "2026"';
  state.fixtures[0].name = 'A&B <1>';
  const xml = generateXml(state, buildPlan(state), { generatedAt: '2026-12-11T08:00:00.000Z' });
  assert(xml.includes('&amp;'), 'brak escapowania &');
  assert(!/<live>/.test(xml), 'surowy znacznik w atrybucie');
  assert(validateXml(xml).ok, 'XML po escapowaniu powinien być poprawny');
});

test('parser XML odrzuca niedomknięty znacznik', () => {
  const result = validateXml('<a><b></a>');
  assert(!result.ok, 'powinien zgłosić błąd');
});

test('parser XML odrzuca dwa elementy główne', () => {
  assert(!validateXml('<a/><b/>').ok, 'dwa rooty');
});

test('parser XML odrzuca atrybut bez cudzysłowu', () => {
  assert(!validateXml('<a b=1/>').ok, 'atrybut bez cudzysłowu');
});

test('parser XML odrzuca niepoprawną encję', () => {
  assert(!validateXml('<a>x & y</a>').ok, 'surowy &');
});

test('parser XML akceptuje deklarację, komentarz i CDATA', () => {
  const src = '<?xml version="1.0"?>\n<!-- komentarz -->\n<root><![CDATA[ a < b ]]></root>\n';
  const result = validateXml(src);
  assert(result.ok, result.errors.map((e) => e.message).join('; '));
});

console.log('\n== PDF i ZIP ==');

test('PDF ma poprawną strukturę', () => {
  const state = presetByKey('koncert');
  const pdf = buildCheatSheet(state, buildPlan(state), { generatedAt: '2026-12-11T08:00:00.000Z' });
  const check = checkPdf(pdf);
  assert(check.ok, 'zła struktura PDF');
  assert(pdf.length > 1000, `PDF ma tylko ${pdf.length} bajtów`);
});

test('PDF upraszcza polskie znaki diakrytyczne', () => {
  const state = presetByKey('klub');
  state.meta.showName = 'Ściąga żółć';
  const pdf = buildCheatSheet(state, buildPlan(state), { generatedAt: '2026-12-11T08:00:00.000Z' });
  const text = Array.from(pdf).map((b) => String.fromCharCode(b)).join('');
  assert(text.includes('Sciaga zólc'), 'brak transkrypcji');
  assert(!text.includes('Ści'), 'nieprzetworzony znak diakrytyczny');
});

test('CRC32 zgadza się ze znaną wartością', () => {
  equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('ZIP zawiera wszystkie pliki i daje się odczytać', () => {
  const state = presetByKey('klub');
  const artifacts = buildArtifacts(state, { generatedAt: '2026-12-11T08:00:00.000Z' });
  const entries = readZip(artifacts.zip);
  const names = entries.map((e) => e.name);
  equal(entries.length, 5, 'liczba plików w ZIP');
  assert(names.some((n) => n.endsWith('.lua')), 'brak Lua');
  assert(names.some((n) => n.endsWith('.xml')), 'brak XML');
  assert(names.some((n) => n.endsWith('.pdf')), 'brak PDF');
  assert(names.some((n) => n.endsWith('.json')), 'brak JSON');
  assert(names.includes('README.txt'), 'brak README.txt');
  const luaEntry = entries.find((e) => e.name.endsWith('.lua'));
  equal(decode(luaEntry.data), artifacts.lua, 'zawartość Lua w ZIP');
});

console.log('\n== diff i eksport ==');

test('diff pokazuje zmianę adresu', () => {
  const state = presetByKey('klub');
  const before = snapshot(state);
  state.fixtures[0].address = 100;
  const after = snapshot(state);
  const lines = diffSnapshots(before, after);
  assert(lines.some((l) => l.type === 'changed' && /adres|@/.test(l.text)), diffText(lines));
});

test('diff pokazuje dodanie i usunięcie fixtury', () => {
  const state = presetByKey('klub');
  const before = snapshot(state);
  state.fixtures.push(makeFixture({ id: 'x1', name: 'Nowa', address: 400, universe: 2 }));
  const after = snapshot(state);
  const lines = diffSnapshots(before, after);
  assert(lines.some((l) => l.type === 'added'), 'brak dodania');
  assert(diffText(lines).includes('Nowa'), 'brak nazwy w diffie');
});

test('bez zmian diff jest pusty', () => {
  const state = presetByKey('teatr');
  equal(diffSnapshots(snapshot(state), snapshot(state)).length, 0);
});

test('slugify radzi sobie z polskimi znakami', () => {
  equal(slugify('Koncert — Żółć 2026'), 'koncert-zolc-2026');
});

test('artefakty mają poprawne kontrole składni', () => {
  for (const preset of PRESETS) {
    const artifacts = buildArtifacts(preset.build(), { generatedAt: '2026-12-11T08:00:00.000Z' });
    assert(artifacts.checks.lua.ok, `${preset.key}: Lua`);
    assert(artifacts.checks.xml.ok, `${preset.key}: XML`);
    assert(artifacts.checks.pdf.ok, `${preset.key}: PDF`);
  }
});

test('eksport jest deterministyczny dla tej samej daty', () => {
  const state = presetByKey('koncert');
  const a = buildArtifacts(state, { generatedAt: '2026-12-11T08:00:00.000Z' });
  const b = buildArtifacts(state, { generatedAt: '2026-12-11T08:00:00.000Z' });
  equal(a.lua, b.lua);
  equal(a.xml, b.xml);
  equal(a.zip.length, b.zip.length);
});

test('liczba executorów zgadza się z planem', () => {
  const state = presetByKey('koncert');
  equal(buildPlan(state).executors.length, executorCount(state));
});

test('executory rozkładają się na strony według pageSize', () => {
  const state = presetByKey('klub');
  state.meta.pageSize = 5;
  const plan = buildPlan(state);
  const maxSlot = Math.max(...plan.executors.map((e) => e.slot));
  assert(maxSlot <= 5, `slot ${maxSlot} przekracza pageSize`);
  assert(plan.pages.length >= 2, 'powinny być co najmniej 2 strony');
});

test('każdy executor ma unikalną nazwę', () => {
  for (const preset of PRESETS) {
    const plan = buildPlan(preset.build());
    const names = plan.executors.map((e) => e.name);
    equal(new Set(names).size, names.length, `${preset.key}: duplikat nazwy executora`);
  }
});

test('normalizacja przyjmuje uszkodzony JSON bez wyjątku', () => {
  const state = normalizeState({ meta: { pageSize: 999 }, fixtures: [{ name: 'X' }], layers: 'złe' });
  equal(state.meta.pageSize, 10);
  equal(state.fixtures.length, 1);
  equal(state.layers.length, 5);
});

console.log('\n== wynik ==');
console.log(`  przeszło: ${passed}`);
console.log(`  nie przeszło: ${failures.length}`);
if (failures.length) {
  for (const failure of failures) console.log(`   - ${failure.name}: ${failure.message}`);
  process.exit(1);
}
console.log('  wszystko zielone\n');
