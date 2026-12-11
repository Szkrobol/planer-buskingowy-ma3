// plan.js - wylicza grupy, executery i strony z aktualnego stanu.
// Czysta logika, bez DOM.

import { LAYER_DEFS, layerDef, typeByKey, BEHAVIORS, CONTROLS } from './model.js';

// Grupy = jeden typ fixture'a użyty w patchu. Numeracja 1..n w kolejności wystąpienia.
export function buildGroups(state) {
  const groups = [];
  const byType = new Map();
  state.fixtures.forEach((f, index) => {
    const type = typeByKey(f.type);
    if (!byType.has(f.type)) {
      const group = {
        number: groups.length + 1,
        type: f.type,
        name: type.label,
        short: type.short,
        members: [],
        channels: f.channels,
      };
      byType.set(f.type, group);
      groups.push(group);
    }
    byType.get(f.type).members.push(index + 1);
  });
  return groups;
}

// Wykonawcy warstwy rozkładają się po kolei na grupy docelowe.
function targetCycle(layer, groups) {
  const available = groups.filter((g) => layer.targets.includes(g.type));
  return available.length ? available : groups;
}

function dedupeName(name, used) {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  let i = 2;
  while (used.has(`${name} ${i}`)) i += 1;
  const out = `${name} ${i}`;
  used.add(out);
  return out;
}

/**
 * Buduje plan: grupy, executery (z numerem strony i slotem) oraz strony.
 * @param {object} state
 * @returns {{groups:Array, executors:Array, pages:Array, perUniverse:object, totalChannels:number}}
 */
export function buildPlan(state) {
  const groups = buildGroups(state);
  const pageSize = Math.max(1, state.meta.pageSize || 10);
  const layers = state.layers.slice().sort((a, b) => a.order - b.order);
  const executors = [];
  const usedNames = new Set();

  for (const layer of layers) {
    if (!layer.enabled) continue;
    const def = layerDef(layer.key);
    const count = Math.max(0, Math.round(layer.count));
    if (!count) continue;
    const cycle = targetCycle(layer, groups);
    for (let i = 0; i < count; i += 1) {
      const group = cycle.length ? cycle[i % cycle.length] : null;
      const index = executors.length;
      const page = Math.floor(index / pageSize) + 1;
      const slot = (index % pageSize) + 1;
      const key = `${layer.key}#${i}`;
      const override = state.overrides[key] || {};
      const baseName = group && cycle.length > 1 ? `${layer.prefix} ${group.short}` : `${layer.prefix} ${i + 1}`;
      const name = override.name || dedupeName(baseName, usedNames);
      if (override.name) usedNames.add(override.name);
      executors.push({
        key,
        index,
        layerKey: layer.key,
        layerLabel: def.label,
        page,
        slot,
        name,
        color: layer.color,
        control: layer.control,
        behavior: BEHAVIORS.some((b) => b.key === override.behavior) ? override.behavior : layer.behavior,
        groupNumber: group ? group.number : null,
        groupName: group ? group.name : '',
        groupType: group ? group.type : null,
        target: group ? group.short : '',
      });
    }
  }

  const pages = [];
  for (const ex of executors) {
    let page = pages.find((p) => p.number === ex.page);
    if (!page) {
      page = { number: ex.page, executors: [] };
      pages.push(page);
    }
    page.executors.push(ex);
  }
  for (const page of pages) {
    page.label = pageLabel(page, layers);
  }

  const perUniverse = {};
  let totalChannels = 0;
  for (const f of state.fixtures) {
    const footprint = Math.max(1, f.channels) * Math.max(1, f.count);
    totalChannels += footprint;
    perUniverse[f.universe] = (perUniverse[f.universe] || 0) + footprint;
  }

  return { groups, executors, pages, perUniverse, totalChannels };
}

function pageLabel(page, layers) {
  const keys = [];
  for (const ex of page.executors) {
    if (!keys.includes(ex.layerKey)) keys.push(ex.layerKey);
  }
  const labels = keys.map((k) => layerDef(k).label);
  return labels.join(' + ') || 'Pusta';
}

export const CONTROL_LABEL = Object.fromEntries(CONTROLS.map((c) => [c.key, c.label]));
export const BEHAVIOR_LABEL = Object.fromEntries(BEHAVIORS.map((b) => [b.key, b.label]));

// Ile executorów łącznie wyjdzie z aktualnych warstw (do podglądu w kreatorze).
export function executorCount(state) {
  return state.layers
    .filter((l) => l.enabled)
    .reduce((sum, l) => sum + Math.max(0, Math.round(l.count)), 0);
}

export { LAYER_DEFS };
