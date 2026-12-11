// model.js - dane, typy fixture'ów, presety i normalizacja stanu.
// Zero zależności, zero DOM: ten moduł działa też w Node (testy).

export const MA_VERSIONS = ['2.4.2.2', '2.5.1.1', '2.6.1.0'];

export const PAGE_SIZES = [5, 10, 15];

export const UNIVERSE_CHANNELS = 512;
export const MAX_UNIVERSE = 8;

// Typowe tryby kanałów. Wartości są punktem startowym - można je nadpisać ręcznie.
export const FIXTURE_TYPES = [
  { key: 'dimmer', label: 'Dimmer 1-kan.', short: 'DIM', channels: 1, mode: '1 kan. dimmer' },
  { key: 'fresnel', label: 'Fresnel / PC', short: 'FRES', channels: 2, mode: '2 kan. dimmer + zoom' },
  { key: 'profile', label: 'Profil / ERS', short: 'PROF', channels: 3, mode: '3 kan. dimmer + zoom + ostrość' },
  { key: 'par-rgbw', label: 'PAR LED RGBW', short: 'PAR', channels: 4, mode: '4 kan. RGBW' },
  { key: 'par-rgbwauv', label: 'PAR LED RGBWAUV', short: 'PAR6', channels: 6, mode: '6 kan. RGBWAUV' },
  { key: 'ledbar', label: 'Listwa LED RGB', short: 'BAR', channels: 10, mode: '10 kan. sekcje' },
  { key: 'beam', label: 'Moving head Beam', short: 'BEAM', channels: 12, mode: '12 kan.' },
  { key: 'wash', label: 'Moving head Wash', short: 'WASH', channels: 14, mode: '14 kan.' },
  { key: 'spot', label: 'Moving head Spot', short: 'SPOT', channels: 16, mode: '16 kan.' },
  { key: 'strobe', label: 'Strobe', short: 'STRB', channels: 3, mode: '3 kan. dimmer + tempo + tryb' },
  { key: 'blinder', label: 'Blinder', short: 'BLND', channels: 2, mode: '2 kan. dimmer + efekt' },
];

export const LAYER_DEFS = [
  {
    key: 'dimmer',
    label: 'Dimmer',
    prefix: 'DIM',
    color: '#e6edf3',
    count: 4,
    control: 'fader',
    behavior: 'temp',
    hint: 'Fadery od intensywności. Temp, bo po puszczeniu wraca do zera.',
  },
  {
    key: 'color',
    label: 'Color',
    prefix: 'COL',
    color: '#d946ef',
    count: 4,
    control: 'button',
    behavior: 'toggle',
    hint: 'Przyciski kolorów. Toggle, bo kolor ma zostać po puszczeniu.',
  },
  {
    key: 'beam',
    label: 'Beam',
    prefix: 'BEAM',
    color: '#22d3ee',
    count: 3,
    control: 'fader',
    behavior: 'temp',
    hint: 'Zoom, ostrość, pryzmat - fadery robocze.',
  },
  {
    key: 'position',
    label: 'Position',
    prefix: 'POS',
    color: '#4f8cff',
    count: 3,
    control: 'button',
    behavior: 'toggle',
    hint: 'Pozycje zapisane jako presety, przyciski przełączają.',
  },
  {
    key: 'fx',
    label: 'FX',
    prefix: 'FX',
    color: '#f59e0b',
    count: 2,
    control: 'button',
    behavior: 'flash',
    hint: 'Efekty na błysk. Flash, bo działa tylko w trakcie trzymania.',
  },
];

export const BEHAVIORS = [
  { key: 'temp', label: 'Temp (chwilowy)' },
  { key: 'toggle', label: 'Toggle (przełącznik)' },
  { key: 'flash', label: 'Flash (błysk)' },
];

export const CONTROLS = [
  { key: 'fader', label: 'Fader' },
  { key: 'button', label: 'Przycisk' },
];

export function typeByKey(key) {
  return FIXTURE_TYPES.find((t) => t.key === key) || FIXTURE_TYPES[3];
}

export function layerDef(key) {
  return LAYER_DEFS.find((l) => l.key === key) || LAYER_DEFS[0];
}

let seq = 0;
export function nextId(prefix = 'id') {
  seq += 1;
  return `${prefix}${seq}`;
}

// Nowa fixtura z sensownymi domyślnymi.
export function makeFixture(partial = {}) {
  const type = typeByKey(partial.type || 'par-rgbw');
  return {
    id: partial.id || nextId('f'),
    name: partial.name || `${type.short} 1`,
    type: type.key,
    channels: Number.isFinite(partial.channels) ? partial.channels : type.channels,
    mode: partial.mode || type.mode,
    count: Number.isFinite(partial.count) ? partial.count : 1,
    universe: Number.isFinite(partial.universe) ? partial.universe : 1,
    address: Number.isFinite(partial.address) ? partial.address : 1,
  };
}

export function makeLayer(key, partial = {}) {
  const def = layerDef(key);
  return {
    key: def.key,
    enabled: partial.enabled !== undefined ? Boolean(partial.enabled) : true,
    prefix: partial.prefix || def.prefix,
    color: partial.color || def.color,
    count: Number.isFinite(partial.count) ? partial.count : def.count,
    control: partial.control || def.control,
    behavior: partial.behavior || def.behavior,
    targets: Array.isArray(partial.targets) ? partial.targets.slice() : [],
    order: Number.isFinite(partial.order) ? partial.order : LAYER_DEFS.findIndex((l) => l.key === def.key),
  };
}

export function emptyState() {
  return {
    meta: {
      showName: 'Nowy show',
      maVersion: MA_VERSIONS[1],
      pageSize: 10,
      operator: '',
    },
    fixtures: [],
    layers: LAYER_DEFS.map((def, i) => makeLayer(def.key, { order: i })),
    overrides: {},
  };
}

// --- układanie adresów -------------------------------------------------

// Kładzie fixtury jedna po drugiej, zawijając na kolejny universe po 512 kanałach.
export function layoutAddresses(fixtures, startUniverse = 1) {
  let universe = startUniverse;
  let address = 1;
  return fixtures.map((f) => {
    const channels = Math.max(1, Math.round(f.channels || 1));
    const count = Math.max(1, Math.round(f.count || 1));
    const block = channels * count;
    if (address + block - 1 > UNIVERSE_CHANNELS) {
      universe += 1;
      address = 1;
    }
    const placed = { ...f, universe, address };
    address += block;
    if (address > UNIVERSE_CHANNELS) {
      universe += 1;
      address = 1;
    }
    return placed;
  });
}

// --- presety ------------------------------------------------------------

function presetFixtures(spec) {
  const out = [];
  for (const item of spec) {
    const type = typeByKey(item.type);
    for (let i = 1; i <= item.count; i += 1) {
      out.push(
        makeFixture({
          name: `${type.short} ${i}`,
          type: type.key,
          channels: item.channels || type.channels,
          mode: item.mode || type.mode,
          count: 1,
        })
      );
    }
  }
  return out;
}

function presetTargets(fixtures) {
  const seen = [];
  for (const f of fixtures) {
    if (!seen.includes(f.type)) seen.push(f.type);
  }
  return seen;
}

function buildPreset(meta, spec, layerOverrides = {}) {
  const fixtures = layoutAddresses(presetFixtures(spec));
  const targets = presetTargets(fixtures);
  return {
    meta: { ...meta },
    fixtures,
    layers: LAYER_DEFS.map((def, i) =>
      makeLayer(def.key, {
        order: i,
        targets: targets.slice(),
        ...(layerOverrides[def.key] || {}),
      })
    ),
    overrides: {},
  };
}

export const PRESETS = [
  {
    key: 'klub',
    label: 'Mały klub (8 fixture\'ów)',
    build: () =>
      buildPreset(
        { showName: 'Klub - busking', maVersion: MA_VERSIONS[1], pageSize: 10, operator: '' },
        [
          { type: 'par-rgbw', count: 4 },
          { type: 'wash', count: 2 },
          { type: 'strobe', count: 1 },
          { type: 'blinder', count: 1 },
        ]
      ),
  },
  {
    key: 'koncert',
    label: 'Scena koncertowa (24 fixtury)',
    build: () =>
      buildPreset(
        { showName: 'Koncert - busking', maVersion: MA_VERSIONS[1], pageSize: 10, operator: '' },
        [
          { type: 'wash', count: 8 },
          { type: 'spot', count: 6 },
          { type: 'par-rgbw', count: 6 },
          { type: 'blinder', count: 2 },
          { type: 'strobe', count: 2 },
        ],
        { dimmer: { count: 5 }, fx: { count: 3 } }
      ),
  },
  {
    key: 'teatr',
    label: 'Teatr (16 fixture\'ów)',
    build: () =>
      buildPreset(
        { showName: 'Teatr - sztuka', maVersion: MA_VERSIONS[0], pageSize: 10, operator: '' },
        [
          { type: 'fresnel', count: 8 },
          { type: 'profile', count: 4 },
          { type: 'wash', count: 2 },
          { type: 'spot', count: 2 },
        ],
        {
          dimmer: { count: 4, behavior: 'temp' },
          color: { count: 3 },
          position: { count: 2 },
          fx: { count: 1 },
        }
      ),
  },
];

export function presetByKey(key) {
  const p = PRESETS.find((x) => x.key === key);
  return p ? p.build() : emptyState();
}

// --- normalizacja -------------------------------------------------------

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// Przyjmuje dowolny JSON i zwraca poprawny stan (do importu pliku).
export function normalizeState(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;

  const meta = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
  const state = {
    meta: {
      showName: String(meta.showName || base.meta.showName).slice(0, 80),
      maVersion: MA_VERSIONS.includes(meta.maVersion) ? meta.maVersion : base.meta.maVersion,
      pageSize: PAGE_SIZES.includes(num(meta.pageSize, 10)) ? num(meta.pageSize, 10) : 10,
      operator: String(meta.operator || '').slice(0, 80),
    },
    fixtures: [],
    layers: [],
    overrides: {},
  };

  const fixtures = Array.isArray(raw.fixtures) ? raw.fixtures : [];
  state.fixtures = fixtures.map((f, i) => {
    const type = typeByKey(f && f.type);
    return makeFixture({
      id: `f${i + 1}`,
      name: String((f && f.name) || `${type.short} ${i + 1}`).slice(0, 40),
      type: type.key,
      channels: Math.max(1, Math.round(num(f && f.channels, type.channels))),
      mode: String((f && f.mode) || type.mode).slice(0, 60),
      count: Math.max(1, Math.round(num(f && f.count, 1))),
      universe: Math.max(1, Math.round(num(f && f.universe, 1))),
      address: Math.max(1, Math.round(num(f && f.address, 1))),
    });
  });

  const layersIn = Array.isArray(raw.layers) ? raw.layers : [];
  state.layers = LAYER_DEFS.map((def, i) => {
    const found = layersIn.find((l) => l && l.key === def.key);
    const layer = makeLayer(def.key, {
      order: num(found && found.order, i),
      ...(found || {}),
    });
    layer.targets = Array.isArray(found && found.targets) ? found.targets.filter((t) => FIXTURE_TYPES.some((ft) => ft.key === t)) : [];
    layer.count = Math.min(40, Math.max(0, Math.round(num(found && found.count, def.count))));
    return layer;
  });
  state.layers.sort((a, b) => a.order - b.order).forEach((l, i) => {
    l.order = i;
  });

  if (raw.overrides && typeof raw.overrides === 'object') {
    for (const [k, v] of Object.entries(raw.overrides)) {
      if (v && typeof v === 'object') {
        state.overrides[k] = {
          name: v.name ? String(v.name).slice(0, 24) : undefined,
          behavior: BEHAVIORS.some((b) => b.key === v.behavior) ? v.behavior : undefined,
        };
      }
    }
  }

  return state;
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}
