// ui.js - kreator: renderowanie kroków, obsługa zdarzeń, pobieranie plików.
// Cała logika liczenia siedzi w model.js / plan.js / validate.js / lua.js / xml.js / export.js.

import {
  PRESETS,
  presetByKey,
  emptyState,
  normalizeState,
  makeFixture,
  typeByKey,
  layoutAddresses,
  FIXTURE_TYPES,
  LAYER_DEFS,
  BEHAVIORS,
  CONTROLS,
  MA_VERSIONS,
  PAGE_SIZES,
  UNIVERSE_CHANNELS,
} from './model.js';
import { buildPlan, executorCount } from './plan.js';
import { validate } from './validate.js';
import { buildArtifacts, slugify } from './export.js';
import { snapshot, diffSnapshots } from './diff.js';

const STORAGE_KEY = 'planer-buskingowy-ma3:v1';

let state = loadLocal() || presetByKey('klub');
let step = 1;
let activeTab = 'lua';
let activePreset = loadLocal() ? null : 'klub';
let artifacts = null;
let previousSnapshot = null;
let diffLines = [];
let focusAfterRender = null;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function uid(prefix) {
  const rand = globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}${rand}`;
}

// Odmiana rzeczowników po liczbie: 1 fixtura, 2 fixtury, 5 fixtur.
function plural(n, one, few, many) {
  if (n === 1) return one;
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return few;
  return many;
}

function announce(message) {
  const live = $('#live');
  if (live) live.textContent = message;
}

// --- zapis lokalny ------------------------------------------------------

function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch (error) {
    return null;
  }
}

function saveLocal() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    announce('Konfiguracja zapisana w tej przeglądarce.');
    return true;
  } catch (error) {
    announce('Nie udało się zapisać w przeglądarce.');
    return false;
  }
}

// --- pomocnicze fragmenty ----------------------------------------------

function field(label, input) {
  return `<label class="field"><span>${esc(label)}</span>${input}</label>`;
}

function options(list, selected, valueKey = 'key', labelKey = 'label') {
  return list
    .map((item) => `<option value="${esc(item[valueKey])}"${item[valueKey] === selected ? ' selected' : ''}>${esc(item[labelKey])}</option>`)
    .join('');
}

function issuesList(items, showGoto = true) {
  if (!items.length) return '';
  return `<ul class="issues">${items
    .map(
      (issue) => `<li class="issue ${issue.level === 'error' ? 'error' : 'warning'}">
        <span class="issue-text">${esc(issue.message)}</span>
        ${showGoto && issue.where && issue.where.step ? `<button type="button" class="btn small" data-goto="${issue.where.step}">Popraw</button>` : ''}
      </li>`
    )
    .join('')}</ul>`;
}

// --- krok 1: fixtury ----------------------------------------------------

function panel1() {
  const v = validate(state);
  const plan = buildPlan(state);
  const stepErrors = v.errors.filter((e) => e.where && e.where.step === 1);
  const stepWarnings = v.warnings.filter((e) => e.where && e.where.step === 1);

  const universes = Object.entries(plan.perUniverse)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([u, used]) => `U${esc(u)}: ${used}/${UNIVERSE_CHANNELS}`)
    .join(' · ');

  const rows = state.fixtures.length
    ? state.fixtures.map((f) => fixtureRow(f, v)).join('')
    : '<p class="note">Patch jest pusty. Dodaj fixtury albo wczytaj preset.</p>';

  const versionOptions = options(MA_VERSIONS.map((x) => ({ key: x, label: x })), state.meta.maVersion);
  const pageSizeOptions = options(
    PAGE_SIZES.map((size) => ({ key: String(size), label: String(size) })),
    String(state.meta.pageSize)
  );

  return `
  <div class="meta-grid">
    ${field('Nazwa show', `<input data-scope="meta" data-field="showName" maxlength="80" value="${esc(state.meta.showName)}">`)}
    ${field('Wersja grandMA3', `<select data-scope="meta" data-field="maVersion">${versionOptions}</select>`)}
    ${field('Executorów na stronę', `<select data-scope="meta" data-field="pageSize">${pageSizeOptions}</select>`)}
    ${field('Operator (opcjonalnie)', `<input data-scope="meta" data-field="operator" maxlength="80" value="${esc(state.meta.operator)}">`)}
  </div>
  <div class="rows" id="fixture-rows">${rows}</div>
  <div class="row-actions">
    <button type="button" class="btn small" data-action="add-fixture">+ Dodaj fixturę</button>
    <button type="button" class="btn small" data-action="layout">Rozłóż adresy po kolei</button>
    <button type="button" class="btn small" data-action="clear-fixtures">Wyczyść patch</button>
  </div>
  <p class="note">Zajęte kanały: ${universes || 'brak'}. Razem ${plan.totalChannels} ${plural(plan.totalChannels, 'kanał', 'kanały', 'kanałów')} w ${state.fixtures.length} ${plural(state.fixtures.length, 'fixturze', 'fixturach', 'fixturach')}.</p>
  ${stepErrors.length ? `<div class="section-block">${issuesList(stepErrors)}</div>` : ''}
  ${stepWarnings.length ? `<div class="section-block">${issuesList(stepWarnings)}</div>` : ''}
  `;
}

function fixtureRow(f, v) {
  const bad = (fieldName) => v.errors.some((e) => e.where && e.where.fixtureId === f.id && e.where.field === fieldName);
  const invalid = (fieldName) => (bad(fieldName) ? ' aria-invalid="true"' : '');
  const hasError = v.errors.some((e) => e.where && e.where.fixtureId === f.id);

  return `
  <div class="fix-row${hasError ? ' is-error' : ''}" data-id="${esc(f.id)}">
    ${field('Nazwa', `<input data-scope="fixture" data-field="name" maxlength="40" value="${esc(f.name)}"${invalid('name')}>`)}
    ${field('Typ', `<select data-scope="fixture" data-field="type">${options(FIXTURE_TYPES.map((t) => ({ key: t.key, label: t.label })), f.type)}</select>`)}
    ${field('Kanały', `<input type="number" min="1" max="512" inputmode="numeric" data-scope="fixture" data-field="channels" value="${f.channels}"${invalid('channels')}>`)}
    ${field('Szt.', `<input type="number" min="1" max="64" inputmode="numeric" data-scope="fixture" data-field="count" value="${f.count}"${invalid('count')}>`)}
    ${field('Universe', `<input type="number" min="1" max="8" inputmode="numeric" data-scope="fixture" data-field="universe" value="${f.universe}"${invalid('universe')}>`)}
    ${field('Adres', `<input type="number" min="1" max="512" inputmode="numeric" data-scope="fixture" data-field="address" value="${f.address}"${invalid('address')}>`)}
    <button type="button" class="icon-btn" data-action="del-fixture" aria-label="Usuń fixturę ${esc(f.name)}">×</button>
  </div>`;
}

// --- krok 2: warstwy ----------------------------------------------------

function panel2() {
  const v = validate(state);
  const plan = buildPlan(state);
  const usedTypes = plan.groups.map((g) => g.type);
  const stepErrors = v.errors.filter((e) => e.where && e.where.step === 2);
  const stepWarnings = v.warnings.filter((e) => e.where && e.where.step === 2);

  const layers = state.layers
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((layer) => layerCard(layer, usedTypes))
    .join('');

  return `
  <p class="note">Kolejność warstw decyduje o kolejności executorów. Executory rozkładają się po kolei na wybrane grupy.</p>
  <div class="layers">${layers}</div>
  ${stepErrors.length ? `<div class="section-block">${issuesList(stepErrors)}</div>` : ''}
  ${stepWarnings.length ? `<div class="section-block">${issuesList(stepWarnings)}</div>` : ''}
  <p class="note">Łącznie ${executorCount(state)} ${plural(executorCount(state), 'executor', 'executory', 'executorów')} przy ${state.meta.pageSize} na stronę.</p>
  `;
}

function layerCard(layer, usedTypes) {
  const def = LAYER_DEFS.find((l) => l.key === layer.key);
  const targets = usedTypes.length
    ? usedTypes
        .map((typeKey) => {
          const type = typeByKey(typeKey);
          const checked = layer.targets.includes(typeKey) || !layer.targets.length;
          return `<label class="check"><input type="checkbox" data-layer="${esc(layer.key)}" data-field="target" value="${esc(typeKey)}"${checked ? ' checked' : ''}> ${esc(type.label)}</label>`;
        })
        .join('')
    : '<span class="note">Najpierw dodaj fixtury.</span>';

  return `
  <div class="layer" data-layer-box="${esc(layer.key)}" data-enabled="${layer.enabled}">
    <div class="layer-head">
      <label class="layer-title">
        <input type="checkbox" data-layer="${esc(layer.key)}" data-field="enabled"${layer.enabled ? ' checked' : ''}>
        <span class="dot" style="background:${esc(layer.color)}"></span>
        ${esc(def.label)}
      </label>
      <div class="layer-order">
        <button type="button" class="icon-btn" data-action="layer-up" data-layer="${esc(layer.key)}" aria-label="Przenieś warstwę ${esc(def.label)} wyżej">↑</button>
        <button type="button" class="icon-btn" data-action="layer-down" data-layer="${esc(layer.key)}" aria-label="Przenieś warstwę ${esc(def.label)} niżej">↓</button>
      </div>
    </div>
    <p class="hint">${esc(def.hint)}</p>
    <div class="layer-grid">
      ${field('Prefiks', `<input data-layer="${esc(layer.key)}" data-field="prefix" maxlength="8" value="${esc(layer.prefix)}">`)}
      ${field('Executorów', `<input type="number" min="0" max="40" inputmode="numeric" data-layer="${esc(layer.key)}" data-field="count" value="${layer.count}">`)}
      ${field('Sterowanie', `<select data-layer="${esc(layer.key)}" data-field="control">${options(CONTROLS, layer.control)}</select>`)}
      ${field('Zachowanie', `<select data-layer="${esc(layer.key)}" data-field="behavior">${options(BEHAVIORS, layer.behavior)}</select>`)}
      ${field('Kolor', `<input type="color" data-layer="${esc(layer.key)}" data-field="color" value="${esc(layer.color)}">`)}
    </div>
    <fieldset class="targets">
      <legend>Grupy docelowe</legend>
      <div class="target-list">${targets}</div>
    </fieldset>
  </div>`;
}

// --- krok 3: executery --------------------------------------------------

function panel3() {
  const plan = buildPlan(state);
  if (!plan.executors.length) {
    return `<p class="note">Brak executorów. Włącz przynajmniej jedną warstwę z liczbą executorów większą od zera.</p>`;
  }
  const pages = plan.pages
    .map(
      (page) => `
    <div class="page-card">
      <h3>Strona ${page.number} · ${esc(page.label)}</h3>
      <div class="exec-grid">
        ${page.executors
          .map(
            (ex) => `
          <div class="exec" style="--exec-color:${esc(ex.color)}">
            <span class="slot">${ex.page}.${ex.slot}</span>
            <input data-exec="${esc(ex.key)}" data-field="name" maxlength="24" value="${esc(ex.name)}" aria-label="Nazwa executora ${ex.page}.${ex.slot}">
            <span class="exec-meta">${esc(ex.layerLabel)} · ${esc(ex.control)} · ${ex.groupNumber ? `grupa ${ex.groupNumber}` : 'bez grupy'}</span>
            <select data-exec="${esc(ex.key)}" data-field="behavior" aria-label="Zachowanie executora ${ex.page}.${ex.slot}">${options(BEHAVIORS, ex.behavior)}</select>
          </div>`
          )
          .join('')}
      </div>
    </div>`
    )
    .join('');

  return `
  <p class="note">${plan.executors.length} ${plural(plan.executors.length, 'executor', 'executory', 'executorów')} na ${plan.pages.length} ${plural(plan.pages.length, 'stronie', 'stronach', 'stronach')}. Nazwy i zachowanie można nadpisać tutaj.</p>
  <div class="pages">${pages}</div>
  <div class="row-actions">
    <button type="button" class="btn small" data-action="reset-overrides">Przywróć nazwy z warstw</button>
  </div>`;
}

// --- krok 4: walidacja i eksport ---------------------------------------

function treeText(plan) {
  const lines = [];
  lines.push(`Show: ${state.meta.showName} · MA3 ${state.meta.maVersion}`);
  lines.push(`├─ Patch: ${state.fixtures.length} fixtur, ${plan.totalChannels} kanałów`);
  for (const f of state.fixtures) {
    const footprint = Math.max(1, f.channels) * Math.max(1, f.count);
    lines.push(`│  ├─ U${f.universe} @ ${f.address}–${f.address + footprint - 1}  ${f.name} (${f.channels} kan. × ${f.count})`);
  }
  lines.push(`├─ Grupy (${plan.groups.length})`);
  for (const g of plan.groups) {
    lines.push(`│  ├─ ${g.number}. ${g.name} ← fixtury ${g.members.join(', ')}`);
  }
  for (const page of plan.pages) {
    lines.push(`├─ Strona ${page.number} · ${page.label}`);
    for (const ex of page.executors) {
      lines.push(`│  ├─ ${ex.page}.${ex.slot}  ${ex.name}  [${ex.behavior}]${ex.groupNumber ? ` → grupa ${ex.groupNumber}` : ''}`);
    }
  }
  lines.push(`└─ Razem: ${plan.executors.length} executorów`);
  return lines.join('\n');
}

function cheatSheetText(plan) {
  const lines = [];
  lines.push(`${state.meta.showName} · grandMA3 ${state.meta.maVersion}`);
  lines.push(`Patch: ${state.fixtures.length} fixtur, ${plan.totalChannels} kanałów`);
  lines.push('');
  lines.push('GRUPY');
  for (const g of plan.groups) lines.push(`  ${g.number}. ${g.name} (fixtury ${g.members.join(', ')})`);
  lines.push('');
  for (const page of plan.pages) {
    lines.push(`STRONA ${page.number} · ${page.label}`);
    for (const ex of page.executors) {
      lines.push(`  ${String(ex.page + '.' + ex.slot).padEnd(6)} ${ex.name.padEnd(24)} ${ex.layerLabel.padEnd(10)} ${ex.behavior.padEnd(7)} ${ex.groupNumber ? 'grupa ' + ex.groupNumber : ''}`);
    }
    lines.push('');
  }
  lines.push('LEGENDA: temp = chwilowy, toggle = przełącznik, flash = błysk.');
  return lines.join('\n');
}

function panel4() {
  const v = validate(state);
  const plan = buildPlan(state);
  const blocked = v.errors.length > 0;
  const allIssues = [...v.errors, ...v.warnings];

  if (!artifacts) generateArtifacts();

  const code =
    activeTab === 'lua' ? artifacts.lua : activeTab === 'xml' ? artifacts.xml : cheatSheetText(plan);

  const checks = artifacts.checks;
  const checksText = [
    `Lua: ${checks.lua.ok ? 'składnia OK' : 'błąd składni'}`,
    `XML: ${checks.xml.ok ? 'poprawny' : 'błąd składni'}`,
    `PDF: ${checks.pdf.ok ? 'poprawny' : 'błąd struktury'}`,
  ].join(' · ');

  const diffHtml = diffLines.length
    ? diffLines
        .map((line) => {
          const cls = line.type === 'added' ? 'add' : line.type === 'removed' ? 'del' : 'chg';
          return `<span class="${cls}">${esc(line.text)}</span>`;
        })
        .join('\n')
    : '<span class="note">Bez zmian od poprzedniego generowania.</span>';

  return `
  <div class="status-bar ${blocked ? 'bad' : 'good'}">
    <span>${blocked ? `Eksport zablokowany: ${v.errors.length} ${plural(v.errors.length, 'błąd', 'błędy', 'błędów')} do poprawy.` : `Gotowe do eksportu. ${v.warnings.length ? `Ostrzeżenia: ${v.warnings.length}.` : 'Bez ostrzeżeń.'}`}</span>
    <button type="button" class="btn small" data-action="generate">Generuj ponownie</button>
  </div>

  <div class="section-block">
    <h3>Walidacja</h3>
    ${allIssues.length ? issuesList(allIssues) : '<p class="issue ok"><span class="issue-text">Patch, warstwy i plan przechodzą wszystkie sprawdzenia.</span></p>'}
  </div>

  <div class="section-block">
    <h3>Drzewo showfile'a</h3>
    <pre class="tree">${esc(treeText(plan))}</pre>
  </div>

  <div class="section-block">
    <h3>Zmiany od poprzedniego generowania</h3>
    <pre class="diff">${diffHtml}</pre>
  </div>

  <div class="section-block">
    <h3>Pliki</h3>
    <div class="tabs" role="tablist" aria-label="Podgląd plików">
      <button type="button" role="tab" data-tab="lua" aria-selected="${activeTab === 'lua'}">Lua</button>
      <button type="button" role="tab" data-tab="xml" aria-selected="${activeTab === 'xml'}">XML</button>
      <button type="button" role="tab" data-tab="sciaga" aria-selected="${activeTab === 'sciaga'}">Ściąga</button>
      <button type="button" class="chip" data-copy="1">Kopiuj</button>
    </div>
    <pre class="code" id="code-view" tabindex="0">${esc(code)}</pre>
    <p class="note">${esc(checksText)}</p>
    <div class="downloads">
      <button type="button" class="btn primary" data-download="zip"${blocked ? ' disabled' : ''}>Pobierz paczkę ZIP</button>
      <button type="button" class="btn" data-download="lua"${blocked ? ' disabled' : ''}>Lua</button>
      <button type="button" class="btn" data-download="xml"${blocked ? ' disabled' : ''}>XML</button>
      <button type="button" class="btn" data-download="pdf"${blocked ? ' disabled' : ''}>Ściąga PDF</button>
      <button type="button" class="btn" data-download="json">Konfiguracja JSON</button>
    </div>
    <p class="note">Paczka zawiera plugin Lua, opis XML, ściągę PDF, konfigurację JSON i README z instrukcją wgrania.</p>
  </div>`;
}

// --- generowanie --------------------------------------------------------

function generateArtifacts() {
  artifacts = buildArtifacts(state);
  const current = snapshot(state, artifacts.plan);
  diffLines = previousSnapshot ? diffSnapshots(previousSnapshot, current) : [];
  previousSnapshot = current;
  return artifacts;
}

// --- render -------------------------------------------------------------

function renderSummary() {
  const plan = buildPlan(state);
  const v = validate(state);
  const parts = [
    `${state.fixtures.length} ${plural(state.fixtures.length, 'fixtura', 'fixtury', 'fixtur')}`,
    `${plan.groups.length} ${plural(plan.groups.length, 'grupa', 'grupy', 'grup')}`,
    `${plan.executors.length} ${plural(plan.executors.length, 'executor', 'executory', 'executorów')}`,
    `${plan.pages.length} ${plural(plan.pages.length, 'strona', 'strony', 'stron')}`,
    v.errors.length ? `${v.errors.length} ${plural(v.errors.length, 'błąd', 'błędy', 'błędów')}` : 'walidacja OK',
  ];
  $('#summary-line').textContent = parts.join(' · ');
}

function render() {
  for (let i = 1; i <= 4; i += 1) {
    const section = $(`#krok-${i}`);
    if (section) section.hidden = i !== step;
  }
  $$('#stepper-list button').forEach((btn) => {
    const isCurrent = Number(btn.dataset.step) === step;
    if (isCurrent) btn.setAttribute('aria-current', 'step');
    else btn.removeAttribute('aria-current');
  });
  $('#progress-bar').style.width = `${(step / 4) * 100}%`;

  if (step === 1) $('#panel-1').innerHTML = panel1();
  if (step === 2) $('#panel-2').innerHTML = panel2();
  if (step === 3) $('#panel-3').innerHTML = panel3();
  if (step === 4) {
    if (!artifacts) generateArtifacts();
    else {
      // dane mogły się zmienić od ostatniego wejścia
      generateArtifacts();
    }
    $('#panel-4').innerHTML = panel4();
  }

  $('#btn-prev').disabled = step === 1;
  $('#btn-next').disabled = step === 4;
  $('#btn-next').textContent = step === 4 ? 'Koniec' : 'Dalej →';

  $$('[data-preset]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.preset === activePreset)));

  renderSummary();

  if (focusAfterRender) {
    const target = $(focusAfterRender);
    if (target) target.focus();
    focusAfterRender = null;
  }
}

// --- aktualizacja stanu -------------------------------------------------

function applyField(el) {
  const fieldName = el.dataset.field;
  if (!fieldName) return;
  const isCheckbox = el.type === 'checkbox';
  const raw = isCheckbox ? el.checked : el.value;

  if (el.dataset.scope === 'meta') {
    if (fieldName === 'pageSize') state.meta.pageSize = Number(raw) || 10;
    else if (fieldName === 'maVersion') state.meta.maVersion = raw;
    else state.meta[fieldName] = String(raw).slice(0, 80);
    return;
  }

  if (el.dataset.exec) {
    const key = el.dataset.exec;
    const override = state.overrides[key] || {};
    if (fieldName === 'name') override.name = String(raw).slice(0, 24);
    if (fieldName === 'behavior') override.behavior = raw;
    state.overrides[key] = override;
    return;
  }

  if (el.dataset.layer) {
    const layer = state.layers.find((l) => l.key === el.dataset.layer);
    if (!layer) return;
    if (fieldName === 'target') {
      const typeKey = el.value;
      const set = new Set(layer.targets);
      if (raw) set.add(typeKey);
      else set.delete(typeKey);
      layer.targets = Array.from(set);
      // brak zaznaczeń = wszystkie grupy
      if (!layer.targets.length) layer.targets = [];
      return;
    }
    if (fieldName === 'enabled') layer.enabled = Boolean(raw);
    else if (fieldName === 'count') layer.count = Math.max(0, Math.min(40, Math.round(Number(raw) || 0)));
    else if (fieldName === 'control' || fieldName === 'behavior') layer[fieldName] = raw;
    else if (fieldName === 'color') layer.color = raw;
    else if (fieldName === 'prefix') layer.prefix = String(raw).slice(0, 8).toUpperCase();
    return;
  }

  const row = el.closest('[data-id]');
  if (row) {
    const fixture = state.fixtures.find((f) => f.id === row.dataset.id);
    if (!fixture) return;
    if (fieldName === 'type') {
      const type = typeByKey(raw);
      fixture.type = type.key;
      fixture.channels = type.channels;
      fixture.mode = type.mode;
      if (!fixture.name || /^[A-Z0-9]+ \d+$/.test(fixture.name)) fixture.name = `${type.short} 1`;
    } else if (fieldName === 'name') {
      fixture.name = String(raw).slice(0, 40);
    } else if (fieldName === 'channels') {
      fixture.channels = Math.max(1, Math.min(512, Math.round(Number(raw) || 1)));
    } else if (fieldName === 'count') {
      fixture.count = Math.max(1, Math.min(64, Math.round(Number(raw) || 1)));
    } else if (fieldName === 'universe') {
      fixture.universe = Math.max(1, Math.min(8, Math.round(Number(raw) || 1)));
    } else if (fieldName === 'address') {
      fixture.address = Math.max(1, Math.min(512, Math.round(Number(raw) || 1)));
    }
  }
}

function setStep(next) {
  step = Math.max(1, Math.min(4, next));
  if (step !== 4) activeTab = activeTab || 'lua';
  render();
  const section = $(`#krok-${step}`);
  if (section && step > 1) section.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

// --- pobieranie ---------------------------------------------------------

function download(name, data, type) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function downloadArtifact(kind) {
  const v = validate(state);
  if (v.errors.length && kind !== 'json') {
    announce('Eksport zablokowany: popraw błędy walidacji.');
    return;
  }
  if (!artifacts) generateArtifacts();
  const slug = slugify(state.meta.showName);
  if (kind === 'zip') {
    download(`${slug}-paczka.zip`, artifacts.zip, 'application/zip');
    announce('Pobrano paczkę ZIP.');
  } else if (kind === 'lua') {
    download(`${slug}.lua`, artifacts.lua, 'text/plain;charset=utf-8');
    announce('Pobrano plik Lua.');
  } else if (kind === 'xml') {
    download(`${slug}.xml`, artifacts.xml, 'application/xml;charset=utf-8');
    announce('Pobrano plik XML.');
  } else if (kind === 'pdf') {
    download(`${slug}-sciaga.pdf`, artifacts.pdf, 'application/pdf');
    announce('Pobrano ściągę PDF.');
  } else if (kind === 'json') {
    download(`${slug}.json`, JSON.stringify(state, null, 2), 'application/json');
    announce('Pobrano konfigurację JSON.');
  }
}

async function copyCode() {
  const codeEl = $('#code-view');
  if (!codeEl) return;
  const text = codeEl.textContent;
  try {
    await navigator.clipboard.writeText(text);
    announce('Skopiowano do schowka.');
  } catch (error) {
    const range = document.createRange();
    range.selectNodeContents(codeEl);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    announce('Zaznaczono tekst do skopiowania (Ctrl+C).');
  }
}

// --- zdarzenia ----------------------------------------------------------

document.addEventListener('click', (event) => {
  const presetBtn = event.target.closest('[data-preset]');
  if (presetBtn) {
    const key = presetBtn.dataset.preset;
    state = key === 'pusty' ? emptyState() : presetByKey(key);
    activePreset = key;
    artifacts = null;
    previousSnapshot = null;
    diffLines = [];
    step = 1;
    render();
    announce(`Wczytano preset: ${presetBtn.textContent.trim()}.`);
    return;
  }

  const stepBtn = event.target.closest('[data-step]');
  if (stepBtn) {
    setStep(Number(stepBtn.dataset.step));
    return;
  }

  const gotoBtn = event.target.closest('[data-goto]');
  if (gotoBtn) {
    setStep(Number(gotoBtn.dataset.goto));
    return;
  }

  const tabBtn = event.target.closest('[data-tab]');
  if (tabBtn) {
    activeTab = tabBtn.dataset.tab;
    $('#panel-4').innerHTML = panel4();
    return;
  }

  if (event.target.closest('[data-copy]')) {
    copyCode();
    return;
  }

  const dlBtn = event.target.closest('[data-download]');
  if (dlBtn) {
    downloadArtifact(dlBtn.dataset.download);
    return;
  }

  const actionBtn = event.target.closest('[data-action]');
  if (actionBtn) {
    const action = actionBtn.dataset.action;
    if (action === 'add-fixture') {
      const fixture = makeFixture({ id: uid('f'), name: `Fixtura ${state.fixtures.length + 1}`, address: 1 });
      state.fixtures.push(fixture);
      artifacts = null;
      focusAfterRender = `[data-id="${fixture.id}"] input[data-field="name"]`;
      render();
      return;
    }
    if (action === 'del-fixture') {
      const row = actionBtn.closest('[data-id]');
      state.fixtures = state.fixtures.filter((f) => f.id !== row.dataset.id);
      artifacts = null;
      render();
      return;
    }
    if (action === 'layout') {
      state.fixtures = layoutAddresses(state.fixtures, 1);
      artifacts = null;
      render();
      announce('Adresy rozłożone po kolei.');
      return;
    }
    if (action === 'clear-fixtures') {
      state.fixtures = [];
      artifacts = null;
      render();
      return;
    }
    if (action === 'layer-up' || action === 'layer-down') {
      const key = actionBtn.dataset.layer;
      const layers = state.layers.slice().sort((a, b) => a.order - b.order);
      const index = layers.findIndex((l) => l.key === key);
      const target = action === 'layer-up' ? index - 1 : index + 1;
      if (target >= 0 && target < layers.length) {
        const tmp = layers[index];
        layers[index] = layers[target];
        layers[target] = tmp;
        layers.forEach((l, i) => {
          l.order = i;
        });
        state.layers = layers;
        artifacts = null;
        render();
      }
      return;
    }
    if (action === 'reset-overrides') {
      state.overrides = {};
      artifacts = null;
      render();
      return;
    }
    if (action === 'generate') {
      generateArtifacts();
      $('#panel-4').innerHTML = panel4();
      announce('Pliki przeliczone.');
      return;
    }
  }

  if (event.target.closest('#btn-prev')) {
    setStep(step - 1);
    return;
  }
  if (event.target.closest('#btn-next')) {
    if (step === 4) return;
    setStep(step + 1);
    return;
  }
  if (event.target.closest('#btn-save-local')) {
    saveLocal();
    return;
  }
  if (event.target.closest('#btn-export-json')) {
    download(`${slugify(state.meta.showName)}.json`, JSON.stringify(state, null, 2), 'application/json');
    announce('Pobrano konfigurację JSON.');
    return;
  }
  if (event.target.closest('#btn-import')) {
    $('#file-import').click();
    return;
  }
});

document.addEventListener('input', (event) => {
  const el = event.target;
  if (!(el instanceof HTMLElement)) return;
  if (el.matches('[data-field]')) {
    applyField(el);
    artifacts = null;
    renderSummary();
  }
});

document.addEventListener('change', (event) => {
  const el = event.target;
  if (!(el instanceof HTMLElement)) return;
  if (el.matches('[data-field]')) {
    applyField(el);
    artifacts = null;
    render();
  }
});

document.addEventListener('change', async (event) => {
  const el = event.target;
  if (!(el instanceof HTMLInputElement) || el.id !== 'file-import') return;
  const file = el.files && el.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    state = normalizeState(parsed);
    artifacts = null;
    previousSnapshot = null;
    diffLines = [];
    activePreset = null;
    step = 1;
    render();
    announce('Wczytano konfigurację z pliku.');
  } catch (error) {
    announce('Nie udało się wczytać pliku JSON.');
  } finally {
    el.value = '';
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  if (!event.altKey) return;
  event.preventDefault();
  setStep(step + (event.key === 'ArrowRight' ? 1 : -1));
});

render();
