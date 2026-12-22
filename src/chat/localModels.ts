/**
 * The on-device assistant's versions (`VITE_LOCAL_AI_MODELS` in .env) and which
 * one a customer may run: the newest released by the day they bought it, or the
 * newest of all while they hold the updates subscription.
 */
export interface LocalModel {
  releasedIso: string;
  name: string;
  repo: string;
  file: string;
}

export function parseLocalModels(raw: string): LocalModel[] {
  return raw
    .split(',')
    .map((entry) => entry.split('|').map((part) => part.trim()))
    .filter((parts) => parts.length === 4 && parts.every(Boolean) && Number.isFinite(Date.parse(parts[0])))
    .map(([releasedIso, name, repo, file]) => ({ releasedIso, name, repo, file }))
    .sort((a, b) => Date.parse(b.releasedIso) - Date.parse(a.releasedIso));
}

export const LOCAL_MODELS: LocalModel[] = parseLocalModels(import.meta.env?.VITE_LOCAL_AI_MODELS ?? '');

export function modelFor(
  held: { purchasedAtIso: string | null; updates: boolean },
  models: LocalModel[] = LOCAL_MODELS
): LocalModel | null {
  if (!held.purchasedAtIso || models.length === 0) return null;
  if (held.updates) return models[0];
  // Released any time on the day of purchase counts as current that day.
  const bought = Date.parse(held.purchasedAtIso);
  return models.find((m) => Date.parse(m.releasedIso) <= bought) ?? models[models.length - 1];
}
