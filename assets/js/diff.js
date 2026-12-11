// diff.js - snapshot konfiguracji i porównanie "co się zmieniło od ostatniego generowania".

import { buildPlan } from './plan.js';

/**
 * Snapshot: płaska, porównywalna lista faktów o konfiguracji.
 * @param {object} state
 * @param {object} [plan]
 */
export function snapshot(state, plan = buildPlan(state)) {
  const fixtures = state.fixtures.map((f, i) => ({
    key: `fixture:${i + 1}`,
    label: `fixtura ${f.name}`,
    detail: `${f.channels} kan. × ${f.count}, U${f.universe} @ ${f.address}`,
  }));
  const layers = state.layers
    .filter((l) => l.enabled)
    .map((l) => ({
      key: `layer:${l.key}`,
      label: `warstwa ${l.prefix}`,
      detail: `${l.count} exec., ${l.control}, ${l.behavior}`,
    }));
  const executors = plan.executors.map((e) => ({
    key: `exec:${e.page}.${e.slot}`,
    label: `executor ${e.page}.${e.slot}`,
    detail: `„${e.name}”, ${e.behavior}${e.groupNumber ? `, grupa ${e.groupNumber}` : ''}`,
  }));
  const meta = [
    { key: 'meta:show', label: 'nazwa show', detail: state.meta.showName },
    { key: 'meta:version', label: 'wersja MA3', detail: state.meta.maVersion },
    { key: 'meta:pageSize', label: 'executorów na stronę', detail: String(state.meta.pageSize) },
  ];
  return [...meta, ...fixtures, ...layers, ...executors];
}

/**
 * Porównuje dwa snapshoty.
 * @returns {Array<{type:'added'|'removed'|'changed', label:string, before?:string, after?:string, text:string}>}
 */
export function diffSnapshots(before, after) {
  const beforeMap = new Map(before.map((item) => [item.key, item]));
  const afterMap = new Map(after.map((item) => [item.key, item]));
  const out = [];

  for (const item of after) {
    const old = beforeMap.get(item.key);
    if (!old) {
      out.push({ type: 'added', label: item.label, after: item.detail, text: `+ ${item.label}: ${item.detail}` });
    } else if (old.detail !== item.detail) {
      out.push({
        type: 'changed',
        label: item.label,
        before: old.detail,
        after: item.detail,
        text: `~ ${item.label}: ${old.detail} → ${item.detail}`,
      });
    }
  }
  for (const item of before) {
    if (!afterMap.has(item.key)) {
      out.push({ type: 'removed', label: item.label, before: item.detail, text: `- ${item.label}: ${item.detail}` });
    }
  }
  return out;
}

export function diffText(lines) {
  if (!lines.length) return 'Bez zmian od ostatniego generowania.';
  return lines.map((l) => l.text).join('\n');
}
