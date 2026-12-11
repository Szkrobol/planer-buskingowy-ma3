// validate.js - walidacja patchu i planu. Zwraca listę błędów (blokują eksport)
// i ostrzeżeń (nie blokują). Każdy wpis wie, gdzie go poprawić.

import { UNIVERSE_CHANNELS, MAX_UNIVERSE, typeByKey } from './model.js';
import { buildPlan } from './plan.js';

function err(code, message, where = {}) {
  return { level: 'error', code, message, where };
}

function warn(code, message, where = {}) {
  return { level: 'warning', code, message, where };
}

// Zakresy kanałów zajęte przez fixturę, z podziałem na universe.
export function fixtureSpans(fixture) {
  const channels = Math.max(1, Math.round(fixture.channels || 1));
  const count = Math.max(1, Math.round(fixture.count || 1));
  const spans = [];
  for (let unit = 0; unit < count; unit += 1) {
    const start = fixture.address + unit * channels;
    spans.push({
      universe: fixture.universe,
      start,
      end: start + channels - 1,
      unit: unit + 1,
      overflow: start + channels - 1 > UNIVERSE_CHANNELS,
    });
  }
  return spans;
}

/**
 * @param {object} state
 * @returns {{errors:Array, warnings:Array, ok:boolean}}
 */
export function validate(state) {
  const errors = [];
  const warnings = [];

  if (!state.fixtures.length) {
    errors.push(err('brak-fixturow', 'Patch jest pusty. Dodaj przynajmniej jedną fixturę.', { step: 1 }));
  }

  // --- pojedyncze fixtury ---
  const nameCount = new Map();
  for (const f of state.fixtures) {
    const type = typeByKey(f.type);
    const label = f.name || '(bez nazwy)';
    if (!String(f.name || '').trim()) {
      errors.push(err('nazwa-pusta', `Fixtura ${type.label} nie ma nazwy.`, { step: 1, fixtureId: f.id, field: 'name' }));
    }
    nameCount.set(f.name, (nameCount.get(f.name) || 0) + 1);

    if (!(f.channels >= 1)) {
      errors.push(err('kanaly', `Fixtura „${label}": liczba kanałów musi być większa od zera.`, { step: 1, fixtureId: f.id, field: 'channels' }));
    }
    if (!(f.count >= 1)) {
      errors.push(err('sztuki', `Fixtura „${label}": liczba sztuk musi być większa od zera.`, { step: 1, fixtureId: f.id, field: 'count' }));
    }
    if (!(f.universe >= 1) || f.universe > MAX_UNIVERSE) {
      errors.push(
        err('universe', `Fixtura „${label}": universe musi być w zakresie 1–${MAX_UNIVERSE}.`, {
          step: 1,
          fixtureId: f.id,
          field: 'universe',
        })
      );
    }
    if (!(f.address >= 1) || f.address > UNIVERSE_CHANNELS) {
      errors.push(
        err('adres', `Fixtura „${label}": adres startowy musi być w zakresie 1–${UNIVERSE_CHANNELS}.`, {
          step: 1,
          fixtureId: f.id,
          field: 'address',
        })
      );
    }

    // przekroczenie 512 kanałów w universe
    for (const span of fixtureSpans(f)) {
      if (span.overflow) {
        errors.push(
          err(
            'przekroczenie-universe',
            `Fixtura „${label}” (sztuka ${span.unit}) sięga kanału ${span.end} w universe ${span.universe}, a limit to ${UNIVERSE_CHANNELS}. Skróć liczbę sztuk albo przenieś na kolejny universe.`,
            { step: 1, fixtureId: f.id, field: 'address' }
          )
        );
      }
    }
  }

  for (const [name, count] of nameCount) {
    if (count > 1) {
      errors.push(
        err('duplikat-nazwy-fixtury', `Nazwa fixtury „${name}” występuje ${count} razy. Zmień nazwy, żeby dało się je rozróżnić.`, {
          step: 1,
          field: 'name',
        })
      );
    }
  }

  // --- kolizje adresów DMX ---
  const occupancy = new Map(); // universe -> Map(channel -> fixture)
  for (const f of state.fixtures) {
    for (const span of fixtureSpans(f)) {
      if (span.overflow) continue;
      if (!occupancy.has(span.universe)) occupancy.set(span.universe, new Map());
      const map = occupancy.get(span.universe);
      for (let ch = span.start; ch <= span.end; ch += 1) {
        if (!map.has(ch)) map.set(ch, []);
        map.get(ch).push(f);
      }
    }
  }

  const reported = new Set();
  for (const [universe, map] of occupancy) {
    for (const [ch, fixtures] of map) {
      if (fixtures.length < 2) continue;
      const names = fixtures.map((f) => f.name).sort();
      const pairKey = `${universe}|${ch}|${names.join('|')}`;
      if (reported.has(pairKey)) continue;
      reported.add(pairKey);
      errors.push(
        err(
          'kolizja-dmx',
          `Kolizja adresów: universe ${universe}, kanał ${ch} zajmują „${names.join('” i „')}”. Przesuń jedną z fixtur.`,
          { step: 1, fixtureId: fixtures[fixtures.length - 1].id, field: 'address', universe, channel: ch }
        )
      );
    }
  }

  // --- warstwy ---
  const enabled = state.layers.filter((l) => l.enabled);
  if (!enabled.length) {
    errors.push(err('brak-warstw', 'Wszystkie warstwy są wyłączone. Włącz przynajmniej jedną.', { step: 2 }));
  }
  for (const layer of enabled) {
    if (!(layer.count >= 1)) {
      errors.push(
        err('pusta-warstwa', `Warstwa ${layer.prefix} ma 0 executorów, więc nic nie wniesie do showfile'a.`, {
          step: 2,
          layerKey: layer.key,
          field: 'count',
        })
      );
    }
    if (layer.count > 20) {
      warnings.push(
        warn('duzo-executorow', `Warstwa ${layer.prefix} ma ${layer.count} executorów. Sprawdź, czy to nie pomyłka.`, {
          step: 2,
          layerKey: layer.key,
        })
      );
    }
    if (!layer.targets.length && state.fixtures.length) {
      warnings.push(
        warn('brak-celow', `Warstwa ${layer.prefix} nie ma wybranych grup docelowych, więc użyje wszystkich grup.`, {
          step: 2,
          layerKey: layer.key,
        })
      );
    }
  }

  // --- plan i executery ---
  const plan = buildPlan(state);
  const execNames = new Map();
  for (const ex of plan.executors) {
    execNames.set(ex.name, (execNames.get(ex.name) || 0) + 1);
  }
  for (const [name, count] of execNames) {
    if (count > 1) {
      warnings.push(
        warn('duplikat-nazwy-executora', `Nazwa executora „${name}” występuje ${count} razy.`, { step: 3 })
      );
    }
  }

  for (const [universe, used] of Object.entries(plan.perUniverse)) {
    if (used > UNIVERSE_CHANNELS) {
      errors.push(
        err('przeciazenie-universe', `Universe ${universe}: ${used} kanałów przy limicie ${UNIVERSE_CHANNELS}.`, {
          step: 1,
          field: 'address',
        })
      );
    } else if (used > UNIVERSE_CHANNELS * 0.9) {
      warnings.push(
        warn('ciasny-universe', `Universe ${universe} jest prawie pełny: ${used}/${UNIVERSE_CHANNELS} kanałów.`, { step: 1 })
      );
    }
  }

  if (!plan.executors.length && state.fixtures.length) {
    warnings.push(warn('brak-executorow', 'Plan nie zawiera żadnego executora.', { step: 2 }));
  }

  return { errors, warnings, ok: errors.length === 0 };
}

export function summary(validation) {
  return {
    errors: validation.errors.length,
    warnings: validation.warnings.length,
  };
}
